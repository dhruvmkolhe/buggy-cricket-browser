import type {
  MatchOutcomeType,
  MatchStatus,
  TeamInningsScore,
  TournamentEngineSnapshot,
  TournamentStage,
} from './tournament/types';

export type GameMode =
  | 'quick'
  | 't20'
  | 'odi'
  | 'test'
  | 'super_over'
  | 'custom'
  | 'tournament'
  | 'practice'
  | 'career'
  | 'local2p';

export type ScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type PlayerRole = 'batting' | 'bowling';

export type InningsPhase =
  | 'toss'
  | 'broadcast_intro'
  | 'pre_delivery'
  | 'run_up'
  | 'ball_in_flight'
  | 'ball_hit'
  | 'dead_ball'
  | 'umpire_appeal'
  | 'rain_delay'
  | 'innings_break';

export type CameraPreset = 'broadcast' | 'batter' | 'bowler' | 'chase' | 'aerial';

export type QualityTier = 'high' | 'medium' | 'low';

export type RenderBackend = 'webgl2' | 'webgl1' | 'canvas2d';

export type RenderPreference = 'auto' | 'webgl' | 'canvas2d';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'expert' | 'adaptive';

export type DeliveryType =
  | 'fast'
  | 'medium'
  | 'inswing'
  | 'outswing'
  | 'reverse_swing'
  | 'slower'
  | 'yorker'
  | 'bouncer'
  | 'full_toss'
  | 'good_length'
  | 'short_ball'
  | 'offspin'
  | 'legspin'
  | 'googly'
  | 'doosra'
  | 'carrom';

export type BowlingActionStyle = 'classic_side' | 'whippy_sling' | 'high_arm' | 'spin_loop';

export type ShotStyle =
  | 'auto'
  | 'defensive'
  | 'straight_drive'
  | 'cover_drive'
  | 'pull'
  | 'hook'
  | 'cut'
  | 'late_cut'
  | 'sweep'
  | 'reverse_sweep'
  | 'paddle_sweep'
  | 'upper_cut'
  | 'helicopter';

export type ResolvedShotStyle = Exclude<ShotStyle, 'auto'>;

export type BattingStance = 'orthodox' | 'open' | 'crouch' | 'aggressive';

export type FieldPreset =
  | 'balanced'
  | 'attacking'
  | 'defensive'
  | 'powerplay'
  | 'death'
  | 'off_ring'
  | 'leg_trap'
  | 'spin_attack'
  | 'umbrella'
  | 'in_out'
  | 'custom';

export type TimeOfDayOverride = 'stadium_default' | 'day' | 'golden' | 'dusk' | 'night';

export type CommentaryLanguage = 'en' | 'hi' | 'es';

export type PitchPreference = 'dynamic' | PitchConditionType;

export type TimingQuality = 'perfect' | 'good' | 'early' | 'late' | 'edge' | 'miss';

export type DismissalType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'runout'
  | 'stumped'
  | 'hit_wicket'
  | 'caught_and_bowled'
  | 'hit_twice'
  | 'obstructing'
  | 'timed_out'
  | null;

export type StadiumId = 'championship' | 'heritage' | 'harbor' | 'floodlight';

export type StadiumTimeOfDay = 'day' | 'golden' | 'dusk' | 'night';

export type WeatherCondition = 'sunshine' | 'clouds' | 'light_rain' | 'rain_delay';

export type WeatherSelection = 'dynamic' | 'sunshine' | 'clouds' | 'light_rain';

export interface WeatherState {
  selection: WeatherSelection;
  condition: WeatherCondition;
  label: string;
  shortLabel: string;
  swingMultiplier: number;
  bounceMultiplier: number;
  visibilityFactor: number; // 0..1 (1 = clear, lower = mist/fog)
  fogMultiplier: number;
  lightMultiplier: number;
  rainIntensity: number; // 0..1
  rainDelayRemainingSec: number;
  rainDelaysCount: number;
  nextShiftBall: number;
}

export type PitchConditionType = 'green_top' | 'flat' | 'dusty' | 'cracked';

export interface PitchWearSpot {
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  intensity: number; // 0..1
  kind: 'footmark' | 'rough' | 'scuff';
}

export interface PitchConditionState {
  condition: PitchConditionType;
  label: string;
  shortLabel: string;
  description: string;
  bounceMultiplier: number;
  spinFrictionMultiplier: number;
  pitchWear: number; // 0..1
  crackDensity: number; // 0..1
  footmarkIntensity: number; // 0..1
  roughZones: PitchWearSpot[];
  tintColor: string;
  nextShiftBall: number;
}

export type UmpireSignalType =
  | 'idle'
  | 'appealing'
  | 'out'
  | 'not_out'
  | 'four'
  | 'six'
  | 'wide';

export type UmpireAppealReason = 'lbw' | 'caught_behind' | 'close_catch' | 'run_out' | 'stumped';

export interface UmpireState {
  signal: UmpireSignalType;
  appealStage: 'none' | 'appealing' | 'decided';
  appealReason: UmpireAppealReason | null;
  decision: 'out' | 'not_out' | null;
  outProbability: number;
  stageTimer: number;
  stageDuration: number;
  signalTimer: number;
  appealsTotal: number;
  outsGiven: number;
  notOutsGiven: number;
}

export interface StadiumConfig {
  id: StadiumId;
  name: string;
  shortName: string;
  city: string;
  timeOfDay: StadiumTimeOfDay;
  conditionLabel: string;
  pitchBounceScale: number;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  turbidity: number;
  rayleigh: number;
  sunColor: string;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  turfPrimary: string;
  turfSecondary: string;
  outerParkColor: string;
  pitchColorLight: string;
  pitchColorDark: string;
  bowlColor: string;
  roofColor: string;
  accentColor: string;
  scoreboardTitle: string;
  scoreboardSubtitle: string;
}

export type CelebrationType =
  | 'four'
  | 'six'
  | 'wicket'
  | 'fifty'
  | 'century'
  | 'hattrick'
  | 'five_wickets'
  | 'victory';

export interface CelebrationState {
  type: CelebrationType;
  actorRole: 'batter' | 'bowler' | 'team';
  title: string;
  subtitle: string;
  remainingSec: number;
  durationSec: number;
}

export type HighlightCategory = 'wicket' | 'milestone' | 'six' | 'four';

export type HighlightFilter = 'all' | 'wicket' | 'milestone' | 'boundary';

export interface MatchHighlight {
  id: string;
  inningsNumber: 1 | 2;
  overBallText: string;
  teamScoreText: string;
  category: HighlightCategory;
  title: string;
  description: string;
  batterName: string;
  bowlerName: string;
  runsScored: number;
  speedKmh: number;
  deliveryType: DeliveryType;
  shotDistanceM: number | null;
  shotAngleDeg: number | null;
  isWicket: boolean;
  isBoundaryFour: boolean;
  isBoundarySix: boolean;
  pitchPoint: Vec3;
  impactPoint: Vec3 | null;
  createdAtBallIndex: number;
}

export type MatchTurningEventType = 'rain_delay';

export interface MatchTurningEvent {
  id: string;
  type: MatchTurningEventType;
  inningsNumber: 1 | 2;
  overBallText: string;
  teamScoreText: string;
  title: string;
  detail: string;
}

export type ReportTurningPointCategory =
  | 'momentum'
  | 'collapse'
  | 'rain'
  | 'partnership'
  | 'milestone';

export interface ReportTurningPoint {
  id: string;
  category: ReportTurningPointCategory;
  tag: string;
  meta: string;
  title: string;
  description: string;
}

export interface PlayerOfTheMatchReport {
  playerName: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  squadRole: SquadRole;
  impactPoints: number;
  battingLine: string | null;
  bowlingLine: string | null;
  fieldingLine: string | null;
  citation: string;
}

export interface MatchReportData {
  isMatchComplete: boolean;
  headline: string;
  subheadline: string;
  verdictLabel: string;
  narrativeParagraphs: string[];
  playerOfTheMatch: PlayerOfTheMatchReport | null;
  topBatters: MatchPlayerRecord[];
  topBowlers: MatchPlayerRecord[];
  turningPoints: ReportTurningPoint[];
}

export interface TeamConfig {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  helmetColor: string;
  rating: number; // 1..100
}

export interface DeliveryConfig {
  type: DeliveryType;
  /** Target pitch X coordinate in meters (+X = off-side for RH batter, -X = leg-side) */
  targetX: number;
  /** Target pitch Z coordinate in meters (-10.06 bowler stumps to +10.06 batter stumps) */
  targetZ: number;
  /** Release speed in km/h (75..154) */
  paceKmh: number;
  /** Lateral swing acceleration in air (m/s^2) */
  swingAccel: number;
  /** Lateral spin kick on pitch bounce (m/s) */
  spinImpulseX: number;
  /** Release X offset (over/around wicket) */
  releaseX: number;
}

export interface ShotInput {
  /** Desired horizontal shot angle in degrees: 0 = straight (-Z), +90 = cover/point (+X), -90 = leg/pull (-X), +-150 = fine leg/third man (+Z) */
  directionDeg: number;
  /** True for lofted aerial shot (chance of 6, risk of catch) */
  lofted: boolean;
  /** Front-foot drive vs back-foot pull/cut */
  footwork: 'front' | 'back';
  /** Timing offset in seconds relative to ideal contact (negative = early, positive = late, 0 = dead center) */
  timingOffsetSec: number;
  /** Optional specialty shot style */
  shotStyle?: ShotStyle;
  /** Optional power meter scale (0.55..1.20, defaults to 1.0) */
  powerScale?: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BallPhysicsState {
  pos: Vec3;
  vel: Vec3;
  spin: Vec3;
  radius: number;
  active: boolean;
  hasBouncedOnPitch: boolean;
  bounces: number;
  hitByBat: boolean;
  caughtInAir: boolean;
  hitBoundary: 4 | 6 | 0;
  hitStumps: boolean;
  swingAccel: number;
  spinImpulseX: number;
  age: number;
  maxDistance: number;
  trail: Vec3[];
}

export interface FielderAthleticStats {
  sprintSpeed: number; // 50..99 - max chase speed & stride speed
  agility: number; // 50..99 - acceleration, dive/slide reach & recovery
  catching: number; // 50..99 - diving catch radius, airborne apex & catch retention
  throwArm: number; // 50..99 - direct-hit throw velocity & stump targeting accuracy
  fitness: number; // 40..100 - recovery speed & cooldown reduction
}

export type FielderActionVariant =
  | 'standard_dive'
  | 'boundary_slide'
  | 'dive_catch'
  | 'direct_hit_throw'
  | 'standard_throw';

export interface ActiveThrowAttempt {
  active: boolean;
  fielderId: string;
  fielderName: string;
  targetEnd: 'batter' | 'bowler';
  targetX: number;
  targetZ: number;
  startX: number;
  startY: number;
  startZ: number;
  speedMs: number;
  totalDistM: number;
  elapsedSec: number;
  durationSec: number;
  willHitStumps: boolean;
  isDirectHitAttempt: boolean;
  isRelay: boolean;
  missOffsetX: number;
  wasBoundarySave: boolean;
  wasSlideStop: boolean;
  resolved: boolean;
}

export interface FielderState {
  id: string;
  name: string;
  playerName?: string;
  role: 'keeper' | 'bowler' | 'fielder';
  homePos: Vec3;
  pos: Vec3;
  vel: Vec3;
  accel?: { x: number; z: number };
  hasBall: boolean;
  diving: boolean;
  speedScale?: number;
  skillRating?: number;
  athleticStats?: FielderAthleticStats;
  actionVariant?: FielderActionVariant;
  diveTimer?: number;
  diveDuration?: number;
  diveHeight?: number;
  diveCooldown?: number;
  recoverTimer?: number;
  diveDirX?: number;
  diveDirZ?: number;
  headingAngle?: number;
  throwTimer?: number;
  throwDuration?: number;
  throwTargetEnd?: 'batter' | 'bowler';
  throwTargetX?: number;
  throwTargetZ?: number;
  chasing?: boolean;
  locomotionState?:
    | 'idle'
    | 'jog'
    | 'sprint'
    | 'brake'
    | 'dive'
    | 'slide'
    | 'dive_catch'
    | 'recover'
    | 'throw'
    | 'direct_hit_throw'
    | 'return';
}

export interface BallOutcome {
  runs: number;
  isBoundaryFour: boolean;
  isBoundarySix: boolean;
  isWicket: boolean;
  dismissal: DismissalType;
  isWide: boolean;
  timing: TimingQuality;
  label: string;
  speedKmh: number;
}

export type PitchOutcomeCategory = 'dot' | 'runs' | 'four' | 'six' | 'wicket' | 'wide';

export interface PitchDeliveryMarker {
  id: number;
  /** World X coordinate where the ball pitched (+X = off-side, -X = leg-side) */
  pitchX: number;
  /** World Z coordinate where the ball pitched (-10.06 bowler stumps to +10.06 batter stumps) */
  pitchZ: number;
  runs: number;
  category: PitchOutcomeCategory;
  deliveryType: DeliveryType;
  speedKmh: number;
  label: string;
}

export interface BowlerSpellStats {
  runs: number;
  wickets: number;
  legalBalls: number;
}

export interface ExtrasBreakdown {
  byes: number;
  legByes: number;
  wides: number;
  noBalls: number;
  penaltyRuns: number;
}

export interface BatterInningsStats {
  playerName: string;
  slot: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dotBalls?: number;
  minutesBatted?: number;
  didBat: boolean;
  isOut: boolean;
  dismissalText: string;
}

export interface BowlerInningsStats {
  playerName: string;
  bowlerIdx: number;
  legalBalls: number;
  maidens: number;
  runs: number;
  wickets: number;
  dotBalls: number;
  foursConceded: number;
  sixesConceded: number;
  wides: number;
  noBalls: number;
  consecutiveWickets: number;
  maxConsecutiveWickets: number;
  hatTricks: number;
}

export interface FallOfWicketEntry {
  wicketNumber: number;
  runs: number;
  oversText: string;
  batterName: string;
  dismissalText: string;
  bowlerName?: string;
  bowlerIdx?: number;
}

export interface PartnershipStats {
  wicketNumber: number;
  batter1Name: string;
  batter2Name: string;
  batter1Runs: number;
  batter2Runs: number;
  runs: number;
  balls: number;
  isFirstWicket: boolean;
  isCurrent: boolean;
}

export interface FieldingStatsEntry {
  playerName: string;
  teamId: string;
  catches: number;
  runOuts: number;
  stumpings: number;
  droppedCatches: number;
  directHitRunOuts: number;
  assistedRunOuts: number;
  runSavingStops?: number;
  boundarySaves?: number;
}

export interface OverSummary {
  overNumber: number;
  runs: number;
  wickets: number;
  cumulativeRuns: number;
  requiredRunRate: number | null;
}

export interface WagonWheelShot {
  id: number;
  angleDeg: number;
  distanceM: number;
  runs: number;
  isFour: boolean;
  isSix: boolean;
  isWicket: boolean;
  batterName: string;
}

export interface RunDistribution {
  0: number;
  1: number;
  2: number;
  3: number;
  4: number;
  6: number;
}

export interface PhaseScoreSplit {
  powerplay: { runs: number; wickets: number; oversLabel: string };
  middle: { runs: number; wickets: number; oversLabel: string };
  death: { runs: number; wickets: number; oversLabel: string };
}

export interface PlayerCareerStats {
  playerName: string;
  teamId: string;
  matches: number;
  battingInnings: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  highestScore: number;
  highestNotOut: boolean;
  notOuts: number;
  ducks: number;
  thirties: number;
  fifties: number;
  hundreds: number;
  bowlingInnings: number;
  bowlingLegalBalls: number;
  maidens: number;
  runsConceded: number;
  wickets: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  dotBallsBowled: number;
  foursConceded: number;
  sixesConceded: number;
  widesBowled: number;
  noBallsBowled: number;
  fiveWicketHauls: number;
  tenWicketHauls: number;
  hatTricks: number;
  catches: number;
  runOuts: number;
  stumpings: number;
  droppedCatches: number;
  directHitRunOuts: number;
  assistedRunOuts: number;
}

export type CareerStatsMap = Record<string, PlayerCareerStats>;

export type SquadRole = 'Batter' | 'Wicketkeeper' | 'All-Rounder' | 'Bowler';

export interface PlayerProfileMeta {
  id: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamColor: string;
  jerseyNumber: number;
  battingSlot: number;
  squadRole: SquadRole;
  battingStyle: 'RHB' | 'LHB';
  bowlingStyle: string;
}

export interface MatchPlayerBattingRecord {
  inningsPlayed: number;
  didBat: boolean;
  isOut: boolean;
  dismissalText: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  boundaries: number;
  boundaryRuns: number;
  boundaryPct: string;
  dotBalls: number;
  strikeRate: number;
  strikeRateText: string;
}

export interface MatchPlayerBowlingRecord {
  didBowl: boolean;
  legalBalls: number;
  oversText: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  economyText: string;
  bowlingAverageText: string;
  bowlingStrikeRateText: string;
  dotBalls: number;
  foursConceded: number;
  sixesConceded: number;
  boundariesConceded: number;
  wides: number;
  noBalls: number;
  hatTricks: number;
}

export interface MatchPlayerFieldingRecord {
  catches: number;
  runOuts: number;
  stumpings: number;
  droppedCatches: number;
  runSavingStops?: number;
  boundarySaves?: number;
  fieldingEfficiency?: number;
}

export interface MatchPlayerRecord extends PlayerProfileMeta {
  batting: MatchPlayerBattingRecord;
  bowling: MatchPlayerBowlingRecord;
  fielding: MatchPlayerFieldingRecord;
  career: PlayerCareerStats | null;
  hasActivity: boolean;
}

export interface MatchPlayerDatabase {
  updatedAtIso: string;
  matchTeams: [string, string];
  records: MatchPlayerRecord[];
  byId: Record<string, MatchPlayerRecord>;
  leaders: {
    topScorer: MatchPlayerRecord | null;
    mostBoundaries: MatchPlayerRecord | null;
    topWicketTaker: MatchPlayerRecord | null;
    bestEconomy: MatchPlayerRecord | null;
  };
}

export interface PlayerDatabaseFilterOptions {
  search?: string;
  teamId?: 'all' | string;
  roleFilter?: 'all' | 'batters' | 'bowlers' | 'active';
  sortBy?: 'runs' | 'strikeRate' | 'boundaries' | 'wickets' | 'economy';
}

export interface InningsState {
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversLimit: number;
  fours: number;
  sixes: number;
  wides: number;
  dotBalls: number;
  extras: ExtrasBreakdown;
  currentOverEvents: string[];
  recentBalls: string[];
  pitchHistory: PitchDeliveryMarker[];
  strikerSlot: number;
  nonStrikerSlot: number;
  strikerRuns: number;
  strikerBalls: number;
  nonStrikerRuns: number;
  nonStrikerBalls: number;
  bowlerWickets: number;
  bowlerRunsConceded: number;
  bowlerLegalBalls: number;
  activeBowlerSlot?: number;
  bowlerSpells: Record<number, BowlerSpellStats>;
  batters: BatterInningsStats[];
  bowlers: Record<number, BowlerInningsStats>;
  fallOfWickets: FallOfWicketEntry[];
  partnerships: PartnershipStats[];
  fielding: Record<string, FieldingStatsEntry>;
  overSummaries: OverSummary[];
  wagonWheel: WagonWheelShot[];
  runDistribution: RunDistribution;
  currentOverRuns: number;
  currentOverWickets: number;
  currentOverHasExtra: boolean;
}

export type TournamentFormat =
  | 'page_playoff'
  | 'ipl_playoff'
  | 'round_robin'
  | 'group_knockout'
  | 'knockout4'
  | 'knockout8'
  | 'tri_series'
  | 'super_league'
  | 'world_cup'
  | 'champions_trophy'
  | 't20_world_cup'
  | 'ashes_series'
  | 'franchise_league';

export interface TournamentMatch {
  id: string;
  round: string;
  teamAId: string;
  teamBId: string;
  winnerId: string | null;
  summary: string | null;
  status?: MatchStatus;
  stage?: TournamentStage;
  outcome?: MatchOutcomeType | null;
  advancingTeamId?: string | null;
  teamAScore?: TeamInningsScore | null;
  teamBScore?: TeamInningsScore | null;
}

export interface TournamentState {
  format: TournamentFormat;
  playerTeamId: string;
  matches: TournamentMatch[];
  currentMatchIndex: number;
  championId: string | null;
  teamCount?: number;
  legs?: number;
  engine?: TournamentEngineSnapshot;
}

export interface BrowserCapabilities {
  webgl2: boolean;
  webgl1: boolean;
  isSoftwareGl: boolean;
  gpuRenderer: string;
  webAudio: boolean;
  touchSupported: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number;
  recommendedQuality: QualityTier;
  recommendedBackend: RenderBackend;
  resolutionScale: number;
}

export type DifficultyTier = 'Rookie' | 'Balanced' | 'Competitive' | 'Master';

export interface PlayerPerformanceProfile {
  enabled: boolean;
  recentResults: Array<'W' | 'L' | 'T'>;
  recentTimingScores: number[];
}

export interface DynamicDifficultySnapshot {
  enabled: boolean;
  tier: DifficultyTier;
  skillRating: number; // 0..1
  matchesPlayed: number;
  wins: number;
  losses: number;
  winRate: number | null;
  timingConsistency: number | null; // 0..1
  aiPaceFactor: number;
  aiMovementFactor: number;
  aiDeliverySmartness: number;
  aiBattingRatingBoost: number;
  aiAttackAggression: number;
  playerTimingAssistFactor: number;
}

export interface TossState {
  completed: boolean;
  callerCall: 'heads' | 'tails' | null;
  coinResult: 'heads' | 'tails' | null;
  winner: 'player' | 'opponent' | null;
  winnerName: string | null;
  decision: PlayerRole | null;
}

export interface DlsState {
  applied: boolean;
  originalOvers: number;
  revisedOvers: number;
  originalTarget?: number | null;
  revisedTarget: number | null;
  parScore: number | null;
}

export interface BallWearState {
  wear: number; // 0..1 (new shine to scuffed reverse-swing ready)
  reverseSwingUnlocked: boolean;
  dewFactor: number; // 0..1 moisture on ball/outfield
}

export interface BattingConfidenceState {
  confidence: number; // 0..100
  pressure: number; // 0..100
  stance: BattingStance;
  shotStyle: ShotStyle;
  powerMeterProgress: number; // 0..1 oscillating power bar
  lastPowerScale: number | null;
}

export interface ActiveBatterShotVisual {
  shotStyle: ResolvedShotStyle;
  directionDeg: number;
  footwork: 'front' | 'back';
  lofted: boolean;
  durationSec: number;
}

export interface RunningBetweenWicketsState {
  active: boolean;
  runInProgress: boolean;
  runsCompleted: number;
  batterProgress: number; // 0 = batter crease, 1 = bowler crease
  nonStrikerProgress: number;
  targetEnd: 'batter' | 'bowler';
  callStatus: 'ready' | 'running' | 'safe' | 'run_out';
}

export interface FieldingControlState {
  manualMode: boolean;
  selectedFielderId: string | null;
  preset: FieldPreset;
  powerplayActive: boolean;
  powerplayMaxOutside: number;
  outsideCircleCount: number;
  powerplayCompliant: boolean;
  throwTargetEnd: 'batter' | 'bowler';
  throwPending: boolean;
  throwProgress: number;
  throwAccuracy: number; // 0..1
  throwPower: number; // 0..1
  diveTriggered: boolean;
}

export interface CustomMatchRules {
  oversLimit: number;
  wicketsLimit: number;
  powerplayOvers: number;
  dlsEnabled: boolean;
  dewEnabled: boolean;
  ballWearEnabled: boolean;
  wideNoBallStrictness: 'lenient' | 'standard' | 'strict';
  matchTypeLabel?: string;
}

export interface GameplaySettings {
  difficultyLevel: DifficultyLevel;
  pitchPreference: PitchPreference;
  timeOfDayOverride: TimeOfDayOverride;
  commentaryEnabled: boolean;
  commentaryLanguage: CommentaryLanguage;
  battingControlMode: 'timing' | 'timing_power';
  manualShotSelection: boolean;
  manualRunning: boolean;
  manualFielding: boolean;
  showTrajectoryPreview: boolean;
  keyBindings: {
    aimLeft: string;
    aimRight: string;
    swing: string;
    loft: string;
    footwork: string;
    runCall: string;
    dive: string;
  };
}

export interface CareerProState {
  created: boolean;
  id: string;
  name: string;
  nationality: string;
  battingHand: 'RHB' | 'LHB';
  bowlingStyle: 'Right-arm Fast' | 'Left-arm Fast' | 'Right-arm Medium' | 'Left-arm Swing' | 'Off-Spin' | 'Leg-Spin';
  battingSkill: number; // 40..99
  bowlingSkill: number; // 40..99
  fieldingSkill: number; // 40..99
  form: number; // 0..100
  fitness: number; // 0..100
  injuredMatchesLeft: number;
  trainingPoints: number;
  stage: 'Domestic' | 'Franchise' | 'International';
  contractTeamId: string;
  contractSalaryK: number;
  matchesPlayed: number;
  seasonsPlayed: number;
  retired: boolean;
  runsTotal: number;
  wicketsTotal: number;
  highestScore: number;
}

export interface CustomSquadSlot {
  name: string;
  role: 'Batter' | 'All-Rounder' | 'Bowler' | 'WK';
  battingRating: number;
  bowlingRating: number;
  fitness: number;
  form: number;
  inBowlingRotation?: boolean;
}

export interface TeamCustomizationData {
  teamId: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  helmetColor: string;
  logoStyle: 'crown' | 'shield' | 'crest' | 'flame' | 'star';
  captainSlot: number;
  keeperSlot: number;
  budgetK: number;
  playingXI: CustomSquadSlot[];
  substitutes: CustomSquadSlot[];
}

export interface MatchHudSnapshot {
  mode: GameMode;
  screen: ScreenState;
  phase: InningsPhase;
  playerRole: PlayerRole;
  inningsNumber: 1 | 2;
  targetRuns: number | null;
  battingTeam: TeamConfig;
  bowlingTeam: TeamConfig;
  innings: InningsState;
  firstInnings: InningsState | null;
  oversText: string;
  runRateText: string;
  requiredRateText: string | null;
  lastEventBanner: string | null;
  lastBallSpeedKmh: number;
  lastTiming: TimingQuality | null;
  selectedShotAngleDeg: number;
  loftedShot: boolean;
  footwork: 'front' | 'back';
  selectedDeliveryType: DeliveryType;
  selectedBowlingAction: BowlingActionStyle;
  aimTargetX: number;
  aimTargetZ: number;
  swingWindowOpen: boolean;
  swingMeterProgress: number; // 0..1 where 0.5 is ideal contact
  lastSwingMeterPos: number | null; // 0..1 position of player's last swing on the meter
  canAct: boolean;
  matchResultTitle: string | null;
  matchResultDetail: string | null;
  matchResultOutcome: 'won' | 'lost' | 'tied' | null;
  matchResultMargin: string | null;
  stadium: StadiumConfig;
  weather: WeatherState;
  pitchCondition: PitchConditionState;
  umpire: UmpireState;
  activeCelebration: CelebrationState | null;
  tournament: TournamentState | null;
  practiceBestStreak: number;
  practiceHits: number;
  practiceSixes: number;
  autoplay: boolean;
  autoplaySpeed: 1 | 2;
  difficulty: DynamicDifficultySnapshot;
  playerDatabase: MatchPlayerDatabase;
  highlights: MatchHighlight[];
  turningEvents: MatchTurningEvent[];
  toss: TossState;
  dls: DlsState;
  ballWear: BallWearState;
  battingConfidence: BattingConfidenceState;
  runningState: RunningBetweenWicketsState;
  fieldingControl: FieldingControlState;
  bowlerFatigueBySlot: Record<number, number>;
  activeBowlerSlot: number;
  pendingBatterChoice: 'openers' | 'next_batter' | null;
  superOverActive: boolean;
  testInningsCount: number;
  local2pActivePlayer: 1 | 2;
  local2pTurnLabel: string | null;
  oversLimit: number;
  fielders: FielderState[];
  settings: GameplaySettings;
  customRules: CustomMatchRules;
}
