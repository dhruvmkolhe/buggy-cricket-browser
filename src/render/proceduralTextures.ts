import * as THREE from 'three';
import { buildPitchConditionState } from '../game/pitchCondition';
import { getStadiumById } from '../game/stadiums';
import type { PitchConditionState, StadiumConfig } from '../game/types';

export interface StadiumTextures {
  outfieldMap: THREE.CanvasTexture;
  pitchSquareMap: THREE.CanvasTexture;
  pitchMap: THREE.CanvasTexture;
  pitchBumpMap: THREE.CanvasTexture;
  ballMap: THREE.CanvasTexture;
  ballBumpMap: THREE.CanvasTexture;
  boundaryBannerMap: THREE.CanvasTexture;
  scoreboardMap: THREE.CanvasTexture;
  shadowDiscMap: THREE.CanvasTexture;
  updatePitchTextures: (pitchState: PitchConditionState, stadium?: StadiumConfig) => void;
}

interface CrackHub {
  x: number;
  z: number;
  angle: number;
  length: number;
  branches: number;
  seed: number;
}

const CRACK_HUBS: CrackHub[] = [
  // Good-length & back-of-length spinner / seamer roughs
  { x: 0.48, z: 4.8, angle: 0.35, length: 0.56, branches: 3, seed: 11 },
  { x: 0.62, z: 5.55, angle: -0.45, length: 0.62, branches: 4, seed: 23 },
  { x: 0.34, z: 5.15, angle: 0.92, length: 0.48, branches: 3, seed: 37 },
  { x: -0.52, z: 5.4, angle: -0.68, length: 0.58, branches: 3, seed: 41 },
  { x: -0.42, z: 6.1, angle: 0.42, length: 0.50, branches: 3, seed: 53 },
  { x: 0.14, z: 4.4, angle: 1.15, length: 0.42, branches: 2, seed: 67 },
  { x: -0.18, z: 3.9, angle: -1.05, length: 0.46, branches: 2, seed: 71 },
  { x: 0.72, z: 4.1, angle: 0.28, length: 0.44, branches: 3, seed: 83 },
  { x: -0.68, z: 4.75, angle: -0.32, length: 0.50, branches: 3, seed: 97 },
  // Short-of-a-length & back-foot zones
  { x: 0.25, z: 1.9, angle: 0.74, length: 0.48, branches: 2, seed: 109 },
  { x: -0.28, z: 2.35, angle: -0.88, length: 0.44, branches: 2, seed: 113 },
  { x: 0.58, z: 1.1, angle: 0.52, length: 0.42, branches: 2, seed: 127 },
  { x: -0.62, z: 0.45, angle: -0.44, length: 0.46, branches: 2, seed: 139 },
  // Bowler's follow-through & fuller yorker length
  { x: 0.44, z: -6.9, angle: 0.22, length: 0.58, branches: 3, seed: 149 },
  { x: 0.36, z: -7.5, angle: -0.36, length: 0.52, branches: 3, seed: 157 },
  { x: -0.46, z: 7.25, angle: 0.48, length: 0.52, branches: 3, seed: 163 },
  { x: 0.08, z: 7.65, angle: 1.25, length: 0.40, branches: 2, seed: 173 },
  { x: -0.12, z: 8.15, angle: -1.18, length: 0.38, branches: 2, seed: 181 },
  // Mid-pitch baking fissures (emerge late in match)
  { x: 0.04, z: -1.6, angle: 0.65, length: 0.52, branches: 3, seed: 193 },
  { x: -0.16, z: -3.2, angle: -0.78, length: 0.48, branches: 2, seed: 199 },
  { x: 0.85, z: 6.45, angle: 0.19, length: 0.45, branches: 3, seed: 211 },
  { x: -0.88, z: 6.65, angle: -0.25, length: 0.45, branches: 3, seed: 223 },
  { x: 0.42, z: -5.2, angle: 0.54, length: 0.44, branches: 2, seed: 229 },
  { x: -0.38, z: -5.8, angle: -0.58, length: 0.42, branches: 2, seed: 241 },
];

function seededNoise(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function createStadiumTextures(
  maxAnisotropy: number,
  stadium: StadiumConfig = getStadiumById('championship'),
): StadiumTextures {
  // 1. Outfield mowed concentric + radial turf texture
  const turfCanvas = document.createElement('canvas');
  turfCanvas.width = 1024;
  turfCanvas.height = 1024;
  const tCtx = turfCanvas.getContext('2d')!;
  const cx = 512;
  const cy = 512;

  tCtx.fillStyle = stadium.turfSecondary;
  tCtx.fillRect(0, 0, 1024, 1024);

  // Concentric mowed rings
  for (let r = 500; r > 20; r -= 32) {
    const isLight = Math.floor(r / 32) % 2 === 0;
    tCtx.beginPath();
    tCtx.arc(cx, cy, r, 0, Math.PI * 2);
    tCtx.fillStyle = isLight ? stadium.turfPrimary : stadium.turfSecondary;
    tCtx.fill();
  }

  // Subtle mowed grass grain
  tCtx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 4000; i++) {
    const x = (i * 197) % 1024;
    const y = (i * 353) % 1024;
    tCtx.fillRect(x, y, 2, 5);
  }

  // Crisp 30-yard inner fielding circle
  tCtx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
  tCtx.lineWidth = 4;
  tCtx.beginPath();
  tCtx.arc(cx, cy, 200, 0, Math.PI * 2);
  tCtx.stroke();

  const outfieldMap = new THREE.CanvasTexture(turfCanvas);
  outfieldMap.colorSpace = THREE.SRGBColorSpace;
  outfieldMap.anisotropy = maxAnisotropy;

  // 1b. 5-strip central cricket square (16.2m x 23.6m, centered beneath main strip)
  const sqCanvas = document.createElement('canvas');
  sqCanvas.width = 512;
  sqCanvas.height = 512;
  const sqCtx = sqCanvas.getContext('2d')!;
  sqCtx.fillStyle = stadium.turfPrimary;
  sqCtx.fillRect(0, 0, 512, 512);

  // Subtle grass mowing stripes across the square apron
  for (let i = 0; i < 16; i++) {
    sqCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.035)' : 'rgba(0, 0, 0, 0.045)';
    sqCtx.fillRect(0, i * 32, 512, 32);
  }

  // 5 adjacent rolled pitch strips across the 16.2m square (each strip ~3.05m wide)
  const stripColors = [
    'rgba(164, 149, 102, 0.42)',
    'rgba(182, 160, 114, 0.56)',
    'rgba(194, 166, 122, 0.68)',
    'rgba(176, 155, 110, 0.54)',
    'rgba(156, 144, 98, 0.40)',
  ];
  for (let s = 0; s < 5; s++) {
    const sx = Math.round((s / 5) * 512) + 4;
    const sw = Math.round(512 / 5) - 8;
    sqCtx.fillStyle = stripColors[s];
    sqCtx.fillRect(sx, 14, sw, 484);

    // Strip border mower line
    sqCtx.strokeStyle = 'rgba(25, 62, 32, 0.36)';
    sqCtx.lineWidth = 2;
    sqCtx.strokeRect(sx, 14, sw, 484);

    // Faint faded practice creases on dormant outer strips
    if (s !== 2) {
      sqCtx.strokeStyle = 'rgba(248, 250, 252, 0.16)';
      sqCtx.lineWidth = 2;
      [68, 444].forEach((cyLine) => {
        sqCtx.beginPath();
        sqCtx.moveTo(sx + 8, cyLine);
        sqCtx.lineTo(sx + sw - 8, cyLine);
        sqCtx.stroke();
      });
    }
  }

  // Fine square turf speckles
  for (let i = 0; i < 1400; i++) {
    const x = (i * 131) % 512;
    const y = (i * 277) % 512;
    sqCtx.fillStyle = i % 2 === 0 ? 'rgba(40, 68, 32, 0.12)' : 'rgba(235, 224, 190, 0.08)';
    sqCtx.fillRect(x, y, 2, 3);
  }

  const pitchSquareMap = new THREE.CanvasTexture(sqCanvas);
  pitchSquareMap.colorSpace = THREE.SRGBColorSpace;
  pitchSquareMap.anisotropy = maxAnisotropy;

  // 2. Rolled clay cricket pitch base canvases (albedo + bump at matching 512x1024 resolution)
  const pitchBaseCanvas = document.createElement('canvas');
  pitchBaseCanvas.width = 512;
  pitchBaseCanvas.height = 1024;
  const pbCtx = pitchBaseCanvas.getContext('2d')!;

  const pitchGrad = pbCtx.createLinearGradient(0, 0, 512, 0);
  pitchGrad.addColorStop(0, stadium.pitchColorDark);
  pitchGrad.addColorStop(0.22, stadium.pitchColorLight);
  pitchGrad.addColorStop(0.5, stadium.pitchColorLight);
  pitchGrad.addColorStop(0.78, stadium.pitchColorLight);
  pitchGrad.addColorStop(1, stadium.pitchColorDark);
  pbCtx.fillStyle = pitchGrad;
  pbCtx.fillRect(0, 0, 512, 1024);

  // Subtle rolled longitudinal clay bands & soil grain
  for (let x = 0; x < 512; x += 24) {
    pbCtx.fillStyle = (x / 24) % 2 === 0 ? 'rgba(255, 248, 232, 0.03)' : 'rgba(65, 48, 28, 0.035)';
    pbCtx.fillRect(x, 0, 24, 1024);
  }
  for (let i = 0; i < 2800; i++) {
    const sx = (i * 97) % 512;
    const sy = (i * 233) % 1024;
    pbCtx.fillStyle = i % 2 === 0 ? 'rgba(70, 55, 35, 0.13)' : 'rgba(245, 232, 204, 0.11)';
    pbCtx.fillRect(sx, sy, 2, 2);
  }

  const bumpBaseCanvas = document.createElement('canvas');
  bumpBaseCanvas.width = 512;
  bumpBaseCanvas.height = 1024;
  const bbBaseCtx = bumpBaseCanvas.getContext('2d')!;
  bbBaseCtx.fillStyle = '#808080';
  bbBaseCtx.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 5200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 191) % 1024;
    bbBaseCtx.fillStyle = i % 2 === 0 ? '#909090' : '#707070';
    bbBaseCtx.fillRect(x, y, 2, 3);
  }

  const pitchCanvas = document.createElement('canvas');
  pitchCanvas.width = 512;
  pitchCanvas.height = 1024;
  const pCtx = pitchCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 1024;
  const bCtx = bumpCanvas.getContext('2d')!;

  const pitchMap = new THREE.CanvasTexture(pitchCanvas);
  pitchMap.colorSpace = THREE.SRGBColorSpace;
  pitchMap.anisotropy = maxAnisotropy;

  const pitchBumpMap = new THREE.CanvasTexture(bumpCanvas);
  pitchBumpMap.anisotropy = maxAnisotropy;

  const toPy = (z: number) => ((z + 11.28) / 22.56) * 1024;
  const toPx = (x: number) => ((x + 1.6) / 3.2) * 512;
  const scaleRx = (rx: number) => (rx / 3.2) * 512;
  const scaleRy = (rz: number) => (rz / 22.56) * 1024;

  const drawCreaseLine = (x1: number, z1: number, x2: number, z2: number) => {
    pCtx.beginPath();
    pCtx.moveTo(toPx(x1), toPy(z1));
    pCtx.lineTo(toPx(x2), toPy(z2));
    pCtx.stroke();
  };

  const drawFissureSegment = (
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    strokeStyle: string,
    lineWidth: number,
  ) => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  const updatePitchTextures = (
    pitchState: PitchConditionState,
    _activeStadium: StadiumConfig = stadium,
  ) => {
    const wear = clamp01(pitchState.pitchWear);
    const cracks = clamp01(pitchState.crackDensity);
    const footmarks = clamp01(pitchState.footmarkIntensity);

    // Reset from pristine rolled base
    pCtx.clearRect(0, 0, 512, 1024);
    pCtx.drawImage(pitchBaseCanvas, 0, 0);
    bCtx.clearRect(0, 0, 512, 1024);
    bCtx.drawImage(bumpBaseCanvas, 0, 0);

    // A. Green top turf grass sheen (fades out as wear climbs)
    const grassFactor =
      pitchState.condition === 'green_top'
        ? Math.max(0.28, 1 - wear * 1.4)
        : Math.max(0, 0.35 - wear * 0.9);
    if (grassFactor > 0.04) {
      pCtx.fillStyle = `rgba(74, 146, 62, ${(0.22 * grassFactor).toFixed(3)})`;
      pCtx.fillRect(0, 0, 512, 1024);
      const bladeCount = Math.floor(950 * grassFactor);
      for (let i = 0; i < bladeCount; i++) {
        const gx = Math.floor(seededNoise(i * 1.7 + 3) * 508);
        const gy = Math.floor(seededNoise(i * 2.3 + 19) * 1018);
        pCtx.fillStyle =
          i % 2 === 0
            ? `rgba(62, 132, 52, ${(0.34 * grassFactor).toFixed(3)})`
            : `rgba(116, 174, 88, ${(0.28 * grassFactor).toFixed(3)})`;
        pCtx.fillRect(gx, gy, 2, 5);
      }
    }

    // B. Baked dry wear corridors down the bowling channels & center seam zone
    if (wear > 0.14) {
      const corridorAlpha = clamp01((wear - 0.12) * 0.42);
      [-0.36, 0.36].forEach((cxWorld) => {
        const px = toPx(cxWorld);
        const pyTop = toPy(-3.0);
        const pyBot = toPy(9.2);
        const g = pCtx.createLinearGradient(px - 44, 0, px + 44, 0);
        g.addColorStop(0, 'rgba(138, 104, 68, 0)');
        g.addColorStop(0.5, `rgba(132, 98, 62, ${corridorAlpha.toFixed(3)})`);
        g.addColorStop(1, 'rgba(138, 104, 68, 0)');
        pCtx.fillStyle = g;
        pCtx.fillRect(px - 44, pyTop, 88, pyBot - pyTop);
      });

      if (wear > 0.4) {
        pCtx.fillStyle = `rgba(218, 192, 152, ${((wear - 0.4) * 0.16).toFixed(3)})`;
        pCtx.fillRect(96, 60, 320, 904);
      }
    }

    // C. Footmarks, Rough Patches & Ball Scuffs
    for (let idx = 0; idx < pitchState.roughZones.length; idx++) {
      const spot = pitchState.roughZones[idx];
      const wx = toPx(spot.x);
      const wy = toPy(spot.z);
      const rx = Math.max(8, scaleRx(spot.radiusX));
      const ry = Math.max(10, scaleRy(spot.radiusZ));
      const str = clamp01(spot.intensity);

      if (spot.kind === 'rough') {
        // Large mottled dry rough outside off / leg stump
        const g = pCtx.createRadialGradient(wx, wy, 4, wx, wy, Math.max(rx, ry));
        g.addColorStop(0, `rgba(96, 68, 38, ${(0.44 * str).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(128, 94, 56, ${(0.30 * str).toFixed(3)})`);
        g.addColorStop(1, 'rgba(128, 94, 56, 0)');
        pCtx.fillStyle = g;
        pCtx.beginPath();
        pCtx.ellipse(wx, wy, rx * 1.15, ry * 1.05, 0, 0, Math.PI * 2);
        pCtx.fill();

        // Pockmarks & abrasive clay crumbs in albedo + bump
        const pockCount = Math.floor(18 + str * 36);
        for (let p = 0; p < pockCount; p++) {
          const ang = seededNoise(idx * 41 + p * 3.1) * Math.PI * 2;
          const dist = Math.sqrt(seededNoise(idx * 53 + p * 7.7));
          const px = wx + Math.cos(ang) * rx * dist * 0.92;
          const py = wy + Math.sin(ang) * ry * dist * 0.92;
          const pr = 1.6 + seededNoise(idx * 17 + p * 5.3) * 2.8;
          pCtx.fillStyle =
            p % 3 === 0
              ? `rgba(62, 42, 22, ${(0.45 * str).toFixed(3)})`
              : `rgba(196, 162, 116, ${(0.35 * str).toFixed(3)})`;
          pCtx.beginPath();
          pCtx.ellipse(px, py, pr * 1.2, pr * 0.85, ang, 0, Math.PI * 2);
          pCtx.fill();

          bCtx.fillStyle = p % 2 === 0 ? '#424242' : '#ababab';
          bCtx.beginPath();
          bCtx.arc(px, py, pr, 0, Math.PI * 2);
          bCtx.fill();
        }
      } else if (spot.kind === 'footmark') {
        // Bowler follow-through / batter crease footmarks with distinct cleat divots
        const fmAlpha = clamp01(str * (0.45 + 0.55 * footmarks));
        const g = pCtx.createRadialGradient(wx, wy, 3, wx, wy, Math.max(rx, ry));
        g.addColorStop(0, `rgba(74, 52, 28, ${(0.52 * fmAlpha).toFixed(3)})`);
        g.addColorStop(0.65, `rgba(112, 82, 48, ${(0.28 * fmAlpha).toFixed(3)})`);
        g.addColorStop(1, 'rgba(112, 82, 48, 0)');
        pCtx.fillStyle = g;
        pCtx.beginPath();
        pCtx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
        pCtx.fill();

        const cleats = Math.floor(8 + fmAlpha * 18);
        for (let c = 0; c < cleats; c++) {
          const ox = (seededNoise(idx * 61 + c * 9.1) - 0.5) * rx * 1.45;
          const oy = (seededNoise(idx * 79 + c * 11.3) - 0.5) * ry * 1.5;
          const rot = (seededNoise(idx * 13 + c * 4.7) - 0.5) * 0.6;
          pCtx.fillStyle = `rgba(54, 36, 18, ${(0.56 * fmAlpha).toFixed(3)})`;
          pCtx.beginPath();
          pCtx.ellipse(wx + ox, wy + oy, 3.2, 7.5, rot, 0, Math.PI * 2);
          pCtx.fill();

          // Recessed cleat trough + displaced clay rim in bump map
          bCtx.fillStyle = '#363636';
          bCtx.beginPath();
          bCtx.ellipse(wx + ox, wy + oy, 3.4, 7.6, rot, 0, Math.PI * 2);
          bCtx.fill();
          bCtx.strokeStyle = '#a4a4a4';
          bCtx.lineWidth = 1.4;
          bCtx.stroke();
        }
      } else {
        // Ball bounce skid scuff
        const sAlpha = clamp01(0.28 + str * 0.52);
        const g = pCtx.createRadialGradient(wx, wy, 1, wx, wy, Math.max(rx, ry));
        g.addColorStop(0, `rgba(214, 186, 142, ${(0.38 * sAlpha).toFixed(3)})`);
        g.addColorStop(0.45, `rgba(92, 66, 38, ${(0.46 * sAlpha).toFixed(3)})`);
        g.addColorStop(1, 'rgba(92, 66, 38, 0)');
        pCtx.fillStyle = g;
        pCtx.beginPath();
        pCtx.ellipse(wx, wy, rx * 0.9, ry * 1.05, 0, 0, Math.PI * 2);
        pCtx.fill();

        bCtx.fillStyle = `rgba(60, 60, 60, ${(0.42 * sAlpha).toFixed(3)})`;
        bCtx.beginPath();
        bCtx.ellipse(wx, wy, rx * 0.72, ry * 0.85, 0, 0, Math.PI * 2);
        bCtx.fill();
      }
    }

    // D. Branching Dry Pitch Cracks (deterministic growth by crackDensity)
    const activeHubs = Math.floor(clamp01(cracks * 1.15) * CRACK_HUBS.length);
    for (let h = 0; h < activeHubs; h++) {
      const hub = CRACK_HUBS[h];
      const hubWeight = clamp01((cracks - h / CRACK_HUBS.length) * 2.4);
      if (hubWeight <= 0.05) continue;

      const startX = toPx(hub.x);
      const startY = toPy(hub.z);
      const segs = 4;
      const totalPxLen = scaleRy(hub.length) * (0.45 + 0.75 * hubWeight);
      let cxPt = startX;
      let cyPt = startY;
      let curAng = hub.angle + Math.PI * 0.5; // bias along pitch length

      for (let s = 0; s < segs; s++) {
        const jitter = (seededNoise(hub.seed + s * 17) - 0.5) * 0.9;
        curAng += jitter;
        const stepLen = (totalPxLen / segs) * (0.8 + seededNoise(hub.seed + s * 29) * 0.4);
        const nx = cxPt + Math.cos(curAng) * stepLen * 0.55;
        const ny = cyPt + Math.sin(curAng) * stepLen;

        const mainWidth = 1.4 + hubWeight * 1.8 - s * 0.2;
        const crackAlpha = clamp01(0.32 + hubWeight * 0.58);

        // Baked pale lip + deep fissure in albedo
        drawFissureSegment(
          pCtx,
          cxPt,
          cyPt,
          nx,
          ny,
          `rgba(232, 206, 166, ${(crackAlpha * 0.34).toFixed(3)})`,
          mainWidth + 2.2,
        );
        drawFissureSegment(
          pCtx,
          cxPt,
          cyPt,
          nx,
          ny,
          `rgba(44, 30, 16, ${crackAlpha.toFixed(3)})`,
          mainWidth,
        );

        // Raised clay lip + recessed fissure trough in bump map
        drawFissureSegment(bCtx, cxPt, cyPt, nx, ny, '#b6b6b6', mainWidth + 2.6);
        drawFissureSegment(bCtx, cxPt, cyPt, nx, ny, '#1c1c1c', mainWidth);

        // Secondary crack branches
        if (s < hub.branches && hubWeight > 0.25) {
          const bSign = s % 2 === 0 ? 1 : -1;
          const bAng = curAng + bSign * (0.65 + seededNoise(hub.seed + s * 43) * 0.55);
          const bLen = stepLen * (0.55 + hubWeight * 0.45);
          const bx = nx + Math.cos(bAng) * bLen * 0.75;
          const by = ny + Math.sin(bAng) * bLen;
          drawFissureSegment(
            pCtx,
            nx,
            ny,
            bx,
            by,
            `rgba(54, 38, 20, ${(crackAlpha * 0.82).toFixed(3)})`,
            Math.max(1.0, mainWidth * 0.65),
          );
          drawFissureSegment(bCtx, nx, ny, bx, by, '#282828', Math.max(1.0, mainWidth * 0.65));
        }

        cxPt = nx;
        cyPt = ny;
      }
    }

    // E. Crisp White Crease Lines (with slight realistic scuffing over guard/stride when worn)
    pCtx.strokeStyle = '#f8fafc';
    pCtx.lineWidth = 6;
    [-1, 1].forEach((sign) => {
      drawCreaseLine(-1.32, sign * 10.06, 1.32, sign * 10.06); // Bowling crease
      drawCreaseLine(-1.55, sign * 8.84, 1.55, sign * 8.84); // Popping crease
      drawCreaseLine(-1.32, sign * 8.84, -1.32, sign * 11.1); // Return crease L
      drawCreaseLine(1.32, sign * 8.84, 1.32, sign * 11.1); // Return crease R
    });

    if (footmarks > 0.28) {
      const scuffAlpha = clamp01((footmarks - 0.25) * 0.55);
      // Batter block-hole crease scuff & bowler delivery stride crease scuff
      pCtx.fillStyle = `rgba(148, 118, 82, ${scuffAlpha.toFixed(3)})`;
      pCtx.fillRect(toPx(-0.22), toPy(8.84) - 4, toPx(0.22) - toPx(-0.22), 8);
      pCtx.fillRect(toPx(0.28), toPy(-8.84) - 4, toPx(0.54) - toPx(0.28), 8);
    }

    pitchMap.needsUpdate = true;
    pitchBumpMap.needsUpdate = true;
  };

  // Seed initial pitch texture with flat baseline
  updatePitchTextures(buildPitchConditionState('flat'), stadium);

  // 3. Leather cricket ball texture with stitched seam
  const ballCanvas = document.createElement('canvas');
  ballCanvas.width = 512;
  ballCanvas.height = 256;
  const blCtx = ballCanvas.getContext('2d')!;
  const ballGrad = blCtx.createLinearGradient(0, 0, 0, 256);
  ballGrad.addColorStop(0, '#991b1b');
  ballGrad.addColorStop(0.5, '#b91c1c');
  ballGrad.addColorStop(1, '#7f1d1d');
  blCtx.fillStyle = ballGrad;
  blCtx.fillRect(0, 0, 512, 256);

  // Equatorial seam band
  blCtx.fillStyle = '#7f1d1d';
  blCtx.fillRect(0, 114, 512, 28);
  blCtx.strokeStyle = '#fef3c7';
  blCtx.lineWidth = 3;
  blCtx.setLineDash([8, 6]);
  [121, 128, 135].forEach((y) => {
    blCtx.beginPath();
    blCtx.moveTo(0, y);
    blCtx.lineTo(512, y);
    blCtx.stroke();
  });

  const ballMap = new THREE.CanvasTexture(ballCanvas);
  ballMap.colorSpace = THREE.SRGBColorSpace;
  ballMap.anisotropy = maxAnisotropy;

  const ballBumpCanvas = document.createElement('canvas');
  ballBumpCanvas.width = 256;
  ballBumpCanvas.height = 128;
  const bbCtx = ballBumpCanvas.getContext('2d')!;
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, 256, 128);
  bbCtx.fillStyle = '#d8d8d8';
  for (let x = 0; x < 256; x += 8) {
    bbCtx.fillRect(x, 58, 4, 3);
    bbCtx.fillRect(x, 66, 4, 3);
  }
  const ballBumpMap = new THREE.CanvasTexture(ballBumpCanvas);

  // 4. Perimeter advertising boards
  const advCanvas = document.createElement('canvas');
  advCanvas.width = 1024;
  advCanvas.height = 128;
  const aCtx = advCanvas.getContext('2d')!;
  const colors = ['#0f172a', stadium.bowlColor, stadium.turfSecondary, '#7c2d12'];
  const labels = [stadium.scoreboardTitle, 'CHAMPIONSHIP SERIES', 'PRECISION SPORTS', 'WICKET & WILLOW'];
  for (let i = 0; i < 4; i++) {
    aCtx.fillStyle = colors[i];
    aCtx.fillRect(i * 256, 0, 256, 128);
    aCtx.fillStyle = '#f8fafc';
    aCtx.font = 'bold 24px sans-serif';
    aCtx.textAlign = 'center';
    aCtx.textBaseline = 'middle';
    aCtx.fillText(labels[i], i * 256 + 128, 64);
    aCtx.fillStyle = stadium.accentColor;
    aCtx.fillRect(i * 256, 0, 256, 7);
  }
  const boundaryBannerMap = new THREE.CanvasTexture(advCanvas);
  boundaryBannerMap.colorSpace = THREE.SRGBColorSpace;
  boundaryBannerMap.wrapS = THREE.RepeatWrapping;
  boundaryBannerMap.repeat.set(-12, 1);
  boundaryBannerMap.anisotropy = maxAnisotropy;

  // 5. Stadium scoreboard monument texture
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 256;
  const sCtx = sbCanvas.getContext('2d')!;
  sCtx.fillStyle = '#090f1a';
  sCtx.fillRect(0, 0, 512, 256);
  sCtx.strokeStyle = stadium.accentColor;
  sCtx.lineWidth = 8;
  sCtx.strokeRect(8, 8, 496, 240);
  sCtx.fillStyle = stadium.accentColor;
  sCtx.font = 'bold 32px sans-serif';
  sCtx.textAlign = 'center';
  sCtx.fillText(stadium.scoreboardTitle, 256, 74);
  sCtx.fillStyle = '#f8fafc';
  sCtx.font = 'bold 52px monospace';
  sCtx.fillText('LIVE MATCH', 256, 152);
  sCtx.fillStyle = '#38bdf8';
  sCtx.font = '22px sans-serif';
  sCtx.fillText(stadium.scoreboardSubtitle, 256, 206);
  const scoreboardMap = new THREE.CanvasTexture(sbCanvas);
  scoreboardMap.colorSpace = THREE.SRGBColorSpace;

  // 6. Soft radial contact shadow disc
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  shGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowDiscMap = new THREE.CanvasTexture(shCanvas);

  return {
    outfieldMap,
    pitchSquareMap,
    pitchMap,
    pitchBumpMap,
    ballMap,
    ballBumpMap,
    boundaryBannerMap,
    scoreboardMap,
    shadowDiscMap,
    updatePitchTextures,
  };
}
