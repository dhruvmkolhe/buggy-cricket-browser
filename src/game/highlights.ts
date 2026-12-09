import { formatOvers, getActiveBowlerIndex, getTeamById } from './rules';
import type {
  DeliveryType,
  HighlightCategory,
  HighlightFilter,
  InningsState,
  MatchHighlight,
  Vec3,
} from './types';

export interface BuildHighlightEventInput {
  inningsNumber: 1 | 2;
  prevInnings: InningsState;
  nextInnings: InningsState;
  runsScored: number;
  isWicket: boolean;
  isBoundaryFour?: boolean;
  isBoundarySix?: boolean;
  dismissalBanner?: string;
  deliveryType: DeliveryType;
  speedKmh: number;
  shotDistanceM?: number;
  shotAngleDeg?: number;
  pitchPoint: Vec3;
  impactPoint: Vec3 | null;
  createdAtBallIndex: number;
}

export function buildHighlightsFromBallEvent(input: BuildHighlightEventInput): MatchHighlight[] {
  const {
    inningsNumber,
    prevInnings,
    nextInnings,
    runsScored,
    isWicket,
    isBoundaryFour = false,
    isBoundarySix = false,
    dismissalBanner,
    deliveryType,
    speedKmh,
    shotDistanceM,
    shotAngleDeg,
    pitchPoint,
    impactPoint,
    createdAtBallIndex,
  } = input;

  const activeBowlerIdx =
    typeof prevInnings.activeBowlerSlot === 'number' && prevInnings.bowlers[prevInnings.activeBowlerSlot]
      ? prevInnings.activeBowlerSlot
      : getActiveBowlerIndex(prevInnings.legalBalls, prevInnings.oversLimit);
  const prevBowler = prevInnings.bowlers[activeBowlerIdx];
  const nextBowler = nextInnings.bowlers[activeBowlerIdx];
  const bowlerName = nextBowler?.playerName ?? 'Bowler';

  const prevBatter = prevInnings.batters.find((b) => b.slot === prevInnings.strikerSlot);
  const nextBatter = nextInnings.batters.find((b) => b.slot === prevInnings.strikerSlot);
  const batterName = nextBatter?.playerName ?? 'Batter';

  const batTeam = getTeamById(nextInnings.battingTeamId);
  const overBallText = `${formatOvers(nextInnings.legalBalls)} ov`;
  const teamScoreText = `${batTeam.shortName} ${nextInnings.runs}/${nextInnings.wickets}`;

  let category: HighlightCategory | null = null;
  let title = '';
  let description = '';

  const isHatTrick = Boolean(nextBowler && nextBowler.hatTricks > (prevBowler?.hatTricks ?? 0));
  const isFiveWkts = Boolean(
    nextBowler && nextBowler.wickets >= 5 && (prevBowler?.wickets ?? 0) < 5,
  );
  const isCentury = Boolean(prevBatter && nextBatter && nextBatter.runs >= 100 && prevBatter.runs < 100);
  const isFifty = Boolean(prevBatter && nextBatter && nextBatter.runs >= 50 && prevBatter.runs < 50);

  if (isHatTrick) {
    category = 'milestone';
    title = `Hat-Trick! · ${bowlerName}`;
    description = `3 wickets in 3 balls! ${dismissalBanner ?? 'Wicket'} dismisses ${batterName}.`;
  } else if (isFiveWkts && nextBowler) {
    category = 'milestone';
    title = `5-Wicket Haul · ${bowlerName}`;
    description = `${bowlerName} reaches ${nextBowler.wickets}/${nextBowler.runs} with ${dismissalBanner ?? 'a decisive strike'}.`;
  } else if (isCentury && nextBatter) {
    category = 'milestone';
    title = `Century! · ${batterName} ${nextBatter.runs}`;
    description = `Landmark 100 off ${nextBatter.balls} balls (${nextBatter.fours}x4, ${nextBatter.sixes}x6).`;
  } else if (isFifty && nextBatter) {
    category = 'milestone';
    title = `Half-Century! · ${batterName} ${nextBatter.runs}`;
    description = `Reaches 50 off ${nextBatter.balls} balls${isBoundarySix ? ' with a towering SIX!' : isBoundaryFour ? ' with a crisp boundary!' : '.'}`;
  } else if (isWicket) {
    category = 'wicket';
    const cleanBanner = dismissalBanner?.trim() || 'WICKET!';
    title = `${cleanBanner} · ${batterName}`;
    description = `${bowlerName} breaks through${nextBatter?.dismissalText ? ` (${nextBatter.dismissalText})` : ''}.`;
  } else if (isBoundarySix) {
    category = 'six';
    title = `Maximum Six · ${batterName}`;
    const distNote = shotDistanceM ? ` (${Math.round(shotDistanceM)}m)` : '';
    description = `Sends ${bowlerName} over the ropes${distNote} at ${Math.round(speedKmh)} km/h.`;
  } else if (isBoundaryFour) {
    category = 'four';
    title = `Boundary Four · ${batterName}`;
    description = `Pierces the infield off ${bowlerName} to reach the boundary.`;
  }

  if (!category) return [];

  return [
    {
      id: `hl-${inningsNumber}-${createdAtBallIndex}-${category}`,
      inningsNumber,
      overBallText,
      teamScoreText,
      category,
      title,
      description,
      batterName,
      bowlerName,
      runsScored,
      speedKmh: Math.round(speedKmh),
      deliveryType,
      shotDistanceM: shotDistanceM !== undefined ? Math.round(shotDistanceM) : null,
      shotAngleDeg: shotAngleDeg !== undefined ? Math.round(shotAngleDeg) : null,
      isWicket,
      isBoundaryFour,
      isBoundarySix,
      pitchPoint: { ...pitchPoint },
      impactPoint: impactPoint ? { ...impactPoint } : null,
      createdAtBallIndex,
    },
  ];
}

export function filterHighlights(
  highlights: MatchHighlight[],
  filter: HighlightFilter,
): MatchHighlight[] {
  if (filter === 'all') return highlights;
  if (filter === 'wicket') {
    return highlights.filter((h) => h.category === 'wicket' || h.isWicket);
  }
  if (filter === 'milestone') {
    return highlights.filter((h) => h.category === 'milestone');
  }
  return highlights.filter(
    (h) => h.category === 'six' || h.category === 'four' || h.isBoundarySix || h.isBoundaryFour,
  );
}
