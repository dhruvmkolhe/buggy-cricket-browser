import * as THREE from 'three';
import { PITCH_CONSTANTS } from '../game/physics';
import { getStadiumById } from '../game/stadiums';
import type { StadiumConfig } from '../game/types';
import type { StadiumTextures } from './proceduralTextures';

export interface PlayerRig {
  root: THREE.Group;
  pelvisGroup: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  shadowDisc: THREE.Mesh;
  batGroup?: THREE.Group;
  leftBrow?: THREE.Mesh;
  rightBrow?: THREE.Mesh;
  jerseyMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshStandardMaterial;
}

export interface StumpsRig {
  root: THREE.Group;
  stumps: THREE.Mesh[];
  bails: THREE.Mesh[];
}

export interface CrowdData {
  mesh: THREE.InstancedMesh;
  basePositions: Float32Array;
  phases: Float32Array;
  count: number;
}

export function buildCricketPlayerRig(options: {
  jerseyColor: string;
  secondaryColor: string;
  helmetColor: string;
  hasHelmet: boolean;
  hasPads: boolean;
  hasBat: boolean;
  shadowDiscMap: THREE.CanvasTexture;
  castShadow: boolean;
}): PlayerRig {
  const root = new THREE.Group();

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: options.jerseyColor,
    roughness: 0.76,
    metalness: 0.04,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.84,
    metalness: 0.03,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#d89b72',
    roughness: 0.64,
    metalness: 0.02,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.4,
    metalness: 0.06,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: options.helmetColor,
    roughness: 0.22,
    metalness: 0.28,
  });
  const cleatMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.52,
    metalness: 0.14,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.7,
    metalness: 0.04,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: options.secondaryColor,
    roughness: 0.5,
    metalness: 0.12,
  });

  // Contact shadow grounding disc
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: options.shadowDiscMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Pelvis root connects legs and torso cleanly so pitching/diving/crouching never separates hips
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.86, 0);
  root.add(pelvisGroup);

  const pelvisMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.14, 6, 12), trouserMat);
  pelvisMesh.rotation.z = Math.PI / 2;
  pelvisMesh.scale.set(1, 1, 0.74);
  pelvisMesh.position.y = 0.0;
  pelvisMesh.castShadow = options.castShadow;
  pelvisGroup.add(pelvisMesh);

  const waistband = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.17, 0.055, 14), accentMat);
  waistband.scale.set(1.14, 1, 0.74);
  waistband.position.y = 0.035;
  pelvisGroup.add(waistband);

  // Articulated Legs with Hip -> Thigh -> Knee -> Calf/Pad -> Sculpted Cleat
  const buildLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.115, -0.02, 0);

    const hipSocket = new THREE.Mesh(new THREE.SphereGeometry(0.086, 10, 8), trouserMat);
    hipSocket.castShadow = options.castShadow;
    legGroup.add(hipSocket);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.24, 6, 12), trouserMat);
    thigh.position.y = -0.2;
    thigh.castShadow = options.castShadow;
    legGroup.add(thigh);

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(0, -0.4, 0);
    legGroup.add(kneeGroup);

    const kneeJoint = new THREE.Mesh(
      new THREE.SphereGeometry(options.hasPads ? 0.078 : 0.07, 10, 8),
      options.hasPads ? padMat : trouserMat,
    );
    kneeJoint.castShadow = options.castShadow;
    kneeGroup.add(kneeJoint);

    const calf = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.066, 0.23, 6, 12),
      options.hasPads ? padMat : trouserMat,
    );
    calf.position.y = -0.19;
    calf.castShadow = options.castShadow;
    kneeGroup.add(calf);

    if (options.hasPads) {
      const shinShield = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.24, 6, 12), padMat);
      shinShield.position.set(0, -0.18, -0.024);
      shinShield.scale.set(1.06, 1, 0.65);
      shinShield.castShadow = options.castShadow;
      kneeGroup.add(shinShield);

      const kneeRoll = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.09, 6, 10), padMat);
      kneeRoll.rotation.z = Math.PI / 2;
      kneeRoll.position.set(0, 0.01, -0.042);
      kneeRoll.castShadow = options.castShadow;
      kneeGroup.add(kneeRoll);

      const topStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.022, 12), accentMat);
      topStrap.position.set(0, -0.1, 0);
      kneeGroup.add(topStrap);
      const lowStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.022, 12), accentMat);
      lowStrap.position.set(0, -0.27, 0);
      kneeGroup.add(lowStrap);
    }

    const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), trouserMat);
    ankle.position.y = -0.37;
    kneeGroup.add(ankle);

    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 6, 10), cleatMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.394, -0.046);
    shoeUpper.scale.set(1.02, 1, 0.85);
    shoeUpper.castShadow = options.castShadow;
    kneeGroup.add(shoeUpper);

    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.026, 0.23), soleMat);
    shoeSole.position.set(0, -0.427, -0.046);
    kneeGroup.add(shoeSole);

    return { legGroup, kneeGroup };
  };

  const leftLegBuild = buildLeg(-1);
  const rightLegBuild = buildLeg(1);
  const leftLeg = leftLegBuild.legGroup;
  const rightLeg = rightLegBuild.legGroup;
  const leftKnee = leftLegBuild.kneeGroup;
  const rightKnee = rightLegBuild.kneeGroup;
  pelvisGroup.add(leftLeg, rightLeg);

  // Torso (pivoted inside pelvisGroup so waist bends without tearing)
  const torso = new THREE.Group();
  torso.position.set(0, 0.03, 0);
  pelvisGroup.add(torso);

  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.172, 0.22, 14), jerseyMat);
  abdomen.position.y = 0.11;
  abdomen.scale.set(1.14, 1, 0.72);
  abdomen.castShadow = options.castShadow;
  torso.add(abdomen);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.186, 0.2, 6, 14), jerseyMat);
  chest.position.y = 0.32;
  chest.scale.set(1.18, 1, 0.74);
  chest.castShadow = options.castShadow;
  torso.add(chest);

  const collarStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.175, 0.085, 14), accentMat);
  collarStripe.position.y = 0.51;
  collarStripe.scale.set(1.14, 1, 0.74);
  torso.add(collarStripe);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.072, 0.1, 10), skinMat);
  neck.position.y = 0.57;
  neck.castShadow = options.castShadow;
  torso.add(neck);

  // Head + Helmet/Cap + Subtle Facial Expression Brows
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 12), skinMat);
  head.position.y = 0.1;
  head.scale.set(0.95, 1.05, 1.0);
  head.castShadow = options.castShadow;
  headGroup.add(head);

  const earGeo = new THREE.SphereGeometry(0.025, 8, 8);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.114, 0.095, 0.01);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.114, 0.095, 0.01);
  headGroup.add(leftEar, rightEar);

  const browMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
  const leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.014), browMat);
  leftBrow.position.set(-0.034, 0.122, -0.116);
  const rightBrow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.014), browMat);
  rightBrow.position.set(0.034, 0.122, -0.116);
  headGroup.add(leftBrow, rightBrow);

  if (options.hasHelmet) {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.138, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat,
    );
    dome.position.y = 0.115;
    dome.castShadow = options.castShadow;
    headGroup.add(dome);

    const peak = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.145, 0.018, 14, 1, false, Math.PI * 0.72, Math.PI * 0.56), helmetMat);
    peak.position.set(0, 0.116, -0.028);
    peak.rotation.x = 0.12;
    headGroup.add(peak);

    const grill = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.01, 6, 14, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.82, roughness: 0.22 }),
    );
    grill.position.set(0, 0.055, -0.088);
    grill.rotation.x = Math.PI / 2;
    headGroup.add(grill);
  } else {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      helmetMat,
    );
    cap.position.y = 0.115;
    cap.castShadow = options.castShadow;
    headGroup.add(cap);

    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.14, 0.016, 14, 1, false, Math.PI * 0.7, Math.PI * 0.6),
      helmetMat,
    );
    brim.position.set(0, 0.116, -0.025);
    brim.rotation.x = 0.14;
    headGroup.add(brim);
  }
  torso.add(headGroup);

  // Articulated Arms with Shoulder Cap -> Upper Sleeve -> Elbow -> Forearm -> Sculpted Hand/Glove
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.245, 0.47, 0);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), jerseyMat);
    shoulderCap.castShadow = options.castShadow;
    arm.add(shoulderCap);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.13, 6, 10), jerseyMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = options.castShadow;
    arm.add(sleeve);

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(0, -0.225, 0);
    arm.add(elbowGroup);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    elbowJoint.castShadow = options.castShadow;
    elbowGroup.add(elbowJoint);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.14, 6, 10), skinMat);
    forearm.position.y = -0.11;
    forearm.castShadow = options.castShadow;
    elbowGroup.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.042, 0.045, 6, 8),
      options.hasPads ? padMat : skinMat,
    );
    hand.position.y = -0.235;
    hand.scale.set(0.96, 1.05, 0.78);
    hand.castShadow = options.castShadow;
    elbowGroup.add(hand);

    return { arm, elbowGroup };
  };

  const leftArmBuild = buildArm(-1);
  const rightArmBuild = buildArm(1);
  const leftArm = leftArmBuild.arm;
  const rightArm = rightArmBuild.arm;
  const leftElbow = leftArmBuild.elbowGroup;
  const rightElbow = rightArmBuild.elbowGroup;
  torso.add(leftArm, rightArm);

  let batGroup: THREE.Group | undefined;
  if (options.hasBat) {
    batGroup = new THREE.Group();
    batGroup.position.set(0.015, -0.24, -0.025);

    const gripMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9, metalness: 0.05 });
    const willowMat = new THREE.MeshStandardMaterial({ color: '#ead3a7', roughness: 0.48, metalness: 0.02 });
    const stickerMat = new THREE.MeshStandardMaterial({ color: options.secondaryColor, roughness: 0.35, metalness: 0.15 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.28, 10), gripMat);
    handle.position.y = -0.12;
    batGroup.add(handle);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.045), willowMat);
    blade.position.y = -0.52;
    blade.castShadow = options.castShadow;
    batGroup.add(blade);

    const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.049), stickerMat);
    sticker.position.y = -0.46;
    batGroup.add(sticker);

    rightElbow.add(batGroup);
  }

  return {
    root,
    pelvisGroup,
    torso,
    headGroup,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    shadowDisc,
    batGroup,
    leftBrow,
    rightBrow,
    jerseyMat,
    helmetMat,
  };
}

export function buildWicketsRig(castShadow: boolean): StumpsRig {
  const root = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#f3d9a4',
    roughness: 0.45,
    metalness: 0.05,
  });
  const bailMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.35,
    metalness: 0.1,
  });

  const stumps: THREE.Mesh[] = [];
  const xs = [-PITCH_CONSTANTS.stumpHalfSpan, 0, PITCH_CONSTANTS.stumpHalfSpan];
  const stumpGeo = new THREE.CylinderGeometry(
    PITCH_CONSTANTS.stumpRadius,
    PITCH_CONSTANTS.stumpRadius,
    PITCH_CONSTANTS.stumpHeight,
    10,
  );

  for (const x of xs) {
    const stump = new THREE.Mesh(stumpGeo, woodMat);
    stump.position.set(x, PITCH_CONSTANTS.stumpHeight * 0.5, 0);
    stump.castShadow = castShadow;
    root.add(stump);
    stumps.push(stump);
  }

  const bails: THREE.Mesh[] = [];
  const bailGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.105, 8);
  [-0.057, 0.057].forEach((bx) => {
    const bail = new THREE.Mesh(bailGeo, bailMat);
    bail.rotation.z = Math.PI / 2;
    bail.position.set(bx, PITCH_CONSTANTS.stumpHeight + 0.014, 0);
    bail.castShadow = castShadow;
    root.add(bail);
    bails.push(bail);
  });

  return { root, stumps, bails };
}

export interface BuiltStadiumEnvironment {
  rootGroup: THREE.Group;
  crowd: CrowdData;
  pitchSquareMat: THREE.MeshStandardMaterial;
  pitchMat: THREE.MeshStandardMaterial;
  sightScreenGlowMat: THREE.MeshStandardMaterial;
  scoreboardMat: THREE.MeshStandardMaterial;
  lampEmissiveMat: THREE.MeshStandardMaterial;
}

export function buildStadiumEnvironment(
  scene: THREE.Scene,
  textures: StadiumTextures,
  isSoftwareGl: boolean,
  stadium: StadiumConfig = getStadiumById('championship'),
): BuiltStadiumEnvironment {
  const stadiumGroup = new THREE.Group();

  // Outer parkland ground extending to horizon (prevents floating box void)
  const outerPark = new THREE.Mesh(
    new THREE.CircleGeometry(320, 48),
    new THREE.MeshStandardMaterial({ color: stadium.outerParkColor, roughness: 0.95, metalness: 0 }),
  );
  outerPark.rotation.x = -Math.PI / 2;
  outerPark.position.y = -0.08;
  outerPark.receiveShadow = !isSoftwareGl;
  stadiumGroup.add(outerPark);

  // Main playable stadium outfield turf
  const outfield = new THREE.Mesh(
    new THREE.CircleGeometry(72, 64),
    new THREE.MeshStandardMaterial({
      map: textures.outfieldMap,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  outfield.rotation.x = -Math.PI / 2;
  outfield.position.y = 0;
  outfield.receiveShadow = !isSoftwareGl;
  stadiumGroup.add(outfield);

  // 5-strip central cricket square apron (offset Y by +0.011 to sit cleanly above outfield & below main strip)
  const pitchSquareMat = new THREE.MeshStandardMaterial({
    map: textures.pitchSquareMap,
    roughness: 0.9,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -0.5,
    polygonOffsetUnits: -0.5,
  });
  const pitchSquare = new THREE.Mesh(new THREE.PlaneGeometry(16.2, 23.6), pitchSquareMat);
  pitchSquare.rotation.x = -Math.PI / 2;
  pitchSquare.position.y = 0.011;
  pitchSquare.receiveShadow = !isSoftwareGl;
  stadiumGroup.add(pitchSquare);

  // Rolled clay cricket pitch (offset Y by +0.022 to prevent Z-fighting)
  const pitchMat = new THREE.MeshStandardMaterial({
    map: textures.pitchMap,
    bumpMap: textures.pitchBumpMap,
    bumpScale: 0.018,
    roughness: 0.88,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 22.56),
    pitchMat,
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.022;
  pitch.receiveShadow = !isSoftwareGl;
  stadiumGroup.add(pitch);

  // Boundary cushion rope (66m radius)
  const rope = new THREE.Mesh(
    new THREE.TorusGeometry(PITCH_CONSTANTS.boundaryRadius, 0.22, 8, 96),
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.5,
      metalness: 0.05,
    }),
  );
  rope.rotation.x = Math.PI / 2;
  rope.position.y = 0.2;
  stadiumGroup.add(rope);

  // Perimeter LED advertising wall (71.5m radius)
  const adWall = new THREE.Mesh(
    new THREE.CylinderGeometry(71.5, 71.5, 1.35, 64, 1, true),
    new THREE.MeshStandardMaterial({
      map: textures.boundaryBannerMap,
      side: THREE.DoubleSide,
      roughness: 0.4,
      metalness: 0.1,
    }),
  );
  adWall.position.y = 0.68;
  stadiumGroup.add(adWall);

  // Stepped stadium seating tiers (6 concrete risers across lower & upper bowls)
  for (let t = 0; t < 6; t++) {
    const rInner = 73.5 + t * 4.0;
    const rOuter = rInner + 4.1;
    const yBottom = 0.8 + t * 3.1;
    const stepWall = new THREE.Mesh(
      new THREE.CylinderGeometry(rOuter, rInner, 3.2, 48, 1, true),
      new THREE.MeshStandardMaterial({
        color: stadium.bowlColor,
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    stepWall.position.y = yBottom + 1.6;
    stadiumGroup.add(stepWall);

    const stepDeck = new THREE.Mesh(
      new THREE.RingGeometry(rInner, rOuter, 48),
      new THREE.MeshStandardMaterial({ color: '#243247', roughness: 0.88, side: THREE.DoubleSide }),
    );
    stepDeck.rotation.x = Math.PI / 2;
    stepDeck.position.y = yBottom + 0.1;
    stadiumGroup.add(stepDeck);
  }

  // Stadium Architecture Roof / Landmark Silhouette per Venue
  if (stadium.id === 'heritage') {
    // Royal Heritage: open-air classic stands with cream trim ring + grand clock-tower pavilion
    const trimRing = new THREE.Mesh(
      new THREE.RingGeometry(95, 99, 48),
      new THREE.MeshStandardMaterial({ color: '#f3e8d2', roughness: 0.7, side: THREE.DoubleSide }),
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = 19.6;
    stadiumGroup.add(trimRing);

    // Heritage Clock Tower on pavilion wing
    const clockTower = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 36, 6.5),
      new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.75 }),
    );
    clockTower.position.set(27, 18, 94);
    stadiumGroup.add(clockTower);

    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(4.8, 10, 4),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.3 }),
    );
    spire.rotation.y = Math.PI / 4;
    spire.position.set(27, 41, 94);
    stadiumGroup.add(spire);

    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 20),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fef3c7', emissiveIntensity: 0.35 }),
    );
    clockFace.rotation.y = Math.PI;
    clockFace.position.set(27, 30, 90.6);
    stadiumGroup.add(clockFace);
  } else if (stadium.id === 'harbor') {
    // Harbor Twilight: iconic twin curved white sail canopies on East & West wings
    [-1, 1].forEach((side) => {
      const sail = new THREE.Mesh(
        new THREE.CylinderGeometry(86, 98, 22, 24, 1, true, side > 0 ? -0.9 : Math.PI - 0.9, 1.8),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4, side: THREE.DoubleSide }),
      );
      sail.position.y = 24;
      sail.rotation.z = side * 0.08;
      stadiumGroup.add(sail);
    });
  } else if (stadium.id === 'floodlight') {
    // Mumbai Night Arena: full glowing steel halo canopy + neon LED stadium crown
    const roofRing = new THREE.Mesh(
      new THREE.RingGeometry(80, 104, 48),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide }),
    );
    roofRing.rotation.x = Math.PI / 2;
    roofRing.position.y = 22.8;
    stadiumGroup.add(roofRing);

    const neonHalo = new THREE.Mesh(
      new THREE.TorusGeometry(80.5, 0.45, 8, 72),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 1.6,
      }),
    );
    neonHalo.rotation.x = Math.PI / 2;
    neonHalo.position.y = 22.6;
    stadiumGroup.add(neonHalo);
  } else {
    // Championship Oval: crisp white ring canopy roof
    const roofRing = new THREE.Mesh(
      new THREE.RingGeometry(82, 102, 48),
      new THREE.MeshStandardMaterial({ color: stadium.roofColor, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide }),
    );
    roofRing.rotation.x = Math.PI / 2;
    roofRing.position.y = 22.5;
    stadiumGroup.add(roofRing);
  }

  // Sightscreen at bowler end (-Z) & batter end (+Z)
  const sightScreenGlowMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.7,
    metalness: 0.0,
  });
  const sightFrameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.6 });

  [-70, 70].forEach((sz) => {
    const sGroup = new THREE.Group();
    sGroup.position.set(0, 0, sz);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 0.5), sightScreenGlowMat);
    panel.position.y = 3.5;
    sGroup.add(panel);
    [-7.6, 7.6].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7, 0.7), sightFrameMat);
      post.position.set(px, 3.5, 0);
      sGroup.add(post);
    });
    stadiumGroup.add(sGroup);
  });

  // Grand Pavilion & Scoreboard Tower (iconic silhouette landmark at +Z far end behind batter)
  const pavilionGroup = new THREE.Group();
  pavilionGroup.position.set(0, 0, 96);
  pavilionGroup.rotation.y = Math.PI;
  const pavColor = stadium.id === 'heritage' ? '#7c2d12' : '#1e293b';
  const pavBase = new THREE.Mesh(
    new THREE.BoxGeometry(38, 22, 10),
    new THREE.MeshStandardMaterial({ color: pavColor, roughness: 0.65, metalness: 0.2 }),
  );
  pavBase.position.y = 11;
  pavilionGroup.add(pavBase);

  const scoreboardMat = new THREE.MeshStandardMaterial({
    map: textures.scoreboardMap,
    emissive: '#ffffff',
    emissiveMap: textures.scoreboardMap,
    emissiveIntensity: stadium.timeOfDay === 'night' ? 0.9 : 0.55,
    roughness: 0.25,
  });
  const scoreboardScreen = new THREE.Mesh(new THREE.PlaneGeometry(26, 11.5), scoreboardMat);
  scoreboardScreen.position.set(0, 29.5, 2.2);
  pavilionGroup.add(scoreboardScreen);

  const sbBacking = new THREE.Mesh(
    new THREE.BoxGeometry(27.5, 12.8, 1.5),
    new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.4, metalness: 0.7 }),
  );
  sbBacking.position.set(0, 29.5, 1.3);
  pavilionGroup.add(sbBacking);
  stadiumGroup.add(pavilionGroup);

  // Floodlight Towers around the stadium rim (6 towers at night arena, 4 elsewhere)
  const towerPositions: Array<[number, number]> =
    stadium.id === 'floodlight'
      ? [
          [72, -62],
          [-72, -62],
          [94, 0],
          [-94, 0],
          [72, 62],
          [-72, 62],
        ]
      : [
          [68, -68],
          [-68, -68],
          [68, 68],
          [-68, 68],
        ];
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.35 });
  const lampEmissiveMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: stadium.timeOfDay === 'night' ? '#e0f2fe' : '#fef3c7',
    emissiveIntensity: stadium.timeOfDay === 'night' ? 3.2 : 2.0,
    roughness: 0.2,
  });

  towerPositions.forEach(([tx, tz]) => {
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);
    tower.lookAt(0, 0, 0);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.45, 44, 8), steelMat);
    mast.position.y = 22;
    tower.add(mast);

    const headFrame = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.2, 0.9), steelMat);
    headFrame.position.set(0, 44, 0.4);
    tower.add(headFrame);

    const lightBank = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 4.4), lampEmissiveMat);
    lightBank.position.set(0, 44, 0.92);
    tower.add(lightBank);

    stadiumGroup.add(tower);
  });

  // Outer treeline beyond stadium bowl (InstancedMesh)
  const treeCount = 44;
  const trunkGeo = new THREE.CylinderGeometry(0.6, 0.9, 6, 7);
  const canopyGeo = new THREE.ConeGeometry(4.5, 12, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#452b18', roughness: 0.92 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#1b4d2b', roughness: 0.88 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2;
    const rad = 114 + (i % 3) * 14;
    const s = 0.85 + ((i * 7) % 10) * 0.03;
    dummy.position.set(Math.cos(ang) * rad, 3 * s, Math.sin(ang) * rad);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.y = 10 * s;
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    cTmp.setHSL(0.36 + (i % 5) * 0.015, 0.45, 0.22 + (i % 3) * 0.04);
    canopies.setColorAt(i, cTmp);
  }
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  stadiumGroup.add(trunks, canopies);

  // Dense Seated Instanced Crowd seated atop the 6 stepped tiers (1200 spectators)
  const crowdCount = 1200;
  const specGeo = new THREE.CylinderGeometry(0.32, 0.36, 1.1, 6);
  const specMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.05 });
  const crowdMesh = new THREE.InstancedMesh(specGeo, specMat, crowdCount);
  const basePositions = new Float32Array(crowdCount * 3);
  const phases = new Float32Array(crowdCount);
  const palette = ['#1d4ed8', '#f59e0b', '#dc2626', '#f8fafc', '#15803d', '#38bdf8', '#e11d48'];

  for (let i = 0; i < crowdCount; i++) {
    const tier = i % 6;
    const rowCount = crowdCount / 6;
    const idxInTier = Math.floor(i / 6);
    const angle = (idxInTier / rowCount) * Math.PI * 2 + tier * 0.045;
    const radius = 74.2 + tier * 4.0;
    const y = 2.0 + tier * 3.1;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;
    phases[i] = (i * 1.37) % (Math.PI * 2);

    dummy.position.set(x, y, z);
    dummy.scale.set(1, 0.88 + (i % 4) * 0.07, 1);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);

    cTmp.set(palette[(i + tier) % palette.length]);
    crowdMesh.setColorAt(i, cTmp);
  }
  crowdMesh.computeBoundingSphere();
  stadiumGroup.add(crowdMesh);

  scene.add(stadiumGroup);

  return {
    rootGroup: stadiumGroup,
    crowd: {
      mesh: crowdMesh,
      basePositions,
      phases,
      count: crowdCount,
    },
    pitchSquareMat,
    pitchMat,
    sightScreenGlowMat,
    scoreboardMat,
    lampEmissiveMat,
  };
}
