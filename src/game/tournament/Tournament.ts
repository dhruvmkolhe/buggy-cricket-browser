import { PointsTable, formatNRR } from './PointsTable';
import { PlayoffBracket } from './PlayoffBracket';
import { getTournamentStrategy } from './strategies';
import {
  DEFAULT_POINTS_SYSTEM,
  type ITournamentStrategy,
  type MatchOutcomeType,
  type MatchResultInput,
  type NormalizedTournamentConfig,
  type SimulateMatchOptions,
  type TeamInningsScore,
  type TeamStanding,
  type TournamentConfig,
  type TournamentEngineSnapshot,
  type TournamentFixture,
  type TournamentLogEntry,
  type TournamentStatus,
} from './types';

function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function buildGroupsForFormat(format: string, teamIds: string[]): Record<string, string> {
  if (format !== 'group_knockout') return {};
  const groups: Record<string, string> = {};
  teamIds.forEach((teamId, idx) => {
    groups[teamId] = idx % 2 === 0 ? 'A' : 'B';
  });
  return groups;
}

function normalizeConfig(config: TournamentConfig): NormalizedTournamentConfig {
  const uniqueTeams = Array.from(new Set(config.teamIds.filter(Boolean)));
  const ratings: Record<string, number> = { ...(config.teamRatings ?? {}) };
  const shortNames: Record<string, string> = { ...(config.teamShortNames ?? {}) };
  for (const id of uniqueTeams) {
    if (typeof ratings[id] !== 'number') ratings[id] = 85;
    if (!shortNames[id]) shortNames[id] = id.toUpperCase().slice(0, 4);
  }

  return {
    format: config.format,
    teamIds: uniqueTeams,
    teamRatings: ratings,
    teamShortNames: shortNames,
    legs: Math.max(1, Math.floor(config.legs ?? 1)),
    oversLimit: Math.max(1, Math.floor(config.oversLimit ?? 20)),
    pointsSystem: {
      ...DEFAULT_POINTS_SYSTEM,
      ...(config.pointsSystem ?? {}),
    },
    roundRobinHasFinal: config.roundRobinHasFinal ?? true,
    playerTeamId: config.playerTeamId ?? uniqueTeams[0] ?? '',
    seed: config.seed ?? 20260401,
    groups: buildGroupsForFormat(config.format, uniqueTeams),
  };
}

function formatBallsAsOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

/**
 * Orchestrates a complete cricket tournament lifecycle:
 * - State machine: LEAGUE_STAGE -> PLAYOFFS -> FINAL -> COMPLETED
 * - Match progression: SCHEDULED -> IN_PROGRESS -> COMPLETED
 * - Pluggable format strategies via ITournamentStrategy
 * - Automatic points table + NRR + playoff bracket seeding
 */
export class Tournament {
  public readonly config: NormalizedTournamentConfig;
  private readonly strategy: ITournamentStrategy;
  private readonly pointsTable: PointsTable;
  private readonly rng: () => number;
  private fixtures: TournamentFixture[];
  private status: TournamentStatus;
  private championId: string | null = null;
  private logs: TournamentLogEntry[] = [];

  constructor(config: TournamentConfig) {
    this.config = normalizeConfig(config);
    this.strategy = getTournamentStrategy(this.config.format);
    this.strategy.validateConfig(this.config);
    this.rng = createSeededRng(this.config.seed);

    this.pointsTable = new PointsTable({
      teamIds: this.config.teamIds,
      oversLimit: this.config.oversLimit,
      pointsSystem: this.config.pointsSystem,
      groups: this.config.groups,
      teamRatings: this.config.teamRatings,
    });

    this.fixtures = this.strategy.buildFixtures(this.config);
    const initial = this.strategy.resolvePostStageState({
      fixtures: this.fixtures,
      getStandings: (g) => this.pointsTable.getStandings(g),
      getSeedRank: (id, g) => this.pointsTable.getSeedRank(id, g),
      config: this.config,
    });
    this.status = initial.status;
    this.championId = initial.championId;
  }

  public static fromSnapshot(snapshot: TournamentEngineSnapshot): Tournament {
    const t = new Tournament(snapshot.config);
    t.fixtures = snapshot.fixtures.map((f) => ({
      ...f,
      teamAScore: f.teamAScore ? { ...f.teamAScore } : null,
      teamBScore: f.teamBScore ? { ...f.teamBScore } : null,
    }));
    t.pointsTable.recalculate(t.fixtures);
    const resolved = t.strategy.resolvePostStageState({
      fixtures: t.fixtures,
      getStandings: (g) => t.pointsTable.getStandings(g),
      getSeedRank: (id, g) => t.pointsTable.getSeedRank(id, g),
      config: t.config,
    });
    t.status = resolved.status;
    t.championId = resolved.championId;
    t.logs = snapshot.logs.map((l) => ({ ...l }));
    return t;
  }

  public getStatus(): TournamentStatus {
    return this.status;
  }

  public getChampionId(): string | null {
    return this.championId;
  }

  public getStrategy(): ITournamentStrategy {
    return this.strategy;
  }

  public getFixtures(): TournamentFixture[] {
    return this.fixtures.map((f) => ({
      ...f,
      teamAScore: f.teamAScore ? { ...f.teamAScore } : null,
      teamBScore: f.teamBScore ? { ...f.teamBScore } : null,
    }));
  }

  public getFixtureById(matchId: string): TournamentFixture | null {
    const found = this.fixtures.find((f) => f.id === matchId);
    if (!found) return null;
    return {
      ...found,
      teamAScore: found.teamAScore ? { ...found.teamAScore } : null,
      teamBScore: found.teamBScore ? { ...found.teamBScore } : null,
    };
  }

  public getStandings(group?: string): TeamStanding[] {
    return this.pointsTable.getStandings(group);
  }

  public getGroupStandings(): Record<string, TeamStanding[]> {
    if (this.config.format !== 'group_knockout') {
      return {};
    }
    return {
      A: this.pointsTable.getStandings('A'),
      B: this.pointsTable.getStandings('B'),
    };
  }

  public getPlayoffBracket(): TournamentFixture[] {
    return this.getFixtures().filter((f) => !f.countsForStandings);
  }

  public getInProgressMatch(): TournamentFixture | null {
    const active = this.fixtures.find((f) => f.status === 'IN_PROGRESS');
    return active ? { ...active } : null;
  }

  public getNextScheduledMatch(teamId?: string): TournamentFixture | null {
    const found = this.fixtures.find((f) => {
      if (f.status === 'COMPLETED') return false;
      if (!f.teamAId || !f.teamBId) return false;
      if (teamId) {
        return f.teamAId === teamId || f.teamBId === teamId;
      }
      return true;
    });
    return found ? { ...found } : null;
  }

  public getLogs(): TournamentLogEntry[] {
    return this.logs.map((l) => ({ ...l }));
  }

  public startMatch(matchId: string): TournamentFixture {
    const fixture = this.fixtures.find((f) => f.id === matchId);
    if (!fixture) {
      throw new Error(`Fixture "${matchId}" not found.`);
    }
    if (fixture.status === 'COMPLETED') {
      throw new Error(`Fixture "${matchId}" is already COMPLETED.`);
    }
    if (!fixture.teamAId || !fixture.teamBId) {
      throw new Error(`Fixture "${matchId}" participants are not seeded yet.`);
    }
    if (fixture.status === 'SCHEDULED') {
      fixture.status = 'IN_PROGRESS';
    }
    return { ...fixture };
  }

  public completeMatch(matchId: string, result: MatchResultInput): TournamentFixture {
    const fixture = this.fixtures.find((f) => f.id === matchId);
    if (!fixture) {
      throw new Error(`Fixture "${matchId}" not found.`);
    }
    if (fixture.status === 'COMPLETED') {
      throw new Error(`Fixture "${matchId}" is already COMPLETED.`);
    }
    if (!fixture.teamAId || !fixture.teamBId) {
      throw new Error(`Cannot complete unseeded fixture "${matchId}".`);
    }

    if (result.outcome === 'WIN') {
      if (result.winnerId !== fixture.teamAId && result.winnerId !== fixture.teamBId) {
        throw new Error(
          `Invalid winnerId "${result.winnerId}" for match ${fixture.teamAId} vs ${fixture.teamBId}.`,
        );
      }
    }

    fixture.status = 'COMPLETED';
    fixture.outcome = result.outcome;
    fixture.teamAScore = result.teamAScore ? { ...result.teamAScore } : null;
    fixture.teamBScore = result.teamBScore ? { ...result.teamBScore } : null;

    if (result.outcome === 'WIN') {
      fixture.winnerId = result.winnerId ?? null;
    } else if (result.outcome === 'TIE' && !fixture.countsForStandings && result.superOverWinnerId) {
      fixture.winnerId = result.superOverWinnerId;
    } else {
      fixture.winnerId = null;
    }

    const adv = PlayoffBracket.determineAdvancingTeam(
      fixture,
      result,
      (id, g) => this.pointsTable.getSeedRank(id, g),
      this.config.teamShortNames,
    );
    fixture.advancingTeamId = adv.advancingTeamId;

    const nameA = this.config.teamShortNames[fixture.teamAId] ?? fixture.teamAId;
    const nameB = this.config.teamShortNames[fixture.teamBId] ?? fixture.teamBId;
    if (result.summary) {
      fixture.summary = result.summary;
    } else if (result.outcome === 'WIN' && fixture.winnerId) {
      const winName = this.config.teamShortNames[fixture.winnerId] ?? fixture.winnerId;
      fixture.summary = `${winName} defeated ${fixture.winnerId === fixture.teamAId ? nameB : nameA}`;
    } else if (adv.note) {
      fixture.summary = adv.note;
    } else if (result.outcome === 'TIE') {
      fixture.summary = `${nameA} vs ${nameB} tied`;
    } else if (result.outcome === 'WASHED_OUT') {
      fixture.summary = `${nameA} vs ${nameB} washed out (1 pt each)`;
    } else {
      fixture.summary = `${nameA} vs ${nameB} abandoned / no result`;
    }

    this.pointsTable.recalculate(this.fixtures);
    const post = this.strategy.resolvePostStageState({
      fixtures: this.fixtures,
      getStandings: (g) => this.pointsTable.getStandings(g),
      getSeedRank: (id, g) => this.pointsTable.getSeedRank(id, g),
      config: this.config,
    });
    this.status = post.status;
    this.championId = post.championId;

    this.logs.push({
      matchId: fixture.id,
      round: fixture.round,
      stage: fixture.stage,
      status: this.status,
      summary: `${fixture.round}: ${nameA} vs ${nameB} -> ${fixture.summary}`,
    });

    return { ...fixture };
  }

  public simulateMatch(
    matchId: string,
    options: SimulateMatchOptions = {},
  ): TournamentFixture {
    const fixture = this.fixtures.find((f) => f.id === matchId);
    if (!fixture) {
      throw new Error(`Fixture "${matchId}" not found.`);
    }
    if (fixture.status === 'COMPLETED') {
      return { ...fixture };
    }
    if (!fixture.teamAId || !fixture.teamBId) {
      throw new Error(`Fixture "${matchId}" cannot be simulated before participants are seeded.`);
    }

    this.startMatch(matchId);

    const rng = options.rng ?? this.rng;
    const outcome: MatchOutcomeType = options.outcomeOverride ?? 'WIN';
    const maxBalls = this.config.oversLimit * 6;
    const shortA = this.config.teamShortNames[fixture.teamAId] ?? fixture.teamAId;
    const shortB = this.config.teamShortNames[fixture.teamBId] ?? fixture.teamBId;

    if (outcome === 'WASHED_OUT' || outcome === 'ABANDONED' || outcome === 'NO_RESULT') {
      return this.completeMatch(matchId, { outcome });
    }

    const ratingA = this.config.teamRatings[fixture.teamAId] ?? 85;
    const ratingB = this.config.teamRatings[fixture.teamBId] ?? 85;
    const baseRunRate = this.config.oversLimit <= 5 ? 9.6 : this.config.oversLimit <= 20 ? 8.3 : 5.8;

    const firstInningsRuns = Math.max(
      14,
      Math.round(
        this.config.oversLimit *
          (baseRunRate + (ratingA - 85) * 0.09 + (rng() - 0.45) * 2.2),
      ),
    );
    const firstAllOut = rng() < 0.22;
    const firstBalls = firstAllOut
      ? Math.max(6, Math.round(maxBalls * (0.78 + rng() * 0.2)))
      : maxBalls;
    const firstWickets = firstAllOut ? 10 : Math.min(9, Math.max(1, Math.floor(rng() * 8)));

    const teamAScore: TeamInningsScore = {
      teamId: fixture.teamAId,
      runs: firstInningsRuns,
      wickets: firstWickets,
      legalBalls: firstBalls,
      allOut: firstAllOut,
    };

    if (outcome === 'TIE') {
      const tieBalls = maxBalls;
      const tieWkts = Math.min(9, Math.max(2, Math.floor(rng() * 8)));
      const teamBScore: TeamInningsScore = {
        teamId: fixture.teamBId,
        runs: firstInningsRuns,
        wickets: tieWkts,
        legalBalls: tieBalls,
        allOut: false,
      };
      const superOverWinnerId = !fixture.countsForStandings
        ? options.superOverWinnerIdOverride ?? (ratingA >= ratingB ? fixture.teamAId : fixture.teamBId)
        : null;
      return this.completeMatch(matchId, {
        outcome: 'TIE',
        superOverWinnerId,
        teamAScore,
        teamBScore,
        summary: superOverWinnerId
          ? `Match tied · ${this.config.teamShortNames[superOverWinnerId] ?? superOverWinnerId} won Super Over`
          : `Match tied (${firstInningsRuns} each)`,
      });
    }

    // Decide winner weighted by team rating unless explicitly overridden
    const pAWins = Math.min(0.82, Math.max(0.18, 0.5 + (ratingA - ratingB) * 0.032));
    const winnerId =
      options.winnerIdOverride ?? (rng() < pAWins ? fixture.teamAId : fixture.teamBId);

    if (winnerId === fixture.teamAId) {
      const margin = Math.max(2, Math.round(3 + rng() * Math.max(8, this.config.oversLimit * 1.1)));
      const secondRuns = Math.max(0, firstInningsRuns - margin);
      const secondAllOut = rng() < 0.45;
      const secondBalls = secondAllOut
        ? Math.max(6, Math.round(maxBalls * (0.72 + rng() * 0.25)))
        : maxBalls;
      const secondWickets = secondAllOut ? 10 : Math.min(9, Math.max(3, Math.floor(rng() * 9)));

      return this.completeMatch(matchId, {
        outcome: 'WIN',
        winnerId: fixture.teamAId,
        teamAScore,
        teamBScore: {
          teamId: fixture.teamBId,
          runs: secondRuns,
          wickets: secondWickets,
          legalBalls: secondBalls,
          allOut: secondAllOut,
        },
        summary: `${shortA} won by ${margin} runs (${firstInningsRuns}/${firstWickets} vs ${secondRuns}/${secondWickets})`,
      });
    }

    const winningBallsUsed = Math.max(
      Math.ceil(maxBalls * 0.68),
      Math.min(maxBalls, Math.round(maxBalls * (0.76 + rng() * 0.23))),
    );
    const chaseMarginWkts = Math.min(9, Math.max(1, Math.round(2 + rng() * 6)));
    const chaseRuns = firstInningsRuns + (1 + Math.floor(rng() * 4));
    return this.completeMatch(matchId, {
      outcome: 'WIN',
      winnerId: fixture.teamBId,
      teamAScore,
      teamBScore: {
        teamId: fixture.teamBId,
        runs: chaseRuns,
        wickets: 10 - chaseMarginWkts,
        legalBalls: winningBallsUsed,
        allOut: false,
      },
      summary: `${shortB} won by ${chaseMarginWkts} wkts (${chaseRuns}/${10 - chaseMarginWkts} in ${formatBallsAsOvers(winningBallsUsed)} ov)`,
    });
  }

  public simulateNextMatch(options: SimulateMatchOptions = {}): TournamentFixture | null {
    const next = this.fixtures.find((f) => f.status !== 'COMPLETED' && f.teamAId && f.teamBId);
    if (!next) return null;
    return this.simulateMatch(next.id, options);
  }

  public simulateAll(options: SimulateMatchOptions = {}): TournamentEngineSnapshot {
    let guard = 0;
    while (this.status !== 'COMPLETED' && guard < 200) {
      const simulated = this.simulateNextMatch(options);
      if (!simulated) break;
      guard++;
    }
    return this.toSnapshot();
  }

  /**
   * Simulates any AI-only matches strictly prior to the next scheduled/active fixture involving `playerTeamId`.
   * Returns that next player match (or null if the player team was eliminated / tournament ended).
   */
  public advanceToPlayerNextMatch(playerTeamId: string): TournamentFixture | null {
    let guard = 0;
    while (this.status !== 'COMPLETED' && guard < 200) {
      const next = this.getNextScheduledMatch();
      if (!next) break;
      if (next.teamAId === playerTeamId || next.teamBId === playerTeamId) {
        return next;
      }
      this.simulateMatch(next.id);
      guard++;
    }
    return null;
  }

  public toSnapshot(): TournamentEngineSnapshot {
    return {
      config: {
        ...this.config,
        teamIds: [...this.config.teamIds],
        teamRatings: { ...this.config.teamRatings },
        teamShortNames: { ...this.config.teamShortNames },
        pointsSystem: { ...this.config.pointsSystem },
        groups: { ...this.config.groups },
      },
      status: this.status,
      fixtures: this.getFixtures(),
      standings: this.getStandings(),
      groupStandings: this.getGroupStandings(),
      championId: this.championId,
      logs: this.getLogs(),
    };
  }

  public formatBracketSummary(): string {
    const lines: string[] = [];
    lines.push(
      `=== ${this.strategy.label.toUpperCase()} (${this.config.teamIds.length} Teams · ${this.config.legs}x Leg · Status: ${this.status}) ===`,
    );

    if (this.strategy.hasLeagueStage) {
      lines.push('');
      lines.push('POINTS TABLE:');
      lines.push('Pos | Team | P | W | L | T/NR | Pts | NRR');
      for (const row of this.getStandings()) {
        const label = (this.config.teamShortNames[row.teamId] ?? row.teamId).padEnd(4);
        const grp = row.group ? `(${row.group})` : '';
        lines.push(
          `#${row.rank}  | ${label}${grp} | ${row.played} | ${row.won} | ${row.lost} | ${row.tied + row.noResult}    | ${row.points}   | ${formatNRR(row.nrr)}`,
        );
      }
    }

    const playoffs = this.getPlayoffBracket();
    if (playoffs.length > 0) {
      lines.push('');
      lines.push('PLAYOFF BRACKET:');
      for (const p of playoffs) {
        const a = p.teamAId ? (this.config.teamShortNames[p.teamAId] ?? p.teamAId) : 'TBD';
        const b = p.teamBId ? (this.config.teamShortNames[p.teamBId] ?? p.teamBId) : 'TBD';
        const res = p.summary ?? p.status;
        lines.push(`- ${p.round}: ${a} vs ${b} [${p.status}] -> ${res}`);
      }
    }

    if (this.championId) {
      lines.push('');
      lines.push(`CHAMPION: ${this.config.teamShortNames[this.championId] ?? this.championId}`);
    }
    return lines.join('\n');
  }
}
