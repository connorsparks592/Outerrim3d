import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import { MOS_ESPA_SEATS, getPodiumWorldTransform } from './seats';
import type { ServerRaceSnapshotDTO } from './serverRaceSim';

export type RaceStatus = 'OPEN' | 'LIVE' | 'FINISHED';
export type RacerCondition = 'PEAK' | 'STEADY' | 'TUNED' | 'VOLATILE';
export type BroadcastCutMode = 'chase' | 'flyby' | 'gantry';

export interface PodracerSpec {
  id: string;
  name: string;
  craftType: string;
  primaryHex: number;
  accentHex: number;
  engineHex: number;
  baseSpeed: number;
  boostChance: number;
  stallChance: number;
  dnfRisk: number;
  baseOdds: number;
}

export const PODRACER_ROSTER: PodracerSpec[] = [
  {
    id: 'twin_sun',
    name: 'Korr "Twin-Sun"',
    craftType: 'Twin-Engine Desert Racer',
    primaryHex: 0x2563eb,
    accentHex: 0xfbbf24,
    engineHex: 0x38bdf8,
    baseSpeed: 0.0222,
    boostChance: 0.34,
    stallChance: 0.06,
    dnfRisk: 0.03,
    baseOdds: 2.4,
  },
  {
    id: 'crimson_dart',
    name: 'Sola "Crimson Dart"',
    craftType: 'Fragile Speed Prototype',
    primaryHex: 0xdc2626,
    accentHex: 0xe2e8f0,
    engineHex: 0xfb7185,
    baseSpeed: 0.0235,
    boostChance: 0.42,
    stallChance: 0.14,
    dnfRisk: 0.1,
    baseOdds: 1.9,
  },
  {
    id: 'titan_brute',
    name: 'Bork "Titan" Crag',
    craftType: 'Heavy Twin-Block Brute',
    primaryHex: 0x475569,
    accentHex: 0xd97706,
    engineHex: 0xf59e0b,
    baseSpeed: 0.0214,
    boostChance: 0.24,
    stallChance: 0.02,
    dnfRisk: 0.01,
    baseOdds: 3.1,
  },
  {
    id: 'dune_viper',
    name: 'Nia Dune-Viper',
    craftType: 'Copper Canyon Interceptor',
    primaryHex: 0x0f766e,
    accentHex: 0xfcd34d,
    engineHex: 0x2dd4bf,
    baseSpeed: 0.0221,
    boostChance: 0.32,
    stallChance: 0.08,
    dnfRisk: 0.05,
    baseOdds: 3.5,
  },
  {
    id: 'scrap_rig',
    name: "Teemto's Scrap Rig",
    craftType: 'Welded Salvage Pod',
    primaryHex: 0x9a3412,
    accentHex: 0xfbbf24,
    engineHex: 0xf97316,
    baseSpeed: 0.0211,
    boostChance: 0.48,
    stallChance: 0.16,
    dnfRisk: 0.08,
    baseOdds: 4.4,
  },
];

export interface PodracerRuntime {
  spec: PodracerSpec;
  group: THREE.Group;
  flameL: THREE.Mesh;
  flameR: THREE.Mesh;
  engineLight: THREE.PointLight;
  spinners: THREE.Object3D[];
  binder?: THREE.Mesh;
  progress: number; // 0 .. totalLaps
  lap: number;
  speed: number;
  laneOffset: number;
  targetLaneOffset: number;
  boostTimer: number;
  stallTimer: number;
  dnf: boolean;
  finished: boolean;
  parked: boolean;
  finishTime: number;
  gridT: number;
  gridLane: number;
  bankAngle: number;
  laneVel: number;
  smoothYaw: number;
  rank: number;
  odds: number;
  condition: RacerCondition;
  formScore: number; // 1..5 stars
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  tangent: THREE.Vector3;
  dustTimer: number;
  sparkTimer: number;
  netTargetProgress?: number;
  netTargetLane?: number;
}

export interface PodraceHudState {
  heatNumber: number;
  status: RaceStatus;
  waitingForSeat: boolean;
  countdown: number;
  elapsed: number;
  totalLaps: number;
  callout: string | null;
  activeBet: {
    racerId: string;
    racerName: string;
    amount: number;
    odds: number;
  } | null;
  standings: {
    id: string;
    name: string;
    craftType: string;
    rank: number;
    lap: number;
    dnf: boolean;
    finished: boolean;
    odds: number;
    condition: RacerCondition;
    formScore: number;
    accentColor: string;
    gapText: string;
  }[];
  lastSettlement: string | null;
}

export const CIRCUIT_LANDMARKS = {
  lagunaCaves: { start: 0.505, end: 0.602 },
  canyonDuneTurn: { start: 0.625, end: 0.728 },
  corkscrewTunnel: { start: 0.838, end: 0.892 },
};

/**
 * Full-scale Boonta Eve Classic / Mos Espa Circuit (~1,950m loop around Ben's Mesa).
 * Matches the attached map topology:
 *   Arena Straightaway -> Mushroom Mesa -> Ebe Crater Valley / Diablo Cut ->
 *   Dead Man's Turn -> Beggar's Canyon -> Desert Plain -> The Whip -> Jag Crag Gorge ->
 *   Laguna Caves (Underground Tunnel) -> Canyon Dune Turn (Tusken Raider Ambush!) ->
 *   Jett's Chute & The Coil -> The Corkscrew (Underground Tunnel) -> Bindy Bend / Hutt Flats.
 */
export function createPodraceTrackCurve(): THREE.CatmullRomCurve3 {
  const pts = [
    new THREE.Vector3(-92, 1.0, 14.5),     // Hutt Flats final straight entry
    new THREE.Vector3(-46, 1.0, 14.5),     // West Straightaway & Starting Grid approach
    new THREE.Vector3(-2, 1.0, 14.5),      // Directly beneath Start/Finish Gantry Bridge
    new THREE.Vector3(44, 1.0, 14.5),      // Exit past East Grandstands
    new THREE.Vector3(98, 1.4, -2.0),      // Turn 1 into Mushroom Mesa
    new THREE.Vector3(156, 2.2, -32.0),    // Mushroom Mesa sweeper
    new THREE.Vector3(204, 1.8, -80.0),    // Ebe Crater Valley drop
    new THREE.Vector3(240, 1.5, -142.0),   // Diablo Cut & Stone Needle pass
    new THREE.Vector3(260, 1.9, -216.0),   // Dead Man's Turn sharp bend
    new THREE.Vector3(226, 2.5, -284.0),   // Beggar's Canyon narrow gorge
    new THREE.Vector3(172, 2.0, -338.0),   // Beggar's Canyon exit
    new THREE.Vector3(118, 1.4, -374.0),   // Desert Plain fast straight
    new THREE.Vector3(58, 2.2, -390.0),    // The Whip sweeping bend
    new THREE.Vector3(26, 2.7, -342.0),    // Jag Crag Gorge inward turn
    new THREE.Vector3(-4, 2.9, -310.0),    // Laguna Caves North Portal (Tunnel #1)
    new THREE.Vector3(-54, 2.8, -330.0),   // Laguna Caves subterranean turn
    new THREE.Vector3(-98, 2.2, -368.0),   // Laguna Caves West Portal exit
    new THREE.Vector3(-158, 3.1, -380.0),  // Canyon Dune Turn (Tusken Raider Cliffs!)
    new THREE.Vector3(-218, 2.6, -332.0),  // Canyon Dune Turn exit cliff pass
    new THREE.Vector3(-234, 2.0, -256.0),  // Jett's Chute canyon straight
    new THREE.Vector3(-194, 2.4, -196.0),  // The Coil twisting apex
    new THREE.Vector3(-214, 2.0, -138.0),  // The Corkscrew Tunnel entrance (Tunnel #2)
    new THREE.Vector3(-200, 1.6, -78.0),   // The Corkscrew Tunnel exit
    new THREE.Vector3(-166, 1.2, -24.0),   // Bindy Bend / Waldo Flats
    new THREE.Vector3(-128, 1.0, 8.5),     // Hutt Flats high-speed run into Arena
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
}

/**
 * Finds the exact curve parameter `t` closest to the Start/Finish Gantry at (x, z).
 */
export function findClosestCurveT(
  curve: THREE.CatmullRomCurve3,
  targetX: number,
  targetZ: number,
  samples = 720
): number {
  let bestT = 0;
  let bestDist2 = Infinity;
  const pt = new THREE.Vector3();
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    curve.getPointAt(t, pt);
    const dx = pt.x - targetX;
    const dz = pt.z - targetZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestT = t;
    }
  }
  return bestT;
}

/**
 * Computes starting grid slots dynamically behind the Start/Finish Gantry Bridge (-2, 14.5).
 */
export function computeGridSlots(
  curve: THREE.CatmullRomCurve3
): { finishLineT: number; slots: { t: number; lane: number }[] } {
  const totalLen = curve.getLength();
  const finishLineT = findClosestCurveT(curve, -2.0, 14.5);
  const meterOffsets = [8.5, 10.5, 19.0, 21.0, 29.5];
  const lanes = [-2.5, 2.5, -2.5, 2.5, 0.0];
  const slots = meterOffsets.map((m, idx) => ({
    t: ((finishLineT - m / totalLen) % 1 + 1) % 1,
    lane: lanes[idx],
  }));
  return { finishLineT, slots };
}

/**
 * Swept dark rocky subterranean cavern tunnel along a spline range (Laguna Caves / Corkscrew).
 */
function buildCaveTunnelMesh(
  curve: THREE.CatmullRomCurve3,
  tStart: number,
  tEnd: number,
  tex: TextureLibrary,
  opts: {
    segments: number;
    halfWidth: number;
    height: number;
    beaconColor: number;
    seed: number;
  }
): THREE.Group {
  const g = new THREE.Group();
  const { segments, halfWidth, height, beaconColor, seed } = opts;
  const archPts = 10; // cross-section verts from left floor -> overhead vault -> right floor
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const extPositions: number[] = [];
  const extUvs: number[] = [];
  const extIndices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const uFrac = i / segments;
    const t = tStart + (tEnd - tStart) * uFrac;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tan).normalize();
    right.crossVectors(tan, up).normalize();

    // Dark cavern deepening smoothly inside from glowing amber portals
    const edgeGlow = Math.pow(Math.abs(uFrac - 0.5) * 2, 2.0);
    const shadeBase = 0.24 + edgeGlow * 0.62;

    for (let j = 0; j <= archPts; j++) {
      const a = Math.PI * (1 - j / archPts); // PI (left) -> 0 (right)
      const jitter =
        j === 0 || j === archPts
          ? 0
          : Math.sin(i * 1.9 + j * 2.3 + seed) * 1.05 + Math.cos(i * 0.85 - j * 1.7 + seed) * 0.65;
      const radW = halfWidth + jitter * 0.6;
      const radH = height + jitter * 0.85;
      const lx = Math.cos(a) * radW;
      const ly = Math.max(-0.5, Math.sin(a) * radH);

      const wx = pt.x + right.x * lx;
      const wy = ly;
      const wz = pt.z + right.z * lx;
      positions.push(wx, wy, wz);
      uvs.push(j / archPts * 2.5, uFrac * segments * 0.35);

      const vertShade = shadeBase * (0.65 + (ly / height) * 0.45);
      colors.push(vertShade * 0.96, vertShade * 0.82, vertShade * 0.72);

      // Exterior mountainous rock ridge cap surrounding the tunnel
      const extW = radW + 6.5 + Math.sin(i * 0.7 + j * 1.4 + seed) * 2.5;
      const extH = ly + (j === 0 || j === archPts ? 0 : 7.5 + Math.cos(i * 0.6 + j + seed) * 2.8);
      extPositions.push(pt.x + right.x * (Math.cos(a) * extW), Math.max(-1, extH), pt.z + right.z * (Math.cos(a) * extW));
      extUvs.push(j / archPts * 2.0, uFrac * segments * 0.25);
    }

    if (i < segments) {
      const stride = archPts + 1;
      for (let j = 0; j < archPts; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
        extIndices.push(a, b, c, b, d, c);
      }
    }
  }

  const innerGeo = new THREE.BufferGeometry();
  innerGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  innerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  innerGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  innerGeo.setIndex(indices);
  innerGeo.computeVertexNormals();

  const innerMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0x7c6348,
    shininess: 8,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  g.add(new THREE.Mesh(innerGeo, innerMat));

  const outerGeo = new THREE.BufferGeometry();
  outerGeo.setAttribute('position', new THREE.Float32BufferAttribute(extPositions, 3));
  outerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(extUvs, 2));
  outerGeo.setIndex(extIndices);
  outerGeo.computeVertexNormals();
  const outerMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xbc8c58,
    shininess: 6,
    side: THREE.DoubleSide,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;
  g.add(outerMesh);

  // Jagged hanging stalactites & wall guide beacons inside the cave
  const stalMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0x5c4733,
    shininess: 10,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: beaconColor });

  for (let i = 1; i < segments; i += 2) {
    const uFrac = i / segments;
    const t = tStart + (tEnd - tStart) * uFrac;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tan).normalize();
    right.crossVectors(tan, up).normalize();

    // Hanging roof stalactites safely above pod & camera clearance (>= 6.5m)
    const stSide = ((i + seed) % 3 - 1) * (halfWidth * 0.42);
    const stLen = 1.8 + ((i * 7 + seed) % 4) * 0.45;
    const stal = new THREE.Mesh(new THREE.ConeGeometry(0.65, stLen, 6), stalMat);
    stal.rotation.x = Math.PI;
    stal.position.set(pt.x + right.x * stSide, height - stLen * 0.45, pt.z + right.z * stSide);
    g.add(stal);

    // Subtle glowing wall guide lamps for cinematic tunnel visibility
    for (const side of [-1, 1]) {
      if ((i + (side > 0 ? 1 : 0)) % 4 === 0) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 6), beaconMat);
        lamp.position.set(
          pt.x + right.x * side * (halfWidth - 0.8),
          3.4,
          pt.z + right.z * side * (halfWidth - 0.8)
        );
        g.add(lamp);
      }
    }
  }

  // Soft interior cave atmosphere point light halfway through tunnel
  const midT = (tStart + tEnd) * 0.5;
  const midPt = curve.getPointAt(midT);
  const caveLight = new THREE.PointLight(beaconColor, 26, 75, 1.3);
  caveLight.position.set(midPt.x, height * 0.55, midPt.z);
  g.add(caveLight);

  return g;
}

/**
 * Composite multi-part Tusken Raider Sniper armed with a long-barrel Cycler Rifle.
 */
function buildTuskenRaiderModel(tex: TextureLibrary): {
  group: THREE.Group;
  aimPivot: THREE.Group;
  muzzle: THREE.Object3D;
} {
  const g = new THREE.Group();
  const robeMat = new THREE.MeshPhongMaterial({
    map: tex.clothFabric,
    normalMap: tex.clothNormal,
    color: 0xa68a64,
    shininess: 6,
  });
  const wrapMat = new THREE.MeshPhongMaterial({
    map: tex.clothFabric,
    color: 0xd0be9d,
    shininess: 8,
  });
  const leatherMat = new THREE.MeshPhongMaterial({ color: 0x3f2918, shininess: 18 });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x6b7280,
    specular: 0xdbeafe,
    shininess: 52,
  });

  // Lower draped robe & boots
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 1.1, 7), robeMat);
  skirt.position.y = 0.55;
  g.add(skirt);

  // Upper torso & leather bandolier
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.72, 7), robeMat);
  torso.position.y = 1.32;
  g.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), leatherMat);
  belt.position.y = 1.02;
  g.add(belt);

  const bandolier = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.56), leatherMat);
  bandolier.position.set(0.02, 1.34, 0);
  bandolier.rotation.z = 0.55;
  g.add(bandolier);

  // Wrapped head + iconic metal eye cylinders & breather snout
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), wrapMat);
  head.scale.set(0.95, 1.15, 1.0);
  head.position.y = 1.88;
  g.add(head);

  for (const sx of [-0.09, 0.09]) {
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 6), metalMat);
    eye.rotation.x = Math.PI / 2;
    eye.position.set(sx, 1.92, 0.22);
    g.add(eye);
  }
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.16, 6), metalMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 1.8, 0.24);
  g.add(snout);

  // Rotating shoulder/rifle aim pivot pointing +Z
  const aimPivot = new THREE.Group();
  aimPivot.position.set(0.18, 1.44, 0.1);
  g.add(aimPivot);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.9), leatherMat);
  stock.position.set(0, 0, 0.15);
  aimPivot.add(stock);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 1.75, 6), metalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.04, 1.15);
  aimPivot.add(barrel);

  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 6), metalMat);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.12, 0.55);
  aimPivot.add(scope);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.04, 2.08);
  aimPivot.add(muzzle);

  // Scale slightly up so sniper silhouettes read boldly from the broadcast canyon camera
  g.scale.setScalar(1.42);
  return { group: g, aimPivot, muzzle };
}

interface TuskenSniperRuntime {
  group: THREE.Group;
  aimPivot: THREE.Group;
  muzzle: THREE.Object3D;
  worldPos: THREE.Vector3;
  fireCooldown: number;
  flashSprite: THREE.Sprite;
  flashTimer: number;
}

/**
 * Swept wide desert dirt race track + banked rumble curbs + Laguna Caves & Corkscrew tunnels
 * + glowing banners + dynamically positioned Starting Grid Slot Boxes.
 */
export function buildPodraceTrackMesh(
  curve: THREE.CatmullRomCurve3,
  tex: TextureLibrary
): {
  group: THREE.Group;
  tuskenSnipers: TuskenSniperRuntime[];
  finishLineT: number;
  gridSlots: { t: number; lane: number }[];
  floodTowerAnchors: THREE.Vector3[];
  nightLampMats: { mat: THREE.MeshBasicMaterial; baseOpacity: number }[];
  nightBeaconMats: THREE.MeshBasicMaterial[];
} {
  const g = new THREE.Group();
  const segments = 460;
  const halfWidth = 6.6;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const curbPositions: number[] = [];
  const curbNormals: number[] = [];
  const curbUvs: number[] = [];
  const curbIndices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = (i % segments) / segments;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    right.crossVectors(tan, up).normalize();

    const yTrack = 0.08;
    const lX = pt.x - right.x * halfWidth;
    const lZ = pt.z - right.z * halfWidth;
    const rX = pt.x + right.x * halfWidth;
    const rZ = pt.z + right.z * halfWidth;

    positions.push(lX, yTrack, lZ, rX, yTrack, rZ);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, i * 0.45, 1, i * 0.45);

    const cL1X = pt.x - right.x * (halfWidth + 1.15);
    const cL1Z = pt.z - right.z * (halfWidth + 1.15);
    const cR1X = pt.x + right.x * (halfWidth + 1.15);
    const cR1Z = pt.z + right.z * (halfWidth + 1.15);

    curbPositions.push(cL1X, yTrack + 0.06, cL1Z, lX, yTrack + 0.06, lZ);
    curbPositions.push(rX, yTrack + 0.06, rZ, cR1X, yTrack + 0.06, cR1Z);
    for (let k = 0; k < 4; k++) curbNormals.push(0, 1, 0);
    curbUvs.push(0, i * 0.8, 1, i * 0.8, 0, i * 0.8, 1, i * 0.8);

    if (i < segments) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, c, b, b, c, d);

      const ca = i * 4;
      const cb = i * 4 + 1;
      const cc = (i + 1) * 4;
      const cd = (i + 1) * 4 + 1;
      curbIndices.push(ca, cc, cb, cb, cc, cd);

      const da = i * 4 + 2;
      const db = i * 4 + 3;
      const dc = (i + 1) * 4 + 2;
      const dd = (i + 1) * 4 + 3;
      curbIndices.push(da, dc, db, db, dc, dd);
    }
  }

  const trackGeo = new THREE.BufferGeometry();
  trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trackGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  trackGeo.setIndex(indices);

  const trackMat = new THREE.MeshPhongMaterial({
    map: tex.desertSand,
    normalMap: tex.desertSandNormal,
    color: 0xb78b54,
    shininess: 10,
  });
  const trackMesh = new THREE.Mesh(trackGeo, trackMat);
  trackMesh.receiveShadow = true;
  g.add(trackMesh);

  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
  curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNormals, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
  curbGeo.setIndex(curbIndices);
  const curbMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0xd97706,
    shininess: 14,
  });
  g.add(new THREE.Mesh(curbGeo, curbMat));

  // Glowing Trackside Route Banners & Canyon Marker Pylons around the expansive circuit
  const metalMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x4f5660, shininess: 46 });
  const flagTs = [0.09, 0.14, 0.21, 0.28, 0.34, 0.41, 0.48, 0.62, 0.74, 0.81, 0.91, 0.96];
  flagTs.forEach((ft, idx) => {
    const p = curve.getPointAt(ft);
    const t = curve.getTangentAt(ft).normalize();
    const r = new THREE.Vector3().crossVectors(t, up).normalize();
    const side = idx % 2 === 0 ? 1 : -1;
    const fx = p.x + r.x * side * 9.0;
    const fz = p.z + r.z * side * 9.0;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.2, 6), metalMat);
    pole.position.set(fx, 3.1, fz);
    g.add(pole);

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 3.4),
      new THREE.MeshPhongMaterial({
        map: idx % 2 === 0 ? tex.aurebeshSignCyan : tex.aurebeshSignAmber,
        emissive: idx % 2 === 0 ? 0x38bdf8 : 0xf97316,
        emissiveIntensity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    banner.position.set(fx, 4.4, fz);
    banner.rotation.y = Math.atan2(t.x, t.z);
    g.add(banner);
  });

  // 1. Laguna Caves Underground Subterranean Tunnel
  g.add(
    buildCaveTunnelMesh(curve, CIRCUIT_LANDMARKS.lagunaCaves.start, CIRCUIT_LANDMARKS.lagunaCaves.end, tex, {
      segments: 34,
      halfWidth: 10.6,
      height: 11.4,
      beaconColor: 0x38bdf8,
      seed: 3,
    })
  );

  // 2. The Corkscrew Curved Rock Cave Tunnel
  g.add(
    buildCaveTunnelMesh(curve, CIRCUIT_LANDMARKS.corkscrewTunnel.start, CIRCUIT_LANDMARKS.corkscrewTunnel.end, tex, {
      segments: 20,
      halfWidth: 10.2,
      height: 10.8,
      beaconColor: 0xf59e0b,
      seed: 11,
    })
  );

  // 3. Tusken Raider Ambush Ledges & Snipers above Canyon Dune Turn
  const tuskenSnipers: TuskenSniperRuntime[] = [];
  const ledgeMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xb78852,
    shininess: 8,
    vertexColors: true,
  });
  const sniperTs = [0.638, 0.656, 0.676, 0.696, 0.715];
  sniperTs.forEach((st, idx) => {
    const pt = curve.getPointAt(st);
    const tan = curve.getTangentAt(st).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, up).normalize();
    // Place snipers on rocky cliffs overlooking the outer/inner ridge of Canyon Dune Turn
    const side = idx % 2 === 0 ? -1 : 1;
    const distOut = 14.5 + (idx % 3) * 1.8;
    const ledgeH = 7.4 + (idx % 2) * 2.2;
    const sx = pt.x + rVec.x * side * distOut;
    const sz = pt.z + rVec.z * side * distOut;

    const ledge = new THREE.Mesh(
      bakeVerticalAO(new THREE.DodecahedronGeometry(1, 1), -1, 1, 0.52, 1.05),
      ledgeMat
    );
    ledge.position.set(sx, ledgeH * 0.45, sz);
    ledge.scale.set(5.4, ledgeH * 0.55, 4.8);
    ledge.castShadow = true;
    ledge.receiveShadow = true;
    g.add(ledge);

    const raider = buildTuskenRaiderModel(tex);
    raider.group.position.set(sx, ledgeH - 0.1, sz);
    g.add(raider.group);

    const flashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.blasterGlow,
        color: 0xff9f43,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flashSprite.scale.setScalar(1.9);
    flashSprite.visible = false;
    raider.muzzle.add(flashSprite);

    tuskenSnipers.push({
      group: raider.group,
      aimPivot: raider.aimPivot,
      muzzle: raider.muzzle,
      worldPos: new THREE.Vector3(sx, ledgeH + 1.8, sz),
      fireCooldown: 0.3 + idx * 0.25,
      flashSprite,
      flashTimer: 0,
    });
  });

  // Painted Starting Grid Slot Boxes calculated dynamically behind Start/Finish Gantry (x = -2, z = 14.5)
  const { finishLineT, slots: gridSlots } = computeGridSlots(curve);
  const gridMarkMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  gridSlots.forEach((slot) => {
    const pt = curve.getPointAt(slot.t);
    const tan = curve.getTangentAt(slot.t).normalize();
    const r = new THREE.Vector3().crossVectors(tan, up).normalize();
    const boxGroup = new THREE.Group();
    boxGroup.position.set(pt.x + r.x * slot.lane, 0.1, pt.z + r.z * slot.lane);
    boxGroup.rotation.y = Math.atan2(tan.x, tan.z);

    const frontBar = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.24), gridMarkMat);
    frontBar.rotation.x = -Math.PI / 2;
    frontBar.position.set(0, 0, 2.2);
    boxGroup.add(frontBar);

    for (const sx of [-1.45, 1.45]) {
      const sideBar = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 2.2), gridMarkMat);
      sideBar.rotation.x = -Math.PI / 2;
      sideBar.position.set(sx, 0, 1.1);
      boxGroup.add(sideBar);
    }
    g.add(boxGroup);
  });

  // 4. Night Trackside Stadium Floodlight Towers, Ground Light Pools, Gantry Spots & Curb Guide Reflectors
  const floodTowerAnchors: THREE.Vector3[] = [];
  const nightLampMats: { mat: THREE.MeshBasicMaterial; baseOpacity: number }[] = [];
  const nightBeaconMats: THREE.MeshBasicMaterial[] = [];

  const inCaveSegment = (tVal: number) =>
    (tVal >= CIRCUIT_LANDMARKS.lagunaCaves.start - 0.01 &&
      tVal <= CIRCUIT_LANDMARKS.lagunaCaves.end + 0.01) ||
    (tVal >= CIRCUIT_LANDMARKS.corkscrewTunnel.start - 0.01 &&
      tVal <= CIRCUIT_LANDMARKS.corkscrewTunnel.end + 0.01);

  const warmFloodLensMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 });
  const warmFloodPoolMat = new THREE.MeshBasicMaterial({
    map: tex.blasterGlow,
    color: 0xffcf7a,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  nightLampMats.push(
    { mat: warmFloodLensMat, baseOpacity: 1.0 },
    { mat: warmFloodPoolMat, baseOpacity: 0.62 }
  );

  // 24 Cantilevered Night Floodlight Pylons evenly spaced along open circuit so canyon bends stay brightly lit at night
  const towerCount = 24;
  for (let i = 0; i < towerCount; i++) {
    const ft = (i / towerCount + 0.025) % 1;
    if (inCaveSegment(ft)) continue;
    const pt = curve.getPointAt(ft);
    const tan = curve.getTangentAt(ft).normalize();
    const rightVec = new THREE.Vector3().crossVectors(tan, up).normalize();
    // Place towers on the outer edge away from the south grandstands on the straight
    const inFrontOfStands = Math.abs(pt.x) < 42 && pt.z > 4 && pt.z < 30;
    const side = inFrontOfStands ? -1 : i % 2 === 0 ? 1 : -1;
    const baseDist = inFrontOfStands ? 10.6 : 11.4;
    const bx = pt.x + rightVec.x * side * baseDist;
    const bz = pt.z + rightVec.z * side * baseDist;

    const towerGroup = new THREE.Group();
    towerGroup.position.set(bx, pt.y, bz);
    const lookDx = pt.x - bx;
    const lookDz = pt.z - bz;
    towerGroup.rotation.y = Math.atan2(lookDx, lookDz);

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 11.2, 6), metalMat);
    pylon.position.y = 5.6;
    towerGroup.add(pylon);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 3.4), metalMat);
    arm.position.set(0, 11.0, 1.45);
    towerGroup.add(arm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.62, 0.85), metalMat);
    head.position.set(0, 10.85, 3.0);
    head.rotation.x = 0.55;
    towerGroup.add(head);

    const lens = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.44), warmFloodLensMat);
    lens.position.set(0, 10.62, 3.22);
    lens.rotation.x = Math.PI * 0.5 + 0.55;
    towerGroup.add(lens);

    g.add(towerGroup);
    floodTowerAnchors.push(new THREE.Vector3(pt.x, pt.y + 9.2, pt.z));

    // Soft additive ground illumination pool over the track surface
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), warmFloodPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(pt.x, pt.y + 0.14, pt.z);
    g.add(pool);
  }

  // Start / Finish Gantry Overhead Stadium Lamps
  const gantryPt = curve.getPointAt(finishLineT);
  const gantryTan = curve.getTangentAt(finishLineT).normalize();
  const gantryYaw = Math.atan2(gantryTan.x, gantryTan.z);
  for (const offset of [-3.6, 0, 3.6]) {
    const rightVec = new THREE.Vector3().crossVectors(gantryTan, up).normalize();
    const lx = gantryPt.x + rightVec.x * offset;
    const lz = gantryPt.z + rightVec.z * offset;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.8), warmFloodLensMat);
    lamp.position.set(lx, 10.4, lz);
    lamp.rotation.y = gantryYaw;
    g.add(lamp);

    const spotPool = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), warmFloodPoolMat);
    spotPool.rotation.x = -Math.PI / 2;
    spotPool.position.set(lx, 0.14, lz);
    g.add(spotPool);
  }

  // Glowing Curb Guide Reflector Posts around full track perimeter (clear night silhouette)
  const amberReflectorMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const cyanReflectorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  nightBeaconMats.push(amberReflectorMat, cyanReflectorMat);
  const beaconPairs = 64;
  const beaconPostGeo = new THREE.BoxGeometry(0.18, 0.65, 0.18);
  const beaconCapGeo = new THREE.BoxGeometry(0.28, 0.24, 0.28);
  for (let i = 0; i < beaconPairs; i++) {
    const bt = i / beaconPairs;
    const pt = curve.getPointAt(bt);
    const tan = curve.getTangentAt(bt).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, up).normalize();
    const capMat = i % 4 === 0 ? cyanReflectorMat : amberReflectorMat;
    for (const side of [-1, 1] as const) {
      const rx = pt.x + rVec.x * side * (halfWidth + 1.05);
      const rz = pt.z + rVec.z * side * (halfWidth + 1.05);
      const post = new THREE.Mesh(beaconPostGeo, metalMat);
      post.position.set(rx, pt.y + 0.34, rz);
      g.add(post);
      const cap = new THREE.Mesh(beaconCapGeo, capMat);
      cap.position.set(rx, pt.y + 0.72, rz);
      g.add(cap);
    }
  }

  return {
    group: g,
    tuskenSnipers,
    finishLineT,
    gridSlots,
    floodTowerAnchors,
    nightLampMats,
    nightBeaconMats,
  };
}

/**
 * Custom PS2 Broadcast Holo/CRT Screen ShaderMaterial with subtle scanlines,
 * phosphor contrast boost, and a top-right ● LIVE broadcast indicator.
 */
function createBroadcastScreenMaterial(broadcastTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: broadcastTex },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 centered = vUv - 0.5;
        float dist2 = dot(centered, centered);
        vec3 col = texture2D(uMap, vUv).rgb;

        // Gentle CRT vignette without high-frequency Moire striping
        float vig = 1.0 - smoothstep(0.22, 0.52, dist2) * 0.28;
        col *= vig;

        // Subtle holo-amber bezel border frame (linear-space dark bronze)
        float borderX = step(0.025, vUv.x) * step(vUv.x, 0.975);
        float borderY = step(0.03, vUv.y) * step(vUv.y, 0.97);
        float inFrame = borderX * borderY;
        col = mix(vec3(0.14, 0.09, 0.04), col, inFrame);

        // Crisp subtle top-right tally dot inside bezel
        vec2 dotPos = vec2(0.92, 0.91);
        float dDot = length((vUv - dotPos) * vec2(1.33, 1.0));
        if (dDot < 0.018) {
          float pulse = 0.65 + 0.35 * sin(uTime * 5.0);
          col = vec3(0.95 * pulse, 0.08, 0.05);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    toneMapped: false,
  });
}

/**
 * Builds an angled stadium Broadcast Jumbotron housing + CRT screen mesh.
 */
function buildJumbotronAssembly(
  width: number,
  height: number,
  tex: TextureLibrary,
  screenMat: THREE.ShaderMaterial,
  opts?: { noLegs?: boolean; legHeight?: number }
): { assembly: THREE.Group; screenMesh: THREE.Mesh } {
  const g = new THREE.Group();
  const housingMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x3b424c,
    shininess: 46,
    vertexColors: true,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0xd97706,
    shininess: 32,
  });

  // Heavy structural backing casing
  const box = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(width + 1.2, height + 1.2, 1.0), -(height + 1.2) * 0.5, (height + 1.2) * 0.5, 0.65, 1.02),
    housingMat
  );
  box.position.z = -0.58;
  g.add(box);

  // Top & bottom amber warning trim rails
  for (const sy of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width + 1.4, 0.36, 1.15), trimMat);
    rail.position.set(0, sy * (height * 0.5 + 0.54), -0.52);
    g.add(rail);
  }

  // Twin vertical truss legs anchored cleanly to the stadium ground
  if (!opts?.noLegs) {
    const legH = opts?.legHeight ?? 11.5;
    for (const sx of [-width * 0.34, width * 0.34]) {
      const leg = new THREE.Mesh(
        bakeVerticalAO(new THREE.BoxGeometry(0.95, legH, 0.95), -legH * 0.5, legH * 0.5, 0.6, 1.0),
        housingMat
      );
      leg.position.set(sx, -height * 0.5 - legH * 0.5 - 0.3, -0.55);
      g.add(leg);
    }
  }

  // Front Live Broadcast CRT Screen
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), screenMat);
  screenMesh.position.z = 0.02;
  g.add(screenMesh);

  return { assembly: g, screenMesh };
}

/**
 * Composite personal armrest/pedestal console with a live tilted race broadcast screen
 * mounted directly in front of each spectator seat (visible immediately when looking down).
 */
function buildPersonalSeatPodium(
  tex: TextureLibrary,
  screenMat: THREE.ShaderMaterial,
  screenLocalY: number,
  screenTiltX: number,
  accentHex: number
): { group: THREE.Group; screenMesh: THREE.Mesh } {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x373f4a,
    specular: 0x94a3b8,
    shininess: 52,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0xd97706,
    shininess: 32,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: accentHex });

  // Deck-bolted base flange
  const baseFlange = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.18, 0.23, 0.06, 8), -0.03, 0.03, 0.65, 1.0),
    metalMat
  );
  baseFlange.position.y = 0.03;
  g.add(baseFlange);

  // Ribbed dark-metal pedestal column
  const stalkH = Math.max(0.5, screenLocalY - 0.14);
  const stalk = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.055, 0.085, stalkH, 8), -stalkH * 0.5, stalkH * 0.5, 0.6, 1.0),
    metalMat
  );
  stalk.position.set(0, stalkH * 0.5 + 0.04, -0.03);
  g.add(stalk);

  // Brass mid collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 10), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, stalkH * 0.62, -0.03);
  g.add(collar);

  // Articulated yoke knuckle supporting the angled monitor head
  const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), metalMat);
  knuckle.position.set(0, screenLocalY - 0.1, -0.04);
  g.add(knuckle);

  // Tilted Monitor Head Pivot (faces up-and-back directly toward seated player's eyes)
  const head = new THREE.Group();
  head.position.set(0, screenLocalY, 0);
  head.rotation.x = screenTiltX;
  g.add(head);

  const w = 0.58;
  const h = 0.39;

  // Armored rear casing
  const casing = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.09, h + 0.09, 0.065),
    metalMat
  );
  casing.position.z = -0.036;
  head.add(casing);

  // Top desert glare sun-hood visor
  const hood = new THREE.Mesh(new THREE.BoxGeometry(w + 0.11, 0.025, 0.1), metalMat);
  hood.position.set(0, h * 0.5 + 0.045, 0.015);
  head.add(hood);

  // Bottom control rail trim + mini side grab handles
  const bottomTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.035, 0.075), trimMat);
  bottomTrim.position.set(0, -h * 0.5 - 0.042, -0.01);
  head.add(bottomTrim);

  for (const sx of [-1, 1] as const) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, h * 0.72, 6), trimMat);
    grip.position.set(sx * (w * 0.5 + 0.062), 0, -0.01);
    head.add(grip);
  }

  // Tiny status indicator LEDs along bottom bezel
  const ledLeft = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 0.012), accentMat);
  ledLeft.position.set(-w * 0.35, -h * 0.5 - 0.025, 0.026);
  head.add(ledLeft);
  const ledRight = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.018, 0.012),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  ledRight.position.set(w * 0.38, -h * 0.5 - 0.025, 0.026);
  head.add(ledRight);

  // Crisp Live Race Broadcast Monitor Plane (shared broadcastRt texture -> 0 extra render cost)
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat);
  screenMesh.position.z = 0.002;
  head.add(screenMesh);

  return { group: g, screenMesh };
}

/**
 * Helper to create a lathe profile along local +Z (nose forward) from [radius, zPos] pairs.
 */
function makeLatheZ(
  pts: [number, number][],
  segs: number,
  mat: THREE.Material
): THREE.Mesh {
  const vec2s = pts.map(([r, z]) => new THREE.Vector2(Math.max(0.001, r), z));
  const geo = new THREE.LatheGeometry(vec2s, segs);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Helper to create curved power coupling cables or crackling energy arcs.
 */
function makeTubeCurve(
  pts: THREE.Vector3[],
  radius: number,
  tubularSegs: number,
  mat: THREE.Material
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, 6, false);
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds 5 handcrafted, distinct PS2-era Star Wars Podracers (no boxy placeholders):
 * sculpted LatheGeometry pods, curved TubeGeometry harnesses, distinct turbine architectures,
 * pilot helmets with racing goggles, and animated intake rotors / gyro-rings.
 */
export function buildPodracerModel(
  spec: PodracerSpec,
  tex: TextureLibrary
): {
  group: THREE.Group;
  flameL: THREE.Mesh;
  flameR: THREE.Mesh;
  engineLight: THREE.PointLight;
  spinners: THREE.Object3D[];
  binder: THREE.Mesh;
} {
  const g = new THREE.Group();
  const spinners: THREE.Object3D[] = [];

  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: spec.primaryHex,
    specular: 0xe2e8f0,
    shininess: 64,
  });
  const accentMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: spec.accentHex,
    specular: 0xfff3d0,
    shininess: 70,
  });
  const darkMetal = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x262b33,
    specular: 0x64748b,
    shininess: 48,
  });
  const chromeMat = new THREE.MeshPhongMaterial({
    color: 0xdbeafe,
    specular: 0xffffff,
    shininess: 92,
  });
  const canopyMat = new THREE.MeshPhongMaterial({
    color: 0x1e293b,
    specular: 0x93c5fd,
    shininess: 95,
    transparent: true,
    opacity: 0.85,
  });
  const goggleMat = new THREE.MeshBasicMaterial({ color: spec.engineHex });
  const binderMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
  const coreGlowMat = new THREE.MeshBasicMaterial({ color: spec.engineHex });
  const flameMat = new THREE.MeshBasicMaterial({
    color: spec.engineHex,
    transparent: true,
    opacity: 0.92,
  });

  // --------------------------------------------------------------------------
  // 1. SCULPTED COCKPIT POD & PILOT BUST (Unique per Podracer)
  // --------------------------------------------------------------------------
  const podGroup = new THREE.Group();
  podGroup.position.set(0, 0.14, -1.8);
  g.add(podGroup);

  if (spec.id === 'titan_brute') {
    // Heavy sloped armored wedge-hull with flared armored cheeks & dual retro-vents
    const hull = makeLatheZ(
      [
        [0.01, -1.15],
        [0.42, -0.95],
        [0.56, -0.25],
        [0.52, 0.45],
        [0.34, 0.92],
        [0.01, 1.1],
      ],
      8,
      hullMat
    );
    hull.scale.set(1.22, 0.72, 1.0);
    podGroup.add(hull);

    // Armored jaw skirts & dorsal spine plate
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.45, 6), accentMat);
      cheek.rotation.x = Math.PI / 2;
      cheek.position.set(sx * 0.56, -0.04, 0.05);
      podGroup.add(cheek);
    }
    const cowl = makeLatheZ(
      [
        [0.2, -0.4],
        [0.34, 0.05],
        [0.16, 0.42],
      ],
      8,
      canopyMat
    );
    cowl.position.set(0, 0.22, 0.08);
    podGroup.add(cowl);
  } else if (spec.id === 'crimson_dart') {
    // Razor-thin needle fuselage with swept delta shark fins
    const hull = makeLatheZ(
      [
        [0.01, -1.15],
        [0.24, -0.82],
        [0.36, -0.15],
        [0.31, 0.55],
        [0.15, 1.15],
        [0.01, 1.42],
      ],
      10,
      hullMat
    );
    hull.scale.set(0.95, 0.78, 1.0);
    podGroup.add(hull);

    const dorsalFin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.9, 4), accentMat);
    dorsalFin.rotation.x = -0.55;
    dorsalFin.scale.set(0.35, 1.0, 1.4);
    dorsalFin.position.set(0, 0.42, -0.55);
    podGroup.add(dorsalFin);

    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 4), accentMat);
      wing.rotation.z = sx * -Math.PI * 0.42;
      wing.rotation.y = sx * 0.25;
      wing.scale.set(0.28, 1.0, 1.6);
      wing.position.set(sx * 0.48, 0.04, -0.35);
      podGroup.add(wing);
    }
  } else if (spec.id === 'scrap_rig') {
    // Welded tubular salvage pod with exposed roll-cage & side propellant drum
    const tub = makeLatheZ(
      [
        [0.01, -0.95],
        [0.44, -0.7],
        [0.48, 0.1],
        [0.38, 0.65],
        [0.01, 0.9],
      ],
      8,
      hullMat
    );
    tub.scale.set(1.0, 0.75, 1.0);
    podGroup.add(tub);

    for (const sx of [-1, 1]) {
      const cage = makeTubeCurve(
        [
          new THREE.Vector3(sx * 0.34, 0.05, -0.7),
          new THREE.Vector3(sx * 0.32, 0.56, -0.15),
          new THREE.Vector3(sx * 0.24, 0.24, 0.58),
        ],
        0.045,
        8,
        accentMat
      );
      podGroup.add(cage);
    }
    const fuelDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.85, 8), chromeMat);
    fuelDrum.rotation.x = Math.PI / 2;
    fuelDrum.position.set(-0.46, 0.12, -0.15);
    podGroup.add(fuelDrum);
  } else if (spec.id === 'dune_viper') {
    // Curved manta-wing teardrop pod
    const hull = makeLatheZ(
      [
        [0.01, -1.05],
        [0.34, -0.75],
        [0.46, -0.05],
        [0.36, 0.62],
        [0.01, 0.98],
      ],
      10,
      hullMat
    );
    hull.scale.set(1.18, 0.68, 1.0);
    podGroup.add(hull);

    for (const sx of [-1, 1]) {
      const manta = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.28, 0.9, 6), accentMat);
      manta.rotation.z = sx * -Math.PI * 0.48;
      manta.rotation.x = 0.2;
      manta.position.set(sx * 0.54, 0.06, -0.2);
      podGroup.add(manta);
    }
  } else {
    // 'twin_sun': Anakin-inspired tapered bullet pod with twin rear stabilizer tails & whip antenna
    const hull = makeLatheZ(
      [
        [0.01, -1.1],
        [0.3, -0.78],
        [0.44, -0.08],
        [0.38, 0.58],
        [0.2, 0.96],
        [0.01, 1.12],
      ],
      12,
      hullMat
    );
    hull.scale.set(1.0, 0.78, 1.0);
    podGroup.add(hull);

    for (const sx of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.42), accentMat);
      tail.position.set(sx * 0.26, 0.34, -0.72);
      tail.rotation.z = sx * -0.42;
      tail.rotation.x = -0.25;
      podGroup.add(tail);
    }
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.9, 5), chromeMat);
    whip.position.set(0.24, 0.65, -0.75);
    whip.rotation.x = -0.35;
    podGroup.add(whip);
  }

  // Sculpted Canopy Windscreen + Pilot Helmet & Glowing Goggles on every cockpit pod
  const windscreen = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
    canopyMat
  );
  windscreen.scale.set(0.95, 0.78, 1.35);
  windscreen.position.set(0, 0.24, 0.14);
  podGroup.add(windscreen);

  const pilotHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), chromeMat);
  pilotHelmet.position.set(0, 0.34, -0.08);
  podGroup.add(pilotHelmet);

  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.065, 0.12), goggleMat);
  goggles.position.set(0, 0.37, 0.04);
  podGroup.add(goggles);

  // --------------------------------------------------------------------------
  // 2. UNIQUE FORWARD TURBINE NACELLES & CURVED CONTROL HARNESSES
  // --------------------------------------------------------------------------
  const buildTurbine = (side: -1 | 1): THREE.Mesh => {
    const engineX = side * (spec.id === 'titan_brute' ? 1.24 : spec.id === 'crimson_dart' ? 0.96 : 1.08);
    const engineY = spec.id === 'titan_brute' ? 0.18 : 0.22;
    const engineZ = spec.id === 'crimson_dart' ? 1.28 : 1.05;

    const ng = new THREE.Group();
    ng.position.set(engineX, engineY, engineZ);
    g.add(ng);

    let nozzleZ = -1.25;
    let flameRadius = 0.24;
    let flameLen = 2.4;

    if (spec.id === 'titan_brute') {
      // Split-X Juggernaut Engine: central ribbed core + 4 splayed X-armor scoops + amber intake slits
      const core = makeLatheZ(
        [
          [0.24, -1.45],
          [0.36, -0.9],
          [0.4, 0.2],
          [0.34, 1.15],
          [0.22, 1.48],
        ],
        10,
        darkMetal
      );
      ng.add(core);

      // 4 Splayed X-frame cowling jaws around engine barrel
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 2.25), hullMat);
        jaw.position.set(Math.cos(ang) * 0.38, Math.sin(ang) * 0.38, 0.15);
        jaw.rotation.z = ang;
        jaw.castShadow = true;
        ng.add(jaw);

        const fang = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.65, 5), accentMat);
        fang.rotation.x = Math.PI / 2;
        fang.position.set(Math.cos(ang) * 0.44, Math.sin(ang) * 0.44, 1.52);
        ng.add(fang);
      }
      // Glowing inner intake core
      const glowCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.35, 8), coreGlowMat);
      glowCore.rotation.x = Math.PI / 2;
      glowCore.position.z = 1.25;
      ng.add(glowCore);

      nozzleZ = -1.52;
      flameRadius = 0.34;
      flameLen = 2.65;
    } else if (spec.id === 'crimson_dart') {
      // Razor-thin lance turbine with triple magnetic accelerator rings & swept spear blade
      const lance = makeLatheZ(
        [
          [0.16, -1.65],
          [0.26, -0.8],
          [0.29, 0.45],
          [0.21, 1.45],
          [0.04, 1.95],
        ],
        10,
        hullMat
      );
      ng.add(lance);

      for (const rz of [-0.65, 0.15, 0.88]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 12), chromeMat);
        ring.position.z = rz;
        ng.add(ring);
      }
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 1.75), accentMat);
      blade.position.set(side * 0.18, 0.18, -0.2);
      blade.rotation.z = side * -0.58;
      ng.add(blade);

      nozzleZ = -1.68;
      flameRadius = 0.22;
      flameLen = 2.85;
    } else if (spec.id === 'dune_viper') {
      // Hourglass Flared Trumpet Bell-Intake with 3 curved dorsal/lateral fins
      const bell = makeLatheZ(
        [
          [0.2, -1.35],
          [0.34, -0.55],
          [0.25, 0.25],
          [0.38, 1.05],
          [0.48, 1.38],
        ],
        12,
        hullMat
      );
      ng.add(bell);

      const intakeRim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 6, 12), accentMat);
      intakeRim.position.z = 1.38;
      ng.add(intakeRim);

      const innerCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 8), coreGlowMat);
      innerCone.rotation.x = Math.PI / 2;
      innerCone.position.z = 1.25;
      ng.add(innerCone);

      for (let f = 0; f < 3; f++) {
        const ang = (f / 3) * Math.PI * 2 + Math.PI * 0.5;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 1.25), accentMat);
        fin.position.set(Math.cos(ang) * 0.42, Math.sin(ang) * 0.42, -0.35);
        fin.rotation.z = ang + Math.PI * 0.5;
        ng.add(fin);
      }

      nozzleZ = -1.42;
      flameRadius = 0.28;
      flameLen = 2.5;
    } else if (spec.id === 'scrap_rig') {
      // Welded Salvage Turbine encircled by a spinning Spoked Gyro-Ring Shroud
      const drum = makeLatheZ(
        [
          [0.22, -1.25],
          [0.36, -0.6],
          [0.32, 0.3],
          [0.4, 0.95],
          [0.28, 1.25],
        ],
        9,
        hullMat
      );
      ng.add(drum);

      const gyroGroup = new THREE.Group();
      gyroGroup.position.z = 0.35;
      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.065, 6, 14), accentMat);
      gyroGroup.add(shroud);
      for (let s = 0; s < 4; s++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.2, 5), chromeMat);
        spoke.rotation.z = (s / 4) * Math.PI;
        gyroGroup.add(spoke);
      }
      ng.add(gyroGroup);
      spinners.push(gyroGroup);

      // Crooked twin exhaust stacks on outer flank
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.25, 6), darkMetal);
      pipe.rotation.x = Math.PI * 0.42;
      pipe.rotation.z = side * -0.22;
      pipe.position.set(side * 0.36, 0.25, -0.55);
      ng.add(pipe);

      nozzleZ = -1.32;
      flameRadius = 0.3;
      flameLen = 2.55;
    } else {
      // 'twin_sun': Tapered twin-cone radial turbine with 3 outward cooling paddles & spinning intake rotor
      const barrel = makeLatheZ(
        [
          [0.2, -1.35],
          [0.34, -0.65],
          [0.36, 0.35],
          [0.3, 1.1],
          [0.38, 1.42],
        ],
        12,
        hullMat
      );
      ng.add(barrel);

      const brassLip = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 12), accentMat);
      brassLip.position.z = 1.42;
      ng.add(brassLip);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.z = 1.28;
      const hub = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), coreGlowMat);
      hub.rotation.x = Math.PI / 2;
      rotorGroup.add(hub);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.08), chromeMat);
        blade.rotation.z = (b / 4) * Math.PI;
        rotorGroup.add(blade);
      }
      ng.add(rotorGroup);
      spinners.push(rotorGroup);

      // 3 angled Anakin-style rear radial cooling flaps
      for (let f = 0; f < 3; f++) {
        const ang = (f / 3) * Math.PI * 2 + (side > 0 ? 0.2 : -0.2);
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.92), accentMat);
        flap.position.set(Math.cos(ang) * 0.42, Math.sin(ang) * 0.42, -0.78);
        flap.rotation.z = ang + Math.PI * 0.5;
        flap.rotation.x = 0.24;
        ng.add(flap);
      }

      nozzleZ = -1.42;
      flameRadius = 0.28;
      flameLen = 2.55;
    }

    // Tapered Metallic Exhaust Nozzle + Roaring Plasma Flame Cone
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(flameRadius * 0.92, flameRadius * 0.72, 0.4, 8),
      darkMetal
    );
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.z = nozzleZ;
    ng.add(nozzle);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(flameRadius * 0.95, flameLen, 8),
      flameMat.clone()
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = nozzleZ - flameLen * 0.5 - 0.1;
    ng.add(flame);

    // Swept Curved Control Harness Cables connecting forward turbine back to cockpit pod
    const cable = makeTubeCurve(
      [
        new THREE.Vector3(engineX * 0.9, engineY - 0.04, engineZ - 0.85),
        new THREE.Vector3(engineX * 0.55, 0.02, -0.35),
        new THREE.Vector3(side * 0.34, 0.14, -1.6),
      ],
      0.036,
      10,
      darkMetal
    );
    g.add(cable);

    return flame;
  };

  const flameL = buildTurbine(-1);
  const flameR = buildTurbine(1);

  // Heavy structural brace (only on Titan Brute) + Crackling Curved Energy Binder Arc between intakes
  if (spec.id === 'titan_brute') {
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.35, 6), darkMetal);
    brace.rotation.z = Math.PI / 2;
    brace.position.set(0, 0.18, 0.85);
    g.add(brace);
  }

  const spanX = spec.id === 'titan_brute' ? 1.05 : 0.92;
  const binder = makeTubeCurve(
    [
      new THREE.Vector3(-spanX, 0.22, 1.45),
      new THREE.Vector3(-spanX * 0.45, 0.3, 1.52),
      new THREE.Vector3(0, 0.18, 1.4),
      new THREE.Vector3(spanX * 0.45, 0.28, 1.54),
      new THREE.Vector3(spanX, 0.22, 1.45),
    ],
    0.045,
    12,
    binderMat
  );
  g.add(binder);

  const engineLight = new THREE.PointLight(spec.engineHex, 8.5, 15, 1.7);
  engineLight.position.set(0, 0.3, -0.2);
  g.add(engineLight);

  g.scale.setScalar(1.26);
  return { group: g, flameL, flameR, engineLight, spinners, binder };
}

/**
 * Live Full-Scale 3-Lap Spline Podrace Simulation, Jumbotron Broadcast Director,
 * Heavy Dust & Spark Effects, Camera Shake, Crowd Roar, and Intense Doppler Web Audio.
 */
export class PodraceController {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly group: THREE.Group;
  public readonly racers: PodracerRuntime[] = [];
  public readonly tracksideCamAnchors: THREE.Vector3[] = [];
  public status: RaceStatus = 'OPEN';
  public waitingForSeat = true;
  public heatNumber = 1;
  public countdown = 5;
  public elapsed = 0;
  public readonly totalLaps = 3;
  public callout: string | null = 'TAKE A SEAT IN THE ARENA TO START';
  public calloutTimer = 0;
  public activeBet: PodraceHudState['activeBet'] = null;
  public lastSettlement: string | null = null;
  public cameraShake = 0;
  public readonly finishLineT: number;

  private lastLeaderId = '';
  private finalLapAnnounced = false;
  private tuskenCalloutCooldown = 0;
  private tuskenSnipers: TuskenSniperRuntime[] = [];
  private wasSeatedLastTick = false;
  private serverSyncActive = false;
  private floodTowerAnchors: THREE.Vector3[] = [];
  private nightLampMats: { mat: THREE.MeshBasicMaterial; baseOpacity: number }[] = [];
  private nightBeaconMats: THREE.MeshBasicMaterial[] = [];
  private arenaFloodLights: THREE.PointLight[] = [];
  private pooledTrackLights: THREE.PointLight[] = [];

  // Broadcast Jumbotrons + Director AI
  private jumbotronScreens: THREE.Mesh[] = [];
  private screenMat: THREE.ShaderMaterial | null = null;
  private broadcastMode: BroadcastCutMode = 'chase';
  private broadcastCutTimer = 4.2;
  private broadcastFocusId: string | null = null;
  private broadcastFlybyPos = new THREE.Vector3(60, 4.5, 10);
  private _bPos = new THREE.Vector3();
  private _bLook = new THREE.Vector3();
  private _bOffset = new THREE.Vector3();

  private dustPool: {
    active: boolean;
    sprite: THREE.Sprite;
    vel: THREE.Vector3;
    life: number;
    maxLife: number;
  }[] = [];

  private sparkPool: {
    active: boolean;
    sprite: THREE.Sprite;
    vel: THREE.Vector3;
    life: number;
    maxLife: number;
  }[] = [];

  private tracerPool: {
    active: boolean;
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    life: number;
    targetPod: PodracerRuntime | null;
  }[] = [];

  // Multi-oscillator Web Audio Doppler + Wind-Tear + Continuous Stadium Crowd Bed & Surges
  private audioCtx: AudioContext | null = null;
  private synthGain: GainNode | null = null;
  private oscMain: OscillatorNode | null = null;
  private oscDetune: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscLfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private whooshGain: GainNode | null = null;
  private whooshFilter: BiquadFilterNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdBedLowGain: GainNode | null = null;
  private crowdBedMidGain: GainNode | null = null;
  private crowdBedAirGain: GainNode | null = null;
  private crowdBedMidFilter: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private _tmpPos = new THREE.Vector3();
  private _tmpTan = new THREE.Vector3();
  private _tmpRight = new THREE.Vector3();
  private _tmpUp = new THREE.Vector3(0, 1, 0);
  private _tmpVel = new THREE.Vector3();
  private _tmpRel = new THREE.Vector3();
  private _tmpMuzzlePos = new THREE.Vector3();
  private _tmpAimDir = new THREE.Vector3();

  constructor(tex: TextureLibrary, broadcastTex?: THREE.Texture) {
    this.curve = createPodraceTrackCurve();
    this.group = new THREE.Group();
    const trackBuilt = buildPodraceTrackMesh(this.curve, tex);
    this.group.add(trackBuilt.group);
    this.tuskenSnipers = trackBuilt.tuskenSnipers;
    this.finishLineT = trackBuilt.finishLineT;
    this.floodTowerAnchors = trackBuilt.floodTowerAnchors;
    this.nightLampMats = trackBuilt.nightLampMats;
    this.nightBeaconMats = trackBuilt.nightBeaconMats;

    // 2 Arena Straightaway Flood PointLights (gantry + starting grid) & 3 Dynamic Pooled Circuit Lights
    for (const ax of [-14, 10]) {
      const al = new THREE.PointLight(0xffe1a8, 0, 86, 1.25);
      al.position.set(ax, 12.2, 14.5);
      this.group.add(al);
      this.arenaFloodLights.push(al);
    }
    for (let i = 0; i < 3; i++) {
      const pl = new THREE.PointLight(0xffd89b, 0, 96, 1.25);
      pl.position.set(0, 9.5, -20);
      this.group.add(pl);
      this.pooledTrackLights.push(pl);
    }

    // Dramatic Trackside Cameras placed at iconic map landmarks
    this.tracksideCamAnchors.push(
      new THREE.Vector3(78, 5.2, 22),       // Turn 1 / Mushroom Mesa exit
      new THREE.Vector3(212, 8.5, -245),    // Beggar's Canyon overlook
      new THREE.Vector3(-42, 4.6, -326),    // Inside Laguna Caves tunnel
      new THREE.Vector3(-156, 12.0, -356),  // Canyon Dune Turn (Tusken ambush view!)
      new THREE.Vector3(-148, 5.5, 18)      // Hutt Flats final straightaway
    );

    // Mount 3 Non-Overlapping Live Broadcast Jumbotrons cleanly clear of Grandstands, Cliffs & Domes
    if (broadcastTex) {
      this.screenMat = createBroadcastScreenMaterial(broadcastTex);

      const westNorthScreen = buildJumbotronAssembly(13.6, 10.2, tex, this.screenMat, { legHeight: 21.5 });
      westNorthScreen.assembly.position.set(-22.5, 26.6, -22.2);
      westNorthScreen.assembly.rotation.set(0.06, 0.14, 0);
      this.group.add(westNorthScreen.assembly);
      this.jumbotronScreens.push(westNorthScreen.screenMesh);

      const gantryScreen = buildJumbotronAssembly(6.8, 5.1, tex, this.screenMat, { noLegs: true });
      gantryScreen.assembly.position.set(-2.0, 13.45, 14.5);
      gantryScreen.assembly.rotation.set(0.04, 0, 0);
      this.group.add(gantryScreen.assembly);
      this.jumbotronScreens.push(gantryScreen.screenMesh);

      const eastNorthScreen = buildJumbotronAssembly(13.6, 10.2, tex, this.screenMat, { legHeight: 21.5 });
      eastNorthScreen.assembly.position.set(12.0, 26.6, -22.2);
      eastNorthScreen.assembly.rotation.set(0.06, -0.18, 0);
      this.group.add(eastNorthScreen.assembly);
      this.jumbotronScreens.push(eastNorthScreen.screenMesh);

      // Mount a personal live-race monitor podium in front of EVERY seat slot (6 sections × 2 seats = 12!)
      for (const seat of MOS_ESPA_SEATS) {
        const accentHex =
          seat.id === 'seat_top_rim' || seat.id === 'seat_vip_box'
            ? 0xfbbf24
            : seat.id === 'seat_front_row'
            ? 0xf97316
            : 0x38bdf8;
        ([0, 1] as const).forEach((slotIdx) => {
          const podTf = getPodiumWorldTransform(seat, slotIdx);
          const podium = buildPersonalSeatPodium(
            tex,
            this.screenMat!,
            podTf.screenLocalY,
            podTf.screenTiltX,
            slotIdx === 0 ? accentHex : 0x38bdf8
          );
          podium.group.position.set(podTf.x, podTf.y, podTf.z);
          podium.group.rotation.y = podTf.yaw;
          this.group.add(podium.group);
          this.jumbotronScreens.push(podium.screenMesh);
        });
      }
    }

    const startGridSlots = trackBuilt.gridSlots;

    // Build Tusken Raider Cycler Rifle tracer bolt pool
    const tracerGeo = new THREE.BoxGeometry(0.18, 0.18, 3.8);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xff4b2b });
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(tracerGeo, tracerMat);
      m.visible = false;
      this.group.add(m);
      this.tracerPool.push({
        active: false,
        mesh: m,
        vel: new THREE.Vector3(),
        life: 0,
        targetPod: null,
      });
    }

    // Build 5 distinct Podracers
    PODRACER_ROSTER.forEach((spec, idx) => {
      const built = buildPodracerModel(spec, tex);
      this.group.add(built.group);
      const slot = startGridSlots[idx % startGridSlots.length];
      this.racers.push({
        spec,
        group: built.group,
        flameL: built.flameL,
        flameR: built.flameR,
        engineLight: built.engineLight,
        spinners: built.spinners,
        binder: built.binder,
        progress: slot.t,
        lap: 1,
        speed: 0,
        laneOffset: slot.lane,
        targetLaneOffset: slot.lane,
        boostTimer: 0,
        stallTimer: 0,
        dnf: false,
        finished: false,
        parked: true,
        finishTime: 0,
        gridT: slot.t,
        gridLane: slot.lane,
        bankAngle: 0,
        laneVel: 0,
        smoothYaw: Math.PI / 2,
        rank: idx + 1,
        odds: spec.baseOdds,
        condition: 'STEADY',
        formScore: 3,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        tangent: new THREE.Vector3(1, 0, 0),
        dustTimer: 0,
        sparkTimer: 0,
      });
    });

    // Heavy Dust Plume Particle Pool
    for (let i = 0; i < 64; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.blasterGlow,
          color: 0xdab482,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        })
      );
      sp.visible = false;
      this.group.add(sp);
      this.dustPool.push({
        active: false,
        sprite: sp,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.65,
      });
    }

    // Bright Orange/White Engine Spark Pool (stalls, boosts, scrapes, DNFs)
    for (let i = 0; i < 40; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.blasterGlow,
          color: i % 2 === 0 ? 0xfbbf24 : 0xfff3c4,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.visible = false;
      this.group.add(sp);
      this.sparkPool.push({
        active: false,
        sprite: sp,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.32,
      });
    }

    this.prepareNextHeat(true);
  }

  public setScreensVisible(visible: boolean) {
    for (const m of this.jumbotronScreens) {
      m.visible = visible;
    }
  }

  public initDopplerAudio() {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
      return;
    }
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    this.audioCtx = new Ctx();
    const t0 = this.audioCtx.currentTime;

    // 1. Snarling Twin-Turbine Engine Synth (Main + Detuned Sawtooth + Sub Triangle + Chug LFO)
    this.filter = this.audioCtx.createBiquadFilter();
    this.filter.type = 'bandpass';
    this.filter.frequency.value = 520;
    this.filter.Q.value = 1.65;

    this.synthGain = this.audioCtx.createGain();
    this.synthGain.gain.value = 0.0001;

    this.oscMain = this.audioCtx.createOscillator();
    this.oscMain.type = 'sawtooth';
    this.oscMain.frequency.value = 115;

    this.oscDetune = this.audioCtx.createOscillator();
    this.oscDetune.type = 'sawtooth';
    this.oscDetune.frequency.value = 118;

    this.oscSub = this.audioCtx.createOscillator();
    this.oscSub.type = 'triangle';
    this.oscSub.frequency.value = 58;

    // Chugging turbine LFO modulating filter frequency
    this.oscLfo = this.audioCtx.createOscillator();
    this.oscLfo.type = 'sine';
    this.oscLfo.frequency.value = 24;
    this.lfoGain = this.audioCtx.createGain();
    this.lfoGain.gain.value = 140;
    this.oscLfo.connect(this.lfoGain);
    this.lfoGain.connect(this.filter.frequency);

    this.oscMain.connect(this.filter);
    this.oscDetune.connect(this.filter);
    this.oscSub.connect(this.filter);
    this.filter.connect(this.synthGain);
    this.synthGain.connect(this.audioCtx.destination);

    this.oscMain.start(t0);
    this.oscDetune.start(t0);
    this.oscSub.start(t0);
    this.oscLfo.start(t0);

    // Helper: create an uncorrelated, seamlessly crossfaded pink/brown noise loop (zero click, zero harsh hiss)
    const makeWarmNoiseBuffer = (seconds: number, brownMix: number): AudioBuffer => {
      const len = Math.floor(this.audioCtx!.sampleRate * seconds);
      const fadeLen = Math.floor(this.audioCtx!.sampleRate * 0.45);
      const raw = new Float32Array(len + fadeLen);
      // Paul Kellet pink noise state + gentle one-pole brown integration
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, brown = 0;
      for (let i = 0; i < raw.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
        brown = (brown + 0.02 * w) / 1.02;
        raw[i] = pink * (1 - brownMix) + brown * 3.1 * brownMix;
      }
      // Equal-power tail-to-head crossfade so the loop wraps silently with zero pulse/click
      const buf = this.audioCtx!.createBuffer(1, len, this.audioCtx!.sampleRate);
      const out = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        if (i < fadeLen) {
          const a = i / fadeLen;
          const fadeIn = Math.sin(a * Math.PI * 0.5);
          const fadeOut = Math.cos(a * Math.PI * 0.5);
          out[i] = raw[i] * fadeIn + raw[len + i] * fadeOut;
        } else {
          out[i] = raw[i];
        }
      }
      return buf;
    };

    // 2. Shared Noise Buffer for Supersonic Fly-By Whoosh & Tusken Cycler Rifle
    const whooshBuf = makeWarmNoiseBuffer(4.0, 0.18);
    this.noiseBuf = whooshBuf;

    const whooshSrc = this.audioCtx.createBufferSource();
    whooshSrc.buffer = whooshBuf;
    whooshSrc.loop = true;
    this.whooshFilter = this.audioCtx.createBiquadFilter();
    this.whooshFilter.type = 'bandpass';
    this.whooshFilter.frequency.value = 820;
    this.whooshFilter.Q.value = 0.85;
    this.whooshGain = this.audioCtx.createGain();
    this.whooshGain.gain.value = 0.0001;
    whooshSrc.connect(this.whooshFilter);
    this.whooshFilter.connect(this.whooshGain);
    this.whooshGain.connect(this.audioCtx.destination);
    whooshSrc.start(t0);

    // 3. Uncorrelated Multi-Band Stadium Crowd (warm pink/brown noise, low-Q vocal formants, no hiss/comb-filtering)
    const crowdSurgeBuf = makeWarmNoiseBuffer(5.2, 0.32);
    const crowdSrc = this.audioCtx.createBufferSource();
    crowdSrc.buffer = crowdSurgeBuf;
    crowdSrc.loop = true;
    crowdSrc.playbackRate.value = 0.96;
    const crowdFilter = this.audioCtx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 720;
    crowdFilter.Q.value = 0.48;
    const crowdTamer = this.audioCtx.createBiquadFilter();
    crowdTamer.type = 'lowpass';
    crowdTamer.frequency.value = 1850;
    this.crowdFilter = crowdFilter;
    this.crowdGain = this.audioCtx.createGain();
    this.crowdGain.gain.value = 0.0001;
    crowdSrc.connect(crowdFilter);
    crowdFilter.connect(crowdTamer);
    crowdTamer.connect(this.crowdGain);
    this.crowdGain.connect(this.audioCtx.destination);
    crowdSrc.start(t0, 0.7);

    // Low stadium bowl rumble / chest murmur
    const bedLowBuf = makeWarmNoiseBuffer(6.1, 0.68);
    const bedLowSrc = this.audioCtx.createBufferSource();
    bedLowSrc.buffer = bedLowBuf;
    bedLowSrc.loop = true;
    bedLowSrc.playbackRate.value = 0.91;
    const bedLowFilter = this.audioCtx.createBiquadFilter();
    bedLowFilter.type = 'lowpass';
    bedLowFilter.frequency.value = 300;
    this.crowdBedLowGain = this.audioCtx.createGain();
    this.crowdBedLowGain.gain.value = 0.0001;
    bedLowSrc.connect(bedLowFilter);
    bedLowFilter.connect(this.crowdBedLowGain);
    this.crowdBedLowGain.connect(this.audioCtx.destination);
    bedLowSrc.start(t0, 1.3);

    // Mid vocal murmur ("murmuring thousands")
    const bedMidBuf = makeWarmNoiseBuffer(5.7, 0.35);
    const bedMidSrc = this.audioCtx.createBufferSource();
    bedMidSrc.buffer = bedMidBuf;
    bedMidSrc.loop = true;
    bedMidSrc.playbackRate.value = 1.03;
    const bedMidFilter = this.audioCtx.createBiquadFilter();
    bedMidFilter.type = 'bandpass';
    bedMidFilter.frequency.value = 610;
    bedMidFilter.Q.value = 0.45;
    this.crowdBedMidFilter = bedMidFilter;
    this.crowdBedMidGain = this.audioCtx.createGain();
    this.crowdBedMidGain.gain.value = 0.0001;
    bedMidSrc.connect(bedMidFilter);
    bedMidFilter.connect(this.crowdBedMidGain);
    this.crowdBedMidGain.connect(this.audioCtx.destination);
    bedMidSrc.start(t0, 2.4);

    // Soft upper air / distant applause shimmer (rolled off gently so it never sounds like static)
    const bedAirBuf = makeWarmNoiseBuffer(4.9, 0.14);
    const bedAirSrc = this.audioCtx.createBufferSource();
    bedAirSrc.buffer = bedAirBuf;
    bedAirSrc.loop = true;
    bedAirSrc.playbackRate.value = 1.08;
    const bedAirFilter = this.audioCtx.createBiquadFilter();
    bedAirFilter.type = 'bandpass';
    bedAirFilter.frequency.value = 1320;
    bedAirFilter.Q.value = 0.52;
    const bedAirTamer = this.audioCtx.createBiquadFilter();
    bedAirTamer.type = 'lowpass';
    bedAirTamer.frequency.value = 2200;
    this.crowdBedAirGain = this.audioCtx.createGain();
    this.crowdBedAirGain.gain.value = 0.0001;
    bedAirSrc.connect(bedAirFilter);
    bedAirFilter.connect(bedAirTamer);
    bedAirTamer.connect(this.crowdBedAirGain);
    this.crowdBedAirGain.connect(this.audioCtx.destination);
    bedAirSrc.start(t0, 3.1);
  }

  public playTuskenShot() {
    if (!this.audioCtx || !this.noiseBuf) return;
    const t = this.audioCtx.currentTime;
    const src = this.audioCtx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, t);
    bp.frequency.exponentialRampToValueAtTime(420, t + 0.14);
    bp.Q.value = 1.6;
    const g = this.audioCtx.createGain();
    g.gain.setValueAtTime(0.085, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.audioCtx.destination);
    src.start(t);
    src.stop(t + 0.16);
  }

  public triggerCrowdSurge(peakGain = 0.14, duration = 2.4) {
    if (!this.audioCtx || !this.crowdGain) return;
    const t = this.audioCtx.currentTime;
    this.crowdGain.gain.cancelScheduledValues(t);
    this.crowdGain.gain.setValueAtTime(Math.max(0.001, this.crowdGain.gain.value), t);
    this.crowdGain.gain.linearRampToValueAtTime(peakGain, t + 0.28);
    this.crowdGain.gain.setTargetAtTime(0.0001, t + 0.45, Math.max(0.35, duration * 0.34));
    if (this.crowdFilter) {
      this.crowdFilter.frequency.cancelScheduledValues(t);
      this.crowdFilter.frequency.setValueAtTime(560, t);
      this.crowdFilter.frequency.linearRampToValueAtTime(980, t + 0.32);
      this.crowdFilter.frequency.exponentialRampToValueAtTime(580, t + duration);
    }
  }

  public muteAudio() {
    if (!this.audioCtx) return;
    const t = this.audioCtx.currentTime;
    this.synthGain?.gain.setTargetAtTime(0.0001, t, 0.06);
    this.whooshGain?.gain.setTargetAtTime(0.0001, t, 0.06);
    this.crowdGain?.gain.setTargetAtTime(0.0001, t, 0.08);
    this.crowdBedLowGain?.gain.setTargetAtTime(0.0001, t, 0.12);
    this.crowdBedMidGain?.gain.setTargetAtTime(0.0001, t, 0.12);
    this.crowdBedAirGain?.gain.setTargetAtTime(0.0001, t, 0.12);
  }

  public disposeAudio() {
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
      this.synthGain = null;
      this.oscMain = null;
      this.oscDetune = null;
      this.oscSub = null;
      this.oscLfo = null;
      this.lfoGain = null;
      this.whooshGain = null;
      this.crowdGain = null;
      this.crowdFilter = null;
      this.crowdBedLowGain = null;
      this.crowdBedMidGain = null;
      this.crowdBedAirGain = null;
      this.crowdBedMidFilter = null;
      this.noiseBuf = null;
    }
    this.screenMat?.dispose();
  }

  public prepareNextHeat(initial = false) {
    this.status = 'OPEN';
    this.waitingForSeat = true;
    this.countdown = 5.0;
    this.elapsed = 0;
    this.finalLapAnnounced = false;
    this.tuskenCalloutCooldown = 0;
    this.cameraShake = 0;
    if (!initial) this.heatNumber += 1;
    this.callout = `HEAT #${this.heatNumber} — TAKE A SEAT TO START`;
    this.calloutTimer = 4.5;

    for (const tr of this.tracerPool) {
      tr.active = false;
      tr.mesh.visible = false;
    }

    const conditions: RacerCondition[] = ['PEAK', 'STEADY', 'TUNED', 'VOLATILE'];
    this.racers.forEach((r, idx) => {
      const cond = conditions[Math.floor(Math.random() * conditions.length)];
      const variance = 0.88 + Math.random() * 0.26;
      r.condition = cond;
      r.odds = Number(THREE.MathUtils.clamp(r.spec.baseOdds * variance, 1.5, 6.5).toFixed(1));
      r.formScore = cond === 'PEAK' ? 5 : cond === 'TUNED' ? 4 : cond === 'STEADY' ? 3 : 2;
      r.progress = r.gridT;
      r.lap = 1;
      r.speed = 0;
      r.laneOffset = r.gridLane;
      r.targetLaneOffset = r.gridLane;
      r.laneVel = 0;
      r.bankAngle = 0;
      r.boostTimer = 0;
      r.stallTimer = 0;
      r.dnf = false;
      r.finished = false;
      r.parked = true;
      r.finishTime = 0;
      r.rank = idx + 1;
      this.positionPodOnCurve(r, 0, 0);
    });
    this.lastLeaderId = this.racers[0].spec.id;
    this.broadcastMode = 'chase';
    this.broadcastCutTimer = 4.0;
  }

  public startRaceNow() {
    if (this.status !== 'OPEN') return;
    this.status = 'LIVE';
    this.elapsed = 0;
    this.finalLapAnnounced = false;
    this.racers.forEach((r) => {
      r.parked = false;
      r.speed = r.spec.baseSpeed * 0.28;
    });
    this.callout = `HEAT #${this.heatNumber} UNDERWAY — ENGINES FULL BURN!`;
    this.calloutTimer = 3.2;
    this.broadcastMode = 'chase';
    this.broadcastCutTimer = 3.8;
    this.triggerCrowdSurge(0.15, 2.2);
  }

  private spawnDust(pos: THREE.Vector3, boosting: boolean) {
    const slot = this.dustPool.find((d) => !d.active);
    if (!slot) return;
    slot.active = true;
    slot.life = boosting ? 0.65 : 0.5;
    slot.maxLife = slot.life;
    slot.sprite.visible = true;
    slot.sprite.position.set(pos.x, pos.y - 0.35, pos.z);
    slot.sprite.scale.setScalar(boosting ? 1.65 : 1.15);
    (slot.sprite.material as THREE.SpriteMaterial).opacity = boosting ? 0.56 : 0.44;
    slot.vel.set((Math.random() - 0.5) * 3.2, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 3.2);
  }

  private spawnSparks(pos: THREE.Vector3, count = 2) {
    for (let i = 0; i < count; i++) {
      const slot = this.sparkPool.find((s) => !s.active);
      if (!slot) break;
      slot.active = true;
      slot.life = 0.22 + Math.random() * 0.16;
      slot.maxLife = slot.life;
      slot.sprite.visible = true;
      slot.sprite.position.set(
        pos.x + (Math.random() - 0.5) * 1.4,
        pos.y + 0.15,
        pos.z + (Math.random() - 0.5) * 1.4
      );
      slot.sprite.scale.setScalar(0.55 + Math.random() * 0.45);
      (slot.sprite.material as THREE.SpriteMaterial).opacity = 0.95;
      slot.vel.set(
        (Math.random() - 0.5) * 11,
        2.5 + Math.random() * 5.5,
        (Math.random() - 0.5) * 11
      );
    }
  }

  private positionPodOnCurve(r: PodracerRuntime, dt: number, elapsed: number) {
    const tNorm = ((r.progress % 1) + 1) % 1;
    this.curve.getPointAt(tNorm, this._tmpPos);
    this.curve.getTangentAt(tNorm, this._tmpTan).normalize();
    this._tmpRight.crossVectors(this._tmpTan, this._tmpUp).normalize();

    r.prevPos.copy(r.pos);
    r.tangent.copy(this._tmpTan);

    const speedRatio = THREE.MathUtils.clamp(r.speed / Math.max(0.01, r.spec.baseSpeed), 0, 1.5);
    const hoverAmp = r.parked || this.status === 'OPEN' ? 0.055 : 0.11 + speedRatio * 0.04;
    const hoverY = this._tmpPos.y + 0.26 + Math.sin(elapsed * 5.4 + r.gridLane * 1.7) * hoverAmp;

    r.pos.set(
      this._tmpPos.x + this._tmpRight.x * r.laneOffset,
      hoverY,
      this._tmpPos.z + this._tmpRight.z * r.laneOffset
    );
    r.group.position.copy(r.pos);

    // Gimbal-free 'YXZ' orientation: Yaw (+Z forward), Pitch (terrain/accel), Bank (local Z roll)
    const targetYaw = Math.atan2(this._tmpTan.x, this._tmpTan.z);
    if (dt === 0) {
      r.smoothYaw = targetYaw;
    } else {
      let yawDiff = targetYaw - r.smoothYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      r.smoothYaw += yawDiff * Math.min(1, dt * 11);
    }

    const basePitch = -Math.asin(THREE.MathUtils.clamp(this._tmpTan.y, -0.45, 0.45));
    const hoverPitch = Math.cos(elapsed * 4.2 + r.gridLane) * (r.parked ? 0.015 : 0.032);
    const laneLeadYaw = THREE.MathUtils.clamp(r.laneVel * 0.045, -0.22, 0.22);

    const nextT = (tNorm + 0.02) % 1;
    const nextTan = this.curve.getTangentAt(nextT);
    const turnDot = nextTan.x * this._tmpRight.x + nextTan.z * this._tmpRight.z;
    const targetBank =
      dt === 0 || r.parked || this.status === 'OPEN'
        ? 0
        : THREE.MathUtils.clamp(-turnDot * 2.1 * speedRatio + r.laneVel * 0.075, -0.68, 0.68);
    if (dt === 0) {
      r.bankAngle = targetBank;
    } else {
      r.bankAngle += (targetBank - r.bankAngle) * Math.min(1, dt * 7.5);
    }

    r.group.rotation.order = 'YXZ';
    r.group.rotation.set(basePitch + hoverPitch, r.smoothYaw + laneLeadYaw, r.bankAngle);

    const flameScale = r.dnf
      ? 0.14
      : r.parked || this.status === 'OPEN'
      ? 0.58 + Math.sin(elapsed * 16 + r.gridLane) * 0.08
      : r.stallTimer > 0
      ? 0.42 + Math.random() * 0.25
      : r.boostTimer > 0
      ? 1.9 + Math.sin(elapsed * 34) * 0.35
      : (0.75 + speedRatio * 0.45) + Math.sin(elapsed * 26 + r.laneOffset) * 0.14;
    r.flameL.scale.set(1.1, flameScale, 1.1);
    r.flameR.scale.set(1.1, flameScale, 1.1);
    r.engineLight.intensity = r.dnf ? 0.4 : r.parked ? 4.5 : r.boostTimer > 0 ? 18 : 8.5;

    // Spin gyro-rings & intake fans + pulse crackling energy binder
    const spinSpeed = r.dnf ? 0.4 : r.parked ? 3.5 : r.boostTimer > 0 ? 18 : 11;
    for (const sp of r.spinners) {
      sp.rotation.z += dt * spinSpeed;
    }
    if (r.binder) {
      r.binder.scale.y = 0.75 + Math.sin(elapsed * 42 + r.laneOffset) * 0.45;
      r.binder.visible = !r.dnf;
    }
  }

  private cutBroadcastAngle(mode?: BroadcastCutMode) {
    const order: BroadcastCutMode[] = ['chase', 'flyby', 'gantry'];
    if (mode) {
      this.broadcastMode = mode;
    } else {
      const nextIdx = (order.indexOf(this.broadcastMode) + 1) % order.length;
      this.broadcastMode = order[nextIdx];
    }
    this.broadcastCutTimer = 3.8 + Math.random() * 1.8;

    const leader = this.racers.find((r) => r.rank === 1 && !r.dnf) ?? this.racers[0];
    const betPod = this.activeBet
      ? this.racers.find((r) => r.spec.id === this.activeBet?.racerId && !r.dnf)
      : undefined;
    // Choose broadcast subject per cut rather than per frame so monitors stay silky-smooth
    const chosenFocus = betPod && Math.random() < 0.42 ? betPod : leader;
    this.broadcastFocusId = chosenFocus?.spec.id ?? null;

    if (chosenFocus && this.broadcastMode === 'flyby') {
      const aheadT = ((chosenFocus.progress + 0.048) % 1 + 1) % 1;
      const pt = this.curve.getPointAt(aheadT);
      const tan = this.curve.getTangentAt(aheadT).normalize();
      const side = new THREE.Vector3().crossVectors(tan, this._tmpUp).normalize();
      const sideSign = Math.random() > 0.5 ? 1 : -1;
      this.broadcastFlybyPos
        .copy(pt)
        .addScaledVector(side, sideSign * (7.2 + Math.random() * 3.5));
      this.broadcastFlybyPos.y = pt.y + 2.1 + Math.random() * 1.8;
    }
  }

  /**
   * Updates the offscreen Jumbotron Broadcast Camera (tunnel-safe chase / flyby / Tusken cliff shot / gantry).
   */
  public updateBroadcastCamera(cam: THREE.PerspectiveCamera, dt: number, globalElapsed: number) {
    const leader = this.racers.find((r) => r.rank === 1 && !r.dnf) ?? this.racers[0];
    const picked = this.broadcastFocusId
      ? this.racers.find((r) => r.spec.id === this.broadcastFocusId && !r.dnf)
      : undefined;
    const focusPod = picked ?? leader;
    if (!focusPod) return;

    const damp = (rate: number) => 1 - Math.exp(-rate * Math.min(0.1, Math.max(0.001, dt)));

    if (this.status === 'OPEN') {
      const a = globalElapsed * 0.38;
      this._bPos.set(-14 + Math.cos(a) * 15, 4.8 + Math.sin(a * 0.7) * 1.1, 14.5 + Math.sin(a) * 11);
      cam.position.lerp(this._bPos, damp(8));
      cam.lookAt(-14, 1.5, 14.5);
      return;
    }

    const tNorm = ((focusPod.progress % 1) + 1) % 1;
    const inTunnel =
      (tNorm >= CIRCUIT_LANDMARKS.lagunaCaves.start - 0.015 && tNorm <= CIRCUIT_LANDMARKS.lagunaCaves.end + 0.015) ||
      (tNorm >= CIRCUIT_LANDMARKS.corkscrewTunnel.start - 0.015 && tNorm <= CIRCUIT_LANDMARKS.corkscrewTunnel.end + 0.015);
    const inTuskenZone =
      tNorm >= CIRCUIT_LANDMARKS.canyonDuneTurn.start && tNorm <= CIRCUIT_LANDMARKS.canyonDuneTurn.end;

    if (inTunnel) {
      this._bOffset.set(0, 2.0, 0);
      this._bPos
        .copy(focusPod.pos)
        .addScaledVector(focusPod.tangent, -8.0)
        .add(this._bOffset);
      cam.position.lerp(this._bPos, damp(18));
      this._bLook.copy(focusPod.pos).addScaledVector(focusPod.tangent, 16);
      cam.lookAt(this._bLook);
      return;
    }

    if (inTuskenZone && this.tuskenSnipers.length > 0) {
      this._bPos.set(-160, 12.2, -352);
      cam.position.lerp(this._bPos, damp(8));
      this._bLook.copy(focusPod.pos).addScaledVector(focusPod.tangent, 4.0);
      cam.lookAt(this._bLook);
      return;
    }

    if (this.broadcastMode === 'chase') {
      this._bOffset.set(0, 2.8, 0);
      this._bPos
        .copy(focusPod.pos)
        .addScaledVector(focusPod.tangent, -9.2)
        .add(this._bOffset);
      cam.position.lerp(this._bPos, damp(16));
      this._bLook.copy(focusPod.pos).addScaledVector(focusPod.tangent, 14);
      cam.lookAt(this._bLook);
    } else if (this.broadcastMode === 'flyby') {
      cam.position.lerp(this.broadcastFlybyPos, damp(14));
      this._bLook.copy(focusPod.pos).addScaledVector(focusPod.tangent, 2.5);
      cam.lookAt(this._bLook);
    } else {
      this._bOffset.set(0, 9.0, 0);
      this._bPos
        .copy(focusPod.pos)
        .addScaledVector(focusPod.tangent, 18.5)
        .add(this._bOffset);
      cam.position.lerp(this._bPos, damp(11));
      this._bLook.copy(focusPod.pos).addScaledVector(focusPod.tangent, -3.5);
      cam.lookAt(this._bLook);
    }
  }

  /**
   * Reconciles client podrace state cleanly against authoritative server host snapshots
   * while interpolating locally every frame at 60fps with zero 10Hz snap-judder.
   */
  public applyServerSnapshot(snap: ServerRaceSnapshotDTO) {
    const prevStatus = this.status;
    this.serverSyncActive = true;
    this.heatNumber = snap.heatNumber;
    this.status = snap.status;
    this.waitingForSeat = snap.waitingForSeat;
    this.countdown = snap.countdown;
    this.elapsed = snap.elapsed;
    this.callout = snap.callout;
    this.calloutTimer = snap.callout ? 2.5 : 0;

    if (prevStatus !== snap.status) {
      if (snap.status === 'LIVE') {
        this.broadcastMode = 'chase';
        this.broadcastCutTimer = 3.8;
        this.triggerCrowdSurge(0.15, 2.2);
      } else if (snap.status === 'FINISHED') {
        this.triggerCrowdSurge(0.18, 2.6);
      } else if (snap.status === 'OPEN') {
        for (const tr of this.tracerPool) {
          tr.active = false;
          tr.mesh.visible = false;
        }
      }
    }

    for (const sr of snap.racers) {
      const r = this.racers.find((local) => local.spec.id === sr.id);
      if (!r) continue;
      const targetProgress = this.finishLineT + sr.relProgress;
      const diff = targetProgress - r.progress;
      // Only snap hard on heat resets or parking; normal tick offsets glide per-frame via netTargetProgress
      if (Math.abs(diff) > 0.25 || sr.parked) {
        r.progress = targetProgress;
        r.laneOffset = sr.laneOffset;
      }
      r.netTargetProgress = targetProgress;
      r.netTargetLane = sr.laneOffset;
      r.lap = sr.lap;
      r.speed = sr.speed;
      r.targetLaneOffset = sr.targetLaneOffset;
      r.boostTimer = sr.boostTimer;
      r.stallTimer = sr.stallTimer;
      if (!r.dnf && sr.dnf) {
        this.spawnSparks(r.pos, 10);
      }
      r.dnf = sr.dnf;
      r.finished = sr.finished;
      r.parked = sr.parked;
      r.finishTime = sr.finishTime;
      r.rank = sr.rank;
      r.odds = sr.odds;
      r.condition = sr.condition;
      r.formScore = sr.formScore;
    }
  }

  public setLocalSimulationMode(enabled: boolean) {
    this.serverSyncActive = !enabled;
  }

  private updateNightTrackLighting(nightFactor: number, focusPos: THREE.Vector3) {
    const duskGlow = THREE.MathUtils.clamp((nightFactor - 0.12) / 0.88, 0, 1);
    const poolVis = 0.08 + duskGlow * 0.92;
    for (const item of this.nightLampMats) {
      if (item.baseOpacity < 0.95) {
        item.mat.opacity = item.baseOpacity * duskGlow;
      } else {
        const c = THREE.MathUtils.lerp(0.35, 1.0, poolVis);
        item.mat.color.setRGB(c, c * 0.92, c * 0.76);
      }
    }
    if (this.nightBeaconMats[0]) {
      const b0 = 0.35 + duskGlow * 0.65;
      this.nightBeaconMats[0].color.setRGB(1.0 * b0, 0.7 * b0, 0.28 * b0);
    }
    if (this.nightBeaconMats[1]) {
      const b1 = 0.35 + duskGlow * 0.65;
      this.nightBeaconMats[1].color.setRGB(0.22 * b1, 0.74 * b1, 0.98 * b1);
    }

    const arenaIntensity = 38 * duskGlow;
    for (const al of this.arenaFloodLights) {
      al.intensity = arenaIntensity;
    }

    if (this.pooledTrackLights.length > 0 && this.floodTowerAnchors.length > 0) {
      if (duskGlow <= 0.02) {
        for (const pl of this.pooledTrackLights) pl.intensity = 0;
        return;
      }
      // Position the 3 pooled track PointLights on the nearest flood towers to camera / active focus
      const focusPod = this.broadcastFocusId
        ? this.racers.find((r) => r.spec.id === this.broadcastFocusId && !r.dnf)
        : undefined;
      const leaderPod = this.racers.find((r) => r.rank === 1 && !r.dnf) ?? this.racers[0];
      const refPos = this.status === 'LIVE' && (focusPod || leaderPod) ? (focusPod ?? leaderPod).pos : focusPos;

      const ranked: { idx: number; distSq: number }[] = [];
      for (let i = 0; i < this.floodTowerAnchors.length; i++) {
        const a = this.floodTowerAnchors[i];
        const dx = a.x - refPos.x;
        const dz = a.z - refPos.z;
        ranked.push({ idx: i, distSq: dx * dx + dz * dz });
      }
      ranked.sort((a, b) => a.distSq - b.distSq);
      for (let k = 0; k < this.pooledTrackLights.length; k++) {
        const pl = this.pooledTrackLights[k];
        const pick = ranked[k];
        if (!pick) {
          pl.intensity = 0;
          continue;
        }
        pl.position.copy(this.floodTowerAnchors[pick.idx]);
        pl.intensity = 52 * duskGlow;
      }
    }
  }

  public update(
    dt: number,
    globalElapsed: number,
    inMosEspa: boolean,
    cameraPos: THREE.Vector3,
    isMuted: boolean,
    playerSeated: boolean,
    onSettle?: (msg: string, payout: number, won: boolean) => void,
    nightFactor = 0.35
  ) {
    if (this.screenMat) {
      this.screenMat.uniforms.uTime.value = globalElapsed;
    }
    if (inMosEspa) {
      this.updateNightTrackLighting(nightFactor, cameraPos);
    }

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }
    if (this.tuskenCalloutCooldown > 0) {
      this.tuskenCalloutCooldown -= dt;
    }

    // Update dust plume pool
    for (const d of this.dustPool) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.sprite.visible = false;
      } else {
        d.sprite.position.addScaledVector(d.vel, dt);
        const a = d.life / d.maxLife;
        (d.sprite.material as THREE.SpriteMaterial).opacity = a * 0.42;
        d.sprite.scale.setScalar(1.0 + (1 - a) * 2.6);
      }
    }

    // Update sparks pool
    for (const s of this.sparkPool) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.sprite.visible = false;
      } else {
        s.vel.y -= 18 * dt;
        s.sprite.position.addScaledVector(s.vel, dt);
        const a = s.life / s.maxLife;
        (s.sprite.material as THREE.SpriteMaterial).opacity = a * 0.95;
      }
    }

    // Update Tusken Raider Cycler Rifle tracer bolts
    for (const tr of this.tracerPool) {
      if (!tr.active) continue;
      tr.life -= dt;
      tr.mesh.position.addScaledVector(tr.vel, dt);
      if (tr.life <= 0 || tr.mesh.position.y <= 0.35) {
        tr.active = false;
        tr.mesh.visible = false;
        if (inMosEspa) {
          this.spawnSparks(tr.mesh.position, 4);
          this.spawnDust(tr.mesh.position, true);
        }
        // Small dramatic graze on targeted pod
        if (tr.targetPod && !tr.targetPod.dnf && !tr.targetPod.finished && Math.random() < 0.25) {
          if (tr.targetPod.pos.distanceTo(tr.mesh.position) < 9.5) {
            tr.targetPod.stallTimer = Math.max(tr.targetPod.stallTimer, 0.45);
          }
        }
        tr.targetPod = null;
      }
    }

    // Update Tusken Raider Snipers tracking & firing at pods in Canyon Dune Turn
    for (const sn of this.tuskenSnipers) {
      if (sn.flashTimer > 0) {
        sn.flashTimer -= dt;
        if (sn.flashTimer <= 0) sn.flashSprite.visible = false;
      }
      if (this.status !== 'LIVE') continue;
      sn.fireCooldown -= dt;

      let nearPod: PodracerRuntime | null = null;
      let nearDist = 48;
      for (const r of this.racers) {
        if (r.dnf || r.finished) continue;
        const d = r.pos.distanceTo(sn.worldPos);
        if (d < nearDist) {
          nearDist = d;
          nearPod = r;
        }
      }

      if (nearPod) {
        const dx = nearPod.pos.x - sn.worldPos.x;
        const dz = nearPod.pos.z - sn.worldPos.z;
        sn.group.rotation.y = Math.atan2(dx, dz);
        if (sn.fireCooldown <= 0) {
          sn.fireCooldown = 0.65 + Math.random() * 0.75;
          const slot = this.tracerPool.find((b) => !b.active);
          if (slot) {
            sn.muzzle.getWorldPosition(this._tmpMuzzlePos);
            // Aim slightly ahead of moving pod with scatter
            this._tmpAimDir
              .copy(nearPod.pos)
              .addScaledVector(nearPod.tangent, 3.5 + Math.random() * 5.0)
              .add(new THREE.Vector3((Math.random() - 0.5) * 4.2, -0.3, (Math.random() - 0.5) * 4.2))
              .sub(this._tmpMuzzlePos)
              .normalize();
            slot.active = true;
            slot.life = 0.65;
            slot.targetPod = nearPod;
            slot.mesh.position.copy(this._tmpMuzzlePos);
            slot.vel.copy(this._tmpAimDir).multiplyScalar(118);
            slot.mesh.lookAt(
              this._tmpMuzzlePos.x + this._tmpAimDir.x * 10,
              this._tmpMuzzlePos.y + this._tmpAimDir.y * 10,
              this._tmpMuzzlePos.z + this._tmpAimDir.z * 10
            );
            slot.mesh.visible = true;

            sn.flashSprite.visible = true;
            sn.flashTimer = 0.08;
            if (inMosEspa && !isMuted) {
              this.playTuskenShot();
            }
            if (this.tuskenCalloutCooldown <= 0) {
              this.tuskenCalloutCooldown = 9.0;
              this.callout = 'TUSKEN RAIDERS OPENING FIRE — CANYON DUNE TURN!';
              this.calloutTimer = 3.2;
              if (inMosEspa && !isMuted) this.triggerCrowdSurge(0.13, 1.8);
            }
          }
        }
      }
    }

    if (this.serverSyncActive) {
      // Server-hosted authoritative heat: interpolate smoothly at 60fps every frame with zero 10Hz snap-judder
      const blendRate = 1 - Math.exp(-9 * Math.min(0.1, dt));
      if (this.status === 'OPEN') {
        this.cameraShake *= Math.max(0, 1 - dt * 8);
        this.racers.forEach((r) => this.positionPodOnCurve(r, dt, globalElapsed));
      } else {
        this.elapsed += dt;
        this.broadcastCutTimer -= dt;
        if (this.broadcastCutTimer <= 0) {
          this.cutBroadcastAngle();
        }
        for (const r of this.racers) {
          if (!r.dnf && !r.parked) {
            r.progress += r.speed * dt;
            if (typeof r.netTargetProgress === 'number') {
              r.netTargetProgress += r.speed * dt;
              const pErr = r.netTargetProgress - r.progress;
              if (Math.abs(pErr) < 0.25) {
                r.progress += pErr * blendRate;
              }
            }
            const prevLane = r.laneOffset;
            const laneGoal = typeof r.netTargetLane === 'number' ? r.netTargetLane : r.targetLaneOffset;
            r.laneOffset += (laneGoal - r.laneOffset) * blendRate;
            r.laneVel = dt > 0.001 ? (r.laneOffset - prevLane) / dt : 0;
            if (inMosEspa) {
              r.dustTimer -= dt;
              if (r.dustTimer <= 0 && r.speed > 0.004) {
                r.dustTimer = r.boostTimer > 0 ? 0.06 : 0.12;
                this.spawnDust(r.pos, r.boostTimer > 0);
              }
              r.sparkTimer -= dt;
              if ((r.stallTimer > 0 || r.boostTimer > 0.8) && r.sparkTimer <= 0) {
                r.sparkTimer = r.stallTimer > 0 ? 0.08 : 0.2;
                this.spawnSparks(r.pos, r.stallTimer > 0 ? 3 : 1);
              }
            }
          }
          this.positionPodOnCurve(r, dt, globalElapsed);
        }
      }
      this.wasSeatedLastTick = playerSeated;
    } else if (this.status === 'OPEN') {
      // Do NOT auto-start until the player is seated in the Arena grandstands!
      if (!playerSeated) {
        this.waitingForSeat = true;
        this.countdown = 5.0;
      } else {
        if (this.waitingForSeat || !this.wasSeatedLastTick) {
          this.waitingForSeat = false;
          this.countdown = 5.0;
          this.callout = `HEAT #${this.heatNumber} — ENGINES HOT! STARTING IN 5s!`;
          this.calloutTimer = 3.4;
          if (inMosEspa && !isMuted) this.triggerCrowdSurge(0.16, 2.2);
        }
        this.countdown -= dt;
        if (this.countdown <= 0) {
          this.startRaceNow();
        }
      }
      this.cameraShake *= Math.max(0, 1 - dt * 8);
      this.racers.forEach((r) => this.positionPodOnCurve(r, dt, globalElapsed));
    } else if (this.status === 'LIVE') {
      this.elapsed += dt;
      this.broadcastCutTimer -= dt;
      if (this.broadcastCutTimer <= 0) {
        this.cutBroadcastAngle();
      }

      const finishLineT = this.finishLineT;
      const raceTargetProgress = this.totalLaps + finishLineT;

      const advanceCooldownPod = (r: PodracerRuntime) => {
        if (r.dnf || r.parked) return;
        const parkTarget = this.totalLaps + 1 + r.gridT;
        const rem = parkTarget - r.progress;
        if (rem <= 0.0008) {
          r.progress = parkTarget;
          r.speed = 0;
          r.laneOffset = r.gridLane;
          r.laneVel = 0;
          r.parked = true;
          return;
        }
        // Brisk cooldown cruise (~24s around full track) decelerating cleanly into Grid Box
        const desiredSpeed =
          rem < 0.05
            ? THREE.MathUtils.clamp(rem * 0.85, 0.006, 0.042)
            : 0.042;
        r.speed += (desiredSpeed - r.speed) * Math.min(1, dt * 4.5);
        r.progress = Math.min(parkTarget, r.progress + r.speed * dt);
        const prevLane = r.laneOffset;
        const laneTarget = rem < 0.16 ? r.gridLane : r.targetLaneOffset;
        r.laneOffset += (laneTarget - r.laneOffset) * Math.min(1, dt * 3.0);
        r.laneVel = dt > 0.001 ? (r.laneOffset - prevLane) / dt : 0;
      };

      for (const r of this.racers) {
        if (r.dnf) {
          r.speed = 0;
          this.positionPodOnCurve(r, dt, globalElapsed);
          continue;
        }
        if (r.finished) {
          advanceCooldownPod(r);
          this.positionPodOnCurve(r, dt, globalElapsed);
          continue;
        }

        if (r.boostTimer > 0) r.boostTimer -= dt;
        if (r.stallTimer > 0) r.stallTimer -= dt;

        if (Math.random() < dt * 0.65) {
          r.targetLaneOffset = THREE.MathUtils.clamp((Math.random() - 0.5) * 8.6, -4.3, 4.3);
        }
        const prevLane = r.laneOffset;
        r.laneOffset += (r.targetLaneOffset - r.laneOffset) * Math.min(1, dt * 2.2);
        r.laneVel = dt > 0.001 ? (r.laneOffset - prevLane) / dt : 0;

        if (r.boostTimer <= 0 && r.stallTimer <= 0 && Math.random() < dt * r.spec.boostChance * 0.85) {
          r.boostTimer = 1.6 + Math.random() * 1.8;
        }
        if (r.stallTimer <= 0 && Math.random() < dt * r.spec.stallChance * 0.22) {
          r.stallTimer = 1.0 + Math.random() * 0.9;
          if (!this.callout) {
            this.callout = `${r.spec.name} SUFFERING TURBINE SPUTTER!`;
            this.calloutTimer = 2.4;
          }
        }
        if (
          r.progress > 0.85 &&
          r.progress < raceTargetProgress - 0.4 &&
          Math.random() < dt * r.spec.dnfRisk * 0.025
        ) {
          r.dnf = true;
          r.speed = 0;
          this.callout = `${r.spec.name} BLOWS A COOLANT LINE — DNF!`;
          this.calloutTimer = 3.4;
          if (inMosEspa) {
            this.spawnSparks(r.pos, 10);
            if (!isMuted) this.triggerCrowdSurge(0.12, 1.8);
          }
          this.cutBroadcastAngle('chase');
        }

        // Tuned for ~45 seconds per full Mos Espa Circuit lap
        const tNorm = ((r.progress % 1) + 1) % 1;
        const straightBonus = tNorm < 0.1 || tNorm > 0.9 ? 1.18 : 0.98;
        const condMult =
          r.condition === 'PEAK'
            ? 1.04
            : r.condition === 'TUNED'
            ? 1.015
            : r.condition === 'VOLATILE'
            ? 0.97 + Math.sin(this.elapsed * 2.8 + r.laneOffset) * 0.07
            : 1.0;
        const boostMult = r.boostTimer > 0 ? 1.28 : r.stallTimer > 0 ? 0.54 : 1.0;
        const weaveNoise = 0.96 + Math.sin(this.elapsed * 1.4 + r.spec.baseOdds * 3) * 0.05;

        const targetSpeed = r.spec.baseSpeed * straightBonus * condMult * boostMult * weaveNoise;
        r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 3.4);
        r.progress += r.speed * dt;
        r.lap = THREE.MathUtils.clamp(Math.floor(r.progress - finishLineT) + 1, 1, this.totalLaps);

        if (r.progress >= raceTargetProgress) {
          r.finished = true;
          r.finishTime = this.elapsed;
          r.boostTimer = 0;
          r.stallTimer = 0;
        }

        this.positionPodOnCurve(r, dt, globalElapsed);
        if (inMosEspa) {
          r.dustTimer -= dt;
          if (r.dustTimer <= 0) {
            r.dustTimer = r.boostTimer > 0 ? 0.06 : 0.11;
            this.spawnDust(r.pos, r.boostTimer > 0);
          }
          r.sparkTimer -= dt;
          if ((r.stallTimer > 0 || r.boostTimer > 0.8) && r.sparkTimer <= 0) {
            r.sparkTimer = r.stallTimer > 0 ? 0.08 : 0.2;
            this.spawnSparks(r.pos, r.stallTimer > 0 ? 3 : 1);
          }
        }
      }

      // Compute live rankings
      const sorted = [...this.racers].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
        return b.progress - a.progress;
      });
      sorted.forEach((r, idx) => {
        r.rank = idx + 1;
      });

      const leader = sorted[0];
      if (leader && leader.spec.id !== this.lastLeaderId && !leader.finished) {
        this.lastLeaderId = leader.spec.id;
        this.callout = `LEAD CHANGE — ${leader.spec.name.toUpperCase()} TAKES P1!`;
        this.calloutTimer = 2.6;
        if (inMosEspa && !isMuted) this.triggerCrowdSurge(0.14, 1.8);
        this.cutBroadcastAngle('chase');
      }
      if (!this.finalLapAnnounced && leader && leader.lap === this.totalLaps) {
        this.finalLapAnnounced = true;
        this.callout = `FINAL LAP — ${leader.spec.name.toUpperCase()} ON POINT!`;
        this.calloutTimer = 3.2;
        if (inMosEspa && !isMuted) this.triggerCrowdSurge(0.16, 2.2);
      }

      const activeFinished = sorted.every((r) => r.finished || r.dnf);
      const leaderDoneTimeout = leader?.finished && this.elapsed - leader.finishTime > 12.0;
      if (activeFinished || leaderDoneTimeout) {
        sorted.forEach((r) => {
          if (!r.finished && !r.dnf) {
            r.finished = true;
            r.finishTime = this.elapsed + (raceTargetProgress - r.progress) * 44;
          }
        });
        this.status = 'FINISHED';
        this.countdown = 26.0;

        const winner = sorted[0];
        const runnerUp = sorted[1];
        const closeGap =
          winner && runnerUp && runnerUp.finished
            ? Math.abs(runnerUp.finishTime - winner.finishTime) < 1.2
            : false;
        this.callout = closeGap
          ? `PHOTO FINISH! ${winner.spec.name.toUpperCase()} WINS — COOLDOWN LAP!`
          : `${winner.spec.name.toUpperCase()} WINS HEAT #${this.heatNumber} — COOLDOWN LAP!`;
        this.calloutTimer = 6.0;
        if (inMosEspa && !isMuted) {
          this.triggerCrowdSurge(closeGap ? 0.2 : 0.16, 2.8);
        }

        if (this.activeBet) {
          const won = winner && winner.spec.id === this.activeBet.racerId;
          const payout = won ? Math.round(this.activeBet.amount * this.activeBet.odds) : 0;
          const msg = won
            ? `PAYOUT! ${this.activeBet.racerName} won (+${payout} CR)`
            : `Settled: ${winner?.spec.name ?? 'Winner'} took 1st (-${this.activeBet.amount} CR)`;
          this.lastSettlement = msg;
          this.activeBet = null;
          onSettle?.(msg, payout, won);
        }
      }
    } else if (this.status === 'FINISHED') {
      this.countdown -= dt;
      this.cameraShake *= Math.max(0, 1 - dt * 6);
      this.broadcastCutTimer -= dt;
      if (this.broadcastCutTimer <= 0) {
        this.cutBroadcastAngle();
      }

      let allParked = true;
      for (const r of this.racers) {
        if (!r.dnf && !r.parked) {
          allParked = false;
          const parkTarget = this.totalLaps + 1 + r.gridT;
          const rem = parkTarget - r.progress;
          if (rem <= 0.0008) {
            r.progress = parkTarget;
            r.speed = 0;
            r.laneOffset = r.gridLane;
            r.laneVel = 0;
            r.parked = true;
          } else {
            const desiredSpeed =
              rem < 0.05
                ? THREE.MathUtils.clamp(rem * 0.85, 0.006, 0.042)
                : 0.042;
            r.speed += (desiredSpeed - r.speed) * Math.min(1, dt * 4.5);
            r.progress = Math.min(parkTarget, r.progress + r.speed * dt);
            const prevLane = r.laneOffset;
            const laneTarget = rem < 0.16 ? r.gridLane : r.targetLaneOffset;
            r.laneOffset += (laneTarget - r.laneOffset) * Math.min(1, dt * 3.0);
            r.laneVel = dt > 0.001 ? (r.laneOffset - prevLane) / dt : 0;
            if (inMosEspa) {
              r.dustTimer -= dt;
              if (r.dustTimer <= 0 && rem > 0.025) {
                r.dustTimer = 0.14;
                this.spawnDust(r.pos, false);
              }
            }
          }
        }
        this.positionPodOnCurve(r, dt, globalElapsed);
      }

      if (allParked && this.countdown > 2.2) {
        this.countdown = 2.2;
        this.callout = `PODS PARKED ON GRID — PREPARING NEXT HEAT`;
        this.calloutTimer = 2.2;
      }
      if (this.countdown <= 0 && (allParked || this.countdown <= -4.0)) {
        this.prepareNextHeat(false);
      }
    }

    this.wasSeatedLastTick = playerSeated;

    // Distance-Attenuated Stand Shake + Intense Doppler Audio + Continuous Stadium Crowd Bed
    let closestDist = 999;
    let closestPod: PodracerRuntime | null = null;
    if (inMosEspa) {
      for (const r of this.racers) {
        if (r.dnf) continue;
        const d = r.pos.distanceTo(cameraPos);
        if (d < closestDist) {
          closestDist = d;
          closestPod = r;
        }
      }
      if (this.status === 'LIVE' && closestDist < 48) {
        const proximity = THREE.MathUtils.clamp(1 - closestDist / 48, 0, 1);
        const boostShake = closestPod?.boostTimer ? 1.4 : 1.0;
        this.cameraShake = THREE.MathUtils.lerp(this.cameraShake, proximity * proximity * 0.28 * boostShake, Math.min(1, dt * 14));
      } else {
        this.cameraShake *= Math.max(0, 1 - dt * 10);
      }
    } else {
      this.cameraShake = 0;
    }

    if (
      this.audioCtx &&
      this.synthGain &&
      this.oscMain &&
      this.oscDetune &&
      this.oscSub &&
      this.filter &&
      this.whooshGain &&
      this.whooshFilter
    ) {
      const tNow = this.audioCtx.currentTime;
      if (!inMosEspa || isMuted) {
        this.synthGain.gain.setTargetAtTime(0.0001, tNow, 0.08);
        this.whooshGain.gain.setTargetAtTime(0.0001, tNow, 0.08);
        this.crowdBedLowGain?.gain.setTargetAtTime(0.0001, tNow, 0.16);
        this.crowdBedMidGain?.gain.setTargetAtTime(0.0001, tNow, 0.16);
        this.crowdBedAirGain?.gain.setTargetAtTime(0.0001, tNow, 0.16);
      } else {
        // Warm, breathing stadium crowd murmur with organic cross-modulated swells
        const waveLow = 1.0 + Math.sin(globalElapsed * 0.27) * 0.12 + Math.sin(globalElapsed * 0.71) * 0.06;
        const waveMid = 1.0 + Math.sin(globalElapsed * 0.43 + 1.1) * 0.16 + Math.sin(globalElapsed * 1.13) * 0.08;
        const waveAir = 1.0 + Math.sin(globalElapsed * 0.59 + 2.3) * 0.2 + Math.sin(globalElapsed * 1.67) * 0.1;
        const passExcite = this.status === 'LIVE' && closestDist < 72 ? Math.pow(1 - closestDist / 72, 1.4) * 0.055 : 0;
        const baseCrowd = playerSeated
          ? this.status === 'LIVE'
            ? 0.085
            : 0.052
          : 0.022;
        this.crowdBedLowGain?.gain.setTargetAtTime((baseCrowd * 0.92 + passExcite * 0.5) * waveLow, tNow, 0.24);
        this.crowdBedMidGain?.gain.setTargetAtTime((baseCrowd * 0.78 + passExcite * 0.95) * waveMid, tNow, 0.2);
        this.crowdBedAirGain?.gain.setTargetAtTime((baseCrowd * 0.24 + passExcite * 0.45) * waveAir, tNow, 0.22);
        if (this.crowdBedMidFilter) {
          const targetMidFreq = 560 + passExcite * 3200 + Math.sin(globalElapsed * 0.31) * 75;
          this.crowdBedMidFilter.frequency.setTargetAtTime(targetMidFreq, tNow, 0.25);
        }

        if (closestPod && closestDist < 175) {
          const atten = THREE.MathUtils.clamp(1 - closestDist / 175, 0, 1);
          const vol = (this.status === 'LIVE' ? 0.16 : 0.04) * Math.pow(atten, 1.55);
          let dopplerRatio = 1.0;
          if (this.status === 'LIVE' && dt > 0.001) {
            this._tmpVel.subVectors(closestPod.pos, closestPod.prevPos).divideScalar(dt);
            this._tmpRel.subVectors(cameraPos, closestPod.pos).normalize();
            const radialVel = this._tmpVel.dot(this._tmpRel);
            dopplerRatio = THREE.MathUtils.clamp(1 / Math.max(0.52, 1 - radialVel / 145), 0.56, 1.72);
          }
          const boostPitch = closestPod.boostTimer > 0 ? 1.15 : 1.0;
          const baseFreq = (this.status === 'LIVE' ? 128 : 64) * dopplerRatio * boostPitch;
          this.oscMain.frequency.setTargetAtTime(baseFreq, tNow, 0.035);
          this.oscDetune.frequency.setTargetAtTime(baseFreq * 1.022, tNow, 0.035);
          this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, tNow, 0.035);
          this.filter.frequency.setTargetAtTime(280 + atten * 1550 * dopplerRatio, tNow, 0.04);
          this.synthGain.gain.setTargetAtTime(Math.max(0.0001, vol), tNow, 0.04);

          const nearFactor = this.status === 'LIVE' ? THREE.MathUtils.clamp(1 - closestDist / 48, 0, 1) : 0;
          this.whooshFilter.frequency.setTargetAtTime(750 + dopplerRatio * 900, tNow, 0.04);
          this.whooshGain.gain.setTargetAtTime(Math.max(0.0001, nearFactor * nearFactor * 0.14), tNow, 0.04);
        } else {
          this.synthGain.gain.setTargetAtTime(0.0001, tNow, 0.1);
          this.whooshGain.gain.setTargetAtTime(0.0001, tNow, 0.1);
        }
      }
    }
  }

  public getHudSnapshot(): PodraceHudState {
    const sorted = [...this.racers].sort((a, b) => a.rank - b.rank);
    const leaderProg = sorted[0]?.progress ?? 0;
    return {
      heatNumber: this.heatNumber,
      status: this.status,
      waitingForSeat: this.waitingForSeat,
      countdown: Math.max(0, Math.ceil(this.countdown)),
      elapsed: this.elapsed,
      totalLaps: this.totalLaps,
      callout: this.callout,
      activeBet: this.activeBet ? { ...this.activeBet } : null,
      lastSettlement: this.lastSettlement,
      standings: sorted.map((r) => ({
        id: r.spec.id,
        name: r.spec.name,
        craftType: r.spec.craftType,
        rank: r.rank,
        lap: r.lap,
        dnf: r.dnf,
        finished: r.finished,
        odds: r.odds,
        condition: r.condition,
        formScore: r.formScore,
        accentColor: `#${r.spec.primaryHex.toString(16).padStart(6, '0')}`,
        gapText: r.dnf
          ? 'DNF'
          : r.finished
          ? `${r.finishTime.toFixed(1)}s`
          : r.rank === 1
          ? `L${r.lap}/${this.totalLaps}`
          : `-${Math.max(0.1, (leaderProg - r.progress) * 44).toFixed(1)}s`,
      })),
    };
  }
}
