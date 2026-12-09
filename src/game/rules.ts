import { PITCH_CONSTANTS, clamp } from './physics';
import type {
  BallPhysicsState,
  BatterInningsStats,
  BowlerInningsStats,
  DeliveryConfig,
  DeliveryType,
  DynamicDifficultySnapshot,
  FielderState,
  FieldingStatsEntry,
  InningsState,
  PitchDeliveryMarker,
  PitchOutcomeCategory,
  ResolvedShotStyle,
  ShotInput,
  ShotStyle,
  TeamConfig,
  TournamentFormat,
  TournamentMatch,
  TournamentState,
} from './types';
import {
  Tournament,
  type MatchOutcomeType,
  type TeamInningsScore,
  type TournamentEngineSnapshot,
  type TournamentFixture,
  type TournamentStrategyId,
} from './tournament';

export const OVERS_PRESETS: Array<{ overs: number; label: string }> = [
  { overs: 2, label: 'Blitz 2' },
  { overs: 5, label: 'T5' },
  { overs: 10, label: 'T10' },
  { overs: 20, label: 'T20' },
  { overs: 50, label: 'ODI 50' },
];

export const TOURNAMENT_FORMATS: Array<{
  id: TournamentFormat;
  label: string;
  description: string;
  defaultTeams: number;
  minTeams: number;
  maxTeams: number;
  supportsLegs: boolean;
}> = [
  {
    id: 'page_playoff',
    label: 'Page Playoff (4 Teams)',
    description: 'Round-Robin -> #1 direct to Final, #2 vs #3 Eliminator Qualifier',
    defaultTeams: 4,
    minTeams: 3,
    maxTeams: 8,
    supportsLegs: true,
  },
  {
    id: 'ipl_playoff',
    label: 'IPL-Style Playoffs',
    description: 'League -> Top 4 into Q1, Eliminator, Q2 & Final',
    defaultTeams: 4,
    minTeams: 4,
    maxTeams: 8,
    supportsLegs: true,
  },
  {
    id: 'round_robin',
    label: 'Round Robin League',
    description: 'Every team plays all opponents; Points & NRR standings',
    defaultTeams: 4,
    minTeams: 3,
    maxTeams: 8,
    supportsLegs: true,
  },
  {
    id: 'tri_series',
    label: '3-Team Tri-Series',
    description: 'Round-Robin & Top-2 Final',
    defaultTeams: 3,
    minTeams: 3,
    maxTeams: 3,
    supportsLegs: true,
  },
  {
    id: 'group_knockout',
    label: 'Group Stage + Knockouts',
    description: '2 Round-Robin Groups -> Cross Semis & Final',
    defaultTeams: 6,
    minTeams: 4,
    maxTeams: 8,
    supportsLegs: true,
  },
  {
    id: 'knockout4',
    label: '4-Team Knockout',
    description: 'Semis & Final',
    defaultTeams: 4,
    minTeams: 4,
    maxTeams: 4,
    supportsLegs: false,
  },
  {
    id: 'knockout8',
    label: '8-Team World Cup',
    description: 'QF, Semis & Final',
    defaultTeams: 8,
    minTeams: 8,
    maxTeams: 8,
    supportsLegs: false,
  },
  {
    id: 'world_cup',
    label: 'ODI World Cup',
    description: '8-Team Global Cup',
    defaultTeams: 8,
    minTeams: 4,
    maxTeams: 8,
    supportsLegs: true,
  },
  {
    id: 't20_world_cup',
    label: 'T20 World Cup',
    description: '8-Team Sprint Cup',
    defaultTeams: 8,
    minTeams: 4,
    maxTeams: 8,
    supportsLegs: true,
  },
  {
    id: 'champions_trophy',
    label: 'Champions Trophy',
    description: 'Top-4 Page Playoff',
    defaultTeams: 4,
    minTeams: 4,
    maxTeams: 6,
    supportsLegs: true,
  },
  {
    id: 'ashes_series',
    label: 'Ashes Series',
    description: '3-Match Red-Ball Series',
    defaultTeams: 2,
    minTeams: 2,
    maxTeams: 2,
    supportsLegs: false,
  },
  {
    id: 'franchise_league',
    label: 'Franchise League',
    description: 'IPL-Style League & Playoffs',
    defaultTeams: 6,
    minTeams: 4,
    maxTeams: 8,
    supportsLegs: true,
  },
  {
    id: 'super_league',
    label: '4-Team Super League',
    description: 'League Stage & Top-2 Final',
    defaultTeams: 4,
    minTeams: 4,
    maxTeams: 6,
    supportsLegs: true,
  },
];

export const TEAMS: TeamConfig[] = [
  {
    id: 'ind',
    name: 'Mumbai Royals',
    shortName: 'MUM',
    primaryColor: '#1d4ed8',
    secondaryColor: '#f59e0b',
    helmetColor: '#1e3a8a',
    rating: 90,
  },
  {
    id: 'aus',
    name: 'Melbourne Strikers',
    shortName: 'MEL',
    primaryColor: '#ca8a04',
    secondaryColor: '#14532d',
    helmetColor: '#14532d',
    rating: 89,
  },
  {
    id: 'eng',
    name: 'London Lions',
    shortName: 'LON',
    primaryColor: '#dc2626',
    secondaryColor: '#1e293b',
    helmetColor: '#0f172a',
    rating: 87,
  },
  {
    id: 'rsa',
    name: 'Cape Titans',
    shortName: 'CAP',
    primaryColor: '#15803d',
    secondaryColor: '#facc15',
    helmetColor: '#14532d',
    rating: 86,
  },
  {
    id: 'pak',
    name: 'Lahore Falcons',
    shortName: 'LAH',
    primaryColor: '#059669',
    secondaryColor: '#fde047',
    helmetColor: '#064e3b',
    rating: 86,
  },
  {
    id: 'nzl',
    name: 'Auckland Aces',
    shortName: 'AUC',
    primaryColor: '#0f766e',
    secondaryColor: '#e2e8f0',
    helmetColor: '#111827',
    rating: 85,
  },
  {
    id: 'wi',
    name: 'Barbados Royals',
    shortName: 'BAR',
    primaryColor: '#881337',
    secondaryColor: '#fbbf24',
    helmetColor: '#4c0519',
    rating: 84,
  },
  {
    id: 'sl',
    name: 'Colombo Kings',
    shortName: 'COL',
    primaryColor: '#1e3a8a',
    secondaryColor: '#facc15',
    helmetColor: '#172554',
    rating: 83,
  },
];

const TEAM_ROSTERS: Record<string, { batters: string[]; bowlers: string[] }> = {
  ind: {
    batters: ['A. Deshmukh', 'K. Kulkarni', 'R. Nair', 'V. Sawant', 'D. Patel', 'S. Joshi', 'M. Gokhale', 'N. Bhosale', 'P. Tiwari', 'H. Rathore', 'T. Menon'],
    bowlers: ['H. Rathore', 'D. Patel', 'P. Tiwari', 'T. Menon'],
  },
  aus: {
    batters: ['L. Henderson', 'C. Gallagher', 'B. Thornton', 'J. Whitaker', 'T. Callaghan', 'D. McAllister', 'R. Beckett', 'N. Holloway', 'S. Vance', 'K. Donovan', 'M. Prescot'],
    bowlers: ['S. Vance', 'K. Donovan', 'N. Holloway', 'J. Whitaker'],
  },
  eng: {
    batters: ['O. Ashworth', 'E. Pemberton', 'G. Redmayne', 'H. Finchley', 'F. Bramwell', 'C. Aldridge', 'T. Hargreaves', 'B. Langton', 'A. Weatherby', 'J. Mercer', 'D. Stanfield'],
    bowlers: ['J. Mercer', 'A. Weatherby', 'T. Hargreaves', 'D. Stanfield'],
  },
  rsa: {
    batters: ['W. Marais', 'J. Oosthuizen', 'L. Potgieter', 'R. Cloete', 'D. Prinsloo', 'M. Fourie', 'K. Lubbe', 'T. Dlamini', 'P. Grobler', 'S. Bosman', 'G. Aucamp'],
    bowlers: ['P. Grobler', 'S. Bosman', 'K. Lubbe', 'G. Aucamp'],
  },
  pak: {
    batters: ['Z. Qureshi', 'F. Siddiqui', 'H. Durrani', 'A. Farooqui', 'S. Mir', 'B. Abbasi', 'U. Cheema', 'K. Javed', 'R. Bukhari', 'N. Gillani', 'T. Lodhi'],
    bowlers: ['R. Bukhari', 'N. Gillani', 'B. Abbasi', 'T. Lodhi'],
  },
  nzl: {
    batters: ['H. MacLeod', 'R. Sutherland', 'C. Baird', 'L. Fraser', 'M. Kerrigan', 'J. Halstead', 'D. McIntyre', 'B. Sinclair', 'K. Lennox', 'T. Carmichael', 'A. Redpath'],
    bowlers: ['K. Lennox', 'D. McIntyre', 'T. Carmichael', 'A. Redpath'],
  },
  wi: {
    batters: ['D. Baptiste', 'K. St. Clair', 'R. Maynard', 'T. Corbin', 'M. Griffith', 'J. Lashley', 'C. Yearwood', 'A. Skeete', 'S. Jackman', 'L. Prescod', 'N. Alleyne'],
    bowlers: ['L. Prescod', 'J. Lashley', 'S. Jackman', 'N. Alleyne'],
  },
  sl: {
    batters: ['N. Wijeratne', 'K. Senanayake', 'D. Ekanayake', 'S. Samarasinghe', 'R. Gunasekara', 'T. Jayaweera', 'M. Wickrama', 'A. Hettiarachchi', 'P. Dissanayake', 'L. Ratnayake', 'C. Peiris'],
    bowlers: ['M. Wickrama', 'L. Ratnayake', 'P. Dissanayake', 'C. Peiris'],
  },
};

export function getTeamRoster(teamId: string): { batters: string[]; bowlers: string[] } {
  return TEAM_ROSTERS[teamId] ?? TEAM_ROSTERS.ind;
}

export const FIELDER_POSITION_ROSTER_INDEX: Record<string, number> = {
  wk: 1, // Opening partner / Keeper
  bwl: 10,
  slip: 2,
  third: 9,
  point: 3,
  cover: 4,
  midoff: 5,
  midon: 6,
  midwkt: 7,
  sqleg: 8,
  fine: 0,
};

export function getFielderPlayerName(
  teamId: string,
  fieldPositionId: string,
  customBatters?: string[],
  activeBowlerName?: string,
  customKeeperName?: string,
): string {
  if (fieldPositionId === 'bwl' && activeBowlerName) {
    return activeBowlerName;
  }
  if (fieldPositionId === 'wk' && customKeeperName) {
    return customKeeperName;
  }
  const roster =
    customBatters && customBatters.length >= 11
      ? customBatters
      : getTeamRoster(teamId).batters;
  const idx = FIELDER_POSITION_ROSTER_INDEX[fieldPositionId] ?? 4;
  return roster[clamp(idx, 0, roster.length - 1)];
}

export function getTeamById(id: string): TeamConfig {
  return TEAMS.find((t) => t.id === id) ?? TEAMS[0];
}

export function getActiveBowlerIndex(legalBalls: number, oversLimit: number): number {
  const poolSize = oversLimit <= 2 ? 2 : oversLimit <= 5 ? 3 : 4;
  return Math.floor(Math.max(0, legalBalls) / 6) % poolSize;
}

export function getNextBowlerIndex(
  legalBalls: number,
  oversLimit: number,
  previousBowlerIdx?: number,
  bowlerCount?: number,
): number {
  const poolSize = Math.max(1, bowlerCount ?? (oversLimit <= 2 ? 2 : oversLimit <= 5 ? 3 : 4));
  let nextIdx = getActiveBowlerIndex(legalBalls, oversLimit) % poolSize;
  if (typeof previousBowlerIdx === 'number' && poolSize > 1 && nextIdx === previousBowlerIdx) {
    nextIdx = (nextIdx + 1) % poolSize;
  }
  return nextIdx;
}

export function getActivePlayerNames(
  innings: InningsState,
  activeBowlerSlotOverride?: number,
): {
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
} {
  const batRoster = TEAM_ROSTERS[innings.battingTeamId]?.batters ?? TEAM_ROSTERS.ind.batters;
  const bowlRoster = TEAM_ROSTERS[innings.bowlingTeamId]?.bowlers ?? TEAM_ROSTERS.aus.bowlers;
  const strikerIdx = clamp(innings.strikerSlot - 1, 0, batRoster.length - 1);
  const nonStrikerIdx = clamp(innings.nonStrikerSlot - 1, 0, batRoster.length - 1);
  const strikerFromStats = innings.batters.find((b) => b.slot === innings.strikerSlot)?.playerName;
  const nonStrikerFromStats = innings.batters.find((b) => b.slot === innings.nonStrikerSlot)?.playerName;
  const fallbackBowlerIdx = getActiveBowlerIndex(innings.legalBalls, innings.oversLimit);
  const resolvedBowlerSlot =
    typeof activeBowlerSlotOverride === 'number' && innings.bowlers[activeBowlerSlotOverride]
      ? activeBowlerSlotOverride
      : typeof innings.activeBowlerSlot === 'number' && innings.bowlers[innings.activeBowlerSlot]
        ? innings.activeBowlerSlot
        : fallbackBowlerIdx;
  const bowlerFromStats = innings.bowlers[resolvedBowlerSlot]?.playerName;
  return {
    strikerName: strikerFromStats ?? batRoster[strikerIdx],
    nonStrikerName: nonStrikerFromStats ?? batRoster[nonStrikerIdx],
    bowlerName: bowlerFromStats ?? bowlRoster[resolvedBowlerSlot % bowlRoster.length],
  };
}

export function createInitialInnings(
  battingTeamId: string,
  bowlingTeamId: string,
  oversLimit: number,
  customBatters?: string[],
  customBowlers?: string[],
): InningsState {
  const batRoster = customBatters && customBatters.length >= 11 ? customBatters : getTeamRoster(battingTeamId).batters;
  const bowlRoster = customBowlers && customBowlers.length >= 2 ? customBowlers : getTeamRoster(bowlingTeamId).bowlers;

  const batters: BatterInningsStats[] = batRoster.map((playerName, idx) => ({
    playerName,
    slot: idx + 1,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    dotBalls: 0,
    minutesBatted: 0,
    didBat: idx < 2,
    isOut: false,
    dismissalText: idx < 2 ? 'not out' : 'yet to bat',
  }));

  const baseBowlingXi = getTeamRoster(bowlingTeamId).batters;
  const fullBowlingSquad: string[] = [];
  for (const name of [...bowlRoster, ...baseBowlingXi]) {
    if (name && !fullBowlingSquad.includes(name)) {
      fullBowlingSquad.push(name);
    }
  }
  const bowlers: Record<number, BowlerInningsStats> = {};
  for (let i = 0; i < fullBowlingSquad.length; i++) {
    const bowlerName = fullBowlingSquad[i];
    bowlers[i] = {
      playerName: bowlerName,
      bowlerIdx: i,
      legalBalls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
      dotBalls: 0,
      foursConceded: 0,
      sixesConceded: 0,
      wides: 0,
      noBalls: 0,
      consecutiveWickets: 0,
      maxConsecutiveWickets: 0,
      hatTricks: 0,
    };
  }

  return {
    battingTeamId,
    bowlingTeamId,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    oversLimit,
    fours: 0,
    sixes: 0,
    wides: 0,
    dotBalls: 0,
    extras: {
      byes: 0,
      legByes: 0,
      wides: 0,
      noBalls: 0,
      penaltyRuns: 0,
    },
    currentOverEvents: [],
    recentBalls: [],
    pitchHistory: [],
    strikerSlot: 1,
    nonStrikerSlot: 2,
    strikerRuns: 0,
    strikerBalls: 0,
    nonStrikerRuns: 0,
    nonStrikerBalls: 0,
    bowlerWickets: 0,
    bowlerRunsConceded: 0,
    bowlerLegalBalls: 0,
    activeBowlerSlot: 0,
    bowlerSpells: {},
    batters,
    bowlers,
    fallOfWickets: [],
    partnerships: [
      {
        wicketNumber: 1,
        batter1Name: batRoster[0],
        batter2Name: batRoster[1],
        batter1Runs: 0,
        batter2Runs: 0,
        runs: 0,
        balls: 0,
        isFirstWicket: true,
        isCurrent: true,
      },
    ],
    fielding: {},
    overSummaries: [],
    wagonWheel: [],
    runDistribution: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 6: 0 },
    currentOverRuns: 0,
    currentOverWickets: 0,
    currentOverHasExtra: false,
  };
}

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function calculateStrikeRate(runs: number, balls: number): string {
  if (balls <= 0) return '0.0';
  return ((runs * 100) / balls).toFixed(1);
}

export function calculateEconomyRate(runsConceded: number, legalBalls: number): string {
  if (legalBalls <= 0) return '0.00';
  return ((runsConceded * 6) / legalBalls).toFixed(2);
}

export function calculateRunRate(runs: number, legalBalls: number): string {
  if (legalBalls <= 0) return '0.00';
  return ((runs * 6) / legalBalls).toFixed(2);
}

export function calculateRequiredRate(
  targetRuns: number | null,
  currentRuns: number,
  legalBalls: number,
  oversLimit: number,
): string | null {
  if (targetRuns === null) return null;
  const runsNeeded = Math.max(0, targetRuns - currentRuns);
  const ballsRemaining = Math.max(0, oversLimit * 6 - legalBalls);
  if (runsNeeded === 0) return '0.00';
  if (ballsRemaining === 0) return '—';
  return ((runsNeeded * 6) / ballsRemaining).toFixed(2);
}

function ensureFielderRecord(
  fielding: Record<string, FieldingStatsEntry>,
  playerName: string,
  teamId: string,
): FieldingStatsEntry {
  if (!fielding[playerName]) {
    fielding[playerName] = {
      playerName,
      teamId,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
      droppedCatches: 0,
      directHitRunOuts: 0,
      assistedRunOuts: 0,
    };
  } else {
    fielding[playerName] = { ...fielding[playerName] };
  }
  return fielding[playerName];
}

export function applyBallResultToInnings(
  innings: InningsState,
  event: {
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
    pitchX?: number;
    pitchZ?: number;
    deliveryType?: DeliveryType;
    speedKmh?: number;
    shotAngleDeg?: number;
    shotDistanceM?: number;
    targetRuns?: number | null;
    bowlerIdxOverride?: number;
  },
): InningsState {
  const next: InningsState = {
    ...innings,
    extras: { ...innings.extras },
    currentOverEvents: [...innings.currentOverEvents],
    recentBalls: [...innings.recentBalls],
    pitchHistory: [...innings.pitchHistory],
    bowlerSpells: { ...innings.bowlerSpells },
    batters: innings.batters.map((b) => ({ ...b })),
    bowlers: { ...innings.bowlers },
    fallOfWickets: [...innings.fallOfWickets],
    partnerships: innings.partnerships.map((p) => ({ ...p })),
    fielding: { ...innings.fielding },
    overSummaries: [...innings.overSummaries],
    wagonWheel: [...innings.wagonWheel],
    runDistribution: { ...innings.runDistribution },
  };

  const isWide = Boolean(event.isWide);
  const isNoBall = Boolean(event.isNoBall);
  const runs = Math.max(0, event.runs);
  const extraRunsFromExtras =
    event.extraType === 'bye' || event.extraType === 'leg_bye' || event.extraType === 'penalty'
      ? runs
      : 0;
  const batRuns = extraRunsFromExtras > 0 || isWide ? 0 : runs;
  const totalBallRuns = (isWide ? 1 : 0) + (isNoBall ? 1 : 0) + runs;
  const bowlerChargedRuns = (isWide ? 1 : 0) + (isNoBall ? 1 : 0) + batRuns;
  const dismissalKind = event.dismissalKind ?? (event.isWicket ? 'bowled' : undefined);
  const isBowlerWicket =
    event.isWicket &&
    dismissalKind !== 'run_out' &&
    dismissalKind !== 'hit_twice' &&
    dismissalKind !== 'obstructing' &&
    dismissalKind !== 'timed_out';

  const activeBowlerIdx =
    typeof event.bowlerIdxOverride === 'number' && next.bowlers[event.bowlerIdxOverride]
      ? event.bowlerIdxOverride
      : typeof next.activeBowlerSlot === 'number' && next.bowlers[next.activeBowlerSlot]
        ? next.activeBowlerSlot
        : getActiveBowlerIndex(next.legalBalls, next.oversLimit);
  next.activeBowlerSlot = activeBowlerIdx;
  const bowlRoster = getTeamRoster(next.bowlingTeamId).bowlers;
  const bowlerName = next.bowlers[activeBowlerIdx]?.playerName ?? bowlRoster[activeBowlerIdx % bowlRoster.length];

  const prevSpell = next.bowlerSpells[activeBowlerIdx] ?? { runs: 0, wickets: 0, legalBalls: 0 };
  const updatedSpell = {
    runs: prevSpell.runs + bowlerChargedRuns,
    wickets: prevSpell.wickets + (!isWide && !isNoBall && isBowlerWicket ? 1 : 0),
    legalBalls: prevSpell.legalBalls + (isWide || isNoBall ? 0 : 1),
  };
  next.bowlerSpells[activeBowlerIdx] = updatedSpell;

  const prevBowlerStat = next.bowlers[activeBowlerIdx] ?? {
    playerName: bowlerName,
    bowlerIdx: activeBowlerIdx,
    legalBalls: 0,
    maidens: 0,
    runs: 0,
    wickets: 0,
    dotBalls: 0,
    foursConceded: 0,
    sixesConceded: 0,
    wides: 0,
    noBalls: 0,
    consecutiveWickets: 0,
    maxConsecutiveWickets: 0,
    hatTricks: 0,
  };
  const bowlerStat: BowlerInningsStats = { ...prevBowlerStat };
  bowlerStat.runs += bowlerChargedRuns;
  if (!isWide && !isNoBall) {
    bowlerStat.legalBalls += 1;
    if (totalBallRuns === 0 && !event.isWicket) {
      bowlerStat.dotBalls += 1;
    }
  }
  if (isWide) bowlerStat.wides += 1;
  if (isNoBall) bowlerStat.noBalls += 1;
  if (event.isBoundaryFour) bowlerStat.foursConceded += 1;
  if (event.isBoundarySix) bowlerStat.sixesConceded += 1;

  if (!isWide && !isNoBall) {
    if (isBowlerWicket) {
      bowlerStat.wickets += 1;
      bowlerStat.consecutiveWickets += 1;
      bowlerStat.maxConsecutiveWickets = Math.max(
        bowlerStat.maxConsecutiveWickets,
        bowlerStat.consecutiveWickets,
      );
      if (bowlerStat.consecutiveWickets >= 3 && bowlerStat.consecutiveWickets % 3 === 0) {
        bowlerStat.hatTricks += 1;
      }
    } else {
      bowlerStat.consecutiveWickets = 0;
    }
  }
  next.bowlers[activeBowlerIdx] = bowlerStat;

  // Extras breakdown
  if (isWide) next.extras.wides += 1 + runs;
  if (isNoBall) next.extras.noBalls += 1;
  if (event.extraType === 'bye') next.extras.byes += runs;
  if (event.extraType === 'leg_bye') next.extras.legByes += runs;
  if (event.extraType === 'penalty') next.extras.penaltyRuns += runs;

  // Fielding events (catches, stumpings, run-outs, dropped catches, saves)
  if (event.droppedCatchBy) {
    const fRec = ensureFielderRecord(next.fielding, event.droppedCatchBy, next.bowlingTeamId);
    fRec.droppedCatches += 1;
  }
  if (event.runSavingStopBy) {
    const fRec = ensureFielderRecord(next.fielding, event.runSavingStopBy, next.bowlingTeamId);
    fRec.runSavingStops = (fRec.runSavingStops ?? 0) + 1;
  }
  if (event.boundarySaveBy) {
    const fRec = ensureFielderRecord(next.fielding, event.boundarySaveBy, next.bowlingTeamId);
    fRec.boundarySaves = (fRec.boundarySaves ?? 0) + 1;
    fRec.runSavingStops = (fRec.runSavingStops ?? 0) + 1;
  }
  const resolvedFielderName =
    event.fielderName ??
    (event.fielderPositionId
      ? getFielderPlayerName(
          next.bowlingTeamId,
          event.fielderPositionId,
          undefined,
          bowlerName,
        )
      : undefined);

  if (event.isWicket && resolvedFielderName) {
    const fRec = ensureFielderRecord(next.fielding, resolvedFielderName, next.bowlingTeamId);
    if (dismissalKind === 'caught' || dismissalKind === 'caught_and_bowled') fRec.catches += 1;
    else if (dismissalKind === 'stumped') fRec.stumpings += 1;
    else if (dismissalKind === 'run_out') {
      fRec.runOuts += 1;
      if (event.isDirectHitRunOut) fRec.directHitRunOuts += 1;
      else fRec.assistedRunOuts += 1;
    }
  }

  const category: PitchOutcomeCategory = event.isWicket
    ? 'wicket'
    : isWide || isNoBall
      ? 'wide'
      : event.isBoundarySix
        ? 'six'
        : event.isBoundaryFour
          ? 'four'
          : totalBallRuns === 0
            ? 'dot'
            : 'runs';

  const markerLabel = event.isWicket
    ? 'W'
    : isWide
      ? 'WD'
      : isNoBall
        ? 'NB'
        : event.extraType === 'bye'
          ? `${runs}B`
          : event.extraType === 'leg_bye'
            ? `${runs}LB`
            : event.isBoundarySix
              ? '6'
              : event.isBoundaryFour
                ? '4'
                : String(runs);

  if (typeof event.pitchX === 'number' && typeof event.pitchZ === 'number') {
    const prevId = next.pitchHistory.length > 0 ? next.pitchHistory[next.pitchHistory.length - 1].id : 0;
    const marker: PitchDeliveryMarker = {
      id: prevId + 1,
      pitchX: clamp(event.pitchX, -1.5, 1.5),
      pitchZ: clamp(event.pitchZ, -3.0, 10.06),
      runs: totalBallRuns,
      category,
      deliveryType: event.deliveryType ?? 'fast',
      speedKmh: Math.round(event.speedKmh ?? 135),
      label: markerLabel,
    };
    next.pitchHistory.push(marker);
    if (next.pitchHistory.length > 36) {
      next.pitchHistory.shift();
    }
  }

  const strikerIdx = clamp(next.strikerSlot - 1, 0, next.batters.length - 1);
  const strikerStat = next.batters[strikerIdx];
  if (strikerStat) {
    strikerStat.didBat = true;
  }

  // Wagon wheel shot telemetry
  if (
    typeof event.shotAngleDeg === 'number' &&
    typeof event.shotDistanceM === 'number' &&
    event.shotDistanceM > 0.5 &&
    strikerStat
  ) {
    const prevWagonId = next.wagonWheel.length > 0 ? next.wagonWheel[next.wagonWheel.length - 1].id : 0;
    next.wagonWheel.push({
      id: prevWagonId + 1,
      angleDeg: event.shotAngleDeg,
      distanceM: Math.min(72, Math.max(2, event.shotDistanceM)),
      runs: batRuns,
      isFour: Boolean(event.isBoundaryFour),
      isSix: Boolean(event.isBoundarySix),
      isWicket: event.isWicket,
      batterName: strikerStat.playerName,
    });
  }

  next.runs += totalBallRuns;
  next.currentOverRuns += totalBallRuns;
  if (isWide || isNoBall) next.currentOverHasExtra = true;
  next.bowlerRunsConceded = updatedSpell.runs;
  next.bowlerWickets = updatedSpell.wickets;
  next.bowlerLegalBalls = updatedSpell.legalBalls;

  // Update active partnership runs
  const activePartnership = next.partnerships[next.partnerships.length - 1];
  if (activePartnership && strikerStat) {
    activePartnership.runs += totalBallRuns;
    if (!isWide && !isNoBall) activePartnership.balls += 1;
    if (batRuns > 0) {
      if (strikerStat.playerName === activePartnership.batter1Name) {
        activePartnership.batter1Runs += batRuns;
      } else {
        activePartnership.batter2Runs += batRuns;
      }
    }
  }

  // Wide or No-Ball does not consume a legal delivery
  if (isWide || isNoBall) {
    if (isWide) next.wides += 1;
    if (isNoBall && strikerStat) {
      strikerStat.balls += 1;
      strikerStat.runs += batRuns;
      next.strikerBalls += 1;
      next.strikerRuns += batRuns;
      if (event.isBoundaryFour) {
        strikerStat.fours += 1;
        next.fours += 1;
      }
      if (event.isBoundarySix) {
        strikerStat.sixes += 1;
        next.sixes += 1;
      }
    }
    const evText = isWide ? 'WD' : batRuns > 0 ? `${batRuns}NB` : 'NB';
    next.currentOverEvents.push(evText);
    next.recentBalls.push(evText);
    if (next.recentBalls.length > 12) next.recentBalls.shift();
    return next;
  }

  next.legalBalls += 1;
  next.strikerBalls += 1;
  if (strikerStat) {
    strikerStat.balls += 1;
    strikerStat.minutesBatted = Number(((strikerStat.minutesBatted ?? 0) + 1.15).toFixed(1));
  }
  const nonStrikerIdx = clamp(next.nonStrikerSlot - 1, 0, next.batters.length - 1);
  const nonStrikerStat = next.batters[nonStrikerIdx];
  if (nonStrikerStat && nonStrikerStat.didBat && !nonStrikerStat.isOut) {
    nonStrikerStat.minutesBatted = Number(((nonStrikerStat.minutesBatted ?? 0) + 1.15).toFixed(1));
  }

  if (totalBallRuns === 0 && !event.isWicket) {
    next.dotBalls += 1;
    next.runDistribution[0] += 1;
  } else if (batRuns === 1 || batRuns === 2 || batRuns === 3 || batRuns === 4 || batRuns === 6) {
    next.runDistribution[batRuns] += 1;
  } else if (batRuns === 0 && extraRunsFromExtras > 0) {
    next.runDistribution[0] += 1;
  }

  if (event.isWicket) {
    next.wickets += 1;
    next.currentOverWickets += 1;
    next.currentOverEvents.push('W');
    next.recentBalls.push('W');

    if (strikerStat) {
      strikerStat.isOut = true;
      if (dismissalKind === 'caught') {
        strikerStat.dismissalText = `c ${resolvedFielderName ?? 'Fielder'} b ${bowlerName}`;
      } else if (dismissalKind === 'caught_and_bowled') {
        strikerStat.dismissalText = `c & b ${bowlerName}`;
      } else if (dismissalKind === 'lbw') {
        strikerStat.dismissalText = `lbw b ${bowlerName}`;
      } else if (dismissalKind === 'stumped') {
        strikerStat.dismissalText = `st ${resolvedFielderName ?? 'Keeper'} b ${bowlerName}`;
      } else if (dismissalKind === 'run_out') {
        strikerStat.dismissalText = `run out (${resolvedFielderName ?? 'Fielder'})`;
      } else if (dismissalKind === 'hit_wicket') {
        strikerStat.dismissalText = `hit wicket b ${bowlerName}`;
      } else if (dismissalKind === 'hit_twice') {
        strikerStat.dismissalText = 'hit ball twice';
      } else if (dismissalKind === 'obstructing') {
        strikerStat.dismissalText = 'obstructing the field';
      } else if (dismissalKind === 'timed_out') {
        strikerStat.dismissalText = 'timed out';
      } else {
        strikerStat.dismissalText = `b ${bowlerName}`;
      }

      next.fallOfWickets.push({
        wicketNumber: next.wickets,
        runs: next.runs,
        oversText: formatOvers(next.legalBalls),
        batterName: strikerStat.playerName,
        dismissalText: strikerStat.dismissalText,
        bowlerName: isBowlerWicket ? bowlerName : undefined,
        bowlerIdx: isBowlerWicket ? activeBowlerIdx : undefined,
      });
    }

    if (activePartnership) {
      activePartnership.isCurrent = false;
    }

    // New batter comes in at striker end (pick first unused batter so custom order never skips earlier slots)
    const nextAvailableBatter = next.batters.find(
      (b) => !b.isOut && !b.didBat && b.slot !== next.nonStrikerSlot,
    );
    next.strikerSlot = nextAvailableBatter
      ? nextAvailableBatter.slot
      : Math.min(11, Math.max(next.strikerSlot, next.nonStrikerSlot) + 1);
    next.strikerRuns = 0;
    next.strikerBalls = 0;

    if (next.wickets < 10) {
      const nextStrikerIdx = clamp(next.strikerSlot - 1, 0, next.batters.length - 1);
      const nextNonStrikerIdx = clamp(next.nonStrikerSlot - 1, 0, next.batters.length - 1);
      const nextStrikerStat = next.batters[nextStrikerIdx];
      if (nextStrikerStat) {
        nextStrikerStat.didBat = true;
        nextStrikerStat.dismissalText = 'not out';
      }
      next.partnerships.push({
        wicketNumber: next.wickets + 1,
        batter1Name: next.batters[nextStrikerIdx]?.playerName ?? 'Batter',
        batter2Name: next.batters[nextNonStrikerIdx]?.playerName ?? 'Partner',
        batter1Runs: 0,
        batter2Runs: 0,
        runs: 0,
        balls: 0,
        isFirstWicket: false,
        isCurrent: true,
      });
    }
  } else {
    next.strikerRuns += batRuns;
    if (strikerStat) {
      strikerStat.runs += batRuns;
      if (batRuns === 0) {
        strikerStat.dotBalls = (strikerStat.dotBalls ?? 0) + 1;
      }
      if (event.isBoundaryFour) strikerStat.fours += 1;
      if (event.isBoundarySix) strikerStat.sixes += 1;
    }
    if (event.isBoundaryFour) next.fours += 1;
    if (event.isBoundarySix) next.sixes += 1;

    const label =
      event.extraType === 'bye'
        ? `${runs}B`
        : event.extraType === 'leg_bye'
          ? `${runs}LB`
          : event.isBoundarySix
            ? '6'
            : event.isBoundaryFour
              ? '4'
              : String(runs);
    next.currentOverEvents.push(label);
    next.recentBalls.push(label);

    // Rotate strike on odd runs
    if (runs % 2 === 1) {
      const tmpSlot = next.strikerSlot;
      const tmpR = next.strikerRuns;
      const tmpB = next.strikerBalls;
      next.strikerSlot = next.nonStrikerSlot;
      next.strikerRuns = next.nonStrikerRuns;
      next.strikerBalls = next.nonStrikerBalls;
      next.nonStrikerSlot = tmpSlot;
      next.nonStrikerRuns = tmpR;
      next.nonStrikerBalls = tmpB;
    }
  }

  if (next.recentBalls.length > 12) {
    next.recentBalls.shift();
  }

  // Rotate strike, detect maiden over, record over summary, and switch active bowler spell at end of 6 legal balls
  if (next.legalBalls % 6 === 0) {
    if (next.currentOverRuns === 0 && !next.currentOverHasExtra) {
      bowlerStat.maidens += 1;
      next.bowlers[activeBowlerIdx] = bowlerStat;
    }

    const rrrStr = calculateRequiredRate(
      event.targetRuns ?? null,
      next.runs,
      next.legalBalls,
      next.oversLimit,
    );
    const parsedRrr = rrrStr && rrrStr !== '—' ? Number(rrrStr) : null;

    next.overSummaries.push({
      overNumber: next.legalBalls / 6,
      runs: next.currentOverRuns,
      wickets: next.currentOverWickets,
      cumulativeRuns: next.runs,
      requiredRunRate: Number.isFinite(parsedRrr) ? parsedRrr : null,
    });

    next.currentOverRuns = 0;
    next.currentOverWickets = 0;
    next.currentOverHasExtra = false;

    const tmpSlot = next.strikerSlot;
    const tmpR = next.strikerRuns;
    const tmpB = next.strikerBalls;
    next.strikerSlot = next.nonStrikerSlot;
    next.strikerRuns = next.nonStrikerRuns;
    next.strikerBalls = next.nonStrikerBalls;
    next.nonStrikerSlot = tmpSlot;
    next.nonStrikerRuns = tmpR;
    next.nonStrikerBalls = tmpB;
    next.currentOverEvents = [];

    const totalBowlers = Math.max(1, Object.keys(next.bowlers).length);
    const autoPoolCount = Math.min(
      totalBowlers,
      next.oversLimit <= 2 ? 2 : next.oversLimit <= 5 ? 3 : 4,
    );
    const nextBowlerIdx = getNextBowlerIndex(next.legalBalls, next.oversLimit, activeBowlerIdx, autoPoolCount);
    const nextSpell = next.bowlerSpells[nextBowlerIdx] ?? { runs: 0, wickets: 0, legalBalls: 0 };
    next.activeBowlerSlot = nextBowlerIdx;
    next.bowlerRunsConceded = nextSpell.runs;
    next.bowlerWickets = nextSpell.wickets;
    next.bowlerLegalBalls = nextSpell.legalBalls;
  }

  return next;
}

export function isInningsComplete(
  innings: InningsState,
  targetRuns: number | null,
  unlimitedPractice = false,
): boolean {
  if (unlimitedPractice) return false;
  if (targetRuns !== null && innings.runs >= targetRuns) return true;
  if (innings.wickets >= 10) return true;
  if (innings.legalBalls >= innings.oversLimit * 6) return true;
  return false;
}

export function createFielders(): FielderState[] {
  // Standard balanced T20 attacking/ring field (1 keeper, 1 bowler, 9 outfielders)
  const positions: Array<{ id: string; name: string; role: FielderState['role']; x: number; z: number }> = [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.2 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: -0.45, z: -10.4 },
    { id: 'slip', name: 'First Slip', role: 'fielder', x: 2.2, z: 12.6 },
    { id: 'third', name: 'Third Man', role: 'fielder', x: 24, z: 42 },
    { id: 'point', name: 'Point', role: 'fielder', x: 26, z: 4 },
    { id: 'cover', name: 'Extra Cover', role: 'fielder', x: 22, z: -18 },
    { id: 'midoff', name: 'Mid-Off', role: 'fielder', x: 9, z: -32 },
    { id: 'midon', name: 'Mid-On', role: 'fielder', x: -10, z: -31 },
    { id: 'midwkt', name: 'Deep Midwicket', role: 'fielder', x: -38, z: -18 },
    { id: 'sqleg', name: 'Square Leg', role: 'fielder', x: -29, z: 8 },
    { id: 'fine', name: 'Fine Leg', role: 'fielder', x: -24, z: 40 },
  ];

  return positions.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    homePos: { x: p.x, y: 0, z: p.z },
    pos: { x: p.x, y: 0, z: p.z },
    vel: { x: 0, y: 0, z: 0 },
    accel: { x: 0, z: 0 },
    hasBall: p.role === 'bowler',
    diving: false,
    diveTimer: 0,
    diveCooldown: 0,
    recoverTimer: 0,
    throwTimer: 0,
    chasing: false,
    locomotionState: 'idle',
  }));
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function interpolateFielderVelocity(
  f: FielderState,
  desVx: number,
  desVz: number,
  maxSpeed: number,
  dt: number,
  brakingMode = false,
): number {
  const prevVx = f.vel.x;
  const prevVz = f.vel.z;
  const curSpeed = Math.hypot(prevVx, prevVz);
  const desSpeed = Math.hypot(desVx, desVz);
  const speedScale = f.speedScale ?? 1.0;

  let align = 1;
  if (curSpeed > 0.25 && desSpeed > 0.25) {
    align = clamp((prevVx * desVx + prevVz * desVz) / (curSpeed * desSpeed), -1, 1);
  }

  let rate: number;
  if (brakingMode || desSpeed < 0.08) {
    // Natural turf braking deceleration without snapping
    rate = 6.2;
  } else if (align < 0.35) {
    // Athletic cornering / direction-change drag so momentum arcs smoothly
    rate = (6.6 + (1 - align) * 2.2) * (0.88 + 0.12 * speedScale);
  } else if (desSpeed > curSpeed + 0.1) {
    // Progressive drive startup curve from rest into full sprint
    const startupFactor = 0.58 + 0.42 * smoothstep01(0, Math.max(1, maxSpeed * 0.45), curSpeed);
    const baseAccelRate = f.role === 'keeper' ? 9.4 : 7.8;
    rate = baseAccelRate * speedScale * startupFactor;
  } else if (desSpeed < curSpeed - 0.1) {
    rate = 6.4 * (0.9 + 0.1 * speedScale);
  } else {
    rate = 7.5 * speedScale;
  }

  const alpha = 1 - Math.exp(-rate * dt);
  let nextVx = prevVx + (desVx - prevVx) * alpha;
  let nextVz = prevVz + (desVz - prevVz) * alpha;

  const nextSpeed = Math.hypot(nextVx, nextVz);
  if (nextSpeed > maxSpeed && maxSpeed > 0) {
    const capScale = maxSpeed / nextSpeed;
    nextVx *= capScale;
    nextVz *= capScale;
  }
  if (desSpeed < 0.04 && nextSpeed < 0.025) {
    nextVx = 0;
    nextVz = 0;
  }

  f.vel.x = nextVx;
  f.vel.z = nextVz;

  const rawAx = clamp((nextVx - prevVx) / Math.max(1e-4, dt), -22, 22);
  const rawAz = clamp((nextVz - prevVz) / Math.max(1e-4, dt), -22, 22);
  const accelAlpha = 1 - Math.exp(-12 * dt);
  const prevAx = f.accel?.x ?? 0;
  const prevAz = f.accel?.z ?? 0;
  f.accel = {
    x: prevAx + (rawAx - prevAx) * accelAlpha,
    z: prevAz + (rawAz - prevAz) * accelAlpha,
  };

  return Math.hypot(nextVx, nextVz);
}

export function stepFielderDiveAndRecover(f: FielderState, dt: number, finishFast = false): boolean {
  const stats = f.athleticStats;
  const agilityNorm = clamp(((stats?.agility ?? f.skillRating ?? 80) - 50) / 49, 0, 1);
  const fitnessNorm = clamp(((stats?.fitness ?? 85) - 40) / 60, 0, 1);

  if (f.diving) {
    const variant = f.actionVariant ?? 'standard_dive';
    const defaultDur = variant === 'boundary_slide' ? 0.5 : variant === 'dive_catch' ? 0.49 : 0.48;
    f.diveDuration = f.diveDuration ?? defaultDur;
    f.diveTimer = Math.max(0, (f.diveTimer ?? defaultDur) - dt * (finishFast ? 1.25 : 1));
    const decayRate =
      variant === 'boundary_slide'
        ? finishFast
          ? 3.1
          : 2.25
        : variant === 'dive_catch'
          ? finishFast
            ? 2.6
            : 1.85
          : finishFast
            ? 4.4
            : 3.4;
    const slideDecay = Math.exp(-decayRate * dt);
    const prevVx = f.vel.x;
    const prevVz = f.vel.z;
    f.vel.x *= slideDecay;
    f.vel.z *= slideDecay;
    f.pos.x += f.vel.x * dt;
    f.pos.z += f.vel.z * dt;
    f.accel = {
      x: clamp((f.vel.x - prevVx) / Math.max(1e-4, dt), -20, 20),
      z: clamp((f.vel.z - prevVz) / Math.max(1e-4, dt), -20, 20),
    };
    if (f.diveDirX !== undefined && f.diveDirZ !== undefined) {
      f.headingAngle = Math.atan2(-f.diveDirX, -f.diveDirZ);
    }
    f.locomotionState =
      variant === 'boundary_slide'
        ? 'slide'
        : variant === 'dive_catch'
          ? 'dive_catch'
          : 'dive';

    if ((f.diveTimer ?? 0) <= 0) {
      f.diving = false;
      f.diveTimer = 0;
      f.actionVariant = undefined;
      f.diveCooldown = clamp(0.75 - fitnessNorm * 0.22, 0.45, 0.8);
      f.recoverTimer = finishFast ? 0.2 : clamp(0.28 - agilityNorm * 0.08, 0.18, 0.3);
      f.locomotionState = 'recover';
    }
    return true;
  }

  if ((f.recoverTimer ?? 0) > 0) {
    const recSpeedup = 1 + agilityNorm * 0.22;
    f.recoverTimer = Math.max(0, (f.recoverTimer ?? 0) - dt * recSpeedup);
    const recDecay = Math.exp(-5.8 * dt);
    const prevVx = f.vel.x;
    const prevVz = f.vel.z;
    f.vel.x *= recDecay;
    f.vel.z *= recDecay;
    f.pos.x += f.vel.x * dt;
    f.pos.z += f.vel.z * dt;
    f.accel = {
      x: clamp((f.vel.x - prevVx) / Math.max(1e-4, dt), -18, 18),
      z: clamp((f.vel.z - prevVz) / Math.max(1e-4, dt), -18, 18),
    };
    f.locomotionState = 'recover';
    if (f.recoverTimer <= 0) {
      f.recoverTimer = 0;
      f.locomotionState = 'idle';
    }
    return true;
  }

  return false;
}

export function stepFielders(
  fielders: FielderState[],
  ball: BallPhysicsState,
  dt: number,
): { interceptedBy: FielderState | null; caughtInAir: boolean } {
  let interceptedBy: FielderState | null = null;
  let caughtInAir = false;
  if (dt <= 0 || !Number.isFinite(dt)) {
    return { interceptedBy, caughtInAir };
  }

  for (const f of fielders) {
    if ((f.throwTimer ?? 0) > 0) {
      f.throwTimer = Math.max(0, (f.throwTimer ?? 0) - dt);
      if (f.throwTimer <= 0) {
        f.throwTimer = 0;
        if (f.actionVariant === 'direct_hit_throw' || f.actionVariant === 'standard_throw') {
          f.actionVariant = undefined;
        }
      }
    }
    if ((f.diveCooldown ?? 0) > 0) {
      f.diveCooldown = Math.max(0, (f.diveCooldown ?? 0) - dt);
    }
  }

  if (!ball.hitByBat || !ball.active || ball.hitBoundary > 0) {
    // Return fielders smoothly to home positions with natural slide recovery and arrival braking
    for (const f of fielders) {
      f.chasing = false;
      if (stepFielderDiveAndRecover(f, dt, true)) {
        continue;
      }
      const dx = f.homePos.x - f.pos.x;
      const dz = f.homePos.z - f.pos.z;
      const dist = Math.hypot(dx, dz);
      const maxReturnSpeed = 4.6;
      let desVx = 0;
      let desVz = 0;
      if (dist > 0.04) {
        const arriveCurve = dist > 2.8 ? 1 : smoothstep01(0.04, 2.8, dist);
        const returnSpeed = maxReturnSpeed * arriveCurve;
        desVx = (dx / dist) * returnSpeed;
        desVz = (dz / dist) * returnSpeed;
      }

      const speed = interpolateFielderVelocity(f, desVx, desVz, maxReturnSpeed, dt, dist < 0.7);
      if (speed > 0.015) {
        const stepDist = Math.min(dist + 0.04, speed * dt);
        f.pos.x += (f.vel.x / speed) * stepDist;
        f.pos.z += (f.vel.z / speed) * stepDist;
      }

      if ((f.throwTimer ?? 0) > 0) {
        f.locomotionState =
          f.actionVariant === 'direct_hit_throw' ? 'direct_hit_throw' : 'throw';
      } else if (speed > 0.35) {
        f.headingAngle = Math.atan2(-f.vel.x, -f.vel.z);
        f.locomotionState = 'return';
      } else {
        if (speed < 0.06) {
          f.headingAngle = undefined;
        }
        f.locomotionState = 'idle';
      }
    }
    return { interceptedBy, caughtInAir };
  }

  const ballSpeed = Math.hypot(ball.vel.x, ball.vel.z);
  const ballRadialDist = Math.hypot(ball.pos.x, ball.pos.z);

  // Predict where ball will be ~0.35s ahead to select primary chasers
  const leadTargetX = clamp(ball.pos.x + ball.vel.x * 0.35, -65, 65);
  const leadTargetZ = clamp(ball.pos.z + ball.vel.z * 0.35, -65, 65);

  // Pick nearest 2 fielders with 1.35m hysteresis bonus for active chasers to prevent frame ping-ponging
  const sorted = [...fielders].sort((a, b) => {
    const da = Math.hypot(a.pos.x - leadTargetX, a.pos.z - leadTargetZ) - (a.chasing ? 1.35 : 0);
    const db = Math.hypot(b.pos.x - leadTargetX, b.pos.z - leadTargetZ) - (b.chasing ? 1.35 : 0);
    return da - db;
  });

  const chasers = new Set([sorted[0]?.id, sorted[1]?.id]);

  for (const f of fielders) {
    const stats = f.athleticStats;
    const agilityNorm = clamp(((stats?.agility ?? f.skillRating ?? 80) - 50) / 49, 0, 1);
    const catchingNorm = clamp(((stats?.catching ?? f.skillRating ?? 80) - 50) / 49, 0, 1);
    const sprintNorm = clamp(((stats?.sprintSpeed ?? 80) - 50) / 49, 0, 1);

    const baseSpeed = f.role === 'bowler' ? 4.6 : f.role === 'keeper' ? 6.6 : 8.2;
    const maxSpeed = baseSpeed * (f.speedScale ?? 1.0);
    const isChaser = chasers.has(f.id);
    f.chasing = isChaser;

    if (stepFielderDiveAndRecover(f, dt, false)) {
      // Fall through to intercept check if still diving/sliding
    } else if (isChaser) {
      const distNow = Math.hypot(ball.pos.x - f.pos.x, ball.pos.z - f.pos.z);
      const lookAhead = clamp(distNow / (ballSpeed + maxSpeed + 0.1), 0, 0.55);
      const predX = clamp(ball.pos.x + ball.vel.x * lookAhead, -65, 65);
      const predZ = clamp(ball.pos.z + ball.vel.z * lookAhead, -65, 65);
      const rawBlend = distNow < 2.1 ? clamp(1 - distNow / 2.1, 0, 1) : 0;
      const aimX = predX * (1 - rawBlend) + ball.pos.x * rawBlend;
      const aimZ = predZ * (1 - rawBlend) + ball.pos.z * rawBlend;

      const tx = aimX - f.pos.x;
      const tz = aimZ - f.pos.z;
      const targetDist = Math.hypot(tx, tz);

      let desVx = 0;
      let desVz = 0;
      if (targetDist > 0.04) {
        const arriveGain = targetDist > 1.05 ? 1 : smoothstep01(0.04, 1.05, targetDist);
        const desiredSpeed = maxSpeed * arriveGain;
        desVx = (tx / targetDist) * desiredSpeed;
        desVz = (tz / targetDist) * desiredSpeed;
      }

      const prevSpeed = Math.hypot(f.vel.x, f.vel.z);
      // Agility tightens acceleration & turn responsiveness cleanly
      const agileDt = dt * (0.9 + agilityNorm * 0.26);
      const curSpeed = interpolateFielderVelocity(
        f,
        desVx,
        desVz,
        maxSpeed,
        agileDt,
        targetDist < 0.45,
      );
      f.pos.x += f.vel.x * dt;
      f.pos.z += f.vel.z * dt;

      if (curSpeed > 0.35) {
        f.headingAngle = Math.atan2(-f.vel.x, -f.vel.z);
      }

      if ((f.throwTimer ?? 0) > 0) {
        f.locomotionState =
          f.actionVariant === 'direct_hit_throw' ? 'direct_hit_throw' : 'throw';
      } else if (curSpeed < prevSpeed - 0.15 && curSpeed > 0.45 && targetDist < 1.2) {
        f.locomotionState = 'brake';
      } else if (curSpeed >= maxSpeed * 0.56) {
        f.locomotionState = 'sprint';
      } else if (curSpeed >= 0.25) {
        f.locomotionState = 'jog';
      } else {
        f.locomotionState = 'idle';
      }

      // Stat-governed athletic fielding triggers (spectacular diving catch, boundary sliding stop, or athletic dive)
      if ((f.role === 'fielder' || f.role === 'keeper') && (f.diveCooldown ?? 0) <= 0) {
        const interceptX = ball.pos.x + ball.vel.x * 0.14 - f.pos.x;
        const interceptZ = ball.pos.z + ball.vel.z * 0.14 - f.pos.z;
        const iDist = Math.hypot(interceptX, interceptZ) || 1;

        const diveCatchMaxReach = 2.45 + catchingNorm * 0.8 + agilityNorm * 0.35;
        const slideStopMaxReach = 2.55 + agilityNorm * 0.65 + sprintNorm * 0.35;
        const stdDiveMaxReach = 2.35 + agilityNorm * 0.45;

        const isAirborneCatchChance =
          ball.bounces === 0 &&
          ball.pos.y >= 0.34 &&
          ball.pos.y <= 2.45 + catchingNorm * 0.28 &&
          ballSpeed > 5.2 &&
          distNow > 1.05 &&
          distNow < diveCatchMaxReach;

        const isBoundarySlideChance =
          !isAirborneCatchChance &&
          f.role === 'fielder' &&
          ballRadialDist >= 39 &&
          ball.pos.y <= 0.85 &&
          ballSpeed > 6.5 &&
          distNow > 0.95 &&
          distNow < slideStopMaxReach;

        const isStandardDiveChance =
          !isAirborneCatchChance &&
          !isBoundarySlideChance &&
          ballSpeed > 7.5 &&
          ball.pos.y <= 1.95 &&
          distNow > 1.15 &&
          distNow < stdDiveMaxReach;

        if (isAirborneCatchChance) {
          f.diving = true;
          f.actionVariant = 'dive_catch';
          f.diveDuration = 0.49;
          f.diveTimer = 0.49;
          f.diveHeight = clamp(ball.pos.y * 0.82, 0.5, 1.65);
          f.recoverTimer = 0;
          f.diveDirX = interceptX / iDist;
          f.diveDirZ = interceptZ / iDist;
          const burstSpeed = maxSpeed * (1.28 + agilityNorm * 0.22);
          f.vel.x = f.diveDirX * burstSpeed;
          f.vel.z = f.diveDirZ * burstSpeed;
          f.headingAngle = Math.atan2(-f.diveDirX, -f.diveDirZ);
          f.locomotionState = 'dive_catch';
        } else if (isBoundarySlideChance) {
          f.diving = true;
          f.actionVariant = 'boundary_slide';
          f.diveDuration = 0.5;
          f.diveTimer = 0.5;
          f.diveHeight = 0;
          f.recoverTimer = 0;
          f.diveDirX = interceptX / iDist;
          f.diveDirZ = interceptZ / iDist;
          const burstSpeed = maxSpeed * (1.26 + sprintNorm * 0.2);
          f.vel.x = f.diveDirX * burstSpeed;
          f.vel.z = f.diveDirZ * burstSpeed;
          f.headingAngle = Math.atan2(-f.diveDirX, -f.diveDirZ);
          f.locomotionState = 'slide';
        } else if (isStandardDiveChance) {
          f.diving = true;
          f.actionVariant = 'standard_dive';
          f.diveDuration = 0.48;
          f.diveTimer = 0.48;
          f.diveHeight = 0.25;
          f.recoverTimer = 0;
          f.diveDirX = interceptX / iDist;
          f.diveDirZ = interceptZ / iDist;
          const burstSpeed = maxSpeed * (1.26 + agilityNorm * 0.14);
          f.vel.x = f.diveDirX * burstSpeed;
          f.vel.z = f.diveDirZ * burstSpeed;
          f.headingAngle = Math.atan2(-f.diveDirX, -f.diveDirZ);
          f.locomotionState = 'dive';
        }
      }
    } else {
      const curSpeed = interpolateFielderVelocity(f, 0, 0, maxSpeed, dt, true);
      if (curSpeed > 0.015) {
        f.pos.x += f.vel.x * dt;
        f.pos.z += f.vel.z * dt;
        f.locomotionState = curSpeed > 0.5 ? 'brake' : 'idle';
      } else {
        f.locomotionState =
          (f.throwTimer ?? 0) > 0
            ? f.actionVariant === 'direct_hit_throw'
              ? 'direct_hit_throw'
              : 'throw'
            : 'idle';
      }
    }

    if (isChaser || f.diving) {
      const distToBall = Math.hypot(ball.pos.x - f.pos.x, ball.pos.z - f.pos.z);
      const diveBonus =
        f.actionVariant === 'dive_catch'
          ? 0.45 + catchingNorm * 0.35
          : f.actionVariant === 'boundary_slide'
            ? 0.42 + agilityNorm * 0.28
            : f.diving
              ? 0.4
              : 0;
      const catchRadius =
        (f.role === 'keeper' ? 1.25 : f.role === 'bowler' ? 0.72 : 1.42) + diveBonus;
      const maxCatchY = f.actionVariant === 'dive_catch' ? 2.38 + catchingNorm * 0.32 : 2.15;
      const canCatchHeight = ball.pos.y <= maxCatchY;

      // Require realistic reaction travel time before a fielder or bowler can grab a struck ball
      const travelReady =
        f.role === 'keeper'
          ? ball.age > 0.06
          : f.role === 'bowler'
            ? ball.age > 0.36
            : ball.age > 0.22;

      if (travelReady && distToBall <= catchRadius && canCatchHeight) {
        if (ball.bounces === 0 && ball.pos.y > 0.18 && canCatchHeight) {
          caughtInAir = true;
          interceptedBy = f;
          for (const other of fielders) {
            other.hasBall = false;
          }
          f.hasBall = true;
          if (f.diving) {
            // Preserve airborne dive_catch finish into dead_ball recovery
            f.diveTimer = clamp(f.diveTimer ?? 0.24, 0.2, 0.38);
          } else {
            f.throwTimer = 0;
            f.throwDuration = undefined;
            f.actionVariant = undefined;
            f.locomotionState = 'idle';
            if (distToBall > 0.02) {
              f.headingAngle = Math.atan2(-(ball.pos.x - f.pos.x), -(ball.pos.z - f.pos.z));
              if (distToBall > 0.32) {
                const stepClose = Math.min(distToBall - 0.24, 0.85);
                f.pos.x += ((ball.pos.x - f.pos.x) / distToBall) * stepClose;
                f.pos.z += ((ball.pos.z - f.pos.z) / distToBall) * stepClose;
              }
            }
            f.vel.x = 0;
            f.vel.z = 0;
          }
          const yaw = f.headingAngle ?? 0;
          const fwdX = -Math.sin(yaw);
          const fwdZ = -Math.cos(yaw);
          const handReach = f.diving ? 0.42 : 0.26;
          const handY = f.diving ? clamp(ball.pos.y, 0.52, 1.45) : clamp(ball.pos.y, 0.96, 1.72);
          ball.pos.x = f.pos.x + fwdX * handReach;
          ball.pos.y = handY;
          ball.pos.z = f.pos.z + fwdZ * handReach;
          ball.vel.x = 0;
          ball.vel.y = 0;
          ball.vel.z = 0;
          const lastTrail = ball.trail[ball.trail.length - 1];
          if (
            lastTrail &&
            Math.hypot(ball.pos.x - lastTrail.x, ball.pos.y - lastTrail.y, ball.pos.z - lastTrail.z) <= 0.16
          ) {
            lastTrail.x = ball.pos.x;
            lastTrail.y = ball.pos.y;
            lastTrail.z = ball.pos.z;
          } else {
            ball.trail.push({ ...ball.pos });
            if (ball.trail.length > 72) {
              ball.trail.shift();
            }
          }
          ball.caughtInAir = true;
          ball.active = false;
          return { interceptedBy, caughtInAir };
        }
        if (ball.bounces >= 1 || ball.pos.y <= 0.18) {
          interceptedBy = f;
          for (const other of fielders) {
            other.hasBall = false;
          }
          f.hasBall = true;
          if (f.diving && f.actionVariant === 'boundary_slide') {
            // Let boundary slide complete visually unless MatchController launches an immediate run-out throw
            f.diveTimer = clamp(f.diveTimer ?? 0.26, 0.22, 0.42);
            f.locomotionState = 'slide';
          } else {
            if (distToBall > 0.02) {
              f.headingAngle = Math.atan2(-(ball.pos.x - f.pos.x), -(ball.pos.z - f.pos.z));
            }
            f.throwTimer = 0.42;
            f.throwDuration = 0.42;
            f.actionVariant = 'standard_throw';
            f.locomotionState = 'throw';
          }
          const yaw = f.headingAngle ?? 0;
          const fwdX = -Math.sin(yaw);
          const fwdZ = -Math.cos(yaw);
          ball.pos.x = f.pos.x + fwdX * 0.26;
          ball.pos.y = clamp(ball.pos.y, PITCH_CONSTANTS.ballRadius, 0.42);
          ball.pos.z = f.pos.z + fwdZ * 0.26;
          ball.vel.x = 0;
          ball.vel.y = 0;
          ball.vel.z = 0;
          ball.active = false;
          return { interceptedBy, caughtInAir: false };
        }
      }
    }
  }

  return { interceptedBy, caughtInAir };
}

export function estimateRunsFromFielding(ball: BallPhysicsState, interceptedBy: FielderState | null): number {
  if (ball.hitBoundary === 6) return 6;
  if (ball.hitBoundary === 4) return 4;
  if (ball.caughtInAir || ball.hitStumps) return 0;

  const distFromPitch = Math.hypot(ball.pos.x, ball.pos.z - PITCH_CONSTANTS.batterStumpsZ * 0.3);
  if (distFromPitch < 8) return 0;
  if (distFromPitch < 22) return interceptedBy ? 1 : 2;
  if (distFromPitch < 42) return 2;
  return 3;
}

export function chooseAiDelivery(
  overBallIndex: number,
  targetRuns: number | null,
  currentRuns: number,
  dda?: DynamicDifficultySnapshot,
): DeliveryConfig {
  const smartness = dda?.aiDeliverySmartness ?? 0.5;
  const paceFactor = dda?.aiPaceFactor ?? 1.0;
  const movementFactor = dda?.aiMovementFactor ?? 1.0;

  // Lower DDA tiers stick more to predictable seam/spin lines; higher tiers mix yorkers & bouncers actively
  const types: DeliveryType[] =
    smartness < 0.32
      ? ['fast', 'medium', 'inswing', 'offspin', 'good_length', 'outswing', 'legspin']
      : [
          'fast',
          'medium',
          'inswing',
          'outswing',
          'reverse_swing',
          'slower',
          'good_length',
          'short_ball',
          'full_toss',
          'offspin',
          'legspin',
          'googly',
          'doosra',
          'carrom',
          'yorker',
          'bouncer',
        ];
  const idx = (overBallIndex * 3 + (currentRuns % 5)) % types.length;
  let type: DeliveryType = types[idx];

  // Pressure yorker at death when defending tight target (scaled by smartness)
  if (
    targetRuns !== null &&
    targetRuns - currentRuns <= 12 &&
    overBallIndex >= 4 &&
    smartness >= 0.35
  ) {
    type = 'yorker';
  }

  const presets: Record<DeliveryType, Omit<DeliveryConfig, 'type'>> = {
    fast: { targetX: 0.14, targetZ: 4.4, paceKmh: 136, swingAccel: 0.3, spinImpulseX: 0.3, releaseX: 0.42 },
    medium: { targetX: 0.16, targetZ: 4.9, paceKmh: 122, swingAccel: 1.3, spinImpulseX: 0.45, releaseX: 0.42 },
    inswing: { targetX: 0.26, targetZ: 5.0, paceKmh: 131, swingAccel: -2.6, spinImpulseX: -0.45, releaseX: 0.45 },
    outswing: { targetX: -0.06, targetZ: 4.8, paceKmh: 130, swingAccel: 2.6, spinImpulseX: 0.5, releaseX: 0.45 },
    reverse_swing: { targetX: 0.25, targetZ: 6.4, paceKmh: 141, swingAccel: -3.6, spinImpulseX: -0.35, releaseX: 0.44 },
    slower: { targetX: 0.2, targetZ: 5.5, paceKmh: 108, swingAccel: 0.5, spinImpulseX: -1.8, releaseX: 0.42 },
    yorker: { targetX: 0.03, targetZ: 8.4, paceKmh: 139, swingAccel: -0.8, spinImpulseX: 0.2, releaseX: 0.38 },
    bouncer: { targetX: 0.08, targetZ: -0.7, paceKmh: 134, swingAccel: 0.2, spinImpulseX: 0.2, releaseX: 0.44 },
    full_toss: { targetX: 0.05, targetZ: 9.0, paceKmh: 130, swingAccel: 0.4, spinImpulseX: 0.1, releaseX: 0.4 },
    good_length: { targetX: 0.22, targetZ: 4.0, paceKmh: 133, swingAccel: 1.0, spinImpulseX: 0.6, releaseX: 0.43 },
    short_ball: { targetX: 0.14, targetZ: 0.4, paceKmh: 136, swingAccel: 0.25, spinImpulseX: 0.25, releaseX: 0.44 },
    offspin: { targetX: 0.3, targetZ: 6.1, paceKmh: 85, swingAccel: 0.25, spinImpulseX: -3.0, releaseX: -0.45 },
    legspin: { targetX: -0.26, targetZ: 6.2, paceKmh: 82, swingAccel: -0.35, spinImpulseX: 3.2, releaseX: 0.45 },
    googly: { targetX: 0.12, targetZ: 6.0, paceKmh: 84, swingAccel: 0.25, spinImpulseX: -3.2, releaseX: 0.45 },
    doosra: { targetX: 0.24, targetZ: 6.1, paceKmh: 88, swingAccel: -0.25, spinImpulseX: 3.0, releaseX: -0.45 },
    carrom: { targetX: -0.1, targetZ: 5.9, paceKmh: 90, swingAccel: -0.2, spinImpulseX: 2.8, releaseX: -0.42 },
  };

  const base = presets[type];
  return {
    type,
    targetX: base.targetX,
    targetZ: base.targetZ,
    paceKmh: clamp(Math.round(base.paceKmh * paceFactor), 72, 152),
    swingAccel: Number((base.swingAccel * movementFactor).toFixed(2)),
    spinImpulseX: Number((base.spinImpulseX * movementFactor).toFixed(2)),
    releaseX: base.releaseX,
  };
}

export function resolveEffectiveShotStyle(params: {
  shotStyle?: ShotStyle;
  directionDeg: number;
  footwork: 'front' | 'back';
  lofted?: boolean;
  ballBounceZ?: number | null;
  powerScale?: number;
}): ResolvedShotStyle {
  const { shotStyle, directionDeg, footwork, lofted = false, ballBounceZ = null, powerScale = 1.0 } = params;
  if (shotStyle && shotStyle !== 'auto') {
    return shotStyle;
  }

  // Leg-side shots (negative directionDeg)
  if (directionDeg <= -20) {
    if (footwork === 'back') {
      return directionDeg <= -98 ? 'hook' : 'pull';
    }
    if (directionDeg <= -112) return 'paddle_sweep';
    if (directionDeg <= -64 && (ballBounceZ === null || ballBounceZ >= 3.6 || Math.abs(directionDeg) >= 72)) {
      return 'sweep';
    }
    if (lofted && directionDeg >= -62 && directionDeg <= -26) {
      return 'helicopter';
    }
    return 'straight_drive';
  }

  // Off-side shots (positive directionDeg)
  if (directionDeg >= 20) {
    if (footwork === 'back') {
      if (lofted && directionDeg >= 110) return 'upper_cut';
      if (directionDeg >= 110) return 'late_cut';
      if (directionDeg >= 48) return 'cut';
      return 'cover_drive';
    }
    if (directionDeg >= 92) return 'reverse_sweep';
    return 'cover_drive';
  }

  // Straight (-20 .. +20)
  if (!lofted && powerScale < 0.65) {
    return 'defensive';
  }
  return 'straight_drive';
}

export function chooseAiShot(
  ball: BallPhysicsState,
  difficultyRating = 85,
  context?: {
    delivery?: DeliveryConfig;
    bounceZ?: number | null;
    ballIndex?: number;
    aggressionScale?: number;
  },
): ShotInput {
  const effectiveBounceZ = context?.bounceZ ?? context?.delivery?.targetZ ?? 5.2;
  const deliveryType = context?.delivery?.type;
  const ballIdx = context?.ballIndex ?? 0;
  const aggression = context?.aggressionScale ?? 1.0;

  // Deterministic pseudo-random values in [0, 1) that vary cleanly per ball and delivery geometry
  const hashA = Math.abs(Math.sin(ballIdx * 12.9898 + ball.pos.x * 78.233 + effectiveBounceZ * 37.719));
  const u1 = (hashA * 43758.5453) % 1;
  const u2 = (hashA * 19341.123) % 1;
  const signedRand = u1 * 2 - 1; // [-1, +1)

  // Compute delivery threat so good bowling (yorkers, bouncers, swing, spin, outside-off corridor) pressures AI
  const isYorker = effectiveBounceZ >= 7.6 || deliveryType === 'yorker';
  const isBouncer = effectiveBounceZ <= 1.2 || deliveryType === 'bouncer';
  const isSpin =
    deliveryType === 'offspin' ||
    deliveryType === 'legspin' ||
    deliveryType === 'googly' ||
    deliveryType === 'doosra' ||
    deliveryType === 'carrom';
  const swingThreat = Math.abs(ball.swingAccel) >= 2.0 ? 0.075 : 0;
  const spinThreat = Math.abs(ball.spinImpulseX) >= 2.5 ? 0.075 : 0;
  const corridorThreat = Math.abs(ball.pos.x) >= 0.32 && Math.abs(ball.pos.x) <= 0.85 ? 0.055 : 0;
  const lengthThreat = isYorker ? 0.125 : isBouncer ? 0.105 : 0;

  // Base timing spread scaled by calibrated team rating and delivery threat
  const ratingEase = clamp((100 - difficultyRating) / 100, 0.04, 0.36);
  const maxSpread = clamp(0.11 + ratingEase * 0.55 + lengthThreat + swingThreat + spinThreat + corridorThreat, 0.14, 0.40);

  const timingOffsetSec = signedRand * maxSpread;

  // Aim toward reasonable cricket zones
  const rawSide =
    ball.pos.x > 0.12
      ? 24 + u2 * 64
      : ball.pos.x < -0.12
        ? -28 - u2 * 64
        : (u2 > 0.5 ? 1 : -1) * (10 + u2 * 38);

  // Only loft half-volleys / slot deliveries (bounceZ 4.3..7.4) scaled by DDA aggression
  const isSlotLength = effectiveBounceZ >= 4.3 && effectiveBounceZ <= 7.4 && !isYorker && !isBouncer;
  const slotThreshold = clamp(0.68 / aggression, 0.48, 0.88);
  const toughThreshold = clamp(0.92 / aggression, 0.82, 0.98);
  const lofted = isSlotLength && Math.abs(ball.pos.x) < 0.36 ? u2 > slotThreshold : u2 > toughThreshold;
  const footwork: 'front' | 'back' = effectiveBounceZ > 3.2 ? 'front' : 'back';

  // Pick authentic shot style matching ball length, line, and loft intent
  let shotStyle: ResolvedShotStyle;
  if (effectiveBounceZ <= 2.8 || deliveryType === 'bouncer' || deliveryType === 'short_ball') {
    if (rawSide <= 8) {
      shotStyle = lofted && u1 > 0.45 ? 'hook' : 'pull';
    } else {
      shotStyle = lofted && rawSide >= 56 ? 'upper_cut' : 'cut';
    }
  } else if (isSpin && effectiveBounceZ >= 4.0) {
    if (rawSide <= -50) {
      shotStyle = u1 > 0.72 ? 'paddle_sweep' : 'sweep';
    } else if (rawSide >= 56 && u1 > 0.66) {
      shotStyle = 'reverse_sweep';
    } else if (rawSide >= 20) {
      shotStyle = 'cover_drive';
    } else {
      shotStyle = 'straight_drive';
    }
  } else if (isYorker) {
    shotStyle = lofted && u1 > 0.62 ? 'helicopter' : u1 < 0.34 ? 'defensive' : 'straight_drive';
  } else if (rawSide >= 20) {
    shotStyle = footwork === 'back' && rawSide >= 64 ? 'late_cut' : 'cover_drive';
  } else if (rawSide <= -22) {
    shotStyle = footwork === 'back' ? 'pull' : u1 > 0.7 && effectiveBounceZ >= 5.0 ? 'sweep' : 'straight_drive';
  } else {
    shotStyle = !lofted && u1 < 0.2 ? 'defensive' : 'straight_drive';
  }

  return {
    directionDeg: rawSide,
    lofted,
    footwork,
    timingOffsetSec,
    shotStyle,
  };
}

export interface CreateTournamentOptions {
  teamCount?: number;
  legs?: number;
  oversLimit?: number;
  roundRobinHasFinal?: boolean;
  participantTeamIds?: string[];
  teams?: TeamConfig[];
}

export interface TournamentMatchCompletionMeta {
  outcome?: MatchOutcomeType;
  winnerId?: string | null;
  superOverWinnerId?: string | null;
  teamAScore?: TeamInningsScore | null;
  teamBScore?: TeamInningsScore | null;
}

function mapFormatToStrategy(format: TournamentFormat): {
  strategyId: TournamentStrategyId;
  defaultTeamCount: number;
  roundRobinHasFinal: boolean;
} {
  switch (format) {
    case 'page_playoff':
    case 'champions_trophy':
      return { strategyId: 'page_playoff', defaultTeamCount: 4, roundRobinHasFinal: true };
    case 'ipl_playoff':
      return { strategyId: 'ipl_playoff', defaultTeamCount: 4, roundRobinHasFinal: true };
    case 'franchise_league':
      return { strategyId: 'ipl_playoff', defaultTeamCount: 6, roundRobinHasFinal: true };
    case 'round_robin':
      return { strategyId: 'round_robin', defaultTeamCount: 4, roundRobinHasFinal: false };
    case 'tri_series':
      return { strategyId: 'round_robin', defaultTeamCount: 3, roundRobinHasFinal: true };
    case 'super_league':
      return { strategyId: 'round_robin', defaultTeamCount: 4, roundRobinHasFinal: true };
    case 'group_knockout':
    case 'world_cup':
    case 't20_world_cup':
      return {
        strategyId: format === 'group_knockout' ? 'group_knockout' : 'knockout',
        defaultTeamCount: format === 'group_knockout' ? 6 : 8,
        roundRobinHasFinal: true,
      };
    case 'knockout8':
      return { strategyId: 'knockout', defaultTeamCount: 8, roundRobinHasFinal: true };
    case 'knockout4':
    default:
      return { strategyId: 'knockout', defaultTeamCount: 4, roundRobinHasFinal: true };
  }
}

function buildOrderedParticipants(
  playerTeamId: string,
  others: TeamConfig[],
  teamCount: number,
  strategyId: TournamentStrategyId,
): string[] {
  const cappedCount = Math.max(2, Math.min(TEAMS.length, teamCount));
  const selectedOthers = others.slice(0, cappedCount - 1).map((t) => t.id);
  const preferredOpp = selectedOthers[0];
  const rest = selectedOthers.slice(1);

  if (!preferredOpp) {
    return [playerTeamId];
  }

  if (strategyId === 'knockout') {
    return [playerTeamId, preferredOpp, ...rest];
  }

  if (strategyId === 'group_knockout') {
    // Group A receives even indices (0, 2, 4, ...); place player & preferredOpp so Group A Match 1 pairs them
    const groupASize = Math.ceil(cappedCount / 2);
    const groupBSize = Math.floor(cappedCount / 2);
    const groupATeams =
      groupASize % 2 === 1
        ? [rest[0] ?? preferredOpp, playerTeamId, preferredOpp, ...rest.slice(1, groupASize - 2)]
        : [playerTeamId, ...rest.slice(0, Math.max(0, groupASize - 2)), preferredOpp];
    const used = new Set(groupATeams);
    const groupBTeams = [playerTeamId, ...selectedOthers].filter((id) => !used.has(id)).slice(0, groupBSize);
    const interleaved: string[] = [];
    const maxLen = Math.max(groupATeams.length, groupBTeams.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < groupATeams.length) interleaved.push(groupATeams[i]);
      if (i < groupBTeams.length) interleaved.push(groupBTeams[i]);
    }
    return interleaved;
  }

  // Round Robin / Page Playoff / IPL Playoff:
  // Even count -> pool[0] meets pool[last] in Match 1; Odd count -> pool[1] meets pool[2] in Match 1
  if (cappedCount % 2 === 1 && rest.length >= 1) {
    return [rest[0], playerTeamId, preferredOpp, ...rest.slice(1)];
  }
  return [playerTeamId, ...rest, preferredOpp];
}

function fixtureToTournamentMatch(f: TournamentFixture): TournamentMatch {
  return {
    id: f.id,
    round: f.round,
    teamAId: f.teamAId,
    teamBId: f.teamBId,
    winnerId: f.winnerId,
    summary: f.summary,
    status: f.status,
    stage: f.stage,
    outcome: f.outcome,
    advancingTeamId: f.advancingTeamId,
    teamAScore: f.teamAScore,
    teamBScore: f.teamBScore,
  };
}

function snapshotToTournamentState(
  format: TournamentFormat,
  playerTeamId: string,
  snap: TournamentEngineSnapshot,
  preferredMatchIndex?: number,
): TournamentState {
  const matches = snap.fixtures.map(fixtureToTournamentMatch);
  let nextIdx = typeof preferredMatchIndex === 'number' ? preferredMatchIndex : -1;
  if (nextIdx < 0) {
    nextIdx = snap.fixtures.findIndex(
      (f) =>
        f.status !== 'COMPLETED' &&
        (f.teamAId === playerTeamId || f.teamBId === playerTeamId),
    );
  }
  if (nextIdx < 0) {
    nextIdx = snap.fixtures.findIndex((f) => f.status !== 'COMPLETED');
  }
  if (nextIdx < 0) {
    nextIdx = Math.max(0, matches.length - 1);
  }
  return {
    format,
    playerTeamId,
    matches,
    currentMatchIndex: nextIdx,
    championId: snap.championId,
    teamCount: snap.config.teamIds.length,
    legs: snap.config.legs,
    engine: snap,
  };
}

export function createTournamentState(
  playerTeamId: string,
  format: TournamentFormat = 'knockout4',
  preferredOpponentId?: string,
  options: CreateTournamentOptions = {},
): TournamentState {
  const rosterPool = options.teams && options.teams.length > 0 ? options.teams : TEAMS;
  const resolveTeam = (id: string): TeamConfig =>
    rosterPool.find((t) => t.id === id) ?? getTeamById(id);

  const baseOthers = rosterPool.filter((t) => t.id !== playerTeamId);
  const explicitIds = Array.from(
    new Set((options.participantTeamIds ?? []).filter((id) => id !== playerTeamId)),
  );
  let orderedPool: TeamConfig[];
  if (explicitIds.length > 0) {
    const explicitTeams = explicitIds.map((id) => resolveTeam(id));
    const remaining = baseOthers.filter((t) => !explicitIds.includes(t.id));
    orderedPool = [...explicitTeams, ...remaining];
  } else {
    orderedPool = baseOthers;
  }

  const preferred =
    preferredOpponentId && preferredOpponentId !== playerTeamId
      ? orderedPool.find((t) => t.id === preferredOpponentId)
      : undefined;
  const others = preferred
    ? [preferred, ...orderedPool.filter((t) => t.id !== preferred.id)]
    : orderedPool;

  if (format === 'ashes_series') {
    const oppId = others[0].id;
    const matches: TournamentMatch[] = [
      { id: 'ashes1', round: '1st Test', teamAId: playerTeamId, teamBId: oppId, winnerId: null, summary: null, status: 'SCHEDULED' },
      { id: 'ashes2', round: '2nd Test', teamAId: playerTeamId, teamBId: oppId, winnerId: null, summary: null, status: 'SCHEDULED' },
      { id: 'ashes3', round: '3rd Test (Final)', teamAId: playerTeamId, teamBId: oppId, winnerId: null, summary: null, status: 'SCHEDULED' },
    ];
    return { format, playerTeamId, matches, currentMatchIndex: 0, championId: null, teamCount: 2, legs: 1 };
  }

  const mapped = mapFormatToStrategy(format);
  const teamCount =
    options.teamCount ??
    (options.participantTeamIds && options.participantTeamIds.length >= 2
      ? options.participantTeamIds.length
      : mapped.defaultTeamCount);
  const legs = Math.max(1, options.legs ?? 1);
  const oversLimit = Math.max(1, options.oversLimit ?? 20);
  const roundRobinHasFinal = options.roundRobinHasFinal ?? mapped.roundRobinHasFinal;

  const teamIds = buildOrderedParticipants(playerTeamId, others, teamCount, mapped.strategyId);
  const teamRatings: Record<string, number> = {};
  const teamShortNames: Record<string, string> = {};
  for (const id of teamIds) {
    const t = resolveTeam(id);
    teamRatings[id] = t.rating;
    teamShortNames[id] = t.shortName;
  }

  const engine = new Tournament({
    format: mapped.strategyId,
    teamIds,
    teamRatings,
    teamShortNames,
    legs,
    oversLimit,
    roundRobinHasFinal,
    playerTeamId,
  });

  // Fast-forward any leading AI-only match if player's first fixture isn't index 0
  engine.advanceToPlayerNextMatch(playerTeamId);
  return snapshotToTournamentState(format, playerTeamId, engine.toSnapshot());
}

function parseMarginRunsFallback(summaryText: string): number {
  const runsMatch = summaryText.match(/(\d+)\s+runs?/i);
  if (runsMatch) return Math.max(1, Number(runsMatch[1]));
  const wktsMatch = summaryText.match(/(\d+)\s+wickets?/i);
  if (wktsMatch) return Math.max(4, Number(wktsMatch[1]) * 2);
  return 10;
}

export function advanceTournamentAfterPlayerMatch(
  tournament: TournamentState,
  playerWon: boolean,
  summaryText: string,
  meta: TournamentMatchCompletionMeta = {},
): TournamentState {
  if (tournament.engine) {
    const engine = Tournament.fromSnapshot(tournament.engine);
    const current = tournament.matches[tournament.currentMatchIndex];
    if (!current) return tournament;

    const opponentId = current.teamAId === tournament.playerTeamId ? current.teamBId : current.teamAId;
    const outcome: MatchOutcomeType = meta.outcome ?? 'WIN';
    const winnerId =
      outcome === 'WIN'
        ? (meta.winnerId ?? (playerWon ? tournament.playerTeamId : opponentId))
        : null;

    let teamAScore = meta.teamAScore ?? null;
    let teamBScore = meta.teamBScore ?? null;
    if (!teamAScore || !teamBScore) {
      const margin = parseMarginRunsFallback(summaryText);
      const maxBalls = engine.config.oversLimit * 6;
      const baseRuns = engine.config.oversLimit * 8;
      if (outcome === 'WIN' && winnerId) {
        const winRuns = baseRuns + margin;
        const loseRuns = baseRuns;
        teamAScore = {
          teamId: current.teamAId,
          runs: winnerId === current.teamAId ? winRuns : loseRuns,
          wickets: winnerId === current.teamAId ? 4 : 7,
          legalBalls: maxBalls,
          allOut: false,
        };
        teamBScore = {
          teamId: current.teamBId,
          runs: winnerId === current.teamBId ? winRuns : loseRuns,
          wickets: winnerId === current.teamBId ? 4 : 7,
          legalBalls: maxBalls,
          allOut: false,
        };
      }
    }

    engine.completeMatch(current.id, {
      outcome,
      winnerId,
      superOverWinnerId: meta.superOverWinnerId ?? null,
      teamAScore,
      teamBScore,
      summary: summaryText || undefined,
    });

    const nextPlayerMatch = engine.advanceToPlayerNextMatch(tournament.playerTeamId);
    if (!nextPlayerMatch && engine.getStatus() !== 'COMPLETED') {
      engine.simulateAll();
    }

    const updatedSnap = engine.toSnapshot();
    const nextIdx = nextPlayerMatch
      ? updatedSnap.fixtures.findIndex((f) => f.id === nextPlayerMatch.id)
      : tournament.currentMatchIndex;
    return snapshotToTournamentState(
      tournament.format,
      tournament.playerTeamId,
      updatedSnap,
      nextIdx,
    );
  }

  // Fallback for bilateral red-ball Ashes series
  const matches = tournament.matches.map((m) => ({ ...m }));
  const current = matches[tournament.currentMatchIndex];
  if (!current) return tournament;

  const opponentId = current.teamAId === tournament.playerTeamId ? current.teamBId : current.teamAId;
  current.winnerId = playerWon ? tournament.playerTeamId : opponentId;
  current.summary = summaryText;
  current.status = 'COMPLETED';

  if (tournament.format === 'ashes_series') {
    const nextIdx = tournament.currentMatchIndex + 1;
    if (nextIdx >= matches.length) {
      const playerWins = matches.filter((m) => m.winnerId === tournament.playerTeamId).length;
      const oppId = matches[0].teamAId === tournament.playerTeamId ? matches[0].teamBId : matches[0].teamAId;
      return {
        ...tournament,
        matches,
        championId: playerWins >= 2 ? tournament.playerTeamId : oppId,
      };
    }
    return { ...tournament, matches, currentMatchIndex: nextIdx, championId: null };
  }

  return tournament;
}

export function simulateNextTournamentFixture(tournament: TournamentState): TournamentState {
  if (!tournament.engine) return tournament;
  const engine = Tournament.fromSnapshot(tournament.engine);
  engine.simulateNextMatch();
  return snapshotToTournamentState(tournament.format, tournament.playerTeamId, engine.toSnapshot());
}

export function simulateAllTournamentFixtures(tournament: TournamentState): TournamentState {
  if (!tournament.engine) return tournament;
  const engine = Tournament.fromSnapshot(tournament.engine);
  engine.simulateAll();
  return snapshotToTournamentState(tournament.format, tournament.playerTeamId, engine.toSnapshot());
}

