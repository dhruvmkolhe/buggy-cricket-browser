export type MatchStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';

export type TournamentStatus = 'LEAGUE_STAGE' | 'PLAYOFFS' | 'FINAL' | 'COMPLETED';

export type MatchOutcomeType = 'WIN' | 'TIE' | 'NO_RESULT' | 'ABANDONED' | 'WASHED_OUT';

export type TournamentStage =
  | 'LEAGUE'
  | 'GROUP_A'
  | 'GROUP_B'
  | 'QUARTER_FINAL'
  | 'SEMI_FINAL'
  | 'QUALIFIER_1'
  | 'ELIMINATOR'
  | 'QUALIFIER_2'
  | 'FINAL';

export type TournamentStrategyId =
  | 'round_robin'
  | 'page_playoff'
  | 'ipl_playoff'
  | 'knockout'
  | 'group_knockout'
  | (string & {});

export interface PointsSystemConfig {
  win: number;
  tie: number;
  noResult: number;
  loss: number;
}

export const DEFAULT_POINTS_SYSTEM: PointsSystemConfig = {
  win: 2,
  tie: 1,
  noResult: 1,
  loss: 0,
};

export interface TeamInningsScore {
  teamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  allOut: boolean;
}

export interface MatchResultInput {
  outcome: MatchOutcomeType;
  winnerId?: string | null;
  superOverWinnerId?: string | null;
  teamAScore?: TeamInningsScore | null;
  teamBScore?: TeamInningsScore | null;
  summary?: string;
}

export type ParticipantRef =
  | { kind: 'team'; teamId: string }
  | { kind: 'seed'; rank: number; group?: string }
  | { kind: 'winner'; fixtureId: string }
  | { kind: 'loser'; fixtureId: string };

export interface TournamentFixture {
  id: string;
  matchNumber: number;
  round: string;
  stage: TournamentStage;
  leg: number;
  group?: string;
  status: MatchStatus;
  teamAId: string;
  teamBId: string;
  teamARef: ParticipantRef;
  teamBRef: ParticipantRef;
  countsForStandings: boolean;
  outcome: MatchOutcomeType | null;
  winnerId: string | null;
  advancingTeamId: string | null;
  teamAScore: TeamInningsScore | null;
  teamBScore: TeamInningsScore | null;
  summary: string | null;
}

export interface TeamStanding {
  rank: number;
  teamId: string;
  group?: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  runsFor: number;
  ballsFacedForNRR: number;
  runsAgainst: number;
  ballsBowledForNRR: number;
  nrr: number;
  form: Array<'W' | 'L' | 'T' | 'NR'>;
}

export interface TournamentConfig {
  format: TournamentStrategyId;
  teamIds: string[];
  teamRatings?: Record<string, number>;
  teamShortNames?: Record<string, string>;
  legs?: number;
  oversLimit?: number;
  pointsSystem?: Partial<PointsSystemConfig>;
  roundRobinHasFinal?: boolean;
  playerTeamId?: string;
  seed?: number;
}

export interface NormalizedTournamentConfig {
  format: TournamentStrategyId;
  teamIds: string[];
  teamRatings: Record<string, number>;
  teamShortNames: Record<string, string>;
  legs: number;
  oversLimit: number;
  pointsSystem: PointsSystemConfig;
  roundRobinHasFinal: boolean;
  playerTeamId: string;
  seed: number;
  groups: Record<string, string>;
}

export interface TournamentLogEntry {
  matchId: string;
  round: string;
  stage: TournamentStage;
  status: TournamentStatus;
  summary: string;
}

export interface TournamentEngineSnapshot {
  config: NormalizedTournamentConfig;
  status: TournamentStatus;
  fixtures: TournamentFixture[];
  standings: TeamStanding[];
  groupStandings: Record<string, TeamStanding[]>;
  championId: string | null;
  logs: TournamentLogEntry[];
}

export interface SimulateMatchOptions {
  outcomeOverride?: MatchOutcomeType;
  winnerIdOverride?: string;
  superOverWinnerIdOverride?: string;
  rng?: () => number;
}

export interface StrategyBuildContext {
  config: NormalizedTournamentConfig;
}

export interface ITournamentStrategy {
  readonly id: TournamentStrategyId;
  readonly label: string;
  readonly description: string;
  readonly minTeams: number;
  readonly maxTeams?: number;
  readonly supportsLegs: boolean;
  readonly hasLeagueStage: boolean;
  validateConfig(config: NormalizedTournamentConfig): void;
  buildFixtures(config: NormalizedTournamentConfig): TournamentFixture[];
  resolvePostStageState(params: {
    fixtures: TournamentFixture[];
    getStandings: (group?: string) => TeamStanding[];
    getSeedRank: (teamId: string, group?: string) => number;
    config: NormalizedTournamentConfig;
  }): {
    status: TournamentStatus;
    championId: string | null;
  };
}
