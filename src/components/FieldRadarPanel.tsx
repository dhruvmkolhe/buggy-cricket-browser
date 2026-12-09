import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Eye,
  FlipHorizontal2,
  Map as MapIcon,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import {
  COMMON_FIELDING_SPOTS,
  FIELD_MAP_PRESETS,
  FIELD_PRESET_LAYOUTS,
  loadSavedCustomFields,
  saveCustomFieldSlot,
  type SavedCustomFieldBlueprint,
} from '../game/cricketSystems';
import type { FieldPreset, FielderState, FieldingControlState } from '../game/types';

interface FieldRadarPanelProps {
  fielders: FielderState[];
  fieldingControl: FieldingControlState;
  onSetFieldPreset: (preset: FieldPreset) => void;
  onSelectFielder: (id: string | null) => void;
  onMoveCustomFielder: (id: string, x: number, z: number) => void;
  onApplyCustomFieldLayout: (positions: Array<{ id: string; x: number; z: number }>) => void;
  onMirrorField: () => void;
  onThrowToEnd: (end: 'batter' | 'bowler') => void;
  onClose: () => void;
}

type RadarTab = 'maps' | 'manual';
type MapCategory = 'all' | 'powerplay' | 'pace' | 'spin' | 'death';

const CATEGORY_OPTIONS: Array<{ id: MapCategory; label: string }> = [
  { id: 'all', label: 'All Maps' },
  { id: 'powerplay', label: 'Powerplay' },
  { id: 'pace', label: 'Pace / Seam' },
  { id: 'spin', label: 'Spin' },
  { id: 'death', label: 'Death' },
];

export const FieldRadarPanel: React.FC<FieldRadarPanelProps> = ({
  fielders,
  fieldingControl,
  onSetFieldPreset,
  onSelectFielder,
  onMoveCustomFielder,
  onApplyCustomFieldLayout,
  onMirrorField,
  onThrowToEnd,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<RadarTab>(() =>
    fieldingControl.preset === 'custom' ? 'manual' : 'maps',
  );
  const [category, setCategory] = useState<MapCategory>('all');
  const [showCoverage, setShowCoverage] = useState(true);
  const [lastPreset, setLastPreset] = useState<Exclude<FieldPreset, 'custom'>>(() =>
    fieldingControl.preset === 'custom'
      ? fieldingControl.powerplayActive
        ? 'powerplay'
        : 'balanced'
      : fieldingControl.preset,
  );
  const [savedSlots, setSavedSlots] = useState<SavedCustomFieldBlueprint[]>(() =>
    loadSavedCustomFields(),
  );

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  // Track last non-custom preset so Reset Map restores cleanly
  useEffect(() => {
    if (fieldingControl.preset !== 'custom') {
      setLastPreset(fieldingControl.preset);
    }
  }, [fieldingControl.preset]);

  // Close cleanly on Escape without propagating to global Pause listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [onClose]);

  const outfielders = useMemo(
    () => fielders.filter((f) => f.role === 'fielder'),
    [fielders],
  );

  const selectedFielder = useMemo(
    () =>
      outfielders.find((f) => f.id === fieldingControl.selectedFielderId) ??
      outfielders[0] ??
      null,
    [outfielders, fieldingControl.selectedFielderId],
  );

  // When switching to Manual mode with nothing selected, highlight first outfielder
  useEffect(() => {
    if (activeTab === 'manual' && !fieldingControl.selectedFielderId && outfielders[0]) {
      onSelectFielder(outfielders[0].id);
    }
  }, [activeTab, fieldingControl.selectedFielderId, outfielders, onSelectFielder]);

  const visiblePresets = useMemo(() => {
    if (category === 'all') return FIELD_MAP_PRESETS;
    return FIELD_MAP_PRESETS.filter((p) => p.category === category);
  }, [category]);

  const clientToWorld = (clientX: number, clientY: number): { x: number; z: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    return {
      x: Number((nx * 64).toFixed(2)),
      z: Number((-ny * 64).toFixed(2)),
    };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);
    if (!world) return;

    // Check if pointer hit an existing outfielder marker within 6m radius
    let hitFielder: FielderState | null = null;
    let bestDist = 6.2;
    for (const f of outfielders) {
      const d = Math.hypot(f.homePos.x - world.x, f.homePos.z - world.z);
      if (d < bestDist) {
        bestDist = d;
        hitFielder = f;
      }
    }

    if (hitFielder) {
      onSelectFielder(hitFielder.id);
      draggingIdRef.current = hitFielder.id;
      activePointerIdRef.current = e.pointerId;
      setActiveTab('manual');
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported in headless env
      }
      return;
    }

    // Clicked empty grass: move currently selected fielder (or first outfielder if none)
    const targetId = fieldingControl.selectedFielderId ?? outfielders[0]?.id ?? null;
    if (targetId) {
      if (!fieldingControl.selectedFielderId) {
        onSelectFielder(targetId);
      }
      draggingIdRef.current = targetId;
      activePointerIdRef.current = e.pointerId;
      onMoveCustomFielder(targetId, world.x, world.z);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const draggingId = draggingIdRef.current;
    if (!draggingId) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    const world = clientToWorld(e.clientX, e.clientY);
    if (!world) return;
    onMoveCustomFielder(draggingId, world.x, world.z);
  };

  const endDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current !== null && e.pointerId === activePointerIdRef.current) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
    draggingIdRef.current = null;
    activePointerIdRef.current = null;
  };

  const handleMoveToSpot = (x: number, z: number) => {
    const targetId = selectedFielder?.id;
    if (!targetId) return;
    onSelectFielder(targetId);
    onMoveCustomFielder(targetId, x, z);
  };

  const handleSaveSlot = (slot: 1 | 2) => {
    const updated = saveCustomFieldSlot(slot, fielders, `Custom ${slot}`);
    setSavedSlots(updated);
  };

  const handleLoadSlot = (slot: 1 | 2) => {
    const found = savedSlots.find((s) => s.slot === slot);
    if (!found || found.positions.length === 0) return;
    onApplyCustomFieldLayout(found.positions);
    setActiveTab('manual');
  };

  const currentMapMeta =
    fieldingControl.preset !== 'custom'
      ? FIELD_MAP_PRESETS.find((p) => p.id === fieldingControl.preset)
      : null;

  return (
    <div
      className="fixed inset-0 z-30 pointer-events-auto bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tactical Field Radar"
        data-testid="hud-field-radar-drawer"
        className="w-full max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col bg-[#081710] border border-white/20 rounded-xl shadow-2xl overflow-hidden text-slate-100"
      >
        {/* Top Header */}
        <div className="flex items-start sm:items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-white/10 bg-[#0b1f16] shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <h2 className="font-display text-base sm:text-xl font-extrabold uppercase tracking-wide text-white leading-tight">
                Tactical Field Radar
              </h2>
              <div
                data-testid="radar-powerplay-status"
                className={`text-xs font-mono-tabular font-bold shrink-0 ${
                  fieldingControl.powerplayCompliant ? 'text-emerald-300' : 'text-red-400'
                }`}
              >
                {fieldingControl.powerplayActive ? 'Powerplay · ' : ''}
                Out: {fieldingControl.outsideCircleCount}/{fieldingControl.powerplayMaxOutside}
              </div>
            </div>
            <div className="text-xs text-slate-300 truncate mt-0.5">
              Active Setup:{' '}
              <span className="font-semibold text-amber-300" data-testid="radar-active-preset-label">
                {currentMapMeta ? currentMapMeta.label : 'Custom Manual'}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="radar-close-btn"
            aria-label="Close field radar"
            onClick={onClose}
            className="flex items-center justify-center w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 text-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4 p-3 sm:p-4">
          {/* Left: Interactive Radar Map */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative w-full max-w-[280px] sm:max-w-[300px] aspect-square">
              <svg
                ref={svgRef}
                viewBox="-70 -70 140 140"
                data-testid="field-radar-svg"
                onPointerDown={handleSvgPointerDown}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className="w-full h-full rounded-full bg-[#134227] border-2 border-white/30 shadow-inner touch-none select-none cursor-crosshair"
                aria-label="Interactive tactical field radar. Drag any fielder dot or click grass to move."
              >
                {/* Alternating mown turf rings */}
                <circle cx={0} cy={0} r={65} fill="#185231" stroke="rgba(255,255,255,0.42)" strokeWidth={1.3} />
                <circle cx={0} cy={0} r={47} fill="#14472a" />
                <circle cx={0} cy={0} r={28.5} fill="#195533" />

                {/* Faint sector lines */}
                <line x1={0} y1={-65} x2={0} y2={65} stroke="rgba(255,255,255,0.1)" strokeWidth={0.6} />
                <line x1={-65} y1={0} x2={65} y2={0} stroke="rgba(255,255,255,0.1)" strokeWidth={0.6} />
                <line x1={-46} y1={-46} x2={46} y2={46} stroke="rgba(255,255,255,0.06)" strokeWidth={0.5} />
                <line x1={-46} y1={46} x2={46} y2={-46} stroke="rgba(255,255,255,0.06)" strokeWidth={0.5} />

                {/* 30-yard Powerplay circle */}
                <circle
                  cx={0}
                  cy={0}
                  r={28.5}
                  fill="none"
                  stroke={fieldingControl.powerplayCompliant ? 'rgba(255,255,255,0.58)' : '#f87171'}
                  strokeWidth={1.15}
                  strokeDasharray="3.2 2.2"
                />

                {/* Central Pitch Strip & Stumps */}
                <rect x={-2.3} y={-11.2} width={4.6} height={22.4} fill="#c4a97d" rx={0.7} />
                <line x1={-3.2} y1={-9.8} x2={3.2} y2={-9.8} stroke="rgba(255,255,255,0.75)" strokeWidth={0.55} />
                <line x1={-3.2} y1={9.8} x2={3.2} y2={9.8} stroke="rgba(255,255,255,0.75)" strokeWidth={0.55} />

                {/* Cardinal Orientation Labels */}
                <text x={0} y={-58.5} textAnchor="middle" fontSize={4.2} fontWeight={700} fill="rgba(248,250,252,0.72)">
                  BATTER / WK
                </text>
                <text x={0} y={62} textAnchor="middle" fontSize={4.2} fontWeight={700} fill="rgba(248,250,252,0.72)">
                  BOWLER
                </text>
                <text x={-62} y={1.5} textAnchor="start" fontSize={4.2} fontWeight={700} fill="rgba(248,250,252,0.72)">
                  LEG
                </text>
                <text x={62} y={1.5} textAnchor="end" fontSize={4.2} fontWeight={700} fill="rgba(248,250,252,0.72)">
                  OFF
                </text>

                {/* Optional Fielder Intercept Coverage Rings */}
                {showCoverage &&
                  outfielders.map((f) => {
                    const selected = fieldingControl.selectedFielderId === f.id;
                    return (
                      <circle
                        key={`cov-${f.id}`}
                        cx={f.homePos.x}
                        cy={-f.homePos.z}
                        r={9.5}
                        fill={selected ? 'rgba(56,189,248,0.14)' : 'rgba(255,255,255,0.06)'}
                        stroke={selected ? 'rgba(56,189,248,0.5)' : 'rgba(255,255,255,0.14)'}
                        strokeWidth={0.5}
                        className="pointer-events-none"
                      />
                    );
                  })}

                {/* Fielder Markers */}
                {fielders.map((f) => {
                  const sx = f.homePos.x;
                  const sy = -f.homePos.z;
                  const selected = fieldingControl.selectedFielderId === f.id;
                  const outside = Math.hypot(f.homePos.x, f.homePos.z) > 28.5;
                  const fill =
                    f.role === 'keeper'
                      ? '#fbbf24'
                      : f.role === 'bowler'
                        ? '#f87171'
                        : selected
                          ? '#38bdf8'
                          : outside
                            ? '#f1f5f9'
                            : '#34d399';

                  return (
                    <g
                      key={f.id}
                      data-testid={`radar-dot-${f.id}`}
                      className={f.role === 'fielder' ? 'cursor-grab active:cursor-grabbing' : ''}
                    >
                      {selected && (
                        <circle
                          cx={sx}
                          cy={sy}
                          r={6.4}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={1.1}
                        />
                      )}
                      <circle
                        cx={sx}
                        cy={sy}
                        r={f.role === 'fielder' ? (selected ? 3.9 : 3.2) : 2.7}
                        fill={fill}
                        stroke="#07130d"
                        strokeWidth={0.9}
                      />
                      {f.role !== 'fielder' && (
                        <text
                          x={sx}
                          y={sy - 4.2}
                          textAnchor="middle"
                          fontSize={3.6}
                          fontWeight={700}
                          fill={f.role === 'keeper' ? '#fde68a' : '#fecaca'}
                        >
                          {f.role === 'keeper' ? 'WK' : 'BWL'}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Highlight selected fielder zone label safely inside boundary */}
                {selectedFielder && (
                  <text
                    x={Math.max(-46, Math.min(46, selectedFielder.homePos.x))}
                    y={
                      -selectedFielder.homePos.z < -48
                        ? -selectedFielder.homePos.z + 9
                        : -selectedFielder.homePos.z - 6.5
                    }
                    textAnchor="middle"
                    fontSize={4.3}
                    fontWeight={800}
                    fill="#7dd3fc"
                    stroke="#06140e"
                    strokeWidth={0.9}
                    paintOrder="stroke"
                    className="pointer-events-none"
                  >
                    {selectedFielder.name}
                  </text>
                )}
              </svg>
            </div>

            {/* Under-Radar Active Info & Coverage Toggle */}
            <div className="w-full max-w-[300px] bg-[#0e2419] border border-white/10 rounded-lg p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-white truncate" data-testid="radar-selected-summary">
                    {selectedFielder
                      ? `${selectedFielder.playerName ?? selectedFielder.name} · ${selectedFielder.name}`
                      : 'Select any fielder dot'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Drag dots or click grass to reposition
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="radar-coverage-toggle"
                  onClick={() => setShowCoverage((v) => !v)}
                  aria-pressed={showCoverage}
                  className={`flex items-center gap-1 px-2.5 py-2 rounded-lg border text-[11px] font-semibold shrink-0 cursor-pointer ${
                    showCoverage
                      ? 'bg-sky-400/20 border-sky-400/60 text-sky-200'
                      : 'bg-white/5 border-white/15 text-slate-300'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Coverage</span>
                </button>
              </div>

              {/* Color Legend */}
              <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1.5 border-t border-white/10">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#34d399] inline-block" /> Inside Ring
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f1f5f9] inline-block" /> Deep
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8] inline-block" /> Selected
                </span>
              </div>
            </div>
          </div>

          {/* Right: Mode Tabs + Given Maps / Manual Controls */}
          <div className="flex flex-col gap-3 min-w-0">
            {/* Mode Tabs + Throw Target End */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="radar-tab-maps"
                  onClick={() => setActiveTab('maps')}
                  className={`flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg text-xs font-bold uppercase tracking-wide cursor-pointer transition-colors ${
                    activeTab === 'maps'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <MapIcon className="w-4 h-4" />
                  <span>Given Maps (10)</span>
                </button>
                <button
                  type="button"
                  data-testid="radar-tab-manual"
                  onClick={() => setActiveTab('manual')}
                  className={`flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg text-xs font-bold uppercase tracking-wide cursor-pointer transition-colors ${
                    activeTab === 'manual'
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <Compass className="w-4 h-4" />
                  <span>Manual Setup</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-400 font-semibold">Throw End:</span>
                <button
                  type="button"
                  data-testid="radar-throw-batter"
                  onClick={() => onThrowToEnd('batter')}
                  className={`min-h-[40px] px-2.5 rounded-lg border font-bold cursor-pointer ${
                    fieldingControl.throwTargetEnd === 'batter'
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-white/5 border-white/15 text-slate-200 hover:border-white/30'
                  }`}
                >
                  Batter (WK)
                </button>
                <button
                  type="button"
                  data-testid="radar-throw-bowler"
                  onClick={() => onThrowToEnd('bowler')}
                  className={`min-h-[40px] px-2.5 rounded-lg border font-bold cursor-pointer ${
                    fieldingControl.throwTargetEnd === 'bowler'
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-white/5 border-white/15 text-slate-200 hover:border-white/30'
                  }`}
                >
                  Bowler
                </button>
              </div>
            </div>

            {activeTab === 'maps' ? (
              <div className="space-y-3" data-testid="radar-maps-view">
                {/* Category Filter Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      data-testid={`radar-cat-${cat.id}`}
                      onClick={() => setCategory(cat.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        category === cat.id
                          ? 'bg-emerald-400 text-slate-950 font-bold'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Preset Map Cards with Live Mini-SVG Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {visiblePresets.map((preset) => {
                    const isActive = fieldingControl.preset === preset.id;
                    const layout = FIELD_PRESET_LAYOUTS[preset.id];
                    const clampedByPP =
                      fieldingControl.powerplayActive &&
                      (preset.id === 'defensive' || preset.id === 'death');

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`field-map-card-${preset.id}`}
                        onClick={() => onSetFieldPreset(preset.id)}
                        className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-amber-500/15 border-amber-400'
                            : 'bg-[#0e2419] border-white/10 hover:border-white/35'
                        }`}
                      >
                        {/* Mini Field Map SVG */}
                        <svg
                          viewBox="-70 -70 140 140"
                          className="w-14 h-14 rounded-full bg-[#134227] border border-white/25 shrink-0"
                          aria-hidden="true"
                        >
                          <circle cx={0} cy={0} r={65} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={1.6} />
                          <circle cx={0} cy={0} r={28.5} fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth={1.2} strokeDasharray="3 2" />
                          <rect x={-2.5} y={-11} width={5} height={22} fill="#c4a97d" rx={0.8} />
                          {layout.map((pt) => (
                            <circle
                              key={pt.id}
                              cx={pt.x}
                              cy={-pt.z}
                              r={pt.role === 'fielder' ? 3.5 : 2.8}
                              fill={
                                pt.role === 'keeper'
                                  ? '#fbbf24'
                                  : pt.role === 'bowler'
                                    ? '#f87171'
                                    : Math.hypot(pt.x, pt.z) > 28.5
                                      ? '#f1f5f9'
                                      : '#34d399'
                              }
                            />
                          ))}
                        </svg>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-bold text-white truncate">
                              {preset.label}
                            </span>
                            <span className="text-[11px] font-mono-tabular text-slate-300 shrink-0">
                              {clampedByPP ? 'PP Ring' : `${preset.outsideCount} out`}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                            {preset.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3" data-testid="radar-manual-view">
                {/* Tactical Manual Actions & Custom Slots */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="radar-mirror-btn"
                      onClick={onMirrorField}
                      className="flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5 text-sky-300" />
                      <span>Mirror Off / Leg</span>
                    </button>
                    <button
                      type="button"
                      data-testid="radar-reset-btn"
                      onClick={() => onSetFieldPreset(lastPreset)}
                      className="flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                      <span>Reset Map</span>
                    </button>
                  </div>

                  {/* Save / Load Custom Setup Slots */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([1, 2] as const).map((slot) => {
                      const hasSaved = savedSlots.some((s) => s.slot === slot);
                      return (
                        <div
                          key={slot}
                          className="flex items-center rounded-lg border border-white/15 bg-[#0e2419] overflow-hidden"
                        >
                          <button
                            type="button"
                            data-testid={`radar-save-slot-${slot}`}
                            onClick={() => handleSaveSlot(slot)}
                            className="flex items-center gap-1 min-h-[36px] px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-white/10 cursor-pointer"
                            title={`Save current custom field to Slot ${slot}`}
                          >
                            <Save className="w-3 h-3" />
                            <span>Save {slot}</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`radar-load-slot-${slot}`}
                            disabled={!hasSaved}
                            onClick={() => handleLoadSlot(slot)}
                            className="min-h-[36px] px-2.5 border-l border-white/10 text-[11px] font-semibold text-emerald-300 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            title={hasSaved ? `Load saved Slot ${slot}` : `Slot ${slot} empty`}
                          >
                            Load {slot}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 9 Outfielders Roster Selection */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    1. Select Fielder (9 Outfielders)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {outfielders.map((f) => {
                      const isSel = selectedFielder?.id === f.id;
                      const outside = Math.hypot(f.homePos.x, f.homePos.z) > 28.5;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          data-testid={`radar-fielder-row-${f.id}`}
                          onClick={() => onSelectFielder(f.id)}
                          className={`flex items-center justify-between gap-2 min-h-[42px] px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-sky-400/15 border-sky-400'
                              : 'bg-[#0e2419] border-white/10 hover:border-white/30'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {f.playerName ?? f.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {f.name}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-mono-tabular font-bold shrink-0 ${
                              outside ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            {outside ? 'OUT' : 'IN'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Orthodox Cricket Spots */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    2. Snap Selected Fielder to Cricket Zone
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {COMMON_FIELDING_SPOTS.map((spot) => {
                      const isNearSpot =
                        selectedFielder &&
                        Math.hypot(selectedFielder.homePos.x - spot.x, selectedFielder.homePos.z - spot.z) < 2.2;
                      return (
                        <button
                          key={spot.id}
                          type="button"
                          data-testid={`radar-spot-${spot.id}`}
                          onClick={() => handleMoveToSpot(spot.x, spot.z)}
                          className={`min-h-[36px] px-2 py-1 rounded-lg border text-[11px] font-semibold truncate cursor-pointer transition-colors ${
                            isNearSpot
                              ? 'bg-sky-400 text-slate-950 border-sky-300 font-bold'
                              : 'bg-[#0e2419] border-white/10 text-slate-200 hover:border-sky-400/60'
                          }`}
                          title={spot.label}
                        >
                          {spot.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
