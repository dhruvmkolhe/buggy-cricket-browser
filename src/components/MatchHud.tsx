import React, { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  BarChart3,
  Bot,
  Camera,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudRain,
  FastForward,
  Flag,
  Hand,
  Layers,
  Pause,
  RotateCcw,
  Sun,
  Trophy,
  Umbrella,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SHOT_STYLE_OPTIONS } from '../game/cricketSystems';
import { formatAppealReasonLabel } from '../game/umpire';
import type {
  BattingStance,
  BowlingActionStyle,
  CameraPreset,
  DeliveryType,
  FieldPreset,
  MatchHudSnapshot,
  RenderBackend,
  ShotStyle,
} from '../game/types';
import { BowlingControlOverlay } from './BowlingControlOverlay';
import { PitchMapOverlay } from './PitchMapOverlay';
import { PlayerProfilePanel } from './PlayerProfilePanel';
import { FieldRadarPanel } from './FieldRadarPanel';
import { useMobileLayout } from '../hooks/useMobileLayout';

interface MatchHudProps {
  snapshot: MatchHudSnapshot;
  cameraPreset: CameraPreset;
  activeBackend: RenderBackend;
  muted: boolean;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenScorecard: () => void;
  onOpenTournamentHub?: () => void;
  onRestart: () => void;
  onToggle2DMode: () => void;
  onToggleAutoplay: () => void;
  onCycleAutoplaySpeed: () => void;
  onAdjustShotAngle: (delta: number) => void;
  onSetShotAngle: (deg: number) => void;
  onToggleLofted: () => void;
  onSetFootwork: (foot: 'front' | 'back') => void;
  onSetShotStyle: (style: ShotStyle) => void;
  onSetBattingStance: (stance: BattingStance) => void;
  onCallRun: () => void;
  onCancelRun: () => void;
  onSelectDeliveryType: (type: DeliveryType) => void;
  onSetBowlingAction: (action: BowlingActionStyle) => void;
  onSetBowlerSlot: (slot: number) => void;
  onSetOpeningBatters: (strikerSlot: number, nonStrikerSlot: number) => void;
  onSetNextBatterSlot: (slot: number) => void;
  onOpenBatterSelection: (mode?: 'openers' | 'next_batter') => void;
  onConfirmBatterSelection: () => void;
  onSetBowlingTarget: (x: number, z: number) => void;
  onSetFieldPreset: (preset: FieldPreset) => void;
  onSelectFielder: (id: string | null) => void;
  onMoveCustomFielder: (id: string, x: number, z: number) => void;
  onApplyCustomFieldLayout: (positions: Array<{ id: string; x: number; z: number }>) => void;
  onMirrorField: () => void;
  onTriggerDive: () => void;
  onThrowToEnd: (end: 'batter' | 'bowler') => void;
  onDeclareInnings: () => void;
  onPrimaryAction: () => void;
}

const CAMERA_LABELS: Record<CameraPreset, string> = {
  broadcast: 'Broadcast',
  batter: 'Batter',
  bowler: 'Bowler',
  chase: 'Ball Chase',
  aerial: 'Aerial',
};

const STANCE_ORDER: BattingStance[] = ['orthodox', 'open', 'crouch', 'aggressive'];
const STANCE_LABELS: Record<BattingStance, string> = {
  orthodox: 'Orthodox',
  open: 'Open Stance',
  crouch: 'Low Crouch',
  aggressive: 'Trigger Press',
};

export const MatchHud: React.FC<MatchHudProps> = ({
  snapshot,
  cameraPreset,
  activeBackend,
  muted,
  onCycleCamera,
  onToggleMute,
  onTogglePause,
  onOpenScorecard,
  onOpenTournamentHub,
  onRestart,
  onToggle2DMode,
  onToggleAutoplay,
  onCycleAutoplaySpeed,
  onAdjustShotAngle,
  onSetShotAngle,
  onToggleLofted,
  onSetFootwork,
  onSetShotStyle,
  onSetBattingStance,
  onCallRun,
  onCancelRun,
  onSelectDeliveryType,
  onSetBowlingAction,
  onSetBowlerSlot,
  onSetOpeningBatters,
  onSetNextBatterSlot,
  onOpenBatterSelection,
  onConfirmBatterSelection,
  onSetBowlingTarget,
  onSetFieldPreset,
  onSelectFielder,
  onMoveCustomFielder,
  onApplyCustomFieldLayout,
  onMirrorField,
  onTriggerDive,
  onThrowToEnd,
  onDeclareInnings,
  onPrimaryAction,
}) => {
  const { isMobile, isPortraitMobile, isLandscapeMobile } = useMobileLayout();
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [fieldRadarOpen, setFieldRadarOpen] = useState(false);

  const shotLabel =
    snapshot.battingConfidence.shotStyle !== 'auto'
      ? SHOT_STYLE_OPTIONS.find((s) => s.id === snapshot.battingConfidence.shotStyle)?.short ?? 'Shot'
      : snapshot.selectedShotAngleDeg < -65
        ? 'Square Leg / Pull'
        : snapshot.selectedShotAngleDeg < -18
          ? 'Midwicket / On'
          : snapshot.selectedShotAngleDeg <= 18
            ? 'Straight Drive'
            : snapshot.selectedShotAngleDeg <= 65
              ? 'Cover Drive'
              : 'Cut / Point';

  const canEditOpenersInHud =
    snapshot.playerRole === 'batting' &&
    snapshot.phase === 'pre_delivery' &&
    !snapshot.autoplay &&
    snapshot.mode !== 'practice' &&
    snapshot.innings.legalBalls === 0 &&
    snapshot.innings.wides === 0 &&
    snapshot.innings.extras.noBalls === 0 &&
    snapshot.innings.wickets === 0;
  const showBatterPicker =
    snapshot.playerRole === 'batting' &&
    snapshot.phase === 'pre_delivery' &&
    snapshot.pendingBatterChoice !== null;
  const isNewOverBowlerPrompt =
    snapshot.playerRole === 'bowling' &&
    snapshot.phase === 'pre_delivery' &&
    snapshot.innings.legalBalls > 0 &&
    snapshot.innings.legalBalls % 6 === 0 &&
    snapshot.innings.currentOverEvents.length === 0;

  const canDeclareTest =
    snapshot.mode === 'test' &&
    snapshot.playerRole === 'batting' &&
    snapshot.inningsNumber === 1 &&
    snapshot.phase === 'pre_delivery';

  const showSidePanels =
    snapshot.phase !== 'toss' &&
    snapshot.phase !== 'broadcast_intro';

  const isLiveBowlingDelivery =
    snapshot.playerRole === 'bowling' &&
    !showBatterPicker &&
    (snapshot.phase === 'run_up' || snapshot.phase === 'ball_in_flight');
  const isUnifiedBowlingDock = snapshot.playerRole === 'bowling' && !showBatterPicker;

  const renderMobileUtilityButtons = (gridMode: boolean) => (
    <div
      className={
        gridMode
          ? 'pointer-events-auto grid grid-cols-4 gap-1 bg-[#0a1912]/90 border border-white/15 rounded-lg p-1 shadow-lg shrink-0'
          : 'pointer-events-auto flex items-center gap-1 shrink-0'
      }
    >
      {canDeclareTest && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="hud-declare-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onDeclareInnings();
          }}
          aria-label="Declare innings"
          className="flex items-center justify-center gap-1 h-7 px-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase cursor-pointer"
        >
          <Flag className="w-3 h-3" />
          {!gridMode && <span>Decl</span>}
        </button>
      )}
      {activeBackend !== 'canvas2d' && (
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onCycleCamera();
          }}
          aria-label={`Switch camera angle (current: ${CAMERA_LABELS[cameraPreset]})`}
          className="flex items-center justify-center w-7 h-7 rounded-md bg-[#0a1912]/90 border border-white/15 text-slate-100 cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5 text-amber-400" />
        </button>
      )}
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur();
          onToggle2DMode();
        }}
        aria-label={activeBackend === 'canvas2d' ? 'Switch to 3D WebGL view' : 'Switch to 2D Canvas view'}
        className="flex items-center justify-center w-7 h-7 rounded-md bg-[#0a1912]/90 border border-white/15 text-slate-100 cursor-pointer"
      >
        <Layers className="w-3.5 h-3.5 text-sky-400" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleMute();
        }}
        aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        className="flex items-center justify-center w-7 h-7 rounded-md bg-[#0a1912]/90 border border-white/15 text-slate-100 cursor-pointer"
      >
        {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
      </button>
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur();
          onRestart();
        }}
        aria-label="Restart match"
        className="flex items-center justify-center w-7 h-7 rounded-md bg-[#0a1912]/90 border border-white/15 text-slate-100 cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        data-testid="hud-autoplay-btn"
        aria-pressed={snapshot.autoplay}
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleAutoplay();
        }}
        aria-label={snapshot.autoplay ? 'Disable Autoplay AI (U)' : 'Enable Autoplay AI (U)'}
        className={`flex items-center justify-center w-7 h-7 rounded-md border cursor-pointer ${
          snapshot.autoplay
            ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-bold'
            : 'bg-[#0a1912]/90 border-white/15 text-slate-100'
        }`}
      >
        <Bot className={`w-3.5 h-3.5 ${snapshot.autoplay ? 'text-slate-950' : 'text-emerald-400'}`} />
      </button>
      {snapshot.autoplay && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="hud-autoplay-speed-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onCycleAutoplaySpeed();
          }}
          aria-label={`Toggle autoplay speed (currently ${snapshot.autoplaySpeed}x)`}
          className="flex items-center justify-center w-7 h-7 rounded-md bg-[#0a1912]/90 border border-emerald-400/70 text-[10px] font-mono-tabular font-bold text-emerald-300 cursor-pointer"
        >
          {snapshot.autoplaySpeed}x
        </button>
      )}
      <button
        type="button"
        tabIndex={-1}
        data-testid="hud-scorecard-btn"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenScorecard();
        }}
        aria-label="Open match scorecard and analytics"
        className="flex items-center justify-center w-7 h-7 rounded-md bg-[#0a1912]/90 border border-white/15 text-slate-100 cursor-pointer"
      >
        <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur();
          onTogglePause();
        }}
        aria-label="Pause game"
        className="flex items-center justify-center w-7 h-7 rounded-md bg-[#0a1912]/90 border border-white/15 text-slate-100 cursor-pointer"
      >
        <Pause className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
    <div
      className={`fixed inset-0 z-10 pointer-events-none flex flex-col justify-between ${
        isMobile
          ? isLandscapeMobile
            ? 'p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]'
            : 'p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]'
          : 'p-3 sm:p-5'
      }`}
    >
      {/* Top Perimeter Row: Mobile Compact Header vs Full Desktop Broadcast Header */}
      {isMobile ? (
        <div className="flex flex-col gap-1 w-full shrink-0">
          <div className="flex items-start justify-between gap-1.5 w-full">
            <div className={`flex flex-col items-start gap-1 min-w-0 ${isPortraitMobile ? 'flex-1' : ''}`}>
              {/* Compact Mobile Scoreboard */}
              <div
                className={`pointer-events-auto bg-[#0a1912]/92 border border-white/15 rounded-lg shadow-lg min-w-0 ${
                  isPortraitMobile ? 'w-full px-2 py-1.5' : 'px-2.5 py-1'
                }`}
                data-testid="scoreboard-hud"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-1.5 h-5 rounded-xs shrink-0"
                      style={{ backgroundColor: snapshot.battingTeam.primaryColor }}
                    />
                    <div className="min-w-0">
                      <div className="text-[9px] font-semibold text-slate-300 leading-none truncate">
                        {snapshot.mode === 'practice'
                          ? 'PRACTICE'
                          : `${snapshot.battingTeam.shortName} vs ${snapshot.bowlingTeam.shortName}`}
                        <span className="text-slate-500 mx-1">·</span>
                        <span className="text-amber-300" data-testid="hud-stadium-name">
                          {snapshot.stadium.shortName}
                        </span>
                        {snapshot.superOverActive && <span className="text-sky-300 font-bold ml-1">SO</span>}
                      </div>
                      <div className="flex items-baseline gap-1.5 mt-0.5 whitespace-nowrap">
                        <span
                          className="font-display text-lg font-extrabold text-white leading-none tabular-nums"
                          data-testid="score-readout"
                        >
                          {snapshot.innings.runs}/{snapshot.innings.wickets}
                        </span>
                        <span className="font-mono-tabular text-[10px] font-bold text-amber-400">
                          {snapshot.oversText}
                          {snapshot.mode === 'practice' ? ' ov' : `/${snapshot.innings.oversLimit}`}
                        </span>
                        <span className="font-mono-tabular text-[9px] text-slate-300">
                          {snapshot.targetRuns !== null
                            ? `Need ${Math.max(0, snapshot.targetRuns - snapshot.innings.runs)}`
                            : `CRR ${snapshot.runRateText}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isLandscapeMobile && (
                    <div className="hidden sm:flex items-center gap-1.5 text-[9px] text-slate-300 font-mono-tabular pl-2 border-l border-white/10 whitespace-nowrap">
                      <span className="text-sky-300" data-testid="hud-weather-readout">
                        {snapshot.weather.shortLabel}
                      </span>
                      <span className="text-emerald-300" data-testid="ai-difficulty-readout">
                        {snapshot.difficulty.tier}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 mt-1 pt-1 border-t border-white/10 text-[9px] text-slate-300 whitespace-nowrap">
                  <div className="flex items-center gap-1 min-w-0 overflow-hidden">
                    <span className="text-slate-400 font-semibold">
                      {snapshot.playerRole === 'batting' ? 'Bat' : 'Bowl'}
                    </span>
                    <div className="flex items-center gap-0.5 font-mono-tabular">
                      {snapshot.innings.currentOverEvents.length === 0 ? (
                        <span className="text-slate-400">New Over</span>
                      ) : (
                        snapshot.innings.currentOverEvents.slice(-6).map((ev, idx) => (
                          <span
                            key={`${idx}_${ev}`}
                            className={`inline-flex items-center justify-center min-w-[14px] h-3.5 px-0.5 rounded text-[9px] font-bold ${
                              ev === 'W'
                                ? 'bg-red-600 text-white'
                                : ev === '6'
                                  ? 'bg-amber-500 text-slate-950'
                                  : ev === '4'
                                    ? 'bg-sky-500 text-slate-950'
                                    : 'bg-white/10 text-slate-100'
                            }`}
                          >
                            {ev === '0' ? '•' : ev}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 font-mono-tabular shrink-0" data-testid="hud-pitch-readout">
                    <span
                      data-testid="hud-pitch-label"
                      className={`font-bold ${
                        snapshot.pitchCondition.condition === 'green_top'
                          ? 'text-emerald-300'
                          : snapshot.pitchCondition.condition === 'flat'
                            ? 'text-sky-200'
                            : snapshot.pitchCondition.condition === 'dusty'
                              ? 'text-amber-300'
                              : 'text-orange-300'
                      }`}
                    >
                      {snapshot.pitchCondition.label.split(' ')[0]}
                    </span>
                  </div>
                </div>
              </div>

              {isLandscapeMobile && showSidePanels && <PlayerProfilePanel snapshot={snapshot} />}
            </div>

            {isPortraitMobile ? (
              renderMobileUtilityButtons(true)
            ) : (
              <div className="flex flex-col items-end gap-1 shrink-0">
                {renderMobileUtilityButtons(false)}
                {showSidePanels && <PitchMapOverlay history={snapshot.innings.pitchHistory} />}
              </div>
            )}
          </div>

          {isPortraitMobile && showSidePanels && (
            <div className="flex items-center justify-between gap-1.5 w-full">
              <PlayerProfilePanel snapshot={snapshot} />
              <PitchMapOverlay history={snapshot.innings.pitchHistory} />
            </div>
          )}
        </div>
      ) : (
      <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 w-full">
        {/* Top-Left Column: Scoreboard + Expandable Player Profile */}
        <div className="flex flex-col items-start gap-2 min-w-0 shrink max-w-full">
          {/* Broadcast Score Strip */}
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto bg-[#0a1912]/90 border border-white/15 rounded-lg px-2.5 sm:px-3.5 py-2 sm:py-2.5 shadow-lg min-w-0 shrink max-w-full"
            data-testid="scoreboard-hud"
          >
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span
                  className="w-2 sm:w-2.5 h-6 rounded-xs shrink-0"
                  style={{ backgroundColor: snapshot.battingTeam.primaryColor }}
                />
                <div>
                  <div className="text-[10px] sm:text-[11px] font-semibold text-slate-300 leading-none whitespace-nowrap">
                    {snapshot.mode === 'practice'
                      ? 'NET PRACTICE'
                      : `${snapshot.battingTeam.shortName} vs ${snapshot.bowlingTeam.shortName}`}
                    <span className="text-slate-500 mx-1.5" aria-hidden="true">·</span>
                    <span className="text-amber-300/90" data-testid="hud-stadium-name">
                      {snapshot.stadium.shortName}
                    </span>
                    {snapshot.superOverActive && (
                      <>
                        <span className="text-slate-500 mx-1.5" aria-hidden="true">·</span>
                        <span className="text-sky-300 font-bold">SUPER OVER</span>
                      </>
                    )}
                    {snapshot.mode === 'test' && (
                      <>
                        <span className="text-slate-500 mx-1.5" aria-hidden="true">·</span>
                        <span className="text-emerald-300 font-bold">TEST INN {snapshot.inningsNumber}</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 sm:gap-2 mt-0.5 whitespace-nowrap">
                    <motion.span
                      key={`${snapshot.innings.runs}-${snapshot.innings.wickets}`}
                      initial={{ scale: 1.08, opacity: 0.85 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="inline-block font-display text-xl sm:text-3xl font-extrabold text-white leading-none tabular-nums"
                      data-testid="score-readout"
                    >
                      {snapshot.innings.runs}/{snapshot.innings.wickets}
                    </motion.span>
                    <span className="font-mono-tabular text-[11px] sm:text-sm font-bold text-amber-400">
                      {snapshot.oversText}
                      {snapshot.mode === 'practice' ? ' ov' : `/${snapshot.innings.oversLimit}`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="h-7 w-px bg-white/15 hidden sm:block" />

              {/* Live Match Metadata */}
              <div className="text-[11px] sm:text-xs text-slate-200 font-mono-tabular hidden sm:flex items-center gap-2 flex-wrap">
                {snapshot.mode === 'practice' ? (
                  <>
                    <span>Hits {snapshot.practiceHits}</span>
                    <span aria-hidden="true">·</span>
                    <span>Sixes {snapshot.practiceSixes}</span>
                    <span aria-hidden="true">·</span>
                    <span>Streak {snapshot.practiceBestStreak}</span>
                  </>
                ) : (
                  <>
                    <span>CRR {snapshot.runRateText}</span>
                    {snapshot.targetRuns !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300 font-bold">
                          Target {snapshot.targetRuns} (Need {Math.max(0, snapshot.targetRuns - snapshot.innings.runs)})
                        </span>
                      </>
                    )}
                    {snapshot.dls.applied && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-sky-300 font-bold">DLS ({snapshot.dls.revisedOvers} ov)</span>
                      </>
                    )}
                    {snapshot.lastBallSpeedKmh > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{snapshot.lastBallSpeedKmh} km/h</span>
                      </>
                    )}
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-sky-300" data-testid="hud-weather-readout">
                  {snapshot.weather.condition === 'sunshine' ? (
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                  ) : snapshot.weather.condition === 'clouds' ? (
                    <Cloud className="w-3.5 h-3.5 text-slate-300" />
                  ) : snapshot.weather.condition === 'light_rain' ? (
                    <CloudRain className="w-3.5 h-3.5 text-sky-300" />
                  ) : (
                    <Umbrella className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  <span>
                    {snapshot.weather.shortLabel}
                    {snapshot.weather.swingMultiplier > 1.05
                      ? ` (Swing ${snapshot.weather.swingMultiplier.toFixed(2)}x)`
                      : ''}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300" data-testid="ai-difficulty-readout">
                  AI: {snapshot.difficulty.tier}
                </span>
              </div>
            </div>

            {/* Current Over Ball Sequence + Dynamic Pitch, Ball Wear & Dew */}
            <div className="flex items-center justify-between gap-3 flex-wrap mt-1.5 sm:mt-2 pt-1 sm:pt-1.5 border-t border-white/10 text-[10px] sm:text-[11px] text-slate-300 whitespace-nowrap">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-semibold text-slate-400">
                  {snapshot.playerRole === 'batting' ? 'Bat' : 'Bowl'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Over:</span>
                <div className="flex items-center gap-1 font-mono-tabular">
                  {snapshot.innings.currentOverEvents.length === 0 ? (
                    <span className="text-slate-400 whitespace-nowrap">New Over</span>
                  ) : (
                    snapshot.innings.currentOverEvents.map((ev, idx) => (
                      <motion.span
                        key={`${idx}_${ev}`}
                        initial={{ opacity: 0, scale: 0.72 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                        className={`inline-flex items-center justify-center min-w-[18px] sm:min-w-[20px] h-4 sm:h-5 px-1 rounded text-[10px] sm:text-[11px] font-bold ${
                          ev === 'W'
                            ? 'bg-red-600 text-white'
                            : ev === '6'
                              ? 'bg-amber-500 text-slate-950'
                              : ev === '4'
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-white/10 text-slate-100'
                        }`}
                      >
                        {ev === '0' ? '•' : ev}
                      </motion.span>
                    ))
                  )}
                </div>
              </div>

              <div
                className="inline-flex items-center gap-1.5 font-mono-tabular"
                data-testid="hud-pitch-readout"
                title={snapshot.pitchCondition.description}
              >
                <span className="text-slate-400 font-sans font-semibold">Pitch:</span>
                <span
                  data-testid="hud-pitch-label"
                  className={`font-bold ${
                    snapshot.pitchCondition.condition === 'green_top'
                      ? 'text-emerald-300'
                      : snapshot.pitchCondition.condition === 'flat'
                        ? 'text-sky-200'
                        : snapshot.pitchCondition.condition === 'dusty'
                          ? 'text-amber-300'
                          : 'text-orange-300'
                  }`}
                >
                  {snapshot.pitchCondition.label}
                </span>
                <span className="hidden lg:inline text-slate-400" data-testid="hud-pitch-wear">
                  · Pitch Wear {Math.round(snapshot.pitchCondition.pitchWear * 100)}%
                  {snapshot.ballWear.reverseSwingUnlocked
                    ? ' · RevSwing'
                    : snapshot.ballWear.wear >= 0.18
                      ? ` · Ball ${Math.round(snapshot.ballWear.wear * 100)}%`
                      : ''}
                  {snapshot.ballWear.dewFactor >= 0.2 ? ` · Dew ${Math.round(snapshot.ballWear.dewFactor * 100)}%` : ''}
                </span>
              </div>
            </div>
          </motion.div>

          {showSidePanels && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="min-w-0 max-w-full"
            >
              <PlayerProfilePanel snapshot={snapshot} />
            </motion.div>
          )}
        </div>

        {/* Top-Right Compact Utility Controls + Pitch Map Overlay */}
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-end gap-1.5 sm:gap-2 shrink-0 ml-auto"
        >
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
            {canDeclareTest && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-declare-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDeclareInnings();
                }}
                className="flex items-center gap-1 h-8 sm:h-9 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold uppercase cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Declare</span>
              </button>
            )}

            {activeBackend !== 'canvas2d' && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleCamera();
                }}
                aria-label={`Switch camera angle (current: ${CAMERA_LABELS[cameraPreset]})`}
                className="flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-lg bg-[#0a1912]/90 border border-white/15 text-xs font-semibold text-slate-100 hover:border-amber-400 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                <span className="hidden md:inline">{CAMERA_LABELS[cameraPreset]}</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggle2DMode();
              }}
              aria-label={activeBackend === 'canvas2d' ? 'Switch to 3D WebGL view' : 'Switch to 2D Canvas view'}
              className="flex items-center justify-center gap-1 h-8 w-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-lg bg-[#0a1912]/90 border border-white/15 text-xs font-semibold text-slate-100 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
              <span className="hidden sm:inline">{activeBackend === 'canvas2d' ? '2D' : '3D'}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0a1912]/90 border border-white/15 text-slate-100 hover:border-amber-400 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart match"
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0a1912]/90 border border-white/15 text-slate-100 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-autoplay-btn"
              aria-pressed={snapshot.autoplay}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleAutoplay();
              }}
              aria-label={snapshot.autoplay ? 'Disable Autoplay AI (U)' : 'Enable Autoplay AI (U)'}
              className={`flex items-center justify-center gap-1 h-8 px-2 sm:h-9 sm:px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                snapshot.autoplay
                  ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-bold'
                  : 'bg-[#0a1912]/90 border-white/15 text-slate-100 hover:border-amber-400'
              }`}
            >
              <Bot className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${snapshot.autoplay ? 'text-slate-950' : 'text-emerald-400'}`} />
              <span className="hidden sm:inline">{snapshot.autoplay ? 'Autoplay ON' : 'Autoplay'}</span>
            </button>

            {snapshot.autoplay && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-autoplay-speed-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleAutoplaySpeed();
                }}
                aria-label={`Toggle autoplay speed (currently ${snapshot.autoplaySpeed}x)`}
                className="flex items-center justify-center gap-1 h-8 px-2 sm:h-9 sm:px-2.5 rounded-lg bg-[#0a1912]/90 border border-emerald-400/70 text-xs font-mono-tabular font-bold text-emerald-300 hover:border-amber-400 transition-colors cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>{snapshot.autoplaySpeed}x</span>
              </button>
            )}

            {snapshot.mode === 'tournament' && snapshot.tournament && onOpenTournamentHub && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-tournament-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenTournamentHub();
                }}
                aria-label="Open tournament standings and bracket"
                className="flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-lg bg-[#0a1912]/90 border border-white/15 text-xs font-semibold text-slate-100 hover:border-amber-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                <span className="hidden sm:inline">Bracket</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-scorecard-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenScorecard();
              }}
              aria-label="Open match scorecard and analytics"
              className="flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-lg bg-[#0a1912]/90 border border-white/15 text-xs font-semibold text-slate-100 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
              <span className="hidden sm:inline">Scorecard</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game"
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0a1912]/90 border border-white/15 text-slate-100 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {showSidePanels && <PitchMapOverlay history={snapshot.innings.pitchHistory} />}
        </motion.div>
      </div>
      )}

      {/* Transient Event, Umpire Appeal & Celebration Callout Banner */}
      {snapshot.phase !== 'toss' &&
        snapshot.phase !== 'broadcast_intro' &&
        snapshot.phase !== 'ball_in_flight' &&
        snapshot.phase !== 'ball_hit' &&
        (snapshot.activeCelebration || snapshot.lastEventBanner) && (
        <motion.div
          key={`${snapshot.activeCelebration?.title ?? snapshot.lastEventBanner ?? ''}_${snapshot.phase === 'umpire_appeal' ? 'appeal' : 'std'}`}
          initial={{ opacity: 0, y: -10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="pointer-events-none self-center mt-2 mb-auto flex flex-col items-center gap-2"
        >
          <div
            className={`bg-[#091610]/95 border-2 rounded-xl shadow-2xl text-center ${
              isMobile ? 'px-3 py-1.5' : 'px-5 py-2.5'
            } ${
              snapshot.umpire.signal === 'not_out' && !snapshot.activeCelebration
                ? 'border-emerald-400'
                : snapshot.umpire.signal === 'appealing'
                  ? 'border-amber-300'
                  : snapshot.activeCelebration?.type === 'wicket' ||
                      snapshot.activeCelebration?.type === 'hattrick' ||
                      snapshot.activeCelebration?.type === 'five_wickets'
                    ? 'border-red-400'
                    : snapshot.activeCelebration?.type === 'fifty' ||
                        snapshot.activeCelebration?.type === 'century'
                      ? 'border-emerald-400'
                      : 'border-amber-400'
            }`}
            data-testid="event-banner"
          >
            <div
              className={`font-display font-extrabold tracking-wider uppercase leading-none ${
                isMobile ? 'text-lg' : 'text-2xl sm:text-4xl'
              } ${
                snapshot.umpire.signal === 'not_out' && !snapshot.activeCelebration
                  ? 'text-emerald-300'
                  : snapshot.activeCelebration?.type === 'wicket'
                    ? 'text-red-400'
                    : 'text-amber-400'
              }`}
            >
              {snapshot.activeCelebration?.title ?? snapshot.lastEventBanner}
            </div>
            {(snapshot.activeCelebration?.subtitle || snapshot.phase === 'umpire_appeal') && (
              <div
                className="text-xs sm:text-sm font-semibold text-emerald-200 mt-1 tracking-wide"
                data-testid="celebration-subtitle"
              >
                {snapshot.phase === 'umpire_appeal'
                  ? `${formatAppealReasonLabel(snapshot.umpire.appealReason)} · Checking Decision…`
                  : snapshot.activeCelebration?.subtitle}
              </div>
            )}
            {snapshot.umpire.signal === 'not_out' && !snapshot.activeCelebration && (
              <div className="text-xs font-semibold text-slate-300 mt-0.5 tracking-wide">
                Umpire shakes head · Batter survives
              </div>
            )}
            {snapshot.lastTiming && (
              <div className="text-[11px] font-semibold text-slate-300 mt-0.5 uppercase tracking-wider">
                Timing: {snapshot.lastTiming}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Bottom Collapsible Control Dock */}
      {snapshot.phase !== 'toss' &&
        snapshot.phase !== 'broadcast_intro' && (
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className={`self-center flex flex-col items-center w-full pointer-events-none shrink-0 ${
          isLiveBowlingDelivery
            ? 'max-w-[540px]'
            : isUnifiedBowlingDock
              ? 'max-w-full md:max-w-[780px] lg:max-w-[840px]'
              : isMobile
                ? 'max-w-full'
                : 'max-w-[820px]'
        }`}
      >
        {!isLiveBowlingDelivery && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setControlsCollapsed((v) => !v);
            }}
            className={`pointer-events-auto flex items-center gap-1 rounded-t-lg border border-b-0 font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer ${
              isUnifiedBowlingDock
                ? 'bg-[#071611]/68 border-white/16'
                : 'bg-[#0a1912]/90 border-white/15'
            } ${
              isMobile ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-0.5 text-[11px]'
            }`}
          >
            {controlsCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>{controlsCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
          </button>
        )}

        <AnimatePresence initial={false}>
        {(!controlsCollapsed || isLiveBowlingDelivery) && (
          <motion.div
            key="hud-control-dock-card"
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={`pointer-events-auto w-full rounded-xl border ${
              isUnifiedBowlingDock
                ? 'bg-[#071611]/68 border-white/16 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_32px_rgba(0,0,0,0.34)]'
                : 'bg-[#0a1912]/94 border-white/15 shadow-2xl'
            } ${
              isLiveBowlingDelivery
                ? 'px-3 py-1.5'
                : isMobile
                  ? isLandscapeMobile
                    ? 'px-2.5 py-1.5 max-h-[calc(100dvh-4.5rem)] overflow-y-auto'
                    : 'px-2.5 py-2 max-h-[calc(100dvh-7.5rem)] overflow-y-auto'
                  : 'px-3.5 py-2.5'
            }`}
          >
            {snapshot.autoplay && snapshot.phase !== 'innings_break' && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className={`flex items-center justify-between gap-2 border-b border-emerald-400/25 ${
                  isMobile ? 'mb-1.5 pb-1 text-[11px]' : 'mb-2 pb-2 text-xs'
                }`}
                data-testid="autoplay-active-strip"
              >
                <div className="flex items-center gap-1.5 text-emerald-300 font-semibold truncate">
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isMobile
                      ? `Autoplay (${snapshot.autoplaySpeed}x)`
                      : `Autoplay AI ${snapshot.playerRole === 'batting' ? 'Batting' : 'Bowling'} (${snapshot.autoplaySpeed}x) · Press U to take control`}
                  </span>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-take-control-btn"
                  onClick={onToggleAutoplay}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-slate-100 font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Take Control
                </button>
              </motion.div>
            )}
            {snapshot.phase === 'umpire_appeal' ? (
              <div className="flex items-center justify-between gap-4" data-testid="umpire-appeal-panel">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Hand className="w-6 h-6 text-amber-400 shrink-0 animate-pulse" />
                  <div className="flex-1 min-w-0">
                    <div className="font-display text-lg font-bold text-amber-300 uppercase">
                      Howzat?! · {formatAppealReasonLabel(snapshot.umpire.appealReason)}
                    </div>
                    <div className="mt-1 h-1.5 w-full max-w-[260px] rounded bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-amber-400 transition-all duration-75"
                        style={{
                          width: `${Math.round(
                            (1 - snapshot.umpire.stageTimer / Math.max(0.1, snapshot.umpire.stageDuration)) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="umpire-decision-skip-btn"
                  onClick={onPrimaryAction}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-base font-extrabold uppercase cursor-pointer shrink-0"
                >
                  Decision [Space]
                </button>
              </div>
            ) : snapshot.phase === 'rain_delay' ? (
              <div className="flex items-center justify-between gap-4" data-testid="rain-delay-panel">
                <div className="flex items-center gap-3">
                  <Umbrella className="w-6 h-6 text-sky-400 shrink-0" />
                  <div>
                    <div className="font-display text-lg font-bold text-sky-300 uppercase">
                      Rain Delay · Pitch Covers On
                    </div>
                    <div className="text-xs text-slate-300">
                      Visibility {Math.round(snapshot.weather.visibilityFactor * 100)}% · Boosted swing &amp; lower bounce when play resumes in {Math.max(1, Math.ceil(snapshot.weather.rainDelayRemainingSec))}s
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="skip-rain-delay-btn"
                  onClick={onPrimaryAction}
                  className="px-5 py-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-display text-lg font-extrabold uppercase cursor-pointer shrink-0"
                >
                  Covers Off
                </button>
              </div>
            ) : snapshot.phase === 'innings_break' ? (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-display text-lg font-bold text-amber-400 uppercase">
                    Innings Complete
                  </div>
                  <div className="text-xs text-slate-300">
                    Target set: {snapshot.targetRuns} runs
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-extrabold uppercase cursor-pointer"
                >
                  Start 2nd Innings
                </button>
              </div>
            ) : showBatterPicker ? (
              <div className="space-y-2.5" data-testid="batter-selection-panel">
                {snapshot.pendingBatterChoice === 'openers' ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-base sm:text-lg font-extrabold text-amber-300 uppercase">
                          Choose Opening Batters · {snapshot.battingTeam.shortName}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Pick your striker for ball 1 and non-striker partner from the Playing XI.
                        </div>
                      </div>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="confirm-batters-btn"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onConfirmBatterSelection();
                        }}
                        className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-sm sm:text-base font-extrabold uppercase cursor-pointer"
                      >
                        Confirm &amp; Bat [Space]
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Striker (Facing Ball 1)
                        </span>
                        <select
                          aria-label="Select Opening Striker"
                          data-testid="hud-striker-select"
                          value={snapshot.innings.strikerSlot}
                          onChange={(e) => {
                            const nextStriker = Number(e.target.value);
                            const nextNonStriker =
                              nextStriker === snapshot.innings.nonStrikerSlot
                                ? snapshot.innings.strikerSlot
                                : snapshot.innings.nonStrikerSlot;
                            onSetOpeningBatters(nextStriker, nextNonStriker);
                          }}
                          className="w-full bg-[#0b2419] border border-amber-400/45 rounded px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          {snapshot.innings.batters.map((b) => (
                            <option key={b.slot} value={b.slot}>
                              #{b.slot} {b.playerName}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          Non-Striker (Runner&apos;s End)
                        </span>
                        <select
                          aria-label="Select Opening Non-Striker"
                          data-testid="hud-nonstriker-select"
                          value={snapshot.innings.nonStrikerSlot}
                          onChange={(e) => {
                            const nextNonStriker = Number(e.target.value);
                            const nextStriker =
                              nextNonStriker === snapshot.innings.strikerSlot
                                ? snapshot.innings.nonStrikerSlot
                                : snapshot.innings.strikerSlot;
                            onSetOpeningBatters(nextStriker, nextNonStriker);
                          }}
                          className="w-full bg-[#0b2419] border border-emerald-400/35 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-100 cursor-pointer"
                        >
                          {snapshot.innings.batters.map((b) => (
                            <option key={b.slot} value={b.slot}>
                              #{b.slot} {b.playerName}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-base sm:text-lg font-extrabold text-amber-300 uppercase">
                          Wicket Fell · Send Next Batter ({snapshot.battingTeam.shortName})
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Partner at non-striker end:{' '}
                          <strong className="text-white">
                            {snapshot.innings.batters.find((b) => b.slot === snapshot.innings.nonStrikerSlot)?.playerName}
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="confirm-batters-btn"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onConfirmBatterSelection();
                        }}
                        className="px-3 py-1 rounded bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold text-amber-200 uppercase cursor-pointer"
                      >
                        Send #{snapshot.innings.strikerSlot} [Space]
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
                      {snapshot.innings.batters
                        .filter((b) => !b.isOut && b.slot !== snapshot.innings.nonStrikerSlot)
                        .map((b) => {
                          const isDefaultNext = b.slot === snapshot.innings.strikerSlot;
                          return (
                            <button
                              key={b.slot}
                              type="button"
                              tabIndex={-1}
                              data-testid={`pick-batter-slot-${b.slot}`}
                              onClick={(e) => {
                                e.currentTarget.blur();
                                onSetNextBatterSlot(b.slot);
                              }}
                              className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                isDefaultNext
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                  : 'bg-white/5 border-white/15 text-slate-100 hover:border-emerald-400 hover:bg-emerald-500/15'
                              }`}
                            >
                              <div className="font-semibold truncate">
                                #{b.slot} {b.playerName}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {isDefaultNext ? 'Next at crease' : 'Yet to bat'}
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </>
                )}
              </div>
            ) : snapshot.playerRole === 'batting' ? (
              isMobile ? (
                /* Mobile Batting Dock (Portrait & Landscape compact layouts) */
                <div className={isLandscapeMobile ? 'space-y-1.5' : 'space-y-2'}>
                  {(() => {
                    const inSweetSpot =
                      snapshot.swingWindowOpen &&
                      snapshot.swingMeterProgress >= 0.368 &&
                      snapshot.swingMeterProgress <= 0.632;
                    const showParkedNeedle =
                      !snapshot.swingWindowOpen &&
                      snapshot.lastSwingMeterPos === null &&
                      (snapshot.phase === 'pre_delivery' || snapshot.phase === 'run_up' || snapshot.phase === 'ball_in_flight');

                    const statusBadge = snapshot.lastTiming ? (
                      <span
                        data-testid="timing-quality-badge"
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded leading-none ${
                          snapshot.lastTiming === 'perfect'
                            ? 'bg-emerald-400 text-slate-950'
                            : snapshot.lastTiming === 'good'
                              ? 'bg-sky-400 text-slate-950'
                              : snapshot.lastTiming === 'early' || snapshot.lastTiming === 'late'
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-red-500 text-white'
                        }`}
                      >
                        {snapshot.lastTiming}
                      </span>
                    ) : inSweetSpot ? (
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded leading-none bg-emerald-400 text-slate-950">
                        Swing!
                      </span>
                    ) : (
                      <span className="text-[9px] font-medium text-slate-400 leading-none">Ready</span>
                    );

                    const barEl = (
                      <div
                        className={`relative flex-1 rounded-full bg-black/65 border border-white/15 overflow-hidden ${
                          isLandscapeMobile ? 'h-3.5' : 'h-4 w-full'
                        }`}
                        aria-label="Shot timing meter: press swing when the moving bar reaches the green center"
                      >
                        <div
                          className={`absolute inset-y-0 transition-colors ${
                            inSweetSpot ? 'bg-emerald-400/35' : 'bg-emerald-500/20'
                          }`}
                          style={{ left: '36.8%', width: '26.4%' }}
                        />
                        <div
                          className={`absolute inset-y-0 border-x transition-colors ${
                            inSweetSpot
                              ? 'bg-emerald-400/75 border-emerald-200'
                              : 'bg-emerald-500/45 border-emerald-400/80'
                          }`}
                          style={{ left: '43.2%', width: '13.6%' }}
                        />
                        <div className="absolute inset-y-0 left-1/2 -translate-x-px w-0.5 bg-white/55" />
                        {showParkedNeedle && (
                          <div
                            data-testid="timing-ready-needle"
                            className="absolute inset-y-0 w-2 -ml-1 bg-amber-400/65 border border-amber-200/70 rounded-full"
                            style={{ left: '1.5%' }}
                          />
                        )}
                        {snapshot.lastSwingMeterPos !== null && (
                          <div
                            data-testid="timing-last-marker"
                            className={`absolute inset-y-0 w-2 -ml-1 rounded-full border border-white shadow ${
                              snapshot.lastTiming === 'perfect' || snapshot.lastTiming === 'good'
                                ? 'bg-emerald-400'
                                : snapshot.lastTiming === 'early' || snapshot.lastTiming === 'late'
                                  ? 'bg-amber-400'
                                  : 'bg-red-500'
                            }`}
                            style={{ left: `${(snapshot.lastSwingMeterPos * 100).toFixed(1)}%` }}
                          />
                        )}
                        {snapshot.swingWindowOpen && (
                          <div
                            data-testid="timing-live-needle"
                            className="absolute inset-y-0 w-2.5 -ml-1.25 bg-amber-400 border border-white rounded-full shadow"
                            style={{ left: `${(snapshot.swingMeterProgress * 100).toFixed(1)}%` }}
                          />
                        )}
                      </div>
                    );

                    return isLandscapeMobile ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-semibold text-slate-300">Timing</span>
                            {statusBadge}
                          </div>
                          {barEl}
                          <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular shrink-0">
                            <span className="text-amber-300 font-semibold">{shotLabel}</span>
                            <span className="text-emerald-300">C:{Math.round(snapshot.battingConfidence.confidence)}%</span>
                          </div>
                        </div>
                        {snapshot.settings.battingControlMode === 'timing_power' && (
                          <div className="flex items-center gap-2" data-testid="power-meter-row">
                            <span className="text-[9px] font-semibold text-sky-300 font-mono-tabular shrink-0">
                              Power {Math.round(snapshot.battingConfidence.powerMeterProgress * 100)}%
                            </span>
                            <div className="relative flex-1 h-1.5 rounded bg-black/65 border border-white/15 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-red-500"
                                style={{ width: `${Math.round(snapshot.battingConfidence.powerMeterProgress * 100)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-300">Timing</span>
                            {statusBadge}
                          </div>
                          <span className="font-mono-tabular text-amber-300 font-semibold truncate">
                            {shotLabel}
                          </span>
                        </div>
                        {barEl}
                        {snapshot.settings.battingControlMode === 'timing_power' && (
                          <div className="flex items-center gap-2" data-testid="power-meter-row">
                            <span className="text-[9px] font-semibold text-sky-300 font-mono-tabular shrink-0">
                              Power {Math.round(snapshot.battingConfidence.powerMeterProgress * 100)}%
                            </span>
                            <div className="relative flex-1 h-1.5 rounded bg-black/65 border border-white/15 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-red-500"
                                style={{ width: `${Math.round(snapshot.battingConfidence.powerMeterProgress * 100)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {isLandscapeMobile ? (
                    /* Single compact action strip for Landscape Mobile */
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/10">
                      <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onAdjustShotAngle(-24)}
                          aria-label="Aim shot left toward leg side"
                          className="h-8 px-2 rounded-md bg-white/10 active:bg-white/20 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                        >
                          Leg
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onSetShotAngle(0)}
                          aria-label="Aim straight drive"
                          className="h-8 px-2 rounded-md bg-white/10 active:bg-white/20 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                        >
                          Straight
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onAdjustShotAngle(24)}
                          aria-label="Aim shot right toward off side"
                          className="h-8 px-2 rounded-md bg-white/10 active:bg-white/20 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                        >
                          Off
                        </button>
                        <select
                          aria-label="Select Batting Shot Style"
                          data-testid="hud-shot-style-select"
                          value={snapshot.battingConfidence.shotStyle}
                          onChange={(e) => {
                            e.currentTarget.blur();
                            onSetShotStyle(e.target.value as ShotStyle);
                          }}
                          className="h-8 max-w-[108px] bg-[#0b2419] border border-emerald-400/25 rounded-md px-1.5 text-[11px] font-semibold text-amber-200 shrink-0 cursor-pointer"
                        >
                          {SHOT_STYLE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.short}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={onToggleLofted}
                          className={`h-8 px-2 rounded-md border text-[11px] font-bold shrink-0 cursor-pointer ${
                            snapshot.loftedShot
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                              : 'bg-white/5 border-white/15 text-slate-300'
                          }`}
                        >
                          {snapshot.loftedShot ? 'Lofted' : 'Ground'}
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onSetFootwork(snapshot.footwork === 'front' ? 'back' : 'front')}
                          className="h-8 px-2 rounded-md bg-white/5 border border-white/15 text-[11px] font-semibold text-slate-200 shrink-0 cursor-pointer"
                        >
                          {snapshot.footwork === 'front' ? 'Front' : 'Back'}
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          data-testid="hud-stance-btn"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            const next =
                              STANCE_ORDER[(STANCE_ORDER.indexOf(snapshot.battingConfidence.stance) + 1) % STANCE_ORDER.length];
                            onSetBattingStance(next);
                          }}
                          className="h-8 px-2 rounded-md bg-white/5 border border-white/15 text-[10px] font-semibold text-slate-300 shrink-0 cursor-pointer"
                        >
                          {STANCE_LABELS[snapshot.battingConfidence.stance]}
                        </button>
                        {canEditOpenersInHud && (
                          <button
                            type="button"
                            tabIndex={-1}
                            data-testid="hud-choose-batter-btn"
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onOpenBatterSelection('openers');
                            }}
                            className="h-8 px-2 rounded-md bg-amber-500/15 border border-amber-400/45 text-[10px] font-semibold text-amber-200 shrink-0 cursor-pointer"
                          >
                            Openers
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {snapshot.phase === 'ball_hit' && (
                          <button
                            type="button"
                            tabIndex={-1}
                            data-testid="hud-call-run-btn"
                            onClick={(e) => {
                              e.currentTarget.blur();
                              if (snapshot.runningState.runInProgress) onCancelRun();
                              else onCallRun();
                            }}
                            className={`h-8 px-2.5 rounded-md font-bold text-[11px] uppercase whitespace-nowrap cursor-pointer ${
                              snapshot.runningState.runInProgress
                                ? 'bg-red-500 text-white'
                                : 'bg-emerald-400 text-slate-950'
                            }`}
                          >
                            {snapshot.runningState.runInProgress
                              ? `Cancel (${snapshot.runningState.runsCompleted})`
                              : `Run (${snapshot.runningState.runsCompleted})`}
                          </button>
                        )}
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={onPrimaryAction}
                          className="h-8 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display text-base font-extrabold tracking-wide uppercase whitespace-nowrap cursor-pointer"
                        >
                          Hit Shot
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Clean Stacked Portrait Mobile Batting Controls */
                    <div className="space-y-1.5 pt-1 border-t border-white/10">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <div className="flex items-center gap-1.5 font-mono-tabular">
                          <span className="text-emerald-300">
                            Conf {Math.round(snapshot.battingConfidence.confidence)}%
                          </span>
                          <span className="text-slate-500">·</span>
                          <span className={snapshot.battingConfidence.pressure > 65 ? 'text-red-400' : 'text-amber-300'}>
                            Pres {Math.round(snapshot.battingConfidence.pressure)}%
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          {canEditOpenersInHud && (
                            <button
                              type="button"
                              tabIndex={-1}
                              data-testid="hud-choose-batter-btn"
                              onClick={(e) => {
                                e.currentTarget.blur();
                                onOpenBatterSelection('openers');
                              }}
                              className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/45 text-[10px] font-semibold text-amber-200 cursor-pointer"
                            >
                              Openers
                            </button>
                          )}
                          <button
                            type="button"
                            tabIndex={-1}
                            data-testid="hud-stance-btn"
                            onClick={(e) => {
                              e.currentTarget.blur();
                              const next =
                                STANCE_ORDER[(STANCE_ORDER.indexOf(snapshot.battingConfidence.stance) + 1) % STANCE_ORDER.length];
                              onSetBattingStance(next);
                            }}
                            className="px-2 py-0.5 rounded bg-white/5 border border-white/15 text-[10px] font-semibold text-slate-200 cursor-pointer"
                          >
                            {STANCE_LABELS[snapshot.battingConfidence.stance]}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onAdjustShotAngle(-24)}
                          aria-label="Aim shot left toward leg side"
                          className="h-8 rounded-lg bg-white/10 active:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                        >
                          Leg Side
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onSetShotAngle(0)}
                          aria-label="Aim straight drive"
                          className="h-8 rounded-lg bg-white/10 active:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                        >
                          Straight
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onAdjustShotAngle(24)}
                          aria-label="Aim shot right toward off side"
                          className="h-8 rounded-lg bg-white/10 active:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                        >
                          Off Side
                        </button>
                      </div>

                      <div className="grid grid-cols-[1.25fr_1fr_1fr] gap-1.5">
                        <select
                          aria-label="Select Batting Shot Style"
                          data-testid="hud-shot-style-select"
                          value={snapshot.battingConfidence.shotStyle}
                          onChange={(e) => {
                            e.currentTarget.blur();
                            onSetShotStyle(e.target.value as ShotStyle);
                          }}
                          className="h-8 w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-2 text-[11px] font-semibold text-amber-200 cursor-pointer"
                        >
                          {SHOT_STYLE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={onToggleLofted}
                          className={`h-8 rounded-lg border text-xs font-bold cursor-pointer ${
                            snapshot.loftedShot
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                              : 'bg-white/5 border-white/15 text-slate-300'
                          }`}
                        >
                          {snapshot.loftedShot ? 'Lofted' : 'Ground'}
                        </button>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => onSetFootwork(snapshot.footwork === 'front' ? 'back' : 'front')}
                          className="h-8 rounded-lg bg-white/5 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          {snapshot.footwork === 'front' ? 'Front Foot' : 'Back Foot'}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {snapshot.phase === 'ball_hit' && (
                          <button
                            type="button"
                            tabIndex={-1}
                            data-testid="hud-call-run-btn"
                            onClick={(e) => {
                              e.currentTarget.blur();
                              if (snapshot.runningState.runInProgress) onCancelRun();
                              else onCallRun();
                            }}
                            className={`h-10 px-3.5 rounded-lg font-bold text-xs uppercase whitespace-nowrap cursor-pointer ${
                              snapshot.runningState.runInProgress
                                ? 'bg-red-500 text-white'
                                : 'bg-emerald-400 text-slate-950'
                            }`}
                          >
                            {snapshot.runningState.runInProgress
                              ? `Cancel Run (${snapshot.runningState.runsCompleted})`
                              : `Call Run (${snapshot.runningState.runsCompleted})`}
                          </button>
                        )}
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={onPrimaryAction}
                          className="flex-1 h-10 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display text-lg font-extrabold tracking-wide uppercase cursor-pointer"
                        >
                          Hit Shot
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
              <div className="space-y-2">
                {/* Live Timing Meter Bar */}
                {(() => {
                  const inSweetSpot =
                    snapshot.swingWindowOpen &&
                    snapshot.swingMeterProgress >= 0.368 &&
                    snapshot.swingMeterProgress <= 0.632;
                  const showParkedNeedle =
                    !snapshot.swingWindowOpen &&
                    snapshot.lastSwingMeterPos === null &&
                    (snapshot.phase === 'pre_delivery' || snapshot.phase === 'run_up' || snapshot.phase === 'ball_in_flight');

                  return (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <div className="flex items-center gap-1.5 w-20 sm:w-28 shrink-0">
                          <span className="text-[11px] font-semibold text-slate-300">Timing</span>
                          {snapshot.lastTiming ? (
                            <motion.span
                              key={`timing_${snapshot.lastTiming}`}
                              initial={{ opacity: 0, scale: 0.85 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ duration: 0.15 }}
                              data-testid="timing-quality-badge"
                              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded leading-none ${
                                snapshot.lastTiming === 'perfect'
                                  ? 'bg-emerald-400 text-slate-950'
                                  : snapshot.lastTiming === 'good'
                                    ? 'bg-sky-400 text-slate-950'
                                    : snapshot.lastTiming === 'early' || snapshot.lastTiming === 'late'
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-red-500 text-white'
                              }`}
                            >
                              {snapshot.lastTiming}
                            </motion.span>
                          ) : inSweetSpot ? (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded leading-none bg-emerald-400 text-slate-950">
                              Swing!
                            </span>
                          ) : snapshot.phase === 'run_up' || snapshot.phase === 'pre_delivery' ? (
                            <span className="text-[10px] font-medium text-slate-400 leading-none">
                              Ready…
                            </span>
                          ) : null}
                        </div>

                        <div
                          className="relative flex-1 h-4 rounded-full bg-black/65 border border-white/15 overflow-hidden"
                          aria-label="Shot timing meter: press swing when the moving bar reaches the green center"
                        >
                          <div
                            className={`absolute inset-y-0 transition-colors ${
                              inSweetSpot ? 'bg-emerald-400/35' : 'bg-emerald-500/20'
                            }`}
                            style={{ left: '36.8%', width: '26.4%' }}
                          />
                          <div
                            className={`absolute inset-y-0 border-x transition-colors ${
                              inSweetSpot
                                ? 'bg-emerald-400/75 border-emerald-200'
                                : 'bg-emerald-500/45 border-emerald-400/80'
                            }`}
                            style={{ left: '43.2%', width: '13.6%' }}
                          />
                          <div className="absolute inset-y-0 left-1/2 -translate-x-px w-0.5 bg-white/55" />

                          <span className="pointer-events-none hidden sm:inline absolute left-4 top-1/2 -translate-y-1/2 text-[9px] font-bold tracking-wider uppercase text-slate-400/85">
                            Early
                          </span>
                          <span className="pointer-events-none hidden sm:inline absolute right-3 top-1/2 -translate-y-1/2 text-[9px] font-bold tracking-wider uppercase text-slate-400/85">
                            Late
                          </span>

                          {showParkedNeedle && (
                            <div
                              data-testid="timing-ready-needle"
                              className="absolute inset-y-0 w-2 -ml-1 bg-amber-400/65 border border-amber-200/70 rounded-full"
                              style={{ left: '1.5%' }}
                            />
                          )}

                          {snapshot.lastSwingMeterPos !== null && (
                            <div
                              data-testid="timing-last-marker"
                              className={`absolute inset-y-0 w-2 -ml-1 rounded-full border border-white shadow ${
                                snapshot.lastTiming === 'perfect' || snapshot.lastTiming === 'good'
                                  ? 'bg-emerald-400'
                                  : snapshot.lastTiming === 'early' || snapshot.lastTiming === 'late'
                                    ? 'bg-amber-400'
                                    : 'bg-red-500'
                              }`}
                              style={{ left: `${(snapshot.lastSwingMeterPos * 100).toFixed(1)}%` }}
                            />
                          )}

                          {snapshot.swingWindowOpen && (
                            <div
                              data-testid="timing-live-needle"
                              className="absolute inset-y-0 w-2.5 -ml-1.25 bg-amber-400 border border-white rounded-full shadow"
                              style={{ left: `${(snapshot.swingMeterProgress * 100).toFixed(1)}%` }}
                            />
                          )}
                        </div>

                        <span className="text-[11px] font-mono-tabular text-amber-300 w-20 sm:w-28 text-right truncate">
                          {shotLabel}
                        </span>
                      </div>

                      {/* Optional Power Meter Bar when Batting Mode is Timing + Power */}
                      {snapshot.settings.battingControlMode === 'timing_power' && (
                        <div className="flex items-center gap-3" data-testid="power-meter-row">
                          <span className="text-[10px] font-semibold text-sky-300 w-28 shrink-0 font-mono-tabular">
                            Power {Math.round(snapshot.battingConfidence.powerMeterProgress * 100)}%
                          </span>
                          <div className="relative flex-1 h-2 rounded bg-black/65 border border-white/15 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-sky-400 via-amber-400 to-red-500 transition-all duration-75"
                              style={{ width: `${Math.round(snapshot.battingConfidence.powerMeterProgress * 100)}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-mono-tabular text-slate-400 w-28 text-right">
                            Conf {Math.round(snapshot.battingConfidence.confidence)}%
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Confidence / Shot Style / Stance / Running Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-white/10 pt-1.5">
                  <div className="flex items-center gap-2 font-mono-tabular">
                    <span className="text-emerald-300">
                      Confidence {Math.round(snapshot.battingConfidence.confidence)}%
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className={snapshot.battingConfidence.pressure > 65 ? 'text-red-400' : 'text-amber-300'}>
                      Pressure {Math.round(snapshot.battingConfidence.pressure)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Select Batting Shot Style"
                      data-testid="hud-shot-style-select"
                      value={snapshot.battingConfidence.shotStyle}
                      onChange={(e) => {
                        e.currentTarget.blur();
                        onSetShotStyle(e.target.value as ShotStyle);
                      }}
                      className="bg-[#0b2419] border border-emerald-400/25 rounded px-2 py-1 text-[11px] font-semibold text-amber-200 cursor-pointer"
                    >
                      {SHOT_STYLE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {canEditOpenersInHud && (
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="hud-choose-batter-btn"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onOpenBatterSelection('openers');
                        }}
                        className="px-2 py-1 rounded bg-amber-500/15 border border-amber-400/45 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                      >
                        Openers
                      </button>
                    )}

                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="hud-stance-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        const next =
                          STANCE_ORDER[(STANCE_ORDER.indexOf(snapshot.battingConfidence.stance) + 1) % STANCE_ORDER.length];
                        onSetBattingStance(next);
                      }}
                      className="px-2 py-1 rounded bg-white/5 border border-white/15 text-[11px] font-semibold text-slate-200 hover:border-amber-400 cursor-pointer"
                    >
                      {STANCE_LABELS[snapshot.battingConfidence.stance]}
                    </button>

                    <AnimatePresence>
                      {snapshot.phase === 'ball_hit' && (
                        <motion.button
                          key="call-run-cta"
                          type="button"
                          tabIndex={-1}
                          data-testid="hud-call-run-btn"
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.15 }}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            if (snapshot.runningState.runInProgress) onCancelRun();
                            else onCallRun();
                          }}
                          className={`px-2.5 py-1 rounded font-bold text-[11px] uppercase cursor-pointer active:scale-95 transition-transform ${
                            snapshot.runningState.runInProgress
                              ? 'bg-red-500 text-white'
                              : 'bg-emerald-400 text-slate-950'
                          }`}
                        >
                          {snapshot.runningState.runInProgress
                            ? `Cancel Run (${snapshot.runningState.runsCompleted})`
                            : `Call Run [E] (${snapshot.runningState.runsCompleted})`}
                        </motion.button>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Interactive Batting Action Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => onAdjustShotAngle(-24)}
                      className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                      aria-label="Aim shot left toward leg side"
                    >
                      Leg [A]
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => onSetShotAngle(0)}
                      className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                      aria-label="Aim straight drive"
                    >
                      Straight
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => onAdjustShotAngle(24)}
                      className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                      aria-label="Aim shot right toward off side"
                    >
                      Off [D]
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={onToggleLofted}
                      className={`h-9 px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                        snapshot.loftedShot
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-white/5 border-white/15 text-slate-300 hover:text-white'
                      }`}
                    >
                      {snapshot.loftedShot ? 'Lofted [Shift]' : 'Ground [Shift]'}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => onSetFootwork(snapshot.footwork === 'front' ? 'back' : 'front')}
                      className="h-9 px-2.5 rounded-lg bg-white/5 border border-white/15 text-xs font-semibold text-slate-200 hover:border-white/30 cursor-pointer"
                    >
                      {snapshot.footwork === 'front' ? 'Front Foot' : 'Back Foot'}
                    </button>
                  </div>

                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={onPrimaryAction}
                    className="h-9 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display text-lg font-extrabold tracking-wide uppercase cursor-pointer"
                  >
                    Hit Shot [Space]
                  </button>
                </div>
              </div>
              )
            ) : (
              /* Unified Semi-Transparent Adaptive Bowling & Fielding Overlay */
              <BowlingControlOverlay
                snapshot={snapshot}
                isLiveDelivery={isLiveBowlingDelivery}
                isNewOverBowlerPrompt={isNewOverBowlerPrompt}
                fieldRadarOpen={fieldRadarOpen}
                onToggleFieldRadar={() => setFieldRadarOpen((v) => !v)}
                onSelectDeliveryType={onSelectDeliveryType}
                onSetBowlingAction={onSetBowlingAction}
                onSetBowlerSlot={onSetBowlerSlot}
                onSetBowlingTarget={onSetBowlingTarget}
                onSetFieldPreset={onSetFieldPreset}
                onTriggerDive={onTriggerDive}
                onPrimaryAction={onPrimaryAction}
              />
            )}
          </motion.div>
        )}
        </AnimatePresence>
      </motion.div>
      )}

      {/* Full Interactive Tactical Field Radar Overlay (Given Maps + Manual Drag/Drop) */}
      {fieldRadarOpen &&
        snapshot.playerRole === 'bowling' &&
        snapshot.phase !== 'toss' &&
        snapshot.phase !== 'broadcast_intro' && (
          <FieldRadarPanel
            fielders={snapshot.fielders}
            fieldingControl={snapshot.fieldingControl}
            onSetFieldPreset={onSetFieldPreset}
            onSelectFielder={onSelectFielder}
            onMoveCustomFielder={onMoveCustomFielder}
            onApplyCustomFieldLayout={onApplyCustomFieldLayout}
            onMirrorField={onMirrorField}
            onThrowToEnd={onThrowToEnd}
            onClose={() => setFieldRadarOpen(false)}
          />
        )}
    </div>
    </MotionConfig>
  );
};
