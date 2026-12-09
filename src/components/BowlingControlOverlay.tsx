import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Radar } from 'lucide-react';
import {
  classifyBowlingHudTier,
  computePitchMarkerVisualState,
  describeBowlingTargetZone,
  mapPadNormToWorldTarget,
  type BowlingHudTier,
} from '../game/bowlingUi';
import { BOWLING_ACTION_OPTIONS, FIELD_MAP_PRESETS } from '../game/cricketSystems';
import { DELIVERY_PRESETS } from '../game/physics';
import type {
  BowlingActionStyle,
  DeliveryType,
  FieldPreset,
  MatchHudSnapshot,
} from '../game/types';

export const DELIVERY_CATEGORIES: Array<{
  id: 'pace' | 'length' | 'spin';
  label: string;
  compactLabel: string;
  types: DeliveryType[];
}> = [
  {
    id: 'pace',
    label: 'Pace / Swing',
    compactLabel: 'Pace',
    types: ['fast', 'medium', 'inswing', 'outswing', 'reverse_swing', 'slower'],
  },
  {
    id: 'length',
    label: 'Lengths',
    compactLabel: 'Length',
    types: ['yorker', 'good_length', 'full_toss', 'short_ball', 'bouncer'],
  },
  {
    id: 'spin',
    label: 'Spin',
    compactLabel: 'Spin',
    types: ['offspin', 'legspin', 'googly', 'doosra', 'carrom'],
  },
];

interface BowlingControlOverlayProps {
  snapshot: MatchHudSnapshot;
  isLiveDelivery: boolean;
  isNewOverBowlerPrompt: boolean;
  fieldRadarOpen: boolean;
  onToggleFieldRadar: () => void;
  onSelectDeliveryType: (type: DeliveryType) => void;
  onSetBowlingAction: (action: BowlingActionStyle) => void;
  onSetBowlerSlot: (slot: number) => void;
  onSetBowlingTarget: (x: number, z: number) => void;
  onSetFieldPreset: (preset: FieldPreset) => void;
  onTriggerDive: () => void;
  onPrimaryAction: () => void;
}

function getViewportTier(): BowlingHudTier {
  if (typeof window === 'undefined') return 'desktop';
  return classifyBowlingHudTier(window.innerWidth, window.innerHeight);
}

export const BowlingControlOverlay: React.FC<BowlingControlOverlayProps> = ({
  snapshot,
  isLiveDelivery,
  isNewOverBowlerPrompt,
  fieldRadarOpen,
  onToggleFieldRadar,
  onSelectDeliveryType,
  onSetBowlingAction,
  onSetBowlerSlot,
  onSetBowlingTarget,
  onSetFieldPreset,
  onTriggerDive,
  onPrimaryAction,
}) => {
  const [tier, setTier] = useState<BowlingHudTier>(() => getViewportTier());
  const [deliveryCat, setDeliveryCat] = useState<'pace' | 'length' | 'spin'>(
    () => DELIVERY_PRESETS[snapshot.selectedDeliveryType]?.category ?? 'pace',
  );
  const [padDragging, setPadDragging] = useState(false);

  useEffect(() => {
    const syncTier = () => {
      const next = getViewportTier();
      setTier((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('resize', syncTier);
    window.addEventListener('orientationchange', syncTier);
    return () => {
      window.removeEventListener('resize', syncTier);
      window.removeEventListener('orientationchange', syncTier);
    };
  }, []);

  useEffect(() => {
    const presetCat = DELIVERY_PRESETS[snapshot.selectedDeliveryType]?.category;
    if (presetCat && presetCat !== deliveryCat) {
      setDeliveryCat(presetCat);
    }
  }, [snapshot.selectedDeliveryType]);

  const isCompact = tier === 'compact_landscape' || tier === 'compact_portrait';
  const isLandscape = tier === 'compact_landscape';
  const bowlersList = Object.values(snapshot.innings.bowlers).sort(
    (a, b) => a.bowlerIdx - b.bowlerIdx,
  );
  const activeBowlerEntry =
    bowlersList.find((bw) => bw.bowlerIdx === snapshot.activeBowlerSlot) ?? bowlersList[0];
  const activeCategory =
    DELIVERY_CATEGORIES.find((c) => c.id === deliveryCat) ?? DELIVERY_CATEGORIES[0];
  const selectedPreset = DELIVERY_PRESETS[snapshot.selectedDeliveryType];

  const zoneInfo = describeBowlingTargetZone(snapshot.aimTargetX, snapshot.aimTargetZ);
  const markerVis = computePitchMarkerVisualState({
    screen: snapshot.screen,
    playerRole: snapshot.playerRole,
    phase: snapshot.phase,
    bowlerRunUpProgress: 0,
    deliveryCategory: selectedPreset?.category ?? 'pace',
    isPointerAiming: padDragging,
  });

  const applyPadPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const world = mapPadNormToWorldTarget(nx, ny);
    onSetBowlingTarget(world.x, world.z);
  };

  if (isLiveDelivery) {
    return (
      <div
        className="flex items-center justify-between gap-2 text-xs"
        data-testid="live-bowling-strip"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]">
          <span className="font-bold text-amber-300 truncate">
            {activeBowlerEntry?.playerName ?? 'Bowler'}
          </span>
          <span className="text-white/40" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] font-bold text-sky-300 uppercase tracking-wide shrink-0">
            {selectedPreset.label}
          </span>
          <span className="text-white/40 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-slate-200 font-mono-tabular text-[11px] whitespace-nowrap shrink-0">
            {snapshot.phase === 'run_up'
              ? isCompact
                ? 'Run-Up…'
                : 'Running In…'
              : snapshot.lastBallSpeedKmh > 0
                ? isCompact
                  ? `${snapshot.lastBallSpeedKmh} km/h`
                  : `In Flight · ${snapshot.lastBallSpeedKmh} km/h`
                : 'In Flight'}
          </span>
        </div>

        <button
          type="button"
          tabIndex={-1}
          data-testid="hud-field-radar-toggle"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleFieldRadar();
          }}
          className={`flex items-center gap-1 h-7 px-2.5 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            fieldRadarOpen
              ? 'bg-sky-400 border-sky-300 text-slate-950'
              : 'bg-white/10 border-white/18 text-slate-100 hover:bg-white/18 hover:border-sky-300/60'
          }`}
        >
          <Radar className="w-3 h-3" />
          <span>{isCompact ? 'Radar' : 'Field Radar'}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="bowling-control-overlay"
      data-hud-tier={tier}
      className={`w-full ${isLandscape ? 'space-y-1' : 'space-y-2'}`}
    >
      {/* Primary Aiming + Delivery + Action Grid */}
      <div
        className={`grid items-center ${
          tier === 'compact_portrait'
            ? 'grid-cols-[auto_1fr] gap-2'
            : tier === 'compact_landscape'
              ? 'grid-cols-[auto_1fr_auto] gap-2'
              : 'grid-cols-[auto_1fr_auto] gap-3'
        }`}
      >
        {/* Interactive Translucent Pitch Target Pad */}
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setPadDragging(true);
            applyPadPointer(e);
          }}
          onPointerMove={(e) => {
            if (!padDragging) return;
            applyPadPointer(e);
          }}
          onPointerUp={(e) => {
            setPadDragging(false);
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            e.currentTarget.blur();
          }}
          onPointerCancel={() => setPadDragging(false)}
          aria-label="Select bowling pitch target spot"
          className={`relative rounded-md bg-[#c4a97d]/74 hover:bg-[#c4a97d]/84 border border-white/25 shrink-0 cursor-crosshair overflow-hidden touch-none transition-colors ${
            tier === 'compact_landscape'
              ? 'w-11 h-14'
              : tier === 'compact_portrait'
                ? 'w-13 h-19'
                : 'w-16 h-21'
          }`}
        >
          <span className="pointer-events-none absolute top-0.5 left-1 text-[7px] font-bold text-slate-950/65">
            LEG
          </span>
          <span className="pointer-events-none absolute top-0.5 right-1 text-[7px] font-bold text-slate-950/65">
            OFF
          </span>
          <div className="pointer-events-none absolute inset-x-0 top-[30%] border-t border-dashed border-slate-950/25" />
          <div className="pointer-events-none absolute inset-x-0 top-[66%] border-t border-dashed border-slate-950/25" />
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 h-px bg-white/80" />
          <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-0.5">
            <span className="w-1 h-1 rounded-full bg-amber-50/90 border border-amber-950/65" />
            <span className="w-1 h-1 rounded-full bg-amber-50/90 border border-amber-950/65" />
            <span className="w-1 h-1 rounded-full bg-amber-50/90 border border-amber-950/65" />
          </div>
          {/* Non-intrusive mini hairline reticle synced with 3D ground marker */}
          <div
            className="pointer-events-none absolute w-4 h-4 -ml-2 -mt-2 rounded-full border border-white/95 flex items-center justify-center shadow-sm transition-[left,top] duration-75"
            style={{
              left: `${zoneInfo.padLeftPct}%`,
              top: `${zoneInfo.padTopPct}%`,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: markerVis.accentHex }}
            />
          </div>
        </button>

        {/* Categorized 16-Delivery Selector + Live Zone Readout */}
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {DELIVERY_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => setDeliveryCat(cat.id)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    deliveryCat === cat.id
                      ? 'bg-sky-400 border-sky-300 text-slate-950'
                      : 'bg-white/8 border-white/12 text-slate-200 hover:bg-white/16'
                  }`}
                >
                  {isCompact ? cat.compactLabel : cat.label}
                </button>
              ))}
            </div>

            <div
              data-testid="bowling-target-zone-readout"
              className="text-[10px] sm:text-[11px] font-medium text-slate-200/90 whitespace-nowrap [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"
            >
              <span>{zoneInfo.summary}</span>
              <span className="text-white/40 mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tabular text-amber-300">
                {selectedPreset.paceKmh} km/h
              </span>
            </div>
          </div>

          <div
            className={
              isLandscape
                ? 'flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                : 'flex flex-wrap gap-1'
            }
          >
            {activeCategory.types.map((dType) => (
              <button
                key={dType}
                type="button"
                tabIndex={-1}
                onClick={() => onSelectDeliveryType(dType)}
                className={`px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  snapshot.selectedDeliveryType === dType
                    ? 'bg-amber-400 border-amber-300 text-slate-950 font-bold'
                    : 'bg-white/8 border-white/12 text-slate-100 hover:bg-white/16'
                }`}
              >
                {DELIVERY_PRESETS[dType].label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop / Tablet / Landscape Primary CTA Column */}
        {tier !== 'compact_portrait' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <AnimatePresence>
              {snapshot.phase === 'ball_hit' && (
                <motion.button
                  key="dive-cta"
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-dive-btn"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  transition={{ duration: 0.15 }}
                  onClick={onTriggerDive}
                  className="h-10 px-3 rounded-lg bg-sky-400 hover:bg-sky-300 active:scale-95 text-slate-950 font-bold text-xs uppercase whitespace-nowrap transition-transform cursor-pointer"
                >
                  {isCompact ? 'Dive' : 'Dive [Q]'}
                </motion.button>
              )}
            </AnimatePresence>
            <button
              type="button"
              tabIndex={-1}
              onClick={onPrimaryAction}
              disabled={snapshot.phase !== 'pre_delivery'}
              className={`rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.98] disabled:opacity-45 text-slate-950 font-display font-extrabold tracking-wide uppercase whitespace-nowrap transition-all cursor-pointer ${
                isLandscape ? 'h-9 px-4 text-lg' : 'h-10 px-5 text-xl'
              }`}
            >
              {isCompact ? 'Bowl' : 'Bowl [Space]'}
            </button>
          </div>
        )}
      </div>

      {/* Unified Captaincy Row: Action, Bowler Rotation + Fatigue, Field Preset, Powerplay & Radar */}
      <div
        className={`border-t border-white/12 text-[11px] ${
          isLandscape ? 'pt-1' : 'pt-1.5'
        } ${
          tier === 'compact_portrait'
            ? 'grid grid-cols-2 gap-1.5'
            : isLandscape
              ? 'flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
              : 'flex flex-wrap items-center justify-between gap-2'
        }`}
      >
        <select
          aria-label="Bowling Action Style"
          value={snapshot.selectedBowlingAction}
          onChange={(e) => {
            e.currentTarget.blur();
            onSetBowlingAction(e.target.value as BowlingActionStyle);
          }}
          className={`bg-[#071611]/75 border border-white/18 rounded-md px-2 text-[11px] text-slate-100 cursor-pointer ${
            tier === 'compact_portrait' ? 'h-8 w-full' : isLandscape ? 'h-7 shrink-0' : 'h-8 shrink-0'
          }`}
        >
          {BOWLING_ACTION_OPTIONS.map((act) => (
            <option key={act.id} value={act.id} className="bg-[#0a1c15] text-slate-100">
              {act.label}
            </option>
          ))}
        </select>

        <div
          className={`flex items-center gap-1 ${
            tier === 'compact_portrait' ? 'w-full min-w-0' : 'shrink-0'
          }`}
        >
          {isNewOverBowlerPrompt && (
            <span
              data-testid="new-over-bowler-hint"
              className="text-[10px] font-bold text-amber-300 uppercase whitespace-nowrap shrink-0 [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"
            >
              New Over
            </span>
          )}
          <select
            aria-label="Bowler Rotation and Fatigue"
            data-testid="hud-bowler-select"
            disabled={snapshot.phase !== 'pre_delivery'}
            value={snapshot.activeBowlerSlot}
            onChange={(e) => {
              e.currentTarget.blur();
              onSetBowlerSlot(Number(e.target.value));
            }}
            className={`bg-[#071611]/75 border rounded-md px-2 text-[11px] text-amber-200 disabled:opacity-50 cursor-pointer ${
              tier === 'compact_portrait'
                ? 'h-8 w-full min-w-0'
                : isLandscape
                  ? 'h-7 max-w-[148px] shrink-0'
                  : 'h-8 shrink-0'
            } ${isNewOverBowlerPrompt ? 'border-amber-400' : 'border-white/18'}`}
          >
            {bowlersList.map((bw) => {
              const fat = Math.round((snapshot.bowlerFatigueBySlot[bw.bowlerIdx] ?? 0) * 100);
              return (
                <option
                  key={bw.bowlerIdx}
                  value={bw.bowlerIdx}
                  className="bg-[#0a1c15] text-slate-100"
                >
                  {bw.playerName}
                  {bw.bowlerIdx >= 4 ? ' [XI]' : ''} ({bw.wickets}/{bw.runs} ·{' '}
                  {isCompact ? `${fat}%` : `Fat ${fat}%`})
                </option>
              );
            })}
          </select>
        </div>

        <select
          aria-label="Tactical Field Preset"
          data-testid="hud-field-preset-select"
          value={snapshot.fieldingControl.preset}
          onChange={(e) => {
            e.currentTarget.blur();
            onSetFieldPreset(e.target.value as FieldPreset);
          }}
          className={`bg-[#071611]/75 border border-white/18 rounded-md px-2 text-[11px] text-emerald-200 cursor-pointer ${
            tier === 'compact_portrait'
              ? 'h-8 w-full'
              : isLandscape
                ? 'h-7 max-w-[120px] shrink-0'
                : 'h-8 shrink-0'
          }`}
        >
          {FIELD_MAP_PRESETS.map((p) => (
            <option key={p.id} value={p.id} className="bg-[#0a1c15] text-slate-100">
              {p.label}
            </option>
          ))}
          <option value="custom" className="bg-[#0a1c15] text-slate-100">
            Custom Field
          </option>
        </select>

        <div
          className={`flex items-center gap-2 ${
            tier === 'compact_portrait'
              ? 'justify-between w-full'
              : isLandscape
                ? 'ml-auto shrink-0'
                : 'ml-auto shrink-0'
          }`}
        >
          <span
            className={`font-mono-tabular font-semibold whitespace-nowrap [text-shadow:0_1px_2px_rgba(0,0,0,0.85)] ${
              snapshot.fieldingControl.powerplayCompliant ? 'text-emerald-300' : 'text-red-400'
            }`}
          >
            {snapshot.fieldingControl.powerplayActive ? 'PP ' : 'Out '}
            {snapshot.fieldingControl.outsideCircleCount}/
            {snapshot.fieldingControl.powerplayMaxOutside}
          </span>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-field-radar-toggle"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFieldRadar();
            }}
            className={`flex items-center gap-1 px-2.5 rounded-md border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isLandscape ? 'h-7' : 'h-8'
            } ${
              fieldRadarOpen
                ? 'bg-sky-400 border-sky-300 text-slate-950'
                : 'bg-white/10 border-white/18 text-slate-100 hover:bg-white/18 hover:border-sky-300/60'
            }`}
          >
            <Radar className="w-3.5 h-3.5" />
            <span>{isCompact ? 'Radar' : 'Field Radar'}</span>
          </button>
        </div>
      </div>

      {/* Portrait Mobile Bottom Action Bar */}
      {tier === 'compact_portrait' && (
        <div className="flex items-center gap-1.5 pt-0.5">
          {snapshot.phase === 'ball_hit' && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-dive-btn"
              onClick={onTriggerDive}
              className="h-10 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs uppercase whitespace-nowrap cursor-pointer"
            >
              Dive
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={onPrimaryAction}
            disabled={snapshot.phase !== 'pre_delivery'}
            className="flex-1 h-10 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-display text-xl font-extrabold tracking-wide uppercase whitespace-nowrap cursor-pointer"
          >
            Bowl
          </button>
        </div>
      )}
    </div>
  );
};
