import { PITCH_CONSTANTS, clamp } from '../game/physics';
import type { BattingStance, ResolvedShotStyle } from '../game/types';

export const BATTER_ARM_UPPER_LEN = 0.225;
export const BATTER_ARM_FOREARM_LEN = 0.235;
export const BATTER_SHOULDER_X = 0.245;
export const BATTER_SHOULDER_Y = 0.47;
export const BATTER_THIGH_LEN = 0.4;
export const BATTER_SHIN_SOLE_LEN = 0.44;
export const BATTER_HIP_DROP_Y = 0.02;

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface QuatTuple {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface BatterAnimState {
  initialized: boolean;
  rootX: number;
  rootY: number;
  rootZ: number;
  rootYaw: number;
  pelvisY: number;
  pelvisYaw: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  leftLegX: number;
  leftLegZ: number;
  leftKneeX: number;
  rightLegX: number;
  rightLegZ: number;
  rightKneeX: number;
  handsX: number;
  handsY: number;
  handsZ: number;
  batDownX: number;
  batDownY: number;
  batDownZ: number;
  batFaceX: number;
  batFaceY: number;
  batFaceZ: number;
  poleLX: number;
  poleLY: number;
  poleLZ: number;
  poleRX: number;
  poleRY: number;
  poleRZ: number;
}

export interface BatterPoseOutput {
  rootX: number;
  rootY: number;
  rootZ: number;
  rootYaw: number;
  pelvisY: number;
  pelvisYaw: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  leftLegX: number;
  leftLegZ: number;
  leftKneeX: number;
  rightLegX: number;
  rightLegZ: number;
  rightKneeX: number;
  leftArmQuat: QuatTuple;
  leftElbowX: number;
  rightArmQuat: QuatTuple;
  rightElbowX: number;
  batPos: Vec3Tuple;
  batQuat: QuatTuple;
  topGrip: Vec3Tuple;
  bottomGrip: Vec3Tuple;
}

export interface BatterPoseInput {
  dt: number;
  elapsed: number;
  stance: BattingStance;
  shotStyle: ResolvedShotStyle;
  shotAngleDeg: number;
  footwork: 'front' | 'back';
  lofted: boolean;
  /** Remaining swing timer in seconds (> 0 when swinging) */
  swingTimerSec: number;
  /** Total duration of active swing in seconds (default 0.68) */
  swingDurationSec: number;
  /** 0..1 pre-delivery / ball-in-flight trigger preload amount */
  preloadAmount: number;
  /** World ball coordinates for subtle head/eye tracking */
  ballX: number;
  ballY: number;
  ballZ: number;
}

interface ShotKeyframe {
  rootOffsetX: number;
  rootOffsetZ: number;
  rootYawDelta: number;
  pelvisYaw: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  leftLegX: number;
  leftLegZ: number;
  leftKneeX: number;
  rightLegX: number;
  rightLegZ: number;
  rightKneeX: number;
  handsX: number;
  handsY: number;
  handsZ: number;
  batDownX: number;
  batDownY: number;
  batDownZ: number;
  batFaceX: number;
  batFaceY: number;
  batFaceZ: number;
  poleLX: number;
  poleLY: number;
  poleLZ: number;
  poleRX: number;
  poleRY: number;
  poleRZ: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function damp(cur: number, tgt: number, rate: number, dt: number): number {
  return cur + (tgt - cur) * (1 - Math.exp(-rate * dt));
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

function normalizeVec3(x: number, y: number, z: number, fx = 0, fy = -1, fz = 0): Vec3Tuple {
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) {
    return { x: fx, y: fy, z: fz };
  }
  const inv = 1 / len;
  return { x: x * inv, y: y * inv, z: z * inv };
}

function crossVec3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Vec3Tuple {
  return {
    x: ay * bz - az * by,
    y: az * bx - ax * bz,
    z: ax * by - ay * bx,
  };
}

/** Converts an orthonormal right-handed basis [X | Y | Z] into a unit quaternion. */
function basisToQuaternion(
  xx: number,
  xy: number,
  xz: number,
  yx: number,
  yy: number,
  yz: number,
  zx: number,
  zy: number,
  zz: number,
  out: QuatTuple,
): void {
  const trace = xx + yy + zz;
  let qx = 0;
  let qy = 0;
  let qz = 0;
  let qw = 1;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    qw = 0.25 / s;
    qx = (yz - zy) * s;
    qy = (zx - xz) * s;
    qz = (xy - yx) * s;
  } else if (xx > yy && xx > zz) {
    const s = 2.0 * Math.sqrt(Math.max(1e-6, 1.0 + xx - yy - zz));
    qw = (yz - zy) / s;
    qx = 0.25 * s;
    qy = (yx + xy) / s;
    qz = (zx + xz) / s;
  } else if (yy > zz) {
    const s = 2.0 * Math.sqrt(Math.max(1e-6, 1.0 + yy - xx - zz));
    qw = (zx - xz) / s;
    qx = (yx + xy) / s;
    qy = 0.25 * s;
    qz = (zy + yz) / s;
  } else {
    const s = 2.0 * Math.sqrt(Math.max(1e-6, 1.0 + zz - xx - yy));
    qw = (xy - yx) / s;
    qx = (zx + xz) / s;
    qy = (zy + yz) / s;
    qz = 0.25 * s;
  }
  const len = Math.hypot(qx, qy, qz, qw) || 1;
  out.x = qx / len;
  out.y = qy / len;
  out.z = qz / len;
  out.w = qw / len;
}

/**
 * Pure 2-bone analytical IK for one cricket arm in torso-local coordinates.
 * Upper arm lies along local -Y; elbow bends around local +X toward local -Z.
 */
export function solveTwoBoneArmIK(
  sx: number,
  sy: number,
  sz: number,
  hx: number,
  hy: number,
  hz: number,
  px: number,
  py: number,
  pz: number,
  outQuat: QuatTuple,
): number {
  const L1 = BATTER_ARM_UPPER_LEN;
  const L2 = BATTER_ARM_FOREARM_LEN;
  const dx = hx - sx;
  const dy = hy - sy;
  const dz = hz - sz;
  const rawDist = Math.hypot(dx, dy, dz);
  const d = clamp(rawDist, 0.09, L1 + L2 - 0.008);
  const dir = normalizeVec3(dx, dy, dz, 0, -1, 0);

  // Law of cosines at shoulder & elbow
  const cosAlpha = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  // Project pole hint orthogonal to shoulder->hand vector
  const pDotD = px * dir.x + py * dir.y + pz * dir.z;
  let nx = px - dir.x * pDotD;
  let ny = py - dir.y * pDotD;
  let nz = pz - dir.z * pDotD;
  if (Math.hypot(nx, ny, nz) < 1e-4) {
    const fb = Math.abs(dir.y) < 0.9 ? crossVec3(dir.x, dir.y, dir.z, 0, 1, 0) : crossVec3(dir.x, dir.y, dir.z, 1, 0, 0);
    nx = fb.x;
    ny = fb.y;
    nz = fb.z;
  }
  const nHat = normalizeVec3(nx, ny, nz, 1, 0, 0);

  // Upper arm unit vector u (shoulder -> elbow)
  const ux = cosAlpha * dir.x + sinAlpha * nHat.x;
  const uy = cosAlpha * dir.y + sinAlpha * nHat.y;
  const uz = cosAlpha * dir.z + sinAlpha * nHat.z;
  const uHat = normalizeVec3(ux, uy, uz, 0, -1, 0);

  // Elbow world position & forearm direction f (elbow -> clamped hand)
  const ex = sx + L1 * uHat.x;
  const ey = sy + L1 * uHat.y;
  const ez = sz + L1 * uHat.z;
  const targetHx = sx + dir.x * d;
  const targetHy = sy + dir.y * d;
  const targetHz = sz + dir.z * d;
  const fHat = normalizeVec3(targetHx - ex, targetHy - ey, targetHz - ez, 0, -1, 0);

  const elbowX = Math.acos(clamp(uHat.x * fHat.x + uHat.y * fHat.y + uHat.z * fHat.z, -1, 1));

  // Construct arm local basis: Y_arm = -uHat, X_arm = normalize(uHat x fHat), Z_arm = X_arm x Y_arm
  const yx = -uHat.x;
  const yy = -uHat.y;
  const yz = -uHat.z;
  const cUF = crossVec3(uHat.x, uHat.y, uHat.z, fHat.x, fHat.y, fHat.z);
  let xAxis: Vec3Tuple;
  if (Math.hypot(cUF.x, cUF.y, cUF.z) < 1e-4) {
    const poleCross = crossVec3(uHat.x, uHat.y, uHat.z, nHat.x, nHat.y, nHat.z);
    xAxis = normalizeVec3(poleCross.x, poleCross.y, poleCross.z, 1, 0, 0);
  } else {
    xAxis = normalizeVec3(cUF.x, cUF.y, cUF.z, 1, 0, 0);
  }
  const zRaw = crossVec3(xAxis.x, xAxis.y, xAxis.z, yx, yy, yz);
  const zAxis = normalizeVec3(zRaw.x, zRaw.y, zRaw.z, 0, 0, 1);

  basisToQuaternion(
    xAxis.x,
    xAxis.y,
    xAxis.z,
    yx,
    yy,
    yz,
    zAxis.x,
    zAxis.y,
    zAxis.z,
    outQuat,
  );

  return elbowX;
}

/**
 * Forward-kinematics helper used in tests to verify hand attachment to the bat handle.
 */
export function computeArmHandPosition(
  side: -1 | 1,
  armQuat: QuatTuple,
  elbowX: number,
): Vec3Tuple {
  const sx = side * BATTER_SHOULDER_X;
  const sy = BATTER_SHOULDER_Y;
  const sz = 0;

  // Forearm endpoint in arm local space after elbow rotation around +X
  const localEx = 0;
  const localEy = -BATTER_ARM_UPPER_LEN - BATTER_ARM_FOREARM_LEN * Math.cos(elbowX);
  const localEz = -BATTER_ARM_FOREARM_LEN * Math.sin(elbowX);

  // Rotate (localEx, localEy, localEz) by armQuat
  const qx = armQuat.x;
  const qy = armQuat.y;
  const qz = armQuat.z;
  const qw = armQuat.w;
  const tx = 2 * (qy * localEz - qz * localEy);
  const ty = 2 * (qz * localEx - qx * localEz);
  const tz = 2 * (qx * localEy - qy * localEx);
  const rx = localEx + qw * tx + (qy * tz - qz * ty);
  const ry = localEy + qw * ty + (qz * tx - qx * tz);
  const rz = localEz + qw * tz + (qx * ty - qy * tx);

  return { x: sx + rx, y: sy + ry, z: sz + rz };
}

function interpolateKeyframes(a: ShotKeyframe, b: ShotKeyframe, t: number, out: ShotKeyframe): void {
  out.rootOffsetX = lerp(a.rootOffsetX, b.rootOffsetX, t);
  out.rootOffsetZ = lerp(a.rootOffsetZ, b.rootOffsetZ, t);
  out.rootYawDelta = lerp(a.rootYawDelta, b.rootYawDelta, t);
  out.pelvisYaw = lerp(a.pelvisYaw, b.pelvisYaw, t);
  out.torsoPitch = lerp(a.torsoPitch, b.torsoPitch, t);
  out.torsoYaw = lerp(a.torsoYaw, b.torsoYaw, t);
  out.torsoRoll = lerp(a.torsoRoll, b.torsoRoll, t);
  out.headPitch = lerp(a.headPitch, b.headPitch, t);
  out.leftLegX = lerp(a.leftLegX, b.leftLegX, t);
  out.leftLegZ = lerp(a.leftLegZ, b.leftLegZ, t);
  out.leftKneeX = lerp(a.leftKneeX, b.leftKneeX, t);
  out.rightLegX = lerp(a.rightLegX, b.rightLegX, t);
  out.rightLegZ = lerp(a.rightLegZ, b.rightLegZ, t);
  out.rightKneeX = lerp(a.rightKneeX, b.rightKneeX, t);
  out.handsX = lerp(a.handsX, b.handsX, t);
  out.handsY = lerp(a.handsY, b.handsY, t);
  out.handsZ = lerp(a.handsZ, b.handsZ, t);
  out.batDownX = lerp(a.batDownX, b.batDownX, t);
  out.batDownY = lerp(a.batDownY, b.batDownY, t);
  out.batDownZ = lerp(a.batDownZ, b.batDownZ, t);
  out.batFaceX = lerp(a.batFaceX, b.batFaceX, t);
  out.batFaceY = lerp(a.batFaceY, b.batFaceY, t);
  out.batFaceZ = lerp(a.batFaceZ, b.batFaceZ, t);
  out.poleLX = lerp(a.poleLX, b.poleLX, t);
  out.poleLY = lerp(a.poleLY, b.poleLY, t);
  out.poleLZ = lerp(a.poleLZ, b.poleLZ, t);
  out.poleRX = lerp(a.poleRX, b.poleRX, t);
  out.poleRY = lerp(a.poleRY, b.poleRY, t);
  out.poleRZ = lerp(a.poleRZ, b.poleRZ, t);
}

function getStanceKeyframe(stance: BattingStance, breath: number): ShotKeyframe {
  const isCrouch = stance === 'crouch';
  const isOpen = stance === 'open';
  const isAgg = stance === 'aggressive';
  return {
    rootOffsetX: 0,
    rootOffsetZ: 0,
    rootYawDelta: isOpen ? 0.34 : 0,
    pelvisYaw: isOpen ? 0.14 : 0,
    torsoPitch: isCrouch ? -0.26 : isAgg ? -0.18 : -0.13,
    torsoYaw: isOpen ? 0.16 : 0.04,
    torsoRoll: 0,
    headPitch: isCrouch ? 0.22 : 0.12,
    leftLegX: isCrouch ? 0.32 : 0.18,
    leftLegZ: -0.15,
    leftKneeX: isCrouch ? -0.62 : -0.32,
    rightLegX: isCrouch ? 0.26 : 0.14,
    rightLegZ: 0.15,
    rightKneeX: isCrouch ? -0.54 : -0.26,
    handsX: 0.04,
    handsY: (isAgg ? 0.3 : isCrouch ? 0.24 : 0.27) + breath * 0.4,
    handsZ: -0.23,
    batDownX: isAgg ? 0.22 : 0.1,
    batDownY: isAgg ? -0.82 : -0.94,
    batDownZ: -0.3,
    batFaceX: -0.95,
    batFaceY: 0.15,
    batFaceZ: -0.25,
    poleLX: -0.78,
    poleLY: -0.12,
    poleLZ: -0.6,
    poleRX: 0.85,
    poleRY: 0.05,
    poleRZ: 0.25,
  };
}

// Reusable scratch keyframes so update loop never allocates
const _kfStance: ShotKeyframe = getStanceKeyframe('orthodox', 0);
const _kfLoad: ShotKeyframe = { ..._kfStance };
const _kfImpact: ShotKeyframe = { ..._kfStance };
const _kfFollow: ShotKeyframe = { ..._kfStance };
const _kfWork: ShotKeyframe = { ..._kfStance };

function populateShotPhases(
  style: ResolvedShotStyle,
  shotAngleDeg: number,
  footwork: 'front' | 'back',
  lofted: boolean,
): void {
  // Default baseline copy before archetype specialization
  Object.assign(_kfLoad, _kfStance);
  Object.assign(_kfImpact, _kfStance);
  Object.assign(_kfFollow, _kfStance);

  // Direction bias (-1 leg-side .. +1 off-side) for drives & sweeps
  const dirBias = clamp(shotAngleDeg / 90, -1.1, 1.1);

  if (style === 'pull' || style === 'hook') {
    const isHook = style === 'hook';
    // 1. Back-foot weight shift & high shoulder cock
    _kfLoad.rootOffsetX = -0.18;
    _kfLoad.rootOffsetZ = 0.22;
    _kfLoad.rootYawDelta = 0.26;
    _kfLoad.pelvisYaw = 0.15;
    _kfLoad.torsoPitch = 0.02;
    _kfLoad.torsoYaw = -0.22;
    _kfLoad.torsoRoll = 0.14;
    _kfLoad.headPitch = 0.04;
    _kfLoad.leftLegX = 0.22;
    _kfLoad.leftLegZ = -0.26;
    _kfLoad.leftKneeX = -0.38;
    _kfLoad.rightLegX = 0.26;
    _kfLoad.rightLegZ = 0.24;
    _kfLoad.rightKneeX = -0.58;
    _kfLoad.handsX = 0.14;
    _kfLoad.handsY = isHook ? 0.52 : 0.44;
    _kfLoad.handsZ = -0.2;
    _kfLoad.batDownX = 0.35;
    _kfLoad.batDownY = 0.78;
    _kfLoad.batDownZ = -0.52;
    _kfLoad.batFaceX = -0.85;
    _kfLoad.batFaceY = 0.2;
    _kfLoad.batFaceZ = -0.45;
    _kfLoad.poleLX = -0.68;
    _kfLoad.poleLY = 0.35;
    _kfLoad.poleLZ = -0.62;
    _kfLoad.poleRX = 0.85;
    _kfLoad.poleRY = 0.32;
    _kfLoad.poleRZ = 0.35;

    // 2. Explosive hip + chest whip leg-side with horizontal cross-bat swing at chest/shoulder height
    _kfImpact.rootOffsetX = -0.26;
    _kfImpact.rootOffsetZ = 0.34;
    _kfImpact.rootYawDelta = isHook ? 0.88 : 0.78;
    _kfImpact.pelvisYaw = 0.38;
    _kfImpact.torsoPitch = isHook ? 0.08 : -0.04;
    _kfImpact.torsoYaw = isHook ? 0.96 : 0.88;
    _kfImpact.torsoRoll = -0.18;
    _kfImpact.headPitch = 0.02;
    _kfImpact.leftLegX = 0.36;
    _kfImpact.leftLegZ = -0.32;
    _kfImpact.leftKneeX = -0.42;
    _kfImpact.rightLegX = 0.22;
    _kfImpact.rightLegZ = 0.28;
    _kfImpact.rightKneeX = -0.56;
    _kfImpact.handsX = 0.03;
    _kfImpact.handsY = isHook ? 0.54 : 0.51;
    _kfImpact.handsZ = -0.22;
    _kfImpact.batDownX = -0.76;
    _kfImpact.batDownY = isHook ? 0.16 : -0.04;
    _kfImpact.batDownZ = -0.64;
    _kfImpact.batFaceX = -0.22;
    _kfImpact.batFaceY = isHook ? -0.45 : -0.18;
    _kfImpact.batFaceZ = -0.88;
    _kfImpact.poleLX = -0.78;
    _kfImpact.poleLY = 0.25;
    _kfImpact.poleLZ = -0.55;
    _kfImpact.poleRX = 0.82;
    _kfImpact.poleRY = 0.28;
    _kfImpact.poleRZ = -0.25;

    // 3. Full wrap-around follow-through finishing clearly over the left (leg-side) shoulder
    _kfFollow.rootOffsetX = -0.24;
    _kfFollow.rootOffsetZ = 0.3;
    _kfFollow.rootYawDelta = isHook ? 1.02 : 0.92;
    _kfFollow.pelvisYaw = 0.42;
    _kfFollow.torsoPitch = 0.05;
    _kfFollow.torsoYaw = isHook ? 1.12 : 1.02;
    _kfFollow.torsoRoll = -0.2;
    _kfFollow.headPitch = 0.04;
    _kfFollow.leftLegX = 0.34;
    _kfFollow.leftLegZ = -0.3;
    _kfFollow.leftKneeX = -0.44;
    _kfFollow.rightLegX = 0.2;
    _kfFollow.rightLegZ = 0.28;
    _kfFollow.rightKneeX = -0.52;
    _kfFollow.handsX = 0.01;
    _kfFollow.handsY = 0.44;
    _kfFollow.handsZ = -0.18;
    _kfFollow.batDownX = -0.68;
    _kfFollow.batDownY = 0.62;
    _kfFollow.batDownZ = -0.16;
    _kfFollow.batFaceX = 0.25;
    _kfFollow.batFaceY = -0.35;
    _kfFollow.batFaceZ = 0.88;
    _kfFollow.poleLX = -0.65;
    _kfFollow.poleLY = 0.35;
    _kfFollow.poleLZ = -0.5;
    _kfFollow.poleRX = 0.72;
    _kfFollow.poleRY = 0.35;
    _kfFollow.poleRZ = -0.45;
    return;
  }

  if (style === 'sweep' || style === 'paddle_sweep' || style === 'reverse_sweep') {
    const isRev = style === 'reverse_sweep';
    const isPaddle = style === 'paddle_sweep';
    // 1. Deep stride & sink onto back knee
    _kfLoad.rootOffsetX = isRev ? -0.12 : 0.06;
    _kfLoad.rootOffsetZ = -0.34;
    _kfLoad.rootYawDelta = isRev ? -0.05 : 0.28;
    _kfLoad.pelvisYaw = 0.12;
    _kfLoad.torsoPitch = -0.38;
    _kfLoad.torsoYaw = isRev ? 0.32 : -0.32;
    _kfLoad.torsoRoll = isRev ? -0.12 : 0.14;
    _kfLoad.headPitch = 0.28;
    _kfLoad.leftLegX = 1.1;
    _kfLoad.leftLegZ = -0.48;
    _kfLoad.leftKneeX = -1.52;
    _kfLoad.rightLegX = -0.18;
    _kfLoad.rightLegZ = 0.22;
    _kfLoad.rightKneeX = -1.38;
    _kfLoad.handsX = isRev ? 0.03 : 0.06;
    _kfLoad.handsY = 0.34;
    _kfLoad.handsZ = -0.19;
    _kfLoad.batDownX = isRev ? -0.46 : 0.58;
    _kfLoad.batDownY = 0.72;
    _kfLoad.batDownZ = isRev ? -0.18 : -0.36;
    _kfLoad.batFaceX = isRev ? 0.68 : -0.68;
    _kfLoad.batFaceY = 0.2;
    _kfLoad.batFaceZ = -0.65;
    _kfLoad.poleLX = -0.75;
    _kfLoad.poleLY = 0.15;
    _kfLoad.poleLZ = -0.6;
    _kfLoad.poleRX = 0.85;
    _kfLoad.poleRY = 0.2;
    _kfLoad.poleRZ = 0.2;

    // 2. Low kneeling horizontal sweep along the turf
    _kfImpact.rootOffsetX = isRev ? -0.18 : 0.08;
    _kfImpact.rootOffsetZ = -0.42;
    _kfImpact.rootYawDelta = isRev ? -0.22 : 0.58;
    _kfImpact.pelvisYaw = isRev ? -0.15 : 0.28;
    _kfImpact.torsoPitch = -0.5;
    _kfImpact.torsoYaw = isRev ? -0.68 : isPaddle ? 0.92 : 0.78;
    _kfImpact.torsoRoll = isRev ? 0.18 : -0.14;
    _kfImpact.headPitch = 0.38;
    _kfImpact.leftLegX = 1.24;
    _kfImpact.leftLegZ = -0.5;
    _kfImpact.leftKneeX = -1.62;
    _kfImpact.rightLegX = -0.26;
    _kfImpact.rightLegZ = 0.24;
    _kfImpact.rightKneeX = -1.36;
    _kfImpact.handsX = isRev ? -0.02 : 0.05;
    _kfImpact.handsY = 0.34;
    _kfImpact.handsZ = -0.19;
    _kfImpact.batDownX = isRev ? 0.78 : -0.78;
    _kfImpact.batDownY = isPaddle ? -0.22 : -0.32;
    _kfImpact.batDownZ = -0.54;
    _kfImpact.batFaceX = isRev ? 0.24 : -0.24;
    _kfImpact.batFaceY = 0.18;
    _kfImpact.batFaceZ = -0.94;
    _kfImpact.poleLX = -0.72;
    _kfLXFix(_kfImpact);

    // 3. Low follow-through finishing clearly leg-side (or off-side for Reverse Sweep)
    _kfFollow.rootOffsetX = _kfImpact.rootOffsetX;
    _kfFollow.rootOffsetZ = -0.4;
    _kfFollow.rootYawDelta = isRev ? -0.35 : 0.68;
    _kfFollow.pelvisYaw = isRev ? -0.24 : 0.34;
    _kfFollow.torsoPitch = -0.44;
    _kfFollow.torsoYaw = isRev ? -0.96 : 1.02;
    _kfFollow.torsoRoll = isRev ? 0.22 : -0.2;
    _kfFollow.headPitch = 0.34;
    _kfFollow.leftLegX = 1.2;
    _kfFollow.leftLegZ = -0.48;
    _kfFollow.leftKneeX = -1.58;
    _kfFollow.rightLegX = -0.24;
    _kfFollow.rightLegZ = 0.24;
    _kfFollow.rightKneeX = -1.34;
    _kfFollow.handsX = isRev ? 0.06 : 0.01;
    _kfFollow.handsY = 0.37;
    _kfFollow.handsZ = -0.18;
    _kfFollow.batDownX = isRev ? 0.84 : -0.76;
    _kfFollow.batDownY = 0.38;
    _kfFollow.batDownZ = -0.12;
    _kfFollow.batFaceX = isRev ? -0.5 : 0.5;
    _kfFollow.batFaceY = -0.2;
    _kfFollow.batFaceZ = 0.82;
    _kfFollow.poleLX = -0.7;
    _kfFollow.poleLY = 0.25;
    _kfFollow.poleLZ = -0.5;
    _kfFollow.poleRX = 0.75;
    _kfFollow.poleRY = 0.25;
    _kfFollow.poleRZ = -0.3;
    return;
  }

  if (style === 'cut' || style === 'late_cut' || style === 'upper_cut') {
    const isLate = style === 'late_cut';
    const isUpper = style === 'upper_cut';
    // 1. Step back & across toward leg stump, cocking hands high by back ear
    _kfLoad.rootOffsetX = -0.22;
    _kfLoad.rootOffsetZ = 0.24;
    _kfLoad.rootYawDelta = -0.08;
    _kfLoad.pelvisYaw = -0.08;
    _kfLoad.torsoPitch = -0.1;
    _kfLoad.torsoYaw = 0.26;
    _kfLoad.torsoRoll = 0.12;
    _kfLoad.headPitch = 0.08;
    _kfLoad.leftLegX = 0.24;
    _kfLoad.leftLegZ = -0.2;
    _kfLoad.leftKneeX = -0.32;
    _kfLoad.rightLegX = 0.28;
    _kfLoad.rightLegZ = 0.26;
    _kfLoad.rightKneeX = -0.62;
    _kfLoad.handsX = 0.1;
    _kfLoad.handsY = 0.5;
    _kfLoad.handsZ = -0.2;
    _kfLoad.batDownX = 0.25;
    _kfLoad.batDownY = 0.88;
    _kfLoad.batDownZ = -0.38;
    _kfLoad.batFaceX = -0.92;
    _kfLoad.batFaceY = 0.25;
    _kfLoad.batFaceZ = -0.25;
    _kfLoad.poleLX = -0.6;
    _kfLoad.poleLY = 0.4;
    _kfLoad.poleLZ = -0.65;
    _kfLoad.poleRX = 0.85;
    _kfLoad.poleRY = 0.35;
    _kfLoad.poleRZ = 0.35;

    // 2. Open wrists & slash forcefully through point / third man
    _kfImpact.rootOffsetX = -0.28;
    _kfImpact.rootOffsetZ = 0.28;
    _kfImpact.rootYawDelta = isLate ? -0.34 : -0.22;
    _kfImpact.pelvisYaw = -0.22;
    _kfImpact.torsoPitch = isUpper ? 0.06 : -0.14;
    _kfImpact.torsoYaw = isLate ? -0.62 : -0.44;
    _kfImpact.torsoRoll = isUpper ? 0.22 : 0.08;
    _kfImpact.headPitch = 0.08;
    _kfImpact.leftLegX = 0.26;
    _kfImpact.leftLegZ = -0.24;
    _kfImpact.leftKneeX = -0.3;
    _kfImpact.rightLegX = 0.3;
    _kfImpact.rightLegZ = 0.28;
    _kfImpact.rightKneeX = -0.66;
    _kfImpact.handsX = 0.04;
    _kfImpact.handsY = isUpper ? 0.44 : 0.33;
    _kfImpact.handsZ = -0.22;
    _kfImpact.batDownX = isLate ? 0.52 : 0.32;
    _kfImpact.batDownY = isUpper ? 0.22 : -0.24;
    _kfImpact.batDownZ = -0.82;
    _kfImpact.batFaceX = 0.28;
    _kfImpact.batFaceY = isUpper ? 0.65 : 0.25;
    _kfImpact.batFaceZ = -0.68;
    _kfImpact.poleLX = -0.78;
    _kfImpact.poleLY = 0.22;
    _kfImpact.poleLZ = -0.58;
    _kfImpact.poleRX = 0.88;
    _kfImpact.poleRY = 0.25;
    _kfImpact.poleRZ = 0.25;

    // 3. Crisp extended cut follow-through toward gully/third man
    _kfFollow.rootOffsetX = -0.26;
    _kfFollow.rootOffsetZ = 0.26;
    _kfFollow.rootYawDelta = isLate ? -0.48 : -0.34;
    _kfFollow.pelvisYaw = -0.28;
    _kfFollow.torsoPitch = isUpper ? 0.08 : -0.12;
    _kfFollow.torsoYaw = isLate ? -0.88 : -0.72;
    _kfFollow.torsoRoll = 0.16;
    _kfFollow.headPitch = 0.08;
    _kfFollow.leftLegX = 0.24;
    _kfFollow.leftLegZ = -0.22;
    _kfFollow.leftKneeX = -0.28;
    _kfFollow.rightLegX = 0.28;
    _kfFollow.rightLegZ = 0.28;
    _kfFollow.rightKneeX = -0.62;
    _kfFollow.handsX = 0.06;
    _kfFollow.handsY = isUpper ? 0.48 : 0.4;
    _kfFollow.handsZ = -0.25;
    _kfFollow.batDownX = 0.56;
    _kfFollow.batDownY = isUpper ? 0.58 : 0.18;
    _kfFollow.batDownZ = -0.76;
    _kfFollow.batFaceX = 0.42;
    _kfFollow.batFaceY = 0.52;
    _kfFollow.batFaceZ = -0.74;
    _kfFollow.poleLX = -0.7;
    _kfFollow.poleLY = 0.28;
    _kfFollow.poleLZ = -0.58;
    _kfFollow.poleRX = 0.88;
    _kfFollow.poleRY = 0.25;
    _kfFollow.poleRZ = 0.35;
    return;
  }

  if (style === 'helicopter') {
    // 1. Wide base load & deep backlift
    _kfLoad.rootOffsetX = -0.06;
    _kfLoad.rootOffsetZ = -0.14;
    _kfLoad.rootYawDelta = 0.2;
    _kfLoad.pelvisYaw = 0.12;
    _kfLoad.torsoPitch = -0.2;
    _kfLoad.torsoYaw = -0.24;
    _kfLoad.torsoRoll = 0.08;
    _kfLoad.headPitch = 0.15;
    _kfLoad.leftLegX = 0.42;
    _kfLoad.leftLegZ = -0.34;
    _kfLoad.leftKneeX = -0.62;
    _kfLoad.rightLegX = 0.2;
    _kfLoad.rightLegZ = 0.26;
    _kfLoad.rightKneeX = -0.42;
    _kfLoad.handsX = 0.14;
    _kfLoad.handsY = 0.38;
    _kfLoad.handsZ = -0.22;
    _kfLoad.batDownX = 0.42;
    _kfLoad.batDownY = 0.84;
    _kfLoad.batDownZ = -0.34;
    _kfLoad.batFaceX = -0.9;
    _kfLoad.batFaceY = 0.25;
    _kfLoad.batFaceZ = -0.32;

    // 2. Deep yorker scoop at boot height with fierce wrist whip
    _kfImpact.rootOffsetX = -0.1;
    _kfImpact.rootOffsetZ = -0.2;
    _kfImpact.rootYawDelta = 0.65;
    _kfImpact.pelvisYaw = 0.34;
    _kfImpact.torsoPitch = -0.3;
    _kfImpact.torsoYaw = 0.72;
    _kfImpact.torsoRoll = -0.16;
    _kfImpact.headPitch = 0.22;
    _kfImpact.leftLegX = 0.48;
    _kfImpact.leftLegZ = -0.36;
    _kfImpact.leftKneeX = -0.68;
    _kfImpact.rightLegX = 0.18;
    _kfImpact.rightLegZ = 0.3;
    _kfImpact.rightKneeX = -0.44;
    _kfImpact.handsX = 0.03;
    _kfImpact.handsY = 0.34;
    _kfImpact.handsZ = -0.2;
    _kfImpact.batDownX = -0.42;
    _kfImpact.batDownY = -0.84;
    _kfImpact.batDownZ = -0.32;
    _kfImpact.batFaceX = -0.38;
    _kfImpact.batFaceY = 0.3;
    _kfImpact.batFaceZ = -0.88;

    // 3. Iconic overhead circular helicopter windmill follow-through
    _kfFollow.rootOffsetX = -0.1;
    _kfFollow.rootOffsetZ = -0.18;
    _kfFollow.rootYawDelta = 0.96;
    _kfFollow.pelvisYaw = 0.44;
    _kfFollow.torsoPitch = 0.04;
    _kfFollow.torsoYaw = 1.38;
    _kfFollow.torsoRoll = -0.24;
    _kfFollow.headPitch = -0.06;
    _kfFollow.leftLegX = 0.4;
    _kfFollow.leftLegZ = -0.32;
    _kfFollow.leftKneeX = -0.56;
    _kfFollow.rightLegX = 0.18;
    _kfFollow.rightLegZ = 0.3;
    _kfFollow.rightKneeX = -0.42;
    _kfFollow.handsX = -0.06;
    _kfFollow.handsY = 0.48;
    _kfFollow.handsZ = -0.2;
    _kfFollow.batDownX = -0.48;
    _kfFollow.batDownY = 0.8;
    _kfFollow.batDownZ = 0.35;
    _kfFollow.batFaceX = 0.52;
    _kfFollow.batFaceY = -0.25;
    _kfFollow.batFaceZ = 0.82;
    return;
  }

  if (style === 'defensive') {
    // Tight front-foot forward defence with head over bat & dead-bat blade angled down
    _kfLoad.rootOffsetX = 0.02;
    _kfLoad.rootOffsetZ = -0.18;
    _kfLoad.rootYawDelta = 0.14;
    _kfLoad.torsoPitch = -0.24;
    _kfLoad.torsoYaw = -0.08;
    _kfLoad.headPitch = 0.2;
    _kfLoad.leftLegX = 0.4;
    _kfLoad.leftLegZ = -0.32;
    _kfLoad.leftKneeX = -0.58;
    _kfLoad.rightLegX = 0.08;
    _kfLoad.rightLegZ = 0.24;
    _kfLoad.rightKneeX = -0.24;
    _kfLoad.handsX = 0.06;
    _kfLoad.handsY = 0.28;
    _kfLoad.handsZ = -0.26;
    _kfLoad.batDownX = 0.28;
    _kfLoad.batDownY = 0.72;
    _kfLoad.batDownZ = -0.58;

    _kfImpact.rootOffsetX = 0.04;
    _kfImpact.rootOffsetZ = -0.28;
    _kfImpact.rootYawDelta = 0.24;
    _kfImpact.pelvisYaw = 0.14;
    _kfImpact.torsoPitch = -0.36;
    _kfImpact.torsoYaw = 0.16;
    _kfImpact.headPitch = 0.28;
    _kfImpact.leftLegX = 0.54;
    _kfImpact.leftLegZ = -0.4;
    _kfImpact.leftKneeX = -0.78;
    _kfImpact.rightLegX = 0.04;
    _kfImpact.rightLegZ = 0.32;
    _kfImpact.rightKneeX = -0.22;
    _kfImpact.handsX = 0.03;
    _kfImpact.handsY = 0.3;
    _kfImpact.handsZ = -0.22;
    _kfImpact.batDownX = -0.14;
    _kfImpact.batDownY = -0.96;
    _kfImpact.batDownZ = 0.18;
    _kfImpact.batFaceX = -0.92;
    _kfImpact.batFaceY = -0.22;
    _kfImpact.batFaceZ = -0.3;
    _kfImpact.poleLX = -0.88;
    _kfImpact.poleLY = 0.28;
    _kfImpact.poleLZ = -0.4;

    // Hold controlled dead-bat block without large swing-through
    Object.assign(_kfFollow, _kfImpact);
    _kfFollow.handsY = 0.26;
    _kfFollow.batDownX = -0.24;
    _kfFollow.batDownY = -0.94;
    _kfFollow.batDownZ = 0.22;
    return;
  }

  // Front-foot Cover Drive / Straight Drive / On-Drive (dynamically steered by shotAngleDeg)
  const isCover = style === 'cover_drive' || shotAngleDeg > 20;
  const isLegDrive = shotAngleDeg < -16;
  const strideBack = footwork === 'back' && !isCover;
  const strideSignZ = strideBack ? 0.18 : isCover ? -0.44 : -0.4;
  const strideSideX = isCover ? 0.14 : isLegDrive ? -0.1 : 0.02;
  const driveYawDelta = isCover ? 0.16 : isLegDrive ? 0.52 : 0.3;

  // 1. Coiled high straight backlift
  _kfLoad.rootOffsetX = strideSideX * 0.5;
  _kfLoad.rootOffsetZ = strideSignZ * 0.5;
  _kfLoad.rootYawDelta = driveYawDelta * 0.45;
  _kfLoad.pelvisYaw = 0.08;
  _kfLoad.torsoPitch = -0.22;
  _kfLoad.torsoYaw = -0.18;
  _kfLoad.torsoRoll = isCover ? 0.06 : 0;
  _kfLoad.headPitch = 0.18;
  _kfLoad.leftLegX = strideBack ? 0.26 : 0.52;
  _kfLoad.leftLegZ = strideBack ? -0.24 : -0.38;
  _kfLoad.leftKneeX = strideBack ? -0.38 : -0.68;
  _kfLoad.rightLegX = 0.1;
  _kfLoad.rightLegZ = 0.26;
  _kfLoad.rightKneeX = -0.28;
  _kfLoad.handsX = 0.12;
  _kfLoad.handsY = 0.38;
  _kfLoad.handsZ = -0.22;
  _kfLoad.batDownX = 0.4;
  _kfLoad.batDownY = 0.86;
  _kfLoad.batDownZ = 0.26;
  _kfLoad.batFaceX = -0.88;
  _kfLoad.batFaceY = 0.22;
  _kfLoad.batFaceZ = -0.4;
  _kfLoad.poleLX = -0.82;
  _kfLoad.poleLY = 0.22;
  _kfLoad.poleLZ = -0.52;

  // 2. Full front-foot lunge & clean vertical V-arc impact
  _kfImpact.rootOffsetX = strideSideX;
  _kfImpact.rootOffsetZ = strideSignZ;
  _kfImpact.rootYawDelta = driveYawDelta;
  _kfImpact.pelvisYaw = isCover ? 0.08 : isLegDrive ? 0.28 : 0.16;
  _kfImpact.torsoPitch = strideBack ? -0.18 : -0.38;
  _kfImpact.torsoYaw = isCover ? 0.06 : isLegDrive ? 0.58 : 0.28 + dirBias * 0.18;
  _kfImpact.torsoRoll = isCover ? -0.1 : -0.06;
  _kfImpact.headPitch = 0.24;
  _kfImpact.leftLegX = strideBack ? 0.24 : 0.68;
  _kfImpact.leftLegZ = strideBack ? -0.24 : -0.48;
  _kfImpact.leftKneeX = strideBack ? -0.32 : -0.9;
  _kfImpact.rightLegX = strideBack ? 0.24 : -0.04;
  _kfImpact.rightLegZ = strideBack ? 0.26 : 0.38;
  _kfImpact.rightKneeX = strideBack ? -0.54 : -0.22;
  _kfImpact.handsX = 0.03;
  _kfImpact.handsY = 0.32;
  _kfImpact.handsZ = -0.21;
  _kfImpact.batDownX = -0.18;
  _kfImpact.batDownY = -0.94;
  _kfImpact.batDownZ = isCover ? -0.28 : -0.18;
  _kfImpact.batFaceX = isCover ? -0.68 : -0.92;
  _kfImpact.batFaceY = 0.15;
  _kfImpact.batFaceZ = isCover ? -0.7 : -0.34;
  _kfImpact.poleLX = -0.88;
  _kfImpact.poleLY = 0.28;
  _kfImpact.poleLZ = -0.38;
  _kfImpact.poleRX = 0.82;
  _kfImpact.poleRY = 0.1;
  _kfImpact.poleRZ = 0.2;

  // 3. Textbook high-elbow follow-through (lofted rises higher overhead)
  const liftY = lofted ? 0.88 : 0.66;
  _kfFollow.rootOffsetX = strideSideX;
  _kfFollow.rootOffsetZ = strideSignZ;
  _kfFollow.rootYawDelta = driveYawDelta + (isLegDrive ? 0.18 : 0.08);
  _kfFollow.pelvisYaw = _kfImpact.pelvisYaw + 0.08;
  _kfFollow.torsoPitch = lofted ? -0.12 : -0.24;
  _kfFollow.torsoYaw = _kfImpact.torsoYaw + (isLegDrive ? 0.42 : 0.26);
  _kfFollow.torsoRoll = -0.1;
  _kfFollow.headPitch = lofted ? 0.02 : 0.16;
  _kfFollow.leftLegX = _kfImpact.leftLegX;
  _kfFollow.leftLegZ = _kfImpact.leftLegZ;
  _kfFollow.leftKneeX = _kfImpact.leftKneeX;
  _kfFollow.rightLegX = _kfImpact.rightLegX;
  _kfFollow.rightLegZ = _kfImpact.rightLegZ;
  _kfFollow.rightKneeX = _kfImpact.rightKneeX;
  _kfFollow.handsX = 0.02;
  _kfFollow.handsY = lofted ? 0.46 : 0.39;
  _kfFollow.handsZ = -0.19;
  _kfFollow.batDownX = isCover ? -0.24 : -0.28;
  _kfFollow.batDownY = liftY;
  _kfFollow.batDownZ = isCover ? -0.5 : -0.26;
  _kfFollow.batFaceX = -0.58;
  _kfFollow.batFaceY = -0.35;
  _kfFollow.batFaceZ = -0.72;
  _kfFollow.poleLX = -0.82;
  _kfFollow.poleLY = 0.35;
  _kfFollow.poleLZ = -0.42;
  _kfFollow.poleRX = 0.78;
  _kfFollow.poleRY = 0.22;
  _kfFollow.poleRZ = -0.15;
}

function _kfLXFix(kf: ShotKeyframe): void {
  kf.poleLY = 0.18;
  kf.poleLZ = -0.58;
  kf.poleRX = 0.82;
  kf.poleRY = 0.22;
  kf.poleRZ = -0.15;
}

function computeGroundedPelvisY(
  leftLegX: number,
  leftLegZ: number,
  leftKneeX: number,
  rightLegX: number,
  rightLegZ: number,
  rightKneeX: number,
): number {
  const leftReach =
    BATTER_HIP_DROP_Y +
    Math.cos(leftLegZ) *
      (BATTER_THIGH_LEN * Math.cos(leftLegX) + BATTER_SHIN_SOLE_LEN * Math.cos(leftLegX + leftKneeX));
  const rightReach =
    BATTER_HIP_DROP_Y +
    Math.cos(rightLegZ) *
      (BATTER_THIGH_LEN * Math.cos(rightLegX) + BATTER_SHIN_SOLE_LEN * Math.cos(rightLegX + rightKneeX));
  // Pitch surface top sits at y = 0.022; keep soles cleanly flush on the clay
  return clamp(Math.max(leftReach, rightReach) + 0.016, 0.38, 0.88);
}

export function createBatterAnimState(): BatterAnimState {
  const st = getStanceKeyframe('orthodox', 0);
  const pelvisY = computeGroundedPelvisY(st.leftLegX, st.leftLegZ, st.leftKneeX, st.rightLegX, st.rightLegZ, st.rightKneeX);
  return {
    initialized: false,
    rootX: -0.28,
    rootY: 0,
    rootZ: PITCH_CONSTANTS.batterHitZoneZ,
    rootYaw: -Math.PI * 0.42,
    pelvisY,
    pelvisYaw: st.pelvisYaw,
    torsoPitch: st.torsoPitch,
    torsoYaw: st.torsoYaw,
    torsoRoll: st.torsoRoll,
    headPitch: st.headPitch,
    headYaw: Math.PI * 0.42 - st.torsoYaw,
    leftLegX: st.leftLegX,
    leftLegZ: st.leftLegZ,
    leftKneeX: st.leftKneeX,
    rightLegX: st.rightLegX,
    rightLegZ: st.rightLegZ,
    rightKneeX: st.rightKneeX,
    handsX: st.handsX,
    handsY: st.handsY,
    handsZ: st.handsZ,
    batDownX: st.batDownX,
    batDownY: st.batDownY,
    batDownZ: st.batDownZ,
    batFaceX: st.batFaceX,
    batFaceY: st.batFaceY,
    batFaceZ: st.batFaceZ,
    poleLX: st.poleLX,
    poleLY: st.poleLY,
    poleLZ: st.poleLZ,
    poleRX: st.poleRX,
    poleRY: st.poleRY,
    poleRZ: st.poleRZ,
  };
}

export function createBatterPoseOutput(): BatterPoseOutput {
  return {
    rootX: -0.28,
    rootY: 0,
    rootZ: PITCH_CONSTANTS.batterHitZoneZ,
    rootYaw: -Math.PI * 0.42,
    pelvisY: 0.85,
    pelvisYaw: 0,
    torsoPitch: -0.13,
    torsoYaw: 0.04,
    torsoRoll: 0,
    headPitch: 0.12,
    headYaw: 1.28,
    leftLegX: 0.18,
    leftLegZ: -0.15,
    leftKneeX: -0.32,
    rightLegX: 0.14,
    rightLegZ: 0.15,
    rightKneeX: -0.26,
    leftArmQuat: { x: 0, y: 0, z: 0, w: 1 },
    leftElbowX: 0.72,
    rightArmQuat: { x: 0, y: 0, z: 0, w: 1 },
    rightElbowX: 0.72,
    batPos: { x: 0.04, y: 0.14, z: -0.29 },
    batQuat: { x: 0, y: 0, z: 0, w: 1 },
    topGrip: { x: 0.04, y: 0.14, z: -0.29 },
    bottomGrip: { x: 0.05, y: 0.03, z: -0.33 },
  };
}

export function stepBatterShotPose(
  anim: BatterAnimState,
  out: BatterPoseOutput,
  input: BatterPoseInput,
): BatterPoseOutput {
  const dt = clamp(input.dt, 0.0001, 0.12);
  const breath = Math.sin(input.elapsed * 3.1) * 0.014;
  const baseStance = getStanceKeyframe(input.stance, breath);
  Object.assign(_kfStance, baseStance);

  const duration = Math.max(0.25, input.swingDurationSec);
  const isSwinging = input.swingTimerSec > 0;
  const p = isSwinging ? clamp(1 - input.swingTimerSec / duration, 0, 1) : 0;

  populateShotPhases(input.shotStyle, input.shotAngleDeg, input.footwork, input.lofted);

  if (isSwinging) {
    // 4-segment athletic shot timeline:
    // 0.00..0.09: finish load & stride (_kfStance -> _kfLoad)
    // 0.09..0.24: explosive downswing whip into contact (_kfLoad -> _kfImpact)
    // 0.24..0.44: hold clean extension through the impact zone (_kfImpact -> 35% toward _kfFollow)
    // 0.44..0.76: balanced follow-through finish (_kfFollow)
    // 0.76..1.00: smooth recovery toward stance (_kfFollow -> _kfStance)
    if (p < 0.09) {
      const t = smoothstep(0, 0.09, p);
      interpolateKeyframes(_kfStance, _kfLoad, t, _kfWork);
    } else if (p < 0.24) {
      const t = smoothstep(0.09, 0.24, p);
      interpolateKeyframes(_kfLoad, _kfImpact, t, _kfWork);
    } else if (p < 0.44) {
      const t = smoothstep(0.24, 0.44, p) * 0.35;
      interpolateKeyframes(_kfImpact, _kfFollow, t, _kfWork);
    } else if (p < 0.76) {
      const t = 0.35 + smoothstep(0.44, 0.72, p) * 0.65;
      interpolateKeyframes(_kfImpact, _kfFollow, t, _kfWork);
    } else {
      const t = smoothstep(0.76, 1.0, p);
      interpolateKeyframes(_kfFollow, _kfStance, t, _kfWork);
    }
  } else if (input.preloadAmount > 0.01) {
    const pre = clamp(input.preloadAmount, 0, 1) * 0.65;
    interpolateKeyframes(_kfStance, _kfLoad, pre, _kfWork);
  } else {
    Object.assign(_kfWork, _kfStance);
  }

  const baseRootX = -0.28;
  const baseRootZ = PITCH_CONSTANTS.batterHitZoneZ;
  const baseRootYaw = -Math.PI * 0.42;

  const targetRootX = baseRootX + _kfWork.rootOffsetX;
  const targetRootZ = baseRootZ + _kfWork.rootOffsetZ;
  const targetRootYaw = normalizeAngle(baseRootYaw + _kfWork.rootYawDelta);

  // Keep head/helmet tracking toward the oncoming bowler & ball regardless of torso rotation
  const lookWorldX = input.ballZ < 10.6 ? input.ballX * 0.35 : 0;
  const lookWorldZ = input.ballZ < 9.5 ? Math.min(2, input.ballZ) : -10;
  const desiredWorldYaw = Math.atan2(-(lookWorldX - targetRootX), -(lookWorldZ - targetRootZ));
  const targetHeadYaw = clamp(
    normalizeAngle(desiredWorldYaw - targetRootYaw - _kfWork.pelvisYaw - _kfWork.torsoYaw),
    -1.45,
    1.55,
  );

  const dampRate = isSwinging ? (p < 0.76 ? 46 : 16) : input.preloadAmount > 0.01 ? 14 : 10;

  if (!anim.initialized) {
    anim.initialized = true;
    anim.rootX = targetRootX;
    anim.rootZ = targetRootZ;
    anim.rootYaw = targetRootYaw;
    anim.pelvisYaw = _kfWork.pelvisYaw;
    anim.torsoPitch = _kfWork.torsoPitch;
    anim.torsoYaw = _kfWork.torsoYaw;
    anim.torsoRoll = _kfWork.torsoRoll;
    anim.headPitch = _kfWork.headPitch;
    anim.headYaw = targetHeadYaw;
    anim.leftLegX = _kfWork.leftLegX;
    anim.leftLegZ = _kfWork.leftLegZ;
    anim.leftKneeX = _kfWork.leftKneeX;
    anim.rightLegX = _kfWork.rightLegX;
    anim.rightLegZ = _kfWork.rightLegZ;
    anim.rightKneeX = _kfWork.rightKneeX;
    anim.handsX = _kfWork.handsX;
    anim.handsY = _kfWork.handsY;
    anim.handsZ = _kfWork.handsZ;
    anim.batDownX = _kfWork.batDownX;
    anim.batDownY = _kfWork.batDownY;
    anim.batDownZ = _kfWork.batDownZ;
    anim.batFaceX = _kfWork.batFaceX;
    anim.batFaceY = _kfWork.batFaceY;
    anim.batFaceZ = _kfWork.batFaceZ;
    anim.poleLX = _kfWork.poleLX;
    anim.poleLY = _kfWork.poleLY;
    anim.poleLZ = _kfWork.poleLZ;
    anim.poleRX = _kfWork.poleRX;
    anim.poleRY = _kfWork.poleRY;
    anim.poleRZ = _kfWork.poleRZ;
  } else {
    anim.rootX = damp(anim.rootX, targetRootX, dampRate, dt);
    anim.rootZ = damp(anim.rootZ, targetRootZ, dampRate, dt);
    anim.rootYaw = dampAngle(anim.rootYaw, targetRootYaw, dampRate, dt);
    anim.pelvisYaw = damp(anim.pelvisYaw, _kfWork.pelvisYaw, dampRate, dt);
    anim.torsoPitch = damp(anim.torsoPitch, _kfWork.torsoPitch, dampRate, dt);
    anim.torsoYaw = damp(anim.torsoYaw, _kfWork.torsoYaw, dampRate, dt);
    anim.torsoRoll = damp(anim.torsoRoll, _kfWork.torsoRoll, dampRate, dt);
    anim.headPitch = damp(anim.headPitch, _kfWork.headPitch, dampRate, dt);
    anim.headYaw = damp(anim.headYaw, targetHeadYaw, 18, dt);
    anim.leftLegX = damp(anim.leftLegX, _kfWork.leftLegX, dampRate, dt);
    anim.leftLegZ = damp(anim.leftLegZ, _kfWork.leftLegZ, dampRate, dt);
    anim.leftKneeX = damp(anim.leftKneeX, _kfWork.leftKneeX, dampRate, dt);
    anim.rightLegX = damp(anim.rightLegX, _kfWork.rightLegX, dampRate, dt);
    anim.rightLegZ = damp(anim.rightLegZ, _kfWork.rightLegZ, dampRate, dt);
    anim.rightKneeX = damp(anim.rightKneeX, _kfWork.rightKneeX, dampRate, dt);
    anim.handsX = damp(anim.handsX, _kfWork.handsX, dampRate, dt);
    anim.handsY = damp(anim.handsY, _kfWork.handsY, dampRate, dt);
    anim.handsZ = damp(anim.handsZ, _kfWork.handsZ, dampRate, dt);
    anim.batDownX = damp(anim.batDownX, _kfWork.batDownX, dampRate, dt);
    anim.batDownY = damp(anim.batDownY, _kfWork.batDownY, dampRate, dt);
    anim.batDownZ = damp(anim.batDownZ, _kfWork.batDownZ, dampRate, dt);
    anim.batFaceX = damp(anim.batFaceX, _kfWork.batFaceX, dampRate, dt);
    anim.batFaceY = damp(anim.batFaceY, _kfWork.batFaceY, dampRate, dt);
    anim.batFaceZ = damp(anim.batFaceZ, _kfWork.batFaceZ, dampRate, dt);
    anim.poleLX = damp(anim.poleLX, _kfWork.poleLX, dampRate, dt);
    anim.poleLY = damp(anim.poleLY, _kfWork.poleLY, dampRate, dt);
    anim.poleLZ = damp(anim.poleLZ, _kfWork.poleLZ, dampRate, dt);
    anim.poleRX = damp(anim.poleRX, _kfWork.poleRX, dampRate, dt);
    anim.poleRY = damp(anim.poleRY, _kfWork.poleRY, dampRate, dt);
    anim.poleRZ = damp(anim.poleRZ, _kfWork.poleRZ, dampRate, dt);
  }

  anim.pelvisY = computeGroundedPelvisY(
    anim.leftLegX,
    anim.leftLegZ,
    anim.leftKneeX,
    anim.rightLegX,
    anim.rightLegZ,
    anim.rightKneeX,
  );

  // Normalize bat down & face vectors and construct orthonormal bat quaternion
  const batDown = normalizeVec3(anim.batDownX, anim.batDownY, anim.batDownZ, 0, -1, 0);
  const yBatX = -batDown.x;
  const yBatY = -batDown.y;
  const yBatZ = -batDown.z;

  const faceHint = normalizeVec3(anim.batFaceX, anim.batFaceY, anim.batFaceZ, -1, 0, 0);
  const xBatRaw = crossVec3(yBatX, yBatY, yBatZ, faceHint.x, faceHint.y, faceHint.z);
  const xBat =
    Math.hypot(xBatRaw.x, xBatRaw.y, xBatRaw.z) < 1e-4
      ? normalizeVec3(0, 0, 1, 1, 0, 0)
      : normalizeVec3(xBatRaw.x, xBatRaw.y, xBatRaw.z, 1, 0, 0);
  const zBatRaw = crossVec3(xBat.x, xBat.y, xBat.z, yBatX, yBatY, yBatZ);
  const zBat = normalizeVec3(zBatRaw.x, zBatRaw.y, zBatRaw.z, 0, 0, 1);

  basisToQuaternion(
    xBat.x,
    xBat.y,
    xBat.z,
    yBatX,
    yBatY,
    yBatZ,
    zBat.x,
    zBat.y,
    zBat.z,
    out.batQuat,
  );

  // Top hand (left) sits at y = -0.03 on batGroup; bottom hand (right) sits 0.12m lower along batDown
  out.topGrip.x = anim.handsX;
  out.topGrip.y = anim.handsY;
  out.topGrip.z = anim.handsZ;

  out.batPos.x = anim.handsX - batDown.x * 0.03;
  out.batPos.y = anim.handsY - batDown.y * 0.03;
  out.batPos.z = anim.handsZ - batDown.z * 0.03;

  out.bottomGrip.x = anim.handsX + batDown.x * 0.12;
  out.bottomGrip.y = anim.handsY + batDown.y * 0.12;
  out.bottomGrip.z = anim.handsZ + batDown.z * 0.12;

  // Solve 2-bone analytical IK for both arms onto top & bottom rubber grips
  out.leftElbowX = solveTwoBoneArmIK(
    -BATTER_SHOULDER_X,
    BATTER_SHOULDER_Y,
    0,
    out.topGrip.x,
    out.topGrip.y,
    out.topGrip.z,
    anim.poleLX,
    anim.poleLY,
    anim.poleLZ,
    out.leftArmQuat,
  );

  out.rightElbowX = solveTwoBoneArmIK(
    BATTER_SHOULDER_X,
    BATTER_SHOULDER_Y,
    0,
    out.bottomGrip.x,
    out.bottomGrip.y,
    out.bottomGrip.z,
    anim.poleRX,
    anim.poleRY,
    anim.poleRZ,
    out.rightArmQuat,
  );

  out.rootX = anim.rootX;
  out.rootY = anim.rootY;
  out.rootZ = anim.rootZ;
  out.rootYaw = anim.rootYaw;
  out.pelvisY = anim.pelvisY;
  out.pelvisYaw = anim.pelvisYaw;
  out.torsoPitch = anim.torsoPitch;
  out.torsoYaw = anim.torsoYaw;
  out.torsoRoll = anim.torsoRoll;
  out.headPitch = anim.headPitch;
  out.headYaw = anim.headYaw;
  out.leftLegX = anim.leftLegX;
  out.leftLegZ = anim.leftLegZ;
  out.leftKneeX = anim.leftKneeX;
  out.rightLegX = anim.rightLegX;
  out.rightLegZ = anim.rightLegZ;
  out.rightKneeX = anim.rightKneeX;

  return out;
}
