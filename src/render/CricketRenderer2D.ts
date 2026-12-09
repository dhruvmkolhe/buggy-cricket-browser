import { computePitchMarkerVisualState } from '../game/bowlingUi';
import type { CricketMatchController } from '../game/matchController';
import { DELIVERY_PRESETS, PITCH_CONSTANTS, clamp } from '../game/physics';
import { getStadiumById } from '../game/stadiums';

export class CricketRenderer2D {
  private container: HTMLElement;
  private controller: CricketMatchController;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private frameId = 0;
  private timeoutId = 0;
  private disposed = false;
  private pausedFrameDrawn = false;
  private lastTimeMs = performance.now();
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, controller: CricketMatchController) {
    this.container = container;
    this.controller = controller;
    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.canvas.setAttribute('data-testid', 'cricket-2d-canvas');
    this.container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D Canvas context unavailable');
    }
    this.ctx = ctx;

    this.resizeObserver = new ResizeObserver(() => {
      this.pausedFrameDrawn = false;
      this.resize();
    });
    this.resizeObserver.observe(this.container);
    this.resize();

    this.lastTimeMs = performance.now();
    this.tick();
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.lastTimeMs) / 1000, 0.001), 0.05);
    this.lastTimeMs = now;

    if (this.controller.screen === 'paused' || this.controller.screen === 'gameover') {
      if (!this.pausedFrameDrawn) {
        this.draw();
        this.pausedFrameDrawn = true;
      }
      this.timeoutId = window.setTimeout(() => {
        if (!this.disposed) this.frameId = requestAnimationFrame(this.tick);
      }, 100);
      return;
    }

    this.pausedFrameDrawn = false;
    this.controller.step(dt);
    this.draw();
    this.frameId = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const ctx = this.ctx;
    const ctrl = this.controller;
    const snap = ctrl.getSnapshot();
    const stadium = getStadiumById(ctrl.stadiumId);

    // Stadium outer background
    ctx.fillStyle = stadium.outerParkColor;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const fieldRadiusPx = Math.min(w, h) * 0.42;
    const scale = fieldRadiusPx / PITCH_CONSTANTS.boundaryRadius; // px per meter

    // World to screen: (+X = right, +Z = bottom/batter end, -Z = top/bowler end)
    const toScreen = (wx: number, wz: number) => ({
      x: cx + wx * scale,
      y: cy + wz * scale,
    });

    // Stadium seating ring
    ctx.beginPath();
    ctx.arc(cx, cy, fieldRadiusPx * 1.18, 0, Math.PI * 2);
    ctx.fillStyle = stadium.bowlColor;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = stadium.accentColor;
    ctx.stroke();

    // Mowed concentric turf rings
    for (let r = 6; r >= 1; r--) {
      ctx.beginPath();
      ctx.arc(cx, cy, fieldRadiusPx * (r / 6) * 1.06, 0, Math.PI * 2);
      ctx.fillStyle = r % 2 === 0 ? stadium.turfSecondary : stadium.turfPrimary;
      ctx.fill();
    }

    // Boundary rope
    ctx.beginPath();
    ctx.arc(cx, cy, fieldRadiusPx, 0, Math.PI * 2);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 30-yard circle (color shifts by Powerplay compliance)
    ctx.beginPath();
    ctx.arc(cx, cy, 27.4 * scale, 0, Math.PI * 2);
    ctx.strokeStyle = !ctrl.fieldingControl.powerplayCompliant
      ? 'rgba(239, 68, 68, 0.88)'
      : ctrl.fieldingControl.powerplayActive
        ? 'rgba(56, 189, 248, 0.72)'
        : 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = ctrl.fieldingControl.powerplayActive ? 2 : 1.5;
    ctx.stroke();

    // 5-strip central cricket square (adjacent practice strips)
    const pW = PITCH_CONSTANTS.pitchHalfWidth * 2 * scale;
    const pH = 22.56 * scale;
    for (const offsetStrip of [-2, -1, 1, 2]) {
      ctx.fillStyle = 'rgba(182, 160, 114, 0.28)';
      ctx.fillRect(cx + offsetStrip * pW * 1.04 - pW * 0.46, cy - pH * 0.5, pW * 0.92, pH);
    }

    // Rolled clay pitch rectangle (or blue rain covers during Rain Delay)
    if (ctrl.phase === 'rain_delay' || ctrl.weather.condition === 'rain_delay') {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(cx - pW * 0.6, cy - pH * 0.5, pW * 1.2, pH);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - pW * 0.6, cy - pH * 0.5, pW * 1.2, pH);
    } else {
      ctx.fillStyle = stadium.pitchColorLight;
      ctx.fillRect(cx - pW * 0.5, cy - pH * 0.5, pW, pH);
      const pitchCond = ctrl.pitchCondition;
      const pc = pitchCond.condition;
      if (pc === 'green_top') {
        ctx.fillStyle = `rgba(74, 222, 128, ${(0.22 * Math.max(0.25, 1 - pitchCond.pitchWear)).toFixed(3)})`;
        ctx.fillRect(cx - pW * 0.5, cy - pH * 0.5, pW, pH);
      } else if (pc === 'dusty') {
        ctx.fillStyle = 'rgba(217, 119, 6, 0.16)';
        ctx.fillRect(cx - pW * 0.5, cy - pH * 0.5, pW, pH);
      } else if (pc === 'cracked') {
        ctx.fillStyle = 'rgba(146, 64, 14, 0.24)';
        ctx.fillRect(cx - pW * 0.5, cy - pH * 0.5, pW, pH);
      }

      // Evolving rough patches, bowler footmarks, and ball bounce scuffs
      for (const spot of pitchCond.roughZones) {
        const pt = toScreen(spot.x, spot.z);
        ctx.fillStyle =
          spot.kind === 'footmark'
            ? `rgba(68, 44, 20, ${(0.42 * spot.intensity).toFixed(3)})`
            : spot.kind === 'rough'
              ? `rgba(110, 74, 38, ${(0.36 * spot.intensity).toFixed(3)})`
              : `rgba(92, 62, 34, ${(0.34 * spot.intensity).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          pt.x,
          pt.y,
          Math.max(2, spot.radiusX * scale),
          Math.max(2, spot.radiusZ * scale),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // Visible crack fissures on dusty/cracked pitches
      if (pitchCond.crackDensity > 0.18) {
        ctx.strokeStyle = `rgba(48, 30, 14, ${(0.35 + pitchCond.crackDensity * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        const crackCoords: Array<[number, number, number, number]> = [
          [0.45, 4.7, 0.62, 5.5],
          [-0.48, 5.2, -0.36, 6.0],
          [0.12, 4.4, -0.08, 5.1],
          [0.36, -6.9, 0.5, -7.5],
          [-0.44, 7.1, -0.3, 7.7],
        ];
        const visibleCount = Math.ceil(pitchCond.crackDensity * crackCoords.length);
        for (let i = 0; i < visibleCount; i++) {
          const [x1, z1, x2, z2] = crackCoords[i];
          const p1 = toScreen(x1, z1);
          const p2 = toScreen(x2, z2);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5;

    // Popping creases
    [-1, 1].forEach((sign) => {
      const py = cy + sign * PITCH_CONSTANTS.poppingCreaseZ * scale;
      ctx.beginPath();
      ctx.moveTo(cx - pW * 0.65, py);
      ctx.lineTo(cx + pW * 0.65, py);
      ctx.stroke();
    });

    // Stumps at both ends
    [-1, 1].forEach((sign) => {
      const sy = cy + sign * PITCH_CONSTANTS.batterStumpsZ * scale;
      const isBroken =
        (ctrl.stumpsBrokenEnd === 'batter' && sign === 1) ||
        (ctrl.stumpsBrokenEnd === 'bowler' && sign === -1);
      ctx.fillStyle = isBroken ? '#ef4444' : '#fef3c7';
      ctx.fillRect(cx - 5, sy - 2, 10, 4);
    });

    // Shot aiming line (when batting)
    if (ctrl.playerRole === 'batting' && ctrl.screen === 'playing') {
      const batterPt = toScreen(0, PITCH_CONSTANTS.batterHitZoneZ);
      const rad = (ctrl.selectedShotAngleDeg * Math.PI) / 180;
      const dx = Math.sin(rad) * 16 * scale;
      const dz = -Math.cos(rad) * 16 * scale;
      ctx.beginPath();
      ctx.moveTo(batterPt.x, batterPt.y);
      ctx.lineTo(batterPt.x + dx, batterPt.y + dz);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const deliveryCategory = DELIVERY_PRESETS[ctrl.selectedDeliveryType]?.category ?? 'pace';
    const markerVis = computePitchMarkerVisualState({
      screen: ctrl.screen,
      playerRole: ctrl.playerRole,
      phase: ctrl.phase,
      bowlerRunUpProgress: ctrl.bowlerRunUpProgress,
      deliveryCategory,
    });

    // Non-intrusive high-contrast pitch target marker
    if (markerVis.visible) {
      const aimPt = toScreen(ctrl.aimTargetX, ctrl.aimTargetZ);
      ctx.save();
      ctx.globalAlpha = markerVis.haloOpacity;
      ctx.beginPath();
      ctx.arc(aimPt.x, aimPt.y, 7.2 * markerVis.scale, 0, Math.PI * 2);
      ctx.strokeStyle = '#071510';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.globalAlpha = markerVis.ringOpacity;
      ctx.beginPath();
      ctx.arc(aimPt.x, aimPt.y, 5.6 * markerVis.scale, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = markerVis.innerPipOpacity;
      ctx.beginPath();
      ctx.arc(aimPt.x, aimPt.y, 2.8 * markerVis.scale, 0, Math.PI * 2);
      ctx.fillStyle = markerVis.accentHex;
      ctx.fill();
      ctx.restore();
    }

    // Subtle dashed predicted trajectory arc preview
    if (
      ctrl.screen === 'playing' &&
      ctrl.settings.showTrajectoryPreview &&
      markerVis.previewOpacity > 0.02 &&
      (ctrl.phase === 'pre_delivery' || ctrl.phase === 'run_up')
    ) {
      const pred = ctrl.getPredictedTrajectory();
      if (pred.length > 1) {
        ctx.save();
        ctx.globalAlpha = markerVis.previewOpacity;
        ctx.beginPath();
        pred.forEach((p, idx) => {
          const tp = toScreen(p.x, p.z);
          if (idx === 0) ctx.moveTo(tp.x, tp.y);
          else ctx.lineTo(tp.x, tp.y);
        });
        ctx.strokeStyle = markerVis.accentHex;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // Draw Fielders & Bowler
    for (const f of ctrl.fielders) {
      let fx = f.pos.x;
      let fz = f.pos.z;
      if (f.role === 'bowler') {
        const startZ = ctrl.getBowlerStartZ();
        const relX = ctrl.getBowlerReleaseX();
        const bodyX = relX >= 0 ? relX + 0.22 : relX - 0.22;
        if (ctrl.phase === 'pre_delivery') {
          fx = bodyX;
          fz = startZ;
        } else if (ctrl.phase === 'run_up') {
          fz = startZ + ctrl.bowlerRunUpProgress * (-9.85 - startZ);
          fx = bodyX;
        } else if (ctrl.bowlerFollowThroughTimer >= 0 && ctrl.bowlerFollowThroughTimer < 1.25) {
          const ft = Math.min(1, ctrl.bowlerFollowThroughTimer / 1.15);
          const ease = 1 - (1 - ft) * (1 - ft);
          fx = bodyX + (bodyX >= 0 ? 0.44 : -0.44) * ease;
          fz = -9.85 + (-6.95 - -9.85) * ease;
        }
      }
      const pt = toScreen(fx, fz);
      if (ctrl.fieldingControl.selectedFielderId === f.id) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (f.diving) {
        ctx.beginPath();
        if (f.actionVariant === 'boundary_slide' || f.locomotionState === 'slide') {
          ctx.arc(pt.x, pt.y, 12, 0, Math.PI * 2);
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else if (f.actionVariant === 'dive_catch' || f.locomotionState === 'dive_catch') {
          ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 8.5, 0, Math.PI * 2);
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      } else if ((f.throwTimer ?? 0) > 0 && f.actionVariant === 'direct_hit_throw') {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, f.role === 'keeper' ? 6 : 5, 0, Math.PI * 2);
      ctx.fillStyle = snap.bowlingTeam.primaryColor;
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Live direct-hit throw line to target stumps
    if (ctrl.activeThrowAttempt?.active) {
      const startPt = toScreen(ctrl.activeThrowAttempt.startX, ctrl.activeThrowAttempt.startZ);
      const tgtPt = toScreen(ctrl.activeThrowAttempt.targetX, ctrl.activeThrowAttempt.targetZ);
      ctx.beginPath();
      ctx.moveTo(startPt.x, startPt.y);
      ctx.lineTo(tgtPt.x, tgtPt.y);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw Batter & Non-striker (including active sprint progress between creases)
    const isRunning = ctrl.runningState.runInProgress || ctrl.runningState.active;
    const batterWorldZ = isRunning
      ? PITCH_CONSTANTS.batterHitZoneZ +
        (-PITCH_CONSTANTS.poppingCreaseZ - PITCH_CONSTANTS.batterHitZoneZ) *
          ctrl.runningState.batterProgress
      : PITCH_CONSTANTS.batterHitZoneZ;
    const nonStrikerWorldZ = isRunning
      ? -PITCH_CONSTANTS.poppingCreaseZ +
        (PITCH_CONSTANTS.batterHitZoneZ - -PITCH_CONSTANTS.poppingCreaseZ) *
          ctrl.runningState.nonStrikerProgress
      : -PITCH_CONSTANTS.poppingCreaseZ;

    const isSwinging = ctrl.batterSwingTimer > 0;
    const shotVis = ctrl.activeShotVisual;
    const strideX = isSwinging && (shotVis.shotStyle === 'pull' || shotVis.shotStyle === 'hook' || shotVis.shotStyle === 'cut' || shotVis.shotStyle === 'late_cut' || shotVis.shotStyle === 'upper_cut')
      ? -0.22
      : isSwinging && (shotVis.shotStyle === 'cover_drive')
        ? 0.12
        : 0;
    const strideZ = isSwinging
      ? shotVis.footwork === 'back'
        ? 0.24
        : -0.36
      : 0;

    const batPt = toScreen(-0.3 + strideX, batterWorldZ + strideZ);
    ctx.beginPath();
    ctx.arc(batPt.x, batPt.y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = snap.battingTeam.primaryColor;
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Directional shot-style bat blade + sweep arc
    if (isSwinging) {
      const p = clamp(1 - ctrl.batterSwingTimer / Math.max(0.25, shotVis.durationSec), 0, 1);
      const aimRad = (shotVis.directionDeg * Math.PI) / 180;
      const centerAngle = aimRad - Math.PI * 0.5;
      const arcSpan =
        shotVis.shotStyle === 'defensive'
          ? 0.45
          : shotVis.shotStyle === 'sweep' || shotVis.shotStyle === 'reverse_sweep' || shotVis.shotStyle === 'pull' || shotVis.shotStyle === 'hook'
            ? 1.75
            : 1.15;
      ctx.beginPath();
      ctx.arc(batPt.x, batPt.y, 13, centerAngle - arcSpan * 0.5, centerAngle + arcSpan * 0.5);
      ctx.strokeStyle =
        shotVis.shotStyle === 'sweep' || shotVis.shotStyle === 'reverse_sweep' || shotVis.shotStyle === 'paddle_sweep'
          ? '#38bdf8'
          : shotVis.shotStyle === 'defensive'
            ? '#34d399'
            : '#fde68a';
      ctx.lineWidth = 3;
      ctx.stroke();

      const sweepT = Math.sin(Math.min(1, p * 1.45) * Math.PI * 0.5);
      const bladeAngle = centerAngle - arcSpan * 0.5 + sweepT * arcSpan;
      ctx.beginPath();
      ctx.moveTo(batPt.x, batPt.y);
      ctx.lineTo(batPt.x + Math.cos(bladeAngle) * 14, batPt.y + Math.sin(bladeAngle) * 14);
      ctx.strokeStyle = '#ead3a7';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    const nsPt = toScreen(1.1, nonStrikerWorldZ);
    ctx.beginPath();
    ctx.arc(nsPt.x, nsPt.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = snap.battingTeam.primaryColor;
    ctx.fill();

    // Draw Umpire behind bowler stumps with signal indicator
    const umpPt = toScreen(-0.45, -12.6);
    ctx.beginPath();
    ctx.arc(umpPt.x, umpPt.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (ctrl.umpire.signal !== 'idle') {
      ctx.beginPath();
      ctx.arc(umpPt.x, umpPt.y, 10, 0, Math.PI * 2);
      ctx.strokeStyle =
        ctrl.umpire.signal === 'out'
          ? '#ef4444'
          : ctrl.umpire.signal === 'not_out'
            ? '#34d399'
            : '#fbbf24';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Ball trajectory trail
    const ball = ctrl.ball;
    if (ball.trail.length > 1) {
      ctx.beginPath();
      ball.trail.forEach((p, idx) => {
        const tp = toScreen(p.x, p.z);
        if (idx === 0) ctx.moveTo(tp.x, tp.y);
        else ctx.lineTo(tp.x, tp.y);
      });
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Ball shadow & elevated ball disc
    let renderBallX = ball.pos.x;
    let renderBallY = ball.pos.y;
    let renderBallZ = ball.pos.z;
    if (
      (ctrl.phase === 'dead_ball' || ctrl.phase === 'umpire_appeal') &&
      !ball.active &&
      !ctrl.activeThrowAttempt?.active
    ) {
      const holder = ctrl.fielders.find((f) => f.hasBall);
      if (holder) {
        const yaw = holder.headingAngle ?? 0;
        renderBallX = holder.pos.x + -Math.sin(yaw) * 0.28;
        renderBallZ = holder.pos.z + -Math.cos(yaw) * 0.28;
        renderBallY = Math.max(ball.pos.y, 1.05);
      }
    }
    const bShadow = toScreen(renderBallX, renderBallZ);
    ctx.beginPath();
    ctx.arc(bShadow.x, bShadow.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    const heightLift = clamp(renderBallY * 4.5, 0, 36);
    const ballSize = 4 + clamp(renderBallY * 0.45, 0, 5);
    ctx.beginPath();
    ctx.arc(bShadow.x, bShadow.y - heightLift, ballSize, 0, Math.PI * 2);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Celebratory pulse rings in 2D view
    if (ctrl.activeCelebration) {
      const progress = 1 - ctrl.activeCelebration.remainingSec / Math.max(0.1, ctrl.activeCelebration.durationSec);
      const ringRadius = fieldRadiusPx * (0.25 + ((progress * 2.2) % 1) * 0.92);
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle =
        ctrl.activeCelebration.type === 'wicket' || ctrl.activeCelebration.type === 'hattrick'
          ? 'rgba(239, 68, 68, 0.55)'
          : 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Dynamic weather mist & falling rain streaks
    if (ctrl.weather.visibilityFactor < 0.98) {
      const mistAlpha = clamp((1 - ctrl.weather.visibilityFactor) * 0.36, 0, 0.28);
      ctx.fillStyle = `rgba(148, 163, 184, ${mistAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (ctrl.weather.rainIntensity > 0.05) {
      const dropCount = Math.round(65 * ctrl.weather.rainIntensity);
      const tPhase = (performance.now() * 0.001 * 420) % h;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < dropCount; i++) {
        const rx = ((i * 97 + tPhase * 0.25) % (w + 40)) - 20;
        const ry = (i * 61 + tPhase) % h;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 14);
      }
      ctx.stroke();
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timeoutId);
    this.resizeObserver.disconnect();
    this.canvas.remove();
  }
}
