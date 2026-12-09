import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PITCH_CONSTANTS,
  createDeliveryState,
  evaluateBatBallImpact,
  stepBallPhysics,
} from './physics';
import {
  OVERS_PRESETS,
  TEAMS,
  TOURNAMENT_FORMATS,
  advanceTournamentAfterPlayerMatch,
  applyBallResultToInnings,
  calculateEconomyRate,
  calculateStrikeRate,
  chooseAiDelivery,
  chooseAiShot,
  createFielders,
  createInitialInnings,
  createTournamentState,
  formatOvers,
  getActivePlayerNames,
  isInningsComplete,
  resolveEffectiveShotStyle,
  stepFielders,
} from './rules';
import {
  appendMatchResult,
  appendTimingSample,
  computeDynamicDifficulty,
  createEmptyProfile,
} from './difficulty';
import { buildMatchReport } from './matchReport';
import {
  createFielderAnimState,
  createFielderPoseAngles,
  stepFielderBlendTree,
} from '../render/fielderBlendTree';
import {
  computeArmHandPosition,
  createBatterAnimState,
  createBatterPoseOutput,
  stepBatterShotPose,
} from '../render/batterShotPose';
import type { ResolvedShotStyle } from './types';
import {
  FixtureGenerator,
  PointsTable,
  PlayoffBracket,
  Tournament,
  calculateCricketNRR,
  formatNRR,
  registerTournamentStrategy,
  runTournamentSimulationDemo,
  type ITournamentStrategy,
  type TournamentFixture,
} from './tournament';

test('delivery reaches target pitch coordinates accurately with gravity and swing', () => {
  const ball = createDeliveryState({
    type: 'inswing',
    targetX: 0.25,
    targetZ: 4.5,
    paceKmh: 138,
    swingAccel: -3.0,
    spinImpulseX: -0.5,
    releaseX: 0.42,
  });

  let bounced = false;
  let bounceX = 0;
  let bounceZ = 0;

  for (let i = 0; i < 120; i++) {
    const res = stepBallPhysics(ball, 0.01, 0.2);
    if (res.bouncedThisStep) {
      bounced = true;
      bounceX = ball.pos.x;
      bounceZ = ball.pos.z;
      break;
    }
  }

  assert.equal(bounced, true, 'Ball must bounce on pitch');
  assert.ok(Math.abs(bounceX - 0.25) < 0.25, `Bounce X (${bounceX}) should be near targetX (0.25)`);
  assert.ok(Math.abs(bounceZ - 4.5) < 0.6, `Bounce Z (${bounceZ}) should be near targetZ (4.5)`);
});

test('spin delivery turns laterally after bouncing on the pitch', () => {
  const ball = createDeliveryState({
    type: 'offspin',
    targetX: 0.3,
    targetZ: 5.5,
    paceKmh: 86,
    swingAccel: 0,
    spinImpulseX: -3.8,
    releaseX: 0.3,
  });

  let vxBeforeBounce = 0;
  let vxAfterBounce = 0;

  for (let i = 0; i < 200; i++) {
    const prevVx = ball.vel.x;
    const res = stepBallPhysics(ball, 0.01, 0.3);
    if (res.bouncedOnPitch) {
      vxBeforeBounce = prevVx;
      vxAfterBounce = ball.vel.x;
      break;
    }
  }

  assert.ok(vxAfterBounce < vxBeforeBounce - 2.0, 'Off-spin must impart significant negative X turn');
});

test('straight yorker hits batter stumps when not struck', () => {
  const ball = createDeliveryState({
    type: 'yorker',
    targetX: 0.0,
    targetZ: 8.8,
    paceKmh: 145,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0.0,
  });

  let hitStumps = false;
  for (let i = 0; i < 150; i++) {
    const res = stepBallPhysics(ball, 0.01, 0.2);
    if (res.hitStumpsEnd === 'batter') {
      hitStumps = true;
      break;
    }
  }

  assert.equal(hitStumps, true, 'Straight yorker should strike batter stumps');
});

test('perfect lofted straight drive launches ball toward boundary', () => {
  const ball = createDeliveryState({
    type: 'fast',
    targetX: 0.05,
    targetZ: 5.2,
    paceKmh: 138,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0.1,
  });

  // Advance until ball reaches hitting zone
  for (let i = 0; i < 120; i++) {
    stepBallPhysics(ball, 0.01, 0.2);
    if (ball.pos.z >= PITCH_CONSTANTS.batterHitZoneZ - 0.1) break;
  }

  const impact = evaluateBatBallImpact(
    ball,
    {
      directionDeg: 10,
      lofted: true,
      footwork: 'front',
      timingOffsetSec: 0.01,
    },
    0,
  );

  assert.equal(impact.connected, true);
  assert.equal(impact.timing, 'perfect');
  assert.ok(impact.exitSpeedMs > 28, 'Perfect lofted drive should have high exit velocity');
  assert.ok(ball.vel.z < -20, 'Straight drive should travel rapidly toward -Z boundary');
  assert.ok(ball.vel.y > 10, 'Lofted shot should gain substantial upward velocity');

  let boundary: 0 | 4 | 6 = 0;
  for (let i = 0; i < 600; i++) {
    const res = stepBallPhysics(ball, 0.015, 0.2);
    if (res.crossedBoundary > 0) {
      boundary = res.crossedBoundary;
      break;
    }
  }
  assert.equal(boundary, 6, 'Clean lofted straight drive should clear boundary on the full for 6');
});

test('innings scoring, strike rotation, over rollover, and completion rules', () => {
  let innings = createInitialInnings('ind', 'aus', 2);

  // Ball 1: 1 run -> rotates strike
  innings = applyBallResultToInnings(innings, { runs: 1, isWicket: false });
  assert.equal(innings.runs, 1);
  assert.equal(innings.legalBalls, 1);
  assert.equal(innings.nonStrikerRuns, 1);
  assert.equal(innings.strikerRuns, 0);

  // Wide ball: +1 run, no legal ball consumed
  innings = applyBallResultToInnings(innings, { runs: 0, isWicket: false, isWide: true });
  assert.equal(innings.runs, 2);
  assert.equal(innings.legalBalls, 1);
  assert.equal(innings.wides, 1);

  // Complete remaining 5 balls of over 1
  for (let i = 0; i < 4; i++) {
    innings = applyBallResultToInnings(innings, { runs: 4, isWicket: false, isBoundaryFour: true });
  }
  innings = applyBallResultToInnings(innings, { runs: 0, isWicket: true });

  assert.equal(innings.legalBalls, 6);
  assert.equal(formatOvers(innings.legalBalls), '1.0');
  assert.equal(innings.wickets, 1);
  assert.equal(innings.fours, 4);
  assert.equal(innings.currentOverEvents.length, 0, 'Over events reset after 6 legal balls');
  assert.equal(isInningsComplete(innings, 19), false);

  // Chase target achieved early
  innings = applyBallResultToInnings(innings, { runs: 6, isWicket: false, isBoundarySix: true });
  assert.equal(isInningsComplete(innings, 24), true);
});

test('fielders intercept ground balls cleanly', () => {
  const fielders = createFielders();
  const ball = createDeliveryState({
    type: 'fast',
    targetX: 0,
    targetZ: 5,
    paceKmh: 130,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0,
  });
  ball.pos = { x: 20, y: 0.036, z: -16 };
  ball.vel = { x: 3.5, y: 0, z: -3.5 };
  ball.hitByBat = true;
  ball.bounces = 2;
  ball.age = 0.5;

  let intercepted = false;
  for (let i = 0; i < 120; i++) {
    stepBallPhysics(ball, 0.02, 0.2);
    const fRes = stepFielders(fielders, ball, 0.02);
    if (fRes.interceptedBy) {
      intercepted = true;
      break;
    }
  }
  assert.equal(intercepted, true, 'Nearby extra cover fielder should intercept slow ground shot');
});

test('tournament advances player from semi-final win to final and championship', () => {
  let tourney = createTournamentState('ind');
  assert.equal(tourney.matches[0].round, 'Semi-Final 1');
  tourney = advanceTournamentAfterPlayerMatch(tourney, true, 'MUM won by 6 wickets');
  assert.equal(tourney.currentMatchIndex, 2);
  assert.equal(tourney.matches[2].teamAId, 'ind');
  assert.ok(tourney.matches[2].teamBId.length > 0);

  tourney = advanceTournamentAfterPlayerMatch(tourney, true, 'MUM won by 12 runs');
  assert.equal(tourney.championId, 'ind');
});

test('pitchHistory records delivery coordinates, outcome categories, and clamps out-of-bounds spots', () => {
  let innings = createInitialInnings('ind', 'aus', 2);
  assert.equal(innings.pitchHistory.length, 0);

  innings = applyBallResultToInnings(innings, {
    runs: 0,
    isWicket: false,
    pitchX: 0.12,
    pitchZ: 4.6,
    deliveryType: 'fast',
    speedKmh: 138,
  });
  innings = applyBallResultToInnings(innings, {
    runs: 2,
    isWicket: false,
    pitchX: -0.22,
    pitchZ: 5.8,
    deliveryType: 'offspin',
    speedKmh: 86,
  });
  innings = applyBallResultToInnings(innings, {
    runs: 4,
    isWicket: false,
    isBoundaryFour: true,
    pitchX: 0.45,
    pitchZ: 7.2,
    deliveryType: 'outswing',
    speedKmh: 132,
  });
  innings = applyBallResultToInnings(innings, {
    runs: 6,
    isWicket: false,
    isBoundarySix: true,
    pitchX: -0.1,
    pitchZ: 2.1,
    deliveryType: 'bouncer',
    speedKmh: 141,
  });
  innings = applyBallResultToInnings(innings, {
    runs: 0,
    isWicket: true,
    pitchX: 0.0,
    pitchZ: 8.8,
    deliveryType: 'yorker',
    speedKmh: 145,
  });
  innings = applyBallResultToInnings(innings, {
    runs: 0,
    isWicket: false,
    isWide: true,
    pitchX: 5.0,
    pitchZ: -10.0,
    deliveryType: 'inswing',
    speedKmh: 134,
  });

  assert.equal(innings.pitchHistory.length, 6);
  assert.deepEqual(
    innings.pitchHistory.map((m) => m.category),
    ['dot', 'runs', 'four', 'six', 'wicket', 'wide'],
  );
  assert.deepEqual(
    innings.pitchHistory.map((m) => m.label),
    ['0', '2', '4', '6', 'W', 'WD'],
  );
  assert.equal(innings.pitchHistory[4].deliveryType, 'yorker');
  assert.equal(innings.pitchHistory[4].speedKmh, 145);
  assert.ok(innings.pitchHistory[5].pitchX <= 1.525 && innings.pitchHistory[5].pitchX >= -1.525);
  assert.ok(innings.pitchHistory[5].pitchZ >= -3.0 && innings.pitchHistory[5].pitchZ <= 10.6);

  const resetInnings = createInitialInnings('aus', 'ind', 2);
  assert.equal(resetInnings.pitchHistory.length, 0);
});

test('generous batting timing windows award perfect and good contact reliably', () => {
  const mkBall = () => {
    const b = createDeliveryState({
      type: 'fast',
      targetX: 0.1,
      targetZ: 5.0,
      paceKmh: 136,
      swingAccel: 0,
      spinImpulseX: 0,
      releaseX: 0.2,
    });
    b.pos = { x: 0.1, y: 0.65, z: PITCH_CONSTANTS.batterHitZoneZ };
    return b;
  };

  const perf = evaluateBatBallImpact(
    mkBall(),
    { directionDeg: 15, lofted: false, footwork: 'front', timingOffsetSec: 0.065 },
    0,
  );
  assert.equal(perf.connected, true);
  assert.equal(perf.timing, 'perfect');

  const good = evaluateBatBallImpact(
    mkBall(),
    { directionDeg: 15, lofted: false, footwork: 'front', timingOffsetSec: 0.13 },
    0,
  );
  assert.equal(good.connected, true);
  assert.equal(good.timing, 'good');
});

test('AI batters produce realistic misses/edges and rarely loft good yorkers or swing deliveries', () => {
  let loftedCount = 0;
  let missesOrEdges = 0;

  for (let i = 0; i < 24; i++) {
    const delivery = {
      type: (i % 2 === 0 ? 'yorker' : 'inswing') as 'yorker' | 'inswing',
      targetX: i % 2 === 0 ? 0.02 : 0.36,
      targetZ: i % 2 === 0 ? 8.5 : 5.2,
      paceKmh: 140,
      swingAccel: i % 2 === 0 ? -0.8 : -3.2,
      spinImpulseX: 0.2,
      releaseX: 0.4,
    };
    const ball = createDeliveryState(delivery);
    ball.pos = { x: delivery.targetX, y: 0.45, z: PITCH_CONSTANTS.batterHitZoneZ };

    const shot = chooseAiShot(ball, 88, {
      delivery,
      bounceZ: delivery.targetZ,
      ballIndex: i,
    });
    if (shot.lofted) loftedCount += 1;
    const impact = evaluateBatBallImpact(ball, shot, 0);
    if (!impact.connected || impact.timing === 'edge') {
      missesOrEdges += 1;
    }
  }

  assert.ok(missesOrEdges >= 3, `Expected AI to miss or edge tough deliveries at least 3/24 times, got ${missesOrEdges}`);
  assert.ok(loftedCount <= 8, `Expected AI to avoid spamming lofted shots on tough deliveries, got ${loftedCount}`);
});

test('dynamic difficulty adjusts AI pace, batting skill, and timing assist based on W/L record and shot timing consistency', () => {
  // Cold start -> Balanced
  const empty = createEmptyProfile(true);
  const baseDda = computeDynamicDifficulty(empty);
  assert.equal(baseDda.tier, 'Balanced');
  assert.equal(baseDda.matchesPlayed, 0);
  assert.equal(baseDda.timingConsistency, null);

  // Struggling player (4 losses + 12 misses/edges) -> drops to Rookie
  let struggling = createEmptyProfile(true);
  for (let i = 0; i < 4; i++) struggling = appendMatchResult(struggling, 'L');
  for (let i = 0; i < 12; i++) struggling = appendTimingSample(struggling, i % 2 === 0 ? 'miss' : 'edge');
  const rookieDda = computeDynamicDifficulty(struggling);
  assert.equal(rookieDda.tier, 'Rookie');
  assert.ok(rookieDda.aiPaceFactor < 0.96, `Expected slower AI pace on Rookie, got ${rookieDda.aiPaceFactor}`);
  assert.ok(rookieDda.aiBattingRatingBoost < -5, `Expected lowered AI batting boost on Rookie, got ${rookieDda.aiBattingRatingBoost}`);
  assert.ok(rookieDda.playerTimingAssistFactor > 1.05, `Expected positive player timing assist on Rookie, got ${rookieDda.playerTimingAssistFactor}`);

  // Dominant player (5 wins + 15 perfect/good swings) -> climbs to Master
  let dominant = createEmptyProfile(true);
  for (let i = 0; i < 5; i++) dominant = appendMatchResult(dominant, 'W');
  for (let i = 0; i < 15; i++) dominant = appendTimingSample(dominant, i % 3 === 0 ? 'good' : 'perfect');
  const masterDda = computeDynamicDifficulty(dominant);
  assert.equal(masterDda.tier, 'Master');
  assert.ok(masterDda.aiPaceFactor > 1.02, `Expected faster AI pace on Master, got ${masterDda.aiPaceFactor}`);
  assert.ok(masterDda.aiBattingRatingBoost > 0, `Expected positive AI batting boost on Master, got ${masterDda.aiBattingRatingBoost}`);
  assert.ok((masterDda.timingConsistency ?? 0) > 0.88);

  // chooseAiDelivery scales pace & movement directly from DDA
  const rookieBall = chooseAiDelivery(2, 20, 10, rookieDda);
  const masterBall = chooseAiDelivery(2, 20, 10, masterDda);
  assert.ok(masterBall.paceKmh > rookieBall.paceKmh, 'Master AI should bowl faster than Rookie AI');

  // Disabling Adaptive AI locks calibration multipliers back to neutral Balanced
  const disabledDda = computeDynamicDifficulty({ ...dominant, enabled: false });
  assert.equal(disabledDda.enabled, false);
  assert.equal(disabledDda.tier, 'Balanced');
  assert.equal(disabledDda.aiPaceFactor, 1.0);
  assert.equal(disabledDda.aiBattingRatingBoost, 0);
  assert.equal(disabledDda.playerTimingAssistFactor, 1.0);
});

test('player profile stats track batter strike rate, slot rotation, and bowler economy across overs', () => {
  assert.equal(calculateStrikeRate(0, 0), '0.0');
  assert.equal(calculateStrikeRate(15, 10), '150.0');
  assert.equal(calculateEconomyRate(0, 0), '0.00');
  assert.equal(calculateEconomyRate(9, 6), '9.00');

  let innings = createInitialInnings('ind', 'aus', 2);
  const startNames = getActivePlayerNames(innings);
  assert.equal(startNames.strikerName, 'A. Deshmukh');
  assert.equal(startNames.nonStrikerName, 'K. Kulkarni');
  assert.equal(startNames.bowlerName, 'S. Vance');

  // Ball 1: 4 runs -> striker stays A. Deshmukh, bowler econ 24.00 (4 off 1 ball)
  innings = applyBallResultToInnings(innings, { runs: 4, isWicket: false, isBoundaryFour: true });
  assert.equal(innings.strikerSlot, 1);
  assert.equal(innings.strikerRuns, 4);
  assert.equal(innings.strikerBalls, 1);
  assert.equal(calculateStrikeRate(innings.strikerRuns, innings.strikerBalls), '400.0');
  assert.equal(calculateEconomyRate(innings.bowlerRunsConceded, innings.bowlerLegalBalls), '24.00');

  // Ball 2: 1 run -> rotates strike to slot 2 (K. Kulkarni), bowler has 5 runs off 2 balls (econ 15.00)
  innings = applyBallResultToInnings(innings, { runs: 1, isWicket: false });
  assert.equal(innings.strikerSlot, 2);
  assert.equal(innings.nonStrikerSlot, 1);
  assert.equal(innings.nonStrikerRuns, 5);
  assert.equal(calculateEconomyRate(innings.bowlerRunsConceded, innings.bowlerLegalBalls), '15.00');

  // Finish over cleanly -> switches to next bowler (K. Donovan) at 0-0 (0.0)
  for (let i = 0; i < 4; i++) {
    innings = applyBallResultToInnings(innings, { runs: 0, isWicket: false });
  }
  const over2Names = getActivePlayerNames(innings);
  assert.equal(over2Names.bowlerName, 'K. Donovan');
  assert.equal(innings.bowlerLegalBalls, 0);
  assert.equal(innings.bowlerSpells[0].runs, 5);
  assert.equal(innings.bowlerSpells[0].legalBalls, 6);
});

test('expanded 8 squads, 5 overs presets, and all 4 tournament formats work cleanly', () => {
  assert.equal(TEAMS.length, 8);
  assert.deepEqual(
    OVERS_PRESETS.map((p) => p.overs),
    [2, 5, 10, 20, 50],
  );
  assert.equal(TOURNAMENT_FORMATS.length, 13);

  // Verify rosters & 4-bowler rotation for new squads on 20-over T20 & 50-over ODI formats
  for (const teamId of ['pak', 'nzl', 'wi', 'sl']) {
    const t20Innings = createInitialInnings(teamId, teamId === 'pak' ? 'sl' : 'pak', 20);
    const names = getActivePlayerNames(t20Innings);
    assert.ok(names.strikerName.length > 0);
    assert.ok(names.nonStrikerName.length > 0 && names.nonStrikerName !== names.strikerName);
    assert.ok(names.bowlerName.length > 0);
  }

  // 8-Team World Cup: QF -> SF -> Final
  let wc = createTournamentState('pak', 'knockout8');
  assert.equal(wc.matches.length, 7);
  assert.equal(wc.matches[0].round, 'Quarter-Final 1');
  wc = advanceTournamentAfterPlayerMatch(wc, true, 'LAH won by 18 runs');
  assert.equal(wc.currentMatchIndex, 4);
  assert.equal(wc.matches[4].round, 'Semi-Final 1');
  wc = advanceTournamentAfterPlayerMatch(wc, true, 'LAH won by 5 wickets');
  assert.equal(wc.currentMatchIndex, 6);
  assert.equal(wc.matches[6].round, 'Final');
  wc = advanceTournamentAfterPlayerMatch(wc, true, 'LAH won by 10 runs');
  assert.equal(wc.championId, 'pak');

  // 3-Team Tri-Series: Match 1 -> Match 3 -> Final
  let tri = createTournamentState('nzl', 'tri_series');
  assert.equal(tri.matches.length, 4);
  tri = advanceTournamentAfterPlayerMatch(tri, true, 'AUC won by 7 runs');
  assert.equal(tri.currentMatchIndex, 2);
  tri = advanceTournamentAfterPlayerMatch(tri, false, 'MUM won by 4 wickets');
  assert.equal(tri.currentMatchIndex, 3);
  assert.equal(tri.matches[3].round, 'Final');
  tri = advanceTournamentAfterPlayerMatch(tri, true, 'AUC won by 2 runs');
  assert.equal(tri.championId, 'nzl');

  // 4-Team Super League: Full 6-match single round-robin + Final (7 matches)
  let league = createTournamentState('wi', 'super_league');
  assert.equal(league.matches.length, 7);
  league = advanceTournamentAfterPlayerMatch(league, true, 'BAR won by 6 wickets');
  assert.equal(league.currentMatchIndex, 2);
  league = advanceTournamentAfterPlayerMatch(league, true, 'BAR won by 14 runs');
  assert.equal(league.currentMatchIndex, 4);
  league = advanceTournamentAfterPlayerMatch(league, true, 'BAR won by 9 runs');
  assert.equal(league.currentMatchIndex, 6);
  assert.equal(league.matches[6].round, 'Final');
  league = advanceTournamentAfterPlayerMatch(league, true, 'BAR won by 11 runs');
  assert.equal(league.championId, 'wi');
});

import {
  commitMatchToCareer,
  computeAdvancedPercentages,
  computeBattingAverage,
  computeBowlingAverage,
  computeBowlingStrikeRate,
  computePhaseSplit,
  formatBestBowling,
  getFirstWicketPartnership,
  getHighestPartnership,
  getTotalExtras,
  makeCareerKey,
} from './stats';

test('comprehensive match, batting, bowling (maiden + hat-trick), extras, partnerships, fielding, and chart stats', () => {
  let inn = createInitialInnings('ind', 'aus', 5);

  // Over 1: S. Vance bowls a maiden + hat-trick! (balls 1-3 dots, balls 4-6 wickets)
  inn = applyBallResultToInnings(inn, { runs: 0, isWicket: false, shotAngleDeg: 10, shotDistanceM: 8 });
  inn = applyBallResultToInnings(inn, { runs: 0, isWicket: false });
  inn = applyBallResultToInnings(inn, { runs: 0, isWicket: false });
  inn = applyBallResultToInnings(inn, {
    runs: 0,
    isWicket: true,
    dismissalKind: 'caught',
    fielderPositionId: 'cover',
    shotAngleDeg: 45,
    shotDistanceM: 38,
  });
  inn = applyBallResultToInnings(inn, { runs: 0, isWicket: true, dismissalKind: 'bowled' });
  inn = applyBallResultToInnings(inn, {
    runs: 0,
    isWicket: true,
    dismissalKind: 'stumped',
    fielderPositionId: 'wk',
  });

  const bowler0 = inn.bowlers[0];
  assert.equal(bowler0.legalBalls, 6);
  assert.equal(bowler0.maidens, 1);
  assert.equal(bowler0.wickets, 3);
  assert.equal(bowler0.hatTricks, 1);
  assert.equal(bowler0.dotBalls, 3);
  assert.equal(inn.fallOfWickets.length, 3);

  // Check fielding credits: cover caught, wk stumped
  assert.equal(inn.fielding['T. Callaghan'].catches, 1);
  assert.equal(inn.fielding['C. Gallagher'].stumpings, 1);

  // Over 2: Extras breakdown + boundaries + run-out + dropped catch
  inn = applyBallResultToInnings(inn, { runs: 0, isWicket: false, isWide: true });
  inn = applyBallResultToInnings(inn, { runs: 4, isWicket: false, isNoBall: true, isBoundaryFour: true });
  inn = applyBallResultToInnings(inn, { runs: 2, isWicket: false, extraType: 'bye' });
  inn = applyBallResultToInnings(inn, { runs: 1, isWicket: false, extraType: 'leg_bye' });
  inn = applyBallResultToInnings(inn, { runs: 5, isWicket: false, extraType: 'penalty' });
  inn = applyBallResultToInnings(inn, {
    runs: 6,
    isWicket: false,
    isBoundarySix: true,
    shotAngleDeg: -35,
    shotDistanceM: 64,
    droppedCatchBy: 'B. Thornton',
  });
  inn = applyBallResultToInnings(inn, {
    runs: 1,
    isWicket: true,
    dismissalKind: 'run_out',
    fielderPositionId: 'point',
    isDirectHitRunOut: true,
  });

  assert.equal(getTotalExtras(inn.extras), 10);
  assert.equal(inn.extras.wides, 1);
  assert.equal(inn.extras.noBalls, 1);
  assert.equal(inn.extras.byes, 2);
  assert.equal(inn.extras.legByes, 1);
  assert.equal(inn.extras.penaltyRuns, 5);
  assert.equal(inn.fielding['B. Thornton'].droppedCatches, 1);
  assert.equal(inn.fielding['J. Whitaker'].directHitRunOuts, 1);

  // Partnerships + charts
  const firstPship = getFirstWicketPartnership(inn.partnerships);
  assert.ok(firstPship !== null && firstPship.isFirstWicket);
  const bestPship = getHighestPartnership(inn.partnerships);
  assert.ok(bestPship !== null && bestPship.runs >= 10);

  const adv = computeAdvancedPercentages(inn);
  assert.equal(adv.totalBoundaries, 2);
  assert.equal(inn.wagonWheel.length, 3);
  assert.equal(inn.overSummaries.length, 1);

  const phases = computePhaseSplit(inn);
  assert.ok(phases.powerplay.runs >= 10);
  assert.equal(phases.powerplay.wickets, 4);
});

test('career statistics accumulate multi-match batting milestones and bowling hauls accurately', () => {
  let inn1 = createInitialInnings('ind', 'aus', 20);
  // Over 1 (6 balls): A. Deshmukh hits 6x6 = 36; end of over rotates strike to K. Kulkarni
  for (let i = 0; i < 6; i++) {
    inn1 = applyBallResultToInnings(inn1, { runs: 6, isWicket: false, isBoundarySix: true });
  }
  // Over 2 ball 1: K. Kulkarni takes 1 -> back to A. Deshmukh
  inn1 = applyBallResultToInnings(inn1, { runs: 1, isWicket: false });
  // A. Deshmukh hits 6+6+4+1 = 17 (total 53*), rotates to K. Kulkarni
  inn1 = applyBallResultToInnings(inn1, { runs: 6, isWicket: false, isBoundarySix: true });
  inn1 = applyBallResultToInnings(inn1, { runs: 6, isWicket: false, isBoundarySix: true });
  inn1 = applyBallResultToInnings(inn1, { runs: 4, isWicket: false, isBoundaryFour: true });
  inn1 = applyBallResultToInnings(inn1, { runs: 1, isWicket: false });
  // K. Kulkarni hits 5x6 = 30 (total 31) across over 2/3, note over 2 ends after 6th ball rotating strike
  inn1 = applyBallResultToInnings(inn1, { runs: 6, isWicket: false, isBoundarySix: true }); // Over 2 ball 6 -> K. Kulkarni 7; end of over rotates to A. Deshmukh
  inn1 = applyBallResultToInnings(inn1, { runs: 1, isWicket: false }); // Over 3 ball 1 -> A. Deshmukh 54*, back to K. Kulkarni
  for (let i = 0; i < 4; i++) {
    inn1 = applyBallResultToInnings(inn1, { runs: 6, isWicket: false, isBoundarySix: true }); // Over 3 balls 2-5 -> K. Kulkarni 31
  }
  inn1 = applyBallResultToInnings(inn1, { runs: 0, isWicket: true, dismissalKind: 'bowled' }); // Over 3 ball 6 -> K. Kulkarni out 31; end of over rotates A. Deshmukh to strike
  inn1 = applyBallResultToInnings(inn1, { runs: 1, isWicket: false }); // Over 4 ball 1 -> A. Deshmukh 55*, rotates to R. Nair
  inn1 = applyBallResultToInnings(inn1, { runs: 0, isWicket: true, dismissalKind: 'bowled' }); // Over 4 ball 2 -> R. Nair out 0 (duck)

  let career = commitMatchToCareer({}, [inn1]);

  const openerKey = makeCareerKey('ind', 'A. Deshmukh');
  assert.equal(career[openerKey].runs, 55);
  assert.equal(career[openerKey].fifties, 1);
  assert.equal(career[openerKey].notOuts, 1);
  assert.equal(career[openerKey].highestNotOut, true);
  assert.equal(computeBattingAverage(career[openerKey].runs, career[openerKey].battingInnings, career[openerKey].notOuts), '55.00*');

  const partnerKey = makeCareerKey('ind', 'K. Kulkarni');
  assert.equal(career[partnerKey].runs, 31);
  assert.equal(career[partnerKey].thirties, 1);

  const slot3Key = makeCareerKey('ind', 'R. Nair');
  assert.equal(career[slot3Key].ducks, 1);

  // Match 2: Bowler 0 (S. Vance) takes 5 wickets in Over 1, then A. Deshmukh retains strike to hit 106*
  let inn2 = createInitialInnings('ind', 'aus', 20);
  // 5 wickets in Over 1 (5 balls by S. Vance, dismissing slots 2, 3, 4, 5, 6 while A. Deshmukh stays non-striker)
  inn2 = applyBallResultToInnings(inn2, { runs: 1, isWicket: false }); // A. Deshmukh 1*, rotate to slot 2
  for (let i = 0; i < 5; i++) {
    inn2 = applyBallResultToInnings(inn2, { runs: 0, isWicket: true, dismissalKind: 'bowled' });
  }
  // End of Over 1 rotates A. Deshmukh to strike; 5x6 + 1 per over keeps A. Deshmukh on strike
  for (let ov = 0; ov < 3; ov++) {
    for (let i = 0; i < 5; i++) {
      inn2 = applyBallResultToInnings(inn2, { runs: 6, isWicket: false, isBoundarySix: true });
    }
    inn2 = applyBallResultToInnings(inn2, { runs: 1, isWicket: false });
  }
  inn2 = applyBallResultToInnings(inn2, { runs: 6, isWicket: false, isBoundarySix: true });
  inn2 = applyBallResultToInnings(inn2, { runs: 6, isWicket: false, isBoundarySix: true });

  career = commitMatchToCareer(career, [inn2]);
  assert.equal(career[openerKey].matches, 2);
  assert.equal(career[openerKey].hundreds, 1);
  assert.equal(career[openerKey].highestScore, 106);

  const ausBowlerKey = makeCareerKey('aus', 'S. Vance');
  assert.equal(career[ausBowlerKey].fiveWicketHauls, 1);
  assert.equal(formatBestBowling(career[ausBowlerKey].bestBowlingWickets, career[ausBowlerKey].bestBowlingRuns), '5/13');
  assert.ok(Number(computeBowlingAverage(career[ausBowlerKey].runsConceded, career[ausBowlerKey].wickets)) >= 0);
  assert.ok(Number(computeBowlingStrikeRate(career[ausBowlerKey].bowlingLegalBalls, career[ausBowlerKey].wickets)) > 0);
});

import {
  STADIUMS,
  createVictoryCelebration,
  detectCelebrationEvent,
  getStadiumById,
} from './stadiums';

test('stadium configs cover 4 distinct venues and celebration detector handles all match & milestone moments', () => {
  assert.equal(STADIUMS.length, 4);
  const times = new Set(STADIUMS.map((s) => s.timeOfDay));
  assert.deepEqual([...times].sort(), ['day', 'dusk', 'golden', 'night']);
  assert.equal(getStadiumById('floodlight').name, 'Mumbai Night Arena');
  assert.equal(getStadiumById('heritage').city, 'London');

  // Four, Six, and Wicket celebrations
  const base = createInitialInnings('ind', 'aus', 20);
  const afterFour = applyBallResultToInnings(base, { runs: 4, isWicket: false, isBoundaryFour: true });
  const fourCel = detectCelebrationEvent({
    prevInnings: base,
    nextInnings: afterFour,
    isBoundaryFour: true,
    isWicket: false,
  });
  assert.equal(fourCel?.type, 'four');
  assert.equal(fourCel?.actorRole, 'batter');

  const afterSix = applyBallResultToInnings(afterFour, { runs: 6, isWicket: false, isBoundarySix: true });
  const sixCel = detectCelebrationEvent({
    prevInnings: afterFour,
    nextInnings: afterSix,
    isBoundarySix: true,
    isWicket: false,
  });
  assert.equal(sixCel?.type, 'six');

  // Batter 50 & 100 milestones
  let inn = createInitialInnings('ind', 'aus', 20);
  for (let i = 0; i < 8; i++) {
    inn = applyBallResultToInnings(inn, { runs: 6, isWicket: false, isBoundarySix: true });
    if (inn.legalBalls % 6 === 0) {
      // Rotate strike back to slot 1
      inn = applyBallResultToInnings(inn, { runs: 1, isWicket: false });
    }
  }
  const beforeFifty = inn;
  const atFifty = applyBallResultToInnings(beforeFifty, { runs: 4, isWicket: false, isBoundaryFour: true });
  const fiftyCel = detectCelebrationEvent({
    prevInnings: beforeFifty,
    nextInnings: atFifty,
    isBoundaryFour: true,
    isWicket: false,
  });
  assert.equal(fiftyCel?.type, 'fifty');
  assert.equal(fiftyCel?.actorRole, 'batter');

  // Bowler Hat-trick celebration
  let bInn = createInitialInnings('ind', 'aus', 5);
  bInn = applyBallResultToInnings(bInn, { runs: 0, isWicket: true, dismissalKind: 'bowled' });
  bInn = applyBallResultToInnings(bInn, { runs: 0, isWicket: true, dismissalKind: 'caught' });
  const thirdWkt = applyBallResultToInnings(bInn, { runs: 0, isWicket: true, dismissalKind: 'bowled' });
  const hatCel = detectCelebrationEvent({
    prevInnings: bInn,
    nextInnings: thirdWkt,
    isWicket: true,
    dismissalBanner: 'BOWLED!',
  });
  assert.equal(hatCel?.type, 'hattrick');
  assert.equal(hatCel?.actorRole, 'bowler');

  const winCel = createVictoryCelebration('Mumbai Strikers Win!', 'Won by 6 wickets.', true);
  assert.equal(winCel.type, 'victory');
  assert.equal(winCel.title, 'CHAMPIONS!');
  assert.equal(winCel.actorRole, 'team');
});

import { CricketMatchController } from './matchController';

test('autoplay option automatically bats, bowls, records pitch history, and supports 2x simulation speed', () => {
  // 1. Autoplay batting mode (1x -> 2x)
  const batCtrl = new CricketMatchController();
  batCtrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    autoplay: true,
  });
  assert.equal(batCtrl.getSnapshot().autoplay, true);
  batCtrl.setAutoplaySpeed(2);
  assert.equal(batCtrl.getSnapshot().autoplaySpeed, 2);

  // Step ~8 seconds of simulation (at 2x speed = 16s game time -> multiple deliveries)
  for (let i = 0; i < 200; i++) {
    batCtrl.step(0.04);
  }
  const batSnap = batCtrl.getSnapshot();
  assert.ok(
    batSnap.innings.pitchHistory.length >= 1,
    `Expected Autoplay batting to complete at least 1 delivery, got ${batSnap.innings.pitchHistory.length}`,
  );

  // 2. Autoplay bowling mode: must automatically start run-up and complete deliveries
  const bowlCtrl = new CricketMatchController();
  bowlCtrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'bowling',
    autoplay: true,
  });
  for (let i = 0; i < 200; i++) {
    bowlCtrl.step(0.04);
  }
  const bowlSnap = bowlCtrl.getSnapshot();
  assert.ok(
    bowlSnap.innings.pitchHistory.length >= 1,
    `Expected Autoplay bowling to complete at least 1 delivery, got ${bowlSnap.innings.pitchHistory.length}`,
  );

  // Toggling Autoplay off restores manual control
  bowlCtrl.toggleAutoplay();
  assert.equal(bowlCtrl.getSnapshot().autoplay, false);
});

import {
  buildWeatherState,
  createInitialWeatherState,
  evaluateWeatherTransition,
  resumeFromRainDelay,
} from './weather';

test('dynamic weather system shifts between sunshine, clouds, drizzle, and rain delays while modifying swing, bounce, and visibility', () => {
  // 1. Initial weather probabilities & fixed presets
  const sunInit = createInitialWeatherState('championship', 'dynamic', () => 0.1);
  assert.equal(sunInit.condition, 'sunshine');
  assert.equal(sunInit.swingMultiplier, 1.0);
  assert.equal(sunInit.visibilityFactor, 1.0);

  const cloudInit = createInitialWeatherState('heritage', 'dynamic', () => 0.6);
  assert.equal(cloudInit.condition, 'clouds');
  assert.ok(cloudInit.swingMultiplier > 1.25);
  assert.ok(cloudInit.visibilityFactor < 0.85);

  const drizzleFixed = createInitialWeatherState('floodlight', 'light_rain');
  assert.equal(drizzleFixed.condition, 'light_rain');
  assert.ok(drizzleFixed.rainIntensity > 0.3);
  assert.ok(drizzleFixed.bounceMultiplier < 0.95);

  // 2. Dynamic transitions trigger rain delay and resume with damp pitch
  const cloudsState = buildWeatherState('clouds', 'dynamic', { nextShiftBall: 3 });
  const noShiftYet = evaluateWeatherTransition(cloudsState, 2, 'heritage', () => 0.99);
  assert.equal(noShiftYet.changed, false);

  const delayRes = evaluateWeatherTransition(cloudsState, 3, 'heritage', () => 0.98);
  assert.equal(delayRes.triggeredRainDelay, true);
  assert.equal(delayRes.weather.condition, 'rain_delay');
  assert.equal(delayRes.weather.rainDelaysCount, 1);
  assert.ok(delayRes.weather.visibilityFactor < 0.45);

  const resumed = resumeFromRainDelay(delayRes.weather, 3, () => 0.2);
  assert.equal(resumed.condition, 'light_rain');
  assert.equal(resumed.rainDelayRemainingSec, 0);
  assert.equal(resumed.rainDelaysCount, 1);

  // 3. Physics: overcast swing & damp lower bounce visibly diverge from sunny firm conditions
  const sunnyBall = createDeliveryState({
    type: 'outswing',
    targetX: -0.1,
    targetZ: 5.0,
    paceKmh: 135,
    swingAccel: 3.1 * sunInit.swingMultiplier,
    spinImpulseX: 0.4,
    releaseX: 0.42,
  });
  const drizzleBall = createDeliveryState({
    type: 'outswing',
    targetX: -0.1,
    targetZ: 5.0,
    paceKmh: 135,
    swingAccel: 3.1 * drizzleFixed.swingMultiplier,
    spinImpulseX: 0.4,
    releaseX: 0.42,
  });

  let sunnyPeakAfterBounce = 0;
  let drizzlePeakAfterBounce = 0;
  let sunnyBounced = false;
  let drizzleBounced = false;

  for (let i = 0; i < 140; i++) {
    const sRes = stepBallPhysics(sunnyBall, 0.01, 0.25, sunInit.bounceMultiplier);
    if (sRes.bouncedOnPitch) sunnyBounced = true;
    if (sunnyBounced) sunnyPeakAfterBounce = Math.max(sunnyPeakAfterBounce, sunnyBall.pos.y);

    const dRes = stepBallPhysics(drizzleBall, 0.01, 0.25, drizzleFixed.bounceMultiplier);
    if (dRes.bouncedOnPitch) drizzleBounced = true;
    if (drizzleBounced) drizzlePeakAfterBounce = Math.max(drizzlePeakAfterBounce, drizzleBall.pos.y);
  }

  assert.ok(
    drizzleBall.swingAccel > sunnyBall.swingAccel * 1.35,
    'Drizzle must increase lateral swing acceleration significantly',
  );
  assert.ok(
    sunnyPeakAfterBounce > drizzlePeakAfterBounce,
    `Sunny firm deck (${sunnyPeakAfterBounce.toFixed(3)}) must bounce higher than damp drizzle pitch (${drizzlePeakAfterBounce.toFixed(3)})`,
  );
});

import {
  PITCH_CONDITION_PRESETS,
  buildPitchConditionState,
  createInitialPitchCondition,
  evaluatePitchTransition,
} from './pitchCondition';

test('dynamic pitch condition evolves across match overs and alters ball bounce height and spin friction', () => {
  // 1. Initial stadium/weather pitch selection & dynamic progression Green Top -> Flat -> Dusty -> Cracked
  const greenStart = createInitialPitchCondition('heritage', 'sunshine', () => 0.1);
  assert.equal(greenStart.condition, 'green_top');
  assert.equal(greenStart.label, 'Green Top');
  assert.ok(greenStart.bounceMultiplier > 1.04);

  const toFlat = evaluatePitchTransition(buildPitchConditionState('green_top', { nextShiftBall: 3 }), {
    legalBalls: 3,
    oversLimit: 5,
    inningsNumber: 1,
    stadiumId: 'championship',
    weatherCondition: 'sunshine',
    rng: () => 0.72,
  });
  assert.equal(toFlat.changed, true);
  assert.equal(toFlat.pitchCondition.condition, 'flat');
  assert.ok(toFlat.banner?.includes('FLAT'));

  const toDusty = evaluatePitchTransition(buildPitchConditionState('flat', { nextShiftBall: 6 }), {
    legalBalls: 6,
    oversLimit: 5,
    inningsNumber: 2,
    stadiumId: 'floodlight',
    weatherCondition: 'sunshine',
    rng: () => 0.72,
  });
  assert.equal(toDusty.changed, true);
  assert.equal(toDusty.pitchCondition.condition, 'dusty');
  assert.ok(toDusty.pitchCondition.spinFrictionMultiplier > 1.35);

  const toCracked = evaluatePitchTransition(buildPitchConditionState('dusty', { nextShiftBall: 12 }), {
    legalBalls: 12,
    oversLimit: 5,
    inningsNumber: 2,
    stadiumId: 'floodlight',
    weatherCondition: 'sunshine',
    rng: () => 0.85,
  });
  assert.equal(toCracked.changed, true);
  assert.equal(toCracked.pitchCondition.condition, 'cracked');

  // 2. Physics comparison: Green Top bounces higher, Dusty/Cracked grips spin much sharper laterally
  const greenPreset = PITCH_CONDITION_PRESETS.green_top;
  const dustyPreset = PITCH_CONDITION_PRESETS.dusty;

  const greenSpinBall = createDeliveryState({
    type: 'offspin',
    targetX: 0.3,
    targetZ: 5.2,
    paceKmh: 88,
    swingAccel: 0.4,
    spinImpulseX: -3.6,
    releaseX: 0.42,
  });
  const dustySpinBall = createDeliveryState({
    type: 'offspin',
    targetX: 0.3,
    targetZ: 5.2,
    paceKmh: 88,
    swingAccel: 0.4,
    spinImpulseX: -3.6,
    releaseX: 0.42,
  });

  let greenPeak = 0;
  let dustyPeak = 0;
  let greenBounced = false;
  let dustyBounced = false;

  for (let i = 0; i < 160; i++) {
    const gRes = stepBallPhysics(
      greenSpinBall,
      0.01,
      greenPreset.pitchWear,
      greenPreset.bounceMultiplier,
      greenPreset.spinFrictionMultiplier,
    );
    if (gRes.bouncedOnPitch) greenBounced = true;
    if (greenBounced) greenPeak = Math.max(greenPeak, greenSpinBall.pos.y);

    const dRes = stepBallPhysics(
      dustySpinBall,
      0.01,
      dustyPreset.pitchWear,
      dustyPreset.bounceMultiplier,
      dustyPreset.spinFrictionMultiplier,
    );
    if (dRes.bouncedOnPitch) dustyBounced = true;
    if (dustyBounced) dustyPeak = Math.max(dustyPeak, dustySpinBall.pos.y);
  }

  assert.ok(
    greenPeak > dustyPeak,
    `Green Top (${greenPeak.toFixed(3)}m) must bounce higher than Dusty (${dustyPeak.toFixed(3)}m)`,
  );
  assert.ok(
    dustySpinBall.pos.x < greenSpinBall.pos.x - 0.35,
    `Dusty spin friction must turn off-spin sharply further leg-side (dusty x=${dustySpinBall.pos.x.toFixed(3)} vs green x=${greenSpinBall.pos.x.toFixed(3)})`,
  );

  // 3. Controller exposes pitchCondition cleanly in snapshot
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
  });
  const snap = ctrl.getSnapshot();
  assert.ok(['green_top', 'flat', 'dusty', 'cracked'].includes(snap.pitchCondition.condition));
  assert.ok(snap.pitchCondition.label.length > 0);
});

import {
  APPEAL_DURATION_SEC,
  DECISION_HOLD_SEC,
  createInitialUmpireState,
  evaluateAppealContext,
  startUmpireAppeal,
  stepUmpireTimers,
} from './umpire';

test('umpire appeal sequence triggers on close deliveries and signals random Out or Not Out decisions', () => {
  // 1. Appeal context triggers for plumb LBW and caught-behind, skips wides/no-balls
  const lbwCheck = evaluateAppealContext({
    ballX: 0.1,
    ballY: 0.55,
    hasBouncedOnPitch: true,
    isWide: false,
    isNoBall: false,
    rng: () => 0.2,
  });
  assert.equal(lbwCheck.shouldAppeal, true);
  assert.equal(lbwCheck.reason, 'lbw');
  assert.ok(lbwCheck.outProbability > 0.5);

  const wideSkip = evaluateAppealContext({
    ballX: 1.05,
    ballY: 0.5,
    hasBouncedOnPitch: true,
    isWide: true,
    isNoBall: false,
    rng: () => 0.0,
  });
  assert.equal(wideSkip.shouldAppeal, false);

  // 2. Brief appeal sequence holds 'appealing' state then randomly resolves 'out' or 'not_out'
  let ump = createInitialUmpireState();
  ump = startUmpireAppeal(ump, 'lbw', 0.6);
  assert.equal(ump.signal, 'appealing');
  assert.equal(ump.appealStage, 'appealing');
  assert.equal(ump.decision, null);

  // Midway through appeal sequence: still appealing
  const midStep = stepUmpireTimers(ump, APPEAL_DURATION_SEC * 0.5, () => 0.1);
  assert.equal(midStep.decisionTriggered, null);
  assert.equal(midStep.umpire.signal, 'appealing');

  // Completion with roll < outProbability -> OUT
  const outStep = stepUmpireTimers(midStep.umpire, APPEAL_DURATION_SEC * 0.6, () => 0.25);
  assert.equal(outStep.decisionTriggered, 'out');
  assert.equal(outStep.umpire.signal, 'out');
  assert.equal(outStep.umpire.outsGiven, 1);

  // Signal clears back to idle after DECISION_HOLD_SEC
  const resetStep = stepUmpireTimers(outStep.umpire, DECISION_HOLD_SEC + 0.1);
  assert.equal(resetStep.umpire.signal, 'idle');

  // Same appeal with roll >= outProbability -> NOT OUT
  const notOutAppeal = startUmpireAppeal(resetStep.umpire, 'caught_behind', 0.35);
  const notOutStep = stepUmpireTimers(notOutAppeal, APPEAL_DURATION_SEC + 0.05, () => 0.85);
  assert.equal(notOutStep.decisionTriggered, 'not_out');
  assert.equal(notOutStep.umpire.signal, 'not_out');
  assert.equal(notOutStep.umpire.notOutsGiven, 1);

  // 3. End-to-end controller runs an appeal sequence cleanly via Autoplay
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 5,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'bowling',
    autoplay: true,
  });
  ctrl.setAutoplaySpeed(2);

  let sawAppeal = false;
  for (let i = 0; i < 650; i++) {
    ctrl.step(0.04);
    if (ctrl.phase === 'umpire_appeal' || ctrl.umpire.appealsTotal > 0) {
      sawAppeal = true;
    }
    if (ctrl.umpire.outsGiven + ctrl.umpire.notOutsGiven > 0 && ctrl.phase !== 'umpire_appeal') {
      break;
    }
  }
  const snap = ctrl.getSnapshot();
  assert.ok(
    sawAppeal || snap.innings.legalBalls >= 1,
    'Controller should smoothly step deliveries and resolve appeals when triggered',
  );
  if (snap.umpire.appealsTotal > 0) {
    assert.equal(snap.umpire.outsGiven + snap.umpire.notOutsGiven, snap.umpire.appealsTotal);
  }
});

import {
  buildMatchPlayerDatabase,
  makePlayerId,
  queryMatchPlayerDatabase,
} from './playerDatabase';

test('Player Database aggregates batsman strike rates, boundaries, bowler economy, and filters cleanly', () => {
  let inn1 = createInitialInnings(TEAMS[0].id, TEAMS[1].id, 5);
  // Ball 1: Six
  inn1 = applyBallResultToInnings(inn1, {
    runs: 6,
    isWicket: false,
    isBoundarySix: true,
    isNoBall: false,
    pitchX: 0.1,
    pitchZ: 5.0,
    deliveryType: 'fast',
    speedKmh: 138,
    targetRuns: null,
  });
  // Ball 2: Four
  inn1 = applyBallResultToInnings(inn1, {
    runs: 4,
    isWicket: false,
    isBoundaryFour: true,
    isNoBall: false,
    pitchX: 0.2,
    pitchZ: 4.5,
    deliveryType: 'fast',
    speedKmh: 136,
    targetRuns: null,
  });
  // Ball 3: Dot
  inn1 = applyBallResultToInnings(inn1, {
    runs: 0,
    isWicket: false,
    isNoBall: false,
    pitchX: 0.05,
    pitchZ: 5.2,
    deliveryType: 'fast',
    speedKmh: 140,
    targetRuns: null,
  });
  // Ball 4: Wicket (Bowled)
  inn1 = applyBallResultToInnings(inn1, {
    runs: 0,
    isWicket: true,
    dismissalKind: 'bowled',
    isNoBall: false,
    pitchX: 0.0,
    pitchZ: 5.4,
    deliveryType: 'yorker',
    speedKmh: 142,
    targetRuns: null,
  });

  // 2nd innings batting by Team 1
  let inn2 = createInitialInnings(TEAMS[1].id, TEAMS[0].id, 5);
  inn2 = applyBallResultToInnings(inn2, {
    runs: 4,
    isWicket: false,
    isBoundaryFour: true,
    isNoBall: false,
    pitchX: 0.15,
    pitchZ: 4.8,
    deliveryType: 'outswing',
    speedKmh: 134,
    targetRuns: 11,
  });

  const db = buildMatchPlayerDatabase({ firstInnings: inn1, innings: inn2 });
  assert.equal(db.records.length, 22, 'Database must catalog all 22 players across both match squads');

  const strikerName = inn1.batters[0].playerName;
  const strikerRec = db.byId[makePlayerId(TEAMS[0].id, strikerName)];
  assert.ok(strikerRec);
  assert.equal(strikerRec.batting.runs, 10);
  assert.equal(strikerRec.batting.balls, 4);
  assert.equal(strikerRec.batting.fours, 1);
  assert.equal(strikerRec.batting.sixes, 1);
  assert.equal(strikerRec.batting.boundaries, 2);
  assert.equal(strikerRec.batting.dotBalls, 1);
  assert.equal(strikerRec.batting.strikeRateText, '250.0');
  assert.equal(strikerRec.batting.isOut, true);

  const bowlerName = inn1.bowlers[0].playerName;
  const bowlerRec = db.byId[makePlayerId(TEAMS[1].id, bowlerName)];
  assert.ok(bowlerRec);
  assert.equal(bowlerRec.bowling.didBowl, true);
  assert.equal(bowlerRec.bowling.dotBalls, 1);
  assert.equal(bowlerRec.bowling.oversText, '0.4');
  assert.equal(bowlerRec.bowling.runsConceded, 10);
  assert.equal(bowlerRec.bowling.wickets, 1);
  assert.equal(bowlerRec.bowling.foursConceded, 1);
  assert.equal(bowlerRec.bowling.sixesConceded, 1);
  assert.equal(bowlerRec.bowling.boundariesConceded, 2);
  assert.equal(bowlerRec.bowling.economyText, '15.00');

  // Verify Match Leaders
  assert.equal(db.leaders.topScorer?.playerName, strikerName);
  assert.equal(db.leaders.mostBoundaries?.playerName, strikerName);
  assert.equal(db.leaders.topWicketTaker?.playerName, bowlerName);

  // Verify Query Filtering & Sorting
  const activeOnly = queryMatchPlayerDatabase(db, { roleFilter: 'active', sortBy: 'boundaries' });
  assert.ok(activeOnly.length >= 3);
  assert.equal(activeOnly[0].playerName, strikerName);

  const team2Bowlers = queryMatchPlayerDatabase(db, {
    teamId: TEAMS[1].id,
    roleFilter: 'bowlers',
    sortBy: 'wickets',
  });
  assert.ok(team2Bowlers.every((p) => p.teamId === TEAMS[1].id));
  assert.equal(team2Bowlers[0].playerName, bowlerName);

  const searchRes = queryMatchPlayerDatabase(db, { search: bowlerName });
  assert.ok(searchRes.some((p) => p.playerName === bowlerName));
});

test('CricketMatchController keeps live playerDatabase synchronized on deliveries and wickets', () => {
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    autoplay: false,
  });

  const initialDb = ctrl.getSnapshot().playerDatabase;
  assert.equal(initialDb.records.length, 22);

  // Score a boundary 4
  (ctrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
    runs: 4,
    isWicket: false,
    isBoundaryFour: true,
    banner: 'FOUR!',
  });

  let snap = ctrl.getSnapshot();
  const openerId = makePlayerId(TEAMS[0].id, snap.innings.batters[0].playerName);
  const openingBowlerId = makePlayerId(TEAMS[1].id, snap.innings.bowlers[0].playerName);

  assert.equal(snap.playerDatabase.byId[openerId].batting.runs, 4);
  assert.equal(snap.playerDatabase.byId[openerId].batting.boundaries, 1);
  assert.equal(snap.playerDatabase.byId[openerId].batting.strikeRateText, '400.0');
  assert.equal(snap.playerDatabase.byId[openingBowlerId].bowling.foursConceded, 1);
  assert.equal(snap.playerDatabase.byId[openingBowlerId].bowling.economyText, '24.00');

  // Trigger an OUT LBW appeal -> playerDatabase updates bowler wickets and batter dismissal
  (ctrl as unknown as { beginUmpireAppeal: Function }).beginUmpireAppeal('lbw', 1.0, {
    reason: 'lbw',
    notOutRuns: 0,
  });
  ctrl.umpire = { ...ctrl.umpire, outProbability: 1.0 };

  for (let i = 0; i < 40; i++) {
    ctrl.step(0.05);
    if (ctrl.phase === 'dead_ball') break;
  }
  snap = ctrl.getSnapshot();
  assert.equal(snap.playerDatabase.byId[openingBowlerId].bowling.wickets, 1);
  assert.equal(snap.playerDatabase.byId[openerId].batting.isOut, true);
});

import {
  buildHighlightsFromBallEvent,
  filterHighlights,
} from './highlights';

test('manual opponent selection applies cleanly to Quick Match and Tournament Round 1', () => {
  const playerTeam = TEAMS[2];
  const chosenOpponent = TEAMS[5];

  // 1. Tournament bracket uses preferredOpponentId in Match 1 with zero duplicate teams
  const tourney = createTournamentState(playerTeam.id, 'knockout4', chosenOpponent.id);
  assert.equal(tourney.matches[0].teamAId, playerTeam.id);
  assert.equal(tourney.matches[0].teamBId, chosenOpponent.id);
  const participating = [
    tourney.matches[0].teamAId,
    tourney.matches[0].teamBId,
    tourney.matches[1].teamAId,
    tourney.matches[1].teamBId,
  ];
  assert.equal(new Set(participating).size, 4, 'All 4 semi-final teams must be distinct');

  const ctrl = new CricketMatchController();
  ctrl.startTournament(playerTeam.id, 2, 'knockout4', 'championship', false, 'sunshine', chosenOpponent.id);
  const tSnap = ctrl.getSnapshot();
  assert.equal(tSnap.battingTeam.id, playerTeam.id);
  assert.equal(tSnap.bowlingTeam.id, chosenOpponent.id);
});

test('Match Highlights capture wickets, milestones, and boundaries with category filtering', () => {
  // 1. Pure highlight extraction for 50 milestone, wicket, six, and category filtering
  let prev = createInitialInnings(TEAMS[0].id, TEAMS[1].id, 10);
  prev = {
    ...prev,
    batters: prev.batters.map((b, i) => (i === 0 ? { ...b, didBat: true, runs: 46, balls: 24, fours: 5 } : b)),
  };
  const nextFifty = applyBallResultToInnings(prev, {
    runs: 6,
    isWicket: false,
    isBoundarySix: true,
    isNoBall: false,
    pitchX: 0.1,
    pitchZ: 5.2,
    deliveryType: 'fast',
    speedKmh: 138,
    targetRuns: null,
  });

  const fiftyHighlights = buildHighlightsFromBallEvent({
    inningsNumber: 1,
    prevInnings: prev,
    nextInnings: nextFifty,
    runsScored: 6,
    isWicket: false,
    isBoundarySix: true,
    deliveryType: 'fast',
    speedKmh: 138,
    shotDistanceM: 82,
    shotAngleDeg: -35,
    pitchPoint: { x: 0.1, y: 0.036, z: 5.2 },
    impactPoint: { x: 0.05, y: 0.55, z: 9.15 },
    createdAtBallIndex: 25,
  });
  assert.equal(fiftyHighlights.length, 1);
  assert.equal(fiftyHighlights[0].category, 'milestone');
  assert.ok(fiftyHighlights[0].title.includes('Half-Century'));

  // 2. Controller records boundary + wicket highlights and supports category filtering
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[3].id,
    initialRole: 'batting',
    autoplay: false,
  });

  (ctrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
    runs: 6,
    isWicket: false,
    isBoundarySix: true,
    banner: 'MAXIMUM SIX!',
  });

  let snap = ctrl.getSnapshot();
  assert.equal(snap.highlights.length, 1);
  assert.equal(snap.highlights[0].category, 'six');
  assert.equal(filterHighlights(snap.highlights, 'boundary').length, 1);
  assert.equal(filterHighlights(snap.highlights, 'wicket').length, 0);

  // Trigger OUT LBW appeal -> adds wicket highlight
  (ctrl as unknown as { beginUmpireAppeal: Function }).beginUmpireAppeal('lbw', 1.0, {
    reason: 'lbw',
    notOutRuns: 0,
  });
  ctrl.umpire = { ...ctrl.umpire, outProbability: 1.0 };

  for (let i = 0; i < 40; i++) {
    ctrl.step(0.05);
    if (ctrl.phase === 'dead_ball') break;
  }
  snap = ctrl.getSnapshot();
  assert.equal(snap.highlights.filter((h) => h.isWicket).length, 1);
  assert.equal(filterHighlights(snap.highlights, 'wicket').length, 1);
  assert.equal(filterHighlights(snap.highlights, 'all').length, 2);
});

test('Match Report gates on match completion, logs rain turning events, and selects Player of the Match', () => {
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 1,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    weatherSelection: 'light_rain',
    autoplay: false,
  });

  // 1. Live match -> Report stays in pending state
  let report = buildMatchReport(ctrl.getSnapshot());
  assert.equal(report.isMatchComplete, false);
  assert.equal(report.narrativeParagraphs.length, 0);

  // 2. Simulate 1st innings explosive over
  const resolveDeadBall = (ctrl as unknown as { resolveDeadBall: Function }).resolveDeadBall.bind(ctrl);
  for (let b = 0; b < 5; b++) {
    resolveDeadBall({
      runs: b === 0 ? 6 : 4,
      isWicket: false,
      isBoundarySix: b === 0,
      isBoundaryFour: b !== 0,
      banner: b === 0 ? 'MAXIMUM SIX!' : 'CRACKING FOUR!',
    });
  }

  // Complete 1st innings on ball 6
  resolveDeadBall({
    runs: 2,
    isWicket: false,
    banner: '2 RUNS',
  });
  assert.equal(ctrl.phase, 'innings_break');

  // Still pending during innings break
  report = buildMatchReport(ctrl.getSnapshot());
  assert.equal(report.isMatchComplete, false);

  // Move to 2nd innings and record a rain delay turning event
  ctrl.beginSecondInnings();
  ctrl.turningEvents.push({
    id: 'turn-rain-2-2-1',
    type: 'rain_delay',
    inningsNumber: 2,
    overBallText: '0.2',
    teamScoreText: `${TEAMS[1].shortName} 2/1`,
    title: 'Rain Delay · Covers On',
    detail: 'Showers halted play at 0.2 ov as swing boosted.',
  });
  ctrl.weather = { ...ctrl.weather, rainDelaysCount: 1 };

  // Bowl out / restrict opponent across 6 legal balls so player's team wins comfortably
  for (let b = 0; b < 6; b++) {
    resolveDeadBall({
      runs: b < 2 ? 0 : 1,
      isWicket: b === 1,
      dismissalKind: b === 1 ? 'bowled' : undefined,
      banner: b === 1 ? 'BOWLED!' : '1 RUN',
    });
  }

  const finalSnap = ctrl.getSnapshot();
  assert.equal(finalSnap.screen, 'gameover');

  report = buildMatchReport(finalSnap);
  assert.equal(report.isMatchComplete, true);
  assert.equal(report.narrativeParagraphs.length, 3);
  assert.ok(report.headline.includes(TEAMS[0].name));
  assert.ok(report.playerOfTheMatch !== null);
  assert.equal(report.playerOfTheMatch!.teamId, TEAMS[0].id);
  assert.ok(report.topBatters.length >= 1);
  assert.ok(report.topBowlers.length >= 1);
  assert.ok(report.turningPoints.some((tp) => tp.category === 'rain'));
  assert.ok(report.turningPoints.some((tp) => tp.category === 'momentum'));
  assert.ok(report.narrativeParagraphs.join(' ').includes('rain'));
});

import {
  DELIVERY_PRESETS,
  predictDeliveryTrajectory,
} from './physics';
import {
  COMMON_FIELDING_SPOTS,
  DEFAULT_GAMEPLAY_SETTINGS,
  FIELD_MAP_PRESETS,
  FIELD_PRESET_LAYOUTS,
  applyMatchToCareerPro,
  buildSpokenCommentaryLine,
  classifyFieldPositionName,
  computeDlsRevisedTarget,
  computePlayerAthleticStats,
  countFieldersOutsideCircle,
  createDefaultCareerPro,
  createDefaultTeamCustomization,
  deriveSkillRatingFromStats,
  deriveSpeedScaleFromStats,
  generateFieldersForPreset,
  getEffectiveTeamRoster,
  getEffectiveTeams,
  hydrateFieldersWithTeamRoster,
  localizeBanner,
  mirrorFieldPositionsOffLeg,
  performCoinToss,
  trainCareerPro,
} from './cricketSystems';
import { cricketAudio } from '../audio/cricketAudio';

test('coin toss, DLS target recalculation, and tactical powerplay field compliance work deterministically', () => {
  const wonToss = performCoinToss('heads', 'India', 'Australia', 'flat', 0.2);
  assert.equal(wonToss.coinResult, 'heads');
  assert.equal(wonToss.winner, 'player');
  assert.equal(wonToss.completed, false);

  const lostToss = performCoinToss('heads', 'India', 'Australia', 'green_top', 0.8);
  assert.equal(lostToss.coinResult, 'tails');
  assert.equal(lostToss.winner, 'opponent');
  assert.equal(lostToss.decision, 'bowling');
  assert.equal(lostToss.completed, true);

  const dls = computeDlsRevisedTarget({
    firstInningsRuns: 180,
    originalOvers: 20,
    revisedOvers: 12,
    wicketsLostInChase: 2,
    oversBowledInChase: 4,
  });
  assert.ok(dls.revisedTarget < 181 && dls.revisedTarget > 80);
  assert.ok(dls.parScore > 0);

  const ppField = generateFieldersForPreset('defensive', true);
  assert.ok(countFieldersOutsideCircle(ppField) <= 2, 'Powerplay must enforce max 2 fielders outside ring');
  const deathField = generateFieldersForPreset('death', false);
  assert.ok(countFieldersOutsideCircle(deathField) >= 4, 'Death field outside powerplay allows deep boundary riders');
});

test('all 16 delivery presets, trajectory predictor, specialty shot styles, and powerScale behave accurately', () => {
  const keys = Object.keys(DELIVERY_PRESETS) as Array<keyof typeof DELIVERY_PRESETS>;
  assert.equal(keys.length, 16);

  const trajectory = predictDeliveryTrajectory({
    type: 'reverse_swing',
    targetX: 0.25,
    targetZ: 6.4,
    paceKmh: 145,
    swingAccel: -4.4,
    spinImpulseX: -0.4,
    releaseX: 0.38,
  });
  assert.ok(trajectory.length >= 10);

  const mkBall = () => {
    const b = createDeliveryState({
      type: 'fast',
      targetX: 0.08,
      targetZ: 5.5,
      paceKmh: 136,
      swingAccel: 0,
      spinImpulseX: 0,
      releaseX: 0.15,
    });
    b.pos = { x: 0.08, y: 0.42, z: PITCH_CONSTANTS.batterHitZoneZ };
    return b;
  };

  const heliFullPower = evaluateBatBallImpact(
    mkBall(),
    {
      directionDeg: -44,
      lofted: true,
      footwork: 'front',
      timingOffsetSec: 0,
      shotStyle: 'helicopter',
      powerScale: 1.2,
    },
    0,
  );
  const defLowPower = evaluateBatBallImpact(
    mkBall(),
    {
      directionDeg: 4,
      lofted: false,
      footwork: 'front',
      timingOffsetSec: 0,
      shotStyle: 'defensive',
      powerScale: 0.65,
    },
    0,
  );

  assert.equal(heliFullPower.connected, true);
  assert.equal(defLowPower.connected, true);
  assert.ok(
    heliFullPower.exitSpeedMs > defLowPower.exitSpeedMs * 1.8,
    'Helicopter shot at max power must launch far faster than forward defence',
  );
});

test('Career Pro progression, Team customization merging, and multilingual commentary work cleanly', () => {
  let pro = { ...createDefaultCareerPro(), created: true, name: 'R. Verma' };
  const startBat = pro.battingSkill;
  pro = trainCareerPro(pro, 'batting');
  assert.equal(pro.battingSkill, startBat + 2);
  assert.equal(pro.trainingPoints, 3);

  for (let i = 0; i < 6; i++) {
    pro = applyMatchToCareerPro(pro, 45, 1);
  }
  assert.equal(pro.stage, 'International');
  assert.equal(pro.contractSalaryK, 850);

  const customTeam = createDefaultTeamCustomization(TEAMS[0].id);
  customTeam.name = 'Royal Challengers Pro';
  customTeam.shortName = 'RCP';
  const map = { [TEAMS[0].id]: customTeam };
  const merged = getEffectiveTeams(map).find((t) => t.id === TEAMS[0].id)!;
  assert.equal(merged.shortName, 'RCP');

  const roster = getEffectiveTeamRoster(TEAMS[0].id, map, pro, true);
  assert.equal(roster.batters[0], 'R. Verma');

  assert.ok(localizeBanner('six', 'hi', 'SIX!').includes('छक्का'));
  assert.ok(localizeBanner('four', 'es', 'FOUR!').includes('CUATRO'));
});

test('all 10 dismissal types, fielding saves/efficiency, Test declaration, Super Over, and Local 2P controller flows work', () => {
  let inn = createInitialInnings('ind', 'aus', 15);
  const extraDismissals = ['hit_wicket', 'caught_and_bowled', 'hit_twice', 'obstructing', 'timed_out'] as const;
  for (const kind of extraDismissals) {
    inn = applyBallResultToInnings(inn, {
      runs: 0,
      isWicket: true,
      dismissalKind: kind,
      fielderPositionId: 'cover',
      runSavingStopBy: 'J. Whitaker',
      boundarySaveBy: 'B. Thornton',
    });
  }
  assert.equal(inn.wickets, 5);
  assert.equal(inn.fallOfWickets.length, 5);
  assert.ok(inn.batters[0].minutesBatted !== undefined && inn.batters[0].minutesBatted >= 0);

  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'test',
    oversLimit: 15,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    enableToss: true,
    enableIntro: true,
  });
  assert.equal(ctrl.phase, 'toss');
  ctrl.skipToss();
  assert.equal(ctrl.phase, 'broadcast_intro');
  ctrl.dismissBroadcastIntro();
  assert.equal(ctrl.phase, 'pre_delivery');

  ctrl.declareTestInnings();
  assert.equal(ctrl.phase, 'innings_break');

  ctrl.startSuperOver();
  assert.equal(ctrl.superOverActive, true);
  assert.equal(ctrl.oversLimit, 1);

  ctrl.startNewMatch({
    mode: 'local2p',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    enableToss: false,
    enableIntro: false,
  });
  assert.equal(ctrl.local2pActivePlayer, 1);
  assert.ok(ctrl.local2pTurnLabel?.includes('P1'));
});

test('custom player names, bowling rotation flags, and hit_twice live trigger work cleanly', () => {
  const custom = createDefaultTeamCustomization(TEAMS[0].id);
  custom.playingXI[0].name = 'V. Kohli Custom';
  custom.playingXI[1].inBowlingRotation = true;
  const roster = getEffectiveTeamRoster(TEAMS[0].id, { [TEAMS[0].id]: custom });
  assert.equal(roster.batters[0], 'V. Kohli Custom');
  assert.ok(roster.bowlers.includes(custom.playingXI[1].name));

  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    enableToss: false,
    enableIntro: false,
  });
  ctrl.phase = 'ball_hit';
  ctrl.ball.active = true;
  ctrl.ball.age = 0.25;
  ctrl.ball.pos = { x: 0.1, y: 0.4, z: 9.2 };
  ctrl.triggerPrimaryAction();
  assert.equal(ctrl.phase, 'dead_ball');
  assert.equal(ctrl.innings.wickets, 1);
  assert.ok(ctrl.innings.fallOfWickets[0]?.dismissalText.includes('hit ball twice'));
});

test('fielder sprint acceleration, bounded dive slide, and automatic stand-up recovery work physically', () => {
  const fielders = createFielders();
  const cover = fielders.find((f) => f.id === 'cover');
  assert.ok(cover, 'Extra cover fielder should exist');

  // Fast ball slicing past cover at ~1.9m lateral offset triggers dive, burst, turf decay, and recovery
  const ball = createDeliveryState({
    type: 'fast',
    targetX: 0,
    targetZ: 5,
    paceKmh: 130,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0,
  });
  ball.pos = { x: cover.pos.x - 1.9, y: 0.45, z: cover.pos.z + 0.4 };
  ball.vel = { x: 14, y: 0, z: -16 };
  ball.hitByBat = true;
  ball.bounces = 1;
  ball.age = 0.05; // Too early to catch immediately (<0.22s), so dive triggers first

  // Initial step: fielder accelerates smoothly rather than snapping instantly, and triggers bounded dive
  stepFielders(fielders, ball, 0.02);
  assert.equal(cover.diving, true, 'Fielder should enter dive when fast ball passes close intercept window');
  assert.ok((cover.diveTimer ?? 0) > 0 && (cover.diveTimer ?? 0) <= 0.5, 'Dive timer should be bounded');
  const peakDiveSpeed = Math.hypot(cover.vel.x, cover.vel.z);
  assert.ok(peakDiveSpeed > 8.5, 'Dive lunge should produce burst velocity toward intercept path');

  // Move ball clear so fielder finishes the full 0.55s dive cycle without stopping early
  ball.pos = { x: 55, y: 0.1, z: -40 };
  ball.vel = { x: 0.1, y: 0, z: -0.1 };
  for (let i = 0; i < 28; i++) {
    stepFielders(fielders, ball, 0.02);
  }
  assert.equal(cover.diving, false, 'Fielder must recover cleanly from dive after diveTimer expires');
  assert.ok((cover.diveCooldown ?? 0) > 0, 'Dive cooldown should prevent instant re-diving');
});

test('fielder velocity interpolates smoothly across acceleration, braking, and blend-tree transitions without phase jitter', () => {
  const fielders = createFielders();
  const cover = fielders.find((f) => f.id === 'cover');
  assert.ok(cover);

  const ball = createDeliveryState({
    type: 'fast',
    targetX: 0,
    targetZ: 5,
    paceKmh: 130,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0,
  });
  ball.pos = { x: 35, y: 0.1, z: -32 };
  ball.vel = { x: 2.0, y: 0, z: -2.0 };
  ball.hitByBat = true;
  ball.bounces = 1;
  ball.age = 0.4;

  // Verify progressive startup acceleration rather than instant jump to 8.2 m/s
  const speeds: number[] = [];
  for (let i = 0; i < 20; i++) {
    stepFielders(fielders, ball, 0.02);
    speeds.push(Math.hypot(cover.vel.x, cover.vel.z));
  }
  assert.ok(speeds[0] > 0.2 && speeds[0] < 2.2, `First frame speed (${speeds[0]}) should ramp smoothly`);
  assert.ok(speeds[19] > speeds[5] && speeds[19] > 4.5, 'Speed should build monotonically into sprint');

  // Verify smooth exponential deceleration when ball becomes dead (no instant snap to 0)
  ball.active = false;
  stepFielders(fielders, ball, 0.02);
  const decelSpeed1 = Math.hypot(cover.vel.x, cover.vel.z);
  assert.ok(decelSpeed1 > 1.0 && decelSpeed1 < speeds[19] + 0.5, 'Deceleration should transition smoothly without snapping to 0');

  // Verify blend-tree locomotion weights sum to 1, gaitPhase advances continuously at high elapsed, and dive->recover->idle blends smoothly
  const anim = createFielderAnimState(cover.pos.x, cover.pos.z, 0);
  const pose = createFielderPoseAngles();
  let prevPhase = anim.gaitPhase;
  for (let i = 0; i < 15; i++) {
    cover.vel.x = 4.2 + i * 0.25;
    cover.vel.z = -3.0;
    stepFielderBlendTree(anim, pose, {
      fielder: cover,
      dt: 0.016,
      elapsed: 120 + i * 0.016,
      fielderIndex: 4,
      lookX: ball.pos.x,
      lookZ: ball.pos.z,
      ballX: ball.pos.x,
      isCelebrating: false,
      isAppealing: false,
    });
    const wTotal = anim.wIdle + anim.wJog + anim.wSprint;
    assert.ok(Math.abs(wTotal - 1) < 1e-4, 'Locomotion weights must normalize to 1');
    let phaseStep = anim.gaitPhase - prevPhase;
    if (phaseStep < 0) phaseStep += Math.PI * 2;
    assert.ok(phaseStep > 0.05 && phaseStep < 0.45, `Gait phase step (${phaseStep}) must remain continuous across speed changes`);
    prevPhase = anim.gaitPhase;
  }

  // Trigger dive -> recover -> idle pose blending check
  cover.diving = true;
  for (let i = 0; i < 8; i++) {
    stepFielderBlendTree(anim, pose, {
      fielder: cover,
      dt: 0.02,
      elapsed: 121 + i * 0.02,
      fielderIndex: 4,
      lookX: ball.pos.x,
      lookZ: ball.pos.z,
      ballX: ball.pos.x,
      isCelebrating: false,
      isAppealing: false,
    });
  }
  assert.ok(anim.wDive > 0.7 && pose.pelvisPitch < -0.7, 'Dive layer should blend into horizontal dive pose');

  cover.diving = false;
  cover.recoverTimer = 0.26;
  cover.vel.x = 0.8;
  cover.vel.z = -0.6;
  stepFielderBlendTree(anim, pose, {
    fielder: cover,
    dt: 0.04,
    elapsed: 121.2,
    fielderIndex: 4,
    lookX: ball.pos.x,
    lookZ: ball.pos.z,
    ballX: ball.pos.x,
    isCelebrating: false,
    isAppealing: false,
  });
  assert.ok(anim.wRecover > 0.3 && anim.wDive < 0.9, 'Recovery layer should smoothly cross-fade out of dive');
});

test('manual bowler change syncs active bowler name, spell stats, fatigue, highlights, and avoids consecutive overs', () => {
  // 1. Custom roster names and activeBowlerSlot override resolve accurately
  const customInnings = createInitialInnings(
    'aus',
    'ind',
    5,
    [
      'Custom Open 1',
      'Custom Open 2',
      'Batter 3',
      'Batter 4',
      'Batter 5',
      'Batter 6',
      'Batter 7',
      'Batter 8',
      'Batter 9',
      'Batter 10',
      'Batter 11',
    ],
    ['J. Sharma', 'D. Patel', 'P. Tiwari'],
  );
  assert.equal(getActivePlayerNames(customInnings).strikerName, 'Custom Open 1');
  assert.equal(getActivePlayerNames(customInnings).bowlerName, 'J. Sharma');
  assert.equal(getActivePlayerNames(customInnings, 2).bowlerName, 'P. Tiwari');

  // 2. Controller setBowlerSlot(2) keeps Profile Panel name, spell stats, fatigue, and highlights in sync
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 5,
    playerTeamId: 'ind',
    opponentTeamId: 'aus',
    initialRole: 'bowling',
    autoplay: false,
  });

  ctrl.setBowlerSlot(2);
  let snap = ctrl.getSnapshot();
  assert.equal(snap.activeBowlerSlot, 2);
  assert.equal(snap.innings.activeBowlerSlot, 2);
  assert.equal(
    getActivePlayerNames(snap.innings, snap.activeBowlerSlot).bowlerName,
    'P. Tiwari',
  );

  // Bowl a wicket ball with P. Tiwari active
  (ctrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
    runs: 0,
    isWicket: true,
    dismissalKind: 'bowled',
    banner: 'BOWLED!',
  });

  snap = ctrl.getSnapshot();
  assert.equal(snap.innings.bowlerWickets, 1);
  assert.equal(snap.innings.bowlerLegalBalls, 1);
  assert.equal(snap.innings.bowlers[2].wickets, 1);
  assert.equal(
    getActivePlayerNames(snap.innings, snap.activeBowlerSlot).bowlerName,
    'P. Tiwari',
  );
  assert.ok((snap.bowlerFatigueBySlot[2] ?? 0) > 0, 'Bowler fatigue fraction should increase after bowling');
  assert.ok(Math.round((snap.bowlerFatigueBySlot[2] ?? 0) * 100) >= 5, 'Formatted fatigue % must be >= 5%');
  assert.equal(snap.highlights[0]?.bowlerName, 'P. Tiwari');

  // Complete remaining 5 balls of over 1 with slot 1 (D. Patel) selected before ball 6 ->
  // at end of over 1 (6 balls), rotation must NOT repeat slot 1 (D. Patel) for over 2
  for (let s = 0; s < 40 && ctrl.phase !== 'pre_delivery'; s++) {
    ctrl.step(0.1);
  }
  ctrl.setBowlerSlot(1);
  assert.equal(ctrl.getSnapshot().activeBowlerSlot, 1);
  for (let i = 0; i < 5; i++) {
    (ctrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
      runs: 0,
      isWicket: false,
      banner: 'DOT BALL',
    });
  }
  snap = ctrl.getSnapshot();
  assert.notEqual(snap.activeBowlerSlot, 1, 'Same bowler must not bowl consecutive overs');
  assert.equal(snap.activeBowlerSlot, snap.innings.activeBowlerSlot);
  assert.equal(
    getActivePlayerNames(snap.innings, snap.activeBowlerSlot).bowlerName,
    snap.innings.bowlers[snap.activeBowlerSlot].playerName,
  );
});

test('fielding dismissals, drops, saves, and playerDatabase credit real player names instead of position labels', () => {
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 5,
    playerTeamId: 'ind',
    opponentTeamId: 'aus',
    initialRole: 'bowling',
    autoplay: false,
  });

  // Switch active bowler to P. Tiwari (slot 2)
  ctrl.setBowlerSlot(2);

  // Trigger a live catch interception at Point during ball_hit
  ctrl.phase = 'ball_hit';
  const pointFielder = ctrl.fielders.find((f) => f.id === 'point');
  assert.ok(pointFielder);
  pointFielder.diving = false;
  pointFielder.skillRating = 99;
  ctrl.ball.active = true;
  ctrl.ball.hitByBat = true;
  ctrl.ball.bounces = 0;
  ctrl.ball.age = 0.5;
  ctrl.ball.hasBouncedOnPitch = true;
  ctrl.ball.pos = { x: pointFielder.pos.x, y: 0.9, z: pointFielder.pos.z };
  ctrl.ball.vel = { x: 0.1, y: 0.0, z: 0.1 };

  // Guarantee catch doesn't roll the 3% min drop chance
  const origRandom = Math.random;
  Math.random = () => 0.99;
  try {
    ctrl.step(0.02);
  } finally {
    Math.random = origRandom;
  }

  let snap = ctrl.getSnapshot();
  assert.equal(snap.innings.wickets, 1);
  const firstDismissal = snap.innings.fallOfWickets[0]?.dismissalText ?? '';
  assert.ok(
    firstDismissal.startsWith('c V. Sawant b P. Tiwari'),
    `Expected player name 'c V. Sawant b P. Tiwari', got '${firstDismissal}'`,
  );
  assert.equal(firstDismissal.includes('Point'), false);
  assert.ok(snap.innings.fielding['V. Sawant']?.catches === 1);
  assert.equal(snap.innings.fielding['Point'], undefined);

  // Also test keeper stumping appeal path via live step() past keeper on an offspin delivery
  for (let s = 0; s < 40 && ctrl.getSnapshot().phase !== 'pre_delivery'; s++) {
    ctrl.step(0.1);
  }
  ctrl.selectDeliveryType('offspin');
  ctrl.triggerPrimaryAction();
  for (let s = 0; s < 40 && ctrl.getSnapshot().phase === 'run_up'; s++) {
    ctrl.step(0.03);
  }
  ctrl.phase = 'ball_in_flight';
  ctrl.ball.active = true;
  ctrl.ball.hitByBat = false;
  ctrl.ball.hasBouncedOnPitch = true;
  ctrl.ball.pos = { x: 0.22, y: 0.55, z: 12.7 };
  ctrl.ball.vel = { x: 0, y: -0.2, z: 22 };
  ctrl.setFootwork('front');
  ctrl.setBattingStance('aggressive');
  (ctrl as unknown as { aiShotEvaluatedThisBall: boolean }).aiShotEvaluatedThisBall = true;
  (ctrl as unknown as { padCheckedThisBall: boolean }).padCheckedThisBall = true;
  (ctrl as unknown as { lastTiming: string }).lastTiming = 'miss';

  ctrl.step(0.02);
  // Step through umpire_appeal decision
  assert.equal(ctrl.getSnapshot().phase, 'umpire_appeal');
  ctrl.umpire = { ...ctrl.umpire, outProbability: 1.0 };
  for (let s = 0; s < 40 && ctrl.getSnapshot().phase === 'umpire_appeal'; s++) {
    ctrl.step(0.05);
  }

  snap = ctrl.getSnapshot();
  assert.equal(snap.innings.wickets, 2);
  const secondDismissal = snap.innings.fallOfWickets[1]?.dismissalText ?? '';
  assert.ok(
    secondDismissal.startsWith('st K. Kulkarni b P. Tiwari'),
    `Expected keeper player name 'st K. Kulkarni b P. Tiwari', got '${secondDismissal}'`,
  );
  assert.equal(secondDismissal.includes('Keeper'), false);
  assert.ok(snap.innings.fielding['K. Kulkarni']?.stumpings === 1);
  assert.equal(snap.innings.fielding['Keeper'], undefined);
});

test('MAXIMUM SIX! banner, celebration, and timing clear cleanly when dead_ball ends and never linger into subsequent balls', () => {
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[2].id,
    opponentTeamId: TEAMS[0].id,
    initialRole: 'bowling',
    weatherSelection: 'sunshine',
    autoplay: false,
  });

  // 1. Resolve a SIX with perfect bat timing
  (ctrl as unknown as { lastTiming: string }).lastTiming = 'perfect';
  (ctrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
    runs: 6,
    isWicket: false,
    isBoundarySix: true,
    banner: 'MAXIMUM SIX!',
  });

  let snap = ctrl.getSnapshot();
  assert.equal(snap.phase, 'dead_ball');
  assert.equal(snap.lastEventBanner, 'MAXIMUM SIX!');
  assert.equal(snap.activeCelebration?.type, 'six');
  assert.equal(snap.lastTiming, 'perfect');

  // Mid-celebration: title and subtitle remain synchronized together
  ctrl.step(0.05);
  for (let i = 0; i < 30; i++) {
    ctrl.step(0.05);
  }
  snap = ctrl.getSnapshot();
  if (snap.phase === 'dead_ball') {
    assert.equal(snap.lastEventBanner, 'MAXIMUM SIX!');
    assert.equal(
      snap.activeCelebration?.type,
      'six',
      'Celebration subtitle must stay alive as long as MAXIMUM SIX! banner is shown',
    );
  }

  // Advance until dead_ball transitions to pre_delivery (BOWL [SPACE] ready)
  for (let i = 0; i < 40 && ctrl.getSnapshot().phase === 'dead_ball'; i++) {
    ctrl.step(0.05);
  }
  snap = ctrl.getSnapshot();
  assert.equal(snap.phase, 'pre_delivery');
  assert.equal(snap.activeCelebration, null, 'Six celebration must clear on pre_delivery');
  assert.notEqual(
    snap.lastEventBanner,
    'MAXIMUM SIX!',
    'MAXIMUM SIX! banner must never linger into pre_delivery',
  );
  assert.equal(snap.lastTiming, null, 'Previous ball timing must clear on pre_delivery');

  // 2. Bowl next delivery and resolve a FOUR; verify MAXIMUM SIX! never reappears and CRACKING FOUR! clears cleanly
  ctrl.triggerPrimaryAction();
  assert.equal(ctrl.getSnapshot().phase, 'run_up');
  for (let i = 0; i < 40 && ctrl.getSnapshot().phase === 'run_up'; i++) {
    ctrl.step(0.04);
  }
  assert.equal(ctrl.getSnapshot().phase, 'ball_in_flight');
  assert.equal(ctrl.getSnapshot().lastEventBanner, null);
  assert.equal(ctrl.getSnapshot().activeCelebration, null);

  (ctrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
    runs: 4,
    isWicket: false,
    isBoundaryFour: true,
    banner: 'CRACKING FOUR!',
  });
  snap = ctrl.getSnapshot();
  assert.equal(snap.lastEventBanner, 'CRACKING FOUR!');
  assert.equal(snap.activeCelebration?.type, 'four');

  for (let i = 0; i < 45 && ctrl.getSnapshot().phase === 'dead_ball'; i++) {
    ctrl.step(0.05);
  }
  snap = ctrl.getSnapshot();
  assert.equal(snap.phase, 'pre_delivery');
  assert.equal(snap.activeCelebration, null);
  assert.notEqual(snap.lastEventBanner, 'MAXIMUM SIX!');
  assert.notEqual(snap.lastEventBanner, 'CRACKING FOUR!');
});

test('players can choose any XI bowler even in 2-over matches, pick opening batters, and choose next batter after wickets', () => {
  // 1. Bowling: all 11 XI players are available even in a 2-over match, including in broadcast_intro
  const bowlCtrl = new CricketMatchController();
  bowlCtrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: 'ind',
    opponentTeamId: 'aus',
    initialRole: 'bowling',
    autoplay: false,
    enableToss: false,
    enableIntro: true,
  });
  assert.equal(bowlCtrl.phase, 'broadcast_intro');
  let snap = bowlCtrl.getSnapshot();
  assert.equal(Object.keys(snap.innings.bowlers).length, 11);

  // Pick squad batter/all-rounder at slot 7 while still in broadcast_intro
  bowlCtrl.setBowlerSlot(7);
  assert.equal(bowlCtrl.getSnapshot().activeBowlerSlot, 7);
  bowlCtrl.dismissBroadcastIntro();
  assert.equal(bowlCtrl.phase, 'pre_delivery');
  assert.equal(bowlCtrl.getSnapshot().activeBowlerSlot, 7);
  const chosenBowlerName = bowlCtrl.getSnapshot().innings.bowlers[7].playerName;
  assert.equal(
    getActivePlayerNames(bowlCtrl.getSnapshot().innings, bowlCtrl.getSnapshot().activeBowlerSlot).bowlerName,
    chosenBowlerName,
  );

  // 2. Batting: choose custom openers (slots 4 and 7) in broadcast_intro
  const batCtrl = new CricketMatchController();
  batCtrl.startNewMatch({
    mode: 'quick',
    oversLimit: 5,
    playerTeamId: 'ind',
    opponentTeamId: 'aus',
    initialRole: 'batting',
    autoplay: false,
    enableToss: false,
    enableIntro: true,
  });
  batCtrl.setOpeningBatters(4, 7);
  batCtrl.dismissBroadcastIntro();
  snap = batCtrl.getSnapshot();
  assert.equal(snap.innings.strikerSlot, 4);
  assert.equal(snap.innings.nonStrikerSlot, 7);
  assert.equal(snap.innings.batters[0].didBat, false);
  assert.equal(snap.innings.batters[0].dismissalText, 'yet to bat');
  assert.equal(snap.innings.batters[3].didBat, true);
  assert.equal(snap.innings.batters[6].didBat, true);
  assert.equal(snap.innings.partnerships[0].batter1Name, snap.innings.batters[3].playerName);
  assert.equal(snap.innings.partnerships[0].batter2Name, snap.innings.batters[6].playerName);

  // 3. Wicket falls -> transitions to pre_delivery paused with pendingBatterChoice === 'next_batter'
  (batCtrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
    runs: 0,
    isWicket: true,
    dismissalKind: 'bowled',
    banner: 'BOWLED!',
  });
  for (let i = 0; i < 60 && batCtrl.phase === 'dead_ball'; i++) {
    batCtrl.step(0.05);
  }
  snap = batCtrl.getSnapshot();
  assert.equal(snap.phase, 'pre_delivery');
  assert.equal(snap.pendingBatterChoice, 'next_batter');

  // Simulation stays paused in pre_delivery until player chooses a batter
  for (let i = 0; i < 40; i++) {
    batCtrl.step(0.05);
  }
  assert.equal(batCtrl.phase, 'pre_delivery');
  assert.equal(batCtrl.getSnapshot().pendingBatterChoice, 'next_batter');

  // Player picks slot 9 to bat next -> temporary slot 1 placeholder reverts to yet to bat
  const slot1Name = batCtrl.getSnapshot().innings.batters[0].playerName;
  const slot9Name = batCtrl.getSnapshot().innings.batters[8].playerName;
  assert.equal(slot1Name.length > 0, true);
  batCtrl.setNextBatterSlot(9);
  snap = batCtrl.getSnapshot();
  assert.equal(snap.pendingBatterChoice, null);
  assert.equal(snap.innings.strikerSlot, 9);
  assert.equal(snap.innings.batters[0].didBat, false);
  assert.equal(snap.innings.batters[0].dismissalText, 'yet to bat');
  assert.equal(snap.innings.batters[8].didBat, true);
  assert.equal(getActivePlayerNames(snap.innings).strikerName, slot9Name);
  const currentP = snap.innings.partnerships[snap.innings.partnerships.length - 1];
  assert.equal(currentP.batter1Name, slot9Name);

  // When second wicket falls, unused slot 1 is selected as default (never skipped!) and can be swapped cleanly
  (batCtrl as unknown as { resolveDeadBall: Function }).resolveDeadBall({
    runs: 0,
    isWicket: true,
    dismissalKind: 'caught',
    fielderPositionId: 'cover',
    banner: 'CAUGHT!',
  });
  for (let i = 0; i < 60 && batCtrl.getSnapshot().phase === 'dead_ball'; i++) {
    batCtrl.step(0.05);
  }
  snap = batCtrl.getSnapshot();
  assert.equal(snap.pendingBatterChoice, 'next_batter');
  assert.equal(snap.innings.strikerSlot, 1);
  batCtrl.setNextBatterSlot(2);
  assert.equal(batCtrl.getSnapshot().innings.strikerSlot, 2);
});

test('resolveEffectiveShotStyle and AI batter shot selection cover pull, sweep, cut, drive, and helicopter archetypes', () => {
  assert.equal(
    resolveEffectiveShotStyle({ shotStyle: 'auto', directionDeg: -72, footwork: 'back', lofted: false }),
    'pull',
  );
  assert.equal(
    resolveEffectiveShotStyle({ shotStyle: 'auto', directionDeg: -118, footwork: 'back', lofted: true }),
    'hook',
  );
  assert.equal(
    resolveEffectiveShotStyle({ shotStyle: 'auto', directionDeg: -84, footwork: 'front', lofted: false, ballBounceZ: 5.8 }),
    'sweep',
  );
  assert.equal(
    resolveEffectiveShotStyle({ shotStyle: 'auto', directionDeg: 88, footwork: 'back', lofted: false }),
    'cut',
  );
  assert.equal(
    resolveEffectiveShotStyle({ shotStyle: 'auto', directionDeg: 104, footwork: 'front', lofted: false }),
    'reverse_sweep',
  );
  assert.equal(
    resolveEffectiveShotStyle({ shotStyle: 'auto', directionDeg: 48, footwork: 'front', lofted: false }),
    'cover_drive',
  );

  const aiStyles = new Set<string>();
  const sampleDeliveries = [
    { type: 'bouncer' as const, targetX: -0.18, targetZ: 1.0, paceKmh: 142, swingAccel: 0, spinImpulseX: 0, releaseX: 0.3 },
    { type: 'short_ball' as const, targetX: 0.42, targetZ: 2.1, paceKmh: 138, swingAccel: 0, spinImpulseX: 0, releaseX: 0.3 },
    { type: 'offspin' as const, targetX: -0.22, targetZ: 5.6, paceKmh: 86, swingAccel: 0, spinImpulseX: 3.2, releaseX: 0.3 },
    { type: 'fast' as const, targetX: 0.34, targetZ: 6.2, paceKmh: 140, swingAccel: 0.4, spinImpulseX: 0, releaseX: 0.3 },
  ];
  for (let b = 0; b < 24; b++) {
    const d = sampleDeliveries[b % sampleDeliveries.length];
    const ball = createDeliveryState(d);
    ball.pos = { x: d.targetX, y: 0.65, z: PITCH_CONSTANTS.batterHitZoneZ };
    const shot = chooseAiShot(ball, 86, { delivery: d, bounceZ: d.targetZ, ballIndex: b });
    if (shot.shotStyle) aiStyles.add(shot.shotStyle);
  }
  assert.ok(aiStyles.size >= 3, `Expected AI to play varied cricket shot styles, got ${Array.from(aiStyles).join(', ')}`);
});

test('batter shot kinematics keep both hands locked on bat handle, stay grounded, and produce distinct shot postures', () => {
  const allStyles: ResolvedShotStyle[] = [
    'defensive',
    'straight_drive',
    'cover_drive',
    'pull',
    'hook',
    'cut',
    'late_cut',
    'sweep',
    'reverse_sweep',
    'paddle_sweep',
    'upper_cut',
    'helicopter',
  ];

  const evaluateAtPhase = (style: ResolvedShotStyle, angleDeg: number, footwork: 'front' | 'back', lofted: boolean, pTarget = 0.32) => {
    const anim = createBatterAnimState();
    const out = createBatterPoseOutput();
    const totalTime = 0.68;
    const steps = 25;
    const peakStep = Math.round(steps * pTarget);
    for (let i = 0; i <= peakStep; i++) {
      const elapsed = (i / steps) * totalTime;
      stepBatterShotPose(anim, out, {
        dt: totalTime / steps,
        elapsed,
        stance: 'orthodox',
        shotStyle: style,
        shotAngleDeg: angleDeg,
        footwork,
        lofted,
        swingTimerSec: Math.max(0.01, totalTime - elapsed),
        swingDurationSec: totalTime,
        preloadAmount: 0,
        ballX: 0.08,
        ballY: 0.55,
        ballZ: PITCH_CONSTANTS.batterHitZoneZ,
      });
    }
    return out;
  };
  const evaluateAtImpact = (style: ResolvedShotStyle, angleDeg: number, footwork: 'front' | 'back', lofted: boolean) =>
    evaluateAtPhase(style, angleDeg, footwork, lofted, 0.32);

  for (const style of allStyles) {
    const isBack = style === 'pull' || style === 'hook' || style === 'cut' || style === 'late_cut' || style === 'upper_cut';
    const isLofted = style === 'hook' || style === 'upper_cut' || style === 'helicopter';
    for (const pCheck of [0.16, 0.32, 0.58]) {
      const pose = evaluateAtPhase(style, 0, isBack ? 'back' : 'front', isLofted, pCheck);

      // Grounded pelvis height and finite transforms
      assert.ok(Number.isFinite(pose.pelvisY) && pose.pelvisY >= 0.46 && pose.pelvisY <= 0.88, `${style}@${pCheck} pelvisY out of range: ${pose.pelvisY}`);
      assert.ok(Number.isFinite(pose.batPos.x) && Number.isFinite(pose.batQuat.w), `${style}@${pCheck} produced non-finite bat transform`);

      // 2-bone IK forward-kinematics check: both gloves stay attached to the bat handle grips (< 0.025m)
      const leftHand = computeArmHandPosition(-1, pose.leftArmQuat, pose.leftElbowX);
      const rightHand = computeArmHandPosition(1, pose.rightArmQuat, pose.rightElbowX);
      const leftErr = Math.hypot(leftHand.x - pose.topGrip.x, leftHand.y - pose.topGrip.y, leftHand.z - pose.topGrip.z);
      const rightErr = Math.hypot(rightHand.x - pose.bottomGrip.x, rightHand.y - pose.bottomGrip.y, rightHand.z - pose.bottomGrip.z);
      assert.ok(leftErr < 0.025, `${style}@${pCheck} left hand detached from top grip (err=${leftErr.toFixed(4)}m)`);
      assert.ok(rightErr < 0.025, `${style}@${pCheck} right hand detached from bottom grip (err=${rightErr.toFixed(4)}m)`);
    }
  }

  const cover = evaluateAtImpact('cover_drive', 48, 'front', false);
  const pull = evaluateAtImpact('pull', -72, 'back', false);
  const sweep = evaluateAtImpact('sweep', -84, 'front', false);
  const revSweep = evaluateAtImpact('reverse_sweep', 104, 'front', false);
  const cut = evaluateAtImpact('cut', 88, 'back', false);

  // Pull & Cut step back behind crease while Cover Drive & Sweep stride forward down pitch
  assert.ok(pull.rootZ > PITCH_CONSTANTS.batterHitZoneZ + 0.1, `Expected Pull to step back (+Z), got ${pull.rootZ}`);
  assert.ok(cut.rootZ > PITCH_CONSTANTS.batterHitZoneZ + 0.1, `Expected Cut to step back (+Z), got ${cut.rootZ}`);
  assert.ok(cover.rootZ < PITCH_CONSTANTS.batterHitZoneZ - 0.18, `Expected Cover Drive to stride forward (-Z), got ${cover.rootZ}`);
  assert.ok(sweep.rootZ < PITCH_CONSTANTS.batterHitZoneZ - 0.18, `Expected Sweep to lunge forward (-Z), got ${sweep.rootZ}`);

  // Sweep kneels dramatically lower than upright Pull or Cover Drive
  assert.ok(sweep.pelvisY < pull.pelvisY - 0.1, `Expected Sweep (${sweep.pelvisY.toFixed(3)}) lower than Pull (${pull.pelvisY.toFixed(3)})`);
  assert.ok(sweep.rightKneeX < -1.1, `Expected Sweep back knee deeply flexed, got ${sweep.rightKneeX}`);

  // Pull whips chest leg-side (+torsoYaw) while Cut & Reverse Sweep rotate toward off-side (-torsoYaw)
  assert.ok(pull.torsoYaw > 0.45, `Expected Pull torsoYaw > 0.45 leg-side, got ${pull.torsoYaw}`);
  assert.ok(cut.torsoYaw < -0.2, `Expected Cut torsoYaw < -0.2 off-side, got ${cut.torsoYaw}`);
  assert.ok(sweep.torsoYaw > 0.35 && revSweep.torsoYaw < -0.35, 'Expected Sweep and Reverse Sweep to rotate in opposite directions');

  // Pull swings high across shoulder/chest while Cover Drive connects low
  assert.ok(pull.batPos.y > cover.batPos.y + 0.14, `Expected Pull hands higher (${pull.batPos.y}) than Cover Drive (${cover.batPos.y})`);
});

test('player athletic stats govern fielder speed, catching skill, and hydrate team/careerPro ratings', () => {
  const elitePro = {
    ...createDefaultCareerPro(),
    name: 'V. Lightning',
    contractTeamId: 'ind',
    created: true,
    fieldingSkill: 96,
    bowlingSkill: 90,
    fitness: 97,
  };
  const eliteStats = computePlayerAthleticStats({
    playerName: elitePro.name,
    role: 'fielder',
    fieldPositionId: 'point',
    careerPro: elitePro,
    isCareerProPlayer: true,
  });
  const lowFitnessStats = computePlayerAthleticStats({
    playerName: 'Bench Veteran',
    role: 'fielder',
    fieldPositionId: 'point',
    teamRating: 66,
    squadSlot: {
      name: 'Bench Veteran',
      role: 'Batter',
      battingRating: 64,
      bowlingRating: 45,
      fitness: 48,
      form: 60,
    },
  });

  assert.ok(eliteStats.catching >= 94 && eliteStats.agility >= 94 && eliteStats.throwArm >= 90);
  assert.ok(lowFitnessStats.sprintSpeed < eliteStats.sprintSpeed - 20);
  assert.ok(
    deriveSpeedScaleFromStats(eliteStats, 'fielder') >
      deriveSpeedScaleFromStats(lowFitnessStats, 'fielder') + 0.12,
  );
  assert.ok(
    deriveSkillRatingFromStats(eliteStats, 'fielder') >
      deriveSkillRatingFromStats(lowFitnessStats, 'fielder') + 20,
  );

  const fielders = createFielders();
  hydrateFieldersWithTeamRoster(fielders, {
    bowlingTeamId: 'ind',
    careerPro: elitePro,
    isPlayerTeamBowling: true,
    effectiveBatters: ['V. Lightning', 'R. Sharma', 'S. Gill', 'V. Kohli', 'K. Rahul', 'H. Pandya', 'R. Jadeja', 'A. Patel', 'K. Yadav', 'J. Bumrah', 'M. Siraj'],
  });
  for (const f of fielders) {
    assert.ok(f.athleticStats, `Expected athleticStats hydrated on ${f.id}`);
    assert.ok(f.playerName && f.playerName.length > 0);
  }
});

test('stepFielders triggers boundary sliding stop near boundary and stat-scaled spectacular diving catch', () => {
  // 1. Boundary sliding stop when ball approaches deep outfielder near boundary
  const fielders = generateFieldersForPreset('balanced', false);
  const thirdMan = fielders.find((f) => f.id === 'third');
  assert.ok(thirdMan);
  thirdMan.pos = { x: 24, y: 0, z: 42 }; // radialDist ~48.4m (>= 39m boundary zone)
  thirdMan.athleticStats = { sprintSpeed: 92, agility: 94, catching: 88, throwArm: 90, fitness: 95 };
  thirdMan.speedScale = deriveSpeedScaleFromStats(thirdMan.athleticStats, 'fielder');

  const groundBall = createDeliveryState({
    type: 'fast',
    targetX: 0,
    targetZ: 5,
    paceKmh: 132,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0,
  });
  groundBall.hitByBat = true;
  groundBall.bounces = 1;
  groundBall.age = 0.08;
  groundBall.pos = { x: 26.1, y: 0.28, z: 43.2 };
  groundBall.vel = { x: 11, y: 0, z: 9 };

  stepFielders(fielders, groundBall, 0.02);
  assert.equal(thirdMan.diving, true);
  assert.equal(thirdMan.actionVariant, 'boundary_slide');
  assert.equal(thirdMan.locomotionState, 'slide');
  assert.ok((thirdMan.diveTimer ?? 0) > 0 && (thirdMan.diveTimer ?? 0) <= 0.5);

  // 2. Stat-scaled diving catch: elite catching/agility reaches 3.1m airborne chance whereas low-stat fielder does not
  const airBall = createDeliveryState({
    type: 'fast',
    targetX: 0,
    targetZ: 5,
    paceKmh: 130,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0,
  });
  airBall.hitByBat = true;
  airBall.bounces = 0;
  airBall.age = 0.08;

  const fieldersLow = generateFieldersForPreset('powerplay', true);
  const pointLow = fieldersLow.find((f) => f.id === 'point');
  assert.ok(pointLow);
  pointLow.athleticStats = { sprintSpeed: 54, agility: 52, catching: 52, throwArm: 55, fitness: 50 };
  pointLow.skillRating = 53;
  airBall.pos = { x: pointLow.pos.x + 3.1, y: 1.45, z: pointLow.pos.z };
  airBall.vel = { x: 8, y: 0.5, z: -2 };
  stepFielders(fieldersLow, airBall, 0.02);
  assert.equal(pointLow.diving, false, 'Low-catching fielder should not reach 3.1m airborne dive_catch');

  const fieldersElite = generateFieldersForPreset('powerplay', true);
  const pointElite = fieldersElite.find((f) => f.id === 'point');
  assert.ok(pointElite);
  pointElite.athleticStats = { sprintSpeed: 96, agility: 97, catching: 98, throwArm: 94, fitness: 96 };
  pointElite.skillRating = 97;
  airBall.pos = { x: pointElite.pos.x + 3.1, y: 1.45, z: pointElite.pos.z };
  stepFielders(fieldersElite, airBall, 0.02);
  assert.equal(pointElite.diving, true, 'Elite fielder should launch dive_catch at 3.1m');
  assert.equal(pointElite.actionVariant, 'dive_catch');
  assert.equal(pointElite.locomotionState, 'dive_catch');
  assert.ok((pointElite.diveHeight ?? 0) > 0.5);
});

test('stepFielderBlendTree produces distinct poses for boundary_slide, dive_catch, and direct_hit_throw', () => {
  const fielders = createFielders();
  const cover = fielders.find((f) => f.id === 'cover');
  assert.ok(cover);

  const anim = createFielderAnimState(cover.pos.x, cover.pos.z, 0);
  const pose = createFielderPoseAngles();

  // 1. Boundary slide pose
  cover.diving = true;
  cover.actionVariant = 'boundary_slide';
  cover.locomotionState = 'slide';
  cover.diveDuration = 0.5;
  cover.diveTimer = 0.25;
  for (let i = 0; i < 10; i++) {
    stepFielderBlendTree(anim, pose, {
      fielder: cover,
      dt: 0.02,
      elapsed: 10 + i * 0.02,
      fielderIndex: 3,
      lookX: cover.pos.x + 2,
      lookZ: cover.pos.z + 2,
      ballX: cover.pos.x + 2,
      isCelebrating: false,
      isAppealing: false,
    });
  }
  assert.ok(anim.wSlide > 0.75, `Expected wSlide > 0.75, got ${anim.wSlide}`);
  assert.ok(pose.pelvisY < 0.45 && pose.pelvisRoll > 0.45, 'Boundary slide should drop hip low and bank sideways');
  assert.ok(pose.rightKneeX < -1.0 && pose.leftKneeX > -0.4, 'Boundary slide should tuck trail knee under extended lead leg');

  // 2. Spectacular airborne dive catch pose
  cover.actionVariant = 'dive_catch';
  cover.locomotionState = 'dive_catch';
  cover.diveDuration = 0.49;
  cover.diveTimer = 0.245;
  cover.diveHeight = 1.4;
  for (let i = 0; i < 12; i++) {
    stepFielderBlendTree(anim, pose, {
      fielder: cover,
      dt: 0.02,
      elapsed: 11 + i * 0.02,
      fielderIndex: 3,
      lookX: cover.pos.x + 2,
      lookZ: cover.pos.z + 2,
      ballX: cover.pos.x + 2,
      isCelebrating: false,
      isAppealing: false,
    });
  }
  assert.ok(anim.wDiveCatch > 0.75, `Expected wDiveCatch > 0.75, got ${anim.wDiveCatch}`);
  assert.ok(pose.rootHopY > 0.3, `Expected airborne hop height > 0.3m, got ${pose.rootHopY}`);
  assert.ok(pose.rightArmX > 2.2 && pose.leftArmX > 2.2, 'Airborne diving catch should stretch both arms overhead/forward');

  // 3. Direct-hit sling throw pose (wind-up -> whip release)
  cover.diving = false;
  cover.actionVariant = 'direct_hit_throw';
  cover.locomotionState = 'direct_hit_throw';
  cover.throwDuration = 0.52;
  cover.throwTimer = 0.27; // release window (tp ~ 0.48)
  for (let i = 0; i < 14; i++) {
    stepFielderBlendTree(anim, pose, {
      fielder: cover,
      dt: 0.02,
      elapsed: 12 + i * 0.02,
      fielderIndex: 3,
      lookX: 0,
      lookZ: PITCH_CONSTANTS.bowlerStumpsZ,
      ballX: 0,
      isCelebrating: false,
      isAppealing: false,
    });
  }
  assert.ok(anim.wDirectHitThrow > 0.75, `Expected wDirectHitThrow > 0.75, got ${anim.wDirectHitThrow}`);
  assert.ok(pose.rightArmX > 1.8 && pose.torsoPitch < -0.18, 'Direct-hit throw whip should drive shoulder forward');
});

test('MatchController executes live direct-hit throw flight, shatters target stumps, and resolves run-out', () => {
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 5,
    playerTeamId: 'ind',
    opponentTeamId: 'aus',
    initialRole: 'bowling',
    autoplay: false,
  });

  ctrl.phase = 'ball_hit';
  const cover = ctrl.fielders.find((f) => f.id === 'cover');
  assert.ok(cover);
  cover.diving = false;
  cover.pos = { x: 10, y: 0, z: -12 };
  cover.athleticStats = { sprintSpeed: 92, agility: 95, catching: 90, throwArm: 99, fitness: 95 };

  // Batter is mid-pitch running toward bowler's end
  ctrl.runningState = {
    active: true,
    runInProgress: true,
    runsCompleted: 0,
    batterProgress: 0.45,
    nonStrikerProgress: 0.55,
    targetEnd: 'bowler',
    callStatus: 'running',
  };

  ctrl.ball.active = true;
  ctrl.ball.hitByBat = true;
  ctrl.ball.bounces = 1;
  ctrl.ball.age = 0.5;
  ctrl.ball.pos = { x: cover.pos.x, y: 0.15, z: cover.pos.z };
  ctrl.ball.vel = { x: 0.2, y: 0, z: 0.2 };

  // Guarantee direct-hit accuracy roll succeeds
  const origRandom = Math.random;
  Math.random = () => 0.05;
  try {
    ctrl.step(0.02);
    assert.ok(ctrl.activeThrowAttempt?.active, 'Fielder stop while running should launch live throw flight');
    assert.equal(ctrl.activeThrowAttempt?.targetEnd, 'bowler');
    assert.equal(cover.actionVariant, 'direct_hit_throw');

    // Step through throw arrival into bowler stumps
    for (let i = 0; i < 40 && ctrl.phase === 'ball_hit'; i++) {
      ctrl.step(0.025);
    }
  } finally {
    Math.random = origRandom;
  }

  assert.equal(ctrl.phase, 'dead_ball');
  assert.equal(ctrl.stumpsBrokenEnd, 'bowler', 'Direct-hit throw to bowler end should shatter bowler stumps');
  assert.equal(ctrl.innings.wickets, 1);
  assert.ok(ctrl.innings.fallOfWickets[0]?.dismissalText.includes('run out'));
  assert.ok((ctrl.getSnapshot().lastEventBanner ?? '').includes('DIRECT HIT RUN OUT'));
});

test('human batters are never run out unless they explicitly click Call Run', () => {
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 5,
    playerTeamId: 'ind',
    opponentTeamId: 'aus',
    initialRole: 'batting',
    autoplay: false,
  });
  ctrl.setGameplaySettings({ manualRunning: false });

  // Ball hit cleanly into deep outfield gap without calling a run
  ctrl.phase = 'ball_hit';
  ctrl.ball.active = true;
  ctrl.ball.hitByBat = true;
  ctrl.ball.bounces = 1;
  ctrl.ball.age = 0.5;
  ctrl.ball.pos = { x: 24, y: 0.15, z: -20 };
  ctrl.ball.vel = { x: 10, y: 0, z: -12 };

  for (let i = 0; i < 220 && ctrl.phase === 'ball_hit'; i++) {
    ctrl.step(0.03);
  }

  assert.equal(ctrl.runningState.runInProgress, false, 'Human batter must not auto-start running without Call Run');
  assert.equal(ctrl.innings.wickets, 0, 'Human batter must NOT be run out when Call Run was never pressed');
  assert.equal(ctrl.phase, 'dead_ball');
});

test('all 10 given field maps, manual zone classification, Off/Leg mirroring, and custom layouts work seamlessly', () => {
  // 1. Validate all 10 FIELD_MAP_PRESETS & layouts
  assert.equal(FIELD_MAP_PRESETS.length, 10);
  assert.ok(COMMON_FIELDING_SPOTS.length >= 16);

  for (const meta of FIELD_MAP_PRESETS) {
    const layout = FIELD_PRESET_LAYOUTS[meta.id];
    assert.equal(layout.length, 11, `${meta.id} must have 11 players`);
    const generated = generateFieldersForPreset(meta.id, false);
    assert.equal(generated.length, 11);
    const outCount = countFieldersOutsideCircle(generated);
    assert.equal(
      outCount,
      meta.outsideCount,
      `${meta.id} outsideCount metadata (${meta.outsideCount}) should match actual (${outCount})`,
    );

    if (meta.category === 'powerplay' || meta.id === 'umbrella' || meta.id === 'off_ring' || meta.id === 'leg_trap' || meta.id === 'spin_attack') {
      assert.ok(outCount <= 2, `${meta.id} must satisfy <= 2 outside Powerplay restriction`);
    }
  }

  // 2. Verify cricket zone naming across ground quadrants
  assert.equal(classifyFieldPositionName(2.2, 12.5), 'First Slip');
  assert.equal(classifyFieldPositionName(9.0, 9.8), 'Gully');
  assert.equal(classifyFieldPositionName(54, 6), 'Deep Point');
  assert.equal(classifyFieldPositionName(19, -56), 'Long-Off');
  assert.equal(classifyFieldPositionName(-19, -56), 'Long-On');
  assert.equal(classifyFieldPositionName(-49, -26), 'Deep Midwicket');
  assert.equal(classifyFieldPositionName(-54, 10), 'Deep Square Leg');
  assert.equal(classifyFieldPositionName(29, 43), 'Third Man');
  assert.equal(classifyFieldPositionName(-24, 40), 'Deep Fine Leg');

  // 3. Controller custom placement preserves playerName/id, updates zone name & Powerplay compliance
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 5,
    playerTeamId: 'ind',
    opponentTeamId: 'aus',
    initialRole: 'bowling',
    autoplay: false,
  });

  ctrl.setFieldPreset('umbrella');
  let snap = ctrl.getSnapshot();
  assert.equal(snap.fieldingControl.preset, 'umbrella');
  assert.equal(snap.fieldingControl.powerplayCompliant, true);

  const slipBefore = snap.fielders.find((f) => f.id === 'slip');
  assert.ok(slipBefore?.playerName);
  const originalPlayerName = slipBefore.playerName;

  // Move 'slip' out to Long-On (-19, -56)
  ctrl.moveCustomFielder('slip', -19, -56);
  snap = ctrl.getSnapshot();
  assert.equal(snap.fieldingControl.preset, 'custom');
  const slipAfter = snap.fielders.find((f) => f.id === 'slip');
  assert.equal(slipAfter?.playerName, originalPlayerName, 'Real playerName must remain preserved after manual move');
  assert.equal(slipAfter?.name, 'Long-On', 'Zone name should auto-classify to Long-On');

  // Mirror Off <-> Leg moves Long-On (-19, -56) cleanly to Long-Off (+19, -56)
  ctrl.mirrorFieldOffLeg();
  snap = ctrl.getSnapshot();
  const slipMirrored = snap.fielders.find((f) => f.id === 'slip');
  assert.equal(slipMirrored?.name, 'Long-Off');
  assert.ok(Math.abs((slipMirrored?.homePos.x ?? 0) - 19) < 0.05);

  // Move >2 fielders outside ring during Powerplay triggers powerplayCompliant === false
  ctrl.applyCustomFieldLayout([
    { id: 'point', x: 54, z: 6 },
    { id: 'cover', x: 50, z: -24 },
    { id: 'midwkt', x: -49, z: -26 },
  ]);
  snap = ctrl.getSnapshot();
  assert.equal(snap.fieldingControl.powerplayActive, true);
  assert.ok(snap.fieldingControl.outsideCircleCount >= 3);
  assert.equal(snap.fieldingControl.powerplayCompliant, false);

  // Throw target end toggle during pre_delivery updates target preference cleanly without throwing early
  ctrl.throwBallToEnd('bowler');
  snap = ctrl.getSnapshot();
  assert.equal(snap.fieldingControl.throwTargetEnd, 'bowler');
  assert.equal(snap.fieldingControl.throwPending, false);
});

import { classifyMobileLayout } from '../hooks/useMobileLayout';

test('classifyMobileLayout isolates mobile portrait & landscape without altering desktop or tablet portrait', () => {
  // Desktop viewports stay desktop
  for (const [w, h] of [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
  ]) {
    const res = classifyMobileLayout(w, h);
    assert.deepEqual(res, { isMobile: false, isPortraitMobile: false, isLandscapeMobile: false });
  }

  // Tablet portrait stays desktop-tier layout
  assert.deepEqual(classifyMobileLayout(768, 1024), {
    isMobile: false,
    isPortraitMobile: false,
    isLandscapeMobile: false,
  });

  // Mobile portrait
  for (const [w, h] of [
    [360, 800],
    [390, 844],
    [412, 915],
  ]) {
    const res = classifyMobileLayout(w, h);
    assert.deepEqual(res, { isMobile: true, isPortraitMobile: true, isLandscapeMobile: false });
  }

  // Mobile landscape
  for (const [w, h] of [
    [667, 375],
    [844, 390],
    [932, 430],
  ]) {
    const res = classifyMobileLayout(w, h);
    assert.deepEqual(res, { isMobile: true, isPortraitMobile: false, isLandscapeMobile: true });
  }
});

import {
  computeBowlerPose,
  computeRunUpBallHandHeight,
  resolveBowlerBodyX,
} from '../render/bowlerPose';

test('bowler kinematics stay continuous across mark -> run-up -> overhead release -> follow-through without umpire overlap', () => {
  const releaseX = 0.42;
  const startZ = -16.0;
  const restX = 0.78;
  const restZ = -10.6;

  // 1. Hand height smoothly reaches release height (~2.08m pace / 2.0m spin / 1.84m sling)
  assert.ok(computeRunUpBallHandHeight(0, 'classic_side') < 1.3);
  assert.ok(Math.abs(computeRunUpBallHandHeight(1, 'classic_side') - 2.08) < 0.01);
  assert.ok(Math.abs(computeRunUpBallHandHeight(1, 'spin_loop') - 2.0) < 0.01);
  assert.ok(Math.abs(computeRunUpBallHandHeight(1, 'whippy_sling') - 1.84) < 0.01);

  // 2. Pre-delivery stands at bowling mark, well clear of umpire at x = -0.45
  const prePose = computeBowlerPose({
    phase: 'pre_delivery',
    action: 'classic_side',
    runUpProgress: 0,
    followThroughTimeSec: -1,
    elapsed: 1.0,
    releaseX,
    startZ,
    restX,
    restZ,
    isCelebrating: false,
    umpireSignal: 'idle',
  });
  assert.equal(prePose.rootZ, startZ);
  assert.equal(prePose.rootX, resolveBowlerBodyX(releaseX));
  assert.ok(Math.abs(prePose.rootX - -0.45) > 0.8, 'Bowler must not stand in front of umpire (-0.45)');
  assert.ok(prePose.rightElbowX > 1.0, 'Pre-delivery bowler should hold athletic bent-arm stance');

  // 3. Run-up reaches crease (-9.85m) with arm high overhead (-3.55..-3.12 rad)
  const runEndPose = computeBowlerPose({
    phase: 'run_up',
    action: 'classic_side',
    runUpProgress: 1.0,
    followThroughTimeSec: -1,
    elapsed: 2.0,
    releaseX,
    startZ,
    restX,
    restZ,
    isCelebrating: false,
    umpireSignal: 'idle',
  });
  assert.ok(Math.abs(runEndPose.rootZ - -9.85) < 0.01);
  assert.ok(runEndPose.rightArmX < -3.0 && runEndPose.rightArmX > -3.7);

  // 4. Immediately at release (t = 0), follow-through starts at crease (ZERO backwards teleport!)
  const ftStart = computeBowlerPose({
    phase: 'ball_in_flight',
    action: 'classic_side',
    runUpProgress: 1.0,
    followThroughTimeSec: 0,
    elapsed: 2.01,
    releaseX,
    startZ,
    restX,
    restZ,
    isCelebrating: false,
    umpireSignal: 'idle',
  });
  assert.ok(Math.abs(ftStart.rootZ - runEndPose.rootZ) < 0.01, 'Must not teleport backwards upon ball release');
  assert.ok(Math.abs(ftStart.rootX - runEndPose.rootX) < 0.01);
  assert.ok(Math.abs(ftStart.rightArmX - runEndPose.rightArmX) < 0.01);

  // 5. Mid follow-through continues down pitch toward -6.95m with full arm sweep
  const ftMid = computeBowlerPose({
    phase: 'ball_in_flight',
    action: 'classic_side',
    runUpProgress: 1.0,
    followThroughTimeSec: 0.65,
    elapsed: 2.65,
    releaseX,
    startZ,
    restX,
    restZ,
    isCelebrating: false,
    umpireSignal: 'idle',
  });
  assert.ok(ftMid.rootZ > -9.0 && ftMid.rootZ <= -6.95, `Expected follow-through forward momentum, got z=${ftMid.rootZ}`);
  assert.ok(ftMid.rightArmX < -5.0, 'Bowling arm should sweep forward-down past hip');

  // 6. Follow-through at t=1.899 settles seamlessly into idle fielding crouch (t=2.0)
  const ftBeforeExit = computeBowlerPose({
    phase: 'ball_in_flight',
    action: 'classic_side',
    runUpProgress: 1.0,
    followThroughTimeSec: 1.899,
    elapsed: 3.9,
    releaseX,
    startZ,
    restX,
    restZ,
    isCelebrating: false,
    umpireSignal: 'idle',
  });
  const ftAfterExit = computeBowlerPose({
    phase: 'dead_ball',
    action: 'classic_side',
    runUpProgress: 1.0,
    followThroughTimeSec: 2.0,
    elapsed: 4.0,
    releaseX,
    startZ,
    restX,
    restZ,
    isCelebrating: false,
    umpireSignal: 'idle',
  });
  assert.ok(Math.abs(ftBeforeExit.rootZ - ftAfterExit.rootZ) < 0.02);
  assert.ok(Math.abs(ftBeforeExit.rootX - ftAfterExit.rootX) < 0.02);
  // Modular arm angle continuity: rightArmX differs by an integer multiple of 2*PI
  const armDeltaMod2Pi = Math.abs(((ftBeforeExit.rightArmX - ftAfterExit.rightArmX) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  assert.ok(armDeltaMod2Pi < 0.08, `Follow-through exit arm angle should match idle guard cleanly (delta=${armDeltaMod2Pi})`);

  // 7. Controller bowlerFollowThroughTimer & resting fielder placement
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'bowling',
    autoplay: false,
  });
  assert.equal(ctrl.bowlerFollowThroughTimer, -1);
  assert.ok(Math.abs((ctrl.fielders[1]?.pos.x ?? 0) - -0.45) > 0.8, 'Bowler field slot must stay clear of umpire');

  ctrl.triggerPrimaryAction(); // start run-up
  for (let i = 0; i < 80 && ctrl.phase === 'run_up'; i++) {
    ctrl.step(0.03);
  }
  assert.equal(ctrl.phase, 'ball_in_flight');
  assert.ok(ctrl.bowlerFollowThroughTimer >= 0, 'Follow-through timer must activate immediately upon ball release');
});

import {
  classifyBowlingHudTier,
  computePitchMarkerVisualState,
  describeBowlingTargetZone,
  mapPadNormToWorldTarget,
} from './bowlingUi';

test('bowling UI helpers classify viewports, map pad coordinates, and attenuate pitch target markers cleanly', () => {
  // 1. Adaptive HUD tiers across desktop, tablet, mobile portrait, and mobile landscape
  assert.equal(classifyBowlingHudTier(1920, 1080), 'desktop');
  assert.equal(classifyBowlingHudTier(1366, 768), 'desktop');
  assert.equal(classifyBowlingHudTier(768, 1024), 'tablet');
  assert.equal(classifyBowlingHudTier(390, 844), 'compact_portrait');
  assert.equal(classifyBowlingHudTier(360, 800), 'compact_portrait');
  assert.equal(classifyBowlingHudTier(844, 390), 'compact_landscape');

  // 2. Pad coordinate mapping + length/line zone labeling stay within bounds
  const topLeft = mapPadNormToWorldTarget(-0.2, -0.1);
  assert.ok(topLeft.x >= -0.85 && topLeft.x <= 0.85);
  assert.ok(topLeft.z >= -1.6 && topLeft.z <= 8.8);

  const yorkerMiddle = describeBowlingTargetZone(0.02, 8.5);
  assert.equal(yorkerMiddle.lengthLabel, 'Yorker');
  assert.equal(yorkerMiddle.lineLabel, 'Middle');
  assert.equal(yorkerMiddle.summary, 'Yorker · Middle');
  assert.ok(yorkerMiddle.padLeftPct >= 5 && yorkerMiddle.padLeftPct <= 95);
  assert.ok(yorkerMiddle.padTopPct >= 5 && yorkerMiddle.padTopPct <= 95);

  const goodOff = describeBowlingTargetZone(0.24, 4.2);
  assert.equal(goodOff.summary, 'Good Length · Off Stump');

  // 3. Target marker stays crisp in pre_delivery, softly fades out during run_up, and hides in flight/dead_ball
  const preVis = computePitchMarkerVisualState({
    screen: 'playing',
    playerRole: 'bowling',
    phase: 'pre_delivery',
    bowlerRunUpProgress: 0,
    deliveryCategory: 'pace',
    isPointerAiming: false,
  });
  assert.equal(preVis.visible, true);
  assert.ok(preVis.ringOpacity > 0.8 && preVis.haloOpacity > 0.5);
  assert.ok(preVis.previewOpacity > 0.4 && preVis.previewOpacity < 0.7);

  const lateRunUpVis = computePitchMarkerVisualState({
    screen: 'playing',
    playerRole: 'bowling',
    phase: 'run_up',
    bowlerRunUpProgress: 0.85,
    deliveryCategory: 'spin',
    isPointerAiming: false,
  });
  assert.equal(lateRunUpVis.visible, true);
  assert.equal(lateRunUpVis.accentHex, '#38bdf8');
  assert.ok(lateRunUpVis.ringOpacity < preVis.ringOpacity * 0.4, 'Reticle must soften during bowler run-up');
  assert.equal(lateRunUpVis.previewOpacity, 0, 'Preview arc must fade cleanly before release');

  const battingFlightVis = computePitchMarkerVisualState({
    screen: 'playing',
    playerRole: 'batting',
    phase: 'ball_in_flight',
    bowlerRunUpProgress: 1,
    deliveryCategory: 'pace',
  });
  assert.equal(battingFlightVis.visible, true);
  assert.ok(battingFlightVis.scale >= 0.85 && battingFlightVis.innerPipOpacity >= 0.9, 'Batting bounce marker must be clearly legible');

  const inFlightVis = computePitchMarkerVisualState({
    screen: 'playing',
    playerRole: 'bowling',
    phase: 'ball_in_flight',
    bowlerRunUpProgress: 1,
    deliveryCategory: 'pace',
  });
  assert.equal(inFlightVis.visible, false);
});

test('caught balls snap cleanly into the catching fielder, keeper, or bowler hands rather than floating in mid-air', () => {
  // 1. Standing outfield catch near edge of catch radius clears bowler.hasBall and snaps ball.pos & trail to fielder hands
  const fielders = createFielders();
  const cover = fielders.find((f) => f.id === 'cover');
  const bowler = fielders.find((f) => f.role === 'bowler');
  assert.ok(cover && bowler);
  assert.equal(bowler.hasBall, true, 'Bowler starts with hasBall before delivery');

  const airBall = createDeliveryState({
    type: 'fast',
    targetX: 0,
    targetZ: 5,
    paceKmh: 132,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0,
  });
  airBall.hitByBat = true;
  airBall.bounces = 0;
  airBall.age = 0.55;
  airBall.pos = { x: cover.pos.x + 1.15, y: 1.48, z: cover.pos.z - 0.35 };
  airBall.vel = { x: 4, y: -1.5, z: -3 };
  airBall.trail = [{ x: 0, y: 0.9, z: 10 }, { x: airBall.pos.x, y: airBall.pos.y, z: airBall.pos.z }];

  const catchRes = stepFielders(fielders, airBall, 0.02);
  assert.equal(catchRes.caughtInAir, true);
  assert.equal(catchRes.interceptedBy?.id, 'cover');
  assert.equal(cover.hasBall, true);
  assert.equal(bowler.hasBall, false, 'Stale bowler possession must be cleared on catch');
  assert.equal(cover.throwTimer, 0, 'Out catch should not enter a throw wind-up');
  assert.equal(airBall.active, false);
  assert.equal(airBall.caughtInAir, true);
  const gapAfterCatch = Math.hypot(airBall.pos.x - cover.pos.x, airBall.pos.z - cover.pos.z);
  assert.ok(
    gapAfterCatch <= 0.35,
    `Caught ball should snap to fielder hands (<= 0.35m), got ${gapAfterCatch.toFixed(3)}m`,
  );
  const lastTrail = airBall.trail[airBall.trail.length - 1];
  assert.ok(
    Math.hypot(lastTrail.x - airBall.pos.x, lastTrail.z - airBall.pos.z) < 0.02,
    'Trajectory trail end must meet caught ball at fielder hands',
  );

  // 2. Keeper edge catch in stepFielders & CricketMatchController dead_ball / umpire_appeal
  const keeperFielders = createFielders();
  const wk = keeperFielders.find((f) => f.role === 'keeper');
  assert.ok(wk);
  const edgeBall = createDeliveryState({
    type: 'fast',
    targetX: 0,
    targetZ: 5,
    paceKmh: 135,
    swingAccel: 0,
    spinImpulseX: 0,
    releaseX: 0,
  });
  edgeBall.hitByBat = true;
  edgeBall.bounces = 0;
  edgeBall.age = 0.14;
  edgeBall.pos = { x: wk.pos.x + 0.95, y: 1.28, z: wk.pos.z - 0.15 };
  edgeBall.vel = { x: 2.2, y: 0.4, z: 11 };

  const wkCatch = stepFielders(keeperFielders, edgeBall, 0.02);
  assert.equal(wkCatch.caughtInAir, true);
  assert.equal(wkCatch.interceptedBy?.role, 'keeper');
  assert.equal(wk.hasBall, true);
  assert.ok(Math.hypot(edgeBall.pos.x - wk.pos.x, edgeBall.pos.z - wk.pos.z) <= 0.35);

  // 3. End-to-end CricketMatchController catch keeps single holder in dead_ball or umpire_appeal
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    autoplay: false,
  });
  ctrl.phase = 'ball_hit';
  ctrl.ball.active = true;
  ctrl.ball.hitByBat = true;
  ctrl.ball.bounces = 0;
  ctrl.ball.age = 0.6;
  const midOff = ctrl.fielders.find((f) => f.role === 'fielder');
  assert.ok(midOff);
  ctrl.ball.pos = { x: midOff.pos.x + 0.8, y: 1.42, z: midOff.pos.z - 0.2 };
  ctrl.ball.vel = { x: 0.2, y: 0, z: -0.2 };
  const prevRng = Math.random;
  Math.random = () => 0.99; // Ensure clean catch without random drop or appeal
  try {
    ctrl.step(0.02);
  } finally {
    Math.random = prevRng;
  }
  assert.equal(ctrl.phase, 'dead_ball');
  const holders = ctrl.fielders.filter((f) => f.hasBall);
  assert.equal(holders.length, 1, 'Exactly one fielder must hold the ball after a catch');
  assert.equal(holders[0].id, midOff.id);
  assert.ok(Math.hypot(ctrl.ball.pos.x - midOff.pos.x, ctrl.ball.pos.z - midOff.pos.z) <= 0.35);
});

test('striker and non-striker run in opposite directions and always finish at opposite ends', () => {
  const ctrl = new CricketMatchController();
  ctrl.startNewMatch({
    mode: 'quick',
    oversLimit: 2,
    playerTeamId: TEAMS[0].id,
    opponentTeamId: TEAMS[1].id,
    initialRole: 'batting',
    autoplay: false,
  });

  // Move ball clear into deep outfield so fielders don't stop it during run tests
  ctrl.phase = 'ball_hit';
  ctrl.ball.active = true;
  ctrl.ball.hitByBat = true;
  ctrl.ball.bounces = 1;
  ctrl.ball.age = 0.5;
  ctrl.ball.pos = { x: 0, y: 0.5, z: -38 };
  ctrl.ball.vel = { x: 0, y: 14, z: -3 };

  // Start Run #1: batter runs 0->1 (batter end -> bowler end), non-striker runs 0->1 (bowler end -> batter end)
  ctrl.callManualRun();
  assert.equal(ctrl.runningState.runInProgress, true);
  assert.equal(ctrl.runningState.targetEnd, 'bowler');

  // Step partway mid-pitch (~0.5 progress): both runners share identical progress (crossing mid-pitch)
  for (let i = 0; i < 22; i++) {
    ctrl.step(0.03);
  }
  assert.ok(ctrl.runningState.batterProgress > 0.35 && ctrl.runningState.batterProgress < 0.75);
  assert.ok(
    Math.abs(ctrl.runningState.batterProgress - ctrl.runningState.nonStrikerProgress) < 1e-9,
    'Mid-run striker & non-striker progress must stay synchronized so they cross from opposite ends',
  );

  // Complete Run #1: both progress reach 1 -> striker at bowler end, non-striker at batter end (NEVER same end)
  for (let i = 0; i < 40 && ctrl.runningState.runInProgress; i++) {
    ctrl.step(0.03);
  }
  assert.equal(ctrl.runningState.runInProgress, false);
  assert.equal(ctrl.runningState.runsCompleted, 1);
  assert.equal(ctrl.runningState.batterProgress, 1);
  assert.equal(ctrl.runningState.nonStrikerProgress, 1);

  // Start Run #2: both turn around back toward original ends (1 -> 0)
  ctrl.callManualRun();
  assert.equal(ctrl.runningState.targetEnd, 'batter');
  for (let i = 0; i < 20; i++) {
    ctrl.step(0.03);
  }
  assert.ok(
    Math.abs(ctrl.runningState.batterProgress - ctrl.runningState.nonStrikerProgress) < 1e-9,
    'Second run must also keep opposite-end progress synchronized',
  );

  for (let i = 0; i < 40 && ctrl.runningState.runInProgress; i++) {
    ctrl.step(0.03);
  }
  assert.equal(ctrl.runningState.runInProgress, false);
  assert.equal(ctrl.runningState.runsCompleted, 2);
  assert.equal(ctrl.runningState.batterProgress, 0);
  assert.equal(ctrl.runningState.nonStrikerProgress, 0);
});

import {
  advancePitchWearAfterDelivery,
  computeLocalPitchSurfaceModifiers,
} from './pitchCondition';

test('multi-over pitch wear builds cracks, footmarks, and scuffs while increasing spin turn in rough zones', () => {
  // 1. Progressive evolution across simulated deliveries in sunshine
  let pitch = buildPitchConditionState('green_top');
  const initialWear = pitch.pitchWear;
  const initialCracks = pitch.crackDensity;
  const initialFootmarks = pitch.footmarkIntensity;

  for (let b = 1; b <= 24; b++) {
    pitch = advancePitchWearAfterDelivery(pitch, {
      pitchX: b % 2 === 0 ? 0.52 : -0.45,
      pitchZ: 5.2 + (b % 3) * 0.2,
      deliveryType: b % 3 === 0 ? 'offspin' : 'fast',
      legalBalls: Math.min(12, b),
      oversLimit: 2,
      inningsNumber: b > 12 ? 2 : 1,
      weatherCondition: 'sunshine',
      isDynamicSurface: true,
    });
  }

  assert.ok(pitch.pitchWear > initialWear + 0.55);
  assert.ok(pitch.crackDensity > initialCracks + 0.5);
  assert.ok(pitch.footmarkIntensity > initialFootmarks + 0.5);
  assert.ok(pitch.roughZones.some((z) => z.kind === 'scuff'));
  assert.ok(
    pitch.condition === 'dusty' || pitch.condition === 'cracked',
    `Expected late-match deck to wear into dusty or cracked, got ${pitch.condition}`,
  );

  // 2. Localized rough/footmark pitch modifier at spinner's outside-off rough vs clean center
  const dustyWorn = buildPitchConditionState('cracked');
  const inRough = computeLocalPitchSurfaceModifiers(dustyWorn, 0.52, 5.25);
  const cleanCenter = computeLocalPitchSurfaceModifiers(
    buildPitchConditionState('flat'),
    0.0,
    5.25,
  );
  assert.equal(inRough.hitRough, true);
  assert.ok(inRough.localSpinBoost > cleanCenter.localSpinBoost + 0.35);

  // 3. Spin delivery pitching into worn rough turns noticeably further than on fresh green top
  const freshDeck = buildPitchConditionState('flat');
  const freshSpinBall = createDeliveryState({
    type: 'offspin',
    targetX: 0.52,
    targetZ: 5.25,
    paceKmh: 86,
    swingAccel: 0.2,
    spinImpulseX: -3.5,
    releaseX: 0.42,
  });
  const roughSpinBall = createDeliveryState({
    type: 'offspin',
    targetX: 0.52,
    targetZ: 5.25,
    paceKmh: 86,
    swingAccel: 0.2,
    spinImpulseX: -3.5,
    releaseX: 0.42,
  });

  for (let i = 0; i < 150; i++) {
    stepBallPhysics(
      freshSpinBall,
      0.01,
      freshDeck.pitchWear,
      freshDeck.bounceMultiplier,
      freshDeck.spinFrictionMultiplier,
      freshDeck,
    );
    stepBallPhysics(
      roughSpinBall,
      0.01,
      dustyWorn.pitchWear,
      dustyWorn.bounceMultiplier,
      dustyWorn.spinFrictionMultiplier,
      dustyWorn,
    );
  }

  assert.ok(
    roughSpinBall.pos.x < freshSpinBall.pos.x - 0.65,
    `Cracked rough must turn off-spin much sharper laterally (cracked x=${roughSpinBall.pos.x.toFixed(
      3,
    )} vs flat x=${freshSpinBall.pos.x.toFixed(3)})`,
  );

  // 4. Trajectory predictor accounts for local pitch rough/cracks consistently
  const spinConfig = {
    type: 'offspin' as const,
    targetX: 0.52,
    targetZ: 5.25,
    paceKmh: 86,
    swingAccel: 0.2,
    spinImpulseX: -3.5,
    releaseX: 0.42,
  };
  const flatPred = predictDeliveryTrajectory(
    spinConfig,
    freshDeck.pitchWear,
    freshDeck.bounceMultiplier,
    freshDeck.spinFrictionMultiplier,
    freshDeck,
  );
  const crackedPred = predictDeliveryTrajectory(
    spinConfig,
    dustyWorn.pitchWear,
    dustyWorn.bounceMultiplier,
    dustyWorn.spinFrictionMultiplier,
    dustyWorn,
  );
  assert.ok(crackedPred[crackedPred.length - 1].x < flatPred[flatPred.length - 1].x - 0.5);
});

import { getBowlerFallOfWickets } from './stats';

test('fallOfWickets records bowler credit and maps bowler-specific wicket falls accurately', () => {
  let inn = createInitialInnings(TEAMS[0].id, TEAMS[1].id, 2);

  // Delivery 1: 4 runs
  inn = applyBallResultToInnings(inn, {
    runs: 4,
    isBoundaryFour: true,
    isBoundarySix: false,
    isWicket: false,
  });
  // Delivery 2: Caught wicket by Bowler 0
  inn = applyBallResultToInnings(inn, {
    runs: 0,
    isBoundaryFour: false,
    isBoundarySix: false,
    isWicket: true,
    dismissalKind: 'caught',
    fielderPositionId: 'mid_off',
    bowlerIdxOverride: 0,
  });
  // Delivery 3: Run out (not credited to bowler)
  inn = applyBallResultToInnings(inn, {
    runs: 1,
    isBoundaryFour: false,
    isBoundarySix: false,
    isWicket: true,
    dismissalKind: 'run_out',
    fielderPositionId: 'cover',
    bowlerIdxOverride: 0,
  });
  // Delivery 4: Bowled wicket by Bowler 1
  inn = applyBallResultToInnings(inn, {
    runs: 0,
    isBoundaryFour: false,
    isBoundarySix: false,
    isWicket: true,
    dismissalKind: 'bowled',
    bowlerIdxOverride: 1,
  });

  assert.equal(inn.fallOfWickets.length, 3);
  assert.equal(inn.fallOfWickets[0].bowlerIdx, 0);
  assert.equal(inn.fallOfWickets[0].bowlerName, inn.bowlers[0].playerName);
  assert.equal(inn.fallOfWickets[1].bowlerIdx, undefined);
  assert.equal(inn.fallOfWickets[1].bowlerName, undefined);
  assert.equal(inn.fallOfWickets[2].bowlerIdx, 1);
  assert.equal(inn.fallOfWickets[2].bowlerName, inn.bowlers[1].playerName);

  const b0Fows = getBowlerFallOfWickets(inn.fallOfWickets, inn.bowlers[0].playerName, 0);
  const b1Fows = getBowlerFallOfWickets(inn.fallOfWickets, inn.bowlers[1].playerName, 1);
  assert.equal(b0Fows.length, 1);
  assert.equal(b0Fows[0].wicketNumber, 1);
  assert.equal(b0Fows[0].runs, 4);
  assert.equal(b1Fows.length, 1);
  assert.equal(b1Fows[0].wicketNumber, 3);

  // Legacy entries without bowlerName/bowlerIdx still match cleanly and exclude run outs
  const legacyFow = [
    { wicketNumber: 1, runs: 12, oversText: '1.2', batterName: 'A. Batter', dismissalText: 'c Fielder b J. Archer' },
    { wicketNumber: 2, runs: 19, oversText: '2.1', batterName: 'B. Batter', dismissalText: 'run out (M. Wood)' },
    { wicketNumber: 3, runs: 25, oversText: '2.4', batterName: 'C. Batter', dismissalText: 'c & b J. Archer' },
  ];
  assert.equal(getBowlerFallOfWickets(legacyFow, 'J. Archer').length, 2);
  assert.equal(getBowlerFallOfWickets(legacyFow, 'M. Wood').length, 0);
});

test('FixtureGenerator produces fair circle round-robin schedules & arbitrary knockout brackets', () => {
  // 4-team double round-robin = 12 unique matches with balanced pair frequencies & max 2-match round cadence
  const doubleRR = FixtureGenerator.generateRoundRobin(['t1', 't2', 't3', 't4'], { legs: 2 });
  assert.equal(doubleRR.length, 12);
  const pairCounts = new Map<string, number>();
  for (const fx of doubleRR) {
    assert.notEqual(fx.teamAId, fx.teamBId);
    const key = [fx.teamAId, fx.teamBId].sort().join(':');
    pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
  }
  assert.equal(pairCounts.size, 6);
  for (const count of pairCounts.values()) {
    assert.equal(count, 2, 'Every pair plays twice across double round robin');
  }

  // With 6 teams, zero consecutive back-to-back appearances occur anywhere across rounds/legs
  const sixTeamDoubleRR = FixtureGenerator.generateRoundRobin(['t1', 't2', 't3', 't4', 't5', 't6'], { legs: 2 });
  assert.equal(sixTeamDoubleRR.length, 30);
  for (let i = 1; i < sixTeamDoubleRR.length; i++) {
    const prev = sixTeamDoubleRR[i - 1];
    const curr = sixTeamDoubleRR[i];
    const shared = [curr.teamAId, curr.teamBId].filter(
      (id) => id === prev.teamAId || id === prev.teamBId,
    );
    assert.equal(shared.length, 0, `Back-to-back team detected between match ${i} and ${i + 1}`);
  }

  // 5-team odd round-robin = C(5, 2) = 10 matches, 5-team single-elimination = 4 matches (with 3 byes)
  const oddRR = FixtureGenerator.generateRoundRobin(['a', 'b', 'c', 'd', 'e'], { legs: 1 });
  assert.equal(oddRR.length, 10);

  const ko5 = FixtureGenerator.generateSingleElimination(['a', 'b', 'c', 'd', 'e']);
  assert.equal(ko5.length, 4, '5-team single elimination must contain exactly N-1 = 4 matches');
  assert.equal(ko5[ko5.length - 1].stage, 'FINAL');
});

test('PointsTable computes ICC cricket NRR (all-out overs rule), handles ties/washouts, and sorts by Pts -> NRR -> H2H', () => {
  // All-out team batting only 10.0 of 20.0 overs gets charged full 20.0 overs in NRR denominator
  const nrr = calculateCricketNRR(180, 120, 120, 120);
  assert.ok(Math.abs(nrr - 3.0) < 1e-6);
  assert.equal(formatNRR(nrr), '+3.000');

  // Verify PointsTable adjusts balls to full oversLimit when allOut === true
  const allOutTable = new PointsTable({ teamIds: ['a', 'b'], oversLimit: 20 });
  allOutTable.recalculate([
    {
      id: 'ao1',
      matchNumber: 1,
      round: 'League 1',
      stage: 'LEAGUE',
      leg: 1,
      status: 'COMPLETED',
      teamAId: 'a',
      teamBId: 'b',
      teamARef: { kind: 'team', teamId: 'a' },
      teamBRef: { kind: 'team', teamId: 'b' },
      countsForStandings: true,
      outcome: 'WIN',
      winnerId: 'a',
      advancingTeamId: 'a',
      teamAScore: { teamId: 'a', runs: 180, wickets: 4, legalBalls: 120, allOut: false },
      teamBScore: { teamId: 'b', runs: 100, wickets: 10, legalBalls: 60, allOut: true },
      summary: 'A won by 80 runs',
    },
  ]);
  const aoRows = allOutTable.getStandings();
  assert.equal(aoRows[0].ballsBowledForNRR, 120, 'Team A opponent bowled all out in 10 ov still counts full 20 ov (120 balls) in NRR');
  assert.ok(Math.abs(aoRows[0].nrr - 4.0) < 1e-6);

  const teams = ['ind', 'aus', 'eng', 'rsa'];
  const pt = new PointsTable({
    teamIds: teams,
    oversLimit: 20,
    teamRatings: { ind: 80, aus: 85, eng: 90, rsa: 88 },
  });

  // Scenario: IND & AUS finish tied on 3 pts AND identical 0.000 NRR, with IND winning direct H2H
  const fixtures: TournamentFixture[] = [
    {
      id: 'm1',
      matchNumber: 1,
      round: 'League 1',
      stage: 'LEAGUE',
      leg: 1,
      status: 'COMPLETED',
      teamAId: 'ind',
      teamBId: 'aus',
      teamARef: { kind: 'team', teamId: 'ind' },
      teamBRef: { kind: 'team', teamId: 'aus' },
      countsForStandings: true,
      outcome: 'WIN',
      winnerId: 'ind',
      advancingTeamId: 'ind',
      teamAScore: { teamId: 'ind', runs: 160, wickets: 5, legalBalls: 120, allOut: false },
      teamBScore: { teamId: 'aus', runs: 140, wickets: 7, legalBalls: 120, allOut: false },
      summary: 'IND won by 20 runs',
    },
    {
      id: 'm2',
      matchNumber: 2,
      round: 'League 2',
      stage: 'LEAGUE',
      leg: 1,
      status: 'COMPLETED',
      teamAId: 'ind',
      teamBId: 'eng',
      teamARef: { kind: 'team', teamId: 'ind' },
      teamBRef: { kind: 'team', teamId: 'eng' },
      countsForStandings: true,
      outcome: 'WIN',
      winnerId: 'eng',
      advancingTeamId: 'eng',
      teamAScore: { teamId: 'ind', runs: 140, wickets: 7, legalBalls: 120, allOut: false },
      teamBScore: { teamId: 'eng', runs: 160, wickets: 5, legalBalls: 120, allOut: false },
      summary: 'ENG won by 20 runs',
    },
    {
      id: 'm3',
      matchNumber: 3,
      round: 'League 3',
      stage: 'LEAGUE',
      leg: 1,
      status: 'COMPLETED',
      teamAId: 'aus',
      teamBId: 'rsa',
      teamARef: { kind: 'team', teamId: 'aus' },
      teamBRef: { kind: 'team', teamId: 'rsa' },
      countsForStandings: true,
      outcome: 'WIN',
      winnerId: 'aus',
      advancingTeamId: 'aus',
      teamAScore: { teamId: 'aus', runs: 160, wickets: 5, legalBalls: 120, allOut: false },
      teamBScore: { teamId: 'rsa', runs: 140, wickets: 7, legalBalls: 120, allOut: false },
      summary: 'AUS won by 20 runs',
    },
    // Washout: IND & RSA +1 pt each, NRR stays untouched at 0.000 for IND
    {
      id: 'm4',
      matchNumber: 4,
      round: 'League 4',
      stage: 'LEAGUE',
      leg: 1,
      status: 'COMPLETED',
      teamAId: 'ind',
      teamBId: 'rsa',
      teamARef: { kind: 'team', teamId: 'ind' },
      teamBRef: { kind: 'team', teamId: 'rsa' },
      countsForStandings: true,
      outcome: 'WASHED_OUT',
      winnerId: null,
      advancingTeamId: null,
      teamAScore: null,
      teamBScore: null,
      summary: 'Washed out',
    },
    // Tie: AUS & ENG +1 pt each (150 vs 150 -> AUS NRR stays 0.000!)
    {
      id: 'm5',
      matchNumber: 5,
      round: 'League 5',
      stage: 'LEAGUE',
      leg: 1,
      status: 'COMPLETED',
      teamAId: 'aus',
      teamBId: 'eng',
      teamARef: { kind: 'team', teamId: 'aus' },
      teamBRef: { kind: 'team', teamId: 'eng' },
      countsForStandings: true,
      outcome: 'TIE',
      winnerId: null,
      advancingTeamId: null,
      teamAScore: { teamId: 'aus', runs: 150, wickets: 6, legalBalls: 120, allOut: false },
      teamBScore: { teamId: 'eng', runs: 150, wickets: 8, legalBalls: 120, allOut: false },
      summary: 'Match tied',
    },
  ];

  pt.recalculate(fixtures);
  const rows = pt.getStandings();
  assert.equal(rows[0].teamId, 'eng', 'ENG leads on positive NRR (+0.500) with 3 pts');
  assert.equal(rows[0].points, 3);
  assert.equal(rows[1].teamId, 'ind', 'IND (3 pts, NRR 0.000) beats AUS (3 pts, NRR 0.000) on Head-to-Head despite lower rating');
  assert.equal(rows[2].teamId, 'aus');
  assert.equal(rows[3].teamId, 'rsa');
  assert.equal(rows[3].noResult, 1);
  assert.equal(rows[3].points, 1);
});

test('PagePlayoffStrategy executes full 4-team state machine and seeds #1 straight to Final vs Winner(#2 vs #3)', () => {
  const t = new Tournament({
    format: 'page_playoff',
    teamIds: ['ind', 'aus', 'eng', 'rsa'],
    teamRatings: { ind: 92, aus: 89, eng: 86, rsa: 83 },
    teamShortNames: { ind: 'MUM', aus: 'MEL', eng: 'LON', rsa: 'CAP' },
    legs: 1,
    oversLimit: 20,
    seed: 1042,
  });

  assert.equal(t.getStatus(), 'LEAGUE_STAGE');
  const initialFixtures = t.getFixtures();
  assert.equal(initialFixtures.length, 8, '4-team 1x leg Page Playoff = 6 league + Eliminator Qualifier + Final');

  // Verify match state machine SCHEDULED -> IN_PROGRESS -> COMPLETED on fixture 0
  const firstId = initialFixtures[0].id;
  assert.equal(t.getFixtureById(firstId)?.status, 'SCHEDULED');
  const started = t.startMatch(firstId);
  assert.equal(started.status, 'IN_PROGRESS');

  // Simulate all 6 league matches
  for (let i = 0; i < 6; i++) {
    const next = t.getNextScheduledMatch();
    assert.ok(next && next.countsForStandings);
    t.simulateMatch(next.id);
  }

  assert.equal(t.getStatus(), 'PLAYOFFS');
  const standings = t.getStandings();
  const playoffBracket = t.getPlayoffBracket();
  assert.equal(playoffBracket.length, 2);

  const qualifier = playoffBracket[0];
  const finalFixture = playoffBracket[1];
  assert.equal(qualifier.round, 'Eliminator Qualifier');
  assert.equal(qualifier.teamAId, standings[1].teamId, '#2 seeded into Eliminator Qualifier');
  assert.equal(qualifier.teamBId, standings[2].teamId, '#3 seeded into Eliminator Qualifier');
  assert.equal(finalFixture.teamAId, standings[0].teamId, '#1 goes straight to Final');
  assert.equal(finalFixture.teamBId, '', 'Finalist 2 awaits Eliminator Qualifier winner');

  // Play Eliminator Qualifier -> moves to FINAL stage and populates Final.teamBId
  const qualResult = t.simulateMatch(qualifier.id);
  assert.equal(t.getStatus(), 'FINAL');
  const updatedFinal = t.getFixtureById(finalFixture.id)!;
  assert.equal(updatedFinal.teamBId, qualResult.advancingTeamId);

  // Play Final -> COMPLETED and champion crowned
  const finalRes = t.simulateMatch(finalFixture.id);
  assert.equal(t.getStatus(), 'COMPLETED');
  assert.equal(t.getChampionId(), finalRes.winnerId);

  const demo = runTournamentSimulationDemo('page_playoff');
  assert.equal(demo.tournament.getStatus(), 'COMPLETED');
  assert.ok(demo.summaryText.includes('Eliminator Qualifier'));
});

test('IPLPlayoffStrategy seeds Q1 (#1v#2), Elim (#3v#4), Q2 (Loser Q1 v Winner Elim), Final & handles playoff edge cases', () => {
  const demo = runTournamentSimulationDemo('ipl_playoff');
  const t = demo.tournament;
  assert.equal(t.getStatus(), 'COMPLETED');
  assert.ok(t.getChampionId());

  const standings = t.getStandings();
  const playoffs = t.getPlayoffBracket();
  assert.equal(playoffs.length, 4);
  const [q1, elim, q2, finalFx] = playoffs;

  assert.equal(q1.teamAId, standings[0].teamId);
  assert.equal(q1.teamBId, standings[1].teamId);
  assert.equal(elim.teamAId, standings[2].teamId);
  assert.equal(elim.teamBId, standings[3].teamId);

  const expectedQ2A = q1.winnerId === q1.teamAId ? q1.teamBId : q1.teamAId;
  assert.equal(q2.teamAId, expectedQ2A, 'Qualifier 2 takes Loser of Qualifier 1');
  assert.equal(q2.teamBId, elim.advancingTeamId, 'Qualifier 2 takes Winner of Eliminator');
  assert.equal(finalFx.teamAId, q1.advancingTeamId, 'Final takes Winner of Qualifier 1');
  assert.equal(finalFx.teamBId, q2.advancingTeamId, 'Final takes Winner of Qualifier 2');
  assert.equal(t.getChampionId(), finalFx.advancingTeamId);

  // Edge case: Super Over tie in Q1 and washout in Final (higher league seed wins Final)
  const edge = new Tournament({
    format: 'ipl_playoff',
    teamIds: ['ind', 'aus', 'eng', 'rsa'],
    teamRatings: { ind: 92, aus: 88, eng: 85, rsa: 82 },
    legs: 1,
    oversLimit: 20,
    seed: 77,
  });
  for (let i = 0; i < 6; i++) {
    edge.simulateNextMatch();
  }
  const topSeed = edge.getStandings()[0].teamId;
  const secondSeed = edge.getStandings()[1].teamId;
  const thirdSeed = edge.getStandings()[2].teamId;

  // Q1 ties -> secondSeed wins Super Over -> topSeed drops to Q2
  edge.simulateMatch('q1', { outcomeOverride: 'TIE', superOverWinnerIdOverride: secondSeed });
  assert.equal(edge.getFixtureById('q1')?.advancingTeamId, secondSeed);
  assert.equal(edge.getFixtureById('final')?.teamAId, secondSeed);
  assert.equal(edge.getFixtureById('q2')?.teamAId, topSeed);

  // Eliminator washes out -> higher league seed (#3) advances
  edge.simulateMatch('elim', { outcomeOverride: 'WASHED_OUT' });
  assert.equal(edge.getFixtureById('elim')?.advancingTeamId, thirdSeed);
  assert.equal(edge.getFixtureById('q2')?.teamBId, thirdSeed);

  // Q2 won by topSeed; Final washes out -> higher league seed between finalists wins title
  edge.simulateMatch('q2', { winnerIdOverride: topSeed });
  edge.simulateMatch('final', { outcomeOverride: 'WASHED_OUT' });
  assert.equal(edge.getStatus(), 'COMPLETED');
  assert.equal(edge.getChampionId(), topSeed, 'Washed-out Final awards trophy to higher-seeded finalist');
});

test('GroupKnockoutStrategy & custom registerTournamentStrategy extensibility work cleanly', () => {
  const gk = new Tournament({
    format: 'group_knockout',
    teamIds: ['ind', 'aus', 'eng', 'rsa', 'pak', 'nzl'],
    legs: 1,
    oversLimit: 20,
    seed: 99,
  });
  const groupStd = gk.getGroupStandings();
  assert.equal(groupStd.A.length, 3);
  assert.equal(groupStd.B.length, 3);
  gk.simulateAll();
  assert.equal(gk.getStatus(), 'COMPLETED');
  assert.ok(gk.getChampionId());

  const bracket = gk.getPlayoffBracket();
  assert.equal(bracket.length, 3);
  assert.equal(bracket[0].teamAId, gk.getStandings('A')[0].teamId);
  assert.equal(bracket[0].teamBId, gk.getStandings('B')[1].teamId);
  assert.equal(bracket[1].teamAId, gk.getStandings('B')[0].teamId);
  assert.equal(bracket[1].teamBId, gk.getStandings('A')[1].teamId);

  // Extensibility test: plug in a custom 2-team Best-of-1 Final strategy without editing Tournament
  const customStrategy: ITournamentStrategy = {
    id: 'one_off_showcase' as any,
    label: 'One-Off Showcase',
    description: 'Single showcase final',
    minTeams: 2,
    maxTeams: 2,
    supportsLegs: false,
    hasLeagueStage: false,
    validateConfig(cfg) {
      if (cfg.teamIds.length !== 2) throw new Error('Needs 2 teams');
    },
    buildFixtures(cfg) {
      return [
        FixtureGenerator.createSeededKnockoutFixture({
          id: 'showcase_final',
          matchNumber: 1,
          round: 'Final',
          stage: 'FINAL',
          teamARef: { kind: 'team', teamId: cfg.teamIds[0] },
          teamBRef: { kind: 'team', teamId: cfg.teamIds[1] },
        }),
      ];
    },
    resolvePostStageState({ fixtures }) {
      const f = fixtures[0];
      if (f.status === 'COMPLETED' && (f.advancingTeamId || f.winnerId)) {
        return { status: 'COMPLETED', championId: f.advancingTeamId ?? f.winnerId };
      }
      return { status: 'FINAL', championId: null };
    },
  };
  registerTournamentStrategy(customStrategy);

  const customTourney = new Tournament({
    format: 'one_off_showcase' as any,
    teamIds: ['ind', 'aus'],
    oversLimit: 10,
  });
  assert.equal(customTourney.getStatus(), 'FINAL');
  customTourney.simulateAll();
  assert.equal(customTourney.getStatus(), 'COMPLETED');
  assert.ok(customTourney.getChampionId());
});

test('custom tournament team selection picks exact participating squads and player controlled team', () => {
  const chosenParticipants = ['pak', 'wi', 'sl', 'nzl'];
  const state = createTournamentState('pak', 'page_playoff', 'sl', {
    teamCount: 4,
    legs: 1,
    oversLimit: 10,
    participantTeamIds: chosenParticipants,
  });

  const standingsIds = state.engine!.standings.map((s) => s.teamId).sort();
  assert.deepEqual(standingsIds, [...chosenParticipants].sort());
  assert.equal(state.playerTeamId, 'pak');
  assert.equal(state.matches[state.currentMatchIndex].teamAId, 'pak');

  const ctrl = new CricketMatchController();
  ctrl.startTournament('wi', 5, 'ipl_playoff', 'championship', false, 'sunshine', 'nzl', {
    teamCount: 4,
    legs: 1,
    participantTeamIds: ['wi', 'nzl', 'sl', 'rsa'],
  });
  const snap = ctrl.getSnapshot();
  assert.equal(snap.battingTeam.id, 'wi');
  const ctrlTeams = snap.tournament!.engine!.standings.map((s) => s.teamId).sort();
  assert.deepEqual(ctrlTeams, ['nzl', 'rsa', 'sl', 'wi']);
});

test('spoken broadcast commentary builds localized lines and syncs commentaryEnabled setting', () => {
  assert.equal(DEFAULT_GAMEPLAY_SETTINGS.commentaryEnabled, true);

  const enSix = buildSpokenCommentaryLine({
    lang: 'en',
    strikerName: 'R. Sharma',
    bowlerName: 'M. Starc',
    runs: 6,
    isWicket: false,
    isBoundarySix: true,
  });
  assert.match(enSix, /Six! R\. Sharma launches M\. Starc/);

  const enFour = buildSpokenCommentaryLine({
    lang: 'en',
    strikerName: 'V. Kohli',
    bowlerName: 'P. Cummins',
    runs: 4,
    isWicket: false,
    isBoundaryFour: true,
    shotLabel: 'Cover Drive',
  });
  assert.match(enFour, /Four runs! V\. Kohli finds the boundary with a crisp Cover Drive/);

  const hiWicket = buildSpokenCommentaryLine({
    lang: 'hi',
    strikerName: 'S. Gill',
    bowlerName: 'S. Afridi',
    runs: 0,
    isWicket: true,
    dismissalText: 'BOWLED!',
  });
  assert.match(hiWicket, /क्लीन बोल्ड/);

  const esRunOut = buildSpokenCommentaryLine({
    lang: 'es',
    strikerName: 'J. Buttler',
    bowlerName: 'R. Khan',
    runs: 0,
    isWicket: true,
    dismissalText: 'RUN OUT!',
  });
  assert.match(esRunOut, /Fuera/);

  const enWide = buildSpokenCommentaryLine({
    lang: 'en',
    strikerName: 'A. Markram',
    bowlerName: 'J. Bumrah',
    runs: 1,
    isWicket: false,
    isWide: true,
  });
  assert.match(enWide, /Wide ball/);

  const enSingle = buildSpokenCommentaryLine({
    lang: 'en',
    strikerName: 'K. Williamson',
    bowlerName: 'J. Hazlewood',
    runs: 1,
    isWicket: false,
  });
  assert.match(enSingle, /Quick single/);

  const enDot = buildSpokenCommentaryLine({
    lang: 'en',
    strikerName: 'B. Azam',
    bowlerName: 'J. Archer',
    runs: 0,
    isWicket: false,
  });
  assert.match(enDot, /Tight delivery/);

  // Controller syncs gameplay settings into cricketAudio safely in headless Node
  const ctrl = new CricketMatchController();
  ctrl.setGameplaySettings({ commentaryEnabled: false });
  assert.equal(cricketAudio.isCommentaryEnabled(), false);
  ctrl.setGameplaySettings({ commentaryEnabled: true });
  assert.equal(cricketAudio.isCommentaryEnabled(), true);
  assert.doesNotThrow(() => cricketAudio.speakCommentary(enSix, 'en', 'high'));
  assert.doesNotThrow(() => cricketAudio.stopCommentary());
});


