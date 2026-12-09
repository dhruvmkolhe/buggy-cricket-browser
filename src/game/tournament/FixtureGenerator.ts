import type {
  ParticipantRef,
  TournamentFixture,
  TournamentStage,
} from './types';

export interface RoundRobinScheduleOptions {
  legs?: number;
  stage?: TournamentStage;
  group?: string;
  startMatchNumber?: number;
  idPrefix?: string;
  roundPrefix?: string;
}

export interface SingleEliminationOptions {
  startMatchNumber?: number;
  idPrefix?: string;
}

/**
 * Generates fair cricket fixture schedules:
 * - Circle (Berger) round-robin scheduling with bye handling for odd counts
 * - Boundary rotation between rounds to avoid unfair back-to-back streaks
 * - Alternating home/away reversal across multiple legs
 * - Single-elimination knockout trees with automatic Round-1 byes if needed
 */
export class FixtureGenerator {
  public static generateRoundRobin(
    teamIds: string[],
    options: RoundRobinScheduleOptions = {},
  ): TournamentFixture[] {
    if (teamIds.length < 2) {
      throw new Error('Round-robin schedule requires at least 2 teams.');
    }

    const legs = Math.max(1, Math.floor(options.legs ?? 1));
    const stage: TournamentStage = options.stage ?? 'LEAGUE';
    const group = options.group;
    const idPrefix = options.idPrefix ?? (group ? `grp_${group.toLowerCase()}` : 'lg');
    const roundPrefix = options.roundPrefix ?? (group ? `Group ${group}` : 'League Match');

    const BYE = '__BYE__';
    const pool = teamIds.length % 2 === 1 ? [...teamIds, BYE] : [...teamIds];
    const m = pool.length;
    const numRoundsPerLeg = m - 1;
    const fixtures: TournamentFixture[] = [];
    let matchNumber = options.startMatchNumber ?? 1;
    let lastMatchTeams = new Set<string>();

    for (let leg = 1; leg <= legs; leg++) {
      const rotating = pool.slice(1);
      const fixed = pool[0];

      for (let roundIdx = 0; roundIdx < numRoundsPerLeg; roundIdx++) {
        const arrangement = [fixed, ...rotating];
        const roundPairs: Array<{ teamAId: string; teamBId: string }> = [];

        for (let i = 0; i < m / 2; i++) {
          const left = arrangement[i];
          const right = arrangement[m - 1 - i];
          if (left === BYE || right === BYE) continue;

          const swapForBalance =
            (i === 0 ? roundIdx % 2 === 1 : (roundIdx + i) % 2 === 1) !== (leg % 2 === 0);
          const teamAId = swapForBalance ? right : left;
          const teamBId = swapForBalance ? left : right;
          roundPairs.push({ teamAId, teamBId });
        }

        // Prevent consecutive back-to-back appearances across round boundaries when >= 2 pairs exist
        if (roundPairs.length > 1 && lastMatchTeams.size > 0) {
          const cleanIdx = roundPairs.findIndex(
            (p) => !lastMatchTeams.has(p.teamAId) && !lastMatchTeams.has(p.teamBId),
          );
          if (cleanIdx > 0) {
            const [picked] = roundPairs.splice(cleanIdx, 1);
            roundPairs.unshift(picked);
          }
        }

        for (const pair of roundPairs) {
          fixtures.push({
            id: `${idPrefix}_${matchNumber}`,
            matchNumber,
            round: `${roundPrefix} ${matchNumber}`,
            stage,
            leg,
            group,
            status: 'SCHEDULED',
            teamAId: pair.teamAId,
            teamBId: pair.teamBId,
            teamARef: { kind: 'team', teamId: pair.teamAId },
            teamBRef: { kind: 'team', teamId: pair.teamBId },
            countsForStandings: true,
            outcome: null,
            winnerId: null,
            advancingTeamId: null,
            teamAScore: null,
            teamBScore: null,
            summary: null,
          });
          lastMatchTeams = new Set([pair.teamAId, pair.teamBId]);
          matchNumber++;
        }

        // Clockwise circle rotation of all teams except index 0
        const last = rotating.pop()!;
        rotating.unshift(last);
      }
    }

    return fixtures;
  }

  public static createSeededKnockoutFixture(params: {
    id: string;
    matchNumber: number;
    round: string;
    stage: TournamentStage;
    teamARef: ParticipantRef;
    teamBRef: ParticipantRef;
  }): TournamentFixture {
    return {
      id: params.id,
      matchNumber: params.matchNumber,
      round: params.round,
      stage: params.stage,
      leg: 1,
      status: 'SCHEDULED',
      teamAId: params.teamARef.kind === 'team' ? params.teamARef.teamId : '',
      teamBId: params.teamBRef.kind === 'team' ? params.teamBRef.teamId : '',
      teamARef: params.teamARef,
      teamBRef: params.teamBRef,
      countsForStandings: false,
      outcome: null,
      winnerId: null,
      advancingTeamId: null,
      teamAScore: null,
      teamBScore: null,
      summary: null,
    };
  }

  public static generateSingleElimination(
    teamIds: string[],
    options: SingleEliminationOptions = {},
  ): TournamentFixture[] {
    if (teamIds.length < 2) {
      throw new Error('Knockout bracket requires at least 2 teams.');
    }

    let bracketSize = 2;
    while (bracketSize < teamIds.length) {
      bracketSize *= 2;
    }

    const numByes = bracketSize - teamIds.length;
    const byeTeams = teamIds.slice(0, numByes);
    const firstRoundTeams = teamIds.slice(numByes);

    const fixtures: TournamentFixture[] = [];
    let matchNumber = options.startMatchNumber ?? 1;
    const prefix = options.idPrefix ?? 'ko';

    let currentRoundParticipants: ParticipantRef[] = byeTeams.map((teamId) => ({
      kind: 'team',
      teamId,
    }));

    const firstRoundMatches = firstRoundTeams.length / 2;
    const totalRounds = Math.log2(bracketSize);

    const labelForRound = (roundIndexFromStart: number, count: number): { prefix: string; stage: TournamentStage } => {
      if (roundIndexFromStart === totalRounds - 1 || count === 1) {
        return { prefix: 'Final', stage: 'FINAL' };
      }
      if (count === 2) {
        return { prefix: 'Semi-Final', stage: 'SEMI_FINAL' };
      }
      if (count === 4) {
        return { prefix: 'Quarter-Final', stage: 'QUARTER_FINAL' };
      }
      return { prefix: `Round ${roundIndexFromStart + 1}`, stage: 'QUARTER_FINAL' };
    };

    if (firstRoundMatches > 0) {
      const roundMeta = labelForRound(0, byeTeams.length + firstRoundMatches);
      for (let i = 0; i < firstRoundMatches; i++) {
        const teamAId = firstRoundTeams[i * 2];
        const teamBId = firstRoundTeams[i * 2 + 1];
        const id =
          roundMeta.stage === 'FINAL'
            ? 'final'
            : `${prefix}_r1_${i + 1}`;
        const roundLabel =
          roundMeta.stage === 'FINAL'
            ? 'Final'
            : `${roundMeta.prefix} ${i + 1}`;
        fixtures.push(
          FixtureGenerator.createSeededKnockoutFixture({
            id,
            matchNumber: matchNumber++,
            round: roundLabel,
            stage: roundMeta.stage,
            teamARef: { kind: 'team', teamId: teamAId },
            teamBRef: { kind: 'team', teamId: teamBId },
          }),
        );
        currentRoundParticipants.push({ kind: 'winner', fixtureId: id });
      }
    }

    let roundIdx = firstRoundMatches > 0 ? 1 : 0;
    while (currentRoundParticipants.length >= 2) {
      const matchesInRound = currentRoundParticipants.length / 2;
      const roundMeta = labelForRound(roundIdx, matchesInRound);
      const nextRoundRefs: ParticipantRef[] = [];

      for (let i = 0; i < matchesInRound; i++) {
        const id =
          roundMeta.stage === 'FINAL'
            ? 'final'
            : roundMeta.stage === 'SEMI_FINAL'
              ? `sf${i + 1}`
              : `${prefix}_r${roundIdx + 1}_${i + 1}`;
        const roundLabel =
          roundMeta.stage === 'FINAL'
            ? 'Final'
            : `${roundMeta.prefix} ${i + 1}`;
        fixtures.push(
          FixtureGenerator.createSeededKnockoutFixture({
            id,
            matchNumber: matchNumber++,
            round: roundLabel,
            stage: roundMeta.stage,
            teamARef: currentRoundParticipants[i * 2],
            teamBRef: currentRoundParticipants[i * 2 + 1],
          }),
        );
        nextRoundRefs.push({ kind: 'winner', fixtureId: id });
      }

      currentRoundParticipants = nextRoundRefs;
      roundIdx++;
    }

    return fixtures;
  }
}
