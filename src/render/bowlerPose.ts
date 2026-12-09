import type { BowlingActionStyle, InningsPhase, UmpireSignalType } from '../game/types';

export interface BowlerPoseInput {
  phase: InningsPhase;
  action: BowlingActionStyle;
  runUpProgress: number; // 0..1
  followThroughTimeSec: number; // >= 0 after release, < 0 when inactive
  elapsed: number;
  releaseX: number;
  startZ: number;
  restX: number;
  restZ: number;
  isCelebrating: boolean;
  umpireSignal: UmpireSignalType;
  fielderTargetPos?: { x: number; z: number } | null;
}

export interface BowlerPose {
  rootX: number;
  rootY: number;
  rootZ: number;
  rootYaw: number;
  pelvisY: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  leftLegX: number;
  leftKneeX: number;
  rightLegX: number;
  rightKneeX: number;
  leftArmX: number;
  leftArmZ: number;
  leftElbowX: number;
  rightArmX: number;
  rightArmZ: number;
  rightElbowX: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/**
 * Computes the bowler's world body X offset from the ball's release X so the
 * right bowling hand aligns naturally with ball release and stays clear of stumps/umpire.
 */
export function resolveBowlerBodyX(releaseX: number): number {
  return releaseX >= 0 ? releaseX + 0.22 : releaseX - 0.22;
}

/**
 * Computes the ball height (meters) while held in the bowler's hand during run-up,
 * reaching 2.08m cleanly at p = 1.0 to match createDeliveryState() with zero release pop.
 */
export function computeRunUpBallHandHeight(p: number, action: BowlingActionStyle): number {
  const c = clamp01(p);
  if (c < 0.66) {
    // Carried comfortably near chest/waist while pumping arms on approach
    return 1.08 + Math.abs(Math.sin(c * Math.PI * (action === 'spin_loop' ? 6 : 9))) * 0.14;
  }
  const dp = (c - 0.66) / 0.34;
  if (dp < 0.45) {
    // Windup drops slightly behind hip before swinging overhead
    const u = dp / 0.45;
    return lerp(1.12, 0.88, Math.sin(u * Math.PI * 0.5));
  }
  const up = (dp - 0.45) / 0.55;
  const peakHeight = action === 'whippy_sling' ? 1.84 : action === 'spin_loop' ? 2.0 : 2.08;
  return lerp(0.88, peakHeight, smoothstep(up));
}

function getReleaseArmAngles(action: BowlingActionStyle): { armX: number; armZ: number } {
  switch (action) {
    case 'whippy_sling':
      return { armX: -3.12, armZ: 0.66 };
    case 'high_arm':
      return { armX: -3.55, armZ: 0.05 };
    case 'spin_loop':
      return { armX: -3.38, armZ: 0.24 };
    case 'classic_side':
    default:
      return { armX: -3.48, armZ: 0.12 };
  }
}

export function computeBowlerPose(input: BowlerPoseInput): BowlerPose {
  const runX = resolveBowlerBodyX(input.releaseX);
  const { armX: releaseArmX, armZ: releaseArmZ } = getReleaseArmAngles(input.action);

  // 1. Wicket / Match Celebration
  if (input.isCelebrating) {
    const bHop = Math.abs(Math.sin(input.elapsed * 8.2)) * 0.36;
    const pump = Math.sin(input.elapsed * 11) * 0.25;
    return {
      rootX: input.restX,
      rootY: bHop,
      rootZ: input.restZ,
      rootYaw: Math.PI,
      pelvisY: 0.84,
      torsoPitch: -0.08,
      torsoYaw: 0,
      torsoRoll: 0,
      headPitch: -0.1,
      headYaw: 0,
      leftLegX: 0.18,
      leftKneeX: -0.5 * (bHop / 0.36),
      rightLegX: 0.05,
      rightKneeX: -0.38 * (bHop / 0.36),
      leftArmX: 2.35 - pump,
      leftArmZ: -0.14,
      leftElbowX: 0.25,
      rightArmX: 2.45 + pump,
      rightArmZ: 0.14,
      rightElbowX: 0.25,
    };
  }

  // 2. Active Appeal toward Umpire
  if (input.umpireSignal === 'appealing') {
    const shake = Math.sin(input.elapsed * 12) * 0.14;
    return {
      rootX: input.restX,
      rootY: 0,
      rootZ: input.restZ,
      rootYaw: Math.PI,
      pelvisY: 0.83,
      torsoPitch: -0.14,
      torsoYaw: -0.25,
      torsoRoll: 0,
      headPitch: -0.06,
      headYaw: -0.25,
      leftLegX: 0.14,
      leftKneeX: -0.28,
      rightLegX: 0.14,
      rightKneeX: -0.28,
      leftArmX: 2.25 - shake,
      leftArmZ: -0.16,
      leftElbowX: 0.22,
      rightArmX: 2.35 + shake,
      rightArmZ: 0.16,
      rightElbowX: 0.22,
    };
  }

  // 3. Run-Up & Delivery Coil -> Overhead Release
  if (input.phase === 'run_up') {
    const p = clamp01(input.runUpProgress);
    const isSpin = input.action === 'spin_loop';
    const zPos = lerp(input.startZ, -9.85, p);
    const stride = Math.sin(p * Math.PI * (isSpin ? 6 : 9));

    if (p < 0.66) {
      return {
        rootX: runX,
        rootY: 0,
        rootZ: zPos,
        rootYaw: Math.PI,
        pelvisY: 0.83 + Math.abs(Math.cos(p * Math.PI * (isSpin ? 6 : 9))) * 0.045,
        torsoPitch: isSpin ? -0.14 : -0.2,
        torsoYaw: stride * 0.08,
        torsoRoll: 0,
        headPitch: 0.14,
        headYaw: 0,
        leftLegX: stride * (isSpin ? 0.45 : 0.68),
        leftKneeX: stride > 0 ? -0.32 : -0.92,
        rightLegX: -stride * (isSpin ? 0.45 : 0.68),
        rightKneeX: -stride > 0 ? -0.32 : -0.92,
        leftArmX: -stride * 0.48 + 0.22,
        leftArmZ: -0.12,
        leftElbowX: 1.25,
        rightArmX: stride * 0.48 + 0.22,
        rightArmZ: 0.12,
        rightElbowX: 1.28,
      };
    }

    // Delivery bound, side-on coil, non-bowling arm high, right arm over the top
    const dp = (p - 0.66) / 0.34;
    const strideAt66 = Math.sin(0.66 * Math.PI * (isSpin ? 6 : 9));
    const approachRightArm = strideAt66 * 0.48 + 0.22;
    const approachLeftArm = -strideAt66 * 0.48 + 0.22;

    // Hop smoothly around dp = 0.28..0.65, brace front foot toward release
    const hop = dp < 0.7 ? Math.sin((dp / 0.7) * Math.PI) * 0.15 : 0;
    const coil = Math.sin(clamp01(dp * 1.1) * Math.PI);

    // Bowling arm swings smoothly backward (-0 -> -PI/2 -> -PI overhead -> releaseArmX)
    const armPhase = smoothstep(dp);
    const rightArmX = lerp(approachRightArm, releaseArmX, armPhase);
    const rightArmZ = lerp(0.12, releaseArmZ, smoothstep(dp));
    const rightElbowX = lerp(1.2, 0.14, smoothstep(dp * 1.5));

    // Left (front) arm reaches high toward batter around dp=0.45, then pulls down cleanly
    const leftArmX =
      dp < 0.55
        ? lerp(approachLeftArm, 2.32, smoothstep(dp / 0.55))
        : lerp(2.32, 0.75, smoothstep((dp - 0.55) / 0.45));

    const brace = smoothstep((dp - 0.5) / 0.5);
    return {
      rootX: runX,
      rootY: hop,
      rootZ: zPos,
      rootYaw: Math.PI,
      pelvisY: 0.84 - brace * 0.04,
      torsoPitch: lerp(-0.18, -0.28, brace),
      torsoYaw: -0.46 * coil,
      torsoRoll: (input.action === 'whippy_sling' ? 0.22 : 0.1) * coil,
      headPitch: 0.18,
      headYaw: 0.34 * coil,
      leftLegX: lerp(strideAt66 * 0.5, 0.62, brace),
      leftKneeX: lerp(-0.4, -0.24, brace),
      rightLegX: lerp(-strideAt66 * 0.5, -0.48, brace),
      rightKneeX: lerp(-0.55, -0.46, brace),
      leftArmX,
      leftArmZ: -0.14,
      leftElbowX: lerp(1.1, 0.65, dp),
      rightArmX,
      rightArmZ,
      rightElbowX,
    };
  }

  // 4. Kinetic Follow-Through immediately after Ball Release (zero snap / zero statue!)
  if (
    input.followThroughTimeSec >= 0 &&
    input.followThroughTimeSec < 1.9 &&
    (input.phase === 'ball_in_flight' || input.phase === 'ball_hit' || input.phase === 'dead_ball')
  ) {
    const t = input.followThroughTimeSec;
    const ftMove = clamp01(t / 1.15);
    const easeMove = 1 - (1 - ftMove) * (1 - ftMove);
    const ftArm = smoothstep(t / 0.46);
    const ftSettle = smoothstep((t - 1.05) / 0.85);

    const sideStep = runX >= 0 ? 0.22 : -0.22;
    const peakZ = -6.95;
    const peakX = runX + sideStep;
    const settleX = input.fielderTargetPos?.x ?? input.restX;
    const settleZ = input.fielderTargetPos?.z ?? input.restZ;

    // Decelerate from (-9.85, runX) -> (-6.95, peakX), then ease cleanly to settle position
    const zPos =
      t < 1.15
        ? lerp(-9.85, peakZ, easeMove)
        : lerp(peakZ, settleZ, ftSettle);
    const xPos =
      t < 1.15
        ? lerp(runX, peakX, easeMove)
        : lerp(peakX, settleX, ftSettle);

    // 3 decelerating follow-through strides settling into alert crouch
    const strideDecay = 1 - ftMove * 0.8;
    const stride = Math.sin(ftMove * Math.PI * 3.0) * strideDecay;

    // Bowling arm sweeps cleanly forward-down across left hip, then eases to modular idle guard (0.46 rad === 0.46 - 2*PI)
    const followArmSweep = lerp(releaseArmX, -5.95, ftArm);
    const rightArmX = lerp(followArmSweep, 0.46 - Math.PI * 2, ftSettle);
    const rightArmZ = lerp(lerp(releaseArmZ, -0.26, ftArm), 0.12, ftSettle);
    const rightElbowX = lerp(lerp(0.14, 1.05, ftArm), 0.95, ftSettle);

    const leftArmX = lerp(
      lerp(0.75, -0.35 * stride + 0.45, smoothstep(t / 0.5)),
      0.42,
      ftSettle,
    );

    const strideLeftLeg = lerp(0.62, stride * 0.58 + 0.08, smoothstep(t / 0.28));
    const strideRightLeg = lerp(-0.48, -stride * 0.58 + 0.08, smoothstep(t / 0.28));
    const strideLeftKnee = stride > 0 ? -0.34 : -0.78 * strideDecay - 0.16;
    const strideRightKnee = -stride > 0 ? -0.34 : -0.78 * strideDecay - 0.16;

    return {
      rootX: xPos,
      rootY: 0,
      rootZ: zPos,
      rootYaw: Math.PI,
      pelvisY: lerp(0.83 + Math.abs(stride) * 0.03, 0.83, ftSettle),
      torsoPitch: lerp(lerp(-0.34, -0.1, smoothstep(t / 1.1)), -0.12, ftSettle),
      torsoYaw: lerp(0.32, 0.0, smoothstep(t / 0.85)),
      torsoRoll: 0,
      headPitch: lerp(0.16, 0.08, ftSettle),
      headYaw: 0,
      leftLegX: lerp(strideLeftLeg, 0.12, ftSettle),
      leftKneeX: lerp(strideLeftKnee, -0.24, ftSettle),
      rightLegX: lerp(strideRightLeg, 0.12, ftSettle),
      rightKneeX: lerp(strideRightKnee, -0.24, ftSettle),
      leftArmX,
      leftArmZ: lerp(-0.14, -0.12, ftSettle),
      leftElbowX: 0.95,
      rightArmX,
      rightArmZ,
      rightElbowX,
    };
  }

  // 5. Pre-Delivery (Athletic Ready Stance at Top of Bowling Mark!)
  if (input.phase === 'pre_delivery') {
    const breathe = Math.sin(input.elapsed * 2.4) * 0.03;
    return {
      rootX: runX,
      rootY: 0,
      rootZ: input.startZ,
      rootYaw: Math.PI,
      pelvisY: 0.84 + breathe * 0.25,
      torsoPitch: -0.09,
      torsoYaw: 0,
      torsoRoll: 0,
      headPitch: 0.06,
      headYaw: 0,
      leftLegX: 0.1,
      leftKneeX: -0.2,
      rightLegX: -0.08,
      rightKneeX: -0.14,
      leftArmX: 0.44 + breathe,
      leftArmZ: -0.1,
      leftElbowX: 1.18,
      rightArmX: 0.52 - breathe,
      rightArmZ: 0.1,
      rightElbowX: 1.32,
    };
  }

  // 6. Active Fielding / Dead-Ball Alert Stance (Athletic Crouch, Never Rigid Arms-Down Statue)
  const targetX = input.fielderTargetPos?.x ?? input.restX;
  const targetZ = input.fielderTargetPos?.z ?? input.restZ;
  const idleBreathe = Math.sin(input.elapsed * 2.8) * 0.025;
  return {
    rootX: targetX,
    rootY: 0,
    rootZ: targetZ,
    rootYaw: Math.PI,
    pelvisY: 0.83,
    torsoPitch: -0.12,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch: 0.08,
    headYaw: 0,
    leftLegX: 0.12,
    leftKneeX: -0.24,
    rightLegX: 0.12,
    rightKneeX: -0.24,
    leftArmX: 0.42 + idleBreathe,
    leftArmZ: -0.12,
    leftElbowX: 0.95,
    rightArmX: 0.46 - idleBreathe,
    rightArmZ: 0.12,
    rightElbowX: 0.95,
  };
}
