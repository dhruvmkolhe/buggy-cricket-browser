export { FixtureGenerator } from './FixtureGenerator';
export { PointsTable, calculateCricketNRR, formatNRR } from './PointsTable';
export { PlayoffBracket } from './PlayoffBracket';
export { Tournament } from './Tournament';
export {
  GroupKnockoutStrategy,
  IPLPlayoffStrategy,
  KnockoutStrategy,
  PagePlayoffStrategy,
  RoundRobinStrategy,
  getTournamentStrategy,
  listTournamentStrategies,
  registerTournamentStrategy,
} from './strategies';
export {
  DEFAULT_POINTS_SYSTEM,
  type ITournamentStrategy,
  type MatchOutcomeType,
  type MatchResultInput,
  type MatchStatus,
  type NormalizedTournamentConfig,
  type ParticipantRef,
  type PointsSystemConfig,
  type SimulateMatchOptions,
  type TeamInningsScore,
  type TeamStanding,
  type TournamentConfig,
  type TournamentEngineSnapshot,
  type TournamentFixture,
  type TournamentLogEntry,
  type TournamentStage,
  type TournamentStatus,
  type TournamentStrategyId,
} from './types';

import { Tournament } from './Tournament';
import type { TournamentStrategyId } from './types';

/**
 * Self-contained runnable demo helper creating a 4-team tournament,
 * simulating every fixture, and returning the full bracket progression string.
 */
export function runTournamentSimulationDemo(
  format: Extract<TournamentStrategyId, 'page_playoff' | 'ipl_playoff' | 'round_robin' | 'knockout'>,
  legs = 1,
): { tournament: Tournament; summaryText: string } {
  const tournament = new Tournament({
    format,
    teamIds: ['ind', 'aus', 'eng', 'rsa'],
    teamRatings: { ind: 90, aus: 89, eng: 87, rsa: 86 },
    teamShortNames: { ind: 'MUM', aus: 'MEL', eng: 'LON', rsa: 'CAP' },
    legs,
    oversLimit: 20,
    seed: format === 'page_playoff' ? 1042 : 2048,
  });
  tournament.simulateAll();
  return {
    tournament,
    summaryText: tournament.formatBracketSummary(),
  };
}
