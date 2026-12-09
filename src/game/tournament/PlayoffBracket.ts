import type {
  MatchResultInput,
  ParticipantRef,
  TeamStanding,
  TournamentFixture,
} from './types';

export interface BracketResolutionContext {
  fixtures: TournamentFixture[];
  getStandings: (group?: string) => TeamStanding[];
  getSeedRank: (teamId: string, group?: string) => number;
}

/**
 * Handles playoff bracket seeding, dynamic participant resolution across knockout rounds,
 * and tie / washout advancement rules so knockout brackets always resolve deterministically.
 */
export class PlayoffBracket {
  public static resolveParticipant(
    ref: ParticipantRef,
    ctx: BracketResolutionContext,
  ): string {
    if (ref.kind === 'team') {
      return ref.teamId;
    }

    if (ref.kind === 'seed') {
      const targetStage = ref.group === 'A' ? 'GROUP_A' : ref.group === 'B' ? 'GROUP_B' : undefined;
      const relevantLeague = ctx.fixtures.filter((f) =>
        targetStage ? f.stage === targetStage : f.countsForStandings,
      );
      const stageDone =
        relevantLeague.length === 0 || relevantLeague.every((f) => f.status === 'COMPLETED');
      if (!stageDone) {
        return '';
      }
      const standings = ctx.getStandings(ref.group);
      return standings[ref.rank - 1]?.teamId ?? '';
    }

    const parent = ctx.fixtures.find((f) => f.id === ref.fixtureId);
    if (!parent || parent.status !== 'COMPLETED') {
      return '';
    }

    const winner = parent.advancingTeamId ?? parent.winnerId ?? '';
    if (!winner) return '';

    if (ref.kind === 'winner') {
      return winner;
    }

    return parent.teamAId === winner ? parent.teamBId : parent.teamAId;
  }

  public static seedReadyFixtures(ctx: BracketResolutionContext): boolean {
    let changed = false;
    for (const fixture of ctx.fixtures) {
      if (fixture.status === 'COMPLETED') continue;

      const resolvedA = PlayoffBracket.resolveParticipant(fixture.teamARef, ctx);
      const resolvedB = PlayoffBracket.resolveParticipant(fixture.teamBRef, ctx);

      if (resolvedA && fixture.teamAId !== resolvedA) {
        fixture.teamAId = resolvedA;
        changed = true;
      }
      if (resolvedB && fixture.teamBId !== resolvedB) {
        fixture.teamBId = resolvedB;
        changed = true;
      }
    }
    return changed;
  }

  public static determineAdvancingTeam(
    fixture: TournamentFixture,
    result: MatchResultInput,
    getSeedRank: (teamId: string, group?: string) => number,
    shortNames: Record<string, string> = {},
  ): { advancingTeamId: string | null; note?: string } {
    if (fixture.countsForStandings) {
      return {
        advancingTeamId: result.outcome === 'WIN' ? (result.winnerId ?? null) : null,
      };
    }

    if (result.outcome === 'WIN' && result.winnerId) {
      return { advancingTeamId: result.winnerId };
    }

    if (result.superOverWinnerId) {
      const winnerLabel = shortNames[result.superOverWinnerId] ?? result.superOverWinnerId;
      return {
        advancingTeamId: result.superOverWinnerId,
        note: `${winnerLabel} won via Super Over`,
      };
    }

    // Knockout washout/abandoned/tied fallback: higher league seed advances
    const rankA = getSeedRank(fixture.teamAId, fixture.group);
    const rankB = getSeedRank(fixture.teamBId, fixture.group);
    const higherSeedId = rankA <= rankB ? fixture.teamAId : fixture.teamBId;
    const higherLabel = shortNames[higherSeedId] ?? higherSeedId;
    const reason =
      result.outcome === 'TIE' ? 'Tied' : result.outcome === 'WASHED_OUT' ? 'Washed out' : 'No result';

    return {
      advancingTeamId: higherSeedId,
      note: `${reason} · ${higherLabel} advances on seeding`,
    };
  }
}
