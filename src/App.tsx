import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cricketAudio } from './audio/cricketAudio';
import {
  BroadcastIntroOverlay,
  CoinTossOverlay,
  Local2PHandoffBanner,
  MilestoneBroadcastCard,
} from './components/BroadcastOverlays';
import { CareerProModal } from './components/CareerProModal';
import { MatchHud } from './components/MatchHud';
import { GameOverModal, PauseModal } from './components/Overlays';
import { ScorecardModal, type ScorecardTab } from './components/ScorecardModal';
import { SettingsModal } from './components/SettingsModal';
import { TeamManagerModal } from './components/TeamManagerModal';
import { TitleScreen } from './components/TitleScreen';
import { detectBrowserCapabilities, resolveRenderBackend } from './game/capabilities';
import {
  getEffectiveTeams,
  loadCareerPro,
  loadCustomRules,
  loadGameplaySettings,
  loadTeamCustomizations,
  saveCustomRules,
  saveGameplaySettings,
  saveTeamCustomizations,
} from './game/cricketSystems';
import { CricketMatchController } from './game/matchController';
import { TEAMS, TOURNAMENT_FORMATS } from './game/rules';
import type {
  CameraPreset,
  CareerProState,
  CustomMatchRules,
  DifficultyLevel,
  GameMode,
  GameplaySettings,
  MatchHudSnapshot,
  PlayerRole,
  QualityTier,
  RenderBackend,
  RenderPreference,
  StadiumId,
  TeamCustomizationData,
  TournamentFormat,
  WeatherSelection,
} from './game/types';
import { CricketEngine3D } from './render/CricketEngine3D';
import { CricketRenderer2D } from './render/CricketRenderer2D';

const CAMERA_ORDER: CameraPreset[] = ['broadcast', 'batter', 'bowler', 'chase', 'aerial'];

export default function App() {
  const [caps] = useState(() => detectBrowserCapabilities());
  const [mode, setMode] = useState<GameMode>('quick');
  const [overs, setOvers] = useState<number>(2);
  const [tournamentFormat, setTournamentFormat] = useState<TournamentFormat>('page_playoff');
  const [tournamentTeamCount, setTournamentTeamCount] = useState<number>(4);
  const [tournamentTeamIds, setTournamentTeamIds] = useState<string[]>(() =>
    TEAMS.slice(0, 4).map((t) => t.id),
  );
  const [tournamentLegs, setTournamentLegs] = useState<number>(1);
  const [playerTeamId, setPlayerTeamId] = useState<string>(TEAMS[0].id);
  const [opponentTeamId, setOpponentTeamId] = useState<string>(TEAMS[1].id);
  const [stadiumId, setStadiumId] = useState<StadiumId>('championship');
  const [weatherSelection, setWeatherSelection] = useState<WeatherSelection>('dynamic');
  const [initialRole, setInitialRole] = useState<PlayerRole>('batting');
  const [autoplay, setAutoplay] = useState<boolean>(false);
  const [renderPref, setRenderPref] = useState<RenderPreference>('auto');
  const [quality, setQuality] = useState<QualityTier>(() => caps.recommendedQuality);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('broadcast');
  const [activeBackend, setActiveBackend] = useState<RenderBackend>(() =>
    resolveRenderBackend('auto', caps),
  );
  const [muted, setMuted] = useState<boolean>(false);

  // Extended hub & customization states
  const [careerPro, setCareerPro] = useState<CareerProState>(() => loadCareerPro());
  const [teamCustomizations, setTeamCustomizations] = useState<Record<string, TeamCustomizationData>>(() =>
    loadTeamCustomizations(),
  );
  const [settings, setSettings] = useState<GameplaySettings>(() => loadGameplaySettings());
  const [customRules, setCustomRules] = useState<CustomMatchRules>(() => loadCustomRules());

  const [careerProOpen, setCareerProOpen] = useState(false);
  const [teamManagerOpen, setTeamManagerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [scorecardModal, setScorecardModal] = useState<{
    open: boolean;
    tab: ScorecardTab;
    autoPaused: boolean;
  }>({ open: false, tab: 'overview', autoPaused: false });

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<CricketMatchController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new CricketMatchController();
  }
  const [snapshot, setSnapshot] = useState<MatchHudSnapshot>(() =>
    controllerRef.current!.getSnapshot(),
  );

  const engine3dRef = useRef<CricketEngine3D | null>(null);
  const renderer2dRef = useRef<CricketRenderer2D | null>(null);

  const effectiveTeams = useMemo(() => getEffectiveTeams(teamCustomizations), [teamCustomizations]);

  // Sync document.body.dataset.state for deterministic state tracking
  useEffect(() => {
    document.body.dataset.state = snapshot.screen;
  }, [snapshot.screen]);

  // Wire controller callbacks once
  useEffect(() => {
    const ctrl = controllerRef.current!;
    ctrl.setCallbacks(
      (nextSnap) => {
        setSnapshot(nextSnap);
        setCareerPro(ctrl.careerPro);
      },
      (fx) => {
        engine3dRef.current?.triggerFx(fx);
      },
    );
  }, []);

  const resizeTournamentTeamIds = useCallback(
    (currentIds: string[], targetCount: number, activePlayerId: string, preferredOppId: string): string[] => {
      const others = currentIds.filter((id) => id !== activePlayerId);
      const next: string[] = [activePlayerId, ...others.slice(0, Math.max(0, targetCount - 1))];
      const fillCandidates = [
        preferredOppId,
        ...effectiveTeams.map((t) => t.id),
        ...TEAMS.map((t) => t.id),
      ];
      for (const candidate of fillCandidates) {
        if (next.length >= targetCount) break;
        if (!next.includes(candidate)) {
          next.push(candidate);
        }
      }
      return next.slice(0, targetCount);
    },
    [effectiveTeams],
  );

  const handleChangePlayerTeam = useCallback(
    (nextTeamId: string) => {
      const prevPlayerId = playerTeamId;
      let nextOpp = opponentTeamId;
      if (nextTeamId === opponentTeamId) {
        const fallback =
          TEAMS.find((t) => t.id !== nextTeamId && t.id === playerTeamId) ??
          TEAMS.find((t) => t.id !== nextTeamId) ??
          TEAMS[1];
        nextOpp = fallback.id;
        setOpponentTeamId(nextOpp);
      }
      setPlayerTeamId(nextTeamId);
      setTournamentTeamIds((prev) => {
        if (prev.includes(nextTeamId)) {
          return [nextTeamId, ...prev.filter((id) => id !== nextTeamId)];
        }
        const replaced = prev.map((id) => (id === prevPlayerId ? nextTeamId : id));
        const unique = Array.from(new Set(replaced));
        if (!unique.includes(nextTeamId)) unique.unshift(nextTeamId);
        return unique.slice(0, tournamentTeamCount);
      });
    },
    [opponentTeamId, playerTeamId, tournamentTeamCount],
  );

  const handleChangeOpponentTeam = useCallback(
    (nextOpponentId: string) => {
      if (nextOpponentId === playerTeamId) return;
      setOpponentTeamId(nextOpponentId);
    },
    [playerTeamId],
  );

  const handleToggleTournamentTeam = useCallback(
    (teamId: string) => {
      if (teamId === playerTeamId) return;
      setTournamentTeamIds((prev) => {
        const exists = prev.includes(teamId);
        if (exists) {
          return prev.filter((id) => id !== teamId);
        }
        if (prev.length < tournamentTeamCount) {
          return [...prev, teamId];
        }
        // When at target count, swap out the last non-player team so selection feels instant
        const nonPlayer = prev.filter((id) => id !== playerTeamId);
        const keptOthers = nonPlayer.slice(0, Math.max(0, tournamentTeamCount - 2));
        return [playerTeamId, ...keptOthers, teamId].slice(0, tournamentTeamCount);
      });
    },
    [playerTeamId, tournamentTeamCount],
  );

  const handleUpdateSettings = useCallback((nextSettings: GameplaySettings) => {
    saveGameplaySettings(nextSettings);
    setSettings(nextSettings);
    controllerRef.current?.setGameplaySettings(nextSettings);
  }, []);

  const handleChangeDifficultyLevel = useCallback(
    (level: DifficultyLevel) => {
      handleUpdateSettings({ ...settings, difficultyLevel: level });
    },
    [handleUpdateSettings, settings],
  );

  const handleUpdateCustomRules = useCallback((nextRules: CustomMatchRules) => {
    saveCustomRules(nextRules);
    setCustomRules(nextRules);
    controllerRef.current?.setCustomMatchRules(nextRules);
  }, []);

  const handleUpdateCareerPro = useCallback((nextPro: CareerProState) => {
    setCareerPro(nextPro);
    controllerRef.current?.reloadCareerPro();
  }, []);

  const handleSaveTeamCustomizations = useCallback((nextMap: Record<string, TeamCustomizationData>) => {
    saveTeamCustomizations(nextMap);
    setTeamCustomizations(nextMap);
    controllerRef.current?.reloadTeamCustomizations();
  }, []);

  // Launch match helper
  const startMatch = useCallback(
    (overrideMode?: GameMode, overrideTeamId?: string, overrideOvers?: number) => {
      cricketAudio.unlock();
      cricketAudio.playUiClick();
      const ctrl = controllerRef.current!;
      const chosenMode = overrideMode ?? mode;

      if (chosenMode === 'career' && (!careerPro.created || careerPro.retired)) {
        setCareerProOpen(true);
        return;
      }

      const activePlayerTeam =
        overrideTeamId ??
        (chosenMode === 'career' && careerPro.created ? careerPro.contractTeamId : playerTeamId);

      const opp =
        TEAMS.find((t) => t.id === opponentTeamId && t.id !== activePlayerTeam) ??
        TEAMS.find((t) => t.id !== activePlayerTeam) ??
        TEAMS[1];

      const chosenOvers =
        overrideOvers ??
        (chosenMode === 'custom'
          ? customRules.oversLimit
          : chosenMode === 'super_over'
            ? 1
            : overs);

      const shouldShowToss =
        !autoplay &&
        chosenMode !== 'practice' &&
        chosenMode !== 'super_over';

      if (chosenMode === 'tournament') {
        const resolvedParticipants =
          tournamentTeamIds.length === tournamentTeamCount && tournamentTeamIds.includes(activePlayerTeam)
            ? tournamentTeamIds
            : resizeTournamentTeamIds(tournamentTeamIds, tournamentTeamCount, activePlayerTeam, opp.id);
        const firstTournamentOpp =
          resolvedParticipants.find((id) => id !== activePlayerTeam) ?? opp.id;
        ctrl.startTournament(
          activePlayerTeam,
          chosenOvers,
          tournamentFormat,
          stadiumId,
          autoplay,
          weatherSelection,
          firstTournamentOpp,
          {
            teamCount: tournamentTeamCount,
            legs: tournamentLegs,
            participantTeamIds: resolvedParticipants,
          },
        );
      } else {
        ctrl.startNewMatch({
          mode: chosenMode,
          oversLimit: chosenOvers,
          playerTeamId: activePlayerTeam,
          opponentTeamId: opp.id,
          initialRole:
            chosenMode === 'practice' || chosenMode === 'local2p' ? 'batting' : initialRole,
          stadiumId,
          weatherSelection,
          autoplay,
          enableToss: shouldShowToss,
          enableIntro: shouldShowToss,
          customRules,
        });
      }

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [
      mode,
      careerPro.created,
      careerPro.retired,
      careerPro.contractTeamId,
      playerTeamId,
      opponentTeamId,
      customRules,
      overs,
      autoplay,
      tournamentFormat,
      tournamentTeamCount,
      tournamentTeamIds,
      tournamentLegs,
      resizeTournamentTeamIds,
      stadiumId,
      weatherSelection,
      initialRole,
    ],
  );

  const handleChangeTournamentTeamCount = useCallback(
    (nextCount: number) => {
      setTournamentTeamCount(nextCount);
      setTournamentTeamIds((prev) =>
        resizeTournamentTeamIds(prev, nextCount, playerTeamId, opponentTeamId),
      );
    },
    [opponentTeamId, playerTeamId, resizeTournamentTeamIds],
  );

  const handleChangeTournamentFormat = (nextFormat: TournamentFormat) => {
    setTournamentFormat(nextFormat);
    const meta = TOURNAMENT_FORMATS.find((f) => f.id === nextFormat);
    if (meta) {
      handleChangeTournamentTeamCount(meta.defaultTeams);
      if (!meta.supportsLegs) {
        setTournamentLegs(1);
      }
    }
  };

  const handleChangeStadium = (nextStadium: StadiumId) => {
    setStadiumId(nextStadium);
    controllerRef.current?.setStadium(nextStadium);
  };

  const handleChangeWeatherSelection = (nextWeather: WeatherSelection) => {
    setWeatherSelection(nextWeather);
    controllerRef.current?.setWeatherSelection(nextWeather);
  };

  const handleChangeAutoplay = (enabled: boolean) => {
    setAutoplay(enabled);
    controllerRef.current?.setAutoplay(enabled);
  };

  const handleToggleAutoplay = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.toggleAutoplay();
    setAutoplay(ctrl.autoplay);
  }, []);

  // Support ?autostart=1 query param
  useEffect(() => {
    const ctrl = controllerRef.current!;
    if (import.meta.env.DEV) {
      (window as unknown as { __cricketCtrl?: CricketMatchController }).__cricketCtrl = ctrl;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      ctrl.startNewMatch({
        mode: 'quick',
        oversLimit: 2,
        playerTeamId: TEAMS[0].id,
        opponentTeamId: TEAMS[1].id,
        initialRole: 'batting',
        enableToss: false,
        enableIntro: false,
      });
    }
  }, []);

  // Mount & switch 3D WebGL vs 2D Canvas renderer cleanly
  const desiredBackend = resolveRenderBackend(renderPref, caps);

  useEffect(() => {
    const host = canvasHostRef.current;
    const ctrl = controllerRef.current!;
    if (!host) return;

    engine3dRef.current?.dispose();
    engine3dRef.current = null;
    renderer2dRef.current?.dispose();
    renderer2dRef.current = null;
    host.innerHTML = '';

    if (desiredBackend === 'canvas2d') {
      try {
        renderer2dRef.current = new CricketRenderer2D(host, ctrl);
        setActiveBackend('canvas2d');
      } catch {
        renderer2dRef.current = null;
      }
    } else {
      try {
        engine3dRef.current = new CricketEngine3D({
          container: host,
          controller: ctrl,
          caps,
          quality,
          cameraPreset,
          onBackendReady: (backend) => setActiveBackend(backend),
          onFallbackTo2D: () => {
            engine3dRef.current?.dispose();
            engine3dRef.current = null;
            setRenderPref('canvas2d');
            setActiveBackend('canvas2d');
          },
        });
      } catch {
        engine3dRef.current?.dispose();
        engine3dRef.current = null;
        setRenderPref('canvas2d');
        setActiveBackend('canvas2d');
      }
    }

    return () => {
      engine3dRef.current?.dispose();
      engine3dRef.current = null;
      renderer2dRef.current?.dispose();
      renderer2dRef.current = null;
    };
    // Only re-initialize renderer when switching between 2D and 3D backend
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desiredBackend]);

  // Update quality & camera without recreating WebGL context
  useEffect(() => {
    engine3dRef.current?.setQuality(quality);
  }, [quality]);

  useEffect(() => {
    engine3dRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  // Unified Keyboard Input Handling honoring configurable keyBindings
  useEffect(() => {
    const ctrl = controllerRef.current!;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      const anyModalOpen =
        careerProOpen ||
        teamManagerOpen ||
        settingsOpen ||
        scorecardModal.open;

      if (e.key === 'Escape' && anyModalOpen) {
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        if (scorecardModal.open) {
          const wasAutoPaused = scorecardModal.autoPaused;
          setScorecardModal((prev) => ({ ...prev, open: false, autoPaused: false }));
          if (wasAutoPaused && ctrl.screen === 'paused') {
            ctrl.setScreen('playing');
          }
        } else {
          setCareerProOpen(false);
          setTeamManagerOpen(false);
          setSettingsOpen(false);
        }
        return;
      }

      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (anyModalOpen) {
        return;
      }

      const key = e.key.toLowerCase();
      const kb = ctrl.settings.keyBindings;

      if (ctrl.screen === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startMatch();
        }
        return;
      }

      const isPreMatchOverlay = ctrl.phase === 'toss' || ctrl.phase === 'broadcast_intro';

      if (e.key === 'Escape' || key === 'p') {
        if (isPreMatchOverlay) return;
        e.preventDefault();
        if (ctrl.screen === 'playing') ctrl.setScreen('paused');
        else if (ctrl.screen === 'paused') ctrl.setScreen('playing');
        return;
      }

      if (key === 'm') {
        const nextMuted = cricketAudio.toggleMute();
        setMuted(nextMuted);
        return;
      }

      if (key === 'r' && (ctrl.screen === 'playing' || ctrl.screen === 'paused')) {
        if (isPreMatchOverlay) return;
        e.preventDefault();
        startMatch(ctrl.mode);
        return;
      }

      if (ctrl.screen !== 'playing' || isPreMatchOverlay) return;

      if (key === 'c') {
        setCameraPreset((prev) => CAMERA_ORDER[(CAMERA_ORDER.indexOf(prev) + 1) % CAMERA_ORDER.length]);
        return;
      }

      if (key === 'u') {
        e.preventDefault();
        handleToggleAutoplay();
        return;
      }

      if (e.key === ' ' || e.key === 'Enter' || key === kb.swing) {
        e.preventDefault();
        cricketAudio.unlock();
        ctrl.triggerPrimaryAction();
        return;
      }

      if (ctrl.playerRole === 'batting') {
        if (key === kb.aimLeft || key === 'a' || e.key === 'ArrowLeft') {
          ctrl.adjustShotAngle(-18);
        } else if (key === kb.aimRight || key === 'd' || e.key === 'ArrowRight') {
          ctrl.adjustShotAngle(18);
        } else if (key === 'w' || e.key === 'ArrowUp') {
          ctrl.setShotAngle(0);
        } else if (e.key === 'Shift' || key === kb.loft) {
          ctrl.toggleLofted();
        } else if (key === kb.footwork || key === 'f') {
          ctrl.setFootwork(ctrl.footwork === 'front' ? 'back' : 'front');
        } else if (key === kb.runCall || key === 'e') {
          if (ctrl.runningState.runInProgress) ctrl.cancelManualRun();
          else ctrl.callManualRun();
        }
      } else {
        if (key === kb.aimLeft || key === 'a' || e.key === 'ArrowLeft') ctrl.adjustBowlingTarget(-0.14, 0);
        else if (key === kb.aimRight || key === 'd' || e.key === 'ArrowRight') ctrl.adjustBowlingTarget(0.14, 0);
        else if (key === 'w' || e.key === 'ArrowUp') ctrl.adjustBowlingTarget(0, -0.8);
        else if (key === 's' || key === 'ArrowDown') ctrl.adjustBowlingTarget(0, 0.8);
        else if (key === kb.dive || key === 'q') ctrl.triggerFielderDive();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    startMatch,
    handleToggleAutoplay,
    careerProOpen,
    teamManagerOpen,
    settingsOpen,
    scorecardModal.open,
    scorecardModal.autoPaused,
  ]);

  const handleCycleCamera = () => {
    setCameraPreset((prev) => CAMERA_ORDER[(CAMERA_ORDER.indexOf(prev) + 1) % CAMERA_ORDER.length]);
  };

  const handleToggleMute = () => {
    cricketAudio.unlock();
    setMuted(cricketAudio.toggleMute());
  };

  const handleToggle2D = () => {
    setRenderPref((prev) => (prev === 'canvas2d' || activeBackend === 'canvas2d' ? 'auto' : 'canvas2d'));
  };

  const handleExitToTitle = () => {
    setScorecardModal({ open: false, tab: 'overview', autoPaused: false });
    controllerRef.current!.setScreen('title');
  };

  const openScorecard = (tab: ScorecardTab) => {
    const ctrl = controllerRef.current!;
    const shouldAutoPause = ctrl.screen === 'playing';
    if (shouldAutoPause) {
      ctrl.setScreen('paused');
    }
    setScorecardModal({ open: true, tab, autoPaused: shouldAutoPause });
  };

  const closeScorecard = useCallback(() => {
    const ctrl = controllerRef.current!;
    const wasAutoPaused = scorecardModal.autoPaused;
    setScorecardModal((prev) => ({ ...prev, open: false, autoPaused: false }));
    if (wasAutoPaused && ctrl.screen === 'paused') {
      ctrl.setScreen('playing');
    }
  }, [scorecardModal.autoPaused]);

  return (
    <main className="relative w-full h-dvh overflow-hidden bg-[#0b1c15]">
      {/* Dedicated isolated WebGL/2D Canvas mount container */}
      <div
        ref={canvasHostRef}
        className={`absolute inset-0 w-full h-full ${
          snapshot.screen === 'playing' &&
          snapshot.playerRole === 'bowling' &&
          snapshot.phase === 'pre_delivery'
            ? 'cursor-crosshair'
            : ''
        }`}
        onClick={() => {
          if (
            snapshot.screen === 'playing' &&
            snapshot.phase !== 'toss' &&
            snapshot.phase !== 'broadcast_intro' &&
            snapshot.playerRole === 'batting'
          ) {
            cricketAudio.unlock();
            controllerRef.current?.triggerPrimaryAction();
          }
        }}
      />

      {snapshot.screen === 'title' && (
        <TitleScreen
          mode={mode}
          overs={overs}
          tournamentFormat={tournamentFormat}
          tournamentTeamCount={tournamentTeamCount}
          tournamentTeamIds={tournamentTeamIds}
          tournamentLegs={tournamentLegs}
          playerTeamId={playerTeamId}
          opponentTeamId={opponentTeamId}
          stadiumId={stadiumId}
          weatherSelection={weatherSelection}
          initialRole={initialRole}
          autoplay={autoplay}
          renderPref={renderPref}
          quality={quality}
          caps={caps}
          difficulty={snapshot.difficulty}
          difficultySetting={settings.difficultyLevel}
          teams={effectiveTeams}
          onChangeMode={setMode}
          onChangeOvers={setOvers}
          onChangeTournamentFormat={handleChangeTournamentFormat}
          onChangeTournamentTeamCount={handleChangeTournamentTeamCount}
          onToggleTournamentTeam={handleToggleTournamentTeam}
          onChangeTournamentLegs={setTournamentLegs}
          onChangeTeam={handleChangePlayerTeam}
          onChangeOpponentTeam={handleChangeOpponentTeam}
          onChangeStadium={handleChangeStadium}
          onChangeWeatherSelection={handleChangeWeatherSelection}
          onChangeRole={setInitialRole}
          onChangeAutoplay={handleChangeAutoplay}
          onChangeRenderPref={setRenderPref}
          onChangeQuality={setQuality}
          onChangeDifficultySetting={handleChangeDifficultyLevel}
          onToggleDda={() => controllerRef.current?.setDdaEnabled(!snapshot.difficulty.enabled)}
          onOpenCareerStats={() => openScorecard('career')}
          onOpenCareerPro={() => setCareerProOpen(true)}
          onOpenTeamManager={() => setTeamManagerOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onStart={() => startMatch()}
        />
      )}

      {snapshot.screen === 'playing' && (
        <>
          <MatchHud
            snapshot={snapshot}
            cameraPreset={cameraPreset}
            activeBackend={activeBackend}
            muted={muted}
            onCycleCamera={handleCycleCamera}
            onToggleMute={handleToggleMute}
            onTogglePause={() => controllerRef.current?.setScreen('paused')}
            onOpenScorecard={() => openScorecard('overview')}
            onOpenTournamentHub={() => openScorecard('tournament')}
            onRestart={() => startMatch(snapshot.mode)}
            onToggle2DMode={handleToggle2D}
            onToggleAutoplay={handleToggleAutoplay}
            onCycleAutoplaySpeed={() => controllerRef.current?.cycleAutoplaySpeed()}
            onAdjustShotAngle={(d) => controllerRef.current?.adjustShotAngle(d)}
            onSetShotAngle={(deg) => controllerRef.current?.setShotAngle(deg)}
            onToggleLofted={() => controllerRef.current?.toggleLofted()}
            onSetFootwork={(f) => controllerRef.current?.setFootwork(f)}
            onSetShotStyle={(s) => controllerRef.current?.setShotStyle(s)}
            onSetBattingStance={(st) => controllerRef.current?.setBattingStance(st)}
            onCallRun={() => controllerRef.current?.callManualRun()}
            onCancelRun={() => controllerRef.current?.cancelManualRun()}
            onSelectDeliveryType={(t) => controllerRef.current?.selectDeliveryType(t)}
            onSetBowlingAction={(act) => controllerRef.current?.setBowlingAction(act)}
            onSetBowlerSlot={(slot) => controllerRef.current?.setBowlerSlot(slot)}
            onSetOpeningBatters={(s, ns) => controllerRef.current?.setOpeningBatters(s, ns)}
            onSetNextBatterSlot={(slot) => controllerRef.current?.setNextBatterSlot(slot)}
            onOpenBatterSelection={(mode) => controllerRef.current?.openBatterSelection(mode)}
            onConfirmBatterSelection={() => controllerRef.current?.confirmBatterSelection()}
            onSetBowlingTarget={(x, z) => controllerRef.current?.setBowlingTarget(x, z)}
            onSetFieldPreset={(p) => controllerRef.current?.setFieldPreset(p)}
            onSelectFielder={(id) => controllerRef.current?.selectFielder(id)}
            onMoveCustomFielder={(id, x, z) => controllerRef.current?.moveCustomFielder(id, x, z)}
            onApplyCustomFieldLayout={(positions) => controllerRef.current?.applyCustomFieldLayout(positions)}
            onMirrorField={() => controllerRef.current?.mirrorFieldOffLeg()}
            onTriggerDive={() => controllerRef.current?.triggerFielderDive()}
            onThrowToEnd={(end) => controllerRef.current?.throwBallToEnd(end)}
            onDeclareInnings={() => controllerRef.current?.declareTestInnings()}
            onPrimaryAction={() => {
              cricketAudio.unlock();
              controllerRef.current?.triggerPrimaryAction();
            }}
          />

          <Local2PHandoffBanner label={snapshot.local2pTurnLabel} />
          <MilestoneBroadcastCard snapshot={snapshot} />

          {snapshot.phase === 'toss' && (
            <CoinTossOverlay
              snapshot={snapshot}
              onCallToss={(call) => controllerRef.current?.callToss(call)}
              onChooseDecision={(role) => controllerRef.current?.chooseTossDecision(role)}
              onProceedAfterToss={() => controllerRef.current?.proceedAfterToss()}
              onSkipToss={() => controllerRef.current?.skipToss()}
            />
          )}

          {snapshot.phase === 'broadcast_intro' && (
            <BroadcastIntroOverlay
              snapshot={snapshot}
              onStartMatch={() => controllerRef.current?.dismissBroadcastIntro()}
              onSetOpeningBatters={(s, ns) => controllerRef.current?.setOpeningBatters(s, ns)}
              onSetBowlerSlot={(slot) => controllerRef.current?.setBowlerSlot(slot)}
            />
          )}
        </>
      )}

      {snapshot.screen === 'paused' && !scorecardModal.open && (
        <PauseModal
          quality={quality}
          renderPref={renderPref}
          activeBackend={activeBackend}
          autoplay={snapshot.autoplay}
          difficulty={snapshot.difficulty}
          onResume={() => controllerRef.current?.setScreen('playing')}
          onRestart={() => startMatch(snapshot.mode)}
          onExitToTitle={handleExitToTitle}
          onChangeQuality={setQuality}
          onChangeRenderPref={setRenderPref}
          onToggleAutoplay={handleToggleAutoplay}
          onToggleDda={() => controllerRef.current?.setDdaEnabled(!snapshot.difficulty.enabled)}
          onResetDda={() => controllerRef.current?.resetDifficultyProfile()}
        />
      )}

      {snapshot.screen === 'gameover' && (
        <GameOverModal
          snapshot={snapshot}
          onPlayAgain={() => startMatch(snapshot.mode)}
          onStartSuperOver={() => controllerRef.current?.startSuperOver()}
          onNextTournamentMatch={() => controllerRef.current?.advanceToNextTournamentMatch()}
          onOpenTournamentHub={() => openScorecard('tournament')}
          onOpenScorecard={() => openScorecard('overview')}
          onOpenReport={() => openScorecard('report')}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {scorecardModal.open && (
        <ScorecardModal
          snapshot={snapshot}
          careerStats={controllerRef.current!.careerStats}
          defaultTab={scorecardModal.tab}
          onResetCareerStats={() => controllerRef.current?.resetCareerStats()}
          onSimulateNextTournamentMatch={() => controllerRef.current?.simulateNextTournamentMatch()}
          onSimulateRemainingTournamentMatches={() => controllerRef.current?.simulateRemainingTournamentMatches()}
          onClose={closeScorecard}
        />
      )}

      {careerProOpen && (
        <CareerProModal
          careerPro={careerPro}
          onUpdate={handleUpdateCareerPro}
          onStartCareerMatch={(teamId) => {
            setMode('career');
            setPlayerTeamId(teamId);
            startMatch('career', teamId);
          }}
          onClose={() => setCareerProOpen(false)}
        />
      )}

      {teamManagerOpen && (
        <TeamManagerModal
          customizations={teamCustomizations}
          onSave={handleSaveTeamCustomizations}
          onClose={() => setTeamManagerOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          customRules={customRules}
          onUpdateSettings={handleUpdateSettings}
          onUpdateCustomRules={handleUpdateCustomRules}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
