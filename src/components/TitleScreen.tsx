import React from 'react';
import {
  Award,
  BarChart3,
  Check,
  Play,
  Sliders,
  Trophy,
  Users,
} from 'lucide-react';
import { OVERS_PRESETS, TOURNAMENT_FORMATS } from '../game/rules';
import { STADIUMS } from '../game/stadiums';
import { WEATHER_SELECTIONS } from '../game/weather';
import type {
  BrowserCapabilities,
  DifficultyLevel,
  DynamicDifficultySnapshot,
  GameMode,
  PlayerRole,
  QualityTier,
  RenderPreference,
  StadiumId,
  TeamConfig,
  TournamentFormat,
  WeatherSelection,
} from '../game/types';
import { useMobileLayout } from '../hooks/useMobileLayout';

interface TitleScreenProps {
  mode: GameMode;
  overs: number;
  tournamentFormat: TournamentFormat;
  tournamentTeamCount: number;
  tournamentTeamIds: string[];
  tournamentLegs: number;
  playerTeamId: string;
  opponentTeamId: string;
  stadiumId: StadiumId;
  weatherSelection: WeatherSelection;
  initialRole: PlayerRole;
  autoplay: boolean;
  renderPref: RenderPreference;
  quality: QualityTier;
  caps: BrowserCapabilities;
  difficulty: DynamicDifficultySnapshot;
  difficultySetting: DifficultyLevel;
  teams: TeamConfig[];
  onChangeMode: (mode: GameMode) => void;
  onChangeOvers: (overs: number) => void;
  onChangeTournamentFormat: (format: TournamentFormat) => void;
  onChangeTournamentTeamCount: (count: number) => void;
  onToggleTournamentTeam: (teamId: string) => void;
  onChangeTournamentLegs: (legs: number) => void;
  onChangeTeam: (teamId: string) => void;
  onChangeOpponentTeam: (teamId: string) => void;
  onChangeStadium: (stadiumId: StadiumId) => void;
  onChangeWeatherSelection: (w: WeatherSelection) => void;
  onChangeRole: (role: PlayerRole) => void;
  onChangeAutoplay: (autoplay: boolean) => void;
  onChangeRenderPref: (pref: RenderPreference) => void;
  onChangeQuality: (q: QualityTier) => void;
  onChangeDifficultySetting: (d: DifficultyLevel) => void;
  onToggleDda: () => void;
  onOpenCareerStats: () => void;
  onOpenCareerPro: () => void;
  onOpenTeamManager: () => void;
  onOpenSettings: () => void;
  onStart: () => void;
}

const MODE_OPTIONS: Array<{ id: GameMode; label: string; defaultOvers?: number }> = [
  { id: 'quick', label: 'Quick Match' },
  { id: 't20', label: 'T20 Match', defaultOvers: 20 },
  { id: 'odi', label: 'ODI (50 Ov)', defaultOvers: 50 },
  { id: 'test', label: 'Test Match', defaultOvers: 15 },
  { id: 'super_over', label: 'Super Over', defaultOvers: 1 },
  { id: 'custom', label: 'Custom Rules' },
  { id: 'tournament', label: 'Tournament' },
  { id: 'practice', label: 'Net Practice' },
  { id: 'career', label: 'Career Pro' },
  { id: 'local2p', label: 'Local 2-Player' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  mode,
  overs,
  tournamentFormat,
  tournamentTeamCount,
  tournamentTeamIds,
  tournamentLegs,
  playerTeamId,
  opponentTeamId,
  stadiumId,
  weatherSelection,
  initialRole,
  autoplay,
  renderPref,
  quality,
  caps,
  difficulty,
  difficultySetting,
  teams,
  onChangeMode,
  onChangeOvers,
  onChangeTournamentFormat,
  onChangeTournamentTeamCount,
  onToggleTournamentTeam,
  onChangeTournamentLegs,
  onChangeTeam,
  onChangeOpponentTeam,
  onChangeStadium,
  onChangeWeatherSelection,
  onChangeRole,
  onChangeAutoplay,
  onChangeRenderPref,
  onChangeQuality,
  onChangeDifficultySetting,
  onToggleDda,
  onOpenCareerStats,
  onOpenCareerPro,
  onOpenTeamManager,
  onOpenSettings,
  onStart,
}) => {
  const { isMobile, isLandscapeMobile } = useMobileLayout();
  const activeOversPreset = OVERS_PRESETS.find((p) => p.overs === overs);
  const playerTeam = teams.find((t) => t.id === playerTeamId) ?? teams[0];
  const opponentTeam = teams.find((t) => t.id === opponentTeamId) ?? teams[1];

  const handleSelectMode = (nextMode: GameMode) => {
    onChangeMode(nextMode);
    const meta = MODE_OPTIONS.find((m) => m.id === nextMode);
    if (meta?.defaultOvers) {
      onChangeOvers(meta.defaultOvers);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-20 flex flex-col items-center justify-between pointer-events-none ${
        isMobile ? (isLandscapeMobile ? 'p-2' : 'p-2.5') : 'p-3 sm:p-5'
      }`}
    >
      {/* Centered radial vignette so the live 3D stadium frames the menu cleanly */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(6, 18, 12, 0.78) 0%, rgba(6, 18, 12, 0.56) 56%, rgba(6, 18, 12, 0.28) 100%)',
        }}
      />

      {/* Top spacer for vertical centering alongside bottom control hint */}
      {!isMobile && <div className="hidden sm:block h-2 shrink-0" aria-hidden="true" />}

      <div
        className={`relative z-10 w-full max-w-[920px] mx-auto my-auto pointer-events-auto flex flex-col ${
          isMobile ? 'max-h-[calc(100dvh-1rem)]' : 'max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2.75rem)]'
        }`}
      >
        {/* Title Lockup */}
        <div className="mb-2 flex items-center justify-between gap-2 sm:gap-3 px-0.5 hud-text-shadow shrink-0">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <svg viewBox="0 0 48 48" className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" aria-hidden="true">
              <circle cx="24" cy="24" r="22" fill="#133524" stroke="#f59e0b" strokeWidth="2" />
              <path d="M16 34 L31 12" stroke="#ead3a7" strokeWidth="4.5" strokeLinecap="round" />
              <path d="M32 34 L17 12" stroke="#f3e8d2" strokeWidth="4.5" strokeLinecap="round" />
              <circle cx="24" cy="18" r="5" fill="#dc2626" stroke="#fef3c7" strokeWidth="1.2" />
              <path d="M20.5 18 Q24 20.5 27.5 18" stroke="#fef3c7" strokeWidth="1.2" fill="none" strokeDasharray="2 1.5" />
            </svg>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-50 leading-none uppercase truncate">
                Wicket &amp; Willow
              </h1>
              <p className="text-[10px] sm:text-[11px] text-amber-300 font-semibold tracking-wide mt-0.5 truncate">
                3D Championship Cricket · Full Simulation
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="title-settings-btn"
            onClick={onOpenSettings}
            aria-label="Open Settings and Custom Rules"
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0b1d15]/95 border border-white/15 text-xs font-semibold text-slate-200 hover:border-amber-400 hover:text-white cursor-pointer shrink-0 shadow-lg"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span>Settings</span>
          </button>
        </div>

        {/* Centered Main Setup Card (Scrollable Options + Pinned CTA) */}
        <div className="bg-[#0b1d15]/95 border border-white/12 rounded-xl shadow-2xl flex flex-col min-h-0 overflow-hidden">
          <div className="overflow-y-auto min-h-0 p-3 sm:p-3.5 grid grid-cols-1 md:grid-cols-[0.96fr_1.04fr] gap-3 sm:gap-4">
          {/* Left Column: Mode, Hubs & Squad Matchups */}
          <div className="space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2.5">
              {/* Quick Mode Row + Full Format Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">Match Mode</span>
                  <select
                    aria-label="All Game Modes"
                    data-testid="title-mode-select"
                    value={mode}
                    onChange={(e) => handleSelectMode(e.target.value as GameMode)}
                    className="bg-[#0b2419] border border-emerald-400/25 rounded-md px-2 py-1 text-[11px] font-semibold text-amber-300 cursor-pointer"
                  >
                    {MODE_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-4 gap-1 bg-black/35 p-1 rounded-lg">
                  {[
                    { id: 'quick' as const, label: 'Quick' },
                    { id: 'tournament' as const, label: 'Tournament' },
                    { id: 'career' as const, label: 'Career' },
                    { id: 'practice' as const, label: 'Practice' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectMode(m.id)}
                      className={`py-1.5 rounded-md font-semibold transition-colors cursor-pointer truncate ${
                        isMobile ? 'px-1 text-[11px]' : 'px-2 text-xs'
                      } ${
                        mode === m.id
                          ? 'bg-amber-500 text-slate-950 font-bold'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hub Buttons (Career Pro, Team Manager, Career Stats) */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="title-career-pro-btn"
                  onClick={onOpenCareerPro}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-black/35 border border-white/15 hover:border-amber-400 text-[11px] font-semibold text-slate-200 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">Career Pro</span>
                </button>
                <button
                  type="button"
                  data-testid="title-team-manager-btn"
                  onClick={onOpenTeamManager}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-black/35 border border-white/15 hover:border-amber-400 text-[11px] font-semibold text-slate-200 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Team &amp; XI</span>
                </button>
                <button
                  type="button"
                  data-testid="title-career-btn"
                  onClick={onOpenCareerStats}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-black/35 border border-white/15 hover:border-amber-400 text-[11px] font-semibold text-slate-200 cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">Records</span>
                </button>
              </div>

              {/* Squad & Tournament/Opponent Matchup Selection */}
              <div className="space-y-2">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-slate-300">
                      {mode === 'tournament' ? 'Team You Play' : 'Your Squad'}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-amber-300 truncate" data-testid="selected-player-team-label">
                      {playerTeam.name} ({playerTeam.rating})
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1" data-testid="player-team-grid">
                    {teams.map((team) => {
                      const selected = team.id === playerTeamId;
                      return (
                        <button
                          key={team.id}
                          type="button"
                          data-team-id={team.id}
                          aria-pressed={selected}
                          onClick={() => onChangeTeam(team.id)}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-emerald-950/90 border-amber-400 text-white'
                              : 'bg-black/25 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: team.primaryColor }}
                            />
                            <span className="text-[11px] font-bold truncate">{team.shortName}</span>
                          </span>
                          <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                            {team.rating}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {mode === 'tournament' ? (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-slate-300">
                        Tournament Teams
                      </span>
                      <span
                        className={`text-[11px] font-mono-tabular truncate ${
                          tournamentTeamIds.length === tournamentTeamCount
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                        }`}
                        data-testid="selected-tournament-teams-label"
                      >
                        {tournamentTeamIds.length === tournamentTeamCount
                          ? `${tournamentTeamIds.length}/${tournamentTeamCount} Selected`
                          : `${tournamentTeamIds.length}/${tournamentTeamCount} · Pick ${tournamentTeamCount - tournamentTeamIds.length} more`}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1" data-testid="tournament-teams-grid">
                      {teams.map((team) => {
                        const isPlayerTeam = team.id === playerTeamId;
                        const included = isPlayerTeam || tournamentTeamIds.includes(team.id);
                        return (
                          <button
                            key={team.id}
                            type="button"
                            data-tournament-team-id={team.id}
                            aria-pressed={included}
                            disabled={isPlayerTeam}
                            title={
                              isPlayerTeam
                                ? `${team.name} (Your controlled squad)`
                                : included
                                  ? `Remove ${team.name} from tournament`
                                  : `Include ${team.name} in tournament`
                            }
                            onClick={() => onToggleTournamentTeam(team.id)}
                            className={`flex items-center justify-between px-2 py-1.5 rounded-md border text-left transition-colors ${
                              isPlayerTeam
                                ? 'bg-amber-950/50 border-amber-400/75 text-amber-200 cursor-default'
                                : included
                                  ? 'bg-sky-950/90 border-sky-400 text-white cursor-pointer'
                                  : 'bg-black/25 border-white/10 text-slate-400 opacity-65 hover:opacity-100 hover:border-white/25 cursor-pointer'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-xs shrink-0"
                                style={{ backgroundColor: team.primaryColor }}
                              />
                              <span className="text-[11px] font-bold truncate">{team.shortName}</span>
                            </span>
                            {isPlayerTeam ? (
                              <span className="text-[9px] font-mono-tabular font-bold uppercase text-amber-300 shrink-0">
                                YOU
                              </span>
                            ) : included ? (
                              <Check className="w-3 h-3 text-sky-300 shrink-0" />
                            ) : (
                              <span className="text-[10px] font-mono-tabular text-slate-500 shrink-0">
                                {team.rating}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : mode !== 'practice' ? (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-slate-300">Opponent Squad</span>
                      <span className="text-[11px] font-mono-tabular text-sky-300 truncate" data-testid="selected-opponent-team-label">
                        {opponentTeam.name} ({opponentTeam.rating})
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1" data-testid="opponent-team-grid">
                      {teams.map((team) => {
                        const selected = team.id === opponentTeamId;
                        const isPlayerTeam = team.id === playerTeamId;
                        return (
                          <button
                            key={team.id}
                            type="button"
                            data-opponent-team-id={team.id}
                            aria-pressed={selected}
                            disabled={isPlayerTeam}
                            onClick={() => onChangeOpponentTeam(team.id)}
                            className={`flex items-center justify-between px-2 py-1.5 rounded-md border text-left transition-colors ${
                              isPlayerTeam
                                ? 'bg-black/15 border-white/5 text-slate-500 opacity-45 cursor-not-allowed'
                                : selected
                                  ? 'bg-sky-950/90 border-sky-400 text-white cursor-pointer'
                                  : 'bg-black/25 border-white/10 text-slate-300 hover:border-white/25 cursor-pointer'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-xs shrink-0"
                                style={{ backgroundColor: team.primaryColor }}
                              />
                              <span className="text-[11px] font-bold truncate">{team.shortName}</span>
                            </span>
                            <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                              {team.rating}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Calibration Info Strip on bottom of left column */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-2 border-t border-white/10 font-mono-tabular">
              <span data-testid="title-dda-tier">
                AI: <strong className="text-emerald-300">{difficulty.tier}</strong>
                {difficulty.matchesPlayed > 0 ? ` · ${difficulty.wins}W-${difficulty.losses}L` : ''}
              </span>
              <button
                type="button"
                aria-pressed={difficulty.enabled}
                onClick={onToggleDda}
                className="text-slate-300 hover:text-amber-300 underline cursor-pointer"
              >
                Adaptive DDA: {difficulty.enabled ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          {/* Right Column: Stadium, Overs, Conditions, Display & Play CTA */}
          <div className="space-y-2.5 flex flex-col justify-between md:border-l md:border-white/10 md:pl-4">
            <div className="space-y-2.5">
              {/* Stadium / Venue Selector */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-300">Select Stadium</span>
                  <span className="text-[11px] text-amber-300/90 font-medium">Live 3D Preview</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Stadium venue selector">
                  {STADIUMS.map((st) => {
                    const selected = st.id === stadiumId;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        data-stadium-id={st.id}
                        aria-pressed={selected}
                        onClick={() => onChangeStadium(st.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-emerald-950/90 border-amber-400 text-white'
                            : 'bg-black/25 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold truncate">{st.name}</span>
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: st.accentColor }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {st.conditionLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Overs & Tournament Format / Role Row */}
              {mode !== 'practice' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2.5 items-end">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-slate-300">Overs</span>
                        <span className="text-[11px] font-semibold text-amber-300" data-testid="overs-format-label">
                          {activeOversPreset ? activeOversPreset.label : `${overs} Overs`}
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1 bg-black/35 p-1 rounded-lg">
                        {OVERS_PRESETS.map((preset) => (
                          <button
                            key={preset.overs}
                            type="button"
                            data-overs={preset.overs}
                            onClick={() => onChangeOvers(preset.overs)}
                            title={`${preset.label} (${preset.overs} overs)`}
                            className={`py-1 rounded text-xs font-mono-tabular font-bold transition-colors cursor-pointer ${
                              overs === preset.overs ? 'bg-slate-100 text-slate-950' : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {preset.overs}
                          </button>
                        ))}
                      </div>
                    </div>

                    {mode === 'tournament' ? (
                      <div>
                        <label
                          htmlFor="tournament-format-select"
                          className="block text-xs font-semibold text-slate-300 mb-1"
                        >
                          Tournament Series
                        </label>
                        <select
                          id="tournament-format-select"
                          value={tournamentFormat}
                          onChange={(e) => onChangeTournamentFormat(e.target.value as TournamentFormat)}
                          className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-2 py-1.5 text-xs text-slate-100 font-medium cursor-pointer"
                        >
                          {TOURNAMENT_FORMATS.map((fmt) => (
                            <option key={fmt.id} value={fmt.id}>
                              {fmt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <span className="block text-xs font-semibold text-slate-300 mb-1">Opening Role</span>
                        <div className="grid grid-cols-2 gap-1 bg-black/35 p-1 rounded-lg">
                          <button
                            type="button"
                            onClick={() => onChangeRole('batting')}
                            className={`py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                              initialRole === 'batting'
                                ? 'bg-slate-100 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            Bat
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeRole('bowling')}
                            className={`py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                              initialRole === 'bowling'
                                ? 'bg-slate-100 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            Bowl
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {mode === 'tournament' && (() => {
                    const fmtMeta = TOURNAMENT_FORMATS.find((f) => f.id === tournamentFormat);
                    if (!fmtMeta) return null;
                    const teamOptions = [2, 3, 4, 6, 8].filter(
                      (c) => c >= fmtMeta.minTeams && c <= fmtMeta.maxTeams,
                    );
                    return (
                      <div className="flex items-center justify-between gap-2 flex-wrap bg-black/25 border border-white/10 rounded-lg px-2.5 py-1.5">
                        <span className="text-[10px] text-slate-300 leading-tight">
                          {fmtMeta.description}
                        </span>
                        {(teamOptions.length > 1 || fmtMeta.supportsLegs) && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {teamOptions.length > 1 && (
                              <div className="flex items-center gap-0.5 bg-black/40 p-0.5 rounded-md">
                                {teamOptions.map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    data-testid={`tournament-teams-${c}`}
                                    onClick={() => onChangeTournamentTeamCount(c)}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold cursor-pointer ${
                                      tournamentTeamCount === c
                                        ? 'bg-amber-400 text-slate-950'
                                        : 'text-slate-300 hover:text-white'
                                    }`}
                                  >
                                    {c}T
                                  </button>
                                ))}
                              </div>
                            )}
                            {fmtMeta.supportsLegs && (
                              <div className="flex items-center gap-0.5 bg-black/40 p-0.5 rounded-md">
                                {[1, 2].map((l) => (
                                  <button
                                    key={l}
                                    type="button"
                                    data-testid={`tournament-legs-${l}`}
                                    onClick={() => onChangeTournamentLegs(l)}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold cursor-pointer ${
                                      tournamentLegs === l
                                        ? 'bg-emerald-400 text-slate-950'
                                        : 'text-slate-300 hover:text-white'
                                    }`}
                                  >
                                    {l === 1 ? '1x Leg' : '2x Legs'}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Weather & Play Control */}
              <div className="grid grid-cols-1 sm:grid-cols-[1.85fr_1fr] gap-2 pt-1.5 border-t border-white/10">
                <div>
                  <span className="block text-[11px] font-semibold text-slate-300 mb-1">Weather</span>
                  <div className="grid grid-cols-4 gap-1 bg-black/35 p-1 rounded-lg" role="group" aria-label="Weather forecast selector">
                    {WEATHER_SELECTIONS.map((w) => {
                      const selected = weatherSelection === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          data-weather-id={w.id}
                          aria-pressed={selected}
                          onClick={() => onChangeWeatherSelection(w.id)}
                          className={`py-1 px-1.5 rounded text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            selected
                              ? 'bg-sky-400 text-slate-950 font-bold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-slate-300 mb-1">Play Control</span>
                  <div className="grid grid-cols-2 gap-1 bg-black/35 p-1 rounded-lg" role="group" aria-label="Play control mode">
                    <button
                      type="button"
                      data-testid="title-manual-btn"
                      aria-pressed={!autoplay}
                      onClick={() => onChangeAutoplay(false)}
                      className={`py-1 px-1 rounded text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        !autoplay
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Manual
                    </button>
                    <button
                      type="button"
                      data-testid="title-autoplay-btn"
                      aria-pressed={autoplay}
                      onClick={() => onChangeAutoplay(true)}
                      className={`py-1 px-1 rounded text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        autoplay
                          ? 'bg-emerald-400 text-slate-950 font-bold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Autoplay AI
                    </button>
                  </div>
                </div>
              </div>

              {/* Render Mode & AI Difficulty */}
              <div className="grid grid-cols-[1fr_0.75fr_1.3fr] gap-2">
                <div>
                  <label htmlFor="render-select" className="block text-[10px] font-medium text-slate-400 mb-0.5">
                    Renderer
                  </label>
                  <select
                    id="render-select"
                    value={renderPref}
                    onChange={(e) => onChangeRenderPref(e.target.value as RenderPreference)}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-2 py-1 text-[11px] text-slate-100 cursor-pointer"
                  >
                    <option value="auto">
                      Auto ({caps.webgl2 ? '3D' : caps.webgl1 ? 'WebGL1' : '2D'})
                    </option>
                    {(caps.webgl2 || caps.webgl1) && <option value="webgl">Force 3D</option>}
                    <option value="canvas2d">2D Canvas</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="quality-select" className="block text-[10px] font-medium text-slate-400 mb-0.5">
                    Quality
                  </label>
                  <select
                    id="quality-select"
                    value={quality}
                    onChange={(e) => onChangeQuality(e.target.value as QualityTier)}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-2 py-1 text-[11px] text-slate-100 cursor-pointer"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="difficulty-select" className="block text-[10px] font-medium text-slate-400 mb-0.5">
                    AI Difficulty
                  </label>
                  <select
                    id="difficulty-select"
                    data-testid="title-difficulty-select"
                    value={difficultySetting}
                    onChange={(e) => onChangeDifficultySetting(e.target.value as DifficultyLevel)}
                    className="w-full bg-[#0b2419] border border-emerald-400/25 rounded-lg px-2 py-1 text-[11px] text-emerald-300 font-semibold cursor-pointer"
                  >
                    <option value="adaptive">Adaptive ({difficulty.tier})</option>
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="expert">Expert</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
          </div>

          {/* Pinned Primary Start CTA Footer (Always visible on mobile & desktop) */}
          {(() => {
            const missingTeams =
              mode === 'tournament' ? Math.max(0, tournamentTeamCount - tournamentTeamIds.length) : 0;
            return (
              <div className="shrink-0 bg-[#08130e]/95 border-t border-white/10 p-2 sm:px-4 sm:py-2.5">
                <button
                  type="button"
                  data-start="true"
                  disabled={missingTeams > 0}
                  onClick={onStart}
                  className={`w-full flex items-center justify-center gap-2 py-2 sm:py-2.5 px-5 rounded-lg font-display text-xl font-extrabold tracking-wide uppercase transition-colors ${
                    missingTeams > 0
                      ? 'bg-slate-700 text-slate-300 cursor-not-allowed'
                      : 'bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 cursor-pointer'
                  }`}
                >
                  <Play className={`w-5 h-5 ${missingTeams > 0 ? 'fill-slate-300' : 'fill-slate-950'}`} />
                  <span>
                    {missingTeams > 0
                      ? `Select ${missingTeams} More Team${missingTeams > 1 ? 's' : ''}`
                      : mode === 'tournament'
                        ? 'Start Tournament'
                        : mode === 'practice'
                          ? 'Enter Net Practice'
                          : mode === 'career'
                            ? 'Play Career Match'
                            : 'Play Match'}
                  </span>
                  {mode === 'tournament' && missingTeams === 0 && <Trophy className="w-4 h-4" />}
                </button>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Bottom single-line control hint */}
      {!isMobile && (
        <div className="relative z-10 text-xs text-center text-slate-200/90 hud-text-shadow hidden sm:block">
          A / D Aim · Space Swing or Bowl · Shift Loft · F Footwork · E Call Run · Q Dive · U Autoplay · C Camera · P Pause
        </div>
      )}
    </div>
  );
};
