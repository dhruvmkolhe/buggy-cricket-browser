import { clamp } from './physics';
import type { InningsPhase, PlayerRole, ScreenState } from './types';

export type DeliveryCategory = 'pace' | 'spin' | 'length';
export type BowlingHudTier = 'compact_landscape' | 'compact_portrait' | 'tablet' | 'desktop';

export interface BowlingTargetZoneInfo {
  lengthLabel: string;
  lineLabel: string;
  summary: string;
  padLeftPct: number;
  padTopPct: number;
}

export interface PitchMarkerVisualState {
  visible: boolean;
  haloOpacity: number;
  ringOpacity: number;
  innerPipOpacity: number;
  previewOpacity: number;
  scale: number;
  accentHex: string;
}

export const PITCH_PAD_BOUNDS = {
  minX: -0.85,
  maxX: 0.85,
  minZ: -1.6,
  maxZ: 8.8,
} as const;

/**
 * Classifies the active viewport into one of four clean adaptive bowling HUD tiers
 * without splitting into separate component trees.
 */
export function classifyBowlingHudTier(width: number, height: number): BowlingHudTier {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  if (safeH <= 540 && safeW < 1024 && safeW > safeH) {
    return 'compact_landscape';
  }
  if (safeW < 640) {
    return 'compact_portrait';
  }
  if (safeW < 1024) {
    return 'tablet';
  }
  return 'desktop';
}

/**
 * Converts normalized pad coordinates (0..1) into world pitch aim (X, Z).
 */
export function mapPadNormToWorldTarget(nx: number, ny: number): { x: number; z: number } {
  const clampedNx = clamp(nx, 0, 1);
  const clampedNy = clamp(ny, 0, 1);
  const x =
    PITCH_PAD_BOUNDS.minX + clampedNx * (PITCH_PAD_BOUNDS.maxX - PITCH_PAD_BOUNDS.minX);
  const z =
    PITCH_PAD_BOUNDS.minZ + clampedNy * (PITCH_PAD_BOUNDS.maxZ - PITCH_PAD_BOUNDS.minZ);
  return { x, z };
}

/**
 * Computes human-readable bowling length/line zone + clamped mini-pad coordinates.
 */
export function describeBowlingTargetZone(aimX: number, aimZ: number): BowlingTargetZoneInfo {
  let lengthLabel: string;
  if (aimZ < 0.2) {
    lengthLabel = 'Short';
  } else if (aimZ < 2.8) {
    lengthLabel = 'Back of Length';
  } else if (aimZ < 5.6) {
    lengthLabel = 'Good Length';
  } else if (aimZ < 7.8) {
    lengthLabel = 'Full';
  } else if (aimZ < 8.85) {
    lengthLabel = 'Yorker';
  } else {
    lengthLabel = 'Full Toss';
  }

  let lineLabel: string;
  if (aimX <= -0.34) {
    lineLabel = 'Wide Leg';
  } else if (aimX < -0.1) {
    lineLabel = 'Leg Stump';
  } else if (aimX <= 0.1) {
    lineLabel = 'Middle';
  } else if (aimX < 0.36) {
    lineLabel = 'Off Stump';
  } else {
    lineLabel = 'Outside Off';
  }

  const padLeftPct = clamp(
    ((aimX - PITCH_PAD_BOUNDS.minX) / (PITCH_PAD_BOUNDS.maxX - PITCH_PAD_BOUNDS.minX)) * 100,
    5,
    95,
  );
  const padTopPct = clamp(
    ((aimZ - PITCH_PAD_BOUNDS.minZ) / (PITCH_PAD_BOUNDS.maxZ - PITCH_PAD_BOUNDS.minZ)) * 100,
    5,
    95,
  );

  return {
    lengthLabel,
    lineLabel,
    summary: `${lengthLabel} · ${lineLabel}`,
    padLeftPct,
    padTopPct,
  };
}

/**
 * Computes restrained, non-intrusive target reticle & trajectory preview opacity across phases.
 * Fades out smoothly during bowler run-up so the main pitch view stays unobstructed at release.
 */
export function computePitchMarkerVisualState(params: {
  screen: ScreenState;
  playerRole: PlayerRole;
  phase: InningsPhase;
  bowlerRunUpProgress: number;
  deliveryCategory: DeliveryCategory;
  isPointerAiming?: boolean;
}): PitchMarkerVisualState {
  const accentHex =
    params.deliveryCategory === 'spin'
      ? '#38bdf8'
      : params.deliveryCategory === 'length'
        ? '#f97316'
        : '#ef4444';

  if (params.screen !== 'playing') {
    return {
      visible: false,
      haloOpacity: 0,
      ringOpacity: 0,
      innerPipOpacity: 0,
      previewOpacity: 0,
      scale: 1,
      accentHex,
    };
  }

  if (params.playerRole === 'bowling') {
    if (params.phase === 'pre_delivery') {
      const activeBoost = params.isPointerAiming ? 1 : 0;
      return {
        visible: true,
        haloOpacity: 0.64 + activeBoost * 0.14,
        ringOpacity: 0.92 + activeBoost * 0.06,
        innerPipOpacity: 0.95 + activeBoost * 0.04,
        previewOpacity: 0.54 + activeBoost * 0.14,
        scale: params.isPointerAiming ? 1.08 : 1.0,
        accentHex,
      };
    }

    if (params.phase === 'run_up') {
      const p = clamp(params.bowlerRunUpProgress, 0, 1);
      const markerFade = clamp(1 - p * 0.88, 0.28, 1);
      const previewFade = clamp(1 - p * 1.8, 0, 1);
      return {
        visible: true,
        haloOpacity: 0.58 * markerFade,
        ringOpacity: 0.86 * markerFade,
        innerPipOpacity: 0.9 * markerFade,
        previewOpacity: 0.48 * previewFade,
        scale: 0.96,
        accentHex,
      };
    }
  }

  if (
    params.playerRole === 'batting' &&
    (params.phase === 'ball_in_flight' || params.phase === 'run_up')
  ) {
    return {
      visible: true,
      haloOpacity: 0.66,
      ringOpacity: 0.9,
      innerPipOpacity: 0.95,
      previewOpacity: params.phase === 'run_up' ? 0.24 : 0,
      scale: 0.88,
      accentHex,
    };
  }

  return {
    visible: false,
    haloOpacity: 0,
    ringOpacity: 0,
    innerPipOpacity: 0,
    previewOpacity: 0,
    scale: 1,
    accentHex,
  };
}
