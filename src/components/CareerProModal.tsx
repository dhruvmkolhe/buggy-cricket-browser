import React, { useState } from 'react';
import { Award, Dumbbell, HeartPulse, Play, RotateCcw, Shield, Trophy, UserPlus, X } from 'lucide-react';
import { TEAMS } from '../game/rules';
import {
  createDefaultCareerPro,
  saveCareerPro,
  trainCareerPro,
} from '../game/cricketSystems';
import type { CareerProState } from '../game/types';

interface CareerProModalProps {
  careerPro: CareerProState;
  onUpdate: (next: CareerProState) => void;
  onStartCareerMatch: (teamId: string) => void;
  onClose: () => void;
}

const BOWLING_STYLES: CareerProState['bowlingStyle'][] = [
  'Right-arm Fast',
  'Left-arm Fast',
  'Right-arm Medium',
  'Left-arm Swing',
  'Off-Spin',
  'Leg-Spin',
];

const NATIONALITIES = ['India', 'Australia', 'England', 'Pakistan', 'South Africa', 'New Zealand', 'West Indies', 'Sri Lanka'];

export const CareerProModal: React.FC<CareerProModalProps> = ({
  careerPro,
  onUpdate,
  onStartCareerMatch,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState(careerPro.name);
  const [nationality, setNationality] = useState(careerPro.nationality);
  const [battingHand, setBattingHand] = useState<'RHB' | 'LHB'>(careerPro.battingHand);
  const [bowlingStyle, setBowlingStyle] = useState(careerPro.bowlingStyle);
  const [contractTeamId, setContractTeamId] = useState(careerPro.contractTeamId);

  const commitPro = (next: CareerProState) => {
    saveCareerPro(next);
    onUpdate(next);
  };

  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim() || 'Aarav Sharma';
    const next: CareerProState = {
      ...careerPro,
      created: true,
      retired: false,
      name: cleanName,
      nationality,
      battingHand,
      bowlingStyle,
      contractTeamId,
    };
    commitPro(next);
  };

  const handleTrain = (drill: 'batting' | 'bowling' | 'fielding' | 'fitness') => {
    const next = trainCareerPro(careerPro, drill);
    commitPro(next);
  };

  const handleRetire = () => {
    commitPro({ ...careerPro, retired: true });
  };

  const handleResetCareer = () => {
    const fresh = createDefaultCareerPro();
    setNameInput(fresh.name);
    setNationality(fresh.nationality);
    setBattingHand(fresh.battingHand);
    setBowlingStyle(fresh.bowlingStyle);
    setContractTeamId(fresh.contractTeamId);
    commitPro(fresh);
  };

  const stageProgressPct =
    careerPro.stage === 'International' ? 100 : careerPro.stage === 'Franchise' ? 66 : 33;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Career Pro Hub"
      data-testid="career-pro-modal"
    >
      <div className="w-full max-w-2xl bg-[#0b1d15] border border-white/15 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#08130e] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white uppercase tracking-wide leading-none">
                Career Pro Mode
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Player progression from Domestic circuits to International caps
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Career Pro"
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!careerPro.created ? (
            <form onSubmit={handleCreatePlayer} className="space-y-4">
              <div className="bg-black/35 border border-white/10 rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <UserPlus className="w-4 h-4" />
                  <span>Create Your Cricketer</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="career-name" className="block text-xs text-slate-300 mb-1">
                      Player Name
                    </label>
                    <input
                      id="career-name"
                      type="text"
                      maxLength={28}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="w-full bg-black/50 border border-white/15 rounded-lg px-3 py-2 text-sm text-white"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="career-nat" className="block text-xs text-slate-300 mb-1">
                      Nationality
                    </label>
                    <select
                      id="career-nat"
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-3 py-2 text-sm text-white cursor-pointer"
                    >
                      {NATIONALITIES.map((nat) => (
                        <option key={nat} value={nat}>
                          {nat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-300 mb-1">Batting Hand</span>
                    <div className="grid grid-cols-2 gap-2">
                      {(['RHB', 'LHB'] as const).map((hand) => (
                        <button
                          key={hand}
                          type="button"
                          onClick={() => setBattingHand(hand)}
                          className={`py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                            battingHand === hand
                              ? 'bg-amber-500 border-amber-400 text-slate-950'
                              : 'bg-black/40 border-white/15 text-slate-200'
                          }`}
                        >
                          {hand === 'RHB' ? 'Right-Handed' : 'Left-Handed'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="career-bowl" className="block text-xs text-slate-300 mb-1">
                      Bowling Style
                    </label>
                    <select
                      id="career-bowl"
                      value={bowlingStyle}
                      onChange={(e) => setBowlingStyle(e.target.value as CareerProState['bowlingStyle'])}
                      className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-3 py-2 text-sm text-white cursor-pointer"
                    >
                      {BOWLING_STYLES.map((style) => (
                        <option key={style} value={style}>
                          {style}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="career-team" className="block text-xs text-slate-300 mb-1">
                    Starting Contract Team
                  </label>
                  <select
                    id="career-team"
                    value={contractTeamId}
                    onChange={(e) => setContractTeamId(e.target.value)}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-3 py-2 text-sm text-white cursor-pointer"
                  >
                    {TEAMS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.shortName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                data-testid="career-create-btn"
                className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xl font-extrabold uppercase tracking-wide cursor-pointer"
              >
                Sign Pro Contract &amp; Enter Career
              </button>
            </form>
          ) : (
            <>
              {/* Profile & Contract Summary */}
              <div className="bg-black/35 border border-white/10 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-2xl font-extrabold text-white uppercase">
                      {careerPro.name}
                    </span>
                    <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                      {careerPro.stage}
                    </span>
                    {careerPro.retired && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-400/30">
                        RETIRED
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    {careerPro.nationality} · {careerPro.battingHand} · {careerPro.bowlingStyle}
                  </div>
                  <div className="text-[11px] text-emerald-300 mt-0.5 font-mono-tabular">
                    Contract: {TEAMS.find((t) => t.id === careerPro.contractTeamId)?.name ?? 'Club XI'} · $
                    {careerPro.contractSalaryK}K / Season · Season {careerPro.seasonsPlayed}
                  </div>
                </div>
                <div className="text-right font-mono-tabular">
                  <div className="text-[11px] text-slate-400 uppercase">Career Totals</div>
                  <div className="text-sm font-bold text-white">
                    {careerPro.matchesPlayed}M · {careerPro.runsTotal}R (HS {careerPro.highestScore}) ·{' '}
                    {careerPro.wicketsTotal}W
                  </div>
                </div>
              </div>

              {/* Career Pathway Bar */}
              <div className="bg-black/30 border border-white/10 rounded-lg p-3">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1.5">
                  <span className={careerPro.stage === 'Domestic' ? 'text-amber-300' : 'text-emerald-300'}>
                    1. Domestic
                  </span>
                  <span className={careerPro.stage === 'Franchise' ? 'text-amber-300' : careerPro.stage === 'International' ? 'text-emerald-300' : 'text-slate-500'}>
                    2. Franchise League
                  </span>
                  <span className={careerPro.stage === 'International' ? 'text-amber-300' : 'text-slate-500'}>
                    3. International XI
                  </span>
                </div>
                <div className="h-2 rounded bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${stageProgressPct}%` }}
                  />
                </div>
              </div>

              {/* Attributes & Health */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                {[
                  { label: 'Batting', value: careerPro.battingSkill, color: 'text-amber-300' },
                  { label: 'Bowling', value: careerPro.bowlingSkill, color: 'text-sky-300' },
                  { label: 'Fielding', value: careerPro.fieldingSkill, color: 'text-emerald-300' },
                  { label: 'Form', value: careerPro.form, color: 'text-white' },
                  { label: 'Fitness', value: careerPro.fitness, color: careerPro.fitness < 55 ? 'text-red-400' : 'text-emerald-300' },
                ].map((stat) => (
                  <div key={stat.label} className="bg-black/35 border border-white/10 rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400 uppercase">{stat.label}</div>
                    <div className={`font-display text-2xl font-extrabold font-mono-tabular ${stat.color}`}>
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              {careerPro.injuredMatchesLeft > 0 && (
                <div className="bg-red-950/60 border border-red-400/40 rounded-lg p-3 flex items-center gap-2.5 text-xs text-red-200">
                  <HeartPulse className="w-4 h-4 text-red-400 shrink-0" />
                  <span>
                    Minor hamstring strain ({careerPro.injuredMatchesLeft} match recovery). Use Fitness Rehab drill or play through carefully.
                  </span>
                </div>
              )}

              {/* Training Drills */}
              <div className="bg-black/35 border border-white/10 rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                    <Dumbbell className="w-4 h-4" />
                    <span>Training Sessions</span>
                  </div>
                  <span className="text-xs font-mono-tabular text-amber-300 font-bold">
                    {careerPro.trainingPoints} Drill Points Ready
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'batting' as const, label: 'Nets Batting (+2)' },
                    { id: 'bowling' as const, label: 'Spot Bowling (+2)' },
                    { id: 'fielding' as const, label: 'Slip Catching (+2)' },
                    { id: 'fitness' as const, label: 'Fitness & Rehab' },
                  ].map((drill) => (
                    <button
                      key={drill.id}
                      type="button"
                      disabled={careerPro.retired || careerPro.trainingPoints <= 0}
                      onClick={() => handleTrain(drill.id)}
                      className="py-2 px-2.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-40 border border-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      {drill.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetire}
                    disabled={careerPro.retired}
                    className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/15 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 inline mr-1" />
                    Retire Player
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCareer}
                    className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                    New Career
                  </button>
                </div>

                <button
                  type="button"
                  disabled={careerPro.retired}
                  data-testid="career-play-match-btn"
                  onClick={() => {
                    onClose();
                    onStartCareerMatch(careerPro.contractTeamId);
                  }}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-display text-lg font-extrabold uppercase cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>Play Next Career Match</span>
                  <Trophy className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
