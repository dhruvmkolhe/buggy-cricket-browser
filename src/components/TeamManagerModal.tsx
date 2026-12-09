import React, { useState } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowUp, Crown, Gavel, HeartPulse, Palette, Shield, Users, X } from 'lucide-react';
import {
  AUCTION_PLAYER_POOL,
  createDefaultTeamCustomization,
  saveTeamCustomizations,
} from '../game/cricketSystems';
import { TEAMS } from '../game/rules';
import type { CustomSquadSlot, TeamCustomizationData } from '../game/types';

interface TeamManagerModalProps {
  customizations: Record<string, TeamCustomizationData>;
  onSave: (nextMap: Record<string, TeamCustomizationData>) => void;
  onClose: () => void;
}

const AUCTION_FEE_K = 450;

export const TeamManagerModal: React.FC<TeamManagerModalProps> = ({
  customizations,
  onSave,
  onClose,
}) => {
  const [selectedTeamId, setSelectedTeamId] = useState(TEAMS[0].id);
  const [draftMap, setDraftMap] = useState<Record<string, TeamCustomizationData>>(() => ({
    ...customizations,
  }));
  const [activeTab, setActiveTab] = useState<'squad' | 'auction' | 'kit'>('squad');
  const [swapTargetXiIdx, setSwapTargetXiIdx] = useState<number>(10);

  const currentTeam: TeamCustomizationData =
    draftMap[selectedTeamId] ?? createDefaultTeamCustomization(selectedTeamId);

  const patchTeam = (updater: (prev: TeamCustomizationData) => TeamCustomizationData) => {
    const base = draftMap[selectedTeamId] ?? createDefaultTeamCustomization(selectedTeamId);
    const updated = updater(base);
    const nextMap = { ...draftMap, [selectedTeamId]: updated };
    setDraftMap(nextMap);
    saveTeamCustomizations(nextMap);
    onSave(nextMap);
  };

  const handleSwapSub = (subIdx: number) => {
    patchTeam((t) => {
      const nextXi = [...t.playingXI];
      const nextSubs = [...t.substitutes];
      const xiPlayer = nextXi[swapTargetXiIdx];
      const subPlayer = nextSubs[subIdx];
      if (!xiPlayer || !subPlayer) return t;
      nextXi[swapTargetXiIdx] = subPlayer;
      nextSubs[subIdx] = xiPlayer;
      return { ...t, playingXI: nextXi, substitutes: nextSubs };
    });
  };

  const handleSignAuctionPlayer = (player: CustomSquadSlot) => {
    if (currentTeam.budgetK < AUCTION_FEE_K) return;
    if (currentTeam.playingXI.some((p) => p.name === player.name)) return;
    patchTeam((t) => {
      const nextXi = [...t.playingXI];
      const replaced = nextXi[swapTargetXiIdx];
      nextXi[swapTargetXiIdx] = { ...player };
      const nextSubs = replaced ? [replaced, ...t.substitutes].slice(0, 5) : t.substitutes;
      return {
        ...t,
        budgetK: t.budgetK - AUCTION_FEE_K,
        playingXI: nextXi,
        substitutes: nextSubs,
      };
    });
  };

  const handleMoveSlot = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= currentTeam.playingXI.length) return;
    patchTeam((t) => {
      const nextXi = [...t.playingXI];
      const temp = nextXi[idx];
      nextXi[idx] = nextXi[nextIdx];
      nextXi[nextIdx] = temp;
      const remapIdx = (v: number) => (v === idx ? nextIdx : v === nextIdx ? idx : v);
      return {
        ...t,
        playingXI: nextXi,
        captainSlot: remapIdx(t.captainSlot),
        keeperSlot: remapIdx(t.keeperSlot),
      };
    });
    if (swapTargetXiIdx === idx) setSwapTargetXiIdx(nextIdx);
    else if (swapTargetXiIdx === nextIdx) setSwapTargetXiIdx(idx);
  };

  const handleRenamePlayer = (idx: number, newName: string) => {
    patchTeam((t) => {
      const nextXi = t.playingXI.map((p, i) => (i === idx ? { ...p, name: newName } : p));
      return { ...t, playingXI: nextXi };
    });
  };

  const handleToggleBowlingRotation = (idx: number) => {
    patchTeam((t) => {
      const nextXi = t.playingXI.map((p, i) =>
        i === idx ? { ...p, inBowlingRotation: !p.inBowlingRotation } : p,
      );
      return { ...t, playingXI: nextXi };
    });
  };

  const handleSquadRecovery = () => {
    patchTeam((t) => ({
      ...t,
      playingXI: t.playingXI.map((p) => ({
        ...p,
        fitness: Math.min(100, (p.fitness ?? 90) + 6),
        form: Math.min(100, (p.form ?? 80) + 4),
      })),
    }));
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Team Management and Auction"
      data-testid="team-manager-modal"
    >
      <div className="w-full max-w-3xl bg-[#0b1d15] border border-white/15 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#08130e] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white uppercase tracking-wide leading-none">
                Team &amp; Squad Manager
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Customize Playing XI, Captain, Wicketkeeper, Kits &amp; Transfer Auctions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Team Manager"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-black/30 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="tm-team-select" className="text-xs text-slate-300 font-semibold">
              Franchise / Nation:
            </label>
            <select
              id="tm-team-select"
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              className="bg-[#0b2419] border border-emerald-400/25 rounded-lg px-2.5 py-1.5 text-xs text-white cursor-pointer"
            >
              {TEAMS.map((t) => (
                <option key={t.id} value={t.id}>
                  {draftMap[t.id]?.name ?? t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: 'squad' as const, label: 'Playing XI', icon: Users },
              { id: 'auction' as const, label: `Auction ($${currentTeam.budgetK}K)`, icon: Gavel },
              { id: 'kit' as const, label: 'Kit & Branding', icon: Palette },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                    activeTab === tab.id
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {activeTab === 'squad' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300 uppercase">
                  <span>Playing XI (Click slot to target swap)</span>
                  <span className="font-mono-tabular text-amber-300">
                    C: #{currentTeam.captainSlot + 1} · WK: #{currentTeam.keeperSlot + 1}
                  </span>
                </div>
                <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
                  {currentTeam.playingXI.map((player, idx) => {
                    const isSwapTarget = swapTargetXiIdx === idx;
                    const isCapt = currentTeam.captainSlot === idx;
                    const isWk = currentTeam.keeperSlot === idx;
                    const inBowlRot = Boolean(player.inBowlingRotation);
                    return (
                      <div
                        key={`xi-slot-${idx}`}
                        onClick={() => setSwapTargetXiIdx(idx)}
                        className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                          isSwapTarget
                            ? 'bg-amber-500/15 border-amber-400/60'
                            : 'bg-black/35 border-white/10 hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span className="font-mono-tabular text-slate-400 w-5 shrink-0">{idx + 1}.</span>
                          <input
                            type="text"
                            maxLength={24}
                            aria-label={`Edit player ${idx + 1} name`}
                            value={player.name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleRenamePlayer(idx, e.target.value)}
                            className="bg-black/40 border border-white/10 focus:border-amber-400 rounded px-1.5 py-0.5 font-semibold text-white min-w-[110px] w-full max-w-[165px]"
                          />
                          <span className="text-[10px] text-slate-400 hidden sm:inline shrink-0">{player.role}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 font-mono-tabular text-[10px]">
                          <span className="text-amber-300">B:{player.battingRating}</span>
                          <span className="text-sky-300">W:{player.bowlingRating}</span>
                          <span className="text-emerald-300 hidden md:inline">F:{player.fitness ?? 94}</span>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveSlot(idx, -1);
                            }}
                            aria-label={`Move ${player.name} up batting order`}
                            className="p-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-slate-300 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === currentTeam.playingXI.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveSlot(idx, 1);
                            }}
                            aria-label={`Move ${player.name} down batting order`}
                            className="p-1 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-slate-300 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleBowlingRotation(idx);
                            }}
                            title="Include in Bowling Rotation"
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                              inBowlRot
                                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                                : 'bg-white/5 border-white/15 text-slate-400'
                            }`}
                          >
                            ROT
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              patchTeam((t) => ({ ...t, captainSlot: idx }));
                            }}
                            title="Assign Captain"
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                              isCapt
                                ? 'bg-amber-500 border-amber-400 text-slate-950'
                                : 'bg-white/5 border-white/15 text-slate-400'
                            }`}
                          >
                            <Crown className="w-2.5 h-2.5 inline" /> C
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              patchTeam((t) => ({ ...t, keeperSlot: idx }));
                            }}
                            title="Assign Wicketkeeper"
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                              isWk
                                ? 'bg-sky-400 border-sky-300 text-slate-950'
                                : 'bg-white/5 border-white/15 text-slate-400'
                            }`}
                          >
                            <Shield className="w-2.5 h-2.5 inline" /> WK
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="bg-black/35 border border-white/10 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-300 uppercase">
                    <span>Squad Fitness &amp; Form</span>
                    <HeartPulse className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono-tabular">
                    {currentTeam.playingXI[swapTargetXiIdx]?.name}: Fit{' '}
                    {currentTeam.playingXI[swapTargetXiIdx]?.fitness ?? 94}% · Form{' '}
                    {currentTeam.playingXI[swapTargetXiIdx]?.form ?? 82}%
                  </div>
                  <button
                    type="button"
                    onClick={handleSquadRecovery}
                    className="w-full py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer"
                  >
                    Run Squad Recovery &amp; Rehab
                  </button>
                </div>

                <div className="text-xs font-bold text-slate-300 uppercase">
                  Bench Substitutes
                </div>
                <p className="text-[11px] text-slate-400">
                  Swapping into slot #{swapTargetXiIdx + 1} ({currentTeam.playingXI[swapTargetXiIdx]?.name})
                </p>
                <div className="space-y-1.5">
                  {currentTeam.substitutes.map((sub, sIdx) => (
                    <div
                      key={`${sub.name}-${sIdx}`}
                      className="bg-black/35 border border-white/10 rounded-lg p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">{sub.name}</span>
                        <span className="text-[10px] text-slate-400">{sub.role}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-300">
                        <span>BAT {sub.battingRating} · BWL {sub.bowlingRating}</span>
                        <button
                          type="button"
                          onClick={() => handleSwapSub(sIdx)}
                          className="px-2 py-1 rounded bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3 inline mr-1" />
                          Swap In
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'auction' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-black/35 border border-white/10 rounded-lg p-3 text-xs">
                <span className="text-slate-300">
                  Signing replaces XI slot #{swapTargetXiIdx + 1} ({currentTeam.playingXI[swapTargetXiIdx]?.name})
                </span>
                <span className="font-mono-tabular font-bold text-emerald-300">
                  Remaining Purse: ${currentTeam.budgetK}K
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {AUCTION_PLAYER_POOL.map((star) => {
                  const alreadyOwned = currentTeam.playingXI.some((p) => p.name === star.name);
                  const affordable = currentTeam.budgetK >= AUCTION_FEE_K;
                  return (
                    <div
                      key={star.name}
                      className="bg-black/35 border border-white/10 rounded-lg p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-sm font-bold text-white">{star.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono-tabular">
                          {star.role} · BAT {star.battingRating} · BWL {star.bowlingRating}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyOwned || !affordable}
                        onClick={() => handleSignAuctionPlayer(star)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold uppercase cursor-pointer shrink-0"
                      >
                        {alreadyOwned ? 'Signed' : `Sign $${AUCTION_FEE_K}K`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'kit' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-black/35 border border-white/10 rounded-lg p-4">
              <div>
                <label htmlFor="tm-name" className="block text-xs text-slate-300 mb-1">
                  Team Name
                </label>
                <input
                  id="tm-name"
                  type="text"
                  maxLength={24}
                  value={currentTeam.name}
                  onChange={(e) => patchTeam((t) => ({ ...t, name: e.target.value }))}
                  className="w-full bg-black/50 border border-white/15 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="tm-short" className="block text-xs text-slate-300 mb-1">
                  Broadcast Code (3–4 letters)
                </label>
                <input
                  id="tm-short"
                  type="text"
                  maxLength={4}
                  value={currentTeam.shortName}
                  onChange={(e) =>
                    patchTeam((t) => ({ ...t, shortName: e.target.value.toUpperCase() }))
                  }
                  className="w-full bg-black/50 border border-white/15 rounded-lg px-3 py-2 text-sm text-white uppercase font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="tm-primary" className="block text-xs text-slate-300 mb-1">
                  Primary Jersey Color
                </label>
                <input
                  id="tm-primary"
                  type="color"
                  value={currentTeam.primaryColor}
                  onChange={(e) => patchTeam((t) => ({ ...t, primaryColor: e.target.value }))}
                  className="w-full h-10 bg-black/50 border border-white/15 rounded-lg p-1 cursor-pointer"
                />
              </div>
              <div>
                <label htmlFor="tm-helmet" className="block text-xs text-slate-300 mb-1">
                  Helmet &amp; Cap Color
                </label>
                <input
                  id="tm-helmet"
                  type="color"
                  value={currentTeam.helmetColor}
                  onChange={(e) => patchTeam((t) => ({ ...t, helmetColor: e.target.value }))}
                  className="w-full h-10 bg-black/50 border border-white/15 rounded-lg p-1 cursor-pointer"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="block text-xs text-slate-300 mb-1">Team Crest Emblem</span>
                <div className="grid grid-cols-4 gap-2">
                  {(['shield', 'crest', 'crown', 'star'] as const).map((emblem) => (
                    <button
                      key={emblem}
                      type="button"
                      onClick={() => patchTeam((t) => ({ ...t, logoStyle: emblem }))}
                      className={`py-2 rounded-lg border text-xs font-bold uppercase cursor-pointer ${
                        currentTeam.logoStyle === emblem
                          ? 'bg-amber-500 border-amber-400 text-slate-950'
                          : 'bg-black/40 border-white/15 text-slate-300'
                      }`}
                    >
                      {emblem}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
