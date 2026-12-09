import React, { useState } from 'react';
import { ChevronDown, ChevronUp, UserRound, X } from 'lucide-react';
import {
  calculateEconomyRate,
  calculateStrikeRate,
  formatOvers,
  getActivePlayerNames,
} from '../game/rules';
import type { MatchHudSnapshot } from '../game/types';
import { useMobileLayout } from '../hooks/useMobileLayout';

interface PlayerProfilePanelProps {
  snapshot: MatchHudSnapshot;
}

export const PlayerProfilePanel: React.FC<PlayerProfilePanelProps> = ({ snapshot }) => {
  const { isMobile } = useMobileLayout();
  const [expandedDesktop, setExpandedDesktop] = useState(true);
  const [expandedMobile, setExpandedMobile] = useState(false);

  const { innings } = snapshot;
  const names = getActivePlayerNames(innings, snapshot.activeBowlerSlot);

  const strikerSr = calculateStrikeRate(innings.strikerRuns, innings.strikerBalls);
  const nonStrikerSr = calculateStrikeRate(innings.nonStrikerRuns, innings.nonStrikerBalls);
  const bowlerEcon = calculateEconomyRate(innings.bowlerRunsConceded, innings.bowlerLegalBalls);
  const bowlerOvers = formatOvers(innings.bowlerLegalBalls);

  const strikerSrNum = Number(strikerSr);
  const bowlerEconNum = Number(bowlerEcon);

  let strategicNote = 'Read line & build momentum';
  if (snapshot.playerRole === 'batting') {
    if (snapshot.requiredRateText && snapshot.requiredRateText !== '—') {
      strategicNote = `Req RR ${snapshot.requiredRateText} · Target ${snapshot.targetRuns}`;
    } else if (innings.bowlerLegalBalls >= 2 && bowlerEconNum >= 9.0) {
      strategicNote = 'Bowler leaking runs · Press attack';
    } else if (innings.strikerBalls >= 4 && strikerSrNum >= 145) {
      strategicNote = 'Eye in · Lofted gaps open';
    }
  } else {
    if (innings.strikerBalls >= 3 && strikerSrNum >= 145) {
      strategicNote = 'Set batter · Mix yorkers & swing';
    } else if (innings.bowlerLegalBalls >= 2 && bowlerEconNum <= 6.0) {
      strategicNote = 'Tight spell · Attack the stumps';
    } else {
      strategicNote = 'Vary length · Watch pitch map';
    }
  }

  const renderProfileBody = () => (
    <div className="p-2.5 pt-2 space-y-2 text-[11px]">
      {/* Current Batters */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Batting · {snapshot.battingTeam.shortName}</span>
          <span>R (B) · SR</span>
        </div>

        <div
          className="flex items-center justify-between gap-2 text-slate-100"
          data-testid="striker-profile-row"
        >
          <span className="font-semibold truncate">
            <span className="text-amber-400 mr-1" aria-hidden="true">*</span>
            {names.strikerName}
          </span>
          <span className="font-mono-tabular whitespace-nowrap shrink-0">
            <strong className="text-white">{innings.strikerRuns}</strong>
            <span className="text-slate-400">({innings.strikerBalls})</span>
            <span className="text-emerald-300 ml-1.5">{strikerSr}</span>
          </span>
        </div>

        <div
          className="flex items-center justify-between gap-2 text-slate-300"
          data-testid="nonstriker-profile-row"
        >
          <span className="truncate pl-2.5">{names.nonStrikerName}</span>
          <span className="font-mono-tabular whitespace-nowrap shrink-0">
            <span>{innings.nonStrikerRuns}</span>
            <span className="text-slate-400">({innings.nonStrikerBalls})</span>
            <span className="text-slate-400 ml-1.5">{nonStrikerSr}</span>
          </span>
        </div>
      </div>

      {/* Current Bowler */}
      <div className="pt-1.5 border-t border-white/10 space-y-1">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <span>Bowling · {snapshot.bowlingTeam.shortName}</span>
          <span>W-R (Ov) · Econ</span>
        </div>

        <div
          className="flex items-center justify-between gap-2 text-slate-100"
          data-testid="bowler-profile-row"
        >
          <span className="font-semibold truncate">{names.bowlerName}</span>
          <span className="font-mono-tabular whitespace-nowrap shrink-0">
            <strong className="text-white">
              {innings.bowlerWickets}-{innings.bowlerRunsConceded}
            </strong>
            <span className="text-slate-400"> ({bowlerOvers})</span>
            <span className="text-sky-300 ml-1.5">{bowlerEcon}</span>
          </span>
        </div>
      </div>

      {/* Strategic Readout */}
      <div className="pt-1 border-t border-white/10 text-[10px] text-amber-300/95 font-medium truncate">
        {strategicNote}
      </div>
    </div>
  );

  if (!isMobile) {
    return (
      <div
        className="pointer-events-auto self-start flex flex-col items-start"
        data-testid="player-profile-panel"
      >
        <div className="bg-[#0a1912]/90 border border-white/15 rounded-lg shadow-lg overflow-hidden w-[240px]">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setExpandedDesktop((v) => !v);
            }}
            aria-expanded={expandedDesktop}
            className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:text-white border-b border-white/10 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <UserRound className="w-3.5 h-3.5 text-emerald-400" />
              <span>Player Profile</span>
            </span>
            <span className="flex items-center gap-1 font-mono-tabular text-[10px] text-slate-300">
              {!expandedDesktop && (
                <span>
                  {innings.strikerRuns}({innings.strikerBalls}) · Ec {bowlerEcon}
                </span>
              )}
              {expandedDesktop ? (
                <ChevronUp className="w-3 h-3 text-slate-400" />
              ) : (
                <ChevronDown className="w-3 h-3 text-slate-400" />
              )}
            </span>
          </button>
          {expandedDesktop && renderProfileBody()}
        </div>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-auto relative self-start flex flex-col items-start"
      data-testid="player-profile-panel"
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur();
          setExpandedMobile((v) => !v);
        }}
        aria-expanded={expandedMobile}
        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0a1912]/90 border border-white/15 text-[10px] font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
      >
        <UserRound className="w-3 h-3 text-emerald-400 shrink-0" />
        <span className="font-mono-tabular">
          {names.strikerName.split('. ').pop()} {innings.strikerRuns}({innings.strikerBalls}) · Ec {bowlerEcon}
        </span>
      </button>
      {expandedMobile && (
        <div className="absolute top-full left-0 mt-1 z-30 bg-[#0a1912]/96 border border-white/20 rounded-lg shadow-2xl overflow-y-auto w-[236px] max-h-[calc(100dvh-9rem)]">
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <span>Player Matchup</span>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close Player Profile"
              onClick={() => setExpandedMobile(false)}
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          {renderProfileBody()}
        </div>
      )}
    </div>
  );
};
