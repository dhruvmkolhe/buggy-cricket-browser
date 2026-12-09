import { clamp } from '../game/physics';
import type { FielderState } from '../game/types';

export interface FielderAnimState {
  smoothedPosX: number;
  smoothedPosZ: number;
  smoothedSpeed: number;
  smoothedYaw: number;
  bankRoll: number;
  forwardAccel: number;
  gaitPhase: number;
  wIdle: number;
  wJog: number;
  wSprint: number;
  wDive: number;
  wSlide: number;
  wDiveCatch: number;
  wRecover: number;
  wThrow: number;
  wDirectHitThrow: number;
  wAppeal: number;
  wCelebrate: number;
}

export interface FielderPoseAngles {
  posX: number;
  posZ: number;
  rootHopY: number;
  yaw: number;
  pelvisY: number;
  pelvisPitch: number;
  pelvisRoll: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  leftArmX: number;
  leftArmZ: number;
  leftElbowX: number;
  rightArmX: number;
  rightArmZ: number;
  rightElbowX: number;
  leftLegX: number;
  leftLegZ: number;
  leftKneeX: number;
  rightLegX: number;
  rightLegZ: number;
  rightKneeX: number;
  shadowZ: number;
  shadowScaleX: number;
  shadowScaleZ: number;
}

export interface FielderBlendInput {
  fielder: FielderState;
  dt: number;
  elapsed: number;
  fielderIndex: number;
  lookX: number;
  lookZ: number;
  ballX: number;
  isCelebrating: boolean;
  isAppealing: boolean;
}

function damp(cur: number, tgt: number, rate: number, dt: number): number {
  return cur + (tgt - cur) * (1 - Math.exp(-rate * dt));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dampAngle(cur: number, tgt: number, rate: number, dt: number): number {
  const diff = normalizeAngle(tgt - cur);
  return normalizeAngle(cur + diff * (1 - Math.exp(-rate * dt)));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createFielderAnimState(x = 0, z = 0, yaw = 0): FielderAnimState {
  return {
    smoothedPosX: x,
    smoothedPosZ: z,
    smoothedSpeed: 0,
    smoothedYaw: yaw,
    bankRoll: 0,
    forwardAccel: 0,
    gaitPhase: 0,
    wIdle: 1,
    wJog: 0,
    wSprint: 0,
    wDive: 0,
    wSlide: 0,
    wDiveCatch: 0,
    wRecover: 0,
    wThrow: 0,
    wDirectHitThrow: 0,
    wAppeal: 0,
    wCelebrate: 0,
  };
}

export function createFielderPoseAngles(): FielderPoseAngles {
  return {
    posX: 0,
    posZ: 0,
    rootHopY: 0,
    yaw: 0,
    pelvisY: 0.81,
    pelvisPitch: 0,
    pelvisRoll: 0,
    torsoPitch: -0.18,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch: 0.14,
    headYaw: 0,
    leftArmX: 0.42,
    leftArmZ: 0.08,
    leftElbowX: 0.75,
    rightArmX: 0.42,
    rightArmZ: -0.08,
    rightElbowX: 0.75,
    leftLegX: 0.22,
    leftLegZ: -0.13,
    leftKneeX: -0.44,
    rightLegX: 0.22,
    rightLegZ: 0.13,
    rightKneeX: -0.44,
    shadowZ: 0,
    shadowScaleX: 1,
    shadowScaleZ: 1,
  };
}

export function stepFielderBlendTree(
  anim: FielderAnimState,
  out: FielderPoseAngles,
  input: FielderBlendInput,
): FielderPoseAngles {
  const { fielder: f, elapsed, fielderIndex } = input;
  const dt = clamp(input.dt, 0.0001, 0.08);
  const baseMaxSpeed =
    (f.role === 'bowler' ? 4.6 : f.role === 'keeper' ? 6.6 : 8.2) * (f.speedScale ?? 1.0);

  // Teleport guard for ball reset / field preset edits (>3.5m instant jump)
  const posJump = Math.hypot(f.pos.x - anim.smoothedPosX, f.pos.z - anim.smoothedPosZ);
  if (posJump > 3.5) {
    anim.smoothedPosX = f.pos.x;
    anim.smoothedPosZ = f.pos.z;
    anim.smoothedSpeed = Math.hypot(f.vel.x, f.vel.z);
    anim.bankRoll = 0;
    anim.forwardAccel = 0;
  } else {
    anim.smoothedPosX = damp(anim.smoothedPosX, f.pos.x, 30, dt);
    anim.smoothedPosZ = damp(anim.smoothedPosZ, f.pos.z, 30, dt);
  }

  const rawSpeed = Math.hypot(f.vel.x, f.vel.z);
  const speedRate = rawSpeed > anim.smoothedSpeed ? 14 : 11;
  anim.smoothedSpeed = damp(anim.smoothedSpeed, rawSpeed, speedRate, dt);
  const normSpeed = clamp(anim.smoothedSpeed / Math.max(1, baseMaxSpeed), 0, 1.15);

  // Smooth facing yaw blending between ball-watch direction and sprint velocity direction
  const watchYaw = Math.atan2(-(input.lookX - anim.smoothedPosX), -(input.lookZ - anim.smoothedPosZ));
  let targetYaw = watchYaw;
  if (f.diving && f.headingAngle !== undefined) {
    targetYaw = f.headingAngle;
  } else if (rawSpeed > 0.2) {
    const moveYaw = Math.atan2(-f.vel.x, -f.vel.z);
    const moveBlend = smoothstep(0.2, 1.35, rawSpeed);
    targetYaw = normalizeAngle(watchYaw + normalizeAngle(moveYaw - watchYaw) * moveBlend);
  }
  const prevYaw = anim.smoothedYaw;
  anim.smoothedYaw = dampAngle(anim.smoothedYaw, targetYaw, f.diving ? 24 : 14, dt);

  // Lateral banking into turns and forward/back pitch for acceleration vs braking
  const yawDelta = normalizeAngle(anim.smoothedYaw - prevYaw);
  const yawRate = clamp(yawDelta / dt, -7, 7);
  const targetBank = !f.diving ? clamp(-yawRate * (normSpeed * 0.042), -0.18, 0.18) : 0;
  anim.bankRoll = damp(anim.bankRoll, targetBank, 10, dt);

  const forwardX = -Math.sin(anim.smoothedYaw);
  const forwardZ = -Math.cos(anim.smoothedYaw);
  const rawForwardAccel =
    f.accel !== undefined ? f.accel.x * forwardX + f.accel.z * forwardZ : 0;
  anim.forwardAccel = damp(anim.forwardAccel, clamp(rawForwardAccel, -16, 16), 10, dt);

  // Continuous 1D locomotion blend space: Idle <-> Jog <-> Sprint (sum always equals 1.0)
  const targetIdle = 1 - smoothstep(0.03, 0.25, normSpeed);
  const targetSprint = smoothstep(0.42, 0.9, normSpeed);
  const targetJog = Math.max(0, 1 - targetIdle - targetSprint);
  const wSum = targetIdle + targetJog + targetSprint || 1;
  anim.wIdle = damp(anim.wIdle, targetIdle / wSum, 14, dt);
  anim.wJog = damp(anim.wJog, targetJog / wSum, 14, dt);
  anim.wSprint = damp(anim.wSprint, targetSprint / wSum, 14, dt);
  const locNorm = anim.wIdle + anim.wJog + anim.wSprint || 1;
  const wIdle = anim.wIdle / locNorm;
  const wJog = anim.wJog / locNorm;
  const wSprint = anim.wSprint / locNorm;

  // Continuous integrated gait phase (no elapsed*speed phase jumping!)
  if (normSpeed > 0.025) {
    const strideOmega = 5.4 + 9.8 * Math.min(1.15, normSpeed);
    anim.gaitPhase = (anim.gaitPhase + strideOmega * dt) % (Math.PI * 2);
  }
  const stride = Math.sin(anim.gaitPhase);
  const bounce = Math.abs(Math.cos(anim.gaitPhase));

  // Action layer weights with smooth cross-fades across variants
  const variant = f.actionVariant;
  const isSlide = f.diving && (variant === 'boundary_slide' || f.locomotionState === 'slide');
  const isDiveCatch = f.diving && (variant === 'dive_catch' || f.locomotionState === 'dive_catch');
  const isStandardDive = f.diving && !isSlide && !isDiveCatch;
  const isRecovering = !f.diving && (f.recoverTimer ?? 0) > 0;
  const isDirectHitThrow =
    !f.diving &&
    (f.throwTimer ?? 0) > 0 &&
    (variant === 'direct_hit_throw' || f.locomotionState === 'direct_hit_throw');
  const isStandardThrow = !f.diving && (f.throwTimer ?? 0) > 0 && !isDirectHitThrow;

  anim.wDive = damp(anim.wDive, isStandardDive ? 1 : 0, isStandardDive ? 20 : 11, dt);
  anim.wSlide = damp(anim.wSlide, isSlide ? 1 : 0, isSlide ? 22 : 11, dt);
  anim.wDiveCatch = damp(anim.wDiveCatch, isDiveCatch ? 1 : 0, isDiveCatch ? 22 : 11, dt);
  anim.wRecover = damp(anim.wRecover, isRecovering ? 1 : 0, 14, dt);
  anim.wThrow = damp(anim.wThrow, isStandardThrow ? 1 : 0, isStandardThrow ? 20 : 10, dt);
  anim.wDirectHitThrow = damp(
    anim.wDirectHitThrow,
    isDirectHitThrow ? 1 : 0,
    isDirectHitThrow ? 22 : 10,
    dt,
  );
  anim.wAppeal = damp(anim.wAppeal, input.isAppealing ? 1 : 0, 14, dt);
  anim.wCelebrate = damp(anim.wCelebrate, input.isCelebrating ? 1 : 0, 10, dt);

  // 1. Base idle pose (keeper crouch vs outfielder ready stance)
  const readySway = Math.sin(elapsed * 2.6 + fielderIndex * 0.9) * 0.015;
  const isKeeper = f.role === 'keeper';
  const idlePelvisY = isKeeper ? 0.62 : 0.81 + readySway;
  const idleTorsoPitch = isKeeper ? -0.48 : -0.18;
  const idleHeadPitch = isKeeper ? 0.38 : 0.14;
  const idleHeadYaw = isKeeper ? clamp(input.ballX * 0.25, -0.35, 0.35) : 0;
  const idleLegX = isKeeper ? 1.04 : 0.22;
  const idleLegZ = isKeeper ? 0.18 : 0.13;
  const idleKneeX = isKeeper ? -1.24 : -0.44;
  const idleArmX = isKeeper ? 0.86 : 0.42;
  const idleArmZ = isKeeper ? 0.16 : 0.08;
  const idleElbowX = isKeeper ? 0.72 : 0.75;

  // 2. Jog pose (upright relaxed chase / return home)
  const jogPelvisY = 0.835 + bounce * 0.028;
  const jogTorsoPitch = -0.12;
  const jogTorsoYaw = -stride * 0.08;
  const jogHeadPitch = 0.11;
  const jogLeftLegX = stride * 0.46;
  const jogRightLegX = -stride * 0.46;
  const jogLeftKneeX = stride > 0 ? -0.26 : -0.68;
  const jogRightKneeX = -stride > 0 ? -0.26 : -0.68;
  const jogRightArmX = -stride * 0.42 + 0.12;
  const jogLeftArmX = stride * 0.42 + 0.12;
  const jogElbowX = 1.05;

  // 3. Sprint pose (athletic forward drive, deep knee cycle, vigorous arm pump)
  const sprintPelvisY = 0.815 + bounce * 0.048;
  const sprintTorsoPitch = -0.24;
  const sprintTorsoYaw = -stride * 0.15;
  const sprintHeadPitch = 0.17;
  const sprintLeftLegX = stride * 0.8;
  const sprintRightLegX = -stride * 0.8;
  const sprintLeftKneeX = stride > 0 ? -0.28 : -1.08;
  const sprintRightKneeX = -stride > 0 ? -0.28 : -1.08;
  const sprintRightArmX = -stride * 0.7 + 0.16;
  const sprintLeftArmX = stride * 0.7 + 0.16;
  const sprintElbowX = 1.28;

  // Blend locomotion nodes + subtle drive/braking lean
  const movingMix = wJog + wSprint;
  const accelNorm = clamp(anim.forwardAccel / 12, -1, 1);
  // Positive accel -> lean forward (-pitch); negative accel (braking) -> brace back (+pitch) & sink hips
  const accelTorsoOffset = -accelNorm * 0.11 * movingMix;
  const brakeSink = Math.max(0, -accelNorm) * 0.045 * movingMix;

  out.pelvisY = idlePelvisY * wIdle + jogPelvisY * wJog + sprintPelvisY * wSprint - brakeSink;
  out.pelvisPitch = 0;
  out.pelvisRoll = anim.bankRoll * 0.45;
  out.torsoPitch =
    idleTorsoPitch * wIdle + jogTorsoPitch * wJog + sprintTorsoPitch * wSprint + accelTorsoOffset;
  out.torsoYaw = jogTorsoYaw * wJog + sprintTorsoYaw * wSprint;
  out.torsoRoll = anim.bankRoll;
  out.headPitch = idleHeadPitch * wIdle + jogHeadPitch * wJog + sprintHeadPitch * wSprint;
  out.headYaw = idleHeadYaw * wIdle;
  out.leftLegX = idleLegX * wIdle + jogLeftLegX * wJog + sprintLeftLegX * wSprint;
  out.rightLegX = idleLegX * wIdle + jogRightLegX * wJog + sprintRightLegX * wSprint;
  out.leftLegZ = -idleLegZ * wIdle - 0.05 * movingMix;
  out.rightLegZ = idleLegZ * wIdle + 0.05 * movingMix;
  out.leftKneeX = idleKneeX * wIdle + jogLeftKneeX * wJog + sprintLeftKneeX * wSprint;
  out.rightKneeX = idleKneeX * wIdle + jogRightKneeX * wJog + sprintRightKneeX * wSprint;
  out.leftArmX = idleArmX * wIdle + jogLeftArmX * wJog + sprintLeftArmX * wSprint;
  out.rightArmX = idleArmX * wIdle + jogRightArmX * wJog + sprintRightArmX * wSprint;
  out.leftArmZ = idleArmZ * wIdle - 0.1 * movingMix;
  out.rightArmZ = -idleArmZ * wIdle + 0.1 * movingMix;
  out.leftElbowX = idleElbowX * wIdle + jogElbowX * wJog + sprintElbowX * wSprint;
  out.rightElbowX = idleElbowX * wIdle + jogElbowX * wJog + sprintElbowX * wSprint;
  out.shadowZ = 0;
  out.shadowScaleX = 1;
  out.shadowScaleZ = 1;

  // 4. Post-dive turf push-up recovery layer (bridges horizontal dive back into upright stride)
  if (anim.wRecover > 0.005) {
    const w = anim.wRecover;
    out.pelvisY = lerp(out.pelvisY, 0.56, w);
    out.pelvisPitch = lerp(out.pelvisPitch, -0.44, w);
    out.torsoPitch = lerp(out.torsoPitch, -0.24, w);
    out.torsoYaw = lerp(out.torsoYaw, 0, w);
    out.headPitch = lerp(out.headPitch, 0.36, w);
    out.leftArmX = lerp(out.leftArmX, 1.18, w);
    out.rightArmX = lerp(out.rightArmX, 1.18, w);
    out.leftArmZ = lerp(out.leftArmZ, -0.18, w);
    out.rightArmZ = lerp(out.rightArmZ, 0.18, w);
    out.leftElbowX = lerp(out.leftElbowX, 0.45, w);
    out.rightElbowX = lerp(out.rightElbowX, 0.45, w);
    out.leftLegX = lerp(out.leftLegX, 0.56, w);
    out.rightLegX = lerp(out.rightLegX, 0.34, w);
    out.leftKneeX = lerp(out.leftKneeX, -0.92, w);
    out.rightKneeX = lerp(out.rightKneeX, -0.7, w);
  }

  // 5. Horizontal chest-down dive layer
  if (anim.wDive > 0.005) {
    const w = anim.wDive;
    out.pelvisY = lerp(out.pelvisY, 0.22, w);
    out.pelvisPitch = lerp(out.pelvisPitch, -1.26, w);
    out.pelvisRoll = lerp(out.pelvisRoll, 0, w);
    out.torsoPitch = lerp(out.torsoPitch, -0.08, w);
    out.torsoYaw = lerp(out.torsoYaw, 0, w);
    out.torsoRoll = lerp(out.torsoRoll, 0, w);
    out.headPitch = lerp(out.headPitch, 0.72, w);
    out.headYaw = lerp(out.headYaw, 0, w);
    out.rightArmX = lerp(out.rightArmX, 2.88, w);
    out.rightArmZ = lerp(out.rightArmZ, 0.16, w);
    out.leftArmX = lerp(out.leftArmX, 2.66, w);
    out.leftArmZ = lerp(out.leftArmZ, -0.22, w);
    out.rightElbowX = lerp(out.rightElbowX, 0.14, w);
    out.leftElbowX = lerp(out.leftElbowX, 0.28, w);
    out.leftLegX = lerp(out.leftLegX, 0.18, w);
    out.rightLegX = lerp(out.rightLegX, 0.04, w);
    out.leftLegZ = lerp(out.leftLegZ, -0.08, w);
    out.rightLegZ = lerp(out.rightLegZ, 0.08, w);
    out.leftKneeX = lerp(out.leftKneeX, -0.45, w);
    out.rightKneeX = lerp(out.rightKneeX, -0.22, w);
    out.shadowZ = lerp(out.shadowZ, -0.35, w);
    out.shadowScaleX = lerp(out.shadowScaleX, 1.05, w);
    out.shadowScaleZ = lerp(out.shadowScaleZ, 1.65, w);
  }

  // 5b. Boundary sliding stop layer (low hip-skimming sideways slide, extended lead leg, tucked trail knee)
  if (anim.wSlide > 0.005) {
    const w = anim.wSlide;
    const sp = clamp(1 - (f.diveTimer ?? 0) / Math.max(0.1, f.diveDuration ?? 0.5), 0, 1);
    const settle = smoothstep(0.08, 0.3, sp) * (1 - 0.18 * smoothstep(0.82, 1.0, sp));
    out.pelvisY = lerp(out.pelvisY, 0.28 + (1 - settle) * 0.14, w);
    out.pelvisPitch = lerp(out.pelvisPitch, -0.52 * settle, w);
    out.pelvisRoll = lerp(out.pelvisRoll, 0.84 * settle, w);
    out.torsoPitch = lerp(out.torsoPitch, 0.24, w);
    out.torsoYaw = lerp(out.torsoYaw, -0.44 * settle, w);
    out.torsoRoll = lerp(out.torsoRoll, 0.34 * settle, w);
    out.headPitch = lerp(out.headPitch, 0.28, w);
    out.headYaw = lerp(out.headYaw, 0.38 * settle, w);
    out.rightArmX = lerp(out.rightArmX, 1.98, w);
    out.rightArmZ = lerp(out.rightArmZ, 0.44, w);
    out.rightElbowX = lerp(out.rightElbowX, 0.2, w);
    out.leftArmX = lerp(out.leftArmX, -0.46, w);
    out.leftArmZ = lerp(out.leftArmZ, -0.56, w);
    out.leftElbowX = lerp(out.leftElbowX, 0.68, w);
    out.leftLegX = lerp(out.leftLegX, 1.18, w);
    out.leftLegZ = lerp(out.leftLegZ, -0.18, w);
    out.leftKneeX = lerp(out.leftKneeX, -0.14, w);
    out.rightLegX = lerp(out.rightLegX, 0.72, w);
    out.rightLegZ = lerp(out.rightLegZ, 0.34, w);
    out.rightKneeX = lerp(out.rightKneeX, -1.52, w);
    out.shadowZ = lerp(out.shadowZ, -0.22, w);
    out.shadowScaleX = lerp(out.shadowScaleX, 1.45, w);
    out.shadowScaleZ = lerp(out.shadowScaleZ, 1.38, w);
  }

  // 5c. Spectacular airborne diving catch layer (parabolic elevation, arched chest, two-hand catch reach)
  let diveCatchHopY = 0;
  if (anim.wDiveCatch > 0.005) {
    const w = anim.wDiveCatch;
    const dp = clamp(1 - (f.diveTimer ?? 0) / Math.max(0.1, f.diveDuration ?? 0.49), 0, 1);
    const airArc = Math.sin(dp * Math.PI);
    const diveApex = clamp((f.diveHeight ?? 0.95) * 0.56, 0.38, 0.96);
    diveCatchHopY = airArc * diveApex * w;
    const tuckOnGrab = smoothstep(0.46, 0.82, dp);

    out.pelvisY = lerp(out.pelvisY, 0.33, w);
    out.pelvisPitch = lerp(out.pelvisPitch, -1.36 + Math.cos(dp * Math.PI) * 0.16, w);
    out.pelvisRoll = lerp(out.pelvisRoll, 0.24 * airArc, w);
    out.torsoPitch = lerp(out.torsoPitch, 0.14, w);
    out.torsoYaw = lerp(out.torsoYaw, 0.08 * airArc, w);
    out.torsoRoll = lerp(out.torsoRoll, 0.12 * airArc, w);
    out.headPitch = lerp(out.headPitch, 0.78, w);
    out.headYaw = lerp(out.headYaw, 0, w);
    out.rightArmX = lerp(out.rightArmX, lerp(2.98, 2.35, tuckOnGrab), w);
    out.leftArmX = lerp(out.leftArmX, lerp(2.92, 2.3, tuckOnGrab), w);
    out.rightArmZ = lerp(out.rightArmZ, lerp(0.1, -0.04, tuckOnGrab), w);
    out.leftArmZ = lerp(out.leftArmZ, lerp(-0.1, 0.04, tuckOnGrab), w);
    out.rightElbowX = lerp(out.rightElbowX, lerp(0.08, 0.52, tuckOnGrab), w);
    out.leftElbowX = lerp(out.leftElbowX, lerp(0.08, 0.52, tuckOnGrab), w);
    out.leftLegX = lerp(out.leftLegX, -0.22, w);
    out.rightLegX = lerp(out.rightLegX, 0.08, w);
    out.leftLegZ = lerp(out.leftLegZ, -0.1, w);
    out.rightLegZ = lerp(out.rightLegZ, 0.1, w);
    out.leftKneeX = lerp(out.leftKneeX, -0.34, w);
    out.rightKneeX = lerp(out.rightKneeX, -0.18, w);
    out.shadowZ = lerp(out.shadowZ, -0.38, w);
    out.shadowScaleX = lerp(out.shadowScaleX, 1.0 - airArc * 0.2, w);
    out.shadowScaleZ = lerp(out.shadowScaleZ, 1.6 - airArc * 0.25, w);
  }

  // 6. Standard throw release & follow-through layer
  if (anim.wThrow > 0.005) {
    const w = anim.wThrow;
    const tp = clamp(1 - (f.throwTimer ?? 0) / Math.max(0.1, f.throwDuration ?? 0.42), 0, 1);
    const armPhaseX = tp < 0.45 ? lerp(1.6, 2.68, tp / 0.45) : lerp(2.68, 0.45, (tp - 0.45) / 0.55);
    const elbowPhaseX = tp < 0.45 ? 0.95 : 0.22;
    out.pelvisY = lerp(out.pelvisY, 0.8, w);
    out.torsoPitch = lerp(out.torsoPitch, -0.26 * Math.sin(tp * Math.PI), w);
    out.torsoYaw = lerp(out.torsoYaw, -0.5 + tp * 1.0, w);
    out.headPitch = lerp(out.headPitch, 0.15, w);
    out.rightArmX = lerp(out.rightArmX, armPhaseX, w);
    out.rightArmZ = lerp(out.rightArmZ, 0.25, w);
    out.rightElbowX = lerp(out.rightElbowX, elbowPhaseX, w);
    out.leftArmX = lerp(out.leftArmX, 0.48, w);
    out.leftArmZ = lerp(out.leftArmZ, -0.15, w);
    out.leftElbowX = lerp(out.leftElbowX, 0.85, w);
    out.leftLegX = lerp(out.leftLegX, 0.45, w);
    out.rightLegX = lerp(out.rightLegX, -0.28, w);
    out.leftKneeX = lerp(out.leftKneeX, -0.52, w);
    out.rightKneeX = lerp(out.rightKneeX, -0.25, w);
  }

  // 6b. Direct-hit sling run-out throw layer (coiled gather -> explosive shoulder whip -> follow-through)
  if (anim.wDirectHitThrow > 0.005) {
    const w = anim.wDirectHitThrow;
    const tp = clamp(1 - (f.throwTimer ?? 0) / Math.max(0.1, f.throwDuration ?? 0.52), 0, 1);
    let rArmX = 0.35;
    let rArmZ = 0.92;
    let rElbowX = 1.42;
    let lArmX = 1.45;
    let lElbowX = 0.18;
    let tYaw = -1.05;
    let tPitch = -0.18;
    let rLegX = -0.46;

    if (tp < 0.34) {
      const c = tp / 0.34;
      rArmX = lerp(0.8, 0.35, c);
      rArmZ = lerp(0.2, 0.92, c);
      rElbowX = lerp(0.8, 1.42, c);
      lArmX = lerp(0.5, 1.45, c);
      lElbowX = lerp(0.7, 0.18, c);
      tYaw = lerp(-0.2, -1.05, c);
      tPitch = lerp(-0.1, -0.18, c);
      rLegX = lerp(-0.1, -0.46, c);
    } else if (tp < 0.62) {
      const r = (tp - 0.34) / 0.28;
      rArmX = lerp(0.35, 2.86, Math.min(1, r * 1.35));
      rArmZ = lerp(0.92, 0.28, r);
      rElbowX = lerp(1.42, 0.14, r);
      lArmX = lerp(1.45, -0.18, r);
      lElbowX = lerp(0.18, 1.32, r);
      tYaw = lerp(-1.05, 0.72, r);
      tPitch = lerp(-0.18, -0.42, r);
      rLegX = lerp(-0.46, -0.18, r);
    } else {
      const foll = (tp - 0.62) / 0.38;
      rArmX = lerp(2.86, 0.36, foll);
      rArmZ = lerp(0.28, -0.12, foll);
      rElbowX = lerp(0.14, 0.45, foll);
      lArmX = lerp(-0.18, 0.32, foll);
      lElbowX = lerp(1.32, 0.9, foll);
      tYaw = lerp(0.72, 0.24, foll);
      tPitch = lerp(-0.42, -0.14, foll);
      rLegX = lerp(-0.18, 0.32, foll);
    }

    out.pelvisY = lerp(out.pelvisY, 0.74, w);
    out.torsoPitch = lerp(out.torsoPitch, tPitch, w);
    out.torsoYaw = lerp(out.torsoYaw, tYaw, w);
    out.torsoRoll = lerp(out.torsoRoll, 0.16 * Math.sin(tp * Math.PI), w);
    out.headPitch = lerp(out.headPitch, 0.22, w);
    out.headYaw = lerp(out.headYaw, -tYaw * 0.45, w);
    out.rightArmX = lerp(out.rightArmX, rArmX, w);
    out.rightArmZ = lerp(out.rightArmZ, rArmZ, w);
    out.rightElbowX = lerp(out.rightElbowX, rElbowX, w);
    out.leftArmX = lerp(out.leftArmX, lArmX, w);
    out.leftArmZ = lerp(out.leftArmZ, -0.22, w);
    out.leftElbowX = lerp(out.leftElbowX, lElbowX, w);
    out.leftLegX = lerp(out.leftLegX, 0.62, w);
    out.leftKneeX = lerp(out.leftKneeX, -0.58, w);
    out.rightLegX = lerp(out.rightLegX, rLegX, w);
    out.rightKneeX = lerp(out.rightKneeX, -0.38, w);
  }

  // 7. Appeal layer (keeper / slip)
  if (anim.wAppeal > 0.005) {
    const w = anim.wAppeal;
    out.pelvisY = lerp(out.pelvisY, 0.82, w);
    out.torsoPitch = lerp(out.torsoPitch, -0.16, w);
    out.torsoYaw = lerp(out.torsoYaw, 0, w);
    out.headPitch = lerp(out.headPitch, 0.12, w);
    out.rightArmX = lerp(out.rightArmX, 2.35 + Math.sin(elapsed * 11) * 0.14, w);
    out.leftArmX = lerp(out.leftArmX, 2.22, w);
    out.rightArmZ = lerp(out.rightArmZ, 0.14, w);
    out.leftArmZ = lerp(out.leftArmZ, -0.14, w);
    out.rightElbowX = lerp(out.rightElbowX, 0.22, w);
    out.leftElbowX = lerp(out.leftElbowX, 0.22, w);
    out.leftLegX = lerp(out.leftLegX, 0.25, w);
    out.rightLegX = lerp(out.rightLegX, 0.15, w);
    out.leftKneeX = lerp(out.leftKneeX, -0.45, w);
    out.rightKneeX = lerp(out.rightKneeX, -0.3, w);
  }

  // 8. Wicket celebration layer
  const fHop = Math.abs(Math.sin(elapsed * 7.6 + fielderIndex * 0.7)) * 0.28;
  out.rootHopY = fHop * anim.wCelebrate + diveCatchHopY;
  if (anim.wCelebrate > 0.005) {
    const w = anim.wCelebrate;
    const kneeFold = -0.52 * (fHop / 0.28);
    out.pelvisY = lerp(out.pelvisY, 0.84, w);
    out.torsoPitch = lerp(out.torsoPitch, -0.06, w);
    out.torsoYaw = lerp(out.torsoYaw, 0, w);
    out.headPitch = lerp(out.headPitch, 0.15, w);
    out.rightArmX = lerp(out.rightArmX, 2.4 + Math.sin(elapsed * 9.5 + fielderIndex) * 0.2, w);
    out.leftArmX = lerp(out.leftArmX, 2.28, w);
    out.rightArmZ = lerp(out.rightArmZ, 0.18, w);
    out.leftArmZ = lerp(out.leftArmZ, -0.18, w);
    out.rightElbowX = lerp(out.rightElbowX, 0.28, w);
    out.leftElbowX = lerp(out.leftElbowX, 0.28, w);
    out.leftLegX = lerp(out.leftLegX, 0.24 * (fHop / 0.28), w);
    out.rightLegX = lerp(out.rightLegX, 0.18 * (fHop / 0.28), w);
    out.leftKneeX = lerp(out.leftKneeX, kneeFold, w);
    out.rightKneeX = lerp(out.rightKneeX, kneeFold, w);
  }

  out.posX = anim.smoothedPosX;
  out.posZ = anim.smoothedPosZ;
  out.yaw = anim.smoothedYaw;

  return out;
}
