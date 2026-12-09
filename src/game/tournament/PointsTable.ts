import {
  DEFAULT_POINTS_SYSTEM,
  type PointsSystemConfig,
  type TeamInningsScore,
  type TeamStanding,
  type TournamentFixture,
} from './types';

function effectiveNRRBalls(score: TeamInningsScore, oversLimit: number): number {
  const maxBalls = Math.max(6, oversLimit * 6);
  if (score.allOut) {
    return maxBalls;
  }
  return Math.max(0, Math.min(maxBalls, score.legalBalls));
}

export function calculateCricketNRR(
  runsFor: number,
  ballsFacedForNRR: number,
  runsAgainst: number,
  ballsBowledForNRR: number,
): number {
  const forRate = ballsFacedForNRR > 0 ? runsFor / (ballsFacedForNRR / 6) : 0;
  const againstRate = ballsBowledForNRR > 0 ? runsAgainst / (ballsBowledForNRR / 6) : 0;
  return Number((forRate - againstRate).toFixed(4));
}

export function formatNRR(nrr: number): string {
  const rounded = Number.isFinite(nrr) ? nrr : 0;
  const sign = rounded >= 0 ? '+' : '';
  return `${sign}${rounded.toFixed(3)}`;
}

/**
 * Maintains cricket points table standings with official ICC Net Run Rate calculation
 * and hierarchical tiebreakers: Points -> NRR -> Head-to-Head -> Wins -> Runs Scored -> Seed.
 */
export class PointsTable {
  private readonly teamIds: string[];
  private readonly oversLimit: number;
  private readonly pointsSystem: PointsSystemConfig;
  private readonly groups: Record<string, string>;
  private readonly teamRatings: Record<string, number>;
  private rows: Map<string, TeamStanding> = new Map();
  private completedLeagueFixtures: TournamentFixture[] = [];

  constructor(params: {
    teamIds: string[];
    oversLimit: number;
    pointsSystem?: Partial<PointsSystemConfig>;
    groups?: Record<string, string>;
    teamRatings?: Record<string, number>;
  }) {
    this.teamIds = [...params.teamIds];
    this.oversLimit = Math.max(1, params.oversLimit);
    this.pointsSystem = { ...DEFAULT_POINTS_SYSTEM, ...(params.pointsSystem ?? {}) };
    this.groups = { ...(params.groups ?? {}) };
    this.teamRatings = { ...(params.teamRatings ?? {}) };
    this.reset();
  }

  public reset(): void {
    this.rows.clear();
    this.completedLeagueFixtures = [];
    this.teamIds.forEach((teamId, idx) => {
      this.rows.set(teamId, {
        rank: idx + 1,
        teamId,
        group: this.groups[teamId],
        played: 0,
        won: 0,
        lost: 0,
        tied: 0,
        noResult: 0,
        points: 0,
        runsFor: 0,
        ballsFacedForNRR: 0,
        runsAgainst: 0,
        ballsBowledForNRR: 0,
        nrr: 0,
        form: [],
      });
    });
  }

  public recalculate(fixtures: TournamentFixture[]): void {
    this.reset();
    for (const fixture of fixtures) {
      if (fixture.status === 'COMPLETED' && fixture.countsForStandings) {
        this.applyMatchResult(fixture);
      }
    }
  }

  public applyMatchResult(fixture: TournamentFixture): void {
    if (!fixture.countsForStandings || fixture.status !== 'COMPLETED' || !fixture.outcome) {
      return;
    }
    const rowA = this.rows.get(fixture.teamAId);
    const rowB = this.rows.get(fixture.teamBId);
    if (!rowA || !rowB) return;

    this.completedLeagueFixtures.push(fixture);

    rowA.played += 1;
    rowB.played += 1;

    if (
      fixture.outcome === 'WASHED_OUT' ||
      fixture.outcome === 'ABANDONED' ||
      fixture.outcome === 'NO_RESULT'
    ) {
      rowA.noResult += 1;
      rowB.noResult += 1;
      rowA.points += this.pointsSystem.noResult;
      rowB.points += this.pointsSystem.noResult;
      rowA.form.push('NR');
      rowB.form.push('NR');
      return;
    }

    // Add NRR contributions whenever both innings scores are recorded (WIN or TIE)
    const scoreA =
      fixture.teamAScore && fixture.teamAScore.teamId === fixture.teamBId
        ? fixture.teamBScore
        : fixture.teamAScore;
    const scoreB =
      fixture.teamBScore && fixture.teamBScore.teamId === fixture.teamAId
        ? fixture.teamAScore
        : fixture.teamBScore;

    if (scoreA && scoreB) {
      const ballsA = effectiveNRRBalls(scoreA, this.oversLimit);
      const ballsB = effectiveNRRBalls(scoreB, this.oversLimit);

      rowA.runsFor += scoreA.runs;
      rowA.ballsFacedForNRR += ballsA;
      rowA.runsAgainst += scoreB.runs;
      rowA.ballsBowledForNRR += ballsB;

      rowB.runsFor += scoreB.runs;
      rowB.ballsFacedForNRR += ballsB;
      rowB.runsAgainst += scoreA.runs;
      rowB.ballsBowledForNRR += ballsA;

      rowA.nrr = calculateCricketNRR(
        rowA.runsFor,
        rowA.ballsFacedForNRR,
        rowA.runsAgainst,
        rowA.ballsBowledForNRR,
      );
      rowB.nrr = calculateCricketNRR(
        rowB.runsFor,
        rowB.ballsFacedForNRR,
        rowB.runsAgainst,
        rowB.ballsBowledForNRR,
      );
    }

    if (fixture.outcome === 'TIE') {
      rowA.tied += 1;
      rowB.tied += 1;
      rowA.points += this.pointsSystem.tie;
      rowB.points += this.pointsSystem.tie;
      rowA.form.push('T');
      rowB.form.push('T');
      return;
    }

    if (fixture.outcome === 'WIN') {
      if (fixture.winnerId === fixture.teamAId) {
        rowA.won += 1;
        rowB.lost += 1;
        rowA.points += this.pointsSystem.win;
        rowB.points += this.pointsSystem.loss;
        rowA.form.push('W');
        rowB.form.push('L');
      } else if (fixture.winnerId === fixture.teamBId) {
        rowB.won += 1;
        rowA.lost += 1;
        rowB.points += this.pointsSystem.win;
        rowA.points += this.pointsSystem.loss;
        rowB.form.push('W');
        rowA.form.push('L');
      }
    }
  }

  public computeHeadToHeadScore(
    teamId: string,
    tiedGroupSet: Set<string>,
  ): { h2hPoints: number; h2hWins: number; h2hNrr: number } {
    let h2hPoints = 0;
    let h2hWins = 0;
    let runsFor = 0;
    let ballsFor = 0;
    let runsAgainst = 0;
    let ballsAgainst = 0;

    for (const f of this.completedLeagueFixtures) {
      if (!tiedGroupSet.has(f.teamAId) || !tiedGroupSet.has(f.teamBId)) continue;
      if (f.teamAId !== teamId && f.teamBId !== teamId) continue;

      if (f.outcome === 'WIN') {
        if (f.winnerId === teamId) {
          h2hPoints += this.pointsSystem.win;
          h2hWins += 1;
        } else {
          h2hPoints += this.pointsSystem.loss;
        }
      } else if (f.outcome === 'TIE') {
        h2hPoints += this.pointsSystem.tie;
      } else if (
        f.outcome === 'NO_RESULT' ||
        f.outcome === 'ABANDONED' ||
        f.outcome === 'WASHED_OUT'
      ) {
        h2hPoints += this.pointsSystem.noResult;
      }

      if (f.teamAScore && f.teamBScore) {
        const myScore = f.teamAScore.teamId === teamId ? f.teamAScore : f.teamBScore;
        const oppScore = f.teamAScore.teamId === teamId ? f.teamBScore : f.teamAScore;
        runsFor += myScore.runs;
        ballsFor += effectiveNRRBalls(myScore, this.oversLimit);
        runsAgainst += oppScore.runs;
        ballsAgainst += effectiveNRRBalls(oppScore, this.oversLimit);
      }
    }

    return {
      h2hPoints,
      h2hWins,
      h2hNrr: calculateCricketNRR(runsFor, ballsFor, runsAgainst, ballsAgainst),
    };
  }

  public getStandings(group?: string): TeamStanding[] {
    const filtered = Array.from(this.rows.values())
      .filter((row) => (group ? row.group === group : true))
      .map((row) => ({ ...row, form: [...row.form] }));

    // Initial primary sort: Points desc, NRR desc
    filtered.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (Math.abs(b.nrr - a.nrr) > 1e-6) return b.nrr - a.nrr;
      return 0;
    });

    // Resolve ties on (points, nrr) using head-to-head mini-table within each tied cluster
    let idx = 0;
    while (idx < filtered.length) {
      let end = idx + 1;
      while (
        end < filtered.length &&
        filtered[end].points === filtered[idx].points &&
        Math.abs(filtered[end].nrr - filtered[idx].nrr) <= 1e-6
      ) {
        end++;
      }

      if (end - idx > 1) {
        const tiedCluster = filtered.slice(idx, end);
        const tiedIds = new Set(tiedCluster.map((r) => r.teamId));
        tiedCluster.sort((a, b) => {
          const ha = this.computeHeadToHeadScore(a.teamId, tiedIds);
          const hb = this.computeHeadToHeadScore(b.teamId, tiedIds);
          if (hb.h2hPoints !== ha.h2hPoints) return hb.h2hPoints - ha.h2hPoints;
          if (hb.h2hWins !== ha.h2hWins) return hb.h2hWins - ha.h2hWins;
          if (Math.abs(hb.h2hNrr - ha.h2hNrr) > 1e-6) return hb.h2hNrr - ha.h2hNrr;
          if (b.won !== a.won) return b.won - a.won;
          if (b.runsFor !== a.runsFor) return b.runsFor - a.runsFor;
          const rDiff = (this.teamRatings[b.teamId] ?? 0) - (this.teamRatings[a.teamId] ?? 0);
          if (rDiff !== 0) return rDiff;
          return this.teamIds.indexOf(a.teamId) - this.teamIds.indexOf(b.teamId);
        });
        for (let k = 0; k < tiedCluster.length; k++) {
          filtered[idx + k] = tiedCluster[k];
        }
      }
      idx = end;
    }

    return filtered.map((row, rankIdx) => ({
      ...row,
      rank: rankIdx + 1,
    }));
  }

  public getSeedRank(teamId: string, group?: string): number {
    const standings = this.getStandings(group);
    const found = standings.find((s) => s.teamId === teamId);
    return found ? found.rank : standings.length + 1;
  }
}
