import type {
  DeliveryType,
  PitchConditionState,
  PitchConditionType,
  PitchWearSpot,
  StadiumId,
  WeatherCondition,
} from './types';

export interface PitchConditionPreset {
  condition: PitchConditionType;
  label: string;
  shortLabel: string;
  description: string;
  bounceMultiplier: number;
  spinFrictionMultiplier: number;
  pitchWear: number;
  crackDensity: number;
  footmarkIntensity: number;
  tintColor: string;
}

export const PITCH_CONDITION_PRESETS: Record<PitchConditionType, PitchConditionPreset> = {
  green_top: {
    condition: 'green_top',
    label: 'Green Top',
    shortLabel: 'Green Top',
    description: 'Fresh seam carry & lively bounce',
    bounceMultiplier: 1.08,
    spinFrictionMultiplier: 0.78,
    pitchWear: 0.12,
    crackDensity: 0.05,
    footmarkIntensity: 0.10,
    tintColor: '#d7ebd0',
  },
  flat: {
    condition: 'flat',
    label: 'Flat',
    shortLabel: 'Flat',
    description: 'True even bounce, low spin grip',
    bounceMultiplier: 1.01,
    spinFrictionMultiplier: 0.65,
    pitchWear: 0.28,
    crackDensity: 0.20,
    footmarkIntensity: 0.26,
    tintColor: '#ffffff',
  },
  dusty: {
    condition: 'dusty',
    label: 'Dusty',
    shortLabel: 'Dusty',
    description: 'Dry surface grips & turns spin sharply',
    bounceMultiplier: 0.89,
    spinFrictionMultiplier: 1.48,
    pitchWear: 0.68,
    crackDensity: 0.52,
    footmarkIntensity: 0.60,
    tintColor: '#edd4b2',
  },
  cracked: {
    condition: 'cracked',
    label: 'Cracked',
    shortLabel: 'Cracked',
    description: 'Worn deck with variable bounce & heavy spin',
    bounceMultiplier: 0.83,
    spinFrictionMultiplier: 1.72,
    pitchWear: 0.90,
    crackDensity: 0.88,
    footmarkIntensity: 0.86,
    tintColor: '#dec099',
  },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function buildBaselineRoughZones(
  footmarkIntensity: number,
  wear: number,
): PitchWearSpot[] {
  const fm = clamp01(footmarkIntensity);
  const w = clamp01(wear);
  return [
    // Bowler follow-through landing rough at bowler's end (-Z)
    {
      x: 0.44,
      z: -7.1,
      radiusX: 0.36,
      radiusZ: 1.45,
      intensity: clamp01(0.22 + fm * 0.72),
      kind: 'footmark',
    },
    // Opposite bowler follow-through at batter's end (+Z)
    {
      x: -0.44,
      z: 7.3,
      radiusX: 0.32,
      radiusZ: 1.25,
      intensity: clamp01(0.16 + fm * 0.58),
      kind: 'footmark',
    },
    // Primary spinner's rough outside off-stump (+X, good length)
    {
      x: 0.52,
      z: 5.25,
      radiusX: 0.34,
      radiusZ: 1.35,
      intensity: clamp01(0.14 + fm * 0.78),
      kind: 'rough',
    },
    // Leg-side rough outside leg-stump (-X, good-to-full length)
    {
      x: -0.50,
      z: 5.75,
      radiusX: 0.32,
      radiusZ: 1.25,
      intensity: clamp01(0.12 + fm * 0.70),
      kind: 'rough',
    },
    // Batter popping-crease & block-hole wear
    {
      x: 0.0,
      z: 8.95,
      radiusX: 0.55,
      radiusZ: 0.48,
      intensity: clamp01(0.18 + w * 0.65),
      kind: 'footmark',
    },
    // Bowler delivery stride popping-crease wear
    {
      x: 0.42,
      z: -8.85,
      radiusX: 0.34,
      radiusZ: 0.52,
      intensity: clamp01(0.18 + fm * 0.65),
      kind: 'footmark',
    },
  ];
}

export function buildPitchConditionState(
  condition: PitchConditionType,
  extras?: Partial<
    Pick<
      PitchConditionState,
      | 'nextShiftBall'
      | 'pitchWear'
      | 'crackDensity'
      | 'footmarkIntensity'
      | 'roughZones'
      | 'spinFrictionMultiplier'
      | 'bounceMultiplier'
    >
  >,
): PitchConditionState {
  const preset = PITCH_CONDITION_PRESETS[condition];
  const pitchWear = extras?.pitchWear ?? preset.pitchWear;
  const crackDensity = extras?.crackDensity ?? preset.crackDensity;
  const footmarkIntensity = extras?.footmarkIntensity ?? preset.footmarkIntensity;
  const roughZones = extras?.roughZones ?? buildBaselineRoughZones(footmarkIntensity, pitchWear);

  return {
    condition: preset.condition,
    label: preset.label,
    shortLabel: preset.shortLabel,
    description: preset.description,
    bounceMultiplier: extras?.bounceMultiplier ?? preset.bounceMultiplier,
    spinFrictionMultiplier: extras?.spinFrictionMultiplier ?? preset.spinFrictionMultiplier,
    pitchWear,
    crackDensity,
    footmarkIntensity,
    roughZones,
    tintColor: preset.tintColor,
    nextShiftBall: extras?.nextShiftBall ?? 3,
  };
}

export function createInitialPitchCondition(
  stadiumId: StadiumId,
  weatherCondition: WeatherCondition = 'sunshine',
  rng: () => number = Math.random,
): PitchConditionState {
  const roll = rng();
  let condition: PitchConditionType;

  if (weatherCondition === 'light_rain' || weatherCondition === 'rain_delay') {
    condition = roll < 0.72 ? 'green_top' : 'flat';
  } else if (stadiumId === 'heritage' || stadiumId === 'harbor') {
    // English & NZ venues favor lively green-top seamers early
    condition = roll < 0.62 ? 'green_top' : roll < 0.90 ? 'flat' : 'dusty';
  } else if (stadiumId === 'floodlight') {
    // Mumbai night deck starts flat or subtly dusty
    condition = roll < 0.56 ? 'flat' : roll < 0.82 ? 'dusty' : 'green_top';
  } else {
    // Championship Oval (Melbourne) balanced start
    condition = roll < 0.45 ? 'green_top' : roll < 0.84 ? 'flat' : 'dusty';
  }

  const nextShiftBall = 3 + Math.floor(rng() * 3); // 3..5 balls
  return buildPitchConditionState(condition, { nextShiftBall });
}

export interface PitchTransitionParams {
  legalBalls: number;
  oversLimit: number;
  inningsNumber: 1 | 2;
  stadiumId: StadiumId;
  weatherCondition: WeatherCondition;
  forceEvaluate?: boolean;
  rng?: () => number;
}

export interface PitchTransitionResult {
  pitchCondition: PitchConditionState;
  changed: boolean;
  banner: string | null;
}

export function evaluatePitchTransition(
  current: PitchConditionState,
  params: PitchTransitionParams,
): PitchTransitionResult {
  const {
    legalBalls,
    oversLimit,
    inningsNumber,
    stadiumId,
    weatherCondition,
    forceEvaluate = false,
    rng = Math.random,
  } = params;

  if (!forceEvaluate && legalBalls < current.nextShiftBall) {
    return {
      pitchCondition: current,
      changed: false,
      banner: null,
    };
  }

  const shiftSpan = 3 + Math.floor(rng() * 3);
  const nextShiftBall = forceEvaluate ? Math.max(3, legalBalls + shiftSpan) : legalBalls + shiftSpan;

  const totalMatchBalls = Math.max(12, oversLimit * 6 * 2);
  const completedBalls = (inningsNumber === 2 ? oversLimit * 6 : 0) + legalBalls;
  const wearProgress = Math.min(1, completedBalls / totalMatchBalls);

  const roll = rng();
  const dryBias =
    (weatherCondition === 'sunshine' ? 0.14 : weatherCondition === 'clouds' ? 0.04 : -0.18) +
    (stadiumId === 'floodlight' ? 0.08 : stadiumId === 'heritage' ? -0.05 : 0) +
    wearProgress * 0.25;

  let nextCondition: PitchConditionType = current.condition;

  if (weatherCondition === 'light_rain' || weatherCondition === 'rain_delay') {
    // Moisture freshens a flat track or keeps a green top damp; dusty tracks slowly lose grip
    if (current.condition === 'cracked') {
      nextCondition = roll < 0.55 ? 'dusty' : 'cracked';
    } else if (current.condition === 'dusty') {
      nextCondition = roll < 0.48 ? 'flat' : 'dusty';
    } else if (current.condition === 'flat') {
      nextCondition = roll < 0.52 ? 'green_top' : 'flat';
    } else {
      nextCondition = roll < 0.85 ? 'green_top' : 'flat';
    }
  } else if (current.condition === 'green_top') {
    // Green tops flatten out under sun/roller/footmarks
    const flattenThreshold = Math.max(0.28, 0.52 - dryBias * 0.5);
    if (roll < flattenThreshold) {
      nextCondition = 'green_top';
    } else if (roll < 0.90 - Math.max(0, dryBias) * 0.25) {
      nextCondition = 'flat';
    } else {
      nextCondition = 'dusty';
    }
  } else if (current.condition === 'flat') {
    // Flat decks bake into dusty turners as match wears on
    const stayFlatThreshold = Math.max(0.24, 0.56 - dryBias * 0.65);
    if (roll < stayFlatThreshold) {
      nextCondition = 'flat';
    } else if (roll < 0.88) {
      nextCondition = 'dusty';
    } else {
      nextCondition = wearProgress > 0.35 ? 'cracked' : 'dusty';
    }
  } else if (current.condition === 'dusty') {
    // Dusty tracks can break into cracked tracks later on, or settle briefly
    if (roll < 0.14 && wearProgress < 0.45) {
      nextCondition = 'flat';
    } else if (roll < 0.68 - Math.max(0, dryBias) * 0.35) {
      nextCondition = 'dusty';
    } else {
      nextCondition = 'cracked';
    }
  } else {
    // Cracked surface stays abrasive late, slight chance of settling to dusty
    nextCondition = roll < 0.20 ? 'dusty' : 'cracked';
  }

  const changed = nextCondition !== current.condition;
  const preset = PITCH_CONDITION_PRESETS[nextCondition];

  // Preserve accumulated match wear & footmarks monotonically unless rain genuinely freshens turf
  const isWet = weatherCondition === 'light_rain' || weatherCondition === 'rain_delay';
  const nextWear = isWet
    ? clamp01(Math.max(preset.pitchWear, current.pitchWear * 0.92))
    : clamp01(Math.max(preset.pitchWear, current.pitchWear, wearProgress * 0.72));
  const nextCracks = isWet
    ? clamp01(Math.max(preset.crackDensity, current.crackDensity * 0.90))
    : clamp01(Math.max(preset.crackDensity, current.crackDensity, wearProgress * 0.65));
  const nextFootmarks = clamp01(
    Math.max(preset.footmarkIntensity, current.footmarkIntensity, wearProgress * 0.78),
  );

  // Preserve dynamic ball scuff marks while refreshing baseline rough intensities
  const dynamicScuffs = current.roughZones.filter((z) => z.kind === 'scuff');
  const mergedRough = [...buildBaselineRoughZones(nextFootmarks, nextWear), ...dynamicScuffs];

  const spinBoostFromAccumulation = Math.max(0, nextWear - preset.pitchWear) * 0.42;
  const pitchCondition = buildPitchConditionState(nextCondition, {
    nextShiftBall,
    pitchWear: nextWear,
    crackDensity: nextCracks,
    footmarkIntensity: nextFootmarks,
    roughZones: mergedRough,
    spinFrictionMultiplier: Number((preset.spinFrictionMultiplier + spinBoostFromAccumulation).toFixed(3)),
  });

  let banner: string | null = null;
  if (changed) {
    banner =
      nextCondition === 'green_top'
        ? 'PITCH SHIFT · GREEN TOP (LIVELY SEAM)'
        : nextCondition === 'flat'
          ? 'PITCH SHIFT · FLAT TRACK (TRUE BOUNCE)'
          : nextCondition === 'dusty'
            ? 'PITCH SHIFT · DUSTY SURFACE (SHARP SPIN)'
            : 'PITCH SHIFT · CRACKED DECK (HIGH GRIP)';
  }

  return {
    pitchCondition,
    changed,
    banner,
  };
}

export interface PitchWearUpdateParams {
  pitchX: number;
  pitchZ: number;
  deliveryType: DeliveryType;
  legalBalls: number;
  oversLimit: number;
  inningsNumber: 1 | 2;
  weatherCondition: WeatherCondition;
  isDynamicSurface?: boolean;
}

/**
 * Evolves pitch wear, dry cracks, footmark rough patches, and ball bounce scuffs
 * after every bowled delivery so multi-over matches progressively scuff the deck and boost spin turn.
 */
export function advancePitchWearAfterDelivery(
  current: PitchConditionState,
  params: PitchWearUpdateParams,
): PitchConditionState {
  const {
    pitchX,
    pitchZ,
    deliveryType,
    legalBalls,
    oversLimit,
    inningsNumber,
    weatherCondition,
    isDynamicSurface = true,
  } = params;

  const totalMatchBalls = Math.max(12, oversLimit * 6 * 2);
  const completedBalls = (inningsNumber === 2 ? oversLimit * 6 : 0) + legalBalls;
  const progressRatio = clamp01(completedBalls / totalMatchBalls);

  const isDry = weatherCondition === 'sunshine';
  const isWet = weatherCondition === 'light_rain' || weatherCondition === 'rain_delay';
  const isPace =
    deliveryType === 'fast' ||
    deliveryType === 'bouncer' ||
    deliveryType === 'short_ball' ||
    deliveryType === 'yorker' ||
    deliveryType === 'inswing' ||
    deliveryType === 'outswing' ||
    deliveryType === 'reverse_swing';

  const ballStepScale = clamp01(12 / totalMatchBalls) * 0.55 + 0.012;
  const wearDelta = ballStepScale * (isDry ? 1.25 : isWet ? 0.45 : 0.95);
  const crackDelta = ballStepScale * (isDry ? 1.35 : isWet ? 0.25 : 0.85) * (isPace ? 1.1 : 0.95);
  const footmarkDelta = ballStepScale * (isPace ? 1.45 : 1.15);

  const nextWear = clamp01(Math.max(current.pitchWear + wearDelta, progressRatio * 0.72));
  const nextCracks = clamp01(Math.max(current.crackDensity + crackDelta, progressRatio * 0.65));
  const nextFootmarks = clamp01(Math.max(current.footmarkIntensity + footmarkDelta, progressRatio * 0.80));

  // Refresh baseline rough zones and record/deepen scuff where the ball actually pitched
  const baseRoughs = buildBaselineRoughZones(nextFootmarks, nextWear);
  const existingScuffs = current.roughZones
    .filter((z) => z.kind === 'scuff')
    .map((z) => ({ ...z }));

  const clampedX = Math.max(-1.42, Math.min(1.42, pitchX));
  const clampedZ = Math.max(-2.5, Math.min(9.5, pitchZ));

  if (Math.abs(clampedX) <= 1.45 && clampedZ >= -3.0 && clampedZ <= 9.6) {
    const nearby = existingScuffs.find(
      (s) => Math.hypot(s.x - clampedX, (s.z - clampedZ) * 0.65) < 0.28,
    );
    if (nearby) {
      nearby.intensity = clamp01(nearby.intensity + 0.16);
      nearby.radiusX = Math.min(0.32, nearby.radiusX + 0.015);
      nearby.radiusZ = Math.min(0.46, nearby.radiusZ + 0.02);
    } else {
      existingScuffs.push({
        x: clampedX,
        z: clampedZ,
        radiusX: isPace ? 0.15 : 0.19,
        radiusZ: isPace ? 0.26 : 0.22,
        intensity: isPace ? 0.34 : 0.28,
        kind: 'scuff',
      });
      if (existingScuffs.length > 32) {
        existingScuffs.shift();
      }
    }
  }

  const preset = PITCH_CONDITION_PRESETS[current.condition];
  const accumulatedWearBonus = Math.max(0, nextWear - preset.pitchWear);
  const crackBonus = Math.max(0, nextCracks - preset.crackDensity) * 0.28;
  const footmarkBonus = Math.max(0, nextFootmarks - preset.footmarkIntensity) * 0.24;

  const updatedSpinFriction = Number(
    Math.min(
      2.15,
      preset.spinFrictionMultiplier + accumulatedWearBonus * 0.45 + crackBonus + footmarkBonus,
    ).toFixed(3),
  );
  const updatedBounce = Number(
    Math.max(
      0.76,
      preset.bounceMultiplier - accumulatedWearBonus * 0.06 - crackBonus * 0.05,
    ).toFixed(3),
  );

  // Automatic wear-driven surface evolution late in multi-over matches when dynamic surface is active
  let nextCondition = current.condition;
  if (isDynamicSurface && !isWet) {
    if (current.condition === 'green_top' && nextWear >= 0.42) {
      nextCondition = 'flat';
    } else if (current.condition === 'flat' && nextWear >= 0.58) {
      nextCondition = 'dusty';
    } else if (current.condition === 'dusty' && nextWear >= 0.82 && nextCracks >= 0.72) {
      nextCondition = 'cracked';
    }
  }

  const resolvedPreset = PITCH_CONDITION_PRESETS[nextCondition];

  return {
    ...current,
    condition: nextCondition,
    label: nextCondition !== current.condition ? resolvedPreset.label : current.label,
    shortLabel: nextCondition !== current.condition ? resolvedPreset.shortLabel : current.shortLabel,
    description: nextCondition !== current.condition ? resolvedPreset.description : current.description,
    tintColor: nextCondition !== current.condition ? resolvedPreset.tintColor : current.tintColor,
    pitchWear: nextWear,
    crackDensity: nextCracks,
    footmarkIntensity: nextFootmarks,
    roughZones: [...baseRoughs, ...existingScuffs],
    spinFrictionMultiplier: Math.max(updatedSpinFriction, resolvedPreset.spinFrictionMultiplier),
    bounceMultiplier: Math.min(updatedBounce, resolvedPreset.bounceMultiplier),
  };
}

export interface LocalPitchSurfaceModifiers {
  localRoughFactor: number; // 0..1
  localSpinBoost: number; // >= 1.0 multiplier when pitching in footmarks / rough / cracks
  localBounceScale: number; // subtle grip/bite adjustment
  hitRough: boolean;
}

/**
 * Evaluates localized rough, footmark, and crack interaction at the ball's bounce coordinate.
 * Deterministic (no randomness) so live physics and trajectory predictor agree.
 */
export function computeLocalPitchSurfaceModifiers(
  pitchState: Pick<PitchConditionState, 'crackDensity' | 'footmarkIntensity' | 'roughZones'>,
  bounceX: number,
  bounceZ: number,
): LocalPitchSurfaceModifiers {
  let maxRough = 0;
  for (const spot of pitchState.roughZones) {
    const dx = (bounceX - spot.x) / Math.max(0.08, spot.radiusX);
    const dz = (bounceZ - spot.z) / Math.max(0.12, spot.radiusZ);
    const distSq = dx * dx + dz * dz;
    if (distSq < 1.35) {
      const falloff = Math.max(0, 1 - distSq / 1.35);
      const contrib = falloff * spot.intensity;
      if (contrib > maxRough) maxRough = contrib;
    }
  }

  // Deterministic crack fissure grid pattern concentrated along good-length and outside-off/leg zones
  const crackPattern =
    0.5 +
    0.5 *
      Math.sin(bounceX * 14.3 + bounceZ * 3.7) *
      Math.cos(bounceZ * 7.9 - bounceX * 8.1);
  const crackActive = Math.max(0, crackPattern - 0.42) * 1.72 * pitchState.crackDensity;

  const localRoughFactor = clamp01(maxRough);
  const localSpinBoost = Math.min(
    1.78,
    1.0 +
      localRoughFactor * 0.46 +
      crackActive * 0.24 +
      pitchState.footmarkIntensity * 0.14,
  );
  const localBounceScale = Math.max(
    0.88,
    1.0 - localRoughFactor * 0.06 - crackActive * 0.05,
  );

  return {
    localRoughFactor,
    localSpinBoost,
    localBounceScale,
    hitRough: localRoughFactor >= 0.32,
  };
}
