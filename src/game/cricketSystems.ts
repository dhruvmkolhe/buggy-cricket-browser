import { clamp } from './physics';
import { TEAMS, getFielderPlayerName, getTeamById, getTeamRoster } from './rules';
import type {
  BowlingActionStyle,
  CareerProState,
  CommentaryLanguage,
  CustomMatchRules,
  CustomSquadSlot,
  FieldPreset,
  FielderAthleticStats,
  FielderState,
  GameplaySettings,
  PlayerRole,
  ShotStyle,
  TeamConfig,
  TeamCustomizationData,
  TossState,
} from './types';

const CAREER_PRO_KEY = 'wicket_willow_career_pro_v1';
const TEAM_CUSTOM_KEY = 'wicket_willow_team_custom_v1';
const SETTINGS_KEY = 'wicket_willow_settings_v1';
const CUSTOM_RULES_KEY = 'wicket_willow_custom_rules_v1';

export const SHOT_STYLE_OPTIONS: Array<{
  id: ShotStyle;
  label: string;
  short: string;
  defaultAngle: number;
  defaultLofted: boolean;
}> = [
  { id: 'auto', label: 'Auto Adapt', short: 'Auto', defaultAngle: 18, defaultLofted: false },
  { id: 'defensive', label: 'Forward Defence', short: 'Defence', defaultAngle: 4, defaultLofted: false },
  { id: 'straight_drive', label: 'Straight Drive', short: 'Straight', defaultAngle: 0, defaultLofted: false },
  { id: 'cover_drive', label: 'Cover Drive', short: 'Cover', defaultAngle: 48, defaultLofted: false },
  { id: 'pull', label: 'Pull Shot', short: 'Pull', defaultAngle: -72, defaultLofted: false },
  { id: 'hook', label: 'Hook Shot', short: 'Hook', defaultAngle: -118, defaultLofted: true },
  { id: 'cut', label: 'Square Cut', short: 'Cut', defaultAngle: 88, defaultLofted: false },
  { id: 'late_cut', label: 'Late Cut', short: 'Late Cut', defaultAngle: 132, defaultLofted: false },
  { id: 'sweep', label: 'Sweep', short: 'Sweep', defaultAngle: -84, defaultLofted: false },
  { id: 'reverse_sweep', label: 'Reverse Sweep', short: 'Rev Sweep', defaultAngle: 104, defaultLofted: false },
  { id: 'paddle_sweep', label: 'Paddle Sweep', short: 'Paddle', defaultAngle: -134, defaultLofted: false },
  { id: 'upper_cut', label: 'Upper Cut', short: 'Upper Cut', defaultAngle: 136, defaultLofted: true },
  { id: 'helicopter', label: 'Helicopter Shot', short: 'Helicopter', defaultAngle: -44, defaultLofted: true },
];

export const BOWLING_ACTION_OPTIONS: Array<{ id: BowlingActionStyle; label: string }> = [
  { id: 'classic_side', label: 'Classic Side-On' },
  { id: 'high_arm', label: 'High-Arm Seam' },
  { id: 'whippy_sling', label: 'Whippy Sling' },
  { id: 'spin_loop', label: 'Looping Spinner' },
];

export const DEFAULT_GAMEPLAY_SETTINGS: GameplaySettings = {
  difficultyLevel: 'adaptive',
  pitchPreference: 'dynamic',
  timeOfDayOverride: 'stadium_default',
  commentaryEnabled: true,
  commentaryLanguage: 'en',
  battingControlMode: 'timing',
  manualShotSelection: false,
  manualRunning: false,
  manualFielding: false,
  showTrajectoryPreview: false,
  keyBindings: {
    aimLeft: 'a',
    aimRight: 'd',
    swing: ' ',
    loft: 'shift',
    footwork: 'f',
    runCall: 'e',
    dive: 'q',
  },
};

export const DEFAULT_CUSTOM_RULES: CustomMatchRules = {
  oversLimit: 5,
  wicketsLimit: 10,
  powerplayOvers: 2,
  dlsEnabled: true,
  dewEnabled: true,
  ballWearEnabled: true,
  wideNoBallStrictness: 'standard',
  matchTypeLabel: 'Custom Rules',
};

export function createInitialTossState(): TossState {
  return {
    completed: false,
    callerCall: null,
    coinResult: null,
    winner: null,
    winnerName: null,
    decision: null,
  };
}

export function performCoinToss(
  call: 'heads' | 'tails',
  playerTeamName: string,
  opponentTeamName: string,
  pitchCondition: string,
  randValue = Math.random(),
): TossState {
  const coinResult: 'heads' | 'tails' = randValue < 0.5 ? 'heads' : 'tails';
  const playerWon = coinResult === call;
  const aiDecision: PlayerRole = pitchCondition === 'green_top' ? 'bowling' : 'batting';
  return {
    completed: playerWon ? false : true,
    callerCall: call,
    coinResult,
    winner: playerWon ? 'player' : 'opponent',
    winnerName: playerWon ? playerTeamName : opponentTeamName,
    decision: playerWon ? null : aiDecision,
  };
}

/**
 * Standard resource-table approximation for Duckworth-Lewis-Stern (DLS) target adjustments.
 */
function dlsResourcePercent(oversRemaining: number, wicketsLost: number): number {
  const ov = Math.max(0, oversRemaining);
  const wFactor = clamp(1 - Math.pow(clamp(wicketsLost, 0, 10) / 10, 1.45) * 0.86, 0.08, 1);
  const ovFactor = 1 - Math.exp(-0.075 * ov);
  const norm = 1 - Math.exp(-0.075 * 50);
  return clamp((ovFactor / norm) * wFactor * 100, 0, 100);
}

export function computeDlsRevisedTarget(input: {
  firstInningsRuns: number;
  originalOvers: number;
  revisedOvers: number;
  wicketsLostInChase: number;
  oversBowledInChase: number;
}): { revisedTarget: number; parScore: number } {
  const r1 = dlsResourcePercent(input.originalOvers, 0);
  const r2Full = dlsResourcePercent(input.revisedOvers, 0);
  const r2Rem = dlsResourcePercent(
    Math.max(0, input.revisedOvers - input.oversBowledInChase),
    input.wicketsLostInChase,
  );
  const r2Used = Math.max(0, r2Full - r2Rem);
  const scale = r1 > 0 ? r2Full / r1 : 1;
  const revisedTarget = Math.max(2, Math.round(input.firstInningsRuns * scale) + 1);
  const parScore = Math.max(0, Math.floor((input.firstInningsRuns * (r2Used / Math.max(1, r1)))));
  return { revisedTarget, parScore };
}

export const FIELD_PRESET_LAYOUTS: Record<
  Exclude<FieldPreset, 'custom'>,
  Array<{ id: string; name: string; role: FielderState['role']; x: number; z: number }>
> = {
  balanced: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.2 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'First Slip', role: 'fielder', x: 2.2, z: 12.6 },
    { id: 'third', name: 'Third Man', role: 'fielder', x: 24, z: 42 },
    { id: 'point', name: 'Point', role: 'fielder', x: 26, z: 4 },
    { id: 'cover', name: 'Extra Cover', role: 'fielder', x: 22, z: -18 },
    { id: 'midoff', name: 'Mid-Off', role: 'fielder', x: 9, z: -32 },
    { id: 'midon', name: 'Mid-On', role: 'fielder', x: -10, z: -31 },
    { id: 'midwkt', name: 'Deep Midwicket', role: 'fielder', x: -38, z: -18 },
    { id: 'sqleg', name: 'Square Leg', role: 'fielder', x: -29, z: 8 },
    { id: 'fine', name: 'Fine Leg', role: 'fielder', x: -24, z: 40 },
  ],
  attacking: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.1 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'First Slip', role: 'fielder', x: 2.0, z: 12.5 },
    { id: 'third', name: 'Second Slip', role: 'fielder', x: 3.8, z: 12.2 },
    { id: 'point', name: 'Backward Point', role: 'fielder', x: 18, z: 9 },
    { id: 'cover', name: 'Cover', role: 'fielder', x: 19, z: -12 },
    { id: 'midoff', name: 'Mid-Off', role: 'fielder', x: 8, z: -23 },
    { id: 'midon', name: 'Mid-On', role: 'fielder', x: -8, z: -23 },
    { id: 'midwkt', name: 'Short Midwicket', role: 'fielder', x: -17, z: -5 },
    { id: 'sqleg', name: 'Square Leg', role: 'fielder', x: -21, z: 7 },
    { id: 'fine', name: 'Short Fine', role: 'fielder', x: -15, z: 22 },
  ],
  defensive: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.3 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'Deep Cover', role: 'fielder', x: 52, z: -22 },
    { id: 'third', name: 'Deep Third', role: 'fielder', x: 38, z: 46 },
    { id: 'point', name: 'Deep Point', role: 'fielder', x: 56, z: 8 },
    { id: 'cover', name: 'Long-Off', role: 'fielder', x: 22, z: -56 },
    { id: 'midoff', name: 'Straight Long-Off', role: 'fielder', x: 6, z: -58 },
    { id: 'midon', name: 'Long-On', role: 'fielder', x: -20, z: -56 },
    { id: 'midwkt', name: 'Deep Midwicket', role: 'fielder', x: -52, z: -26 },
    { id: 'sqleg', name: 'Deep Square', role: 'fielder', x: -56, z: 10 },
    { id: 'fine', name: 'Deep Fine Leg', role: 'fielder', x: -36, z: 48 },
  ],
  powerplay: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.2 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'First Slip', role: 'fielder', x: 2.1, z: 12.5 },
    { id: 'third', name: 'Third Man', role: 'fielder', x: 30, z: 44 },
    { id: 'point', name: 'Point', role: 'fielder', x: 24, z: 4 },
    { id: 'cover', name: 'Cover', role: 'fielder', x: 20, z: -14 },
    { id: 'midoff', name: 'Mid-Off', role: 'fielder', x: 8, z: -24 },
    { id: 'midon', name: 'Mid-On', role: 'fielder', x: -9, z: -24 },
    { id: 'midwkt', name: 'Midwicket', role: 'fielder', x: -22, z: -10 },
    { id: 'sqleg', name: 'Deep Square Leg', role: 'fielder', x: -46, z: 8 },
    { id: 'fine', name: 'Short Fine Leg', role: 'fielder', x: -16, z: 22 },
  ],
  death: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.3 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'Short Third', role: 'fielder', x: 16, z: 20 },
    { id: 'third', name: 'Deep Point', role: 'fielder', x: 54, z: 12 },
    { id: 'point', name: 'Extra Cover', role: 'fielder', x: 24, z: -16 },
    { id: 'cover', name: 'Long-Off', role: 'fielder', x: 20, z: -56 },
    { id: 'midoff', name: 'Long-On', role: 'fielder', x: -18, z: -56 },
    { id: 'midon', name: 'Mid-On', role: 'fielder', x: -10, z: -24 },
    { id: 'midwkt', name: 'Deep Midwicket', role: 'fielder', x: -50, z: -28 },
    { id: 'sqleg', name: 'Deep Square', role: 'fielder', x: -52, z: 12 },
    { id: 'fine', name: 'Fine Leg', role: 'fielder', x: -30, z: 46 },
  ],
  umbrella: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.1 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'First Slip', role: 'fielder', x: 2.0, z: 12.5 },
    { id: 'third', name: 'Second Slip', role: 'fielder', x: 3.7, z: 12.2 },
    { id: 'point', name: 'Third Slip', role: 'fielder', x: 5.5, z: 11.7 },
    { id: 'cover', name: 'Gully', role: 'fielder', x: 9.0, z: 9.8 },
    { id: 'midoff', name: 'Mid-Off', role: 'fielder', x: 9.5, z: -24 },
    { id: 'midon', name: 'Mid-On', role: 'fielder', x: -9.5, z: -24 },
    { id: 'midwkt', name: 'Cover', role: 'fielder', x: 20, z: -10 },
    { id: 'sqleg', name: 'Square Leg', role: 'fielder', x: -22, z: 6 },
    { id: 'fine', name: 'Fine Leg', role: 'fielder', x: -24, z: 40 },
  ],
  off_ring: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.2 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'First Slip', role: 'fielder', x: 2.3, z: 12.5 },
    { id: 'third', name: 'Backward Point', role: 'fielder', x: 20, z: 9 },
    { id: 'point', name: 'Deep Point', role: 'fielder', x: 52, z: 4 },
    { id: 'cover', name: 'Extra Cover', role: 'fielder', x: 21, z: -15 },
    { id: 'midoff', name: 'Deep Cover', role: 'fielder', x: 48, z: -24 },
    { id: 'midon', name: 'Mid-Off', role: 'fielder', x: 9, z: -24 },
    { id: 'midwkt', name: 'Mid-On', role: 'fielder', x: -10, z: -24 },
    { id: 'sqleg', name: 'Short Midwicket', role: 'fielder', x: -18, z: -6 },
    { id: 'fine', name: 'Short Fine Leg', role: 'fielder', x: -16, z: 20 },
  ],
  leg_trap: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.2 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'Short Third', role: 'fielder', x: 15, z: 20 },
    { id: 'third', name: 'Point', role: 'fielder', x: 22, z: 4 },
    { id: 'point', name: 'Mid-Off', role: 'fielder', x: 9, z: -24 },
    { id: 'cover', name: 'Mid-On', role: 'fielder', x: -10, z: -24 },
    { id: 'midoff', name: 'Short Midwicket', role: 'fielder', x: -17, z: -6 },
    { id: 'midon', name: 'Deep Midwicket', role: 'fielder', x: -48, z: -24 },
    { id: 'midwkt', name: 'Square Leg', role: 'fielder', x: -20, z: 7 },
    { id: 'sqleg', name: 'Deep Square Leg', role: 'fielder', x: -53, z: 10 },
    { id: 'fine', name: 'Fine Leg', role: 'fielder', x: -18, z: 22 },
  ],
  spin_attack: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 11.4 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'First Slip', role: 'fielder', x: 1.9, z: 11.8 },
    { id: 'third', name: 'Silly Point', role: 'fielder', x: 4.8, z: 7.4 },
    { id: 'point', name: 'Short Leg', role: 'fielder', x: -4.8, z: 7.4 },
    { id: 'cover', name: 'Cover', role: 'fielder', x: 20, z: -12 },
    { id: 'midoff', name: 'Long-Off', role: 'fielder', x: 18, z: -55 },
    { id: 'midon', name: 'Mid-On', role: 'fielder', x: -10, z: -24 },
    { id: 'midwkt', name: 'Deep Midwicket', role: 'fielder', x: -48, z: -22 },
    { id: 'sqleg', name: 'Square Leg', role: 'fielder', x: -21, z: 6 },
    { id: 'fine', name: 'Short Fine Leg', role: 'fielder', x: -15, z: 20 },
  ],
  in_out: [
    { id: 'wk', name: 'Keeper', role: 'keeper', x: 0.15, z: 12.2 },
    { id: 'bwl', name: 'Bowler', role: 'bowler', x: 0.78, z: -10.6 },
    { id: 'slip', name: 'Short Third', role: 'fielder', x: 15, z: 21 },
    { id: 'third', name: 'Point', role: 'fielder', x: 22, z: 3 },
    { id: 'point', name: 'Deep Cover', role: 'fielder', x: 49, z: -22 },
    { id: 'cover', name: 'Mid-Off', role: 'fielder', x: 9, z: -25 },
    { id: 'midoff', name: 'Long-On', role: 'fielder', x: -18, z: -56 },
    { id: 'midon', name: 'Short Midwicket', role: 'fielder', x: -20, z: -8 },
    { id: 'midwkt', name: 'Deep Square Leg', role: 'fielder', x: -53, z: 11 },
    { id: 'sqleg', name: 'Short Fine Leg', role: 'fielder', x: -17, z: 21 },
    { id: 'fine', name: 'Deep Third', role: 'fielder', x: 34, z: 45 },
  ],
};

export interface FieldMapPresetMeta {
  id: Exclude<FieldPreset, 'custom'>;
  label: string;
  shortLabel: string;
  category: 'powerplay' | 'pace' | 'spin' | 'death' | 'general';
  description: string;
  outsideCount: number;
}

export const FIELD_MAP_PRESETS: FieldMapPresetMeta[] = [
  {
    id: 'powerplay',
    label: 'Powerplay Ring',
    shortLabel: 'PP Ring',
    category: 'powerplay',
    description: '7 inside the 30-yd circle with Third Man & Deep Square protection.',
    outsideCount: 2,
  },
  {
    id: 'balanced',
    label: 'Balanced Standard',
    shortLabel: 'Balanced',
    category: 'general',
    description: 'All-round spread covering slip, drive lanes, and leg boundaries.',
    outsideCount: 6,
  },
  {
    id: 'attacking',
    label: 'Attacking Slips',
    shortLabel: 'Attacking',
    category: 'pace',
    description: '2 slips + tight catching ring to hunt top-order wickets.',
    outsideCount: 0,
  },
  {
    id: 'umbrella',
    label: 'Slip Umbrella',
    shortLabel: 'Umbrella',
    category: 'pace',
    description: '3 slips + gully cordon for aggressive swing & seam bowling.',
    outsideCount: 1,
  },
  {
    id: 'off_ring',
    label: 'Off-Side Ring',
    shortLabel: 'Off Ring',
    category: 'pace',
    description: 'Packed off-side cordon + deep point & cover for outside-off lines.',
    outsideCount: 2,
  },
  {
    id: 'leg_trap',
    label: 'Leg-Side Trap',
    shortLabel: 'Leg Trap',
    category: 'pace',
    description: 'Heavy leg-side ring with deep square & midwicket pull catchers.',
    outsideCount: 2,
  },
  {
    id: 'spin_attack',
    label: 'Spin Catching',
    shortLabel: 'Spin Trap',
    category: 'spin',
    description: 'Slip, silly point & short leg close-in plus long-off & cow corner.',
    outsideCount: 2,
  },
  {
    id: 'in_out',
    label: 'In-Out Split',
    shortLabel: 'In-Out',
    category: 'general',
    description: '4 deep boundary riders paired with 5 tight inner-ring catchers.',
    outsideCount: 4,
  },
  {
    id: 'death',
    label: 'Death Overs',
    shortLabel: 'Death',
    category: 'death',
    description: 'Yorker wall protecting straight long boundaries & deep square.',
    outsideCount: 7,
  },
  {
    id: 'defensive',
    label: 'Boundary Spread',
    shortLabel: 'Spread',
    category: 'death',
    description: 'All 9 outfielders patrolling the boundary rope to shut down 4s/6s.',
    outsideCount: 9,
  },
];

export interface FieldingSpotPreset {
  id: string;
  label: string;
  short: string;
  x: number;
  z: number;
}

export const COMMON_FIELDING_SPOTS: FieldingSpotPreset[] = [
  { id: 'spot_slip1', label: 'First Slip', short: '1st Slip', x: 2.2, z: 12.5 },
  { id: 'spot_slip2', label: 'Second Slip', short: '2nd Slip', x: 4.1, z: 12.1 },
  { id: 'spot_gully', label: 'Gully', short: 'Gully', x: 9.2, z: 10.2 },
  { id: 'spot_third', label: 'Third Man', short: '3rd Man', x: 29, z: 43 },
  { id: 'spot_bpoint', label: 'Backward Point', short: 'Bwd Pt', x: 20, z: 10 },
  { id: 'spot_point', label: 'Point', short: 'Point', x: 24, z: 3 },
  { id: 'spot_dpoint', label: 'Deep Point', short: 'Deep Pt', x: 54, z: 6 },
  { id: 'spot_cover', label: 'Cover', short: 'Cover', x: 21, z: -13 },
  { id: 'spot_dcover', label: 'Deep Cover', short: 'Deep Cov', x: 50, z: -24 },
  { id: 'spot_midoff', label: 'Mid-Off', short: 'Mid-Off', x: 9.5, z: -25 },
  { id: 'spot_longoff', label: 'Long-Off', short: 'Long-Off', x: 19, z: -56 },
  { id: 'spot_midon', label: 'Mid-On', short: 'Mid-On', x: -9.5, z: -25 },
  { id: 'spot_longon', label: 'Long-On', short: 'Long-On', x: -19, z: -56 },
  { id: 'spot_midwkt', label: 'Midwicket', short: 'Midwkt', x: -21, z: -10 },
  { id: 'spot_dmidwkt', label: 'Deep Midwicket', short: 'Deep MW', x: -49, z: -26 },
  { id: 'spot_sqleg', label: 'Square Leg', short: 'Sq Leg', x: -22, z: 6 },
  { id: 'spot_dsqleg', label: 'Deep Square Leg', short: 'Deep Sq', x: -54, z: 10 },
  { id: 'spot_fine', label: 'Fine Leg', short: 'Fine Leg', x: -24, z: 40 },
];

export function classifyFieldPositionName(x: number, z: number): string {
  const distFromStumps = Math.hypot(x, z - 10.06);
  const distFromCenter = Math.hypot(x, z);
  const isDeep = distFromCenter > 30;
  const offSide = x >= 0;

  // Very close catching zone around batter stumps (z ≈ 10.06)
  if (distFromStumps < 6.5 && z >= 8.5) {
    if (offSide) {
      if (x < 3.0) return 'First Slip';
      if (x < 4.9) return 'Second Slip';
      return 'Third Slip';
    }
    return z > 10.5 ? 'Leg Slip' : 'Short Leg';
  }
  if (distFromStumps < 12 && z >= 3.5 && z < 11.5) {
    return offSide ? (x > 6 ? 'Gully' : 'Silly Point') : 'Short Leg';
  }

  // Angle around batter crease: 0 deg = straight down ground (-z), +90 = off (+x), -90 = leg (-x), ±180 = behind keeper (+z)
  const angleDeg = (Math.atan2(x, -(z - 10.06)) * 180) / Math.PI;
  const absAngle = Math.abs(angleDeg);

  if (absAngle <= 24) {
    if (distFromCenter < 16) return offSide ? 'Silly Mid-Off' : 'Silly Mid-On';
    if (isDeep) return offSide ? 'Long-Off' : 'Long-On';
    return offSide ? 'Mid-Off' : 'Mid-On';
  }
  if (absAngle <= 56) {
    if (offSide) {
      return isDeep ? 'Deep Extra Cover' : absAngle > 38 ? 'Extra Cover' : 'Cover';
    }
    return isDeep ? 'Deep Midwicket' : 'Midwicket';
  }
  if (absAngle <= 95) {
    if (offSide) {
      return isDeep ? 'Deep Point' : absAngle < 76 ? 'Cover Point' : 'Point';
    }
    return isDeep ? 'Deep Square Leg' : 'Square Leg';
  }
  if (absAngle <= 125) {
    if (offSide) {
      return isDeep ? 'Deep Backward Point' : 'Backward Point';
    }
    return isDeep ? 'Deep Backward Square' : 'Backward Square';
  }
  if (offSide) {
    return isDeep ? 'Third Man' : 'Short Third';
  }
  return isDeep ? 'Deep Fine Leg' : 'Short Fine Leg';
}

export function mirrorFieldPositionsOffLeg(
  fielders: FielderState[],
): Array<{ id: string; x: number; z: number }> {
  return fielders
    .filter((f) => f.role === 'fielder')
    .map((f) => ({
      id: f.id,
      x: Number((-f.homePos.x).toFixed(2)),
      z: Number(f.homePos.z.toFixed(2)),
    }));
}

export interface SavedCustomFieldBlueprint {
  slot: 1 | 2;
  name: string;
  positions: Array<{ id: string; x: number; z: number }>;
  updatedAt: number;
}

const CUSTOM_FIELD_SLOTS_KEY = 'wicket_willow_custom_fields_v1';

export function loadSavedCustomFields(): SavedCustomFieldBlueprint[] {
  try {
    const raw = globalThis.localStorage?.getItem(CUSTOM_FIELD_SLOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomFieldSlot(
  slot: 1 | 2,
  fielders: FielderState[],
  name?: string,
): SavedCustomFieldBlueprint[] {
  const existing = loadSavedCustomFields().filter((s) => s.slot !== slot);
  const blueprint: SavedCustomFieldBlueprint = {
    slot,
    name: name?.trim() || `Custom Setup ${slot}`,
    positions: fielders
      .filter((f) => f.role === 'fielder')
      .map((f) => ({
        id: f.id,
        x: Number(f.homePos.x.toFixed(2)),
        z: Number(f.homePos.z.toFixed(2)),
      })),
    updatedAt: Date.now(),
  };
  const next = [...existing, blueprint].sort((a, b) => a.slot - b.slot);
  try {
    globalThis.localStorage?.setItem(CUSTOM_FIELD_SLOTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota failures
  }
  return next;
}

export function countFieldersOutsideCircle(fielders: FielderState[]): number {
  let count = 0;
  for (const f of fielders) {
    if (f.role === 'keeper' || f.role === 'bowler') continue;
    const dist = Math.hypot(f.homePos.x, f.homePos.z);
    if (dist > 28.5) count += 1;
  }
  return count;
}

function hashNameSeed(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function computePlayerAthleticStats(input: {
  playerName: string;
  role: FielderState['role'];
  fieldPositionId?: string;
  teamRating?: number;
  squadSlot?: CustomSquadSlot;
  careerPro?: CareerProState;
  isCareerProPlayer?: boolean;
}): FielderAthleticStats {
  if (input.isCareerProPlayer && input.careerPro && input.careerPro.created) {
    const pro = input.careerPro;
    return {
      sprintSpeed: clamp(Math.round(pro.fieldingSkill * 0.65 + pro.fitness * 0.35), 50, 99),
      agility: clamp(Math.round(pro.fieldingSkill * 0.72 + pro.fitness * 0.28), 50, 99),
      catching: clamp(Math.round(pro.fieldingSkill), 50, 99),
      throwArm: clamp(Math.round(pro.fieldingSkill * 0.56 + pro.bowlingSkill * 0.44), 50, 99),
      fitness: clamp(Math.round(pro.fitness), 40, 100),
    };
  }

  const seed = hashNameSeed(`${input.playerName}:${input.fieldPositionId ?? input.role}`);
  const jitterA = ((seed & 0xff) / 255 - 0.5) * 12;
  const jitterB = (((seed >>> 8) & 0xff) / 255 - 0.5) * 12;
  const jitterC = (((seed >>> 16) & 0xff) / 255 - 0.5) * 12;
  const jitterD = (((seed >>> 24) & 0xff) / 255 - 0.5) * 10;

  const slot = input.squadSlot;
  const teamBase = clamp(input.teamRating ?? 82, 60, 96);
  const fitness = clamp(Math.round(slot?.fitness ?? 88 + jitterD * 0.6), 40, 100);
  const form = clamp(slot?.form ?? 80, 40, 100);
  const bat = slot?.battingRating ?? teamBase;
  const bowl = slot?.bowlingRating ?? teamBase * 0.72;
  const slotRole = slot?.role ?? (input.role === 'keeper' ? 'WK' : input.role === 'bowler' ? 'Bowler' : 'Batter');

  const baseOverall = teamBase * 0.55 + Math.max(bat, bowl) * 0.28 + fitness * 0.12 + form * 0.05;
  const isWk = input.role === 'keeper' || slotRole === 'WK';
  const isAllRounder = slotRole === 'All-Rounder';
  const isBowler = input.role === 'bowler' || slotRole === 'Bowler';
  const isInnerRing =
    input.fieldPositionId === 'point' ||
    input.fieldPositionId === 'cover' ||
    input.fieldPositionId === 'slip' ||
    input.fieldPositionId === 'midwkt';
  const isOutfield =
    input.fieldPositionId === 'third' ||
    input.fieldPositionId === 'fine' ||
    input.fieldPositionId === 'midoff' ||
    input.fieldPositionId === 'midon';

  const sprintSpeed = clamp(
    Math.round(
      baseOverall +
        (isWk ? -2 : isAllRounder ? 5 : isBowler ? -1 : 3) +
        (isOutfield ? 4 : 0) +
        (fitness - 82) * 0.24 +
        jitterA,
    ),
    52,
    99,
  );
  const agility = clamp(
    Math.round(
      baseOverall +
        (isWk ? 7 : isAllRounder ? 4 : isBowler ? -3 : 2) +
        (isInnerRing ? 3 : 0) +
        (fitness - 82) * 0.22 +
        jitterB,
    ),
    52,
    99,
  );
  const catching = clamp(
    Math.round(
      baseOverall +
        (isWk ? 10 : isAllRounder ? 3 : isBowler ? -4 : 2) +
        (input.fieldPositionId === 'slip' ? 5 : 0) +
        jitterC,
    ),
    52,
    99,
  );
  const throwArm = clamp(
    Math.round(
      baseOverall +
        (isBowler ? 6 : isAllRounder ? 5 : isWk ? 1 : 0) +
        (isOutfield ? 3 : 0) +
        (bowl - 70) * 0.12 +
        jitterD,
    ),
    52,
    99,
  );

  return { sprintSpeed, agility, catching, throwArm, fitness };
}

export function deriveSpeedScaleFromStats(
  stats: FielderAthleticStats,
  role: FielderState['role'],
): number {
  const sprintNorm = clamp((stats.sprintSpeed - 50) / 49, 0, 1);
  const fitNorm = clamp((stats.fitness - 40) / 60, 0, 1);
  const combined = sprintNorm * 0.8 + fitNorm * 0.2;
  if (role === 'keeper') return 0.94 + combined * 0.14;
  if (role === 'bowler') return 0.92 + combined * 0.14;
  return 0.86 + combined * 0.26;
}

export function deriveSkillRatingFromStats(
  stats: FielderAthleticStats,
  role: FielderState['role'],
): number {
  const base = stats.catching * 0.44 + stats.agility * 0.32 + stats.throwArm * 0.24;
  return clamp(Math.round(role === 'keeper' ? base + 3 : base), 55, 99);
}

export function hydrateFieldersWithTeamRoster(
  fielders: FielderState[],
  input: {
    bowlingTeamId: string;
    teamCustomizations?: Record<string, TeamCustomizationData>;
    effectiveBatters?: string[];
    activeBowlerName?: string;
    careerPro?: CareerProState;
    isPlayerTeamBowling?: boolean;
  },
): void {
  const team = getTeamById(input.bowlingTeamId);
  const custom = input.teamCustomizations?.[input.bowlingTeamId];
  const customKeeperName =
    custom &&
    typeof custom.keeperSlot === 'number' &&
    custom.playingXI?.[custom.keeperSlot]?.name
      ? custom.playingXI[custom.keeperSlot].name
      : undefined;

  for (const f of fielders) {
    const playerName = getFielderPlayerName(
      input.bowlingTeamId,
      f.id,
      input.effectiveBatters,
      input.activeBowlerName,
      customKeeperName,
    );
    const squadSlot = custom?.playingXI?.find((slot) => slot.name === playerName);
    const isCareerProPlayer = Boolean(
      input.isPlayerTeamBowling &&
        input.careerPro &&
        input.careerPro.created &&
        !input.careerPro.retired &&
        input.careerPro.name === playerName,
    );
    const stats = computePlayerAthleticStats({
      playerName,
      role: f.role,
      fieldPositionId: f.id,
      teamRating: team.rating,
      squadSlot,
      careerPro: input.careerPro,
      isCareerProPlayer,
    });
    f.playerName = playerName;
    f.athleticStats = stats;
    f.speedScale = deriveSpeedScaleFromStats(stats, f.role);
    f.skillRating = deriveSkillRatingFromStats(stats, f.role);
  }
}

export function generateFieldersForPreset(
  preset: FieldPreset,
  powerplayActive: boolean,
  existing?: FielderState[],
): FielderState[] {
  if (preset === 'custom' && existing && existing.length > 0) {
    return existing.map((f) => ({
      ...f,
      homePos: { ...f.homePos },
      pos: { ...f.homePos },
      vel: { x: 0, y: 0, z: 0 },
      accel: { x: 0, z: 0 },
      diving: false,
      actionVariant: undefined,
      diveTimer: 0,
      diveDuration: undefined,
      diveHeight: undefined,
      diveCooldown: 0,
      recoverTimer: 0,
      diveDirX: undefined,
      diveDirZ: undefined,
      headingAngle: undefined,
      throwTimer: 0,
      throwDuration: undefined,
      throwTargetEnd: undefined,
      throwTargetX: undefined,
      throwTargetZ: undefined,
      chasing: false,
      locomotionState: 'idle',
    }));
  }
  const effectivePreset: Exclude<FieldPreset, 'custom'> =
    powerplayActive && (preset === 'defensive' || preset === 'death')
      ? 'powerplay'
      : preset === 'custom'
        ? 'balanced'
        : preset;
  const rows = FIELD_PRESET_LAYOUTS[effectivePreset];
  return rows.map((p) => {
    const stats = computePlayerAthleticStats({
      playerName: p.name,
      role: p.role,
      fieldPositionId: p.id,
      teamRating: 82,
    });
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      homePos: { x: p.x, y: 0, z: p.z },
      pos: { x: p.x, y: 0, z: p.z },
      vel: { x: 0, y: 0, z: 0 },
      accel: { x: 0, z: 0 },
      hasBall: p.role === 'bowler',
      diving: false,
      athleticStats: stats,
      speedScale: deriveSpeedScaleFromStats(stats, p.role),
      skillRating: deriveSkillRatingFromStats(stats, p.role),
      diveTimer: 0,
      diveCooldown: 0,
      recoverTimer: 0,
      throwTimer: 0,
      chasing: false,
      locomotionState: 'idle',
    };
  });
}

export function localizeBanner(
  eventType: 'four' | 'six' | 'wicket' | 'dot' | 'wide' | 'noball' | 'rain_delay',
  lang: CommentaryLanguage,
  fallbackText: string,
): string {
  if (lang === 'en') return fallbackText;
  const map: Record<CommentaryLanguage, Record<typeof eventType, string>> = {
    en: {
      four: fallbackText,
      six: fallbackText,
      wicket: fallbackText,
      dot: fallbackText,
      wide: fallbackText,
      noball: fallbackText,
      rain_delay: fallbackText,
    },
    hi: {
      four: `चौका! ${fallbackText}`,
      six: `छक्का! गगनचुंबी प्रहार — ${fallbackText}`,
      wicket: `विकेट! ${fallbackText}`,
      dot: `डॉट बॉल · ${fallbackText}`,
      wide: `वाइड बॉल · ${fallbackText}`,
      noball: `नो बॉल! फ्री हिट · ${fallbackText}`,
      rain_delay: `बारिश के कारण खेल रुका · ${fallbackText}`,
    },
    es: {
      four: `¡CUATRO! ${fallbackText}`,
      six: `¡SEIS! Golpe magistral — ${fallbackText}`,
      wicket: `¡WICKET! ${fallbackText}`,
      dot: `Bola sin carreras · ${fallbackText}`,
      wide: `Bola ancha (Wide) · ${fallbackText}`,
      noball: `¡No-Ball! Carrera extra · ${fallbackText}`,
      rain_delay: `Lluvia en el estadio · ${fallbackText}`,
    },
  };
  return map[lang]?.[eventType] ?? fallbackText;
}

export function buildSpokenCommentaryLine(params: {
  lang: CommentaryLanguage;
  strikerName: string;
  bowlerName: string;
  runs: number;
  isWicket: boolean;
  isWide?: boolean;
  isNoBall?: boolean;
  isBoundaryFour?: boolean;
  isBoundarySix?: boolean;
  dismissalText?: string;
  shotLabel?: string;
}): string {
  const {
    lang,
    strikerName,
    bowlerName,
    runs,
    isWicket,
    isWide,
    isNoBall,
    isBoundaryFour,
    isBoundarySix,
    dismissalText,
    shotLabel,
  } = params;

  if (isWicket) {
    const mode = dismissalText?.toLowerCase() ?? '';
    if (lang === 'hi') {
      if (mode.includes('bowled')) return `विकेट! ${bowlerName} ने ${strikerName} को क्लीन बोल्ड किया!`;
      if (mode.includes('run out')) return `आउट! शानदार थ्रो और ${strikerName} रन आउट!`;
      return `विकेट! ${strikerName} पवेलियन लौटे, ${bowlerName} को बड़ी सफलता!`;
    }
    if (lang === 'es') {
      if (mode.includes('bowled')) return `¡Wicket! ${bowlerName} derriba los palos de ${strikerName}.`;
      if (mode.includes('run out')) return `¡Fuera! Gran tiro directo y ${strikerName} queda eliminado.`;
      return `¡Wicket! Cae ${strikerName}, gran entrega de ${bowlerName}.`;
    }
    if (mode.includes('bowled')) return `Clean bowled! ${bowlerName} knocks over ${strikerName}!`;
    if (mode.includes('lbw')) return `Out! Given L B W! ${bowlerName} traps ${strikerName} in front!`;
    if (mode.includes('run out')) return `Run out! Direct hit catches ${strikerName} short!`;
    return `Out! ${strikerName} has to walk back, ${bowlerName} strikes!`;
  }

  if (isBoundarySix) {
    if (lang === 'hi') return `छक्का! ${strikerName} ने ${bowlerName} की गेंद को दर्शकों में भेजा!`;
    if (lang === 'es') return `¡Seis carreras! ${strikerName} la manda por encima de la cuerda.`;
    return `Six! ${strikerName} launches ${bowlerName} high into the stands!`;
  }

  if (isBoundaryFour) {
    if (lang === 'hi') return `चौका! ${strikerName} का शानदार शॉट, गेंद सीमा रेखा के पार!`;
    if (lang === 'es') return `¡Cuatro carreras! Gran golpe de ${strikerName} al límite.`;
    const shotHint = shotLabel && shotLabel !== 'Auto Adapt' ? ` with a crisp ${shotLabel}` : '';
    return `Four runs! ${strikerName} finds the boundary${shotHint}!`;
  }

  if (isWide) {
    if (lang === 'hi') return `वाइड बॉल, एक अतिरिक्त रन।`;
    if (lang === 'es') return `Bola ancha, una carrera extra.`;
    return `Wide ball called by the umpire.`;
  }

  if (isNoBall) {
    if (lang === 'hi') return `नो बॉल! अगली गेंद फ्री हिट होगी।`;
    if (lang === 'es') return `No ball. Próxima entrega con tiro libre.`;
    return `No ball! Free hit coming up next.`;
  }

  if (runs > 0) {
    if (lang === 'hi') {
      return runs === 1
        ? `${strikerName} ने एक रन चुराया।`
        : `${strikerName} ने तेजी से ${runs} रन पूरे किए।`;
    }
    if (lang === 'es') {
      return runs === 1
        ? `Una carrera rápida para ${strikerName}.`
        : `${runs} carreras bien corridas por ${strikerName}.`;
    }
    return runs === 1
      ? `Quick single taken by ${strikerName}.`
      : `${runs} runs cleanly run between the wickets.`;
  }

  if (lang === 'hi') return `अच्छी गेंद ${bowlerName} की, कोई रन नहीं।`;
  if (lang === 'es') return `Buena entrega de ${bowlerName}, sin carreras.`;
  return `Tight delivery from ${bowlerName}, no run.`;
}

export function createDefaultCareerPro(): CareerProState {
  return {
    created: false,
    id: 'pro_1',
    name: 'Aarav Sharma',
    nationality: 'India',
    battingHand: 'RHB',
    bowlingStyle: 'Right-arm Fast',
    battingSkill: 72,
    bowlingSkill: 66,
    fieldingSkill: 74,
    form: 75,
    fitness: 95,
    injuredMatchesLeft: 0,
    trainingPoints: 4,
    stage: 'Domestic',
    contractTeamId: TEAMS[0].id,
    contractSalaryK: 180,
    matchesPlayed: 0,
    seasonsPlayed: 1,
    retired: false,
    runsTotal: 0,
    wicketsTotal: 0,
    highestScore: 0,
  };
}

export function loadCareerPro(): CareerProState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultCareerPro();
    const raw = window.localStorage.getItem(CAREER_PRO_KEY);
    if (!raw) return createDefaultCareerPro();
    const parsed = JSON.parse(raw) as Partial<CareerProState>;
    return { ...createDefaultCareerPro(), ...parsed };
  } catch {
    return createDefaultCareerPro();
  }
}

export function saveCareerPro(pro: CareerProState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CAREER_PRO_KEY, JSON.stringify(pro));
  } catch {
    // Ignore storage issues
  }
}

export function trainCareerPro(
  pro: CareerProState,
  drill: 'batting' | 'bowling' | 'fielding' | 'fitness',
): CareerProState {
  if (pro.retired || pro.trainingPoints <= 0) return pro;
  const next = { ...pro, trainingPoints: pro.trainingPoints - 1 };
  if (drill === 'batting') {
    next.battingSkill = Math.min(99, next.battingSkill + 2);
    next.form = Math.min(100, next.form + 4);
    next.fitness = Math.max(40, next.fitness - 4);
  } else if (drill === 'bowling') {
    next.bowlingSkill = Math.min(99, next.bowlingSkill + 2);
    next.form = Math.min(100, next.form + 3);
    next.fitness = Math.max(40, next.fitness - 5);
  } else if (drill === 'fielding') {
    next.fieldingSkill = Math.min(99, next.fieldingSkill + 2);
    next.fitness = Math.max(40, next.fitness - 3);
  } else {
    next.fitness = Math.min(100, next.fitness + 18);
    next.injuredMatchesLeft = Math.max(0, next.injuredMatchesLeft - 1);
  }
  return next;
}

export function applyMatchToCareerPro(
  pro: CareerProState,
  runsScored: number,
  wicketsTaken: number,
): CareerProState {
  if (!pro.created || pro.retired) return pro;
  const matchesPlayed = pro.matchesPlayed + 1;
  const runsTotal = pro.runsTotal + runsScored;
  const wicketsTotal = pro.wicketsTotal + wicketsTaken;
  const highestScore = Math.max(pro.highestScore, runsScored);
  const formDelta = runsScored >= 30 || wicketsTaken >= 2 ? 8 : runsScored >= 10 || wicketsTaken >= 1 ? 3 : -4;
  const form = clamp(pro.form + formDelta, 30, 100);
  const fitnessDrop = pro.injuredMatchesLeft > 0 ? 0 : 7;
  let fitness = clamp(pro.fitness - fitnessDrop, 25, 100);
  let injuredMatchesLeft = Math.max(0, pro.injuredMatchesLeft - 1);
  if (fitness < 38 && injuredMatchesLeft === 0) {
    injuredMatchesLeft = 1;
    fitness = 50;
  }
  const stage: CareerProState['stage'] =
    matchesPlayed >= 6 || runsTotal >= 180 || wicketsTotal >= 8
      ? 'International'
      : matchesPlayed >= 3 || runsTotal >= 75 || wicketsTotal >= 4
        ? 'Franchise'
        : 'Domestic';
  const contractSalaryK =
    stage === 'International' ? 850 : stage === 'Franchise' ? 420 : 180;
  const seasonsPlayed = Math.max(pro.seasonsPlayed, Math.floor(matchesPlayed / 5) + 1);
  return {
    ...pro,
    matchesPlayed,
    seasonsPlayed,
    runsTotal,
    wicketsTotal,
    highestScore,
    form,
    fitness,
    injuredMatchesLeft,
    trainingPoints: pro.trainingPoints + 2,
    stage,
    contractSalaryK,
  };
}

export const AUCTION_PLAYER_POOL: CustomSquadSlot[] = [
  { name: 'R. Verma', role: 'Batter', battingRating: 95, bowlingRating: 42, fitness: 96, form: 91 },
  { name: 'Y. Deshpande', role: 'Bowler', battingRating: 48, bowlingRating: 96, fitness: 94, form: 93 },
  { name: 'E. Whitlock', role: 'All-Rounder', battingRating: 88, bowlingRating: 85, fitness: 89, form: 84 },
  { name: 'T. Arman', role: 'Bowler', battingRating: 68, bowlingRating: 94, fitness: 95, form: 90 },
  { name: 'O. Bellamy', role: 'WK', battingRating: 91, bowlingRating: 35, fitness: 92, form: 88 },
  { name: 'N. Hawthorne', role: 'All-Rounder', battingRating: 89, bowlingRating: 78, fitness: 90, form: 86 },
];

export function createDefaultTeamCustomization(teamId: string): TeamCustomizationData {
  const team = TEAMS.find((t) => t.id === teamId) ?? TEAMS[0];
  const roster = getTeamRoster(team.id);
  const playingXI: CustomSquadSlot[] = roster.batters.slice(0, 11).map((name, idx) => ({
    name,
    role: idx === 4 ? 'WK' : idx >= 7 ? 'Bowler' : idx >= 5 ? 'All-Rounder' : 'Batter',
    battingRating: clamp(team.rating - idx * 2, 52, 95),
    bowlingRating: idx >= 6 ? clamp(team.rating - (10 - idx), 62, 94) : 45,
    fitness: 94,
    form: 82,
    inBowlingRotation: idx >= 6,
  }));
  const substitutes: CustomSquadSlot[] = [
    { name: `${team.shortName} Reserve 1`, role: 'Batter', battingRating: 78, bowlingRating: 46, fitness: 96, form: 80 },
    { name: `${team.shortName} Reserve 2`, role: 'Bowler', battingRating: 52, bowlingRating: 81, fitness: 95, form: 79 },
  ];
  return {
    teamId: team.id,
    name: team.name,
    shortName: team.shortName,
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    helmetColor: team.helmetColor,
    logoStyle: 'shield',
    captainSlot: 0,
    keeperSlot: 4,
    budgetK: 2500,
    playingXI,
    substitutes,
  };
}

export function loadTeamCustomizations(): Record<string, TeamCustomizationData> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(TEAM_CUSTOM_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TeamCustomizationData>;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTeamCustomizations(map: Record<string, TeamCustomizationData>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(TEAM_CUSTOM_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage issues
  }
}

export function getEffectiveTeams(customMap: Record<string, TeamCustomizationData>): TeamConfig[] {
  return TEAMS.map((t) => {
    const custom = customMap[t.id];
    if (!custom) return t;
    return {
      ...t,
      name: custom.name || t.name,
      shortName: custom.shortName || t.shortName,
      primaryColor: custom.primaryColor || t.primaryColor,
      secondaryColor: custom.secondaryColor || t.secondaryColor,
      helmetColor: custom.helmetColor || t.helmetColor,
    };
  });
}

export function getEffectiveTeamRoster(
  teamId: string,
  customMap: Record<string, TeamCustomizationData>,
  careerPro?: CareerProState,
  isPlayerTeam = false,
): { batters: string[]; bowlers: string[] } {
  const base = getTeamRoster(teamId);
  const custom = customMap[teamId];
  let batters = custom?.playingXI?.length >= 11 ? custom.playingXI.map((p) => p.name) : [...base.batters];
  const rawBowlers =
    custom?.playingXI?.length >= 11
      ? custom.playingXI
          .slice()
          .sort((a, b) => {
            const rotDiff = Number(Boolean(b.inBowlingRotation)) - Number(Boolean(a.inBowlingRotation));
            return rotDiff !== 0 ? rotDiff : b.bowlingRating - a.bowlingRating;
          })
          .map((p) => p.name)
      : [...base.bowlers];

  let bowlers: string[] = [];
  for (const name of [...rawBowlers, ...batters]) {
    if (name && !bowlers.includes(name)) {
      bowlers.push(name);
    }
  }

  if (isPlayerTeam && careerPro && careerPro.created && !careerPro.retired && careerPro.contractTeamId === teamId) {
    batters = [careerPro.name, ...batters.filter((n) => n !== careerPro.name)].slice(0, 11);
    if (!bowlers.includes(careerPro.name)) {
      bowlers = [bowlers[0], careerPro.name, ...bowlers.slice(1)].filter(Boolean);
    }
  }

  return { batters, bowlers };
}

export function loadGameplaySettings(): GameplaySettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_GAMEPLAY_SETTINGS;
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_GAMEPLAY_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameplaySettings>;
    return {
      ...DEFAULT_GAMEPLAY_SETTINGS,
      ...parsed,
      keyBindings: {
        ...DEFAULT_GAMEPLAY_SETTINGS.keyBindings,
        ...(parsed.keyBindings ?? {}),
      },
    };
  } catch {
    return DEFAULT_GAMEPLAY_SETTINGS;
  }
}

export function saveGameplaySettings(settings: GameplaySettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function loadCustomRules(): CustomMatchRules {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_CUSTOM_RULES;
    const raw = window.localStorage.getItem(CUSTOM_RULES_KEY);
    if (!raw) return DEFAULT_CUSTOM_RULES;
    const parsed = JSON.parse(raw) as Partial<CustomMatchRules>;
    return { ...DEFAULT_CUSTOM_RULES, ...parsed };
  } catch {
    return DEFAULT_CUSTOM_RULES;
  }
}

export function saveCustomRules(rules: CustomMatchRules): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CUSTOM_RULES_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage errors
  }
}
