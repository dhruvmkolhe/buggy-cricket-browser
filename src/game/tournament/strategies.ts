import { FixtureGenerator } from './FixtureGenerator';
import { PlayoffBracket } from './PlayoffBracket';
import type {
  ITournamentStrategy,
  NormalizedTournamentConfig,
  TeamStanding,
  TournamentFixture,
  TournamentStatus,
  TournamentStrategyId,
} from './types';

function resolveChampionFromFinal(fixtures: TournamentFixture[]): string | null {
  const finalMatch = fixtures.find((f) => f.stage === 'FINAL');
  if (!finalMatch || finalMatch.status !== 'COMPLETED') return null;
  return finalMatch.advancingTeamId ?? finalMatch.winnerId ?? null;
}

/**
 * 1. Round Robin Strategy (Tri-Series or Multi-Team League)
 * Every team plays every other team N legs. Optionally finishes with a Top-2 Final.
 */
export class RoundRobinStrategy implements ITournamentStrategy {
  public readonly id = 'round_robin';
  public readonly label = 'Round Robin';
  public readonly description = 'Every team plays every other team; points & NRR decide standings.';
  public readonly minTeams = 2;
  public readonly supportsLegs = true;
  public readonly hasLeagueStage = true;

  public validateConfig(config: NormalizedTournamentConfig): void {
    if (config.teamIds.length < this.minTeams) {
      throw new Error(`Round Robin requires at least ${this.minTeams} teams.`);
    }
  }

  public buildFixtures(config: NormalizedTournamentConfig): TournamentFixture[] {
    const league = FixtureGenerator.generateRoundRobin(config.teamIds, {
      legs: config.legs,
      stage: 'LEAGUE',
    });

    if (!config.roundRobinHasFinal) {
      return league;
    }

    const finalFixture = FixtureGenerator.createSeededKnockoutFixture({
      id: 'final',
      matchNumber: league.length + 1,
      round: 'Final',
      stage: 'FINAL',
      teamARef: { kind: 'seed', rank: 1 },
      teamBRef: { kind: 'seed', rank: 2 },
    });
    return [...league, finalFixture];
  }

  public resolvePostStageState(params: {
    fixtures: TournamentFixture[];
    getStandings: (group?: string) => TeamStanding[];
    getSeedRank: (teamId: string, group?: string) => number;
    config: NormalizedTournamentConfig;
  }): { status: TournamentStatus; championId: string | null } {
    const { fixtures, getStandings, getSeedRank, config } = params;
    PlayoffBracket.seedReadyFixtures({ fixtures, getStandings, getSeedRank });

    const leagueDone = fixtures
      .filter((f) => f.countsForStandings)
      .every((f) => f.status === 'COMPLETED');

    if (!leagueDone) {
      return { status: 'LEAGUE_STAGE', championId: null };
    }

    if (!config.roundRobinHasFinal) {
      const topTeam = getStandings()[0]?.teamId ?? null;
      return { status: 'COMPLETED', championId: topTeam };
    }

    const championId = resolveChampionFromFinal(fixtures);
    if (championId) {
      return { status: 'COMPLETED', championId };
    }

    return { status: 'FINAL', championId: null };
  }
}

/**
 * 2. Page Playoff Strategy
 * - Round-robin league stage first (4 teams by default)
 * - 1st place advances directly to the Final
 * - 2nd vs 3rd place play an Eliminator/Qualifier; winner joins 1st in the Final
 */
export class PagePlayoffStrategy implements ITournamentStrategy {
  public readonly id = 'page_playoff';
  public readonly label = 'Page Playoff';
  public readonly description = 'Round-robin -> #1 straight to Final; #2 vs #3 Qualifier for Final berth.';
  public readonly minTeams = 3;
  public readonly supportsLegs = true;
  public readonly hasLeagueStage = true;

  public validateConfig(config: NormalizedTournamentConfig): void {
    if (config.teamIds.length < this.minTeams) {
      throw new Error(`Page Playoff requires at least ${this.minTeams} teams.`);
    }
  }

  public buildFixtures(config: NormalizedTournamentConfig): TournamentFixture[] {
    const league = FixtureGenerator.generateRoundRobin(config.teamIds, {
      legs: config.legs,
      stage: 'LEAGUE',
    });

    const elimQualifier = FixtureGenerator.createSeededKnockoutFixture({
      id: 'pp_qualifier',
      matchNumber: league.length + 1,
      round: 'Eliminator Qualifier',
      stage: 'ELIMINATOR',
      teamARef: { kind: 'seed', rank: 2 },
      teamBRef: { kind: 'seed', rank: 3 },
    });

    const finalMatch = FixtureGenerator.createSeededKnockoutFixture({
      id: 'final',
      matchNumber: league.length + 2,
      round: 'Final',
      stage: 'FINAL',
      teamARef: { kind: 'seed', rank: 1 },
      teamBRef: { kind: 'winner', fixtureId: 'pp_qualifier' },
    });

    return [...league, elimQualifier, finalMatch];
  }

  public resolvePostStageState(params: {
    fixtures: TournamentFixture[];
    getStandings: (group?: string) => TeamStanding[];
    getSeedRank: (teamId: string, group?: string) => number;
  }): { status: TournamentStatus; championId: string | null } {
    const { fixtures, getStandings, getSeedRank } = params;
    PlayoffBracket.seedReadyFixtures({ fixtures, getStandings, getSeedRank });

    const leagueDone = fixtures
      .filter((f) => f.countsForStandings)
      .every((f) => f.status === 'COMPLETED');

    if (!leagueDone) {
      return { status: 'LEAGUE_STAGE', championId: null };
    }

    const qualifier = fixtures.find((f) => f.id === 'pp_qualifier');
    if (qualifier && qualifier.status !== 'COMPLETED') {
      return { status: 'PLAYOFFS', championId: null };
    }

    const championId = resolveChampionFromFinal(fixtures);
    if (championId) {
      return { status: 'COMPLETED', championId };
    }

    return { status: 'FINAL', championId: null };
  }
}

/**
 * 3. IPL-Style Playoff Strategy
 * - League stage -> Top 4 qualify
 * - Qualifier 1: 1st vs 2nd (winner straight to Final)
 * - Eliminator: 3rd vs 4th (loser eliminated)
 * - Qualifier 2: Loser of Qualifier 1 vs Winner of Eliminator
 * - Final: Winner of Qualifier 1 vs Winner of Qualifier 2
 */
export class IPLPlayoffStrategy implements ITournamentStrategy {
  public readonly id = 'ipl_playoff';
  public readonly label = 'IPL-Style Playoffs';
  public readonly description = 'League stage -> Top 4 into Qualifier 1, Eliminator, Qualifier 2 & Final.';
  public readonly minTeams = 4;
  public readonly supportsLegs = true;
  public readonly hasLeagueStage = true;

  public validateConfig(config: NormalizedTournamentConfig): void {
    if (config.teamIds.length < this.minTeams) {
      throw new Error(`IPL-Style Playoff requires at least ${this.minTeams} teams.`);
    }
  }

  public buildFixtures(config: NormalizedTournamentConfig): TournamentFixture[] {
    const league = FixtureGenerator.generateRoundRobin(config.teamIds, {
      legs: config.legs,
      stage: 'LEAGUE',
    });

    const base = league.length;
    const q1 = FixtureGenerator.createSeededKnockoutFixture({
      id: 'q1',
      matchNumber: base + 1,
      round: 'Qualifier 1',
      stage: 'QUALIFIER_1',
      teamARef: { kind: 'seed', rank: 1 },
      teamBRef: { kind: 'seed', rank: 2 },
    });

    const elim = FixtureGenerator.createSeededKnockoutFixture({
      id: 'elim',
      matchNumber: base + 2,
      round: 'Eliminator',
      stage: 'ELIMINATOR',
      teamARef: { kind: 'seed', rank: 3 },
      teamBRef: { kind: 'seed', rank: 4 },
    });

    const q2 = FixtureGenerator.createSeededKnockoutFixture({
      id: 'q2',
      matchNumber: base + 3,
      round: 'Qualifier 2',
      stage: 'QUALIFIER_2',
      teamARef: { kind: 'loser', fixtureId: 'q1' },
      teamBRef: { kind: 'winner', fixtureId: 'elim' },
    });

    const finalMatch = FixtureGenerator.createSeededKnockoutFixture({
      id: 'final',
      matchNumber: base + 4,
      round: 'Final',
      stage: 'FINAL',
      teamARef: { kind: 'winner', fixtureId: 'q1' },
      teamBRef: { kind: 'winner', fixtureId: 'q2' },
    });

    return [...league, q1, elim, q2, finalMatch];
  }

  public resolvePostStageState(params: {
    fixtures: TournamentFixture[];
    getStandings: (group?: string) => TeamStanding[];
    getSeedRank: (teamId: string, group?: string) => number;
  }): { status: TournamentStatus; championId: string | null } {
    const { fixtures, getStandings, getSeedRank } = params;
    PlayoffBracket.seedReadyFixtures({ fixtures, getStandings, getSeedRank });

    const leagueDone = fixtures
      .filter((f) => f.countsForStandings)
      .every((f) => f.status === 'COMPLETED');

    if (!leagueDone) {
      return { status: 'LEAGUE_STAGE', championId: null };
    }

    const q1 = fixtures.find((f) => f.id === 'q1');
    const elim = fixtures.find((f) => f.id === 'elim');
    const q2 = fixtures.find((f) => f.id === 'q2');
    if (
      (q1 && q1.status !== 'COMPLETED') ||
      (elim && elim.status !== 'COMPLETED') ||
      (q2 && q2.status !== 'COMPLETED')
    ) {
      return { status: 'PLAYOFFS', championId: null };
    }

    const championId = resolveChampionFromFinal(fixtures);
    if (championId) {
      return { status: 'COMPLETED', championId };
    }

    return { status: 'FINAL', championId: null };
  }
}

/**
 * 4. Single Elimination Knockout Strategy
 * Supports 2, 4, 8, or any >=2 team count with automatic Round-1 byes.
 */
export class KnockoutStrategy implements ITournamentStrategy {
  public readonly id = 'knockout';
  public readonly label = 'Single Elimination Knockout';
  public readonly description = 'Win-or-go-home knockout bracket through to the Final.';
  public readonly minTeams = 2;
  public readonly supportsLegs = false;
  public readonly hasLeagueStage = false;

  public validateConfig(config: NormalizedTournamentConfig): void {
    if (config.teamIds.length < this.minTeams) {
      throw new Error(`Knockout tournament requires at least ${this.minTeams} teams.`);
    }
  }

  public buildFixtures(config: NormalizedTournamentConfig): TournamentFixture[] {
    return FixtureGenerator.generateSingleElimination(config.teamIds);
  }

  public resolvePostStageState(params: {
    fixtures: TournamentFixture[];
    getStandings: (group?: string) => TeamStanding[];
    getSeedRank: (teamId: string, group?: string) => number;
  }): { status: TournamentStatus; championId: string | null } {
    const { fixtures, getStandings, getSeedRank } = params;
    PlayoffBracket.seedReadyFixtures({ fixtures, getStandings, getSeedRank });

    const championId = resolveChampionFromFinal(fixtures);
    if (championId) {
      return { status: 'COMPLETED', championId };
    }

    const nonFinalIncomplete = fixtures.some(
      (f) => f.stage !== 'FINAL' && f.status !== 'COMPLETED',
    );
    return {
      status: nonFinalIncomplete ? 'PLAYOFFS' : 'FINAL',
      championId: null,
    };
  }
}

/**
 * 5. Group Stage + Knockout Strategy
 * Splits teams into Group A & Group B round-robin pools, then cross-group Semi-Finals (A1vB2, B1vA2) & Final.
 */
export class GroupKnockoutStrategy implements ITournamentStrategy {
  public readonly id = 'group_knockout';
  public readonly label = 'Group Stage + Knockouts';
  public readonly description = 'Two round-robin groups followed by cross-group Semi-Finals and Final.';
  public readonly minTeams = 4;
  public readonly supportsLegs = true;
  public readonly hasLeagueStage = true;

  public validateConfig(config: NormalizedTournamentConfig): void {
    if (config.teamIds.length < this.minTeams) {
      throw new Error(`Group + Knockout requires at least ${this.minTeams} teams.`);
    }
  }

  public buildFixtures(config: NormalizedTournamentConfig): TournamentFixture[] {
    const groupATeams = config.teamIds.filter((id) => config.groups[id] === 'A');
    const groupBTeams = config.teamIds.filter((id) => config.groups[id] === 'B');

    const groupAFixtures = FixtureGenerator.generateRoundRobin(groupATeams, {
      legs: config.legs,
      stage: 'GROUP_A',
      group: 'A',
      idPrefix: 'grpa',
      roundPrefix: 'Group A Match',
    });
    const groupBFixtures = FixtureGenerator.generateRoundRobin(groupBTeams, {
      legs: config.legs,
      stage: 'GROUP_B',
      group: 'B',
      idPrefix: 'grpb',
      roundPrefix: 'Group B Match',
    });

    // Interleave Group A and Group B matches so groups alternate cleanly
    const interleaved: TournamentFixture[] = [];
    const maxLen = Math.max(groupAFixtures.length, groupBFixtures.length);
    let num = 1;
    for (let i = 0; i < maxLen; i++) {
      if (i < groupAFixtures.length) {
        interleaved.push({ ...groupAFixtures[i], matchNumber: num++ });
      }
      if (i < groupBFixtures.length) {
        interleaved.push({ ...groupBFixtures[i], matchNumber: num++ });
      }
    }

    const sf1 = FixtureGenerator.createSeededKnockoutFixture({
      id: 'sf1',
      matchNumber: num++,
      round: 'Semi-Final 1',
      stage: 'SEMI_FINAL',
      teamARef: { kind: 'seed', rank: 1, group: 'A' },
      teamBRef: { kind: 'seed', rank: 2, group: 'B' },
    });

    const sf2 = FixtureGenerator.createSeededKnockoutFixture({
      id: 'sf2',
      matchNumber: num++,
      round: 'Semi-Final 2',
      stage: 'SEMI_FINAL',
      teamARef: { kind: 'seed', rank: 1, group: 'B' },
      teamBRef: { kind: 'seed', rank: 2, group: 'A' },
    });

    const finalMatch = FixtureGenerator.createSeededKnockoutFixture({
      id: 'final',
      matchNumber: num++,
      round: 'Final',
      stage: 'FINAL',
      teamARef: { kind: 'winner', fixtureId: 'sf1' },
      teamBRef: { kind: 'winner', fixtureId: 'sf2' },
    });

    return [...interleaved, sf1, sf2, finalMatch];
  }

  public resolvePostStageState(params: {
    fixtures: TournamentFixture[];
    getStandings: (group?: string) => TeamStanding[];
    getSeedRank: (teamId: string, group?: string) => number;
  }): { status: TournamentStatus; championId: string | null } {
    const { fixtures, getStandings, getSeedRank } = params;
    PlayoffBracket.seedReadyFixtures({ fixtures, getStandings, getSeedRank });

    const groupsDone = fixtures
      .filter((f) => f.countsForStandings)
      .every((f) => f.status === 'COMPLETED');
    if (!groupsDone) {
      return { status: 'LEAGUE_STAGE', championId: null };
    }

    const semisDone = fixtures
      .filter((f) => f.stage === 'SEMI_FINAL')
      .every((f) => f.status === 'COMPLETED');
    if (!semisDone) {
      return { status: 'PLAYOFFS', championId: null };
    }

    const championId = resolveChampionFromFinal(fixtures);
    if (championId) {
      return { status: 'COMPLETED', championId };
    }
    return { status: 'FINAL', championId: null };
  }
}

const strategyRegistry = new Map<TournamentStrategyId, ITournamentStrategy>();

export function registerTournamentStrategy(strategy: ITournamentStrategy): void {
  strategyRegistry.set(strategy.id, strategy);
}

export function getTournamentStrategy(id: TournamentStrategyId): ITournamentStrategy {
  const strategy = strategyRegistry.get(id);
  if (!strategy) {
    throw new Error(`Unknown tournament strategy: "${id}". Register it via registerTournamentStrategy().`);
  }
  return strategy;
}

export function listTournamentStrategies(): ITournamentStrategy[] {
  return Array.from(strategyRegistry.values());
}

// Register built-in strategies
registerTournamentStrategy(new RoundRobinStrategy());
registerTournamentStrategy(new PagePlayoffStrategy());
registerTournamentStrategy(new IPLPlayoffStrategy());
registerTournamentStrategy(new KnockoutStrategy());
registerTournamentStrategy(new GroupKnockoutStrategy());
