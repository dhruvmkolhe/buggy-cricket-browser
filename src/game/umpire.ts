import type {
  UmpireAppealReason,
  UmpireSignalType,
  UmpireState,
} from './types';

export const APPEAL_DURATION_SEC = 1.15;
export const DECISION_HOLD_SEC = 1.75;

export function createInitialUmpireState(): UmpireState {
  return {
    signal: 'idle',
    appealStage: 'none',
    appealReason: null,
    decision: null,
    outProbability: 0,
    stageTimer: 0,
    stageDuration: APPEAL_DURATION_SEC,
    signalTimer: 0,
    appealsTotal: 0,
    outsGiven: 0,
    notOutsGiven: 0,
  };
}

export interface AppealEvaluationInput {
  ballX: number;
  ballY: number;
  hasBouncedOnPitch: boolean;
  pitchX?: number | null;
  batterHand?: 'RHB' | 'LHB';
  isWide: boolean;
  isNoBall: boolean;
  isCatchAppeal?: boolean;
  isEdge?: boolean;
  minBatDistanceM?: number;
  shotOffered?: boolean;
  rng?: () => number;
}

export interface AppealEvaluationResult {
  shouldAppeal: boolean;
  reason: UmpireAppealReason | null;
  outProbability: number;
}

/**
 * Evaluates whether a delivery merits an umpire appeal and calculates
 * the probability of an 'Out' vs 'Not Out' decision.
 * Supports pitched deliveries, dipping full tosses, handedness, and caught-behind nicks.
 */
export function evaluateAppealContext(input: AppealEvaluationInput): AppealEvaluationResult {
  const rng = input.rng ?? Math.random;

  if (input.isNoBall || input.isWide) {
    return { shouldAppeal: false, reason: null, outProbability: 0 };
  }

  // Close catch / bump-ball or edge catch review
  if (input.isCatchAppeal) {
    const checkChance = input.isEdge ? 0.55 : 0.25;
    if (rng() < checkChance) {
      return {
        shouldAppeal: true,
        reason: 'close_catch',
        outProbability: input.isEdge ? 0.68 : 0.72,
      };
    }
    return { shouldAppeal: false, reason: null, outProbability: 0 };
  }

  const absX = Math.abs(input.ballX);
  const handSign = input.batterHand === 'LHB' ? -1 : 1;
  const offSignX = input.ballX * handSign;
  const pitchOffSignX =
    typeof input.pitchX === 'number' ? input.pitchX * handSign : null;
  const pitchedOutsideLeg = pitchOffSignX !== null && pitchOffSignX < -0.155;
  const impactOutsideOffWithShot = offSignX > 0.15 && Boolean(input.shotOffered);

  // Close LBW shout (pitched deliveries OR low/dipping full tosses hitting pads)
  const lbwHeightEligible = input.hasBouncedOnPitch ? input.ballY <= 0.96 : input.ballY <= 0.80;
  if (lbwHeightEligible && absX <= 0.36) {
    const triggerChance = absX <= 0.20 ? 0.85 : 0.56;
    if (rng() < triggerChance) {
      let outProb = absX <= 0.16 && input.ballY <= 0.74 ? 0.64 : 0.38;
      if (pitchedOutsideLeg || offSignX < -0.155 || impactOutsideOffWithShot) {
        // Still allow occasional human umpire error on close shouts
        outProb = 0.22;
      }
      return {
        shouldAppeal: true,
        reason: 'lbw',
        outProbability: outProb,
      };
    }
  }

  // Close caught-behind nick shout past off/leg stump or thin graze past bat
  const nearBat = (input.minBatDistanceM ?? 1.0) <= 0.22;
  if (
    input.isEdge ||
    (absX > 0.24 && absX <= 0.62 && input.ballY >= 0.22 && input.ballY <= 1.32) ||
    (nearBat && input.shotOffered)
  ) {
    const nickTrigger = input.isEdge ? 0.78 : nearBat && input.shotOffered ? 0.42 : 0.28;
    if (rng() < nickTrigger) {
      return {
        shouldAppeal: true,
        reason: 'caught_behind',
        outProbability: input.isEdge ? 0.72 : 0.30,
      };
    }
  }

  return { shouldAppeal: false, reason: null, outProbability: 0 };
}

export function startUmpireAppeal(
  current: UmpireState,
  reason: UmpireAppealReason,
  outProbability: number,
  durationSec = APPEAL_DURATION_SEC,
): UmpireState {
  return {
    ...current,
    signal: 'appealing',
    appealStage: 'appealing',
    appealReason: reason,
    decision: null,
    outProbability: Math.max(0.05, Math.min(0.95, outProbability)),
    stageTimer: durationSec,
    stageDuration: durationSec,
    signalTimer: 0,
    appealsTotal: current.appealsTotal + 1,
  };
}

export interface UmpireStepResult {
  umpire: UmpireState;
  decisionTriggered: 'out' | 'not_out' | null;
}

export function stepUmpireTimers(
  current: UmpireState,
  dt: number,
  rng: () => number = Math.random,
): UmpireStepResult {
  if (dt <= 0) {
    return { umpire: current, decisionTriggered: null };
  }

  if (current.appealStage === 'appealing') {
    const nextTimer = Math.max(0, current.stageTimer - dt);
    if (nextTimer <= 0) {
      const decision: 'out' | 'not_out' = rng() < current.outProbability ? 'out' : 'not_out';
      return {
        decisionTriggered: decision,
        umpire: {
          ...current,
          signal: decision,
          appealStage: 'decided',
          decision,
          stageTimer: 0,
          signalTimer: DECISION_HOLD_SEC,
          outsGiven: current.outsGiven + (decision === 'out' ? 1 : 0),
          notOutsGiven: current.notOutsGiven + (decision === 'not_out' ? 1 : 0),
        },
      };
    }
    return {
      decisionTriggered: null,
      umpire: {
        ...current,
        stageTimer: nextTimer,
      },
    };
  }

  if (current.signal !== 'idle' && current.signalTimer > 0) {
    const nextSigTimer = Math.max(0, current.signalTimer - dt);
    if (nextSigTimer <= 0) {
      return {
        decisionTriggered: null,
        umpire: {
          ...current,
          signal: 'idle',
          appealStage: 'none',
          appealReason: null,
          decision: null,
          signalTimer: 0,
        },
      };
    }
    return {
      decisionTriggered: null,
      umpire: {
        ...current,
        signalTimer: nextSigTimer,
      },
    };
  }

  return { umpire: current, decisionTriggered: null };
}

export function setUmpireDeliverySignal(
  current: UmpireState,
  signal: Extract<UmpireSignalType, 'four' | 'six' | 'wide' | 'out'>,
  holdSec = 1.45,
): UmpireState {
  return {
    ...current,
    signal,
    appealStage: 'none',
    appealReason: null,
    decision: signal === 'out' ? 'out' : null,
    stageTimer: 0,
    signalTimer: holdSec,
  };
}

export function formatAppealReasonLabel(reason: UmpireAppealReason | null): string {
  if (reason === 'lbw') return 'LBW Appeal';
  if (reason === 'caught_behind') return 'Caught Behind';
  if (reason === 'close_catch') return 'Fair Catch Check';
  if (reason === 'run_out') return 'Run Out Check';
  if (reason === 'stumped') return 'Stumping Check';
  return 'Umpire Appeal';
}
