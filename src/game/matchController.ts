import { cricketAudio } from '../audio/cricketAudio';
import { computeRunUpBallHandHeight } from '../render/bowlerPose';
import {
  DELIVERY_PRESETS,
  PITCH_CONSTANTS,
  clamp,
  createDeliveryState,
  evaluateBatBallImpact,
  predictDeliveryTrajectory,
  stepBallPhysics,
} from './physics';
import {
  TEAMS,
  advanceTournamentAfterPlayerMatch,
  applyBallResultToInnings,
  calculateRequiredRate,
  calculateRunRate,
  chooseAiDelivery,
  chooseAiShot,
  createInitialInnings,
  createTournamentState,
  estimateRunsFromFielding,
  formatOvers,
  getActiveBowlerIndex,
  getActivePlayerNames,
  getFielderPlayerName,
  getNextBowlerIndex,
  getTeamById,
  isInningsComplete,
  resolveEffectiveShotStyle,
  simulateAllTournamentFixtures,
  simulateNextTournamentFixture,
  stepFielderDiveAndRecover,
  stepFielders,
} from './rules';
import {
  appendMatchResult,
  appendTimingSample,
  computeDynamicDifficulty,
  createEmptyProfile,
  loadPerformanceProfile,
  savePerformanceProfile,
} from './difficulty';
import {
  commitMatchToCareer,
  loadCareerStats,
  resetCareerStats as clearStoredCareerStats,
  saveCareerStats,
} from './stats';
import {
  createVictoryCelebration,
  detectCelebrationEvent,
  getStadiumById,
} from './stadiums';
import {
  createInitialWeatherState,
  evaluateWeatherTransition,
  resumeFromRainDelay,
} from './weather';
import {
  advancePitchWearAfterDelivery,
  buildPitchConditionState,
  createInitialPitchCondition,
  evaluatePitchTransition,
} from './pitchCondition';
import {
  createInitialUmpireState,
  evaluateAppealContext,
  setUmpireDeliverySignal,
  startUmpireAppeal,
  stepUmpireTimers,
} from './umpire';
import {
  buildMatchPlayerDatabase,
  saveMatchPlayerDatabase,
} from './playerDatabase';
import {
  buildHighlightsFromBallEvent,
} from './highlights';
import {
  SHOT_STYLE_OPTIONS,
  applyMatchToCareerPro,
  buildSpokenCommentaryLine,
  classifyFieldPositionName,
  computeDlsRevisedTarget,
  countFieldersOutsideCircle,
  createInitialTossState,
  generateFieldersForPreset,
  getEffectiveTeamRoster,
  getEffectiveTeams,
  hydrateFieldersWithTeamRoster,
  loadCareerPro,
  loadCustomRules,
  loadGameplaySettings,
  loadTeamCustomizations,
  localizeBanner,
  mirrorFieldPositionsOffLeg,
  performCoinToss,
  saveCareerPro,
  saveCustomRules,
  saveGameplaySettings,
} from './cricketSystems';
import type {
  ActiveBatterShotVisual,
  ActiveThrowAttempt,
  BallPhysicsState,
  BallWearState,
  BattingConfidenceState,
  BattingStance,
  BowlingActionStyle,
  CareerProState,
  CareerStatsMap,
  CelebrationState,
  CustomMatchRules,
  DeliveryConfig,
  DeliveryType,
  DlsState,
  DynamicDifficultySnapshot,
  FieldPreset,
  FielderState,
  FieldingControlState,
  GameMode,
  GameplaySettings,
  InningsPhase,
  InningsState,
  MatchHighlight,
  MatchHudSnapshot,
  MatchPlayerDatabase,
  MatchTurningEvent,
  PitchConditionState,
  PlayerPerformanceProfile,
  PlayerRole,
  RunningBetweenWicketsState,
  ScreenState,
  ShotStyle,
  StadiumId,
  TeamConfig,
  TeamCustomizationData,
  TimingQuality,
  TossState,
  TournamentFormat,
  TournamentState,
  UmpireAppealReason,
  UmpireState,
  Vec3,
  WeatherSelection,
  WeatherState,
} from './types';

export interface VisualFxEvent {
  type: 'bat_hit' | 'bounce' | 'stumps' | 'boundary' | 'wicket' | 'firework' | 'turf_slide';
  x: number;
  y: number;
  z: number;
  intensity: number;
  colorHex?: number;
}

export interface MatchConfigInput {
  mode: GameMode;
  oversLimit: number;
  playerTeamId: string;
  opponentTeamId: string;
  initialRole: PlayerRole;
  stadiumId?: StadiumId;
  weatherSelection?: WeatherSelection;
  autoplay?: boolean;
  enableToss?: boolean;
  enableIntro?: boolean;
  customRules?: Partial<CustomMatchRules>;
}

export class CricketMatchController {
  public mode: GameMode = 'quick';
  public screen: ScreenState = 'title';
  public phase: InningsPhase = 'pre_delivery';
  public playerRole: PlayerRole = 'batting';
  public inningsNumber: 1 | 2 = 1;
  public targetRuns: number | null = null;
  public oversLimit = 2;

  public playerTeamId = TEAMS[0].id;
  public opponentTeamId = TEAMS[1].id;
  public stadiumId: StadiumId = 'championship';
  public weatherSelection: WeatherSelection = 'dynamic';
  public weather: WeatherState;
  public pitchCondition: PitchConditionState;
  public umpire: UmpireState = createInitialUmpireState();
  public innings: InningsState;
  public firstInnings: InningsState | null = null;
  public firstInningsScore = 0;

  public tournament: TournamentState | null = null;

  public ball: BallPhysicsState;
  public fielders: FielderState[];

  // Interactive aiming & swing state
  public selectedShotAngleDeg = 18; // Slightly off-side drive default
  public loftedShot = false;
  public footwork: 'front' | 'back' = 'front';
  public batterSwingTimer = 0; // > 0 while bat animation runs
  public activeShotVisual: ActiveBatterShotVisual = {
    shotStyle: 'straight_drive',
    directionDeg: 18,
    footwork: 'front',
    lofted: false,
    durationSec: 0.68,
  };
  public bowlerRunUpProgress = 0; // 0..1
  public bowlerFollowThroughTimer = -1; // >= 0 during post-release follow-through, -1 when inactive

  // Bowling controls (when playerRole === 'bowling')
  public selectedDeliveryType: DeliveryType = 'fast';
  public selectedBowlingAction: BowlingActionStyle = 'classic_side';
  public aimTargetX = 0.14;
  public aimTargetZ = 4.4;

  // Extended systems state
  public toss: TossState = createInitialTossState();
  public dls: DlsState = {
    applied: false,
    originalOvers: 2,
    revisedOvers: 2,
    revisedTarget: null,
    parScore: null,
  };
  public ballWear: BallWearState = {
    wear: 0,
    reverseSwingUnlocked: false,
    dewFactor: 0,
  };
  public battingConfidence: BattingConfidenceState = {
    confidence: 52,
    pressure: 24,
    stance: 'orthodox',
    shotStyle: 'auto',
    powerMeterProgress: 0.5,
    lastPowerScale: null,
  };
  public runningState: RunningBetweenWicketsState = {
    active: false,
    runInProgress: false,
    runsCompleted: 0,
    batterProgress: 0,
    nonStrikerProgress: 0,
    targetEnd: 'bowler',
    callStatus: 'ready',
  };
  public fieldingControl: FieldingControlState = {
    manualMode: false,
    selectedFielderId: null,
    preset: 'balanced',
    powerplayActive: true,
    powerplayMaxOutside: 2,
    outsideCircleCount: 2,
    powerplayCompliant: true,
    throwTargetEnd: 'batter',
    throwPending: false,
    throwProgress: 0,
    throwAccuracy: 0.85,
    throwPower: 0.8,
    diveTriggered: false,
  };
  public bowlerFatigueBySlot: Record<number, number> = {};
  public activeBowlerSlot = 0;
  public pendingBatterChoice: 'openers' | 'next_batter' | null = null;
  private lastHandledWicketPrompt = 0;
  public superOverActive = false;
  public testInningsCount = 1;
  public local2pActivePlayer: 1 | 2 = 1;
  public local2pTurnLabel: string | null = null;
  public settings: GameplaySettings = loadGameplaySettings();
  public customRules: CustomMatchRules = loadCustomRules();
  public careerPro: CareerProState = loadCareerPro();
  public teamCustomizations: Record<string, TeamCustomizationData> = loadTeamCustomizations();
  private enableBroadcastIntroOnMatch = false;

  // Timing & physics timers
  public phaseTimer = 0;
  public hitstopTimer = 0;
  public cameraTrauma = 0;
  public stumpsBrokenEnd: 'batter' | 'bowler' | null = null;
  public stumpsBreakTimer = 0;
  public activeCelebration: CelebrationState | null = null;
  public activeThrowAttempt: ActiveThrowAttempt | null = null;

  // Autoplay AI pilot state
  public autoplay = false;
  public autoplaySpeed: 1 | 2 = 1;
  private autoplayBowlingWaitTimer = 0;

  // Current delivery plan
  private currentDelivery: DeliveryConfig;
  private actualBounceX: number | null = null;
  private actualBounceZ: number | null = null;
  private currentBallIsNoBall = false;
  private swingAttemptedThisBall = false;
  private swingQueuedTimer = 0; // input buffering (0.14s)
  private aiShotEvaluatedThisBall = false;
  private lastBallSpeedKmh = 0;
  private lastTiming: TimingQuality | null = null;
  private lastSwingMeterPos: number | null = null;
  private lastEventBanner: string | null = null;
  private bannerClearTimer = 0;
  private matchResultTitle: string | null = null;
  private matchResultDetail: string | null = null;
  private matchResultOutcome: 'won' | 'lost' | 'tied' | null = null;
  private matchResultMargin: string | null = null;
  private pendingAppealContext: {
    reason: UmpireAppealReason;
    fielderPositionId?: string;
    fielderName?: string;
    notOutRuns: number;
    notOutExtraType?: 'bye' | 'leg_bye';
    fairCatchValid?: boolean;
  } | null = null;

  // Match Highlights & Delivery Telemetry
  public highlights: MatchHighlight[] = [];
  public turningEvents: MatchTurningEvent[] = [];
  private recordedPitchPoint: Vec3 | null = null;
  private recordedImpactPoint: Vec3 | null = null;
  private minBatDistanceM = 1.2;
  private hadBatEdgeContact = false;
  private shotOfferedThisBall = false;
  private padCheckedThisBall = false;
  private edgeDeflectedThisBall = false;

  // Practice telemetry
  public practiceStreak = 0;
  public practiceBestStreak = 0;
  public practiceHits = 0;
  public practiceSixes = 0;

  // Dynamic Difficulty & Career Statistics & Live Match Player Database
  private performanceProfile: PlayerPerformanceProfile;
  public difficulty: DynamicDifficultySnapshot;
  public careerStats: CareerStatsMap;
  public playerDatabase: MatchPlayerDatabase;

  // Listeners for HUD & VFX
  private onSnapshotChange?: (snap: MatchHudSnapshot) => void;
  private onFxEvent?: (fx: VisualFxEvent) => void;
  private hudSyncAccumulator = 0;
  private lastSwingWindowOpen = false;

  constructor(
    onSnapshotChange?: (snap: MatchHudSnapshot) => void,
    onFxEvent?: (fx: VisualFxEvent) => void,
  ) {
    this.onSnapshotChange = onSnapshotChange;
    this.onFxEvent = onFxEvent;
    this.performanceProfile = loadPerformanceProfile();
    this.difficulty = this.computeEffectiveDifficulty();
    this.careerStats = loadCareerStats();
    cricketAudio.setCommentaryEnabled(this.settings.commentaryEnabled);
    this.weather = createInitialWeatherState(this.stadiumId, this.weatherSelection);
    this.pitchCondition = this.buildInitialPitchCondition();
    this.innings = createInitialInnings(this.playerTeamId, this.opponentTeamId, this.oversLimit);
    this.playerDatabase = buildMatchPlayerDatabase({
      firstInnings: this.firstInnings,
      innings: this.innings,
      careerStats: this.careerStats,
    });
    this.currentDelivery = chooseAiDelivery(0, null, 0, this.difficulty);
    this.ball = createDeliveryState(this.currentDelivery);
    this.ball.active = false;
    const ppOvers =
      this.mode === 'custom'
        ? this.customRules.powerplayOvers
        : Math.max(1, Math.ceil(this.oversLimit * 0.3));
    const startPreset: FieldPreset = this.mode !== 'practice' && ppOvers > 0 ? 'powerplay' : 'balanced';
    this.fieldingControl = {
      ...this.fieldingControl,
      preset: startPreset,
      powerplayActive: this.mode !== 'practice' && ppOvers > 0,
    };
    this.fielders = generateFieldersForPreset(startPreset, this.fieldingControl.powerplayActive);
    this.hydrateFielderAthleticism();
    this.updateFieldingCompliance();
  }

  private getEffectiveTeam(teamId: string): TeamConfig {
    const list = getEffectiveTeams(this.teamCustomizations);
    return list.find((t) => t.id === teamId) ?? getTeamById(teamId);
  }

  private getEffectiveRoster(teamId: string): { batters: string[]; bowlers: string[] } {
    return getEffectiveTeamRoster(
      teamId,
      this.teamCustomizations,
      this.careerPro,
      teamId === this.playerTeamId,
    );
  }

  private resolveFielderPlayerName(fieldPositionId: string): string {
    const bowlingTeamId = this.innings.bowlingTeamId;
    const custom = this.teamCustomizations[bowlingTeamId];
    const effectiveBatters = this.getEffectiveRoster(bowlingTeamId).batters;
    const activeSlot = this.innings.bowlers[this.activeBowlerSlot]
      ? this.activeBowlerSlot
      : getActiveBowlerIndex(this.innings.legalBalls, this.oversLimit);
    const activeBowlerName = this.innings.bowlers[activeSlot]?.playerName;
    const customKeeperName =
      custom &&
      typeof custom.keeperSlot === 'number' &&
      custom.playingXI?.[custom.keeperSlot]?.name
        ? custom.playingXI[custom.keeperSlot].name
        : undefined;
    return getFielderPlayerName(
      bowlingTeamId,
      fieldPositionId,
      effectiveBatters,
      activeBowlerName,
      customKeeperName,
    );
  }

  private hydrateFielderAthleticism(): void {
    const bowlingTeamId = this.innings.bowlingTeamId;
    const effectiveBatters = this.getEffectiveRoster(bowlingTeamId).batters;
    const activeSlot = this.innings.bowlers[this.activeBowlerSlot]
      ? this.activeBowlerSlot
      : getActiveBowlerIndex(this.innings.legalBalls, this.oversLimit);
    const activeBowlerName = this.innings.bowlers[activeSlot]?.playerName;
    hydrateFieldersWithTeamRoster(this.fielders, {
      bowlingTeamId,
      teamCustomizations: this.teamCustomizations,
      effectiveBatters,
      activeBowlerName,
      careerPro: this.careerPro,
      isPlayerTeamBowling: bowlingTeamId === this.playerTeamId,
    });
  }

  private computeEffectiveDifficulty(): DynamicDifficultySnapshot {
    const base = computeDynamicDifficulty(this.performanceProfile);
    if (this.settings.difficultyLevel === 'beginner') {
      return {
        ...base,
        enabled: false,
        tier: 'Rookie',
        skillRating: 0.22,
        aiPaceFactor: 0.88,
        aiMovementFactor: 0.74,
        aiDeliverySmartness: 0.24,
        aiBattingRatingBoost: -12,
        aiAttackAggression: 0.78,
        playerTimingAssistFactor: 1.24,
      };
    }
    if (this.settings.difficultyLevel === 'intermediate') {
      return {
        ...base,
        enabled: false,
        tier: 'Balanced',
        skillRating: 0.52,
        aiPaceFactor: 0.99,
        aiMovementFactor: 0.96,
        aiDeliverySmartness: 0.54,
        aiBattingRatingBoost: 0,
        aiAttackAggression: 0.98,
        playerTimingAssistFactor: 1.04,
      };
    }
    if (this.settings.difficultyLevel === 'expert') {
      return {
        ...base,
        enabled: false,
        tier: 'Master',
        skillRating: 0.90,
        aiPaceFactor: 1.08,
        aiMovementFactor: 1.14,
        aiDeliverySmartness: 0.92,
        aiBattingRatingBoost: 8,
        aiAttackAggression: 1.18,
        playerTimingAssistFactor: 0.90,
      };
    }
    return base;
  }

  private buildInitialPitchCondition(): PitchConditionState {
    const base = createInitialPitchCondition(this.stadiumId, this.weather.condition);
    if (this.settings.pitchPreference === 'dynamic') return base;
    const pref = this.settings.pitchPreference;
    return buildPitchConditionState(pref, { nextShiftBall: base.nextShiftBall });
  }

  private updateFieldingCompliance(): void {
    const completedOvers = Math.floor(this.innings.legalBalls / 6);
    const ppOvers =
      this.mode === 'custom'
        ? this.customRules.powerplayOvers
        : Math.max(1, Math.ceil(this.oversLimit * 0.3));
    const powerplayActive = this.mode !== 'practice' && completedOvers < ppOvers;
    const powerplayMaxOutside = 2;
    const outsideCircleCount = countFieldersOutsideCircle(this.fielders);
    this.fieldingControl = {
      ...this.fieldingControl,
      manualMode: this.settings.manualFielding,
      powerplayActive,
      powerplayMaxOutside,
      outsideCircleCount,
      powerplayCompliant: !powerplayActive || outsideCircleCount <= powerplayMaxOutside,
    };
  }

  private syncPlayerDatabase(persist = true): void {
    this.playerDatabase = buildMatchPlayerDatabase({
      firstInnings: this.firstInnings,
      innings: this.innings,
      careerStats: this.careerStats,
    });
    if (persist) {
      saveMatchPlayerDatabase(this.playerDatabase);
    }
  }

  public setCallbacks(
    onSnapshotChange: (snap: MatchHudSnapshot) => void,
    onFxEvent: (fx: VisualFxEvent) => void,
  ): void {
    this.onSnapshotChange = onSnapshotChange;
    this.onFxEvent = onFxEvent;
  }

  public startNewMatch(config: MatchConfigInput, existingTournament: TournamentState | null = null): void {
    cricketAudio.stopCommentary();
    this.mode = config.mode;
    if (config.customRules) {
      this.customRules = { ...this.customRules, ...config.customRules };
      saveCustomRules(this.customRules);
    }
    this.superOverActive = config.mode === 'super_over';
    this.oversLimit =
      config.mode === 'super_over'
        ? 1
        : config.mode === 'custom'
          ? Math.max(1, this.customRules.oversLimit)
          : config.oversLimit;
    this.playerTeamId = config.playerTeamId;
    this.opponentTeamId = config.opponentTeamId;
    if (config.stadiumId) {
      this.stadiumId = config.stadiumId;
    }
    if (config.weatherSelection) {
      this.weatherSelection = config.weatherSelection;
    }
    if (typeof config.autoplay === 'boolean') {
      this.autoplay = config.autoplay;
    }
    this.teamCustomizations = loadTeamCustomizations();
    this.careerPro = loadCareerPro();
    this.playerRole =
      config.mode === 'practice'
        ? 'batting'
        : config.mode === 'local2p'
          ? 'batting'
          : config.initialRole;
    this.tournament = existingTournament;

    this.inningsNumber = 1;
    this.testInningsCount = 1;
    this.targetRuns = null;
    this.firstInnings = null;
    this.firstInningsScore = 0;
    this.matchResultTitle = null;
    this.matchResultDetail = null;
    this.matchResultOutcome = null;
    this.matchResultMargin = null;
    this.activeCelebration = null;
    this.weather = createInitialWeatherState(this.stadiumId, this.weatherSelection);
    this.pitchCondition = this.buildInitialPitchCondition();
    this.umpire = createInitialUmpireState();
    this.highlights = [];
    this.turningEvents = [];
    this.pendingAppealContext = null;

    this.dls = {
      applied: false,
      originalOvers: this.oversLimit,
      revisedOvers: this.oversLimit,
      revisedTarget: null,
      parScore: null,
    };
    const isNightLike =
      this.settings.timeOfDayOverride === 'night' ||
      getStadiumById(this.stadiumId).timeOfDay === 'night';
    this.ballWear = {
      wear: 0,
      reverseSwingUnlocked: false,
      dewFactor:
        this.customRules.dewEnabled && isNightLike ? 0.12 : 0,
    };
    this.battingConfidence = {
      confidence: 54,
      pressure: 24,
      stance: 'orthodox',
      shotStyle: 'auto',
      powerMeterProgress: 0.5,
      lastPowerScale: null,
    };
    this.runningState = {
      active: false,
      runInProgress: false,
      runsCompleted: 0,
      batterProgress: 0,
      nonStrikerProgress: 0,
      targetEnd: 'bowler',
      callStatus: 'ready',
    };
    this.bowlerFatigueBySlot = {};
    this.activeBowlerSlot = 0;
    this.pendingBatterChoice = null;
    this.lastHandledWicketPrompt = 0;
    this.local2pActivePlayer = 1;
    this.local2pTurnLabel =
      this.mode === 'local2p'
        ? `${this.getEffectiveTeam(this.playerTeamId).shortName} (P1) Batting`
        : null;

    const battingId = this.playerRole === 'batting' ? this.playerTeamId : this.opponentTeamId;
    const bowlingId = this.playerRole === 'batting' ? this.opponentTeamId : this.playerTeamId;
    const batRoster = this.getEffectiveRoster(battingId);
    const bowlRoster = this.getEffectiveRoster(bowlingId);

    this.innings = createInitialInnings(
      battingId,
      bowlingId,
      this.oversLimit,
      batRoster.batters,
      bowlRoster.bowlers,
    );
    const ppOvers =
      this.mode === 'custom'
        ? this.customRules.powerplayOvers
        : Math.max(1, Math.ceil(this.oversLimit * 0.3));
    const startPreset: FieldPreset = this.mode !== 'practice' && ppOvers > 0 ? 'powerplay' : 'balanced';
    this.fielders = generateFieldersForPreset(
      startPreset,
      this.mode !== 'practice' && ppOvers > 0,
    );
    this.hydrateFielderAthleticism();
    this.fieldingControl = {
      ...this.fieldingControl,
      preset: startPreset,
      selectedFielderId: null,
      throwPending: false,
      diveTriggered: false,
    };
    this.updateFieldingCompliance();

    this.screen = 'playing';
    this.stumpsBrokenEnd = null;
    this.lastEventBanner = null;
    this.lastTiming = null;
    this.lastSwingMeterPos = null;
    this.lastBallSpeedKmh = 0;
    this.practiceStreak = 0;

    this.toss = createInitialTossState();
    this.enableBroadcastIntroOnMatch =
      Boolean(config.enableIntro) && !this.autoplay && this.mode !== 'practice';

    const shouldToss =
      Boolean(config.enableToss) &&
      !this.autoplay &&
      this.mode !== 'practice';

    this.syncPlayerDatabase(true);

    if (shouldToss) {
      this.phase = 'toss';
      this.ball.active = false;
    } else if (this.enableBroadcastIntroOnMatch) {
      this.phase = 'broadcast_intro';
      this.ball.active = false;
    } else {
      this.toss = { ...this.toss, completed: true };
      this.prepareNextDelivery(true);
    }
    this.emitSnapshot();
  }

  public setStadium(stadiumId: StadiumId): void {
    this.stadiumId = stadiumId;
    if (this.screen === 'title') {
      this.weather = createInitialWeatherState(this.stadiumId, this.weatherSelection);
      this.pitchCondition = this.buildInitialPitchCondition();
    }
    this.emitSnapshot();
  }

  public setWeatherSelection(selection: WeatherSelection): void {
    this.weatherSelection = selection;
    this.weather = createInitialWeatherState(this.stadiumId, selection);
    if (this.screen === 'title') {
      this.pitchCondition = this.buildInitialPitchCondition();
    }
    this.emitSnapshot();
  }

  public setGameplaySettings(patch: Partial<GameplaySettings>): void {
    this.settings = {
      ...this.settings,
      ...patch,
      keyBindings: {
        ...this.settings.keyBindings,
        ...(patch.keyBindings ?? {}),
      },
    };
    saveGameplaySettings(this.settings);
    cricketAudio.setCommentaryEnabled(this.settings.commentaryEnabled);
    this.difficulty = this.computeEffectiveDifficulty();
    this.fieldingControl = {
      ...this.fieldingControl,
      manualMode: this.settings.manualFielding,
    };
    if (this.screen === 'title') {
      this.pitchCondition = this.buildInitialPitchCondition();
    }
    this.emitSnapshot();
  }

  public setCustomMatchRules(patch: Partial<CustomMatchRules>): void {
    this.customRules = { ...this.customRules, ...patch };
    saveCustomRules(this.customRules);
    this.emitSnapshot();
  }

  public reloadCareerPro(): void {
    this.careerPro = loadCareerPro();
    this.emitSnapshot();
  }

  public reloadTeamCustomizations(): void {
    this.teamCustomizations = loadTeamCustomizations();
    this.emitSnapshot();
  }

  public callToss(call: 'heads' | 'tails'): void {
    if (this.phase !== 'toss') return;
    const pTeam = this.getEffectiveTeam(this.playerTeamId);
    const oTeam = this.getEffectiveTeam(this.opponentTeamId);
    this.toss = performCoinToss(call, pTeam.name, oTeam.name, this.pitchCondition.condition);
    cricketAudio.playUiClick();
    if (this.toss.winner === 'opponent' && this.toss.decision) {
      // Opponent won toss and chose to bat or bowl -> player gets opposite role
      const nextRole: PlayerRole = this.toss.decision === 'batting' ? 'bowling' : 'batting';
      this.applyRoleFromToss(nextRole);
    }
    this.emitSnapshot();
  }

  public chooseTossDecision(role: PlayerRole): void {
    if (this.phase !== 'toss') return;
    this.toss = { ...this.toss, completed: true, decision: role };
    cricketAudio.playUiClick();
    this.applyRoleFromToss(role);
    this.proceedAfterToss();
  }

  public skipToss(): void {
    if (this.phase !== 'toss') return;
    this.toss = { ...this.toss, completed: true };
    this.proceedAfterToss();
  }

  private applyRoleFromToss(role: PlayerRole): void {
    this.playerRole = this.mode === 'local2p' ? 'batting' : role;
    this.activeBowlerSlot = 0;
    this.pendingBatterChoice = null;
    this.lastHandledWicketPrompt = 0;
    const battingId = this.playerRole === 'batting' ? this.playerTeamId : this.opponentTeamId;
    const bowlingId = this.playerRole === 'batting' ? this.opponentTeamId : this.playerTeamId;
    const batRoster = this.getEffectiveRoster(battingId);
    const bowlRoster = this.getEffectiveRoster(bowlingId);
    this.innings = createInitialInnings(
      battingId,
      bowlingId,
      this.oversLimit,
      batRoster.batters,
      bowlRoster.bowlers,
    );
    this.syncPlayerDatabase(true);
  }

  public proceedAfterToss(): void {
    if (this.enableBroadcastIntroOnMatch) {
      this.phase = 'broadcast_intro';
      this.ball.active = false;
      this.emitSnapshot();
    } else {
      this.prepareNextDelivery(true);
      this.emitSnapshot();
    }
  }

  public dismissBroadcastIntro(): void {
    if (this.phase !== 'broadcast_intro') return;
    cricketAudio.playUiClick();
    this.pendingBatterChoice = null;
    this.prepareNextDelivery(true);
    this.emitSnapshot();
  }

  public skipRainDelay(): void {
    if (this.phase !== 'rain_delay') return;
    this.weather = resumeFromRainDelay(this.weather, this.innings.legalBalls);
    const pitchShift = evaluatePitchTransition(this.pitchCondition, {
      legalBalls: this.innings.legalBalls,
      oversLimit: this.oversLimit,
      inningsNumber: this.inningsNumber,
      stadiumId: this.stadiumId,
      weatherCondition: this.weather.condition,
      forceEvaluate: true,
    });
    this.pitchCondition = pitchShift.pitchCondition;

    let dlsBanner = '';
    if (
      this.customRules.dlsEnabled &&
      this.inningsNumber === 2 &&
      this.firstInnings &&
      this.oversLimit >= 2
    ) {
      const reducedOvers = Math.max(
        Math.ceil(this.innings.legalBalls / 6) + 1,
        this.oversLimit - 1,
      );
      if (reducedOvers < this.oversLimit) {
        const res = computeDlsRevisedTarget({
          firstInningsRuns: this.firstInnings.runs,
          originalOvers: this.dls.originalOvers,
          revisedOvers: reducedOvers,
          wicketsLostInChase: this.innings.wickets,
          oversBowledInChase: this.innings.legalBalls / 6,
        });
        this.oversLimit = reducedOvers;
        this.innings = { ...this.innings, oversLimit: reducedOvers };
        this.targetRuns = res.revisedTarget;
        this.dls = {
          applied: true,
          originalOvers: this.dls.originalOvers,
          revisedOvers: reducedOvers,
          revisedTarget: res.revisedTarget,
          parScore: res.parScore,
        };
        dlsBanner = ` · DLS TARGET ${res.revisedTarget} (${reducedOvers} OV)`;
      }
    }

    this.lastEventBanner = `COVERS OFF · ${this.weather.label.toUpperCase()}${dlsBanner}`;
    this.bannerClearTimer = 2.6;
    this.prepareNextDelivery(true);
    this.emitSnapshot();
  }

  public setAutoplay(enabled: boolean): void {
    this.autoplay = enabled;
    if (enabled) {
      this.pendingBatterChoice = null;
    }
    if (enabled && this.playerRole === 'bowling' && this.phase === 'pre_delivery') {
      this.autoplayBowlingWaitTimer = 0.45;
    }
    if (enabled && this.playerRole === 'batting' && this.phase === 'pre_delivery') {
      this.phaseTimer = Math.min(this.phaseTimer, 0.45);
    }
    this.emitSnapshot();
  }

  public toggleAutoplay(): void {
    this.setAutoplay(!this.autoplay);
  }

  public setAutoplaySpeed(speed: 1 | 2): void {
    this.autoplaySpeed = speed;
    this.emitSnapshot();
  }

  public cycleAutoplaySpeed(): void {
    this.setAutoplaySpeed(this.autoplaySpeed === 1 ? 2 : 1);
  }

  public startTournament(
    playerTeamId: string,
    oversLimit: number,
    format: TournamentFormat = 'knockout4',
    stadiumId?: StadiumId,
    autoplay?: boolean,
    weatherSelection?: WeatherSelection,
    preferredOpponentId?: string,
    tournamentOptions?: { teamCount?: number; legs?: number; participantTeamIds?: string[] },
  ): void {
    this.teamCustomizations = loadTeamCustomizations();
    let tourney = createTournamentState(playerTeamId, format, preferredOpponentId, {
      oversLimit,
      teamCount: tournamentOptions?.teamCount,
      legs: tournamentOptions?.legs,
      participantTeamIds: tournamentOptions?.participantTeamIds,
      teams: getEffectiveTeams(this.teamCustomizations),
    });
    const firstMatch = tourney.matches[tourney.currentMatchIndex] ?? tourney.matches[0];
    if (firstMatch && tourney.engine) {
      const startedFixtures = tourney.engine.fixtures.map((f) =>
        f.id === firstMatch.id && f.status === 'SCHEDULED' ? { ...f, status: 'IN_PROGRESS' as const } : f,
      );
      tourney = {
        ...tourney,
        matches: tourney.matches.map((m) =>
          m.id === firstMatch.id && m.status === 'SCHEDULED' ? { ...m, status: 'IN_PROGRESS' as const } : m,
        ),
        engine: { ...tourney.engine, fixtures: startedFixtures },
      };
    }
    const opponentId = firstMatch.teamAId === playerTeamId ? firstMatch.teamBId : firstMatch.teamAId;
    this.startNewMatch(
      {
        mode: 'tournament',
        oversLimit,
        playerTeamId,
        opponentTeamId: opponentId,
        initialRole: 'batting',
        stadiumId: stadiumId ?? this.stadiumId,
        weatherSelection: weatherSelection ?? this.weatherSelection,
        autoplay,
        enableToss: !autoplay,
        enableIntro: !autoplay,
      },
      tourney,
    );
  }

  public advanceToNextTournamentMatch(): void {
    if (!this.tournament) return;
    let tourney = this.tournament;
    const match = tourney.matches[tourney.currentMatchIndex];
    if (!match || match.winnerId) return;
    if (tourney.engine && match.status === 'SCHEDULED') {
      tourney = {
        ...tourney,
        matches: tourney.matches.map((m) =>
          m.id === match.id ? { ...m, status: 'IN_PROGRESS' as const } : m,
        ),
        engine: {
          ...tourney.engine,
          fixtures: tourney.engine.fixtures.map((f) =>
            f.id === match.id ? { ...f, status: 'IN_PROGRESS' as const } : f,
          ),
        },
      };
    }
    const opponentId = match.teamAId === tourney.playerTeamId ? match.teamBId : match.teamAId;
    this.startNewMatch(
      {
        mode: 'tournament',
        oversLimit: this.oversLimit,
        playerTeamId: tourney.playerTeamId,
        opponentTeamId: opponentId,
        initialRole: 'batting',
        stadiumId: this.stadiumId,
        enableToss: !this.autoplay,
        enableIntro: !this.autoplay,
      },
      tourney,
    );
  }

  public simulateNextTournamentMatch(): void {
    if (!this.tournament) return;
    this.tournament = simulateNextTournamentFixture(this.tournament);
    this.emitSnapshot();
  }

  public simulateRemainingTournamentMatches(): void {
    if (!this.tournament) return;
    this.tournament = simulateAllTournamentFixtures(this.tournament);
    this.emitSnapshot();
  }

  public setScreen(screen: ScreenState): void {
    this.screen = screen;
    if (screen === 'title') {
      cricketAudio.stopCommentary();
    }
    this.emitSnapshot();
  }

  public setDdaEnabled(enabled: boolean): void {
    this.performanceProfile = { ...this.performanceProfile, enabled };
    savePerformanceProfile(this.performanceProfile);
    this.difficulty = this.computeEffectiveDifficulty();
    this.emitSnapshot();
  }

  public resetDifficultyProfile(): void {
    this.performanceProfile = createEmptyProfile(this.performanceProfile.enabled);
    savePerformanceProfile(this.performanceProfile);
    this.difficulty = this.computeEffectiveDifficulty();
    this.emitSnapshot();
  }

  public resetCareerStats(): void {
    this.careerStats = clearStoredCareerStats();
    this.syncPlayerDatabase(true);
    this.emitSnapshot();
  }

  public adjustShotAngle(deltaDeg: number): void {
    this.selectedShotAngleDeg = clamp(this.selectedShotAngleDeg + deltaDeg, -165, 165);
    this.emitSnapshot();
  }

  public setShotAngle(deg: number): void {
    this.selectedShotAngleDeg = clamp(deg, -165, 165);
    this.emitSnapshot();
  }

  public toggleLofted(force?: boolean): void {
    this.loftedShot = typeof force === 'boolean' ? force : !this.loftedShot;
    this.emitSnapshot();
  }

  public setFootwork(foot: 'front' | 'back'): void {
    this.footwork = foot;
    this.emitSnapshot();
  }

  public setShotStyle(style: ShotStyle): void {
    const opt = SHOT_STYLE_OPTIONS.find((s) => s.id === style);
    this.battingConfidence = {
      ...this.battingConfidence,
      shotStyle: style,
    };
    if (opt && style !== 'auto') {
      this.selectedShotAngleDeg = opt.defaultAngle;
      this.loftedShot = opt.defaultLofted;
    }
    this.emitSnapshot();
  }

  public setBattingStance(stance: BattingStance): void {
    this.battingConfidence = {
      ...this.battingConfidence,
      stance,
    };
    this.emitSnapshot();
  }

  public selectDeliveryType(type: DeliveryType): void {
    this.selectedDeliveryType = type;
    const preset = DELIVERY_PRESETS[type];
    this.aimTargetX = preset.defaultX;
    this.aimTargetZ = preset.defaultZ;
    this.emitSnapshot();
  }

  public getEffectiveBounceZ(): number {
    return this.actualBounceZ ?? this.currentDelivery.targetZ;
  }

  public setBowlingAction(action: BowlingActionStyle): void {
    this.selectedBowlingAction = action;
    this.emitSnapshot();
  }

  public setBowlerSlot(slot: number): void {
    if (
      this.phase !== 'pre_delivery' &&
      this.phase !== 'innings_break' &&
      this.phase !== 'broadcast_intro' &&
      this.phase !== 'toss'
    ) {
      return;
    }
    if (!this.innings.bowlers[slot]) return;
    this.activeBowlerSlot = slot;
    const spell = this.innings.bowlerSpells[slot] ?? { runs: 0, wickets: 0, legalBalls: 0 };
    this.innings = {
      ...this.innings,
      activeBowlerSlot: slot,
      bowlerRunsConceded: spell.runs,
      bowlerWickets: spell.wickets,
      bowlerLegalBalls: spell.legalBalls,
    };
    if (this.phase === 'pre_delivery' || this.phase === 'innings_break') {
      this.lastEventBanner = `BOWLING CHANGE · ${this.innings.bowlers[slot].playerName.toUpperCase()}`;
      this.bannerClearTimer = 2.0;
    }
    this.emitSnapshot();
  }

  public openBatterSelection(mode: 'openers' | 'next_batter' = 'openers'): void {
    if (this.playerRole !== 'batting' || this.autoplay || this.mode === 'practice') return;
    if (this.phase !== 'pre_delivery') return;
    if (
      mode === 'openers' &&
      (this.innings.legalBalls > 0 ||
        this.innings.wides > 0 ||
        this.innings.extras.noBalls > 0 ||
        this.innings.wickets > 0)
    ) {
      return;
    }
    this.pendingBatterChoice = mode;
    this.phaseTimer = 999;
    this.emitSnapshot();
  }

  public confirmBatterSelection(): void {
    if (this.pendingBatterChoice === null) return;
    this.pendingBatterChoice = null;
    if (this.phase === 'pre_delivery' && this.playerRole === 'batting') {
      this.phaseTimer = this.autoplay ? 0.4 : 0.65;
    }
    this.emitSnapshot();
  }

  public setOpeningBatters(strikerSlot: number, nonStrikerSlot: number): void {
    if (
      this.innings.legalBalls > 0 ||
      this.innings.wides > 0 ||
      this.innings.extras.noBalls > 0 ||
      this.innings.wickets > 0
    ) {
      return;
    }
    if (
      this.phase !== 'broadcast_intro' &&
      this.phase !== 'pre_delivery' &&
      this.phase !== 'toss' &&
      this.phase !== 'innings_break'
    ) {
      return;
    }
    if (strikerSlot === nonStrikerSlot) return;
    const strikerObj = this.innings.batters.find((b) => b.slot === strikerSlot);
    const nonStrikerObj = this.innings.batters.find((b) => b.slot === nonStrikerSlot);
    if (!strikerObj || !nonStrikerObj || strikerObj.isOut || nonStrikerObj.isOut) return;

    const updatedBatters = this.innings.batters.map((b) => {
      const isOpener = b.slot === strikerSlot || b.slot === nonStrikerSlot;
      return {
        ...b,
        didBat: isOpener,
        dismissalText: isOpener ? 'not out' : 'yet to bat',
      };
    });
    const updatedPartnerships =
      this.innings.partnerships.length > 0
        ? [
            {
              ...this.innings.partnerships[0],
              batter1Name: strikerObj.playerName,
              batter2Name: nonStrikerObj.playerName,
            },
            ...this.innings.partnerships.slice(1),
          ]
        : this.innings.partnerships;

    this.innings = {
      ...this.innings,
      strikerSlot,
      nonStrikerSlot,
      strikerRuns: strikerObj.runs,
      strikerBalls: strikerObj.balls,
      nonStrikerRuns: nonStrikerObj.runs,
      nonStrikerBalls: nonStrikerObj.balls,
      batters: updatedBatters,
      partnerships: updatedPartnerships,
    };
    this.syncPlayerDatabase(true);
    this.emitSnapshot();
  }

  public setNextBatterSlot(slot: number): void {
    if (this.phase !== 'pre_delivery' && this.phase !== 'dead_ball') return;
    if (slot === this.innings.nonStrikerSlot) return;
    const chosen = this.innings.batters.find((b) => b.slot === slot);
    const nonStriker = this.innings.batters.find((b) => b.slot === this.innings.nonStrikerSlot);
    if (!chosen || chosen.isOut) return;

    const prevStrikerSlot = this.innings.strikerSlot;
    const updatedBatters = this.innings.batters.map((b) => {
      if (b.slot === slot) {
        return { ...b, didBat: true, dismissalText: 'not out' };
      }
      if (
        b.slot === prevStrikerSlot &&
        prevStrikerSlot !== slot &&
        !b.isOut &&
        b.balls === 0 &&
        b.runs === 0 &&
        (this.innings.wickets > 0 || this.innings.legalBalls > 0)
      ) {
        return { ...b, didBat: false, dismissalText: 'yet to bat' };
      }
      return b;
    });

    const updatedPartnerships = this.innings.partnerships.map((p) => {
      if (!p.isCurrent) return p;
      const nonStrikerName = nonStriker?.playerName;
      if (nonStrikerName && p.batter2Name === nonStrikerName) {
        return { ...p, batter1Name: chosen.playerName };
      }
      if (nonStrikerName && p.batter1Name === nonStrikerName) {
        return { ...p, batter2Name: chosen.playerName };
      }
      return { ...p, batter1Name: chosen.playerName };
    });

    this.innings = {
      ...this.innings,
      strikerSlot: slot,
      strikerRuns: chosen.runs,
      strikerBalls: chosen.balls,
      batters: updatedBatters,
      partnerships: updatedPartnerships,
    };
    this.pendingBatterChoice = null;
    if (this.phase === 'pre_delivery' && this.playerRole === 'batting') {
      this.phaseTimer = this.autoplay ? 0.4 : 0.65;
    }
    this.syncPlayerDatabase(true);
    this.emitSnapshot();
  }

  public getPredictedTrajectory(): Vec3[] {
    if (!this.settings.showTrajectoryPreview) return [];
    const cfg = this.getEffectiveDeliveryConfig();
    const bounceScale =
      getStadiumById(this.stadiumId).pitchBounceScale *
      this.weather.bounceMultiplier *
      this.pitchCondition.bounceMultiplier;
    const spinFriction =
      this.pitchCondition.spinFrictionMultiplier * (1 - this.ballWear.dewFactor * 0.25);
    return predictDeliveryTrajectory(
      cfg,
      this.pitchCondition.pitchWear,
      bounceScale,
      spinFriction,
      this.pitchCondition,
    );
  }

  public setFieldPreset(preset: FieldPreset): void {
    this.fielders = generateFieldersForPreset(
      preset,
      this.fieldingControl.powerplayActive,
      this.fielders,
    );
    this.hydrateFielderAthleticism();
    this.fieldingControl = {
      ...this.fieldingControl,
      preset,
    };
    this.updateFieldingCompliance();
    this.emitSnapshot();
  }

  public moveCustomFielder(id: string, x: number, z: number): void {
    const r = Math.hypot(x, z);
    const maxR = 63;
    const scale = r > maxR ? maxR / r : 1;
    const nx = clamp(x * scale, -maxR, maxR);
    const nz = clamp(z * scale, -maxR, maxR);
    const resolvedZone = classifyFieldPositionName(nx, nz);
    this.fielders = this.fielders.map((f) =>
      f.id === id && f.role === 'fielder'
        ? {
            ...f,
            name: resolvedZone,
            homePos: { x: nx, y: 0, z: nz },
            pos: { x: nx, y: 0, z: nz },
          }
        : f,
    );
    this.fieldingControl = {
      ...this.fieldingControl,
      preset: 'custom',
    };
    this.updateFieldingCompliance();
    this.emitSnapshot();
  }

  public applyCustomFieldLayout(positions: Array<{ id: string; x: number; z: number }>): void {
    if (!Array.isArray(positions) || positions.length === 0) return;
    const maxR = 63;
    const byId = new Map(positions.map((p) => [p.id, p]));
    this.fielders = this.fielders.map((f) => {
      if (f.role !== 'fielder') return f;
      const target = byId.get(f.id);
      if (!target) return f;
      const r = Math.hypot(target.x, target.z);
      const scale = r > maxR ? maxR / r : 1;
      const nx = clamp(target.x * scale, -maxR, maxR);
      const nz = clamp(target.z * scale, -maxR, maxR);
      return {
        ...f,
        name: classifyFieldPositionName(nx, nz),
        homePos: { x: nx, y: 0, z: nz },
        pos: { x: nx, y: 0, z: nz },
      };
    });
    this.hydrateFielderAthleticism();
    this.fieldingControl = {
      ...this.fieldingControl,
      preset: 'custom',
    };
    this.updateFieldingCompliance();
    this.emitSnapshot();
  }

  public mirrorFieldOffLeg(): void {
    const mirrored = mirrorFieldPositionsOffLeg(this.fielders);
    this.applyCustomFieldLayout(mirrored);
  }

  public selectFielder(id: string | null): void {
    this.fieldingControl = {
      ...this.fieldingControl,
      selectedFielderId: id,
    };
    this.emitSnapshot();
  }

  public triggerFielderDive(): void {
    if (this.phase !== 'ball_hit') return;
    let target = this.fieldingControl.selectedFielderId
      ? this.fielders.find((f) => f.id === this.fieldingControl.selectedFielderId)
      : undefined;
    if (!target) {
      target = [...this.fielders].sort(
        (a, b) =>
          Math.hypot(a.pos.x - this.ball.pos.x, a.pos.z - this.ball.pos.z) -
          Math.hypot(b.pos.x - this.ball.pos.x, b.pos.z - this.ball.pos.z),
      )[0];
    }
    if (target) {
      const aimX = this.ball.pos.x + this.ball.vel.x * 0.12 - target.pos.x;
      const aimZ = this.ball.pos.z + this.ball.vel.z * 0.12 - target.pos.z;
      const dist = Math.hypot(aimX, aimZ) || 1;
      const dx = aimX / dist;
      const dz = aimZ / dist;
      const agiNorm = clamp(((target.athleticStats?.agility ?? target.skillRating ?? 80) - 50) / 49, 0, 1);
      const radialDist = Math.hypot(this.ball.pos.x, this.ball.pos.z);
      const isDiveCatch = this.ball.bounces === 0 && this.ball.pos.y >= 0.34 && this.ball.pos.y <= 2.5;
      const isSlideStop = !isDiveCatch && target.role === 'fielder' && radialDist >= 39 && this.ball.pos.y <= 0.85;
      const burst =
        (target.role === 'keeper' ? 7.8 : 10.6) *
        (target.speedScale ?? 1.0) *
        (1 + agiNorm * 0.14);
      target.diving = true;
      target.actionVariant = isDiveCatch
        ? 'dive_catch'
        : isSlideStop
          ? 'boundary_slide'
          : 'standard_dive';
      target.diveDuration = isDiveCatch ? 0.49 : isSlideStop ? 0.5 : 0.48;
      target.diveTimer = target.diveDuration;
      target.diveHeight = isDiveCatch ? clamp(this.ball.pos.y * 0.82, 0.5, 1.65) : 0;
      target.diveCooldown = 0;
      target.recoverTimer = 0;
      target.diveDirX = dx;
      target.diveDirZ = dz;
      target.vel.x = dx * burst;
      target.vel.z = dz * burst;
      target.headingAngle = Math.atan2(-dx, -dz);
      target.locomotionState = isDiveCatch ? 'dive_catch' : isSlideStop ? 'slide' : 'dive';
      this.fieldingControl = { ...this.fieldingControl, diveTriggered: true };
      this.emitSnapshot();
    }
  }

  public throwBallToEnd(end: 'batter' | 'bowler'): void {
    if (this.phase !== 'ball_hit') {
      this.fieldingControl = {
        ...this.fieldingControl,
        throwTargetEnd: end,
      };
      this.emitSnapshot();
      return;
    }
    const holder =
      this.fielders.find((f) => f.hasBall) ??
      (this.fieldingControl.selectedFielderId
        ? this.fielders.find((f) => f.id === this.fieldingControl.selectedFielderId)
        : undefined);
    const armNorm = clamp(((holder?.athleticStats?.throwArm ?? holder?.skillRating ?? 80) - 50) / 49, 0, 1);
    const agiNorm = clamp(((holder?.athleticStats?.agility ?? holder?.skillRating ?? 80) - 50) / 49, 0, 1);
    if (holder) {
      const targetZ = end === 'bowler' ? PITCH_CONSTANTS.bowlerStumpsZ : PITCH_CONSTANTS.batterStumpsZ;
      holder.actionVariant = 'direct_hit_throw';
      holder.throwDuration = 0.5;
      holder.throwTimer = 0.5;
      holder.throwTargetEnd = end;
      holder.throwTargetX = 0;
      holder.throwTargetZ = targetZ;
      holder.headingAngle = Math.atan2(-(0 - holder.pos.x), -(targetZ - holder.pos.z));
      holder.diving = false;
      holder.recoverTimer = 0;
      holder.locomotionState = 'direct_hit_throw';
    }
    this.fieldingControl = {
      ...this.fieldingControl,
      throwTargetEnd: end,
      throwPending: true,
      throwProgress: 0,
      throwAccuracy: clamp(0.62 + armNorm * 0.24 + agiNorm * 0.08 + this.difficulty.skillRating * 0.08, 0.58, 0.97),
      throwPower: clamp(0.72 + armNorm * 0.28, 0.7, 1.0),
    };
    this.emitSnapshot();
  }

  public callManualRun(): void {
    if (this.phase !== 'ball_hit' || this.playerRole !== 'batting') return;
    if (!this.runningState.runInProgress) {
      this.runningState = {
        ...this.runningState,
        active: true,
        runInProgress: true,
        callStatus: 'running',
        targetEnd: this.runningState.runsCompleted % 2 === 0 ? 'bowler' : 'batter',
      };
      this.emitSnapshot();
    }
  }

  public cancelManualRun(): void {
    if (!this.runningState.runInProgress) return;
    const goBackTo: 'batter' | 'bowler' =
      this.runningState.targetEnd === 'bowler' ? 'batter' : 'bowler';
    this.runningState = {
      ...this.runningState,
      targetEnd: goBackTo,
      callStatus: 'running',
    };
    this.emitSnapshot();
  }

  public declareTestInnings(): void {
    if (this.mode !== 'test' || this.screen !== 'playing') return;
    if (this.inningsNumber !== 1) return;
    this.lastEventBanner = 'INNINGS DECLARED!';
    this.bannerClearTimer = 2.6;
    this.handleInningsFinished();
    this.emitSnapshot();
  }

  public startSuperOver(): void {
    this.startNewMatch({
      mode: 'super_over',
      oversLimit: 1,
      playerTeamId: this.playerTeamId,
      opponentTeamId: this.opponentTeamId,
      initialRole: 'batting',
      stadiumId: this.stadiumId,
      weatherSelection: this.weatherSelection,
      enableToss: false,
      enableIntro: false,
    });
  }

  public adjustBowlingTarget(dx: number, dz: number): void {
    this.aimTargetX = clamp(this.aimTargetX + dx, -0.9, 0.9);
    this.aimTargetZ = clamp(this.aimTargetZ + dz, -1.8, 8.8);
    this.emitSnapshot();
  }

  public setBowlingTarget(x: number, z: number): void {
    this.aimTargetX = clamp(x, -0.9, 0.9);
    this.aimTargetZ = clamp(z, -1.8, 8.8);
    this.emitSnapshot();
  }

  /** Triggered by Space / Click / Tap Bat / Bowl button */
  public triggerPrimaryAction(): void {
    if (this.screen !== 'playing') return;

    if (this.phase === 'toss') {
      if (!this.toss.callerCall) {
        this.callToss('heads');
      } else if (this.toss.winner === 'player' && !this.toss.decision) {
        this.chooseTossDecision('batting');
      } else {
        this.proceedAfterToss();
      }
      return;
    }

    if (this.phase === 'broadcast_intro') {
      this.dismissBroadcastIntro();
      return;
    }

    if (this.phase === 'innings_break') {
      this.beginSecondInnings();
      return;
    }

    if (this.phase === 'rain_delay') {
      this.skipRainDelay();
      return;
    }

    if (this.phase === 'umpire_appeal') {
      this.umpire = { ...this.umpire, stageTimer: Math.min(this.umpire.stageTimer, 0.02) };
      return;
    }

    if (this.playerRole === 'bowling' && this.phase === 'pre_delivery') {
      this.startDeliveryFromPlayerPlan();
      return;
    }

    if (this.playerRole === 'batting') {
      if (this.phase === 'pre_delivery') {
        if (this.pendingBatterChoice !== null) {
          this.confirmBatterSelection();
          return;
        }
        // Allow impatient players to fast-forward pre_delivery countdown
        this.phaseTimer = Math.min(this.phaseTimer, 0.05);
        return;
      }
      if (this.phase === 'ball_in_flight' && !this.swingAttemptedThisBall) {
        this.swingQueuedTimer = 0.26; // Forgiving 260ms swing input buffer
        this.tryExecutePlayerSwing();
        return;
      }
      if (
        this.phase === 'ball_hit' &&
        this.ball.active &&
        this.ball.age > 0.14 &&
        this.ball.age < 1.1 &&
        this.ball.pos.z > 6.5 &&
        this.ball.pos.z < 11.4 &&
        Math.hypot(this.ball.pos.x, this.ball.pos.y) < 1.35
      ) {
        this.batterSwingTimer = 0.68;
        this.resolveDeadBall({
          runs: 0,
          isWicket: true,
          dismissalKind: 'hit_twice',
          banner: 'OUT! HIT THE BALL TWICE!',
        });
      }
    }
  }

  private getEffectiveDeliveryConfig(): DeliveryConfig {
    const fatigue = this.bowlerFatigueBySlot[this.activeBowlerSlot] ?? 0;
    const actionPaceBonus = this.selectedBowlingAction === 'whippy_sling' ? 2.5 : 0;
    const actionSpinMult = this.selectedBowlingAction === 'spin_loop' ? 1.15 : 1.0;
    const reverseSwingBoost =
      this.ballWear.reverseSwingUnlocked &&
      (this.currentDelivery.type === 'fast' ||
        this.currentDelivery.type === 'inswing' ||
        this.currentDelivery.type === 'outswing' ||
        this.currentDelivery.type === 'reverse_swing')
        ? 1.32
        : 1.0;
    const dewSpinMult = 1 - this.ballWear.dewFactor * 0.22;

    return {
      ...this.currentDelivery,
      paceKmh: clamp(this.currentDelivery.paceKmh + actionPaceBonus - fatigue * 8, 68, 154),
      swingAccel:
        this.currentDelivery.swingAccel *
        this.weather.swingMultiplier *
        reverseSwingBoost,
      spinImpulseX: this.currentDelivery.spinImpulseX * actionSpinMult * dewSpinMult,
      releaseX:
        this.selectedBowlingAction === 'whippy_sling'
          ? this.currentDelivery.releaseX * 1.18
          : this.currentDelivery.releaseX,
    };
  }

  public getBowlerStartZ(): number {
    return this.selectedBowlingAction === 'spin_loop' ? -13.4 : -16.0;
  }

  public getBowlerReleaseX(): number {
    return this.selectedBowlingAction === 'whippy_sling'
      ? this.currentDelivery.releaseX * 1.18
      : this.currentDelivery.releaseX;
  }

  private prepareNextDelivery(skipWeatherRoll = false): void {
    this.lastTiming = null;
    this.lastSwingMeterPos = null;
    if (!skipWeatherRoll) {
      this.lastEventBanner = null;
      this.bannerClearTimer = 0;
      if (
        this.activeCelebration &&
        this.activeCelebration.type !== 'fifty' &&
        this.activeCelebration.type !== 'century' &&
        this.activeCelebration.type !== 'hattrick' &&
        this.activeCelebration.type !== 'five_wickets'
      ) {
        this.activeCelebration = null;
      }
    }

    if (!skipWeatherRoll && this.mode !== 'practice') {
      const transition = evaluateWeatherTransition(
        this.weather,
        this.innings.legalBalls,
        this.stadiumId,
      );
      this.weather = transition.weather;
      const pitchShift = evaluatePitchTransition(this.pitchCondition, {
        legalBalls: this.innings.legalBalls,
        oversLimit: this.oversLimit,
        inningsNumber: this.inningsNumber,
        stadiumId: this.stadiumId,
        weatherCondition: this.weather.condition,
      });
      this.pitchCondition = pitchShift.pitchCondition;

      if (transition.banner) {
        this.lastEventBanner = transition.banner;
        this.bannerClearTimer = transition.triggeredRainDelay ? 3.2 : 2.2;
      } else if (pitchShift.banner) {
        this.lastEventBanner = pitchShift.banner;
        this.bannerClearTimer = 2.2;
      }
      if (transition.triggeredRainDelay) {
        const batTeam = this.getEffectiveTeam(this.innings.battingTeamId);
        const overBallText = formatOvers(this.innings.legalBalls);
        const teamScoreText = `${batTeam.shortName} ${this.innings.runs}/${this.innings.wickets}`;
        this.turningEvents.push({
          id: `turn-rain-${this.inningsNumber}-${this.innings.legalBalls}-${this.weather.rainDelaysCount}`,
          type: 'rain_delay',
          inningsNumber: this.inningsNumber,
          overBallText,
          teamScoreText,
          title: 'Rain Delay · Covers On',
          detail: `Showers halted play at ${overBallText} ov (${teamScoreText}), dampening bounce (${this.weather.bounceMultiplier.toFixed(2)}x) and amplifying air swing (${this.weather.swingMultiplier.toFixed(2)}x).`,
        });
        this.phase = 'rain_delay';
        this.ball.active = false;
        this.emitSnapshot();
        return;
      }
    }

    const shouldPromptNextBatter =
      this.playerRole === 'batting' &&
      !this.autoplay &&
      this.mode !== 'practice' &&
      this.innings.wickets > this.lastHandledWicketPrompt;
    if (shouldPromptNextBatter) {
      this.lastHandledWicketPrompt = this.innings.wickets;
      this.pendingBatterChoice = 'next_batter';
    }

    this.phase = 'pre_delivery';
    this.phaseTimer =
      this.playerRole === 'batting'
        ? this.pendingBatterChoice !== null
          ? 999
          : this.autoplay
            ? 0.45
            : 0.9
        : 999; // Batting auto-bowls after brief readiness pause
    this.autoplayBowlingWaitTimer = 0.55;
    this.bowlerRunUpProgress = 0;
    this.bowlerFollowThroughTimer = -1;
    this.batterSwingTimer = 0;
    this.swingAttemptedThisBall = false;
    this.swingQueuedTimer = 0;
    this.aiShotEvaluatedThisBall = false;
    this.actualBounceX = null;
    this.actualBounceZ = null;
    this.currentBallIsNoBall = false;
    this.stumpsBrokenEnd = null;
    this.stumpsBreakTimer = 0;
    this.activeThrowAttempt = null;
    this.recordedPitchPoint = null;
    this.recordedImpactPoint = null;
    this.minBatDistanceM = 1.2;
    this.hadBatEdgeContact = false;
    this.shotOfferedThisBall = false;
    this.padCheckedThisBall = false;
    this.edgeDeflectedThisBall = false;
    this.runningState = {
      active: false,
      runInProgress: false,
      runsCompleted: 0,
      batterProgress: 0,
      nonStrikerProgress: 0,
      targetEnd: 'bowler',
      callStatus: 'ready',
    };
    this.fieldingControl = {
      ...this.fieldingControl,
      throwPending: false,
      diveTriggered: false,
    };
    this.hydrateFielderAthleticism();
    this.updateFieldingCompliance();

    for (const f of this.fielders) {
      f.hasBall = f.role === 'bowler';
      f.diving = false;
      f.actionVariant = undefined;
      f.diveTimer = 0;
      f.diveDuration = undefined;
      f.diveHeight = undefined;
      f.diveCooldown = 0;
      f.recoverTimer = 0;
      f.diveDirX = undefined;
      f.diveDirZ = undefined;
      f.headingAngle = undefined;
      f.throwTimer = 0;
      f.throwDuration = undefined;
      f.throwTargetEnd = undefined;
      f.throwTargetX = undefined;
      f.throwTargetZ = undefined;
      f.chasing = false;
      f.locomotionState = 'idle';
      f.accel = { x: 0, z: 0 };
      f.vel.x = 0;
      f.vel.y = 0;
      f.vel.z = 0;
      f.pos.x = f.homePos.x;
      f.pos.z = f.homePos.z;
    }

    if (this.playerRole === 'batting') {
      this.currentDelivery = chooseAiDelivery(
        this.innings.legalBalls,
        this.targetRuns,
        this.innings.runs,
        this.difficulty,
      );
      this.aimTargetX = this.currentDelivery.targetX;
      this.aimTargetZ = this.currentDelivery.targetZ;
      this.selectedDeliveryType = this.currentDelivery.type;
    } else {
      const preset = DELIVERY_PRESETS[this.selectedDeliveryType];
      this.currentDelivery = {
        type: this.selectedDeliveryType,
        targetX: this.aimTargetX,
        targetZ: this.aimTargetZ,
        paceKmh: preset.paceKmh,
        swingAccel: preset.swingAccel,
        spinImpulseX: preset.spinImpulseX,
        releaseX: 0.42,
      };
    }

    this.ball = createDeliveryState(this.getEffectiveDeliveryConfig());
    this.ball.active = false;
    // Place ball in bowler's hand at top of bowling mark
    this.ball.pos = {
      x: this.getBowlerReleaseX(),
      y: computeRunUpBallHandHeight(0, this.selectedBowlingAction),
      z: this.getBowlerStartZ(),
    };
    this.ball.trail = [];
  }

  private startDeliveryFromPlayerPlan(): void {
    const preset = DELIVERY_PRESETS[this.selectedDeliveryType];
    this.currentDelivery = {
      type: this.selectedDeliveryType,
      targetX: this.aimTargetX,
      targetZ: this.aimTargetZ,
      paceKmh: preset.paceKmh,
      swingAccel: preset.swingAccel,
      spinImpulseX: preset.spinImpulseX,
      releaseX: 0.42,
    };
    if (
      this.activeCelebration &&
      this.activeCelebration.type !== 'fifty' &&
      this.activeCelebration.type !== 'century' &&
      this.activeCelebration.type !== 'hattrick' &&
      this.activeCelebration.type !== 'five_wickets'
    ) {
      this.activeCelebration = null;
    }
    this.lastTiming = null;
    this.lastSwingMeterPos = null;
    this.phase = 'run_up';
    this.bowlerRunUpProgress = 0;
    this.bowlerFollowThroughTimer = -1;
    this.emitSnapshot();
  }

  private assignBallToFielderHand(fielderId: string, preferredY = 1.05): void {
    for (const f of this.fielders) {
      f.hasBall = false;
    }
    const holder = this.fielders.find((f) => f.id === fielderId);
    if (!holder) return;
    holder.hasBall = true;
    holder.throwTimer = 0;
    holder.throwDuration = undefined;
    if (holder.headingAngle === undefined) {
      holder.headingAngle = Math.atan2(
        -(0 - holder.pos.x),
        -(PITCH_CONSTANTS.batterHitZoneZ - holder.pos.z),
      );
    }
    const yaw = holder.headingAngle;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    this.ball.pos = {
      x: holder.pos.x + fwdX * 0.26,
      y: clamp(preferredY, 0.72, 1.5),
      z: holder.pos.z + fwdZ * 0.26,
    };
    this.ball.vel = { x: 0, y: 0, z: 0 };
    const lastTrail = this.ball.trail[this.ball.trail.length - 1];
    if (
      !lastTrail ||
      Math.hypot(
        this.ball.pos.x - lastTrail.x,
        this.ball.pos.y - lastTrail.y,
        this.ball.pos.z - lastTrail.z,
      ) > 0.08
    ) {
      this.ball.trail.push({ ...this.ball.pos });
      if (this.ball.trail.length > 72) {
        this.ball.trail.shift();
      }
    }
  }

  private releaseBall(): void {
    for (const f of this.fielders) {
      f.hasBall = false;
    }
    const effectiveDelivery = this.getEffectiveDeliveryConfig();
    this.ball = createDeliveryState(effectiveDelivery);
    this.ball.active = true;
    this.recordedPitchPoint = null;
    this.recordedImpactPoint = null;
    this.minBatDistanceM = 1.2;
    this.hadBatEdgeContact = false;
    this.shotOfferedThisBall = false;
    this.padCheckedThisBall = false;
    this.lastBallSpeedKmh = Math.round(this.currentDelivery.paceKmh);
    this.lastTiming = null;
    this.lastSwingMeterPos = null;
    this.lastEventBanner = null;
    this.bannerClearTimer = 0;
    this.activeCelebration = null;
    this.phase = 'ball_in_flight';
    this.phaseTimer = 0;
    this.bowlerFollowThroughTimer = 0;
    this.emitSnapshot();
  }

  private getStrikerHand(): 'RHB' | 'LHB' {
    if (
      this.mode === 'career' &&
      this.careerPro.created &&
      this.playerRole === 'batting' &&
      this.innings.strikerSlot === 0
    ) {
      return this.careerPro.battingHand;
    }
    const battingTeam = this.innings?.battingTeamId;
    const activeSlot = this.innings?.strikerSlot ?? 0;
    const rec = this.playerDatabase?.records?.find(
      (r) => r.teamId === battingTeam && r.battingSlot === activeSlot,
    );
    return rec?.battingStyle ?? 'RHB';
  }

  private getCurrentPitchBounceScale(): number {
    return (
      getStadiumById(this.stadiumId).pitchBounceScale *
      this.weather.bounceMultiplier *
      this.pitchCondition.bounceMultiplier
    );
  }

  private computeSwingProgressFromOffset(timeOffsetSec: number): number {
    // timeOffsetSec < 0 = early (before batterHitZoneZ), 0 = ideal contact (0.50), > 0 = late
    return clamp(0.5 + timeOffsetSec / 1.1, 0.02, 0.98);
  }

  private computeSwingMeter(): { open: boolean; progress: number } {
    if (this.phase !== 'ball_in_flight' || this.ball.hitByBat) {
      return { open: false, progress: 0 };
    }
    const distToHit = PITCH_CONSTANTS.batterHitZoneZ - this.ball.pos.z;
    const vz = Math.max(12, this.ball.vel.z);
    const timeToHit = distToHit / vz;
    if (timeToHit > 0.95 || timeToHit < -0.28) {
      return { open: false, progress: 0 };
    }
    return {
      open: true,
      progress: this.computeSwingProgressFromOffset(-timeToHit),
    };
  }

  private tryExecutePlayerSwing(): void {
    if (this.swingAttemptedThisBall || this.ball.hitByBat) return;
    const vz = Math.max(12, this.ball.vel.z);
    const timeOffsetSec = (this.ball.pos.z - PITCH_CONSTANTS.batterHitZoneZ) / vz;

    // Wait while buffered if ball is still far away
    if (timeOffsetSec < -0.27) return;

    this.swingAttemptedThisBall = true;
    this.shotOfferedThisBall = true;
    this.swingQueuedTimer = 0;
    this.batterSwingTimer = 0.68;
    this.lastSwingMeterPos = this.computeSwingProgressFromOffset(timeOffsetSec);

    const powerScale =
      this.settings.battingControlMode === 'timing_power'
        ? 0.72 + this.battingConfidence.powerMeterProgress * 0.48
        : 1.0;
    this.battingConfidence = {
      ...this.battingConfidence,
      lastPowerScale: Number(powerScale.toFixed(2)),
    };

    const effectiveShotStyle: ShotStyle = this.settings.manualShotSelection
      ? this.battingConfidence.shotStyle
      : this.battingConfidence.shotStyle !== 'auto'
        ? this.battingConfidence.shotStyle
        : 'auto';

    const resolvedVisualStyle = resolveEffectiveShotStyle({
      shotStyle: effectiveShotStyle,
      directionDeg: this.selectedShotAngleDeg,
      footwork: this.footwork,
      lofted: this.loftedShot,
      ballBounceZ: this.actualBounceZ ?? this.currentDelivery.targetZ,
      powerScale,
    });
    this.activeShotVisual = {
      shotStyle: resolvedVisualStyle,
      directionDeg: this.selectedShotAngleDeg,
      footwork: this.footwork,
      lofted: this.loftedShot,
      durationSec: 0.68,
    };

    // Rare Hit-Wicket infringement on ultra-late back-foot pull/hook inside crease
    if (
      timeOffsetSec > 0.21 &&
      this.footwork === 'back' &&
      (effectiveShotStyle === 'hook' || effectiveShotStyle === 'pull' || effectiveShotStyle === 'late_cut') &&
      Math.random() < 0.08
    ) {
      this.stumpsBrokenEnd = 'batter';
      this.stumpsBreakTimer = 0;
      cricketAudio.playStumpsHit();
      this.resolveDeadBall({
        runs: 0,
        isWicket: true,
        dismissalKind: 'hit_wicket',
        banner: 'HIT WICKET!',
      });
      return;
    }

    const confidenceAssist = 0.94 + this.battingConfidence.confidence * 0.0014;
    const impact = evaluateBatBallImpact(
      this.ball,
      {
        directionDeg: this.selectedShotAngleDeg,
        lofted: this.loftedShot,
        footwork: this.footwork,
        timingOffsetSec: timeOffsetSec,
        shotStyle: effectiveShotStyle,
        powerScale,
      },
      0,
      this.difficulty.playerTimingAssistFactor * confidenceAssist,
    );

    this.performanceProfile = appendTimingSample(this.performanceProfile, impact.timing);
    savePerformanceProfile(this.performanceProfile);
    this.difficulty = this.computeEffectiveDifficulty();

    if (impact.connected) {
      this.onBatConnected(impact.timing, impact.exitSpeedMs);
    } else {
      this.lastTiming = 'miss';
    }
    this.emitSnapshot();
  }

  private onBatConnected(timing: TimingQuality, exitSpeedMs: number): void {
    this.phase = 'ball_hit';
    this.lastTiming = timing;
    this.ball.age = 0;
    const isEdge = timing === 'edge';
    if (isEdge) {
      this.hadBatEdgeContact = true;
    }
    if (!this.recordedImpactPoint || isEdge) {
      this.recordedImpactPoint = { ...this.ball.pos };
    }
    cricketAudio.playBatCrack(clamp(exitSpeedMs / 36, 0.4, 1.25), isEdge);

    if (timing === 'perfect') {
      this.hitstopTimer = 0.045;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
      this.practiceStreak += 1;
      this.practiceBestStreak = Math.max(this.practiceBestStreak, this.practiceStreak);
    } else if (timing === 'good') {
      this.hitstopTimer = 0.025;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
      this.practiceStreak += 1;
      this.practiceBestStreak = Math.max(this.practiceBestStreak, this.practiceStreak);
    } else {
      this.practiceStreak = 0;
    }

    if (this.mode === 'practice') {
      this.practiceHits += 1;
    }

    this.onFxEvent?.({
      type: 'bat_hit',
      x: this.ball.pos.x,
      y: this.ball.pos.y,
      z: this.ball.pos.z,
      intensity: timing === 'perfect' ? 1.0 : 0.55,
      colorHex: timing === 'perfect' ? 0xfbbf24 : 0xf8fafc,
    });
  }

  private beginUmpireAppeal(
    reason: UmpireAppealReason,
    outProbability: number,
    context: {
      reason: UmpireAppealReason;
      fielderPositionId?: string;
      fielderName?: string;
      notOutRuns: number;
      notOutExtraType?: 'bye' | 'leg_bye';
      fairCatchValid?: boolean;
    },
  ): void {
    this.phase = 'umpire_appeal';
    this.ball.active = false;
    this.pendingAppealContext = context;
    this.umpire = startUmpireAppeal(this.umpire, reason, outProbability);
    this.lastEventBanner = 'HOWZAT?! · UMPIRE APPEAL';
    this.bannerClearTimer = 2.0;
    cricketAudio.playAppealShout();
    this.emitSnapshot();
  }

  private resolveDeadBall(outcome: {
    runs: number;
    isWicket: boolean;
    isWide?: boolean;
    isNoBall?: boolean;
    extraType?: 'bye' | 'leg_bye' | 'penalty';
    dismissalKind?:
      | 'bowled'
      | 'caught'
      | 'lbw'
      | 'stumped'
      | 'run_out'
      | 'hit_wicket'
      | 'caught_and_bowled'
      | 'hit_twice'
      | 'obstructing'
      | 'timed_out';
    fielderPositionId?: string;
    fielderName?: string;
    droppedCatchBy?: string;
    runSavingStopBy?: string;
    boundarySaveBy?: string;
    isDirectHitRunOut?: boolean;
    isBoundaryFour?: boolean;
    isBoundarySix?: boolean;
    banner: string;
  }): void {
    this.phase = 'dead_ball';
    this.phaseTimer = 1.55;
    this.ball.active = false;
    this.activeThrowAttempt = null;
    if (this.runningState.runInProgress) {
      this.runningState = {
        ...this.runningState,
        runInProgress: false,
        callStatus: this.runningState.active ? 'safe' : this.runningState.callStatus,
      };
    }
    const lang = this.settings.commentaryLanguage;
    const localizedBanner = outcome.isBoundarySix
      ? localizeBanner('six', lang, outcome.banner)
      : outcome.isBoundaryFour
        ? localizeBanner('four', lang, outcome.banner)
        : outcome.isWicket
          ? localizeBanner('wicket', lang, outcome.banner)
          : outcome.isWide
            ? localizeBanner('wide', lang, outcome.banner)
            : outcome.isNoBall
              ? localizeBanner('noball', lang, outcome.banner)
              : outcome.runs === 0
                ? localizeBanner('dot', lang, outcome.banner)
                : outcome.banner;
    this.lastEventBanner = localizedBanner;
    this.bannerClearTimer = this.phaseTimer;

    if (outcome.isBoundarySix) {
      this.umpire = setUmpireDeliverySignal(this.umpire, 'six');
      cricketAudio.playCrowdCheer('six');
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.65);
      if (this.mode === 'practice') this.practiceSixes += 1;
      this.onFxEvent?.({
        type: 'boundary',
        x: this.ball.pos.x,
        y: 1.5,
        z: this.ball.pos.z,
        intensity: 1,
        colorHex: 0xf59e0b,
      });
    } else if (outcome.isBoundaryFour) {
      this.umpire = setUmpireDeliverySignal(this.umpire, 'four');
      cricketAudio.playCrowdCheer('boundary');
      this.onFxEvent?.({
        type: 'boundary',
        x: this.ball.pos.x,
        y: 0.6,
        z: this.ball.pos.z,
        intensity: 0.75,
        colorHex: 0x38bdf8,
      });
    } else if (outcome.isWide) {
      this.umpire = setUmpireDeliverySignal(this.umpire, 'wide');
    } else if (outcome.isWicket) {
      if (this.umpire.appealStage !== 'decided') {
        this.umpire = setUmpireDeliverySignal(this.umpire, 'out');
      }
      cricketAudio.playCrowdCheer('wicket');
      this.practiceStreak = 0;
      this.onFxEvent?.({
        type: 'wicket',
        x: 0,
        y: 0.5,
        z: PITCH_CONSTANTS.batterStumpsZ,
        intensity: 1,
        colorHex: 0xef4444,
      });
    }

    // Update Batting Confidence & Pressure
    if (outcome.isWicket) {
      this.battingConfidence = {
        ...this.battingConfidence,
        confidence: 46,
        pressure: clamp(this.battingConfidence.pressure + 12, 0, 100),
      };
    } else if (outcome.isBoundarySix) {
      this.battingConfidence = {
        ...this.battingConfidence,
        confidence: clamp(this.battingConfidence.confidence + 12, 10, 100),
        pressure: clamp(this.battingConfidence.pressure - 10, 0, 100),
      };
    } else if (outcome.isBoundaryFour) {
      this.battingConfidence = {
        ...this.battingConfidence,
        confidence: clamp(this.battingConfidence.confidence + 7, 10, 100),
        pressure: clamp(this.battingConfidence.pressure - 6, 0, 100),
      };
    } else if (outcome.runs > 0) {
      this.battingConfidence = {
        ...this.battingConfidence,
        confidence: clamp(this.battingConfidence.confidence + 2, 10, 100),
        pressure: clamp(this.battingConfidence.pressure - 2, 0, 100),
      };
    } else if (!outcome.isWide && !outcome.isNoBall) {
      this.battingConfidence = {
        ...this.battingConfidence,
        confidence: clamp(this.battingConfidence.confidence - 4, 10, 100),
        pressure: clamp(this.battingConfidence.pressure + 5, 0, 100),
      };
    }

    // Update Ball Wear, Reverse Swing, Dew & Bowler Fatigue
    if (this.customRules.ballWearEnabled) {
      const nextWear = clamp(this.ballWear.wear + 0.022, 0, 1);
      this.ballWear = {
        ...this.ballWear,
        wear: nextWear,
        reverseSwingUnlocked: nextWear >= 0.48,
        dewFactor:
          this.customRules.dewEnabled &&
          (this.inningsNumber === 2 ||
            this.settings.timeOfDayOverride === 'night' ||
            getStadiumById(this.stadiumId).timeOfDay === 'night')
            ? clamp(this.ballWear.dewFactor + 0.012, 0, 0.85)
            : this.ballWear.dewFactor,
      };
    }

    const activeSlot = this.innings.bowlers[this.activeBowlerSlot]
      ? this.activeBowlerSlot
      : getActiveBowlerIndex(this.innings.legalBalls, this.oversLimit);
    this.activeBowlerSlot = activeSlot;
    this.bowlerFatigueBySlot = {
      ...this.bowlerFatigueBySlot,
      [activeSlot]: clamp((this.bowlerFatigueBySlot[activeSlot] ?? 0) + 0.055, 0, 1),
    };

    const pitchX = this.actualBounceX ?? this.currentDelivery.targetX;
    const pitchZ = this.actualBounceZ ?? this.currentDelivery.targetZ;

    let shotAngleDeg: number | undefined;
    let shotDistanceM: number | undefined;
    if (this.ball.hitByBat) {
      const dx = this.ball.pos.x;
      const dz = this.ball.pos.z - PITCH_CONSTANTS.batterHitZoneZ;
      shotDistanceM = Math.hypot(dx, dz);
      shotAngleDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
    }

    const prevInnings = this.innings;
    const eventBallIndex = prevInnings.legalBalls + prevInnings.wides + 1;
    const outcomeMeta = {
      isNoBall: outcome.isNoBall ?? this.currentBallIsNoBall,
      pitchX,
      pitchZ,
      deliveryType: this.currentDelivery.type,
      speedKmh: this.currentDelivery.paceKmh,
      shotAngleDeg,
      shotDistanceM,
      targetRuns: this.targetRuns,
      bowlerIdxOverride: activeSlot,
    };
    this.innings = applyBallResultToInnings(this.innings, {
      ...outcome,
      ...outcomeMeta,
    });

    if (this.innings.legalBalls > 0 && this.innings.legalBalls % 6 === 0) {
      const totalBowlers = Math.max(1, Object.keys(this.innings.bowlers).length);
      const autoPoolCount = Math.min(
        totalBowlers,
        this.oversLimit <= 2 ? 2 : this.oversLimit <= 5 ? 3 : 4,
      );
      const nextSlot =
        typeof this.innings.activeBowlerSlot === 'number' && this.innings.bowlers[this.innings.activeBowlerSlot]
          ? this.innings.activeBowlerSlot
          : getNextBowlerIndex(this.innings.legalBalls, this.oversLimit, activeSlot, autoPoolCount);
      this.activeBowlerSlot = nextSlot;
      const rested: Record<number, number> = { ...this.bowlerFatigueBySlot };
      for (const k of Object.keys(rested)) {
        const idx = Number(k);
        if (idx !== activeSlot) {
          rested[idx] = clamp(rested[idx] - 0.04, 0, 1);
        }
      }
      this.bowlerFatigueBySlot = rested;
    }
    this.updateFieldingCompliance();
    if (this.mode !== 'practice') {
      this.pitchCondition = advancePitchWearAfterDelivery(this.pitchCondition, {
        pitchX,
        pitchZ,
        deliveryType: this.currentDelivery.type,
        legalBalls: this.innings.legalBalls,
        oversLimit: this.oversLimit,
        inningsNumber: this.inningsNumber,
        weatherCondition: this.weather.condition,
        isDynamicSurface: this.settings.pitchPreference === 'dynamic',
      });
    }

    const newHighlights = buildHighlightsFromBallEvent({
      inningsNumber: this.inningsNumber,
      prevInnings,
      nextInnings: this.innings,
      runsScored: outcome.runs,
      isWicket: outcome.isWicket,
      isBoundaryFour: outcome.isBoundaryFour,
      isBoundarySix: outcome.isBoundarySix,
      dismissalBanner: outcome.banner,
      deliveryType: this.currentDelivery.type,
      speedKmh: this.currentDelivery.paceKmh,
      shotDistanceM,
      shotAngleDeg,
      pitchPoint: this.recordedPitchPoint
        ? { ...this.recordedPitchPoint }
        : { x: pitchX, y: PITCH_CONSTANTS.ballRadius, z: pitchZ },
      impactPoint: this.recordedImpactPoint ? { ...this.recordedImpactPoint } : null,
      createdAtBallIndex: eventBallIndex,
    });
    if (newHighlights.length > 0) {
      this.highlights = [...newHighlights, ...this.highlights];
    }

    const cel = detectCelebrationEvent({
      prevInnings,
      nextInnings: this.innings,
      isBoundaryFour: outcome.isBoundaryFour,
      isBoundarySix: outcome.isBoundarySix,
      isWicket: outcome.isWicket,
      dismissalBanner: outcome.banner,
    });
    if (cel) {
      const isMilestoneCel =
        cel.type === 'fifty' ||
        cel.type === 'century' ||
        cel.type === 'hattrick' ||
        cel.type === 'five_wickets';
      if (isMilestoneCel) {
        this.activeCelebration = cel;
        this.phaseTimer = Math.max(this.phaseTimer, cel.durationSec * 0.85);
        this.lastEventBanner = cel.title;
        this.bannerClearTimer = Math.max(this.bannerClearTimer, cel.durationSec);
        cricketAudio.playCelebrationFanfare('milestone');
      } else {
        const displayDuration = Math.max(this.phaseTimer, cel.durationSec);
        this.phaseTimer = displayDuration;
        this.bannerClearTimer = displayDuration;
        this.activeCelebration = {
          ...cel,
          remainingSec: displayDuration,
          durationSec: displayDuration,
        };
      }
      if (
        cel.type === 'six' ||
        cel.type === 'fifty' ||
        cel.type === 'century' ||
        cel.type === 'hattrick' ||
        cel.type === 'five_wickets'
      ) {
        this.onFxEvent?.({ type: 'firework', x: -24, y: 22, z: 54, intensity: 1, colorHex: 0xfbbf24 });
        this.onFxEvent?.({ type: 'firework', x: 24, y: 24, z: 54, intensity: 1, colorHex: 0x38bdf8 });
      }
    }

    const { strikerName, bowlerName } = getActivePlayerNames(prevInnings, activeSlot);
    const shotLabel = SHOT_STYLE_OPTIONS.find((s) => s.id === this.battingConfidence.shotStyle)?.label;
    const isMilestoneCel = Boolean(
      cel &&
        (cel.type === 'fifty' ||
          cel.type === 'century' ||
          cel.type === 'hattrick' ||
          cel.type === 'five_wickets'),
    );

    const maxWickets = this.superOverActive
      ? 2
      : this.mode === 'custom'
        ? this.customRules.wicketsLimit
        : 10;
    const unlimited = this.mode === 'practice';
    const reachedCustomWickets = !unlimited && this.innings.wickets >= maxWickets;
    const inningsFinished =
      reachedCustomWickets || isInningsComplete(this.innings, this.targetRuns, unlimited);

    const isDotBall =
      !outcome.isWicket &&
      !outcome.isBoundaryFour &&
      !outcome.isBoundarySix &&
      !outcome.isWide &&
      !outcome.isNoBall &&
      outcome.runs === 0;
    const shouldSpeakBall = !isDotBall || (!this.autoplay && eventBallIndex % 2 === 1);

    const spokenBallLine = shouldSpeakBall
      ? buildSpokenCommentaryLine({
          lang,
          strikerName,
          bowlerName,
          runs: outcome.runs,
          isWicket: outcome.isWicket,
          isWide: outcome.isWide,
          isNoBall: outcome.isNoBall ?? this.currentBallIsNoBall,
          isBoundaryFour: outcome.isBoundaryFour,
          isBoundarySix: outcome.isBoundarySix,
          dismissalText: outcome.banner,
          shotLabel,
        })
      : '';

    if (inningsFinished) {
      const importantPrefix =
        outcome.isWicket || outcome.isBoundarySix || outcome.isBoundaryFour
          ? spokenBallLine
          : undefined;
      this.handleInningsFinished(importantPrefix);
    } else if (isMilestoneCel && cel) {
      const milestoneLine = cel.subtitle ? `${cel.title}. ${cel.subtitle}` : cel.title;
      cricketAudio.speakCommentary(milestoneLine, lang, 'high');
    } else if (spokenBallLine) {
      const priority =
        outcome.isWicket || outcome.isBoundarySix || outcome.isBoundaryFour ? 'high' : 'normal';
      cricketAudio.speakCommentary(spokenBallLine, lang, priority);
    }

    this.syncPlayerDatabase(true);
    this.emitSnapshot();
  }

  private handleInningsFinished(ballCallPrefix?: string): void {
    const lang = this.settings.commentaryLanguage;
    if (this.inningsNumber === 1) {
      this.firstInnings = this.innings;
      this.firstInningsScore = this.innings.runs;
      this.targetRuns = this.firstInningsScore + 1;
      this.phase = 'innings_break';
      this.phaseTimer = 3.5;
      this.lastEventBanner = `INNINGS BREAK · TARGET ${this.targetRuns}`;
      this.bannerClearTimer = 3.5;
      const breakLine =
        lang === 'hi'
          ? `पारी समाप्त। लक्ष्य ${this.targetRuns} रन।`
          : lang === 'es'
            ? `Fin de la entrada. El objetivo es ${this.targetRuns} carreras.`
            : `Innings break. Target is ${this.targetRuns} runs.`;
      cricketAudio.speakCommentary(
        ballCallPrefix ? `${ballCallPrefix} ${breakLine}` : breakLine,
        lang,
        'high',
      );
    } else {
      // Match Over!
      const chasingWon = this.innings.runs >= (this.targetRuns ?? 9999);
      const tied = this.innings.runs === this.firstInningsScore;

      const chasingTeam = this.getEffectiveTeam(this.innings.battingTeamId);
      const defendingTeam = this.getEffectiveTeam(this.innings.bowlingTeamId);

      if (tied) {
        this.matchResultTitle = this.mode === 'test' ? 'Test Match Drawn!' : 'Match Tied!';
        this.matchResultDetail = `Both sides finished level on ${this.firstInningsScore} runs.`;
        this.matchResultMargin = this.mode === 'test' ? 'Match Drawn' : 'Scores Level';
      } else if (chasingWon) {
        const maxWickets = this.superOverActive
          ? 2
          : this.mode === 'custom'
            ? this.customRules.wicketsLimit
            : 10;
        const wktsLeft = Math.max(1, maxWickets - this.innings.wickets);
        this.matchResultMargin = `${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
        this.matchResultTitle = `${chasingTeam.name} Win!`;
        this.matchResultDetail = `Chased ${this.targetRuns} with ${this.matchResultMargin} remaining.`;
      } else {
        const margin = this.firstInningsScore - this.innings.runs;
        this.matchResultMargin = `${margin} run${margin === 1 ? '' : 's'}`;
        this.matchResultTitle = `${defendingTeam.name} Win!`;
        this.matchResultDetail = `Defended ${this.firstInningsScore} to win by ${this.matchResultMargin}.`;
      }

      const playerWon =
        (chasingWon && chasingTeam.id === this.playerTeamId) ||
        (!chasingWon && !tied && defendingTeam.id === this.playerTeamId);

      this.matchResultOutcome = tied ? 'tied' : playerWon ? 'won' : 'lost';

      const matchResultCode: 'W' | 'L' | 'T' = tied ? 'T' : playerWon ? 'W' : 'L';
      this.performanceProfile = appendMatchResult(this.performanceProfile, matchResultCode);
      savePerformanceProfile(this.performanceProfile);
      this.difficulty = this.computeEffectiveDifficulty();

      if (this.mode !== 'practice') {
        const completedInnings = this.firstInnings ? [this.firstInnings, this.innings] : [this.innings];
        this.careerStats = commitMatchToCareer(this.careerStats, completedInnings);
        saveCareerStats(this.careerStats);
      }

      if (this.careerPro.created && !this.careerPro.retired && this.mode !== 'practice') {
        const proRecord = this.playerDatabase.records.find(
          (r) => r.teamId === this.playerTeamId && r.playerName === this.careerPro.name,
        );
        const runs = proRecord?.batting.runs ?? 0;
        const wkts = proRecord?.bowling.wickets ?? 0;
        this.careerPro = applyMatchToCareerPro(this.careerPro, runs, wkts);
        saveCareerPro(this.careerPro);
      }

      if (this.mode === 'tournament' && this.tournament) {
        const activeMatch = this.tournament.matches[this.tournament.currentMatchIndex];
        const firstInn = this.firstInnings;
        const secondInn = this.innings;
        const scoreForTeam = (teamId: string) => {
          const inn =
            firstInn?.battingTeamId === teamId
              ? firstInn
              : secondInn.battingTeamId === teamId
                ? secondInn
                : null;
          if (!inn) return null;
          return {
            teamId,
            runs: inn.runs,
            wickets: inn.wickets,
            legalBalls: inn.legalBalls,
            allOut: inn.wickets >= 10,
          };
        };
        this.tournament = advanceTournamentAfterPlayerMatch(
          this.tournament,
          playerWon,
          this.matchResultDetail ?? '',
          {
            outcome: tied ? 'TIE' : 'WIN',
            winnerId: tied ? null : playerWon ? this.playerTeamId : this.opponentTeamId,
            superOverWinnerId: tied ? this.playerTeamId : null,
            teamAScore: activeMatch ? scoreForTeam(activeMatch.teamAId) : null,
            teamBScore: activeMatch ? scoreForTeam(activeMatch.teamBId) : null,
          },
        );
      }

      const isChamp = Boolean(
        this.tournament?.championId && this.tournament.championId === this.playerTeamId,
      );
      this.activeCelebration = createVictoryCelebration(
        this.matchResultTitle ?? 'Match Complete',
        this.matchResultDetail ?? '',
        isChamp,
      );
      if (playerWon || tied) {
        cricketAudio.playCelebrationFanfare('victory');
        this.onFxEvent?.({ type: 'firework', x: -30, y: 24, z: 58, intensity: 1.2, colorHex: 0xfbbf24 });
        this.onFxEvent?.({ type: 'firework', x: 0, y: 28, z: 62, intensity: 1.2, colorHex: 0x38bdf8 });
        this.onFxEvent?.({ type: 'firework', x: 30, y: 24, z: 58, intensity: 1.2, colorHex: 0xf43f5e });
      }

      const resultLine = `${this.matchResultTitle ?? 'Match complete.'} ${this.matchResultDetail ?? ''}`.trim();
      cricketAudio.speakCommentary(
        ballCallPrefix ? `${ballCallPrefix} ${resultLine}` : resultLine,
        lang,
        'high',
      );

      this.screen = 'gameover';
    }
  }

  public beginSecondInnings(): void {
    this.inningsNumber = 2;
    this.testInningsCount = 2;
    if (this.mode === 'local2p') {
      this.playerRole = 'batting';
      this.local2pActivePlayer = 2;
    } else {
      this.playerRole = this.playerRole === 'batting' ? 'bowling' : 'batting';
    }
    const nextBatting = this.innings.bowlingTeamId;
    const nextBowling = this.innings.battingTeamId;
    if (this.mode === 'local2p') {
      this.local2pTurnLabel = `${this.getEffectiveTeam(nextBatting).shortName} (P2) Chasing`;
    }
    const batRoster = this.getEffectiveRoster(nextBatting);
    const bowlRoster = this.getEffectiveRoster(nextBowling);
    this.innings = createInitialInnings(
      nextBatting,
      nextBowling,
      this.oversLimit,
      batRoster.batters,
      bowlRoster.bowlers,
    );
    this.activeCelebration = null;
    this.pendingAppealContext = null;
    this.bowlerFatigueBySlot = {};
    this.activeBowlerSlot = 0;
    this.lastHandledWicketPrompt = 0;
    this.pendingBatterChoice =
      this.playerRole === 'batting' &&
      !this.autoplay &&
      this.mode !== 'practice'
        ? 'openers'
        : null;
    this.umpire = {
      ...this.umpire,
      signal: 'idle',
      appealStage: 'none',
      appealReason: null,
      decision: null,
      stageTimer: 0,
      signalTimer: 0,
    };
    const pitchShift = evaluatePitchTransition(this.pitchCondition, {
      legalBalls: 0,
      oversLimit: this.oversLimit,
      inningsNumber: 2,
      stadiumId: this.stadiumId,
      weatherCondition: this.weather.condition,
      forceEvaluate: true,
    });
    this.pitchCondition = pitchShift.pitchCondition;
    if (pitchShift.banner) {
      this.lastEventBanner = pitchShift.banner;
      this.bannerClearTimer = 2.2;
    }
    const ppOvers2 =
      this.mode === 'custom'
        ? this.customRules.powerplayOvers
        : Math.max(1, Math.ceil(this.oversLimit * 0.3));
    const startPreset2: FieldPreset = this.mode !== 'practice' && ppOvers2 > 0 ? 'powerplay' : 'balanced';
    this.fielders = generateFieldersForPreset(
      startPreset2,
      this.mode !== 'practice' && ppOvers2 > 0,
    );
    this.hydrateFielderAthleticism();
    this.fieldingControl = {
      ...this.fieldingControl,
      preset: startPreset2,
      selectedFielderId: null,
      throwPending: false,
      diveTriggered: false,
    };
    this.updateFieldingCompliance();
    this.syncPlayerDatabase(true);
    this.prepareNextDelivery(true);
    this.emitSnapshot();
  }

  public step(rawDt: number): void {
    if (this.screen !== 'playing') return;
    const baseDt = Math.min(rawDt, 0.05);
    const passes = this.autoplay && this.autoplaySpeed === 2 ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      if (this.screen !== 'playing') break;
      this.stepSimulation(baseDt);
    }
  }

  private stepSimulation(dt: number): void {

    if (this.bannerClearTimer > 0) {
      this.bannerClearTimer = Math.max(0, this.bannerClearTimer - dt);
      if (this.bannerClearTimer === 0) {
        this.lastEventBanner = null;
        this.emitSnapshot();
      }
    }

    if (this.activeCelebration) {
      this.activeCelebration.remainingSec = Math.max(0, this.activeCelebration.remainingSec - dt);
      if (this.activeCelebration.remainingSec === 0) {
        this.activeCelebration = null;
        this.emitSnapshot();
      }
    }

    if (this.cameraTrauma > 0) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
    }

    if (this.batterSwingTimer > 0) {
      this.batterSwingTimer = Math.max(0, this.batterSwingTimer - dt);
    }

    if (this.bowlerFollowThroughTimer >= 0) {
      this.bowlerFollowThroughTimer += dt;
      if (this.bowlerFollowThroughTimer >= 2.2) {
        this.bowlerFollowThroughTimer = -1;
      }
    }

    if (this.stumpsBrokenEnd) {
      this.stumpsBreakTimer += dt;
    }

    // Step umpire appeal & signal timers
    const umpireStep = stepUmpireTimers(this.umpire, dt);
    this.umpire = umpireStep.umpire;
    if (this.phase === 'umpire_appeal') {
      if (umpireStep.decisionTriggered) {
        const decision = umpireStep.decisionTriggered;
        const ctx = this.pendingAppealContext;
        this.pendingAppealContext = null;
        cricketAudio.playUmpireDecision(decision);

        const reason = ctx?.reason ?? 'lbw';

        if (decision === 'out') {
          const kind:
            | 'lbw'
            | 'caught'
            | 'run_out'
            | 'stumped' =
            reason === 'lbw'
              ? 'lbw'
              : reason === 'run_out'
                ? 'run_out'
                : reason === 'stumped'
                  ? 'stumped'
                  : 'caught';
          const banner =
            reason === 'lbw'
              ? 'OUT! LBW!'
              : reason === 'run_out'
                ? `OUT! RUN OUT (${ctx?.fielderName ?? 'Fielder'})`
                : reason === 'stumped'
                  ? 'OUT! STUMPED!'
                  : ctx?.fielderName
                    ? `OUT! CAUGHT (${ctx.fielderName})`
                    : 'OUT! CAUGHT BEHIND!';
          this.resolveDeadBall({
            runs: 0,
            isWicket: true,
            dismissalKind: kind,
            fielderPositionId: ctx?.fielderPositionId,
            fielderName: ctx?.fielderName,
            banner,
          });
        } else {
          this.resolveDeadBall({
            runs: ctx?.notOutRuns ?? 0,
            isWicket: false,
            extraType: ctx?.notOutExtraType,
            banner: 'NOT OUT! APPEAL TURNED DOWN',
          });
        }
      } else {
        this.hudSyncAccumulator += dt;
        if (this.hudSyncAccumulator >= 0.06) {
          this.hudSyncAccumulator = 0;
          this.emitSnapshot();
        }
      }
      return;
    }

    // Hitstop freezes simulation physics briefly on crisp impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.phase === 'pre_delivery') {
      if (this.playerRole === 'batting') {
        if (this.pendingBatterChoice !== null) {
          return;
        }
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.lastTiming = null;
          this.lastSwingMeterPos = null;
          if (
            this.activeCelebration &&
            this.activeCelebration.type !== 'fifty' &&
            this.activeCelebration.type !== 'century' &&
            this.activeCelebration.type !== 'hattrick' &&
            this.activeCelebration.type !== 'five_wickets'
          ) {
            this.activeCelebration = null;
          }
          this.phase = 'run_up';
          this.bowlerRunUpProgress = 0;
          this.bowlerFollowThroughTimer = -1;
          this.emitSnapshot();
        }
      } else if (this.autoplay) {
        this.autoplayBowlingWaitTimer -= dt;
        if (this.autoplayBowlingWaitTimer <= 0) {
          const plan = chooseAiDelivery(
            this.innings.legalBalls,
            this.targetRuns,
            this.innings.runs,
            this.difficulty,
          );
          this.selectedDeliveryType = plan.type;
          this.aimTargetX = plan.targetX;
          this.aimTargetZ = plan.targetZ;
          this.currentDelivery = plan;
          this.lastTiming = null;
          this.lastSwingMeterPos = null;
          if (
            this.activeCelebration &&
            this.activeCelebration.type !== 'fifty' &&
            this.activeCelebration.type !== 'century' &&
            this.activeCelebration.type !== 'hattrick' &&
            this.activeCelebration.type !== 'five_wickets'
          ) {
            this.activeCelebration = null;
          }
          this.phase = 'run_up';
          this.bowlerRunUpProgress = 0;
          this.bowlerFollowThroughTimer = -1;
          this.emitSnapshot();
        }
      }
      return;
    }

    if (this.phase === 'run_up') {
      this.bowlerRunUpProgress += dt * 0.95;
      // Sync ball in bowler's hand during run-up
      const startZ = this.getBowlerStartZ();
      const zPos = startZ + this.bowlerRunUpProgress * (-9.85 - startZ);
      this.ball.pos.x = this.getBowlerReleaseX();
      this.ball.pos.y = computeRunUpBallHandHeight(this.bowlerRunUpProgress, this.selectedBowlingAction);
      this.ball.pos.z = zPos;

      if (this.bowlerRunUpProgress >= 1) {
        this.bowlerRunUpProgress = 1;
        this.releaseBall();
      }
      return;
    }

    if (this.phase === 'rain_delay') {
      const prevSec = Math.ceil(this.weather.rainDelayRemainingSec);
      this.weather = {
        ...this.weather,
        rainDelayRemainingSec: Math.max(0, this.weather.rainDelayRemainingSec - dt),
      };
      if (this.weather.rainDelayRemainingSec <= 0) {
        this.skipRainDelay();
      } else if (Math.ceil(this.weather.rainDelayRemainingSec) !== prevSec) {
        this.emitSnapshot();
      }
      return;
    }

    if (this.phase === 'innings_break') {
      if (this.autoplay && this.phaseTimer > 1.8) {
        this.phaseTimer = 1.8;
      }
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.beginSecondInnings();
      }
      return;
    }

    if (this.phase === 'dead_ball') {
      // Allow ongoing diving catches, boundary slides, and throws to complete naturally
      for (const f of this.fielders) {
        if ((f.throwTimer ?? 0) > 0) {
          f.throwTimer = Math.max(0, (f.throwTimer ?? 0) - dt);
          if (f.throwTimer === 0) {
            if (f.actionVariant === 'direct_hit_throw' || f.actionVariant === 'standard_throw') {
              f.actionVariant = undefined;
            }
            if (f.locomotionState === 'throw' || f.locomotionState === 'direct_hit_throw') {
              f.locomotionState = 'idle';
            }
          }
        }
        if ((f.diveCooldown ?? 0) > 0) {
          f.diveCooldown = Math.max(0, (f.diveCooldown ?? 0) - dt);
        }
        stepFielderDiveAndRecover(f, dt, true);
      }
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.prepareNextDelivery();
        this.emitSnapshot();
      }
      return;
    }

    // Oscillate power meter during ball_in_flight when timing_power control mode is active
    if (
      this.phase === 'ball_in_flight' &&
      this.settings.battingControlMode === 'timing_power' &&
      this.playerRole === 'batting'
    ) {
      this.battingConfidence = {
        ...this.battingConfidence,
        powerMeterProgress: 0.5 + 0.5 * Math.sin(this.ball.age * 7.4),
      };
    }

    // Auto-initiate smart running into open outfield gaps ONLY when AI is batting (never force human batters to run without Call Run)
    if (
      this.phase === 'ball_hit' &&
      !this.runningState.active &&
      !this.runningState.runInProgress &&
      !this.activeThrowAttempt?.active &&
      this.ball.active &&
      this.ball.age >= 0.38 &&
      (this.playerRole === 'bowling' || this.autoplay)
    ) {
      const ballDistFromPitch = Math.hypot(this.ball.pos.x, this.ball.pos.z - 10.06);
      const ballHorizSpeed = Math.hypot(this.ball.vel.x, this.ball.vel.z);
      let minFielderDist = 99;
      for (const f of this.fielders) {
        if (f.role === 'keeper' || f.role === 'bowler') continue;
        const fd = Math.hypot(f.pos.x - this.ball.pos.x, f.pos.z - this.ball.pos.z);
        if (fd < minFielderDist) minFielderDist = fd;
      }
      if (
        (ballDistFromPitch > 25 && ballHorizSpeed > 7.5 && minFielderDist > 9.0) ||
        (ballDistFromPitch > 34 && ballHorizSpeed > 5.0 && minFielderDist > 6.5)
      ) {
        this.runningState = {
          ...this.runningState,
          active: true,
          runInProgress: true,
          targetEnd: this.runningState.runsCompleted % 2 === 0 ? 'bowler' : 'batter',
          callStatus: 'running',
        };
      }
    }

    // Advance running between wickets during ball_hit (including during live return throw)
    if (this.phase === 'ball_hit' && this.runningState.runInProgress) {
      const stepFrac = dt * 0.72;
      const movingToBowler = this.runningState.targetEnd === 'bowler';
      const nextP = clamp(
        this.runningState.batterProgress + (movingToBowler ? stepFrac : -stepFrac),
        0,
        1,
      );
      if ((movingToBowler && nextP >= 1) || (!movingToBowler && nextP <= 0)) {
        const endP = movingToBowler ? 1 : 0;
        this.runningState = {
          ...this.runningState,
          runInProgress: false,
          runsCompleted: this.runningState.runsCompleted + 1,
          batterProgress: endP,
          nonStrikerProgress: endP,
          callStatus: 'safe',
        };
      } else {
        this.runningState = {
          ...this.runningState,
          batterProgress: nextP,
          nonStrikerProgress: nextP,
        };
      }
    }

    // Step live direct-hit / relay throw flight toward the stumps
    if (this.phase === 'ball_hit' && this.activeThrowAttempt?.active) {
      this.stepActiveThrowAttempt(dt);
      return;
    }

    // Step physics in substeps for accurate stump & bat collision
    const subSteps = 2;
    const subDt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      if (!this.ball.active) break;

      const spinFriction =
        this.pitchCondition.spinFrictionMultiplier * (1 - this.ballWear.dewFactor * 0.25);
      const stepRes = stepBallPhysics(
        this.ball,
        subDt,
        this.pitchCondition.pitchWear,
        getStadiumById(this.stadiumId).pitchBounceScale *
          this.weather.bounceMultiplier *
          this.pitchCondition.bounceMultiplier,
        spinFriction,
        this.pitchCondition,
      );

      if (stepRes.bouncedThisStep) {
        if (this.phase === 'ball_in_flight' && !this.ball.hitByBat && this.actualBounceZ === null) {
          this.actualBounceX = this.ball.pos.x;
          this.actualBounceZ = this.ball.pos.z;
          this.recordedPitchPoint = { ...this.ball.pos };
        }
        cricketAudio.playBounce(stepRes.bouncedOnPitch);
        this.onFxEvent?.({
          type: 'bounce',
          x: this.ball.pos.x,
          y: 0.04,
          z: this.ball.pos.z,
          intensity: stepRes.bouncedOnPitch ? 0.65 : 0.4,
        });
      }

      if (this.phase === 'ball_in_flight') {
        // Track bat-ball proximity around the crease for caught-behind appeal checks
        if (Math.abs(this.ball.pos.z - PITCH_CONSTANTS.batterHitZoneZ) <= 0.55) {
          const batPlaneX = this.shotOfferedThisBall
            ? clamp(this.selectedShotAngleDeg * 0.0022, -0.24, 0.24)
            : -0.14;
          const batPlaneY = clamp(this.ball.pos.y, 0.14, 1.05);
          const dist = Math.hypot(
            this.ball.pos.x - batPlaneX,
            this.ball.pos.y - batPlaneY,
            this.ball.pos.z - PITCH_CONSTANTS.batterHitZoneZ,
          );
          if (dist < this.minBatDistanceM) {
            this.minBatDistanceM = dist;
          }
        }

        if (!this.recordedImpactPoint && this.ball.pos.z >= PITCH_CONSTANTS.batterHitZoneZ) {
          this.recordedImpactPoint = { ...this.ball.pos };
        }
      }

      if (stepRes.hitStumpsEnd === 'batter' && !this.currentBallIsNoBall) {
        this.stumpsBrokenEnd = 'batter';
        this.stumpsBreakTimer = 0;
        cricketAudio.playStumpsHit();
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.7);
        this.onFxEvent?.({
          type: 'stumps',
          x: this.ball.pos.x,
          y: 0.35,
          z: PITCH_CONSTANTS.batterStumpsZ,
          intensity: 1,
        });
        this.resolveDeadBall({
          runs: 0,
          isWicket: true,
          dismissalKind: 'bowled',
          banner: 'BOWLED!',
        });
        return;
      }

      // Detect waist-high full toss No-Ball
      if (
        this.phase === 'ball_in_flight' &&
        !this.currentBallIsNoBall &&
        !this.ball.hasBouncedOnPitch &&
        this.ball.pos.z >= PITCH_CONSTANTS.batterHitZoneZ - 0.1 &&
        this.ball.pos.y > 1.48
      ) {
        this.currentBallIsNoBall = true;
      }

      // Check buffered player swing (manual batting) or Autoplay AI swing (batting)
      if (this.phase === 'ball_in_flight' && this.playerRole === 'batting') {
        if (this.autoplay && !this.aiShotEvaluatedThisBall && this.ball.pos.z >= PITCH_CONSTANTS.batterHitZoneZ - 0.12) {
          this.aiShotEvaluatedThisBall = true;
          this.swingAttemptedThisBall = true;
          this.shotOfferedThisBall = true;
          this.batterSwingTimer = 0.68;
          const battingTeam = this.getEffectiveTeam(this.innings.battingTeamId);
          const aiShot = chooseAiShot(this.ball, battingTeam.rating, {
            delivery: this.currentDelivery,
            bounceZ: this.actualBounceZ,
            ballIndex: this.innings.legalBalls + this.innings.wides,
            aggressionScale: 1.0,
          });
          this.selectedShotAngleDeg = aiShot.directionDeg;
          this.loftedShot = aiShot.lofted;
          this.footwork = aiShot.footwork;
          this.activeShotVisual = {
            shotStyle: resolveEffectiveShotStyle({
              shotStyle: aiShot.shotStyle,
              directionDeg: aiShot.directionDeg,
              footwork: aiShot.footwork,
              lofted: aiShot.lofted,
              ballBounceZ: this.actualBounceZ ?? this.currentDelivery.targetZ,
            }),
            directionDeg: aiShot.directionDeg,
            footwork: aiShot.footwork,
            lofted: aiShot.lofted,
            durationSec: 0.68,
          };
          this.lastSwingMeterPos = this.computeSwingProgressFromOffset(aiShot.timingOffsetSec);
          const impact = evaluateBatBallImpact(this.ball, aiShot, 0);
          if (impact.connected) {
            this.onBatConnected(impact.timing, impact.exitSpeedMs);
          } else {
            this.lastTiming = 'miss';
          }
          this.emitSnapshot();
        } else if (this.swingQueuedTimer > 0) {
          this.swingQueuedTimer -= subDt;
          this.tryExecutePlayerSwing();
        }
      }

      // Check AI batter shot when player is bowling
      if (
        this.phase === 'ball_in_flight' &&
        this.playerRole === 'bowling' &&
        !this.aiShotEvaluatedThisBall &&
        this.ball.pos.z >= PITCH_CONSTANTS.batterHitZoneZ - 0.12
      ) {
        this.aiShotEvaluatedThisBall = true;
        this.batterSwingTimer = 0.68;
        const battingTeam = this.getEffectiveTeam(this.innings.battingTeamId);
        const calibratedRating = clamp(
          battingTeam.rating + this.difficulty.aiBattingRatingBoost,
          62,
          96,
        );
        const aiShot = chooseAiShot(this.ball, calibratedRating, {
          delivery: this.currentDelivery,
          bounceZ: this.actualBounceZ,
          ballIndex: this.innings.legalBalls + this.innings.wides,
          aggressionScale: this.difficulty.aiAttackAggression,
        });
        this.activeShotVisual = {
          shotStyle: resolveEffectiveShotStyle({
            shotStyle: aiShot.shotStyle,
            directionDeg: aiShot.directionDeg,
            footwork: aiShot.footwork,
            lofted: aiShot.lofted,
            ballBounceZ: this.actualBounceZ ?? this.currentDelivery.targetZ,
          }),
          directionDeg: aiShot.directionDeg,
          footwork: aiShot.footwork,
          lofted: aiShot.lofted,
          durationSec: 0.68,
        };
        this.shotOfferedThisBall = Math.abs(this.ball.pos.x) <= 0.62;
        const impact = evaluateBatBallImpact(this.ball, aiShot, 0);
        if (impact.connected) {
          this.onBatConnected(impact.timing, impact.exitSpeedMs);
        }
      }

      // Batter pad impact & LBW appeal check at crease (supports pitched deliveries & dipping full tosses)
      if (
        this.phase === 'ball_in_flight' &&
        !this.ball.hitByBat &&
        !this.padCheckedThisBall &&
        this.ball.pos.z >= PITCH_CONSTANTS.batterHitZoneZ + 0.08
      ) {
        this.padCheckedThisBall = true;
        const lbwVerticalBound = this.ball.hasBouncedOnPitch ? 0.96 : 0.80;
        const struckPad =
          !this.currentBallIsNoBall &&
          (this.lastTiming === 'miss' || Math.abs(this.ball.pos.x) > 0.135) &&
          Math.abs(this.ball.pos.x) <= 0.32 &&
          this.ball.pos.y >= 0.04 &&
          this.ball.pos.y <= lbwVerticalBound;
        if (struckPad) {
          this.recordedImpactPoint = { ...this.ball.pos };
          const appeal = evaluateAppealContext({
            ballX: this.ball.pos.x,
            ballY: this.ball.pos.y,
            hasBouncedOnPitch: this.ball.hasBouncedOnPitch,
            pitchX: this.recordedPitchPoint?.x ?? this.actualBounceX,
            batterHand: this.getStrikerHand(),
            isWide: false,
            isNoBall: false,
            isEdge: this.hadBatEdgeContact,
            minBatDistanceM: this.minBatDistanceM,
            shotOffered: this.shotOfferedThisBall,
          });
          if (appeal.shouldAppeal && appeal.reason) {
            cricketAudio.playBounce(false);
            this.beginUmpireAppeal(appeal.reason, appeal.outProbability, {
              reason: appeal.reason,
              notOutRuns: 0,
            });
            return;
          }
        }
      }

      // Slip / Keeper deflection chain on outside edges behind the stumps
      if (
        this.phase === 'ball_hit' &&
        this.lastTiming === 'edge' &&
        !this.edgeDeflectedThisBall &&
        this.ball.pos.z >= 11.4 &&
        this.ball.pos.z <= 12.8 &&
        Math.abs(this.ball.pos.x) >= 0.35 &&
        Math.abs(this.ball.pos.x) <= 2.4 &&
        this.ball.pos.y <= 1.55
      ) {
        this.edgeDeflectedThisBall = true;
        this.ball.vel.x *= 0.62;
        this.ball.vel.y = Math.max(this.ball.vel.y, 1.9);
        this.ball.vel.z *= 0.58;
        cricketAudio.playBatCrack(0.45, true);
      }

      // Active Obstructing the Field trigger when batter crosses return throw corridor mid-pitch
      if (
        this.phase === 'ball_hit' &&
        this.runningState.runInProgress &&
        this.fieldingControl.throwPending &&
        this.runningState.batterProgress >= 0.38 &&
        this.runningState.batterProgress <= 0.62
      ) {
        const runnerZ = PITCH_CONSTANTS.poppingCreaseZ - this.runningState.batterProgress * 17.68;
        const throwSpeed = Math.hypot(this.ball.vel.x, this.ball.vel.z);
        if (throwSpeed > 14 && Math.hypot(this.ball.pos.x, this.ball.pos.z - runnerZ) < 0.36) {
          this.resolveDeadBall({
            runs: 0,
            isWicket: true,
            dismissalKind: 'obstructing',
            banner: 'OUT! OBSTRUCTING THE FIELD!',
          });
          return;
        }
      }

      // Step fielders when ball is hit
      const fieldRes = stepFielders(this.fielders, this.ball, subDt);

      if (fieldRes.caughtInAir && fieldRes.interceptedBy && !this.currentBallIsNoBall) {
        const fielderPlayerName = this.resolveFielderPlayerName(fieldRes.interceptedBy.id);
        const fielderSkill = fieldRes.interceptedBy.skillRating ?? 82;
        const dropChance = clamp((96 - fielderSkill) * 0.004, 0.03, 0.14);
        if (Math.random() < dropChance && fieldRes.interceptedBy.role === 'fielder') {
          fieldRes.interceptedBy.hasBall = false;
          this.ball.caughtInAir = false;
          this.ball.pos.y = PITCH_CONSTANTS.ballRadius;
          this.resolveDeadBall({
            runs: 1,
            isWicket: false,
            droppedCatchBy: fielderPlayerName,
            banner: `DROPPED CATCH! (${fielderPlayerName})`,
          });
          return;
        }

        const appeal = evaluateAppealContext({
          ballX: this.ball.pos.x,
          ballY: this.ball.pos.y,
          hasBouncedOnPitch: this.ball.hasBouncedOnPitch,
          isWide: false,
          isNoBall: false,
          isCatchAppeal: true,
          isEdge: this.lastTiming === 'edge',
          minBatDistanceM: this.minBatDistanceM,
          shotOffered: this.shotOfferedThisBall,
        });
        if (appeal.shouldAppeal && appeal.reason) {
          this.beginUmpireAppeal(appeal.reason, appeal.outProbability, {
            reason: appeal.reason,
            fielderPositionId: fieldRes.interceptedBy.id,
            fielderName: fielderPlayerName,
            notOutRuns: 1,
            fairCatchValid: this.ball.pos.y > 0.18 || this.hadBatEdgeContact,
          });
          return;
        }
        const isCAndB = fieldRes.interceptedBy.role === 'bowler';
        this.resolveDeadBall({
          runs: 0,
          isWicket: true,
          dismissalKind: isCAndB ? 'caught_and_bowled' : 'caught',
          fielderPositionId: fieldRes.interceptedBy.id,
          fielderName: fielderPlayerName,
          banner: isCAndB ? 'CAUGHT & BOWLED!' : `CAUGHT! (${fielderPlayerName})`,
        });
        return;
      }

      if (stepRes.crossedBoundary === 6) {
        this.resolveDeadBall({
          runs: 6,
          isWicket: false,
          isBoundarySix: true,
          banner: 'MAXIMUM SIX!',
        });
        return;
      }

      if (stepRes.crossedBoundary === 4) {
        this.resolveDeadBall({
          runs: 4,
          isWicket: false,
          isBoundaryFour: true,
          banner: 'CRACKING FOUR!',
        });
        return;
      }

      if (fieldRes.interceptedBy && this.phase === 'ball_hit') {
        const fielder = fieldRes.interceptedBy;
        const fielderPlayerName = this.resolveFielderPlayerName(fielder.id);
        const distFromCenter = Math.hypot(this.ball.pos.x, this.ball.pos.z);
        const wasSlideStop =
          fielder.actionVariant === 'boundary_slide' || fielder.locomotionState === 'slide';
        const wasDiveStop = fielder.diving || wasSlideStop;
        const nearBoundarySave = distFromCenter > 48 && wasDiveStop;

        // Launch live direct-hit / relay throw attempt whenever batters are running or throw requested
        if (this.runningState.runInProgress || this.fieldingControl.throwPending) {
          this.startDirectHitThrowAttempt(
            fielder,
            fielderPlayerName,
            nearBoundarySave,
            wasSlideStop,
          );
          return;
        }

        const baseRuns = this.runningState.runsCompleted > 0
          ? this.runningState.runsCompleted
          : estimateRunsFromFielding(this.ball, fielder);
        const runs = nearBoundarySave ? Math.min(baseRuns, 2) : baseRuns;
        this.resolveDeadBall({
          runs,
          isWicket: false,
          boundarySaveBy: nearBoundarySave ? fielderPlayerName : undefined,
          runSavingStopBy: wasDiveStop && !nearBoundarySave ? fielderPlayerName : undefined,
          banner: nearBoundarySave
            ? `BOUNDARY SAVED! ${runs} RUN${runs === 1 ? '' : 'S'}`
            : wasSlideStop
              ? `SLIDING STOP! ${runs === 0 ? 'DOT' : `${runs} RUN${runs > 1 ? 'S' : ''}`}`
              : runs === 0
                ? 'DOT BALL'
                : `${runs} RUN${runs > 1 ? 'S' : ''}`,
        });
        return;
      }

      // Caught-behind check when an edged delivery travels into the keeper corridor behind stumps
      if (
        this.phase === 'ball_hit' &&
        this.lastTiming === 'edge' &&
        !this.currentBallIsNoBall &&
        this.ball.pos.z >= 12.6 &&
        this.ball.pos.z <= 13.6 &&
        Math.abs(this.ball.pos.x) <= 1.05 &&
        this.ball.pos.y <= 1.65 &&
        this.ball.bounces === 0
      ) {
        const keeperName = this.resolveFielderPlayerName('wk');
        const appeal = evaluateAppealContext({
          ballX: this.ball.pos.x,
          ballY: this.ball.pos.y,
          hasBouncedOnPitch: this.ball.hasBouncedOnPitch,
          isWide: false,
          isNoBall: false,
          isEdge: true,
          minBatDistanceM: Math.min(this.minBatDistanceM, 0.04),
          shotOffered: true,
        });
        if (appeal.shouldAppeal && appeal.reason) {
          this.ball.caughtInAir = true;
          this.assignBallToFielderHand('wk', this.ball.pos.y);
          this.beginUmpireAppeal('caught_behind', appeal.outProbability, {
            reason: 'caught_behind',
            fielderPositionId: 'wk',
            fielderName: keeperName,
            notOutRuns: 0,
            fairCatchValid: true,
          });
          return;
        }
      }

      // Ball passed keeper untouched
      if (this.phase === 'ball_in_flight' && this.ball.pos.z > 12.6) {
        const wideLimit = this.mode === 'custom' && this.customRules.wideNoBallStrictness === 'strict' ? 0.82 : 0.92;
        const isWide = !this.currentBallIsNoBall && Math.abs(this.ball.pos.x) > wideLimit;
        const isBye =
          !isWide && !this.currentBallIsNoBall && this.ball.hasBouncedOnPitch && Math.abs(this.ball.pos.x) > 0.72;

        // Check stumping when batter charges down on front foot with aggressive stance & misses spin/medium
        const steppedOutStump =
          !isWide &&
          !this.currentBallIsNoBall &&
          this.footwork === 'front' &&
          this.battingConfidence.stance === 'aggressive' &&
          this.lastTiming === 'miss' &&
          Math.abs(this.ball.pos.x) <= 0.65 &&
          this.currentDelivery.paceKmh < 126;
        if (steppedOutStump) {
          const keeperName = this.resolveFielderPlayerName('wk');
          this.assignBallToFielderHand('wk', this.ball.pos.y);
          this.beginUmpireAppeal('stumped', 0.72, {
            reason: 'stumped',
            fielderPositionId: 'wk',
            fielderName: keeperName,
            notOutRuns: 0,
            fairCatchValid: true,
          });
          return;
        }

        const appeal = evaluateAppealContext({
          ballX: this.ball.pos.x,
          ballY: this.ball.pos.y,
          hasBouncedOnPitch: this.ball.hasBouncedOnPitch,
          pitchX: this.recordedPitchPoint?.x ?? this.actualBounceX,
          batterHand: this.getStrikerHand(),
          isWide,
          isNoBall: this.currentBallIsNoBall,
          isEdge: this.hadBatEdgeContact,
          minBatDistanceM: this.minBatDistanceM,
          shotOffered: this.shotOfferedThisBall,
        });
        if (appeal.shouldAppeal && appeal.reason) {
          const keeperName = appeal.reason === 'caught_behind' ? this.resolveFielderPlayerName('wk') : undefined;
          if (appeal.reason === 'caught_behind') {
            this.ball.caughtInAir = true;
            this.assignBallToFielderHand('wk', this.ball.pos.y);
          }
          this.beginUmpireAppeal(appeal.reason, appeal.outProbability, {
            reason: appeal.reason,
            fielderPositionId: appeal.reason === 'caught_behind' ? 'wk' : undefined,
            fielderName: keeperName,
            notOutRuns: isBye ? 1 : 0,
            notOutExtraType: isBye ? 'bye' : undefined,
          });
          return;
        }
        this.resolveDeadBall({
          runs: isBye ? 1 : 0,
          isWicket: false,
          isWide,
          extraType: isBye ? 'bye' : undefined,
          banner: this.currentBallIsNoBall
            ? 'NO BALL (+1)'
            : isWide
              ? 'WIDE BALL (+1)'
              : isBye
                ? '1 BYE'
                : 'THROUGH TO KEEPER',
        });
        return;
      }

      // Struck ball stopped rolling inside outfield
      if (this.phase === 'ball_hit' && (stepRes.stopped || this.ball.age > 6.5)) {
        const runs = this.runningState.active
          ? Math.max(1, this.runningState.runsCompleted)
          : estimateRunsFromFielding(this.ball, null);
        this.resolveDeadBall({
          runs,
          isWicket: false,
          banner: runs === 0 ? 'DOT BALL' : `${runs} RUN${runs > 1 ? 'S' : ''}`,
        });
        return;
      }
    }

    // Smooth swing meter HUD updates (~60 Hz) while window is open
    const meter = this.computeSwingMeter();
    this.hudSyncAccumulator += dt;
    if (meter.open !== this.lastSwingWindowOpen || (meter.open && this.hudSyncAccumulator >= 0.015)) {
      this.lastSwingWindowOpen = meter.open;
      this.hudSyncAccumulator = 0;
      this.emitSnapshot();
    }
  }

  private startDirectHitThrowAttempt(
    fielder: FielderState,
    fielderPlayerName: string,
    wasBoundarySave: boolean,
    wasSlideStop: boolean,
  ): void {
    const stats = fielder.athleticStats;
    const armNorm = clamp(((stats?.throwArm ?? fielder.skillRating ?? 80) - 50) / 49, 0, 1);
    const agiNorm = clamp(((stats?.agility ?? fielder.skillRating ?? 80) - 50) / 49, 0, 1);
    const distFromCenter = Math.hypot(fielder.pos.x, fielder.pos.z);

    const targetEnd: 'batter' | 'bowler' = this.fieldingControl.throwPending
      ? this.fieldingControl.throwTargetEnd
      : this.runningState.targetEnd === 'bowler'
        ? 'bowler'
        : 'batter';
    const targetZ =
      targetEnd === 'bowler' ? PITCH_CONSTANTS.bowlerStumpsZ : PITCH_CONSTANTS.batterStumpsZ;

    const isRelay = distFromCenter > 47;
    const throwSpeed = 20 + armNorm * 13.5 + (isRelay ? 2.5 : 0);
    const startX = fielder.pos.x;
    const startY = wasSlideStop ? 0.62 : 1.38;
    const startZ = fielder.pos.z;
    const totalDistM = Math.max(2, Math.hypot(0 - startX, targetZ - startZ));
    const durationSec = clamp(totalDistM / throwSpeed, 0.22, 1.3);

    const manualBoost = this.fieldingControl.throwPending ? this.fieldingControl.throwAccuracy * 0.12 : 0;
    const directHitChance = clamp(
      0.14 + armNorm * 0.26 + agiNorm * 0.1 + manualBoost - (distFromCenter > 38 ? 0.16 : 0),
      0.1,
      0.56,
    );
    const willHitStumps = !isRelay && Math.random() < directHitChance;
    const missSign = startX >= 0 ? -1 : 1;
    const missOffsetX = willHitStumps
      ? (Math.random() - 0.5) * 0.14
      : missSign * (0.28 + (1 - armNorm) * 0.46);
    const targetX = missOffsetX;

    fielder.diving = false;
    fielder.diveTimer = 0;
    fielder.recoverTimer = 0;
    fielder.hasBall = false;
    fielder.actionVariant = 'direct_hit_throw';
    fielder.throwDuration = 0.52;
    fielder.throwTimer = 0.52;
    fielder.throwTargetEnd = targetEnd;
    fielder.throwTargetX = targetX;
    fielder.throwTargetZ = targetZ;
    fielder.headingAngle = Math.atan2(-(targetX - startX), -(targetZ - startZ));
    fielder.locomotionState = 'direct_hit_throw';

    this.ball.active = false;
    this.ball.pos = { x: startX, y: startY, z: startZ };
    this.ball.vel = {
      x: (targetX - startX) / durationSec,
      y: 2.2,
      z: (targetZ - startZ) / durationSec,
    };
    this.ball.trail = [{ ...this.ball.pos }];

    this.activeThrowAttempt = {
      active: true,
      fielderId: fielder.id,
      fielderName: fielderPlayerName,
      targetEnd,
      targetX,
      targetZ,
      startX,
      startY,
      startZ,
      speedMs: throwSpeed,
      totalDistM,
      elapsedSec: 0,
      durationSec,
      willHitStumps,
      isDirectHitAttempt: !isRelay,
      isRelay,
      missOffsetX,
      wasBoundarySave,
      wasSlideStop,
      resolved: false,
    };
    this.fieldingControl = {
      ...this.fieldingControl,
      throwPending: true,
      throwTargetEnd: targetEnd,
      throwProgress: 0,
    };
    this.emitSnapshot();
  }

  private stepActiveThrowAttempt(dt: number): void {
    const attempt = this.activeThrowAttempt;
    if (!attempt || !attempt.active) return;

    // Step fielders so throw follow-through & non-throwing fielders move naturally
    stepFielders(this.fielders, this.ball, dt);

    attempt.elapsedSec = Math.min(attempt.durationSec, attempt.elapsedSec + dt);
    const p = clamp(attempt.elapsedSec / Math.max(0.05, attempt.durationSec), 0, 1);

    const curX = attempt.startX + (attempt.targetX - attempt.startX) * p;
    const curZ = attempt.startZ + (attempt.targetZ - attempt.startZ) * p;
    const arcHeight = clamp(attempt.totalDistM * 0.055, 0.35, 2.4);
    const endY = attempt.willHitStumps ? 0.44 : 0.68;
    const curY = attempt.startY + (endY - attempt.startY) * p + Math.sin(p * Math.PI) * arcHeight;

    this.ball.pos = { x: curX, y: curY, z: curZ };
    this.ball.vel = {
      x: (attempt.targetX - attempt.startX) / attempt.durationSec,
      y: (endY - attempt.startY) / attempt.durationSec + Math.cos(p * Math.PI) * arcHeight,
      z: (attempt.targetZ - attempt.startZ) / attempt.durationSec,
    };
    this.ball.trail.push({ ...this.ball.pos });
    if (this.ball.trail.length > 48) {
      this.ball.trail.shift();
    }
    this.fieldingControl = {
      ...this.fieldingControl,
      throwProgress: p,
    };

    if (p < 1) return;

    attempt.active = false;
    attempt.resolved = true;
    this.fieldingControl = { ...this.fieldingControl, throwPending: false, throwProgress: 1 };

    const prog = this.runningState.batterProgress;
    // Runner at bowler end is home when prog >= 0.94; at batter end when prog <= 0.06
    const shortOfTargetCrease =
      this.runningState.runInProgress &&
      (attempt.targetEnd === 'bowler' ? prog < 0.94 : prog > 0.06);
    const razorClose =
      this.runningState.runInProgress &&
      (attempt.targetEnd === 'bowler'
        ? prog >= 0.82 && prog < 0.96
        : prog > 0.04 && prog <= 0.18);

    if (attempt.willHitStumps) {
      this.stumpsBrokenEnd = attempt.targetEnd;
      this.stumpsBreakTimer = 0;
      cricketAudio.playStumpsHit();
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
      this.onFxEvent?.({
        type: 'stumps',
        x: attempt.targetX,
        y: 0.44,
        z: attempt.targetZ,
        intensity: 1.15,
        colorHex: 0xf59e0b,
      });

      if (razorClose) {
        this.beginUmpireAppeal('run_out', 0.64, {
          reason: 'run_out',
          fielderPositionId: attempt.fielderId,
          fielderName: attempt.fielderName,
          notOutRuns: Math.max(1, this.runningState.runsCompleted),
          fairCatchValid: attempt.targetEnd === 'bowler' ? prog < 0.93 : prog > 0.07,
        });
        return;
      }

      if (shortOfTargetCrease) {
        this.resolveDeadBall({
          runs: this.runningState.runsCompleted,
          isWicket: true,
          dismissalKind: 'run_out',
          fielderPositionId: attempt.fielderId,
          fielderName: attempt.fielderName,
          isDirectHitRunOut: true,
          banner: `DIRECT HIT RUN OUT! (${attempt.fielderName})`,
        });
        return;
      }

      const safeRuns = this.runningState.active
        ? Math.max(1, this.runningState.runsCompleted)
        : 0;
      this.resolveDeadBall({
        runs: safeRuns,
        isWicket: false,
        boundarySaveBy: attempt.wasBoundarySave ? attempt.fielderName : undefined,
        runSavingStopBy: attempt.wasSlideStop && !attempt.wasBoundarySave ? attempt.fielderName : undefined,
        banner: safeRuns === 0
          ? `DIRECT HIT! BATTER IN CREASE (DOT)`
          : `DIRECT HIT! SAFE BY INCHES (${safeRuns} RUN${safeRuns > 1 ? 'S' : ''})`,
      });
      return;
    }

    // Keeper/bowler gather run-out only if batter genuinely caught well short mid-pitch
    const wellShortMidPitch =
      this.runningState.runInProgress &&
      prog > 0.18 &&
      prog < 0.82 &&
      attempt.totalDistM < 40;
    if (wellShortMidPitch && Math.abs(attempt.missOffsetX) < 0.36) {
      this.stumpsBrokenEnd = attempt.targetEnd;
      this.stumpsBreakTimer = 0;
      cricketAudio.playStumpsHit();
      this.onFxEvent?.({
        type: 'stumps',
        x: 0,
        y: 0.42,
        z: attempt.targetZ,
        intensity: 0.9,
        colorHex: 0xf59e0b,
      });
      this.resolveDeadBall({
        runs: this.runningState.runsCompleted,
        isWicket: true,
        dismissalKind: 'run_out',
        fielderPositionId: attempt.fielderId,
        fielderName: attempt.fielderName,
        isDirectHitRunOut: false,
        banner: attempt.isRelay
          ? `RELAY THROW RUN OUT! (${attempt.fielderName})`
          : `RUN OUT! (${attempt.fielderName})`,
      });
      return;
    }

    const runs = this.runningState.active ? Math.max(1, this.runningState.runsCompleted) : 0;
    this.resolveDeadBall({
      runs,
      isWicket: false,
      boundarySaveBy: attempt.wasBoundarySave ? attempt.fielderName : undefined,
      runSavingStopBy: attempt.wasSlideStop && !attempt.wasBoundarySave ? attempt.fielderName : undefined,
      banner: attempt.wasBoundarySave
        ? `BOUNDARY SAVED! ${runs} RUN${runs > 1 ? 'S' : ''}`
        : runs === 0
          ? 'DOT BALL'
          : `${runs} RUN${runs > 1 ? 'S' : ''}`,
    });
  }

  public getSnapshot(): MatchHudSnapshot {
    const meter = this.computeSwingMeter();
    const canAct =
      this.screen === 'playing' &&
      ((this.playerRole === 'bowling' && this.phase === 'pre_delivery') ||
        (this.playerRole === 'batting' && this.phase === 'ball_in_flight') ||
        this.phase === 'toss' ||
        this.phase === 'broadcast_intro' ||
        this.phase === 'innings_break');

    return {
      mode: this.mode,
      screen: this.screen,
      phase: this.phase,
      playerRole: this.playerRole,
      inningsNumber: this.inningsNumber,
      targetRuns: this.targetRuns,
      battingTeam: this.getEffectiveTeam(this.innings.battingTeamId),
      bowlingTeam: this.getEffectiveTeam(this.innings.bowlingTeamId),
      innings: this.innings,
      firstInnings: this.firstInnings,
      oversText: formatOvers(this.innings.legalBalls),
      runRateText: calculateRunRate(this.innings.runs, this.innings.legalBalls),
      requiredRateText: calculateRequiredRate(
        this.targetRuns,
        this.innings.runs,
        this.innings.legalBalls,
        this.oversLimit,
      ),
      lastEventBanner: this.lastEventBanner,
      lastBallSpeedKmh: this.lastBallSpeedKmh,
      lastTiming: this.lastTiming,
      selectedShotAngleDeg: this.selectedShotAngleDeg,
      loftedShot: this.loftedShot,
      footwork: this.footwork,
      selectedDeliveryType: this.selectedDeliveryType,
      selectedBowlingAction: this.selectedBowlingAction,
      aimTargetX: this.aimTargetX,
      aimTargetZ: this.aimTargetZ,
      swingWindowOpen: meter.open,
      swingMeterProgress: meter.progress,
      lastSwingMeterPos: this.lastSwingMeterPos,
      canAct: canAct || this.phase === 'rain_delay',
      matchResultTitle: this.matchResultTitle,
      matchResultDetail: this.matchResultDetail,
      matchResultOutcome: this.matchResultOutcome,
      matchResultMargin: this.matchResultMargin,
      stadium: getStadiumById(this.stadiumId),
      weather: { ...this.weather },
      pitchCondition: { ...this.pitchCondition },
      umpire: { ...this.umpire },
      activeCelebration: this.activeCelebration ? { ...this.activeCelebration } : null,
      tournament: this.tournament,
      practiceBestStreak: this.practiceBestStreak,
      practiceHits: this.practiceHits,
      practiceSixes: this.practiceSixes,
      autoplay: this.autoplay,
      autoplaySpeed: this.autoplaySpeed,
      difficulty: this.difficulty,
      playerDatabase: this.playerDatabase,
      highlights: this.highlights,
      turningEvents: [...this.turningEvents],
      toss: { ...this.toss },
      dls: { ...this.dls },
      ballWear: { ...this.ballWear },
      battingConfidence: { ...this.battingConfidence },
      runningState: { ...this.runningState },
      fieldingControl: { ...this.fieldingControl },
      bowlerFatigueBySlot: { ...this.bowlerFatigueBySlot },
      activeBowlerSlot: this.activeBowlerSlot,
      pendingBatterChoice: this.pendingBatterChoice,
      superOverActive: this.superOverActive,
      testInningsCount: this.testInningsCount,
      local2pActivePlayer: this.local2pActivePlayer,
      local2pTurnLabel: this.local2pTurnLabel,
      oversLimit: this.oversLimit,
      fielders: this.fielders.map((f) => ({
        ...f,
        homePos: { ...f.homePos },
        pos: { ...f.pos },
        vel: { ...f.vel },
      })),
      settings: {
        ...this.settings,
        keyBindings: { ...this.settings.keyBindings },
      },
      customRules: { ...this.customRules },
    };
  }

  private emitSnapshot(): void {
    this.onSnapshotChange?.(this.getSnapshot());
  }
}
