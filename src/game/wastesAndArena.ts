import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import { createPodraceTrackCurve } from './podrace';
import {
  MOS_ESPA_SEATS,
  SEAT_SLOT_SPACING,
  getSeatSlotTransform,
  type SeatAnchorDef,
} from './seats';
import {
  buildArcadeBuilding,
  buildBalustradeRun,
  buildFoliageTree,
  buildMarketStall,
  buildMesaButte,
  buildMosEisleyGateArch,
  buildOrnateStreetlamp,
  buildSkylineBackdrop,
  buildSpeederModel,
  buildStreetCanopy,
  buildVaporator,
} from './architecture';
import { buildCitizenNPC, buildRaiderModel, type CitizenActor, type JointedActorRig } from './actors';

export { MOS_ESPA_SEATS, type SeatAnchorDef };

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WastesCrate {
  id: string;
  mesh: THREE.Mesh;
  x: number;
  z: number;
  hp: number;
  looted: boolean;
  reward: 'credits' | 'bacta';
}

export interface WastesEnemy {
  id: string;
  name: string;
  isDroid: boolean;
  rig: JointedActorRig;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldown: number;
  hitFlash: number;
  stridePhase: number;
  dropReward: 'credits' | 'bacta';
}

// SeatAnchorDef & MOS_ESPA_SEATS moved to ./seats to share cleanly across engine & multiplayer protocol

/**
 * Procedural Rogue Security / Assassin Droid Model for Jundland Wastes encounters.
 */
export function buildRogueDroidModel(tex: TextureLibrary): JointedActorRig {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x4b5563,
    specular: 0x94a3b8,
    shininess: 56,
  });
  const rustMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x7c2d12,
    shininess: 28,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 12),
    new THREE.MeshBasicMaterial({ map: tex.blobShadow, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const torso = new THREE.Group();
  torso.position.y = 0.96;
  group.add(torso);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.34), metalMat);
  chassis.position.y = 0.28;
  chassis.castShadow = true;
  torso.add(chassis);

  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 8), eyeMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 0.34, 0.02);
  torso.add(chestCore);

  const pauldrons = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.32), rustMat);
  pauldrons.position.y = 0.56;
  torso.add(pauldrons);

  const head = new THREE.Group();
  head.position.y = 0.72;
  torso.add(head);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.32, 8), metalMat);
  dome.position.y = 0.14;
  head.add(dome);

  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.1), eyeMat);
  optic.position.set(0, 0.18, 0.16);
  head.add(optic);

  const makeLimb = (sx: number, isLeg: boolean) => {
    const g = new THREE.Group();
    if (isLeg) {
      g.position.set(sx * 0.16, 0.88, 0);
      group.add(g);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.44, 6), metalMat);
      upper.position.y = -0.22;
      g.add(upper);
      const shin = new THREE.Group();
      shin.position.y = -0.44;
      g.add(shin);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.16), rustMat);
      lower.position.y = -0.21;
      shin.add(lower);
      return { limb: g, sub: shin };
    }
    g.position.set(sx * 0.38, 0.54, 0);
    torso.add(g);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.38, 6), metalMat);
    arm.position.y = -0.18;
    g.add(arm);
    const forearm = new THREE.Group();
    forearm.position.y = -0.36;
    g.add(forearm);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.34), rustMat);
    gun.position.set(0, -0.06, 0.12);
    forearm.add(gun);
    return { limb: g, sub: forearm };
  };

  const lLeg = makeLimb(-1, true);
  const rLeg = makeLimb(1, true);
  const lArm = makeLimb(-1, false);
  const rArm = makeLimb(1, false);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.06, 0.3);
  rArm.sub.add(muzzlePoint);

  return {
    group,
    torso,
    head,
    leftArm: lArm.limb,
    rightArm: rArm.limb,
    leftForearm: lArm.sub,
    rightForearm: rArm.sub,
    leftLeg: lLeg.limb,
    rightLeg: rLeg.limb,
    leftShin: lLeg.sub,
    rightShin: rLeg.sub,
    blobShadow: shadow,
    muzzlePoint,
  };
}

/**
 * Speeder Taxi Stand & Gate Archway + Dispatch Holo-Terminal + Parked Repulsor Taxi.
 */
export function buildTaxiStand(
  tex: TextureLibrary,
  opts?: { withArchway?: boolean; beaconHex?: number }
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xd6ba92,
    shininess: 14,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x565f6b,
    shininess: 46,
  });
  const beaconHex = opts?.beaconHex ?? 0x38bdf8;

  // Stone platform pad
  const pad = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(6.8, 0.22, 5.4), -0.11, 0.11, 0.65, 1.0),
    stoneMat
  );
  pad.position.y = 0.11;
  pad.receiveShadow = true;
  g.add(pad);

  // Parked Speeder Taxi on right side of pad
  const taxi = buildSpeederModel(tex);
  taxi.scale.setScalar(0.95);
  taxi.position.set(1.25, 0.22, 0.2);
  taxi.rotation.y = Math.PI * 0.08;
  g.add(taxi);

  // Striped Taxi Canopy Awning
  const awning = buildStreetCanopy(4.2, 3.2, tex, 0xe0b77c);
  awning.position.set(-1.3, 3.6, 0);
  g.add(awning);

  // Dispatch Terminal Console (left front of pad)
  const kioskBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 1.15, 6), metalMat);
  kioskBase.position.set(-1.6, 0.78, -0.7);
  kioskBase.castShadow = true;
  g.add(kioskBase);

  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.45, 0.12),
    new THREE.MeshPhongMaterial({
      map: tex.holoScreen,
      emissive: beaconHex,
      emissiveIntensity: 0.9,
    })
  );
  screen.position.set(-1.6, 1.48, -0.65);
  screen.rotation.x = -0.35;
  g.add(screen);

  // Taxi Driver NPC standing beside terminal
  const driver = buildCitizenNPC(tex, 'merchant_sand');
  driver.group.position.set(-1.8, 0.2, 0.7);
  driver.group.rotation.y = Math.PI * 0.2;
  g.add(driver.group);

  // Glowing Aurebesh TAXI Sign Post
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), metalMat);
  signPost.position.set(-2.5, 1.8, -1.6);
  g.add(signPost);

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.75, 0.18),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: beaconHex,
      emissiveIntensity: 1.1,
    })
  );
  signBoard.position.set(-1.5, 3.45, -1.6);
  g.add(signBoard);

  if (opts?.withArchway) {
    for (const sz of [-2.4, 2.4]) {
      const pylon = new THREE.Mesh(
        bakeVerticalAO(new THREE.CylinderGeometry(0.65, 0.95, 5.2, 8), -2.6, 2.6, 0.56, 1.04),
        stoneMat
      );
      pylon.position.set(2.9, 2.6, sz);
      pylon.castShadow = true;
      g.add(pylon);
    }
    const lintel = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(1.3, 1.1, 6.4), -0.55, 0.55, 0.72, 1.05),
      stoneMat
    );
    lintel.position.set(2.9, 4.9, 0);
    g.add(lintel);
  }

  const taxiLight = new THREE.PointLight(beaconHex, 10, 14, 1.6);
  taxiLight.position.set(-1.5, 2.8, -0.5);
  g.add(taxiLight);

  return g;
}

/**
 * Carved Desert Sandstone Rock Arch spanning canyon trails or podrace turns.
 */
function buildRockArch(spanWidth: number, height: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xc2925e,
    shininess: 10,
    vertexColors: true,
  });

  const hw = spanWidth / 2;
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(2.0, 3.4, height * 0.78, 7), -height * 0.39, height * 0.39, 0.55, 1.02),
      stoneMat
    );
    leg.position.set(sx * hw, height * 0.39, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    g.add(leg);

    // Angled sandstone haunch bridging pillar into arch span
    const haunch = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(1.5, 2.2, height * 0.36, 7), -height * 0.18, height * 0.18, 0.62, 1.04),
      stoneMat
    );
    haunch.position.set(sx * (hw * 0.66), height * 0.72, 0);
    haunch.rotation.z = sx * 0.55;
    haunch.castShadow = true;
    g.add(haunch);
  }

  const bridgeGeo = bakeVerticalAO(
    new THREE.BoxGeometry(spanWidth * 0.86, height * 0.24, 3.8),
    -height * 0.12,
    height * 0.12,
    0.72,
    1.06
  );
  const bridge = new THREE.Mesh(bridgeGeo, stoneMat);
  bridge.position.set(0, height * 0.88, 0);
  bridge.castShadow = true;
  bridge.receiveShadow = true;
  g.add(bridge);

  for (const [cx, cy, sx, sy, sz] of [
    [-spanWidth * 0.22, height * 0.98, 2.6, 0.9, 1.3],
    [0.5, height * 1.03, 3.0, 1.05, 1.35],
    [spanWidth * 0.24, height * 0.97, 2.4, 0.85, 1.25],
  ] as [number, number, number, number, number][]) {
    const crest = new THREE.Mesh(
      bakeVerticalAO(new THREE.DodecahedronGeometry(1.6, 0), -1.6, 1.6, 0.76, 1.05),
      stoneMat
    );
    crest.scale.set(sx, sy, sz);
    crest.position.set(cx, cy, 0);
    g.add(crest);
  }

  return g;
}

/**
 * Wrecked Tatooine Sky-Skiff half-buried in Jundland sand for combat cover & looting.
 */
function buildWreckedSkiff(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x78563f,
    shininess: 26,
  });
  const rustMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0x9a3412,
    shininess: 18,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 6.8), hullMat);
  hull.rotation.set(0.18, 0.25, -0.32);
  hull.position.y = 0.65;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 2.4), rustMat);
  fin.position.set(-1.1, 1.35, -1.6);
  fin.rotation.z = 0.45;
  g.add(fin);

  const emberPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.55),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  emberPanel.position.set(0.95, 0.9, 1.4);
  emberPanel.rotation.y = Math.PI / 2;
  g.add(emberPanel);

  return g;
}

// ============================================================================
// ZONE 3: JUNDLAND WASTES (canyon trail connecting Mos Eisley <-> Mos Espa)
// ============================================================================

export function getJundlandHeight(x: number, z: number): number {
  const trailCenterX = Math.sin(z * 0.055) * 4.2;
  const distFromTrail = Math.abs(x - trailCenterX);
  // Flat traversable canyon floor up to ~13m from trail center, then canyon walls climb steeply
  const canyonWall = Math.pow(Math.max(0, distFromTrail - 13.5), 1.48) * 0.55;
  const southFlat = THREE.MathUtils.smoothstep(z, 44, 30);
  const northFlat = THREE.MathUtils.smoothstep(z, -66, -50);
  const trailBlend = southFlat * northFlat;
  const ripple = (Math.sin(x * 0.16 + z * 0.12) * 0.35 + Math.cos(x * 0.09 - z * 0.14) * 0.4) * trailBlend;
  const floorHeight = Math.max(0, ripple + Math.max(0, distFromTrail - 5.5) * 0.09);
  return floorHeight + canyonWall;
}

export const DROID_SHIPMENT_POS = { x: 8.5, z: 27.5 };

export function buildJundlandWastesGroup(tex: TextureLibrary): {
  group: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  vaporatorVanes: THREE.Group[];
  crates: WastesCrate[];
  enemies: WastesEnemy[];
  skySkiffs: { group: THREE.Group; baseZ: number; baseY: number; speed: number; dir: number }[];
  shipmentBeacon: THREE.Group;
} {
  const group = new THREE.Group();
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const vaporatorVanes: THREE.Group[] = [];
  const crates: WastesCrate[] = [];
  const enemies: WastesEnemy[] = [];

  // Canyon floor & stratified canyon rim terrain mesh (96x150)
  const terrainGeo = new THREE.PlaneGeometry(96, 150, 56, 76);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i) - 10; // shift center to z = -10 (covering z = -85..+65)
    pos.setZ(i, vz);
    const vy = getJundlandHeight(vx, vz);
    pos.setY(i, vy);

    // Darken canyon floor trails slightly and highlight sunlit upper cliff bands
    const trailDist = Math.abs(vx - Math.sin(vz * 0.055) * 4.2);
    const isTrail = trailDist < 4.5 ? 0.86 : 1.0;
    const shade = THREE.MathUtils.clamp((0.88 + vy * 0.035) * isTrail, 0.72, 1.08);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.96;
    colors[i * 3 + 2] = shade * 0.9;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshPhongMaterial({
    map: tex.desertSand,
    normalMap: tex.desertSandNormal,
    color: 0xd9b382,
    shininess: 8,
    vertexColors: true,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Distant Skyline (dynamic twin-sun day/night sky dome is managed globally by the engine)
  group.add(buildSkylineBackdrop(tex));

  // Cruising Skyhoppers overhead
  const skySkiffs = [
    { group: buildSpeederModel(tex), baseZ: -24, baseY: 22, speed: 4.5, dir: 1 },
    { group: buildSpeederModel(tex), baseZ: -52, baseY: 26, speed: 3.8, dir: -1 },
  ];
  skySkiffs.forEach((sk, idx) => {
    sk.group.position.set(-40 + idx * 45, sk.baseY, sk.baseZ);
    sk.group.rotation.y = sk.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(sk.group);
  });

  // South Outpost Taxi Stand (return to Mos Eisley or fast-travel to Mos Espa after discovery)
  const southTaxi = buildTaxiStand(tex, { withArchway: false, beaconHex: 0x38bdf8 });
  southTaxi.position.set(-6.5, getJundlandHeight(-6.5, 40.5), 40.5);
  southTaxi.rotation.y = Math.PI * 0.25;
  group.add(southTaxi);
  circles.push({ x: -6.5, z: 40.5, r: 2.8 });

  // Marked Trail Cairns & Amber Lanterns guiding the path north to Mos Espa
  const lanternCoords = [32, 18, 2, -14, -30, -46, -56];
  lanternCoords.forEach((lz) => {
    const trailX = Math.sin(lz * 0.055) * 4.2 + (lz % 4 === 0 ? -4.2 : 4.2);
    const ly = getJundlandHeight(trailX, lz);
    const lamp = buildOrnateStreetlamp(tex);
    lamp.scale.setScalar(0.85);
    lamp.position.set(trailX, ly, lz);
    group.add(lamp);
    circles.push({ x: trailX, z: lz, r: 0.5 });
  });

  // Two Dramatic Sandstone Rock Arches spanning the canyon trail
  [
    { z: 14, span: 15.5, h: 10.5 },
    { z: -28, span: 16.5, h: 11.2 },
  ].forEach((a) => {
    const cx = Math.sin(a.z * 0.055) * 4.2;
    const arch = buildRockArch(a.span, a.h, tex);
    arch.position.set(cx, getJundlandHeight(cx, a.z) - 0.3, a.z);
    group.add(arch);
    circles.push({ x: cx - a.span / 2, z: a.z, r: 2.6 });
    circles.push({ x: cx + a.span / 2, z: a.z, r: 2.6 });
  });

  // Moisture Vaporators along canyon trail shelves
  [
    [-12.5, 24],
    [12.8, -6],
    [-12.8, -42],
  ].forEach(([vx, vz]) => {
    const vy = getJundlandHeight(vx, vz);
    const vap = buildVaporator(tex);
    vap.group.position.set(vx, vy, vz);
    group.add(vap.group);
    vaporatorVanes.push(vap.vane);
    circles.push({ x: vx, z: vz, r: 1.35 });
  });

  // Canyon Flanking Mesa Buttes
  [
    { x: -24, z: 30, sx: 9, sy: 14, sz: 9 },
    { x: 25, z: 24, sx: 10, sy: 15, sz: 9 },
    { x: -26, z: -8, sx: 11, sy: 17, sz: 11 },
    { x: 26, z: -18, sx: 10, sy: 16, sz: 10 },
    { x: -25, z: -50, sx: 11, sy: 18, sz: 11 },
    { x: 25, z: -52, sx: 11, sy: 17, sz: 11 },
  ].forEach((m) => {
    const mesa = buildMesaButte(m.sx, m.sy, m.sz, tex);
    mesa.position.set(m.x, getJundlandHeight(m.x, m.z) - 1.0, m.z);
    group.add(mesa);
    circles.push({ x: m.x, z: m.z, r: Math.min(m.sx, m.sz) * 0.75 });
  });

  // Wrecked Sky-Skiff & Crate Cover in mid-canyon
  const skiffX = 5.4;
  const skiffZ = -11.5;
  const skiff = buildWreckedSkiff(tex);
  skiff.position.set(skiffX, getJundlandHeight(skiffX, skiffZ), skiffZ);
  group.add(skiff);
  circles.push({ x: skiffX, z: skiffZ, r: 3.1 });

  // Boulders for Tactical Cover
  const boulderMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xb68b58,
    shininess: 12,
  });
  [
    [-4.8, 22, 1.7],
    [5.2, 6, 1.9],
    [-6.2, -16, 2.1],
    [5.8, -36, 1.8],
    [-4.0, -52, 1.7],
  ].forEach(([bx, bz, br]) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 0), boulderMat);
    rock.position.set(bx, getJundlandHeight(bx, bz) + br * 0.42, bz);
    rock.scale.set(1.25, 0.8, 1.0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    circles.push({ x: bx, z: bz, r: br * 0.88 });
  });

  // Lootable / Destructible Supply Crates
  const crateMat = new THREE.MeshPhongMaterial({ map: tex.cargoStripe, shininess: 24 });
  [
    { id: 'wastes_crate_1', x: 2.2, z: -9.5, reward: 'credits' as const },
    { id: 'wastes_crate_2', x: 2.9, z: -13.5, reward: 'bacta' as const },
    { id: 'wastes_crate_3', x: -8.2, z: -38.0, reward: 'credits' as const },
  ].forEach((c) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), crateMat.clone());
    mesh.position.set(c.x, getJundlandHeight(c.x, c.z) + 0.58, c.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    circles.push({ x: c.x, z: c.z, r: 0.85 });
    crates.push({ ...c, mesh, hp: 20, looted: false });
  });

  // North Mos Espa Canyon Gate Archway + Optional Desert Skipper near the Gate
  const northGate = buildMosEisleyGateArch(tex);
  northGate.position.set(0, getJundlandHeight(0, -64.5), -64.5);
  group.add(northGate);
  boxes.push({ minX: -28, maxX: -3.9, minZ: -65.8, maxZ: -63.0 });
  boxes.push({ minX: 3.9, maxX: 28, minZ: -65.8, maxZ: -63.0 });

  const northSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.95, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
    })
  );
  northSign.position.set(0, 4.9, -63.3);
  group.add(northSign);

  const gateTaxi = buildTaxiStand(tex, { withArchway: false, beaconHex: 0xf59e0b });
  gateTaxi.position.set(8.2, getJundlandHeight(8.2, -57.5), -57.5);
  gateTaxi.rotation.y = -Math.PI * 0.35;
  group.add(gateTaxi);
  circles.push({ x: 8.2, z: -57.5, r: 2.7 });

  // Smuggler Ambush Camp & Stolen Droid Shipment Crate (purple quest marker)
  const sx = DROID_SHIPMENT_POS.x;
  const sz = DROID_SHIPMENT_POS.z;
  const sy = getJundlandHeight(sx, sz);
  const shipmentBeacon = new THREE.Group();
  shipmentBeacon.position.set(sx, sy, sz);
  group.add(shipmentBeacon);

  const shipCrate = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 1.05, 1.15),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xd8b4fe,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.42,
      shininess: 38,
    })
  );
  shipCrate.position.y = 0.54;
  shipCrate.castShadow = true;
  shipCrate.receiveShadow = true;
  shipmentBeacon.add(shipCrate);

  const shipTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.14, 1.22),
    new THREE.MeshBasicMaterial({ color: 0xc084fc })
  );
  shipTrim.position.y = 0.96;
  shipmentBeacon.add(shipTrim);

  const shipPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.42, 4.2, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shipPillar.position.y = 2.6;
  shipmentBeacon.add(shipPillar);

  const shipLight = new THREE.PointLight(0xa855f7, 7, 10, 1.7);
  shipLight.position.set(0, 1.8, 0);
  shipmentBeacon.add(shipLight);

  // Side cover crate near camp
  const campCover = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.95, 0.95),
    crateMat.clone()
  );
  campCover.position.set(sx - 1.9, getJundlandHeight(sx - 1.9, sz - 0.8) + 0.47, sz - 0.8);
  campCover.rotation.y = 0.35;
  campCover.castShadow = true;
  group.add(campCover);
  circles.push({ x: sx - 1.9, z: sz - 0.8, r: 0.8 });

  // Light Combat Encounters along the Canyon Trail + 2 Smuggler Guards at the Shipment Camp
  [
    { id: 'wastes_raider_1', name: 'Canyon Marauder', isDroid: false, x: -4.8, z: 3.5, hp: 55, reward: 'bacta' as const },
    { id: 'wastes_droid_1', name: 'Rogue Assassin Droid', isDroid: true, x: 5.2, z: -21.0, hp: 65, reward: 'credits' as const },
    { id: 'wastes_raider_2', name: 'Dune Path Ambusher', isDroid: false, x: -3.8, z: -44.5, hp: 60, reward: 'bacta' as const },
    { id: 'smuggler_guard_1', name: 'Spice Smuggler Enforcer', isDroid: false, x: sx - 2.3, z: sz + 2.2, hp: 52, reward: 'credits' as const },
    { id: 'smuggler_guard_2', name: 'Droid Hijacker', isDroid: false, x: sx + 2.4, z: sz - 1.8, hp: 58, reward: 'bacta' as const },
  ].forEach((e) => {
    const rig = e.isDroid ? buildRogueDroidModel(tex) : buildRaiderModel(tex, e.id.startsWith('smuggler_guard_2'));
    const ey = getJundlandHeight(e.x, e.z);
    rig.group.position.set(e.x, ey, e.z);
    group.add(rig.group);
    enemies.push({
      id: e.id,
      name: e.name,
      isDroid: e.isDroid,
      rig,
      homeX: e.x,
      homeZ: e.z,
      x: e.x,
      y: ey,
      z: e.z,
      yaw: 0,
      hp: e.hp,
      maxHp: e.hp,
      alive: true,
      fireCooldown: 1.1 + Math.random() * 0.8,
      hitFlash: 0,
      stridePhase: Math.random() * Math.PI * 2,
      dropReward: e.reward,
    });
  });

  return { group, circles, boxes, vaporatorVanes, crates, enemies, skySkiffs, shipmentBeacon };
}

// ============================================================================
// ZONE 4: MOS ESPA GRAND ARENA (Concourse, Bookie, VIP/Bleacher Stands, Bowl)
// ============================================================================

/**
 * Rounded white/sandstone domed VIP & control tower with recessed viewport slits and spire.
 */
function buildDomedArenaTower(
  scale: number,
  tex: TextureLibrary,
  bodyTint = 0xe5dac6
): THREE.Group {
  const g = new THREE.Group();
  const plasterMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: bodyTint,
    shininess: 16,
    vertexColors: true,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x5c636e,
    shininess: 42,
  });
  const slitMat = new THREE.MeshBasicMaterial({ color: 0x1b1713 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });

  // Stepped base drum
  const baseDrum = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(3.8, 4.3, 6.2, 14), -3.1, 3.1, 0.58, 1.02),
    plasterMat
  );
  baseDrum.position.y = 3.1;
  baseDrum.castShadow = true;
  baseDrum.receiveShadow = true;
  g.add(baseDrum);

  // Recessed dark observation window ring (sized cleanly outside tapered baseDrum to prevent Z-fighting)
  const obsRing = new THREE.Mesh(
    new THREE.CylinderGeometry(4.02, 4.02, 0.78, 14),
    slitMat
  );
  obsRing.position.y = 4.65;
  g.add(obsRing);

  for (const sy of [4.2, 5.1]) {
    const sill = new THREE.Mesh(new THREE.CylinderGeometry(4.12, 4.12, 0.16, 14), plasterMat);
    sill.position.y = sy;
    g.add(sill);
  }

  // Vertical exterior buttress ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.65, 5.4, 0.9), -2.7, 2.7, 0.65, 1.04),
      plasterMat
    );
    rib.position.set(Math.sin(a) * 3.85, 2.7, Math.cos(a) * 3.85);
    rib.rotation.y = a;
    g.add(rib);
  }

  // Cornice collar
  const collar = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(4.15, 3.95, 0.6, 14), -0.3, 0.3, 0.72, 1.05),
    plasterMat
  );
  collar.position.y = 6.35;
  g.add(collar);

  // Ribbed Dome
  const dome = new THREE.Mesh(
    bakeVerticalAO(new THREE.SphereGeometry(3.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 3.75, 0.72, 1.06),
    plasterMat
  );
  dome.position.y = 6.5;
  dome.castShadow = true;
  g.add(dome);

  // Cap finial + communication mast
  const cap = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.75, 1.15, 0.8, 10), -0.4, 0.4, 0.76, 1.05),
    plasterMat
  );
  cap.position.y = 10.25;
  g.add(cap);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 3.2, 6), trimMat);
  spire.position.y = 12.1;
  g.add(spire);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), glowMat);
  beacon.position.y = 13.75;
  g.add(beacon);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Craggy sandstone cliff outcrop jutting violently between seating sections.
 */
function buildCliffSpire(width: number, height: number, depth: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const cliffMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xb78852,
    shininess: 8,
    vertexColors: true,
  });

  const lobes: [number, number, number, number, number, number, number][] = [
    [0, height * 0.42, 0, width * 0.52, height * 0.55, depth * 0.52, 0.12],
    [-width * 0.24, height * 0.28, depth * 0.18, width * 0.36, height * 0.42, depth * 0.4, -0.25],
    [width * 0.22, height * 0.31, -depth * 0.14, width * 0.38, height * 0.45, depth * 0.38, 0.22],
    [0, height * 0.76, -depth * 0.08, width * 0.34, height * 0.3, depth * 0.34, -0.18],
  ];
  lobes.forEach(([lx, ly, lz, sx, sy, sz, rot]) => {
    const geo = bakeVerticalAO(new THREE.DodecahedronGeometry(1, 1), -1, 1, 0.5, 1.04);
    const mesh = new THREE.Mesh(geo, cliffMat);
    mesh.position.set(lx, ly, lz);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.set(rot * 0.4, rot * 1.4, rot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  });

  return g;
}

/**
 * Suspended cantilevered tan sail canopy hung over grandstand tiers (matches ILM miniature ref).
 */
function buildSailCanopy(spanW: number, spanD: number, tex: TextureLibrary, tint = 0xd6b47e): THREE.Group {
  const g = new THREE.Group();
  const sailMat = new THREE.MeshPhongMaterial({
    map: tex.clothFabric,
    normalMap: tex.clothNormal,
    color: tint,
    shininess: 8,
    side: THREE.DoubleSide,
  });
  const mastMat = new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x5c5349, shininess: 35 });

  // Double-curved triangular/diamond tarp canopy with subtle sag
  const geo = new THREE.PlaneGeometry(spanW, spanD, 6, 4);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i) / (spanW * 0.5);
    const vz = pos.getZ(i) / (spanD * 0.5);
    const sag = -(1 - vx * vx) * (1 - vz * vz) * 0.85;
    pos.setY(i, sag);
  }
  geo.computeVertexNormals();
  const sail = new THREE.Mesh(geo, sailMat);
  sail.castShadow = true;
  g.add(sail);

  // Corner mast poles with finial caps (long enough to seat into sloped tiers)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 7.6, 6), mastMat);
      mast.position.set(sx * spanW * 0.48, -3.2, sz * spanD * 0.48);
      g.add(mast);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.45, 8), mastMat);
      cap.position.set(sx * spanW * 0.48, 0.65, sz * spanD * 0.48);
      g.add(cap);
    }
  }
  return g;
}

/**
 * Builds a steeply sloped cliff-carved sandstone grandstand section with stepped aisles,
 * optional inset VIP viewing alcoves, and populates InstancedMesh crowd matrices/colors.
 */
function buildSlopedGrandstandSection(
  opts: {
    width: number;
    depth: number;
    rise: number;
    pos: THREE.Vector3;
    rotY: number;
    crowdDensity?: number;
    addLoges?: boolean;
    addCanopy?: boolean;
    omitRimWall?: boolean;
  },
  tex: TextureLibrary,
  crowdMatrices: THREE.Matrix4[],
  crowdColors: THREE.Color[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(opts.pos);
  g.rotation.y = opts.rotY;

  const { width, depth, rise } = opts;
  const frontH = 0.7;
  const riseSpan = Math.max(0.5, rise - frontH);
  const slopeLen = Math.hypot(depth, riseSpan);
  const slopeAngle = Math.atan2(riseSpan, depth);
  const midY = (frontH + rise) * 0.5;

  const sandstoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xd0b084,
    shininess: 12,
    vertexColors: true,
  });

  const crowdMat = new THREE.MeshPhongMaterial({
    map: tex.crowdTier,
    color: 0xd8c3a5,
    shininess: 6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const localCrowdTex = tex.crowdTier.clone();
  localCrowdTex.needsUpdate = true;
  localCrowdTex.repeat.set(Math.max(2, Math.round(width / 11)), Math.max(2, Math.round(slopeLen / 7)));
  crowdMat.map = localCrowdTex;

  // Solid sandstone sloped wedge backing (with proper world-space planar UVs and top sloped cap)
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const wedgeGeo = new THREE.BufferGeometry();
  const v = new Float32Array([
    // Left face (-X)
    -hw, 0, -hd, -hw, 0, hd, -hw, rise, hd,
    -hw, 0, -hd, -hw, rise, hd, -hw, frontH, -hd,
    // Right face (+X)
    hw, 0, -hd, hw, rise, hd, hw, 0, hd,
    hw, 0, -hd, hw, frontH, -hd, hw, rise, hd,
    // Back vertical wall (+Z)
    -hw, 0, hd, hw, 0, hd, hw, rise, hd,
    -hw, 0, hd, hw, rise, hd, -hw, rise, hd,
    // Front lip (-Z)
    -hw, 0, -hd, -hw, frontH, -hd, hw, frontH, -hd,
    -hw, 0, -hd, hw, frontH, -hd, hw, 0, -hd,
    // Top sloped stone base beneath crowd tier
    -hw, frontH, -hd, -hw, rise, hd, hw, rise, hd,
    -hw, frontH, -hd, hw, rise, hd, hw, frontH, -hd,
  ]);
  wedgeGeo.setAttribute('position', new THREE.BufferAttribute(v, 3));
  wedgeGeo.computeVertexNormals();
  const nAttr = wedgeGeo.attributes.normal;
  const uvs = new Float32Array((v.length / 3) * 2);
  for (let i = 0; i < v.length / 3; i++) {
    const px = v[i * 3];
    const py = v[i * 3 + 1];
    const pz = v[i * 3 + 2];
    const nx = Math.abs(nAttr.getX(i));
    if (nx > 0.5) {
      uvs[i * 2] = (pz + hd) * 0.12;
      uvs[i * 2 + 1] = py * 0.14;
    } else {
      uvs[i * 2] = (px + hw) * 0.1;
      uvs[i * 2 + 1] = (Math.abs(nAttr.getY(i)) > 0.5 ? pz + hd : py) * 0.14;
    }
  }
  wedgeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  bakeVerticalAO(wedgeGeo, 0, Math.max(1, rise), 0.52, 1.04);
  const wedgeMesh = new THREE.Mesh(wedgeGeo, sandstoneMat);
  wedgeMesh.castShadow = true;
  wedgeMesh.receiveShadow = true;
  g.add(wedgeMesh);

  // Sloped tiered crowd deck surface facing -Z & +Y (low at -Z front, high at +Z back!)
  const slopeGeo = new THREE.PlaneGeometry(width - 0.5, slopeLen);
  const sUv = slopeGeo.attributes.uv;
  for (let i = 0; i < sUv.count; i++) {
    sUv.setY(i, 1 - sUv.getY(i));
  }
  const slopeDeck = new THREE.Mesh(slopeGeo, crowdMat);
  slopeDeck.rotation.x = -Math.PI * 0.5 - slopeAngle;
  slopeDeck.position.set(0, midY + 0.06, 0);
  slopeDeck.receiveShadow = true;
  g.add(slopeDeck);

  // Stepped sandstone vertical stair aisles (every ~12m across width)
  const aisleCount = Math.max(2, Math.floor(width / 12) + 1);
  const aisleXs: number[] = [];
  for (let a = 0; a < aisleCount; a++) {
    const ax = -hw + 1.2 + (a / Math.max(1, aisleCount - 1)) * (width - 2.4);
    aisleXs.push(ax);
    const aisle = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.95, 0.28, slopeLen + 0.2), -0.14, 0.14, 0.85, 1.02),
      sandstoneMat
    );
    aisle.position.set(ax, midY + 0.14, 0);
    aisle.rotation.x = -slopeAngle;
    g.add(aisle);
  }

  // Upper rim parapet wall (omitted on Lower South slope so concourse overlook stays unobstructed)
  if (!opts.omitRimWall) {
    const rimWall = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(width + 0.4, 1.15, 0.9), -0.57, 0.57, 0.72, 1.04),
      sandstoneMat
    );
    rimWall.position.set(0, rise + 0.52, hd - 0.4);
    g.add(rimWall);
  }

  // Optional recessed VIP loge viewing boxes cut mid-stand
  if (opts.addLoges) {
    for (const lx of [-width * 0.22, width * 0.22]) {
      const loge = new THREE.Group();
      loge.position.set(lx, midY + 0.35, -0.35);
      const frame = new THREE.Mesh(
        bakeVerticalAO(new THREE.BoxGeometry(6.8, 2.5, 2.6), -1.25, 1.25, 0.65, 1.04),
        sandstoneMat
      );
      loge.add(frame);
      const recess = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 1.65, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x241910 })
      );
      recess.position.set(0, 0.1, -1.18);
      loge.add(recess);
      g.add(loge);
    }
  }

  // Optional suspended cantilevered sail canopy
  if (opts.addCanopy) {
    const canopy = buildSailCanopy(Math.min(18, width * 0.42), Math.min(12, depth * 0.48), tex);
    canopy.position.set(0, rise * 0.68 + 4.4, depth * 0.08);
    canopy.rotation.x = -slopeAngle * 0.55;
    g.add(canopy);
  }

  // Populate 3D instanced spectator coordinates flush on the bleachers (skipping aisles & VIP loges)
  g.updateMatrixWorld(true);
  const crowdPalette = [
    0xe2c799, 0x9c5530, 0x2f6a7a, 0xc97b2b, 0xded2bd,
    0x78402a, 0x3b4e6b, 0xd49a42, 0x5c6d4e, 0xa83e2f,
  ];
  const rows = Math.max(4, Math.floor(slopeLen / 1.55));
  const spacingX = opts.crowdDensity ?? 1.45;
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const euler = new THREE.Euler(0, opts.rotY, 0);
  dummyQuat.setFromEuler(euler);

  for (let r = 0; r < rows; r++) {
    const frac = (r + 0.5) / rows;
    const localZ = -hd + frac * depth;
    const localY = frontH + frac * riseSpan + 0.04;
    for (let lx = -hw + 2.0; lx <= hw - 2.0; lx += spacingX) {
      if (aisleXs.some((ax) => Math.abs(lx - ax) < 0.85)) continue;
      if (opts.addLoges && Math.abs(frac - 0.5) < 0.16 && (Math.abs(lx + width * 0.22) < 3.8 || Math.abs(lx - width * 0.22) < 3.8)) {
        continue;
      }
      if (Math.random() < 0.14) continue;
      const jitterX = lx + (Math.random() - 0.5) * 0.35;
      dummyPos.set(jitterX, localY, localZ).applyMatrix4(g.matrixWorld);
      const hScale = 0.85 + Math.random() * 0.32;
      dummyScale.set(0.95 + Math.random() * 0.18, hScale, 0.95);
      const m = new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale);
      crowdMatrices.push(m);
      crowdColors.push(new THREE.Color(crowdPalette[Math.floor(Math.random() * crowdPalette.length)]));
    }
  }

  return g;
}

/**
 * Wide Overhead Start/Finish Gantry Bridge flanked by twin domed control towers across straightaway.
 */
function buildOverheadStartGantry(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x525a66,
    shininess: 48,
  });
  const sandstoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xd8bd94,
    shininess: 14,
    vertexColors: true,
  });

  // North Domed Timing Tower (z = -12.4 -> cleanly clear of track curb) + Slender Open Steel Legs on South side
  const northTower = buildDomedArenaTower(0.88, tex, 0xe4d7c1);
  northTower.position.set(0, 0, -12.4);
  g.add(northTower);

  for (const lx of [-0.95, 0.95]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.6, 0.55), metalMat);
    leg.position.set(lx, 4.3, 10.2);
    g.add(leg);
  }
  const footPlinth = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(2.8, 1.1, 1.6), -0.55, 0.55, 0.65, 1.0),
    sandstoneMat
  );
  footPlinth.position.set(0, 0.55, 10.2);
  g.add(footPlinth);

  // Heavy overhead lattice bridge beam spanning Z = -12.4 .. +10.2 at Y = 8.4
  const bridgeDeck = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(3.8, 1.35, 24.4), -0.68, 0.68, 0.62, 1.04),
    sandstoneMat
  );
  bridgeDeck.position.set(0, 8.4, -1.1);
  bridgeDeck.castShadow = true;
  g.add(bridgeDeck);

  const trussTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 23.8), metalMat);
  trussTop.position.set(0, 10.1, -1.1);
  g.add(trussTop);

  for (const sx of [-1.6, 1.6]) {
    for (let pz = -10; pz <= 8; pz += 4.5) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.7, 0.28), metalMat);
      strut.position.set(sx, 9.25, pz);
      g.add(strut);
    }
  }

  // Glowing Aurebesh Start/Finish Race Banner on West & East faces of bridge
  for (const faceX of [-2.0, 2.0]) {
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(14.5, 1.75),
      new THREE.MeshPhongMaterial({
        map: tex.aurebeshSignAmber,
        emissiveMap: tex.aurebeshSignAmber,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.05,
        side: THREE.DoubleSide,
      })
    );
    banner.position.set(faceX, 8.4, -0.4);
    banner.rotation.y = Math.PI * 0.5;
    g.add(banner);
  }

  // Starting Grid Signal Pod Lamps underneath bridge
  for (const lz of [-4.2, -1.4, 1.4, 4.2]) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    lamp.position.set(-1.5, 7.5, lz);
    g.add(lamp);
  }

  // Checkered Dirt Start/Finish Strip on track surface (polygonOffset avoids track Z-fighting)
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 12.6),
    new THREE.MeshPhongMaterial({
      map: tex.cargoStripe,
      color: 0xfef3c7,
      shininess: 14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(0, 0.11, 0);
  g.add(strip);

  return g;
}

export function getMosEspaHeight(_x: number, _z: number): number {
  // Ground-floor Mos Espa City Plaza and Arena Entrance Foyer sit cleanly at y = 0;
  // elevated spectator seats are reached via Ticket Vendor teleportation.
  return 0;
}

export function buildMosEspaArenaGroup(tex: TextureLibrary): {
  group: THREE.Group;
  lobbyInteriorGroup: THREE.Group;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  citizens: CitizenActor[];
} {
  const group = new THREE.Group();
  const lobbyInteriorGroup = new THREE.Group();
  group.add(lobbyInteriorGroup);
  const circles: CircleCollider[] = [];
  const boxes: BoxCollider[] = [];
  const citizens: CitizenActor[] = [];

  const sandstoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xd8bd94,
    shininess: 14,
    vertexColors: true,
  });
  const plazaMat = new THREE.MeshPhongMaterial({
    map: tex.cobblestonePaving,
    normalMap: tex.cobblestoneNormal,
    specularMap: tex.cobblestoneSpecular,
    color: 0xe0c8a0,
    shininess: 20,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x585f68,
    shininess: 44,
  });

  // Sample the Boonta Eve podrace circuit so canyon walls carve tightly around the entire track
  const trackCurve = createPodraceTrackCurve();
  const trackSamples = trackCurve.getSpacedPoints(320);

  // Expansive 1080x1080 Sculpted Canyon Valley, Stratified Mountain Massifs & Mos Espa Arena Basin
  const floorGeo = new THREE.PlaneGeometry(1080, 1080, 118, 118);
  floorGeo.rotateX(-Math.PI / 2);
  const fPos = floorGeo.attributes.position;
  const fCol = new Float32Array(fPos.count * 3);
  const cSand = new THREE.Color(0xdcb47e);
  const cAmber = new THREE.Color(0xc88d52);
  const cTerracotta = new THREE.Color(0xa65a34);
  const cRidge = new THREE.Color(0xcfa06e);
  const cTmp = new THREE.Color();

  for (let i = 0; i < fPos.count; i++) {
    const vx = fPos.getX(i);
    const vz = fPos.getZ(i) - 180; // center around z = -180 covering z = -720..+360
    fPos.setZ(i, vz);

    // Distance to closest podrace track centerline point (coarse stride-4 then refine locally)
    let minD2 = Infinity;
    let bestIdx = 0;
    for (let s = 0; s < trackSamples.length; s += 4) {
      const sp = trackSamples[s];
      const dx = vx - sp.x;
      const dz = vz - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        bestIdx = s;
      }
    }
    const refineStart = Math.max(0, bestIdx - 4);
    const refineEnd = Math.min(trackSamples.length - 1, bestIdx + 4);
    for (let s = refineStart; s <= refineEnd; s++) {
      const sp = trackSamples[s];
      const dx = vx - sp.x;
      const dz = vz - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    const trackDist = Math.sqrt(minD2);

    // Keep Mos Espa City Plaza, Promenade, Arena Lobby, Grandstands & South Outer Area completely flat at y = 0.
    // NOTE: THREE.MathUtils.smoothstep(x, min, max) requires min < max, so invert via (1 - smoothstep).
    const cityClearX = THREE.MathUtils.smoothstep(Math.abs(vx), 98, 138);
    const cityClearNorth = 1 - THREE.MathUtils.smoothstep(vz, -54, -18);
    const cityClearSouth = THREE.MathUtils.smoothstep(vz, 138, 195);
    const southPlazaMask = Math.max(cityClearX, cityClearNorth, cityClearSouth);
    // Track corridor clearance keeps the dirt circuit completely flat & unobstructed
    const trackClearMask = THREE.MathUtils.smoothstep(trackDist, 12.2, 26.5);
    const arenaBowlMask =
      vx > -104 && vx < 104 && vz > -38 && vz < 145
        ? Math.min(southPlazaMask, THREE.MathUtils.smoothstep(Math.hypot(vx * 0.72, vz - 12), 70, 102))
        : southPlazaMask;
    const canyonMask = trackClearMask * arenaBowlMask;

    // Multi-frequency rocky canyon ridges & stratified mesa terraces
    const ridgeA = Math.sin(vx * 0.017 + vz * 0.013) * 0.5 + 0.5;
    const ridgeB = Math.cos(vx * 0.031 - vz * 0.026) * 0.5 + 0.5;
    const ridgeC = Math.sin(vx * 0.062 + vz * 0.054) * 0.5 + 0.5;
    const rawWall = Math.pow(THREE.MathUtils.clamp((trackDist - 12.5) / 56, 0, 1.35), 0.78);
    let canyonH = rawWall * (34 + ridgeA * 26 + ridgeB * 18 + ridgeC * 8);

    // Massive terraced Ben's Mesa mountain spine filling the interior loop between track legs
    const infieldDist = Math.hypot((vx - 8) * 0.78, (vz + 185) * 0.85);
    if (infieldDist < 126) {
      const infieldFrac = (126 - infieldDist) / 126;
      canyonH = Math.max(canyonH, Math.pow(infieldFrac, 0.88) * (58 + ridgeA * 18 + ridgeB * 10));
    }

    // Towering outer Tatooine mountain amphitheater rim framing the horizon (kept strictly out of Mos Espa south promenade!)
    const radialDist = Math.hypot(vx * 0.88, (vz + 175) * 0.82);
    if (radialDist > 260 && southPlazaMask > 0.001) {
      const rimFrac = THREE.MathUtils.clamp((radialDist - 260) / 195, 0, 1.2);
      canyonH = Math.max(canyonH, Math.pow(rimFrac, 1.15) * (64 + ridgeB * 30 + ridgeA * 20));
    }

    // Apply subtle horizontal sandstone strata stepping to canyon cliffs (authentic Episode I geology)
    const rawH = canyonH * canyonMask;
    const stepSize = 7.5;
    const strataStep = Math.floor(rawH / stepSize) * stepSize;
    const strataFrac = (rawH % stepSize) / stepSize;
    const steppedH =
      rawH > 2.5
        ? strataStep + THREE.MathUtils.smoothstep(strataFrac, 0.15, 0.78) * stepSize
        : rawH;

    // Slight smooth floor undulation far off-track only, keeping track & stadium crisp at 0
    const h = Math.max(0, steppedH);
    fPos.setY(i, h);

    // Stratified desert rock vertex color palette (sand floor -> amber cliffs -> terracotta strata -> bleached ridge)
    if (h < 1.5) {
      cTmp.copy(cSand).multiplyScalar(0.92 + Math.sin(vx * 0.08 + vz * 0.06) * 0.04);
    } else {
      const hNorm = THREE.MathUtils.clamp(h / 58, 0, 1);
      const band = Math.sin(h * 0.42 + ridgeC * 1.4) * 0.5 + 0.5;
      cTmp.copy(cAmber).lerp(cTerracotta, THREE.MathUtils.clamp(band * 0.72 + hNorm * 0.25, 0, 1));
      if (h > 38) {
        cTmp.lerp(cRidge, THREE.MathUtils.smoothstep(h, 38, 68) * 0.52);
      }
      // Subtle ambient occlusion near base of cliffs
      const cliffAO = 0.74 + THREE.MathUtils.smoothstep(h, 1.5, 16) * 0.28;
      cTmp.multiplyScalar(cliffAO);
    }
    fCol[i * 3] = cTmp.r;
    fCol[i * 3 + 1] = cTmp.g;
    fCol[i * 3 + 2] = cTmp.b;
  }
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  floorGeo.computeVertexNormals();
  const arenaFloor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshPhongMaterial({
      map: tex.desertSand,
      normalMap: tex.desertSandNormal,
      color: 0xffffff,
      shininess: 8,
      vertexColors: true,
    })
  );
  arenaFloor.receiveShadow = true;
  group.add(arenaFloor);

  // Dynamic twin-sun day/night sky dome is managed globally by the engine

  // --------------------------------------------------------------------------
  // GROUND-FLOOR MOS ESPA CITY PLAZA (y = 0, z = 57..90) + ARENA FOYER (z = 40.5..57)
  // --------------------------------------------------------------------------
  // Cobblestone Mos Espa City Boulevard paving
  const cityStreet = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(48, 0.14, 34), -0.07, 0.07, 0.9, 1.02),
    plazaMat
  );
  cityStreet.position.set(0, 0.02, 73.5);
  cityStreet.receiveShadow = true;
  group.add(cityStreet);

  // Arena Foyer Paving leading straight under the South Arena Entrance Arch
  const lobbyFloor = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(16, 0.14, 17.5), -0.07, 0.07, 0.88, 1.02),
    plazaMat
  );
  lobbyFloor.position.set(0, 0.03, 48.8);
  lobbyFloor.receiveShadow = true;
  lobbyInteriorGroup.add(lobbyFloor);

  // Twin Massive South Stadium Piers flanking the 15m-wide Ground-Floor Arena Lobby
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(19.5, 7.5, 21.0), -3.75, 3.75, 0.52, 1.04),
      sandstoneMat
    );
    pier.position.set(sx * 17.25, 3.75, 46.5);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
  }
  boxes.push({ minX: -27.5, maxX: -7.2, minZ: 36.0, maxZ: 57.2 });
  boxes.push({ minX: 7.2, maxX: 27.5, minZ: 36.0, maxZ: 57.2 });

  // Vaulted Ceiling Slab bridging above the Ground-Floor Lobby (supporting the y=7.6 Overlook Terrace)
  const terraceBridgeTop = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(51.6, 0.65, 21.2), -0.32, 0.32, 0.82, 1.02),
    plazaMat
  );
  terraceBridgeTop.position.set(0, 7.3, 46.5);
  terraceBridgeTop.receiveShadow = true;
  group.add(terraceBridgeTop);

  // North Pit Wall closing the Arena Lobby back at z = 40.3 + Dark Track-Pit Grille
  const lobbyBackWall = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(16.0, 7.3, 1.0), -3.65, 3.65, 0.56, 1.03),
    sandstoneMat
  );
  lobbyBackWall.position.set(0, 3.65, 40.1);
  lobbyBackWall.receiveShadow = true;
  lobbyInteriorGroup.add(lobbyBackWall);

  const pitArchFrame = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(5.6, 4.4, 0.6), -2.2, 2.2, 0.65, 1.0),
    sandstoneMat
  );
  pitArchFrame.position.set(0, 2.2, 40.65);
  lobbyInteriorGroup.add(pitArchFrame);

  const pitDarkGrille = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 3.6, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x18110c })
  );
  pitDarkGrille.position.set(0, 1.9, 40.88);
  lobbyInteriorGroup.add(pitDarkGrille);

  // Monumental South Arena Entrance Pylons & Glowing Aurebesh Marquee at z = 56.8
  for (const sx of [-7.8, 7.8]) {
    const pylon = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(1.1, 1.55, 8.2, 8), -4.1, 4.1, 0.56, 1.05),
      sandstoneMat
    );
    pylon.position.set(sx, 4.1, 56.9);
    pylon.castShadow = true;
    group.add(pylon);
    circles.push({ x: sx, z: 56.9, r: 1.4 });
  }
  const entryMarquee = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 1.45, 0.35),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.12,
    })
  );
  entryMarquee.position.set(0, 6.2, 57.1);
  group.add(entryMarquee);

  const lobbyLight = new THREE.PointLight(0xffb866, 18, 22, 1.5);
  lobbyLight.position.set(0, 6.1, 49.0);
  lobbyInteriorGroup.add(lobbyLight);

  // Sleek Low-Profile Safety Cable Guardrail at Front Concourse Overlook (y = 7.6, z = 36.05)
  const railCurb = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(50, 0.24, 0.42), -0.12, 0.12, 0.72, 1.0),
    sandstoneMat
  );
  railCurb.position.set(0, 7.72, 36.05);
  group.add(railCurb);
  for (let px = -24; px <= 24; px += 4) {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.62, 6), metalMat);
    stanchion.position.set(px, 8.02, 36.05);
    group.add(stanchion);
  }
  const safetyCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 48.5, 6), metalMat);
  safetyCable.rotation.z = Math.PI / 2;
  safetyCable.position.set(0, 8.26, 36.05);
  group.add(safetyCable);

  const terraceBackRail = buildBalustradeRun(50.0, tex, 0xd8be96);
  terraceBackRail.position.set(0, 7.72, 56.2);
  group.add(terraceBackRail);

  // Elevated Stepped Bleacher Viewing Risers (West, Center -> y = 9.0) + High Hutt VIP Box (y = 9.8)
  for (const bx of [-15.5, -7.2]) {
    const riserDeck = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(5.4, 1.4, 2.4), -0.7, 0.7, 0.68, 1.04),
      sandstoneMat
    );
    riserDeck.position.set(bx, 8.3, 37.4);
    riserDeck.receiveShadow = true;
    group.add(riserDeck);

    const bCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.2, 6), metalMat);
    bCable.rotation.z = Math.PI / 2;
    bCable.position.set(bx, 9.52, 36.25);
    group.add(bCable);
    for (const sx of [-2.4, 0, 2.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.56, 6), metalMat);
      post.position.set(bx + sx, 9.26, 36.25);
      group.add(post);
    }
  }

  // Hutt VIP Sky-Box Raised Platform (y = 9.8) + Canopy lifted cleanly above sightline
  const vipDeck = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(5.6, 2.2, 2.6), -1.1, 1.1, 0.68, 1.05),
    sandstoneMat
  );
  vipDeck.position.set(5.5, 8.7, 37.5);
  group.add(vipDeck);

  const vipCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.4, 6), metalMat);
  vipCable.rotation.z = Math.PI / 2;
  vipCable.position.set(5.5, 10.32, 36.25);
  group.add(vipCable);

  const vipCanopy = buildStreetCanopy(6.2, 3.8, tex, 0xd97706);
  vipCanopy.position.set(5.5, 13.7, 37.8);
  group.add(vipCanopy);

  // Sky-Rim Crest Observation Box (Very Top of Arena, y = 18.2, widened for dual seats & podiums)
  const rimBoxDeck = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(5.4, 3.0, 3.4), -1.5, 1.5, 0.62, 1.05),
    sandstoneMat
  );
  rimBoxDeck.position.set(-34.5, 16.7, 41.8);
  rimBoxDeck.rotation.y = 0.28;
  group.add(rimBoxDeck);
  const rimCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  rimCable.rotation.z = Math.PI / 2;
  rimCable.position.set(-34.92, 18.75, 40.25);
  rimCable.rotation.y = 0.28;
  group.add(rimCable);

  // East Wing Terrace Balcony Box (Upper Wing, y = 13.2, widened for dual seats & podiums)
  const eastBoxDeck = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(5.4, 2.2, 3.2), -1.1, 1.1, 0.62, 1.05),
    sandstoneMat
  );
  eastBoxDeck.position.set(35.0, 12.1, 40.2);
  eastBoxDeck.rotation.y = -0.26;
  group.add(eastBoxDeck);
  const eastCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  eastCable.rotation.z = Math.PI / 2;
  eastCable.position.set(34.6, 13.74, 38.7);
  eastCable.rotation.y = -0.26;
  group.add(eastCable);

  // Front Row Trackside Pit-Rail Deck (y = 1.5, widened for dual seats & podiums)
  const frontRowDeck = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(5.4, 1.5, 2.6), -0.75, 0.75, 0.62, 1.04),
    sandstoneMat
  );
  frontRowDeck.position.set(6.0, 0.75, 24.0);
  frontRowDeck.receiveShadow = true;
  group.add(frontRowDeck);
  const frontRowCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 5.1, 6), metalMat);
  frontRowCable.rotation.z = Math.PI / 2;
  frontRowCable.position.set(6.0, 2.02, 22.8);
  group.add(frontRowCable);

  // Dual-Seat Luxury Spectator Booths across all 6 tiers (2 side-by-side non-overlapping seats!)
  const seatCushionMat = new THREE.MeshPhongMaterial({ color: 0x7c2d12, shininess: 22 });
  const seatFrameMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x3b3f46,
    shininess: 44,
  });
  const seatAccentAmber = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const seatAccentCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const seatAccentOrange = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  MOS_ESPA_SEATS.forEach((s) => {
    const booth = new THREE.Group();
    booth.position.set(s.x, s.y, s.z);
    booth.rotation.y = s.lookYaw;
    group.add(booth);

    // Wide structural bench plinth supporting both seats + center divider
    const totalW = SEAT_SLOT_SPACING + 1.15;
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.24, 0.88), seatFrameMat);
    basePlinth.position.set(0, 0.12, 0.08);
    booth.add(basePlinth);

    // Center dividing armrest console between Seat 1 and Seat 2
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.72), seatFrameMat);
    divider.position.set(0, 0.42, 0.1);
    booth.add(divider);

    const accentMat =
      s.id === 'seat_top_rim' || s.id === 'seat_vip_box'
        ? seatAccentAmber
        : s.id === 'seat_front_row'
        ? seatAccentOrange
        : seatAccentCyan;

    // Two distinct contoured bucket seats aligned with getSeatSlotTransform(s, 0/1)
    ([0, 1] as const).forEach((slotIdx) => {
      const tf = getSeatSlotTransform(s, slotIdx);
      const localX = slotIdx === 0 ? -SEAT_SLOT_SPACING * 0.5 : SEAT_SLOT_SPACING * 0.5;
      void tf;

      const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.64), seatCushionMat);
      seatPan.position.set(localX, 0.31, 0.02);
      booth.add(seatPan);

      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.14), seatCushionMat);
      seatBack.position.set(localX, 0.64, 0.32);
      seatBack.rotation.x = -0.14;
      booth.add(seatBack);

      // Subtle glowing seat-edge rim strip so both seat positions read clearly
      const slotGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.04, 0.06),
        slotIdx === 0 ? accentMat : seatAccentCyan
      );
      slotGlow.position.set(localX, 0.96, 0.36);
      booth.add(slotGlow);
    });
  });

  // Ground-Floor Podrace Bookie / Betting Terminal Kiosk inside Arena Lobby Left (-4.6, 0, 49.5)
  const bookieGroup = new THREE.Group();
  bookieGroup.position.set(-4.6, 0, 49.5);
  bookieGroup.rotation.y = 0.28;
  lobbyInteriorGroup.add(bookieGroup);

  const boothCounter = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(3.8, 1.25, 2.0), -0.62, 0.62, 0.58, 1.02),
    sandstoneMat
  );
  boothCounter.position.y = 0.62;
  boothCounter.castShadow = true;
  bookieGroup.add(boothCounter);

  const oddsBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.35, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
    })
  );
  oddsBoard.position.set(0, 3.05, -0.45);
  bookieGroup.add(oddsBoard);

  const bookieCanopy = buildStreetCanopy(4.4, 3.0, tex, 0xb45309);
  bookieCanopy.position.set(0, 3.9, 0);
  bookieGroup.add(bookieCanopy);

  const bookieNpc = buildCitizenNPC(tex, 'noble_teal');
  bookieNpc.group.position.set(0, 0, -0.05);
  bookieGroup.add(bookieNpc.group);

  const bookieLight = new THREE.PointLight(0x38bdf8, 11, 14, 1.6);
  bookieLight.position.set(0, 2.6, 0.8);
  bookieGroup.add(bookieLight);
  circles.push({ x: -4.6, z: 49.5, r: 2.15 });

  // Single Ground-Floor Arena Seat Ticket Vendor Booth inside Arena Lobby Right (+4.6, 0, 49.5)
  const ticketGroup = new THREE.Group();
  ticketGroup.position.set(4.6, 0, 49.5);
  ticketGroup.rotation.y = -0.28;
  lobbyInteriorGroup.add(ticketGroup);

  const ticketCounter = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(3.8, 1.25, 2.0), -0.62, 0.62, 0.58, 1.02),
    sandstoneMat
  );
  ticketCounter.position.y = 0.62;
  ticketCounter.castShadow = true;
  ticketGroup.add(ticketCounter);

  const ticketSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.35, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
    })
  );
  ticketSign.position.set(0, 3.05, -0.45);
  ticketGroup.add(ticketSign);

  const ticketCanopy = buildStreetCanopy(4.4, 3.0, tex, 0xd97706);
  ticketCanopy.position.set(0, 3.9, 0);
  ticketGroup.add(ticketCanopy);

  const ticketNpc = buildCitizenNPC(tex, 'lady_teal');
  ticketNpc.group.position.set(0, 0, -0.05);
  ticketGroup.add(ticketNpc.group);

  const ticketLight = new THREE.PointLight(0xfbbf24, 12, 14, 1.6);
  ticketLight.position.set(0, 2.6, 0.8);
  ticketGroup.add(ticketLight);
  circles.push({ x: 4.6, z: 49.5, r: 2.15 });

  // Ground-Floor Mos Espa City District Buildings flanking the Plaza Boulevard (clean open center sightline!)
  [
    { x: -20.0, z: 66.5, w: 12, h: 6.8, d: 11, yaw: 0, domes: 2, banners: true },
    { x: -19.5, z: 81.5, w: 11, h: 5.5, d: 10, yaw: 0, domes: 1, banners: false },
    { x: 20.0, z: 66.5, w: 12, h: 7.2, d: 11, yaw: Math.PI, domes: 2, banners: true },
    { x: 19.5, z: 81.5, w: 11, h: 5.6, d: 10, yaw: Math.PI, domes: 1, banners: false },
  ].forEach((b) => {
    const bldg = buildArcadeBuilding(b.w, b.h, b.d, tex, {
      domeCount: b.domes,
      hasBanners: b.banners,
    });
    bldg.position.set(b.x, 0, b.z);
    bldg.rotation.y = b.yaw;
    group.add(bldg);
    boxes.push({
      minX: b.x - b.w * 0.52,
      maxX: b.x + b.w * 0.52,
      minZ: b.z - b.d * 0.52,
      maxZ: b.z + b.d * 0.52,
    });
  });

  // City Plaza Market Vendor Stalls + Overhead Desert Tarps + Palms + Street Lamps (y = 0)
  [
    { x: -10.8, z: 66.5, yaw: Math.PI * 0.48, col: 0xa64b2a },
    { x: -10.8, z: 79.0, yaw: Math.PI * 0.48, col: 0x3b635c },
    { x: 10.8, z: 64.0, yaw: -Math.PI * 0.48, col: 0xc27d38 },
  ].forEach((st) => {
    const stall = buildMarketStall(tex, st.col);
    stall.position.set(st.x, 0, st.z);
    stall.rotation.y = st.yaw;
    group.add(stall);
    circles.push({ x: st.x, z: st.z, r: 1.55 });
  });

  const leftAlleyCanopy = buildStreetCanopy(5.0, 9.0, tex, 0xd4a36a);
  leftAlleyCanopy.position.set(-11.2, 4.4, 72.5);
  group.add(leftAlleyCanopy);

  for (const [px, pz, sc] of [
    [-11.8, 60.5, 0.92],
    [11.8, 59.5, 0.95],
    [-11.5, 85.0, 0.88],
  ] as [number, number, number][]) {
    const palm = buildFoliageTree(sc, tex);
    palm.position.set(px, 0, pz);
    group.add(palm);
    circles.push({ x: px, z: pz, r: 0.7 });
  }

  [
    [-8.5, 0, 59.5],
    [8.5, 0, 59.5],
    [-8.5, 0, 72.5],
    [8.5, 0, 70.0],
    [-7.5, 0, 86.0],
    [7.5, 0, 86.0],
    [-3.2, 0, 44.0],
    [3.2, 0, 44.0],
  ].forEach(([lx, ly, lz]) => {
    const lamp = buildOrnateStreetlamp(tex);
    lamp.position.set(lx, ly, lz);
    if (lz < 56) lobbyInteriorGroup.add(lamp);
    else group.add(lamp);
    circles.push({ x: lx, z: lz, r: 0.45 });
  });

  // Mos Espa City Ground-Floor Speeder Taxi Stand at (10.5, 0, 75.5)
  const arenaTaxi = buildTaxiStand(tex, { withArchway: false, beaconHex: 0x38bdf8 });
  arenaTaxi.position.set(10.5, 0, 75.5);
  arenaTaxi.rotation.y = -Math.PI * 0.65;
  group.add(arenaTaxi);
  circles.push({ x: 10.5, z: 75.5, r: 2.7 });

  // Jundland Wastes Canyon Return Gate at South End of Mos Espa Plaza (0, 0, 89.5)
  const wastesGate = buildMosEisleyGateArch(tex, { omitWalls: true });
  wastesGate.position.set(0, 0, 89.5);
  group.add(wastesGate);
  boxes.push({ minX: -26.0, maxX: -3.9, minZ: 88.4, maxZ: 90.8 });
  boxes.push({ minX: 3.9, maxX: 26.0, minZ: 88.4, maxZ: 90.8 });

  const southBorderLeft = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(20.0, 3.6, 1.4), -1.8, 1.8, 0.6, 1.03),
    sandstoneMat
  );
  southBorderLeft.position.set(-14.2, 1.8, 89.5);
  group.add(southBorderLeft);
  const southBorderRight = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(20.0, 3.6, 1.4), -1.8, 1.8, 0.6, 1.03),
    sandstoneMat
  );
  southBorderRight.position.set(14.2, 1.8, 89.5);
  group.add(southBorderRight);

  const gateBanner = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.9, 0.2),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignAmber,
      emissiveMap: tex.aurebeshSignAmber,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
    })
  );
  gateBanner.position.set(0, 4.9, 88.3);
  group.add(gateBanner);

  // Mos Espa City & Arena Lobby Citizens strolling on Ground Floor (y = 0)
  [
    { variant: 'lady_teal' as const, x: -5.5, z: 68.0, yaw: 0.2, patrol: 1.4, inLobby: false },
    { variant: 'lady_olive' as const, x: 4.8, z: 63.5, yaw: -0.4, patrol: 1.1, inLobby: false },
    { variant: 'merchant_sand' as const, x: -3.5, z: 79.0, yaw: 0.5, patrol: 1.3, inLobby: false },
    { variant: 'noble_teal' as const, x: 0.0, z: 45.0, yaw: 0.0, patrol: 1.2, inLobby: true },
  ].forEach((p, idx) => {
    const c = buildCitizenNPC(tex, p.variant);
    c.group.position.set(p.x, 0, p.z);
    c.group.rotation.y = p.yaw;
    if (p.inLobby) lobbyInteriorGroup.add(c.group);
    else group.add(c.group);
    citizens.push({
      ...c,
      homeX: p.x,
      homeZ: p.z,
      patrolRadius: p.patrol,
      angle: idx * 1.6,
      speed: p.patrol > 0 ? 0.5 : 0,
      hasParasol: p.variant === 'lady_olive',
    });
  });

  // --------------------------------------------------------------------------
  // MASSIVE REFERENCE-DRIVEN GRANDSTAND TIERS + CLIFF SPIRES + DOMED TOWERS
  // --------------------------------------------------------------------------
  const crowdMatrices: THREE.Matrix4[] = [];
  const crowdColors: THREE.Color[] = [];

  // 1. Lower South Grandstand Slope (z = 24.4..35.6, cleanly 2.5m+ behind track curb & flush below y=7.6!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 54,
        depth: 11.2,
        rise: 6.7,
        pos: new THREE.Vector3(0, 0, 30.0),
        rotY: 0,
        crowdDensity: 1.55,
        omitRimWall: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 2. Flanking South-West & South-East High Grandstand Wings (cleanly outside Lower South & track!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 28,
        depth: 18,
        rise: 16.5,
        pos: new THREE.Vector3(-46, 0, 38),
        rotY: 0.26,
        crowdDensity: 1.6,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 28,
        depth: 18,
        rise: 16.5,
        pos: new THREE.Vector3(46, 0, 38),
        rotY: -0.26,
        crowdDensity: 1.6,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 3. Towering Opposite North Cliff-Carved Grandstand Sections (facing South toward player seats!)
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 44,
        depth: 22,
        rise: 19.5,
        pos: new THREE.Vector3(-35, 0, -10),
        rotY: Math.PI,
        crowdDensity: 1.55,
        addLoges: true,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 44,
        depth: 22,
        rise: 19.5,
        pos: new THREE.Vector3(23, 0, -10),
        rotY: Math.PI,
        crowdDensity: 1.55,
        addLoges: true,
        addCanopy: true,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );
  group.add(
    buildSlopedGrandstandSection(
      {
        width: 24,
        depth: 18,
        rise: 17.5,
        pos: new THREE.Vector3(66, 0, -23),
        rotY: Math.PI - 0.45,
        crowdDensity: 1.75,
      },
      tex,
      crowdMatrices,
      crowdColors
    )
  );

  // 4. Rocky Sandstone Cliff Spires Cleaving the Grandstands
  const centerCliff = buildCliffSpire(15, 25, 16, tex);
  centerCliff.position.set(-6.5, 0, -12.5);
  group.add(centerCliff);

  const eastCliff = buildCliffSpire(14, 24, 15, tex);
  eastCliff.position.set(49, 0, -11);
  group.add(eastCliff);

  const westCliff = buildCliffSpire(16, 26, 16, tex);
  westCliff.position.set(-68, 0, -13);
  group.add(westCliff);

  for (const sx of [-31.5, 31.5]) {
    const shoulder = buildCliffSpire(9, 9.2, 10, tex);
    shoulder.position.set(sx, 0, 34.0);
    group.add(shoulder);
  }

  // 5. Rounded White/Sandstone Domed VIP & Control Towers seated solidly atop cliff peaks & stadium rim
  [
    { x: -6.5, y: 22.0, z: -13.5, s: 1.15 },
    { x: 0.5, y: 19.0, z: -14.5, s: 0.82 },
    { x: 49.0, y: 21.0, z: -12.0, s: 1.05 },
    { x: -38.0, y: 18.2, z: -20.5, s: 0.92 },
    { x: 24.0, y: 18.2, z: -20.5, s: 0.92 },
    { x: -52.5, y: 15.0, z: 45.5, s: 0.85 },
    { x: 52.5, y: 15.0, z: 45.5, s: 0.85 },
  ].forEach((t) => {
    const tower = buildDomedArenaTower(t.s, tex, 0xe8ddca);
    tower.position.set(t.x, t.y, t.z);
    group.add(tower);
  });

  // 6. Wide Overhead Start/Finish Gantry Bridge spanning main dirt straightaway at (-2, 0, 14.5)
  const startGantry = buildOverheadStartGantry(tex);
  startGantry.position.set(-2, 0, 14.5);
  group.add(startGantry);

  // 7. Single-Draw-Call InstancedMesh Packing ~2,000 Animated-Color Spectators Across All Tiers
  if (crowdMatrices.length > 0) {
    const specGeo = new THREE.CylinderGeometry(0.16, 0.27, 0.92, 5);
    specGeo.translate(0, 0.46, 0);
    const specMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const crowdInst = new THREE.InstancedMesh(specGeo, specMat, crowdMatrices.length);
    crowdMatrices.forEach((mat, i) => {
      crowdInst.setMatrixAt(i, mat);
      crowdInst.setColorAt(i, crowdColors[i]);
    });
    crowdInst.instanceMatrix.needsUpdate = true;
    if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
    group.add(crowdInst);
  }

  // --------------------------------------------------------------------------
  // BOONTA EVE CLASSIC CANYON LANDMARKS (Episode I: Mushroom Mesa, Arch Canyon,
  // Beggar's Canyon, Service Ramp, Ben's Mesa & Towering Stratified Mountain Walls)
  // --------------------------------------------------------------------------
  const canyonRockMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xb67646,
    shininess: 8,
    vertexColors: true,
  });
  const canyonCapMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xd09a64,
    shininess: 10,
    vertexColors: true,
  });

  // Helper: Iconic Mushroom Mesa bulbous rock pillar (narrow eroded column + wide overhanging cap)
  const buildMushroomPillar = (height: number, capRadius: number) => {
    const m = new THREE.Group();
    const stalk = new THREE.Mesh(
      bakeVerticalAO(
        new THREE.CylinderGeometry(capRadius * 0.36, capRadius * 0.56, height * 0.72, 8),
        -height * 0.36,
        height * 0.36,
        0.48,
        0.96
      ),
      canyonRockMat
    );
    stalk.position.y = height * 0.36;
    stalk.castShadow = true;
    stalk.receiveShadow = true;
    m.add(stalk);

    const cap = new THREE.Mesh(
      bakeVerticalAO(
        new THREE.CylinderGeometry(capRadius * 0.88, capRadius * 1.12, height * 0.28, 9),
        -height * 0.14,
        height * 0.14,
        0.66,
        1.08
      ),
      canyonCapMat
    );
    cap.position.y = height * 0.78;
    cap.scale.set(1.06, 0.85, 0.94);
    cap.castShadow = true;
    cap.receiveShadow = true;
    m.add(cap);

    const crown = new THREE.Mesh(
      bakeVerticalAO(new THREE.DodecahedronGeometry(capRadius * 0.72, 0), -capRadius * 0.72, capRadius * 0.72, 0.72, 1.06),
      canyonCapMat
    );
    crown.scale.set(1.2, 0.42, 1.1);
    crown.position.y = height * 0.92;
    m.add(crown);
    return m;
  };

  // Helper: Multi-tiered Jagged Canyon Mountain Peak with red-ochre strata
  const buildMountainPeak = (sx: number, sy: number, sz: number) => {
    const p = new THREE.Group();
    const tiers: [number, number, number, number][] = [
      [1.0, 0.34, 0.17, 0.78],
      [0.78, 0.32, 0.46, 0.62],
      [0.54, 0.28, 0.72, 0.46],
      [0.32, 0.24, 0.9, 0.28],
    ];
    tiers.forEach(([rScale, hFrac, yFrac, topScale], idx) => {
      const geo = bakeVerticalAO(
        new THREE.CylinderGeometry(sx * topScale * 0.78, sx * rScale, sy * hFrac, 7),
        -sy * hFrac * 0.5,
        sy * hFrac * 0.5,
        0.52 + idx * 0.08,
        1.06
      );
      const tier = new THREE.Mesh(geo, idx % 2 === 0 ? canyonRockMat : canyonCapMat);
      tier.position.set(idx % 2 === 0 ? 0 : sx * 0.07, sy * yFrac, idx % 2 === 0 ? 0 : -sz * 0.05);
      tier.scale.set(1, 1, sz / sx);
      tier.rotation.y = idx * 0.65;
      tier.castShadow = false;
      tier.receiveShadow = true;
      p.add(tier);
    });
    return p;
  };

  // 1. Arch Canyon & Natural Sandstone Bridges spanning cleanly perpendicular to the track
  [
    { t: 0.205, span: 28, h: 24 }, // Diablo Cut Arch
    { t: 0.255, span: 29, h: 26 }, // Arch Canyon North Bridge
    { t: 0.315, span: 27, h: 23 }, // Arch Canyon Twin Span
    { t: 0.37, span: 27, h: 24 },  // Beggar's Canyon Gorge Arch
    { t: 0.625, span: 29, h: 24 }, // Canyon Dune Turn Entry Arch
    { t: 0.78, span: 28, h: 22 },  // Jett's Chute Canyon Arch
  ].forEach((a) => {
    const pt = trackCurve.getPointAt(a.t);
    const tan = trackCurve.getTangentAt(a.t).normalize();
    const arch = buildRockArch(a.span, a.h, tex);
    arch.position.set(pt.x, 0, pt.z);
    arch.rotation.y = Math.atan2(tan.x, tan.z);
    group.add(arch);
  });

  // 2. Anakin's famous Episode I Service Ramp cliff shelf branching off Arch Canyon (t ≈ 0.275)
  {
    const pt = trackCurve.getPointAt(0.275);
    const tan = trackCurve.getTangentAt(0.275).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    const ramp = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(5.2, 1.4, 24.0), -0.7, 0.7, 0.6, 1.05),
      canyonCapMat
    );
    ramp.position.set(pt.x + rVec.x * 11.5, 4.2, pt.z + rVec.z * 11.5);
    ramp.rotation.y = Math.atan2(tan.x, tan.z);
    ramp.rotation.x = -0.34;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    group.add(ramp);
  }

  // Helper: ensure canyon rock pillars/spires never clip into Mos Espa promenade, grandstands, or south outer plaza
  const isInsidePromenadeKeepout = (px: number, pz: number, radiusPad: number) =>
    Math.abs(px) < 86 + radiusPad && pz > -24 - radiusPad && pz < 130 + radiusPad;

  // 3. Mushroom Mesa rock pillars flanking Turn 1 / Mushroom Mesa sector (t ≈ 0.08..0.16)
  [
    { t: 0.075, side: -1, dist: 19, h: 22, r: 7.2 },
    { t: 0.095, side: 1, dist: 21, h: 28, r: 8.8 },
    { t: 0.115, side: -1, dist: 20, h: 25, r: 7.6 },
    { t: 0.132, side: 1, dist: 23, h: 32, r: 9.4 },
    { t: 0.148, side: -1, dist: 24, h: 27, r: 8.1 },
    { t: 0.165, side: 1, dist: 22, h: 24, r: 7.4 },
    { t: 0.905, side: -1, dist: 22, h: 26, r: 7.8 },
  ].forEach((mp) => {
    const pt = trackCurve.getPointAt(mp.t);
    const tan = trackCurve.getTangentAt(mp.t).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    const wx = pt.x + rVec.x * mp.side * mp.dist;
    const wz = pt.z + rVec.z * mp.side * mp.dist;
    if (isInsidePromenadeKeepout(wx, wz, mp.r + 4)) return;
    const pillar = buildMushroomPillar(mp.h, mp.r);
    pillar.position.set(wx, -0.5, wz);
    group.add(pillar);
  });

  // 4. Steep Canyon Cliff Spires hugging both sides of Beggar's Canyon, Jett's Chute, & Coil
  const canyonWallTs = [
    0.18, 0.22, 0.28, 0.34, 0.39, 0.43, 0.47, 0.61, 0.65, 0.70, 0.74, 0.79, 0.83, 0.92,
  ];
  canyonWallTs.forEach((ct, idx) => {
    const pt = trackCurve.getPointAt(ct);
    const tan = trackCurve.getTangentAt(ct).normalize();
    const rVec = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
    for (const side of [-1, 1] as const) {
      // Leave extra width on inner bend of Canyon Dune Turn for Tusken cliff ledges
      const extraDist = ct > 0.63 && ct < 0.72 ? 29 : 21 + ((idx + (side > 0 ? 1 : 0)) % 3) * 4.5;
      const sx = 12 + ((idx * 3) % 6);
      const sy = 28 + ((idx * 7 + (side > 0 ? 5 : 0)) % 24);
      const sz = 14 + ((idx * 5) % 8);
      const wx = pt.x + rVec.x * side * extraDist;
      const wz = pt.z + rVec.z * side * extraDist;
      if (isInsidePromenadeKeepout(wx, wz, Math.max(sx, sz) + 4)) continue;
      const peak = buildMountainPeak(sx, sy, sz);
      peak.position.set(wx, -1.0, wz);
      group.add(peak);
    }
  });

  // 5. Iconic Monumental Ben's Mesa massif & Distant Mountain Amphitheater Range
  [
    // Central Ben's Mesa towering canyon core
    { x: 18, z: -175, sx: 64, sy: 76, sz: 56 },
    { x: -38, z: -162, sx: 44, sy: 62, sz: 38 },
    { x: 74, z: -186, sx: 48, sy: 66, sz: 42 },
    { x: 14, z: -242, sx: 42, sy: 58, sz: 38 },
    // East / North / West outer towering canyon mountain backdrop
    { x: 312, z: -120, sx: 54, sy: 84, sz: 62 },
    { x: 324, z: -248, sx: 58, sy: 88, sz: 56 },
    { x: 245, z: -388, sx: 62, sy: 82, sz: 52 },
    { x: 118, z: -458, sx: 70, sy: 92, sz: 48 },
    { x: -32, z: -472, sx: 72, sy: 96, sz: 50 },
    { x: -175, z: -460, sx: 64, sy: 90, sz: 48 },
    { x: -292, z: -392, sx: 56, sy: 86, sz: 52 },
    { x: -316, z: -245, sx: 58, sy: 88, sz: 64 },
    { x: -298, z: -98, sx: 54, sy: 78, sz: 56 },
    { x: -236, z: 22, sx: 44, sy: 56, sz: 42 },
    // Frame the skyline behind the North Grandstands directly visible from every seat!
    { x: -112, z: -88, sx: 38, sy: 54, sz: 34 },
    { x: 128, z: -68, sx: 36, sy: 52, sz: 32 },
  ].forEach((m) => {
    const peak = m.sy > 60 ? buildMountainPeak(m.sx, m.sy, m.sz) : buildMesaButte(m.sx, m.sy, m.sz, tex);
    peak.position.set(m.x, -1.0, m.z);
    group.add(peak);
  });

  // Metal girder stadium floodlights flanking concourse overlook
  for (const fx of [-28.5, 28.5]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11.5, 0.65), metalMat);
    tower.position.set(fx, 5.75, 35.2);
    group.add(tower);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 0.4), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
    bulb.position.set(fx, 11.4, 34.8);
    group.add(bulb);
  }

  return { group, lobbyInteriorGroup, circles, boxes, citizens };
}
