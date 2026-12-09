import React from 'react';
import { Award, Coins, MapPin, Play, SkipForward, Tv, Users } from 'lucide-react';
import type { MatchHudSnapshot, PlayerRole } from '../game/types';

interface CoinTossOverlayProps {
  snapshot: MatchHudSnapshot;
  onCallToss: (call: 'heads' | 'tails') => void;
  onChooseDecision: (decision: PlayerRole) => void;
  onProceedAfterToss: () => void;
  onSkipToss: () => void;
}

export const CoinTossOverlay: React.FC<CoinTossOverlayProps> = ({
  snapshot,
  onCallToss,
  onChooseDecision,
  onProceedAfterToss,
  onSkipToss,
}) => {
  const toss = snapshot.toss;
  const isCalled = toss.coinResult !== null;
  const playerWon = toss.winner === 'player';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Match Coin Toss"
      data-testid="coin-toss-overlay"
    >
      <div className="w-full max-w-md max-h-[calc(100dvh-1rem)] overflow-y-auto bg-[#0b1d15] border border-amber-400/40 rounded-xl p-4 sm:p-6 shadow-2xl space-y-3.5 sm:space-y-5 text-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300">
            <Coins className="w-4 h-4" />
            <span>Official Match Toss · {snapshot.stadium.shortName}</span>
          </div>
          <h2 className="font-display text-3xl font-extrabold text-white uppercase tracking-wide">
            {snapshot.battingTeam.shortName} vs {snapshot.bowlingTeam.shortName}
          </h2>
          <p className="text-xs text-slate-300">
            Pitch: <strong className="text-emerald-300">{snapshot.pitchCondition.label}</strong> ·{' '}
            {snapshot.weather.label}
          </p>
        </div>

        <div className="w-20 h-20 mx-auto rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center">
          <span className="font-display text-xl font-extrabold text-amber-300 uppercase">
            {toss.coinResult ? toss.coinResult : '?'}
          </span>
        </div>

        {!isCalled ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-200">
              Captain, call Heads or Tails as the match referee spins the coin.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="toss-heads-btn"
                onClick={() => onCallToss('heads')}
                className="py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xl font-extrabold uppercase cursor-pointer"
              >
                Call Heads
              </button>
              <button
                type="button"
                data-testid="toss-tails-btn"
                onClick={() => onCallToss('tails')}
                className="py-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-xl font-extrabold uppercase cursor-pointer"
              >
                Call Tails
              </button>
            </div>
          </div>
        ) : playerWon && !toss.completed ? (
          <div className="space-y-3">
            <div className="text-sm font-bold text-emerald-300">
              Coin fell {toss.coinResult?.toUpperCase()} — {toss.winnerName} won the toss!
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="toss-bat-btn"
                onClick={() => onChooseDecision('batting')}
                className="py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-extrabold uppercase cursor-pointer"
              >
                Elect to Bat
              </button>
              <button
                type="button"
                data-testid="toss-bowl-btn"
                onClick={() => onChooseDecision('bowling')}
                className="py-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-lg font-extrabold uppercase cursor-pointer"
              >
                Elect to Bowl
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="text-sm font-bold text-amber-300">
              Coin fell {toss.coinResult?.toUpperCase()} — {toss.winnerName} won the toss and elected to{' '}
              <span className="uppercase">{toss.decision === 'batting' ? 'Bat First' : 'Bowl First'}</span>!
            </div>
            <button
              type="button"
              data-testid="toss-continue-btn"
              onClick={onProceedAfterToss}
              className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xl font-extrabold uppercase cursor-pointer"
            >
              Take the Field
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onSkipToss}
          className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
        >
          Skip Toss &amp; Start Immediately
        </button>
      </div>
    </div>
  );
};

interface BroadcastIntroOverlayProps {
  snapshot: MatchHudSnapshot;
  onStartMatch: () => void;
  onSetOpeningBatters?: (strikerSlot: number, nonStrikerSlot: number) => void;
  onSetBowlerSlot?: (slot: number) => void;
}

export const BroadcastIntroOverlay: React.FC<BroadcastIntroOverlayProps> = ({
  snapshot,
  onStartMatch,
  onSetOpeningBatters,
  onSetBowlerSlot,
}) => {
  const allBatters = snapshot.innings.batters;
  const batOpeners = allBatters.slice(0, 4);
  const allBowlers = Object.values(snapshot.innings.bowlers).sort((a, b) => a.bowlerIdx - b.bowlerIdx);
  const bowlSpearheads = allBowlers.slice(0, 4);

  const handleStrikerChange = (nextStriker: number) => {
    if (!onSetOpeningBatters) return;
    const nextNonStriker =
      nextStriker === snapshot.innings.nonStrikerSlot
        ? snapshot.innings.strikerSlot
        : snapshot.innings.nonStrikerSlot;
    onSetOpeningBatters(nextStriker, nextNonStriker);
  };

  const handleNonStrikerChange = (nextNonStriker: number) => {
    if (!onSetOpeningBatters) return;
    const nextStriker =
      nextNonStriker === snapshot.innings.strikerSlot
        ? snapshot.innings.nonStrikerSlot
        : snapshot.innings.strikerSlot;
    onSetOpeningBatters(nextStriker, nextNonStriker);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Pre-Match Broadcast Intro"
      data-testid="broadcast-intro-overlay"
    >
      <div className="w-full max-w-2xl max-h-[calc(100dvh-1rem)] flex flex-col bg-[#08130e] border border-sky-400/40 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-[#0c1e16] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-300">
            <Tv className="w-4 h-4" />
            <span>World Broadcast Matchday Preview</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-300">
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {snapshot.stadium.name}, {snapshot.stadium.city}
            </span>
          </div>
        </div>

        <div className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between gap-4 bg-black/40 border border-white/10 rounded-lg p-4">
            <div>
              <div className="text-[11px] text-amber-300 uppercase font-bold">Batting First</div>
              <div className="font-display text-2xl font-extrabold text-white uppercase">
                {snapshot.battingTeam.name}
              </div>
            </div>
            <div className="font-display text-xl font-extrabold text-slate-400">VS</div>
            <div className="text-right">
              <div className="text-[11px] text-sky-300 uppercase font-bold">Fielding First</div>
              <div className="font-display text-2xl font-extrabold text-white uppercase">
                {snapshot.bowlingTeam.name}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-black/35 border border-white/10 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-bold uppercase text-amber-300">
                <Users className="w-3.5 h-3.5" />
                <span>
                  {snapshot.battingTeam.shortName}{' '}
                  {snapshot.playerRole === 'batting' && onSetOpeningBatters
                    ? 'Choose Openers'
                    : 'Top Order'}
                </span>
              </div>
              {snapshot.playerRole === 'batting' && onSetOpeningBatters ? (
                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Striker (Ball 1)
                    </span>
                    <select
                      aria-label="Choose Opening Striker"
                      data-testid="intro-striker-select"
                      value={snapshot.innings.strikerSlot}
                      onChange={(e) => handleStrikerChange(Number(e.target.value))}
                      className="w-full bg-[#0b2419] border border-amber-400/40 rounded px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      {allBatters.map((b) => (
                        <option key={b.slot} value={b.slot}>
                          #{b.slot} {b.playerName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Non-Striker
                    </span>
                    <select
                      aria-label="Choose Opening Non-Striker"
                      data-testid="intro-nonstriker-select"
                      value={snapshot.innings.nonStrikerSlot}
                      onChange={(e) => handleNonStrikerChange(Number(e.target.value))}
                      className="w-full bg-[#0b2419] border border-emerald-400/30 rounded px-2.5 py-1.5 text-xs font-semibold text-slate-100 cursor-pointer"
                    >
                      {allBatters.map((b) => (
                        <option key={b.slot} value={b.slot}>
                          #{b.slot} {b.playerName}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : (
                batOpeners.map((b, idx) => (
                  <div key={b.playerName} className="text-slate-200 flex justify-between">
                    <span>
                      {idx + 1}. {b.playerName}
                    </span>
                    <span className="text-slate-400 font-mono-tabular">
                      {idx === 0 ? 'Opener (C)' : idx === 1 ? 'Opener' : 'Top Order'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="bg-black/35 border border-white/10 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-bold uppercase text-sky-300">
                <Users className="w-3.5 h-3.5" />
                <span>
                  {snapshot.bowlingTeam.shortName}{' '}
                  {snapshot.playerRole === 'bowling' && onSetBowlerSlot
                    ? 'Choose Opening Bowler'
                    : 'Attack'}
                </span>
              </div>
              {snapshot.playerRole === 'bowling' && onSetBowlerSlot ? (
                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Opening Over Bowler (Full XI)
                    </span>
                    <select
                      aria-label="Choose Opening Bowler"
                      data-testid="intro-bowler-select"
                      value={snapshot.activeBowlerSlot}
                      onChange={(e) => onSetBowlerSlot(Number(e.target.value))}
                      className="w-full bg-[#0b2419] border border-sky-400/45 rounded px-2.5 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer"
                    >
                      {allBowlers.map((bw) => (
                        <option key={bw.bowlerIdx} value={bw.bowlerIdx}>
                          {bw.bowlerIdx + 1}. {bw.playerName}
                          {bw.bowlerIdx < 4 ? ' · Bowler' : ' · Squad XI'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="text-[11px] text-slate-400">
                    Pick any of your 11 squad members to open the bowling or switch bowlers anytime before each ball.
                  </div>
                </div>
              ) : (
                bowlSpearheads.map((bw, idx) => (
                  <div key={bw.playerName} className="text-slate-200 flex justify-between">
                    <span>
                      {idx + 1}. {bw.playerName}
                    </span>
                    <span className="text-slate-400 font-mono-tabular">
                      {idx < 2 ? 'Pace Spearhead' : 'Control / Spin'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 bg-black/30 border border-white/10 rounded-lg px-3.5 py-2.5">
            <span>
              Conditions: <strong className="text-emerald-300">{snapshot.pitchCondition.label}</strong> ·{' '}
              {snapshot.weather.label}
            </span>
            <span className="font-mono-tabular text-amber-300">
              Format: {snapshot.oversLimit} Overs
            </span>
          </div>

          <button
            type="button"
            data-testid="intro-start-btn"
            onClick={onStartMatch}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-xl font-extrabold uppercase cursor-pointer"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            <span>Start Match Broadcast</span>
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const Local2PHandoffBanner: React.FC<{ label: string | null }> = ({ label }) => {
  if (!label) return null;
  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-lg bg-[#08130e]/95 border border-amber-400/50 text-xs font-bold text-amber-300 shadow-lg">
      {label}
    </div>
  );
};

export const MilestoneBroadcastCard: React.FC<{ snapshot: MatchHudSnapshot }> = ({ snapshot }) => {
  const cel = snapshot.activeCelebration;
  if (
    !cel ||
    (cel.type !== 'fifty' &&
      cel.type !== 'century' &&
      cel.type !== 'hattrick' &&
      cel.type !== 'five_wickets')
  ) {
    return null;
  }

  return (
    <div className="fixed bottom-28 sm:bottom-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[calc(100vw-1.5rem)] bg-[#08130e]/95 border border-amber-400/60 rounded-xl px-3.5 py-2 sm:px-5 sm:py-3 shadow-2xl flex items-center gap-3">
      <Award className="w-7 h-7 text-amber-400 shrink-0" />
      <div>
        <div className="font-display text-xl font-extrabold text-white uppercase leading-none">
          {cel.title}
        </div>
        <div className="text-xs text-amber-300 mt-0.5">{cel.subtitle}</div>
      </div>
    </div>
  );
};
