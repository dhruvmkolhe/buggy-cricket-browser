import React, { useState } from 'react';
import { Keyboard, RotateCcw, Sliders, Wrench, X } from 'lucide-react';
import { DEFAULT_CUSTOM_RULES, DEFAULT_GAMEPLAY_SETTINGS } from '../game/cricketSystems';
import type {
  CommentaryLanguage,
  CustomMatchRules,
  DifficultyLevel,
  GameplaySettings,
  PitchPreference,
  TimeOfDayOverride,
} from '../game/types';

interface SettingsModalProps {
  settings: GameplaySettings;
  customRules: CustomMatchRules;
  onUpdateSettings: (next: GameplaySettings) => void;
  onUpdateCustomRules: (next: CustomMatchRules) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  customRules,
  onUpdateSettings,
  onUpdateCustomRules,
  onClose,
}) => {
  const [tab, setTab] = useState<'gameplay' | 'controls' | 'rules'>('gameplay');
  const [listeningKey, setListeningKey] = useState<keyof GameplaySettings['keyBindings'] | null>(null);

  const patchSettings = (partial: Partial<GameplaySettings>) => {
    onUpdateSettings({ ...settings, ...partial });
  };

  const patchRules = (partial: Partial<CustomMatchRules>) => {
    onUpdateCustomRules({ ...customRules, ...partial });
  };

  const handleCaptureKey = (
    field: keyof GameplaySettings['keyBindings'],
    e: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    e.preventDefault();
    if (e.key === 'Escape') {
      e.stopPropagation();
      setListeningKey(null);
      return;
    }
    const captured = e.key === ' ' ? ' ' : e.key.toLowerCase();
    onUpdateSettings({
      ...settings,
      keyBindings: {
        ...settings.keyBindings,
        [field]: captured,
      },
    });
    setListeningKey(null);
  };

  const formatKeyLabel = (val: string) => (val === ' ' ? 'Space' : val.toUpperCase());

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Custom Rules"
      data-testid="settings-modal"
    >
      <div className="w-full max-w-2xl bg-[#0b1d15] border border-white/15 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#08130e] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white uppercase tracking-wide leading-none">
                Settings &amp; Match Rules
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Difficulty, camera/lighting, commentary language, keybindings &amp; custom laws
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-black/30 border-b border-white/10 flex items-center gap-2">
          {[
            { id: 'gameplay' as const, label: 'Gameplay & Visuals', icon: Sliders },
            { id: 'controls' as const, label: 'Controls & Keys', icon: Keyboard },
            { id: 'rules' as const, label: 'Custom Match Rules', icon: Wrench },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                  tab === item.id
                    ? 'bg-amber-500 border-amber-400 text-slate-950'
                    : 'bg-white/5 border-white/15 text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'gameplay' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="set-diff" className="block text-xs text-slate-300 mb-1">
                    AI Difficulty Level
                  </label>
                  <select
                    id="set-diff"
                    value={settings.difficultyLevel}
                    onChange={(e) => patchSettings({ difficultyLevel: e.target.value as DifficultyLevel })}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-3 py-2 text-xs text-white cursor-pointer"
                  >
                    <option value="adaptive">Adaptive DDA (Auto-Tunes)</option>
                    <option value="beginner">Beginner AI</option>
                    <option value="intermediate">Intermediate AI</option>
                    <option value="expert">Expert Pro AI</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="set-pitch" className="block text-xs text-slate-300 mb-1">
                    Pitch Surface Preference
                  </label>
                  <select
                    id="set-pitch"
                    value={settings.pitchPreference}
                    onChange={(e) => patchSettings({ pitchPreference: e.target.value as PitchPreference })}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-3 py-2 text-xs text-white cursor-pointer"
                  >
                    <option value="dynamic">Dynamic Evolution</option>
                    <option value="green_top">Green Seamer (Swing/Seam)</option>
                    <option value="flat">Flat Batting Track</option>
                    <option value="dusty">Dusty Turner (Spin Grip)</option>
                    <option value="cracked">Day 5 Cracked (Variable Bounce)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="set-tod" className="block text-xs text-slate-300 mb-1">
                    Lighting / Time of Day
                  </label>
                  <select
                    id="set-tod"
                    value={settings.timeOfDayOverride}
                    onChange={(e) => patchSettings({ timeOfDayOverride: e.target.value as TimeOfDayOverride })}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-3 py-2 text-xs text-white cursor-pointer"
                  >
                    <option value="stadium_default">Stadium Default</option>
                    <option value="day">Bright Afternoon Day</option>
                    <option value="golden">Golden Hour Twilight</option>
                    <option value="dusk">Dusk Floodlights Transition</option>
                    <option value="night">Night Floodlit Arena</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="set-lang" className="block text-xs text-slate-300 mb-1">
                    Commentary Language
                  </label>
                  <select
                    id="set-lang"
                    value={settings.commentaryLanguage}
                    onChange={(e) => patchSettings({ commentaryLanguage: e.target.value as CommentaryLanguage })}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-3 py-2 text-xs text-white cursor-pointer"
                  >
                    <option value="en">English (Broadcast)</option>
                    <option value="hi">Hindi (हिन्दी कमेंट्री)</option>
                    <option value="es">Spanish (Español)</option>
                  </select>
                </div>
              </div>

              <div className="bg-black/35 border border-white/10 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">Batting Swing Meter</div>
                    <div className="text-[11px] text-slate-400">Timing-only vs Timing + Power oscillation meter</div>
                  </div>
                  <select
                    aria-label="Batting Swing Meter"
                    value={settings.battingControlMode}
                    onChange={(e) =>
                      patchSettings({ battingControlMode: e.target.value as 'timing' | 'timing_power' })
                    }
                    className="bg-[#0b2419] border border-emerald-400/25 rounded px-2.5 py-1 text-xs text-white cursor-pointer"
                  >
                    <option value="timing">Timing Bar</option>
                    <option value="timing_power">Timing + Power Meter</option>
                  </select>
                </div>

                {[
                  {
                    key: 'commentaryEnabled' as const,
                    label: 'Spoken Voice Commentary',
                    desc: 'Live ball-by-ball broadcast commentary audio (Web Speech)',
                  },
                  {
                    key: 'manualShotSelection' as const,
                    label: 'Manual Shot Style Lock',
                    desc: 'Force exact chosen shot (Cover, Pull, Helicopter, Sweep) over Auto Adapt',
                  },
                  {
                    key: 'manualRunning' as const,
                    label: 'Manual Running Between Wickets',
                    desc: 'Call singles/doubles manually with [E] & risk direct-hit run outs',
                  },
                  {
                    key: 'manualFielding' as const,
                    label: 'Manual Fielding Control',
                    desc: 'Select fielders, trigger diving stops [Q] & choose throw end',
                  },
                  {
                    key: 'showTrajectoryPreview' as const,
                    label: 'Bowling Trajectory Prediction Arc',
                    desc: 'Preview projected seam, swing & bounce path before delivery',
                  },
                ].map((toggle) => (
                  <div key={toggle.key} className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <div>
                      <div className="text-xs font-semibold text-white">{toggle.label}</div>
                      <div className="text-[11px] text-slate-400">{toggle.desc}</div>
                    </div>
                    <button
                      type="button"
                      aria-pressed={settings[toggle.key]}
                      onClick={() => patchSettings({ [toggle.key]: !settings[toggle.key] })}
                      className={`px-3 py-1 rounded border text-xs font-bold cursor-pointer ${
                        settings[toggle.key]
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-white/5 border-white/15 text-slate-300'
                      }`}
                    >
                      {settings[toggle.key] ? 'On' : 'Off'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-3">
              <div className="bg-black/35 border border-white/10 rounded-lg p-3.5 space-y-2">
                {(
                  [
                    ['aimLeft', 'Aim Left / Adjust Off-Side'],
                    ['aimRight', 'Aim Right / Adjust Leg-Side'],
                    ['swing', 'Play Shot / Bowl Delivery'],
                    ['loft', 'Toggle Lofted Shot'],
                    ['footwork', 'Toggle Front / Back Footwork'],
                    ['runCall', 'Call Manual Run Between Wickets'],
                    ['dive', 'Trigger Fielder Dive Stop'],
                  ] as Array<[keyof GameplaySettings['keyBindings'], string]>
                ).map(([field, label]) => (
                  <div key={field} className="flex items-center justify-between py-1.5 border-b border-white/10 last:border-b-0">
                    <span className="text-xs text-slate-200">{label}</span>
                    <button
                      type="button"
                      onClick={() => setListeningKey(field)}
                      onKeyDown={(e) => {
                        if (listeningKey === field) handleCaptureKey(field, e);
                      }}
                      className={`min-w-[90px] px-3 py-1 rounded border font-mono-tabular text-xs font-bold cursor-pointer ${
                        listeningKey === field
                          ? 'bg-amber-500 border-amber-400 text-slate-950'
                          : 'bg-black/50 border-white/15 text-sky-300 hover:border-sky-400'
                      }`}
                    >
                      {listeningKey === field ? 'Press Key…' : formatKeyLabel(settings.keyBindings[field])}
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings(DEFAULT_GAMEPLAY_SETTINGS)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Controls &amp; Defaults</span>
              </button>
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="rule-overs" className="block text-xs text-slate-300 mb-1">
                    Custom Overs (1–50)
                  </label>
                  <input
                    id="rule-overs"
                    type="number"
                    min={1}
                    max={50}
                    value={customRules.oversLimit}
                    onChange={(e) =>
                      patchRules({ oversLimit: Math.max(1, Math.min(50, Number(e.target.value) || 5)) })
                    }
                    className="w-full bg-black/50 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rule-wkts" className="block text-xs text-slate-300 mb-1">
                    Wickets Limit (1–10)
                  </label>
                  <input
                    id="rule-wkts"
                    type="number"
                    min={1}
                    max={10}
                    value={customRules.wicketsLimit}
                    onChange={(e) =>
                      patchRules({ wicketsLimit: Math.max(1, Math.min(10, Number(e.target.value) || 10)) })
                    }
                    className="w-full bg-black/50 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rule-pp" className="block text-xs text-slate-300 mb-1">
                    Powerplay Overs
                  </label>
                  <input
                    id="rule-pp"
                    type="number"
                    min={0}
                    max={15}
                    value={customRules.powerplayOvers}
                    onChange={(e) =>
                      patchRules({ powerplayOvers: Math.max(0, Math.min(15, Number(e.target.value) || 0)) })
                    }
                    className="w-full bg-black/50 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono-tabular"
                  />
                </div>
              </div>

              <div className="bg-black/35 border border-white/10 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 font-semibold">Wide &amp; No-Ball Strictness</span>
                  <select
                    aria-label="Wide and No-Ball Strictness"
                    value={customRules.wideNoBallStrictness}
                    onChange={(e) =>
                      patchRules({
                        wideNoBallStrictness: e.target.value as 'lenient' | 'standard' | 'strict',
                      })
                    }
                    className="bg-[#0b2419] border border-emerald-400/25 rounded px-2.5 py-1 text-xs text-white cursor-pointer"
                  >
                    <option value="lenient">Lenient Club Rules</option>
                    <option value="standard">ICC Standard</option>
                    <option value="strict">Strict White-Ball</option>
                  </select>
                </div>

                {[
                  ['dlsEnabled', 'Enable DLS Rain Target Adjustments'],
                  ['dewEnabled', 'Enable Evening Dew Grip Factor'],
                  ['ballWearEnabled', 'Enable Ball Wear & Reverse Swing'],
                ].map(([key, label]) => {
                  const k = key as 'dlsEnabled' | 'dewEnabled' | 'ballWearEnabled';
                  return (
                    <div key={k} className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                      <span className="text-slate-200">{label}</span>
                      <button
                        type="button"
                        aria-pressed={customRules[k]}
                        onClick={() => patchRules({ [k]: !customRules[k] })}
                        className={`px-3 py-1 rounded border font-bold cursor-pointer ${
                          customRules[k]
                            ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                            : 'bg-white/5 border-white/15 text-slate-300'
                        }`}
                      >
                        {customRules[k] ? 'On' : 'Off'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onUpdateCustomRules(DEFAULT_CUSTOM_RULES)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Custom Rules</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
