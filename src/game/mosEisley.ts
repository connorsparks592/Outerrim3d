import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';
import {
  buildArcadeBuilding,
  buildDockingBayRing,
  buildFoliageTree,
  buildGonkDroid,
  buildMarketStall,
  buildOrnateStreetlamp,
  buildSpeederModel,
  buildStreetCanopy,
  buildVaporator,
} from './architecture';
import { buildCitizenNPC, createStarWarsCharacter, type CitizenActor } from './actors';
import type { BoxCollider, CircleCollider } from './wastesAndArena';

/**
 * Iconic YT-1300 Corellian Light Freighter (inspired by Docking Bay 94).
 */
function buildYT1300Freighter(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    specularMap: tex.metalPlatingSpecular,
    color: 0xd8d2c6,
    shininess: 36,
    specular: 0x9fa6ad,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0x9b5a36,
    shininess: 24,
  });
  const darkMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x3b4047,
    shininess: 48,
  });
  const glowBlue = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

  // Main saucer fuselage
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 1.35, 18), hullMat);
  saucer.position.y = 1.95;
  saucer.castShadow = true;
  saucer.receiveShadow = true;
  g.add(saucer);

  // Subtle dorsal bevel cap
  const domeTop = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 5.4, 0.55, 18), hullMat);
  domeTop.position.y = 2.82;
  domeTop.castShadow = true;
  g.add(domeTop);

  // Hull weathering bands & engine vents
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.25, 10), darkMat);
    vent.position.set(Math.sin(a) * 3.1, 3.06, Math.cos(a) * 3.1);
    g.add(vent);
  }

  // Forward twin notched mandibles (pointing toward +Z)
  for (const sx of [-1, 1]) {
    const mandible = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.95, 5.1), hullMat);
    mandible.position.set(sx * 2.05, 1.9, 5.4);
    mandible.rotation.y = -sx * 0.14;
    mandible.castShadow = true;
    g.add(mandible);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.98, 4.2), trimMat);
    stripe.position.set(sx * 2.25, 1.92, 5.15);
    stripe.rotation.y = -sx * 0.14;
    g.add(stripe);
  }

  // Offset starboard cockpit tube & conical canopy
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 3.6, 10), hullMat);
  tube.rotation.z = Math.PI / 2;
  tube.rotation.y = 0.24;
  tube.position.set(4.9, 2.0, 2.2);
  g.add(tube);

  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.9, 2.6, 10), hullMat);
  pod.rotation.x = Math.PI / 2;
  pod.position.set(6.55, 2.0, 3.2);
  pod.castShadow = true;
  g.add(pod);

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.72, 1.3, 10),
    new THREE.MeshPhongMaterial({ color: 0x1a2029, specular: 0x94a3b8, shininess: 90 })
  );
  canopy.rotation.x = Math.PI / 2;
  canopy.position.set(6.55, 2.0, 5.05);
  g.add(canopy);

  // Dorsal quad laser turret & circular sensor dish
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.45, 10), darkMat);
  turret.position.set(0, 3.25, 0.2);
  g.add(turret);

  const dishPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.1, 8), darkMat);
  dishPost.position.set(-2.2, 3.45, 1.8);
  g.add(dishPost);

  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.35, 0.28, 12), hullMat);
  dish.position.set(-2.2, 4.05, 1.9);
  dish.rotation.x = Math.PI * 0.28;
  dish.rotation.z = -0.18;
  g.add(dish);

  // Aft sublight drive glow bar (-Z)
  const engineBar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.56, 0.32), glowBlue);
  engineBar.position.set(0, 1.95, -5.68);
  g.add(engineBar);

  // Five heavy landing struts + lowered starboard boarding ramp
  [
    [-3.1, 2.2],
    [3.1, 2.2],
    [-3.4, -2.6],
    [3.4, -2.6],
    [0, -3.5],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.65), darkMat);
    leg.position.set(lx, 0.78, lz);
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 1.05), darkMat);
    foot.position.set(lx, 0.11, lz);
    g.add(foot);
  });

  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 3.6), darkMat);
  ramp.position.set(3.2, 0.72, 4.65);
  ramp.rotation.x = 0.42;
  ramp.rotation.y = 0.22;
  g.add(ramp);

  return g;
}

/**
 * Towering Mos Eisley Starport Central Control Tower with spinning radar dishes.
 */
function buildControlTower(tex: TextureLibrary): { group: THREE.Group; radarDish: THREE.Group } {
  const group = new THREE.Group();
  const plasterMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xe3d0af,
    shininess: 14,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x525b66,
    shininess: 48,
  });

  const base = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(4.6, 5.6, 9.0, 12), -4.5, 4.5, 0.56, 1.03),
    plasterMat
  );
  base.position.y = 4.5;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const shaft = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(2.8, 3.6, 12.0, 12), -6.0, 6.0, 0.62, 1.04),
    plasterMat
  );
  shaft.position.y = 14.2;
  shaft.castShadow = true;
  group.add(shaft);

  const pod = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(4.8, 3.3, 3.4, 14), -1.7, 1.7, 0.72, 1.05),
    plasterMat
  );
  pod.position.y = 20.6;
  pod.castShadow = true;
  group.add(pod);

  const obsWin = new THREE.Mesh(
    new THREE.CylinderGeometry(4.92, 4.6, 0.85, 14),
    new THREE.MeshBasicMaterial({ color: 0x1a1d22 })
  );
  obsWin.position.y = 20.9;
  group.add(obsWin);

  const glowBand = new THREE.Mesh(
    new THREE.CylinderGeometry(4.95, 4.95, 0.16, 14),
    new THREE.MeshBasicMaterial({ color: 0xfcd34d })
  );
  glowBand.position.y = 20.2;
  group.add(glowBand);

  const dome = new THREE.Mesh(
    bakeVerticalAO(new THREE.SphereGeometry(4.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 4.4, 0.75, 1.05),
    plasterMat
  );
  dome.position.y = 22.1;
  group.add(dome);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 5.2, 8), metalMat);
  spire.position.y = 27.6;
  group.add(spire);

  const radarDish = new THREE.Group();
  radarDish.position.y = 26.8;
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.18), metalMat);
    arm.position.x = sx * 1.3;
    radarDish.add(arm);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.35, 0.35, 10), metalMat);
    dish.position.set(sx * 2.55, 0.25, 0);
    dish.rotation.z = sx * Math.PI * 0.4;
    radarDish.add(dish);
  }
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff5a36 })
  );
  beacon.position.y = 3.55;
  radarDish.add(beacon);
  group.add(radarDish);

  return { group, radarDish };
}

/**
 * Iconic white-armored Imperial Stormtrooper guard standing watch at the Garrison Checkpoint.
 */
function buildStormtrooper(tex: TextureLibrary): THREE.Group {
  return createStarWarsCharacter(
    {
      archetype: 'stormtrooper',
      primaryColor: 0xeaf0f5,
      secondaryColor: 0x1e2228,
      accentColor: 0x222933,
      clothColor: 0x1e2228,
      visorColor: 0x0b0f14,
      visorStyle: 't_visor',
      rimTint: 0x2a3038,
      hasHolsters: true,
      shoulderDecal: true,
      weapon: 'e11_blaster',
    },
    tex
  ).group;
}

/**
 * Hooded Jawa scrap trader with glowing amber eyes & leather bandoliers.
 */
function buildJawaTrader(tex: TextureLibrary): THREE.Group {
  return createStarWarsCharacter(
    {
      archetype: 'jawa',
      primaryColor: 0x5c3a21,
      secondaryColor: 0x3b2616,
      accentColor: 0x9c6e42,
      clothColor: 0x5c3a21,
      visorColor: 0xffd166,
      weapon: 'ion_blaster',
    },
    tex
  ).group;
}

/**
 * Colossal Jawa Sandcrawler parked at the Mos Eisley West Scrapyard.
 */
function buildSandcrawler(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const rustMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x6f4328,
    shininess: 18,
  });
  const treadMat = new THREE.MeshPhongMaterial({ color: 0x2c2623, shininess: 12 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  // Massive trapezoidal hull (angled upward toward front +Z)
  const hull = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(8.8, 9.2, 18.5), -4.6, 4.6, 0.56, 1.04),
    rustMat
  );
  hull.position.set(0, 6.2, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  const prow = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(8.2, 7.6, 5.2), -3.8, 3.8, 0.62, 1.04),
    rustMat
  );
  prow.position.set(0, 6.8, 9.8);
  prow.rotation.x = -0.32;
  g.add(prow);

  // Armored twin tread blocks
  for (const sx of [-3.3, 3.3]) {
    for (const sz of [-5.2, 5.2]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 6.8), treadMat);
      tread.position.set(sx, 1.5, sz);
      tread.castShadow = true;
      g.add(tread);
    }
  }

  // Glowing amber cockpit viewport slit
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.65, 0.4), winMat);
  bridge.position.set(0, 8.6, 11.45);
  bridge.rotation.x = -0.32;
  g.add(bridge);

  // Lowered steel boarding ramp on starboard side (+X)
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.35, 3.6), treadMat);
  ramp.position.set(6.4, 1.25, 2.5);
  ramp.rotation.z = -0.45;
  g.add(ramp);

  return g;
}

/**
 * Iconic tilted Dowager Queen Colony Ship Wreck looming over the South-East dunes.
 */
function buildDowagerQueenWreck(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x86674c,
    shininess: 16,
  });
  const main = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 6.4, 28, 12), hullMat);
  main.position.y = 11.0;
  main.rotation.z = 0.28;
  main.rotation.x = -0.18;
  main.castShadow = true;
  g.add(main);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(10.5, 8.5, 1.6), hullMat);
  fin.position.set(-2.5, 15.5, 2.0);
  fin.rotation.z = 0.35;
  g.add(fin);

  const engine = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 4.2, 10), new THREE.MeshPhongMaterial({ color: 0x3b3532, shininess: 22 }));
  engine.position.set(-3.6, 23.0, -3.5);
  engine.rotation.z = 0.28;
  g.add(engine);

  return g;
}

/**
 * Single source of truth for Mos Eisley orthogonal street corridors.
 * No building, stall, lamp, tree, or wreck is placed inside any corridor.
 */
export interface RoadDef {
  name: string;
  x: number;
  z: number;
  length: number;
  width: number;
  alongZ: boolean;
}

export interface SpokeDef {
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export const MOS_EISLEY_ROADS: RoadDef[] = [
  // North-South Avenues
  { name: 'North Gate Road', x: 0, z: -13.5, length: 21, width: 9.6, alongZ: true },
  { name: 'West Cantina Lane', x: -12.6, z: 22.0, length: 26, width: 5.0, alongZ: true },
  { name: 'East Cantina Lane', x: 12.6, z: 22.0, length: 26, width: 5.0, alongZ: true },
  { name: 'Great South Promenade', x: 0, z: 69.5, length: 69, width: 9.8, alongZ: true },
  { name: 'West Market Street', x: -46, z: 37.5, length: 123, width: 8.2, alongZ: true },
  { name: 'East Starport Road', x: 46, z: 37.5, length: 123, width: 8.2, alongZ: true },

  // East-West Cross Streets (Freighter Row ends cleanly at Docking Bay 95 West gate x=60.4!)
  { name: 'Grand Bazaar Avenue', x: 1, z: 35, length: 174, width: 8.8, alongZ: false },
  { name: 'Freighter Row', x: -12.8, z: 66, length: 146.4, width: 8.8, alongZ: false },
  { name: 'Rim Boulevard', x: 1, z: 92, length: 174, width: 8.0, alongZ: false },
];

// Iconic radial spokes emanating from Grand Fountain Square (0, 66) matching the canonical Mos Eisley map
export const MOS_EISLEY_SPOKES: SpokeDef[] = [
  { name: 'NW Bazaar Spoke', x1: 0, z1: 66, x2: -46, z2: 35, width: 5.4 },
  { name: 'NE Starport Spoke', x1: 0, z1: 66, x2: 46, z2: 35, width: 5.4 },
  { name: 'SW Quarter Spoke', x1: 0, z1: 66, x2: -46, z2: 92, width: 5.4 },
  { name: 'SE Quarter Spoke', x1: 0, z1: 66, x2: 46, z2: 92, width: 5.4 },
];

/**
 * Returns the named Mos Eisley street / district the player is currently walking in.
 */
export function getMosEisleyDistrict(x: number, z: number): string {
  if (z < -24) return 'Northern Dune Sea';
  if (Math.hypot(x - 26, z + 10) < 13.5) return 'Docking Bay 7';
  if (Math.hypot(x - 66, z - 4) < 12.8) return 'Docking Bay 94';
  if (Math.hypot(x - 72, z - 66) < 12.5) return 'Docking Bay 95';
  if (Math.hypot(x - 23.0, z - 20.5) < 11.2) return "Krayt's Luck Plaza";
  if (Math.hypot(x, z - 66) < 14.5) return 'Grand Fountain Square';
  if (z > 87.5) return 'Rim Boulevard · Dome Quarter';
  if (z > 61.5 && z < 70.5 && x < -14) return "Wuher's Spice Souk";
  if (z > 61.5 && z < 70.5 && x > 14 && x < 54) return 'Spaceport Customs Row';
  if (z > 30.5 && z < 39.5) return 'Grand Bazaar Avenue';
  if (x < -54 && z >= 8 && z <= 34) return 'Jawa Sandcrawler Scrapyard';
  if (x > 41.8 && x < 50.2) return 'East Starport Road';
  if (x < -41.8 && x > -50.2) return 'West Market Street';
  if (z > 39.5 && z <= 58 && x >= 5 && x <= 21) return 'Tosche Speeder Garage';
  if (z > 39.5 && z <= 58 && x >= -22 && x <= -5) return 'Imperial Garrison Checkpoint';
  if (z > 42 && z <= 61 && x >= 22 && x <= 41) return 'Control Tower Plaza';
  if (Math.abs(x) <= 5.2 && z >= 39.5) return 'Great South Promenade';
  if (x >= 9.9 && x <= 15.1 && z >= 10 && z <= 31) return 'East Cantina Lane';
  if (x <= -9.9 && x >= -15.1 && z >= 10 && z <= 31) return 'West Cantina Lane';
  return 'Mos Eisley Central Plaza';
}

/**
 * Sleek Twin-Nacelle Outer Rim Courier Ship parked in Docking Bay 95.
 */
function buildCourierShip(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0xcbd5e1,
    shininess: 48,
  });
  const accentMat = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: 0xb45309,
    shininess: 26,
  });
  const darkMat = new THREE.MeshPhongMaterial({ color: 0x334155, shininess: 42 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 9.6), hullMat);
  body.position.y = 1.9;
  body.castShadow = true;
  g.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.8, 4), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.y = Math.PI / 4;
  nose.position.set(0, 1.9, 6.6);
  g.add(nose);

  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 5.2), accentMat);
    wing.position.set(sx * 2.8, 1.75, -1.0);
    g.add(wing);

    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 6.8, 10), darkMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(sx * 3.9, 1.85, -1.4);
    nacelle.castShadow = true;
    g.add(nacelle);

    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 10),
      new THREE.MeshBasicMaterial({ color: 0xfb923c })
    );
    glow.position.set(sx * 3.9, 1.85, -4.85);
    glow.rotation.y = Math.PI;
    g.add(glow);
  }
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 3.4), darkMat);
  ramp.position.set(0, 0.72, -5.8);
  ramp.rotation.x = -0.45;
  g.add(ramp);

  // Grounded durasteel landing gear struts + circular foot pads touching y = 0
  for (const [lx, lz] of [
    [0, 3.6],
    [-2.4, -2.5],
    [2.4, -2.5],
  ]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.45, 6), darkMat);
    strut.position.set(lx, 0.78, lz);
    g.add(strut);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.16, 8), darkMat);
    pad.position.set(lx, 0.08, lz);
    g.add(pad);
  }
  return g;
}

/**
 * Iconic curved sandstone street archway spanning cleanly outside road curbs.
 */
function buildStreetArchBridge(span: number, height: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xd5b78c,
    shininess: 12,
    vertexColors: true,
  });
  const hw = span * 0.5;
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(1.6, height, 2.6), -height * 0.5, height * 0.5, 0.56, 1.03),
      stoneMat
    );
    pier.position.set(sx * hw, height * 0.5, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    g.add(pier);
  }
  const beam = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(span + 1.8, 1.75, 2.7), -0.87, 0.87, 0.72, 1.04),
    stoneMat
  );
  beam.position.set(0, height + 0.65, 0);
  beam.castShadow = true;
  g.add(beam);

  const parapet = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(span + 1.6, 0.65, 0.45), -0.32, 0.32, 0.82, 1.04),
    stoneMat
  );
  parapet.position.set(0, height + 1.75, 1.15);
  g.add(parapet);
  return g;
}

/**
 * Corner watchtower buttress for the outer perimeter adobe city wall.
 */
function buildCornerTower(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xcfad80,
    shininess: 12,
    vertexColors: true,
  });
  const shaft = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(3.2, 3.9, 10.5, 8), -5.25, 5.25, 0.54, 1.03),
    mat
  );
  shaft.position.y = 5.25;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.4, 1.1, 8), mat);
  rim.position.y = 10.8;
  g.add(rim);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mat
  );
  cap.position.y = 11.2;
  g.add(cap);
  return g;
}

/**
 * Stacked Tatooine shipping crates & strapped fuel drums grounded at y = 0.
 */
function buildCargoStack(tex: TextureLibrary, seed = 0): THREE.Group {
  const g = new THREE.Group();
  const colors = [0x9c6e44, 0x5c6670, 0x8d4a2d, 0xb88b52];
  const crateMatA = new THREE.MeshPhongMaterial({
    map: tex.cargoStripe,
    color: colors[seed % colors.length],
    shininess: 20,
  });
  const crateMatB = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: colors[(seed + 1) % colors.length],
    shininess: 28,
  });
  const drumMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: seed % 2 === 0 ? 0x7c3e26 : 0x3b635c,
    shininess: 32,
  });

  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.92, 1.1), crateMatA);
  c1.position.set(-0.45, 0.46, 0);
  c1.castShadow = true;
  c1.receiveShadow = true;
  g.add(c1);

  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.85), crateMatB);
  c2.position.set(-0.48, 1.28, -0.04);
  c2.rotation.y = 0.25;
  c2.castShadow = true;
  g.add(c2);

  for (const [dx, dz, dh] of [
    [0.62, 0.28, 1.02],
    [0.56, -0.42, 0.94],
  ]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.31, dh, 10), drumMat);
    drum.position.set(dx, dh * 0.5, dz);
    drum.castShadow = true;
    g.add(drum);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 10), crateMatB);
    rim.position.set(dx, dh * 0.5, dz);
    g.add(rim);
  }
  return g;
}

/**
 * Carved sandstone Bantha/Dewback watering trough with shimmering moisture water.
 */
function buildWaterTrough(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0xc8aa80,
    shininess: 10,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 1.15), stoneMat);
  base.position.y = 0.36;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.78),
    new THREE.MeshPhongMaterial({
      color: 0x0e7490,
      emissive: 0x083344,
      emissiveIntensity: 0.35,
      shininess: 95,
      specular: 0x67e8f9,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.735;
  g.add(water);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.35, 6), stoneMat);
  post.position.set(-1.55, 0.675, 0);
  post.castShadow = true;
  g.add(post);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.03, 6, 10),
    new THREE.MeshPhongMaterial({ color: 0x52525b, shininess: 40 })
  );
  ring.position.set(-1.55, 1.05, 0.1);
  g.add(ring);
  return g;
}

/**
 * Low sandstone café table with glowing Corellian bottles, mud-brick stools, & shade parasol.
 */
function buildCafeTableSet(tex: TextureLibrary, umbrellaColor = 0xa64b2a): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0xd4b68c,
    shininess: 12,
  });
  const poleMat = new THREE.MeshPhongMaterial({ color: 0x4b3f35, shininess: 22 });

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.68, 8), stoneMat);
  ped.position.y = 0.34;
  ped.castShadow = true;
  g.add(ped);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.9, 0.12, 10), stoneMat);
  top.position.y = 0.72;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Glowing spice bottles/cups on table
  for (const [bx, bz, col] of [
    [-0.25, 0.12, 0x38bdf8],
    [0.18, -0.18, 0xfbbf24],
    [0.22, 0.25, 0xfb7185],
  ]) {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.28, 6),
      new THREE.MeshPhongMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, shininess: 70 })
    );
    bottle.position.set(bx, 0.92, bz);
    g.add(bottle);
  }

  for (const sx of [-1.25, 1.25]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.46, 8), stoneMat);
    stool.position.set(sx, 0.23, 0);
    stool.castShadow = true;
    g.add(stool);
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 6), poleMat);
  pole.position.y = 1.9;
  g.add(pole);
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.55, 0.65, 8),
    new THREE.MeshPhongMaterial({
      map: tex.tarpStriped,
      color: umbrellaColor,
      side: THREE.DoubleSide,
      shininess: 8,
    })
  );
  canopy.position.y = 3.1;
  canopy.castShadow = true;
  g.add(canopy);
  return g;
}

/**
 * Woven Tatooine rug display & terracotta spice amphorae grounded at y = 0.
 */
function buildCarpetDisplay(tex: TextureLibrary, accent = 0x9b3a22): THREE.Group {
  const g = new THREE.Group();
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.05, 1.8),
    new THREE.MeshPhongMaterial({ map: tex.tarpStriped, color: accent, shininess: 6 })
  );
  rug.position.y = 0.025;
  rug.receiveShadow = true;
  g.add(rug);

  const potMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0xb4623a,
    shininess: 18,
  });
  for (const [px, pz, sc] of [
    [-0.78, -0.42, 1.0],
    [-0.32, -0.52, 0.78],
    [0.65, 0.35, 0.9],
  ]) {
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26 * sc, 8, 7), potMat);
    belly.scale.y = 1.25;
    belly.position.set(px, 0.31 * sc, pz);
    belly.castShadow = true;
    g.add(belly);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * sc, 0.14 * sc, 0.24 * sc, 8), potMat);
    neck.position.set(px, 0.65 * sc, pz);
    g.add(neck);
  }

  const bolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 1.35, 8),
    new THREE.MeshPhongMaterial({ map: tex.tarpStriped, color: 0x3b635c, shininess: 8 })
  );
  bolt.rotation.z = Math.PI / 2;
  bolt.position.set(0.55, 0.2, -0.35);
  g.add(bolt);
  return g;
}

/**
 * Corner Bounty / Spaceport Holo-Notice Terminal Kiosk grounded at y = 0.
 */
function buildHoloKiosk(tex: TextureLibrary, glowHex = 0x38bdf8): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0x3b424b,
    shininess: 40,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.24, 8), bodyMat);
  base.position.y = 0.12;
  g.add(base);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.75, 0.32), bodyMat);
  stand.position.y = 1.0;
  stand.castShadow = true;
  g.add(stand);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.92),
    new THREE.MeshPhongMaterial({
      map: tex.holoScreen,
      emissive: glowHex,
      emissiveIntensity: 0.95,
      side: THREE.DoubleSide,
    })
  );
  screen.position.set(0, 1.52, 0.19);
  g.add(screen);
  return g;
}

/**
 * Classic Tatooine R-Series Astromech Droid grounded cleanly on three tread feet.
 */
function buildAstromechDroid(tex: TextureLibrary, accentHex = 0x2563eb): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    color: 0xe2dfd7,
    shininess: 48,
  });
  const accentMat = new THREE.MeshPhongMaterial({ color: accentHex, shininess: 44 });
  const darkMat = new THREE.MeshPhongMaterial({ color: 0x374151, shininess: 42 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 10), whiteMat);
  body.position.y = 0.58;
  body.castShadow = true;
  g.add(body);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    accentMat
  );
  dome.position.y = 0.94;
  g.add(dome);

  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x111827 })
  );
  eye.position.set(0, 1.07, 0.28);
  g.add(eye);

  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.2), whiteMat);
    leg.position.set(sx * 0.36, 0.44, 0);
    leg.castShadow = true;
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.34), darkMat);
    foot.position.set(sx * 0.36, 0.07, 0);
    g.add(foot);
  }
  const centerFoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), darkMat);
  centerFoot.position.set(0, 0.06, 0.22);
  g.add(centerFoot);
  const centerStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 6), whiteMat);
  centerStrut.position.set(0, 0.2, 0.2);
  g.add(centerStrut);
  return g;
}

/**
 * Low wind-blown Tatooine sand drift banked softly against building bases & corners.
 */
function buildSandDrift(w: number, d: number, h: number, tex: TextureLibrary): THREE.Mesh {
  const geo = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5);
  geo.scale(w * 0.5, h, d * 0.5);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhongMaterial({
      map: tex.desertSand,
      color: 0xd9bb8b,
      shininess: 6,
    })
  );
  mesh.receiveShadow = true;
  mesh.position.y = -0.02;
  return mesh;
}

/**
 * Festive weathered desert pennant banner rope strung high between side walls / arches.
 */
function buildPennantString(span: number, colors: number[]): THREE.Group {
  const g = new THREE.Group();
  const ropeMat = new THREE.MeshBasicMaterial({ color: 0x4b3621 });
  const count = Math.max(5, Math.floor(span / 1.1));
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = -span * 0.5 + t * span;
    const sag = -Math.sin(t * Math.PI) * 0.65;
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.58),
      new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide })
    );
    flag.position.set(x, sag - 0.28, 0);
    flag.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
    g.add(flag);
  }
  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const x0 = -span * 0.5 + t0 * span;
    const y0 = -Math.sin(t0 * Math.PI) * 0.65;
    const x1 = -span * 0.5 + t1 * span;
    const y1 = -Math.sin(t1 * Math.PI) * 0.65;
    const link = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), 0.04, 0.04), ropeMat);
    link.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0);
    link.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    g.add(link);
  }
  return g;
}

/**
 * Adds a natural sunlit Tatooine sandstone street with weathered adobe curbs (zero modern painted lines!).
 */
function addRoadSegment(
  parent: THREE.Group,
  def: RoadDef,
  roadMat: THREE.Material,
  curbMat: THREE.Material
) {
  const roadW = def.alongZ ? def.width : def.length;
  const roadD = def.alongZ ? def.length : def.width;
  const road = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.08, roadD), roadMat);
  road.position.set(def.x, 0.022, def.z);
  road.receiveShadow = true;
  parent.add(road);

  // Subtle weathered outer curb stones framing the street organically
  for (const s of [-1, 1]) {
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(def.alongZ ? 0.36 : def.length, 0.11, def.alongZ ? def.length : 0.36),
      curbMat
    );
    curb.position.set(
      def.alongZ ? def.x + s * (def.width * 0.5 + 0.18) : def.x,
      0.055,
      def.alongZ ? def.z : def.z + s * (def.width * 0.5 + 0.18)
    );
    curb.receiveShadow = true;
    parent.add(curb);
  }
}

/**
 * Adds a diagonal radial street spoke connecting Grand Fountain Square to a quadrant intersection.
 */
function addDiagonalSpoke(
  parent: THREE.Group,
  s: SpokeDef,
  roadMat: THREE.Material,
  curbMat: THREE.Material
) {
  const dx = s.x2 - s.x1;
  const dz = s.z2 - s.z1;
  const len = Math.hypot(dx, dz);
  const mx = (s.x1 + s.x2) * 0.5;
  const mz = (s.z1 + s.z2) * 0.5;
  const angle = Math.atan2(dx, dz);

  const g = new THREE.Group();
  g.position.set(mx, 0, mz);
  g.rotation.y = angle;
  parent.add(g);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(s.width, 0.076, len), roadMat);
  slab.position.y = 0.010;
  slab.receiveShadow = true;
  g.add(slab);

  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, len), curbMat);
    curb.position.set(side * (s.width * 0.5 + 0.15), 0.048, 0);
    curb.receiveShadow = true;
    g.add(curb);
  }
}

/**
 * Builds the canonical hub-and-spoke Mos Eisley city expansion with ZERO road overlaps,
 * complete 4-sided crenellated perimeter walls + corner watchtowers, clear sightlines,
 * Docking Bay 94 & 95, Krayt's Luck Casino, Control Tower, Imperial Garrison,
 * Tosche Speeder Garage, Jawa Sandcrawler, Dowager Queen Wreck, and Grand Fountain Square.
 */
export function buildMosEisleyExpansion(
  spaceportGroup: THREE.Group,
  tex: TextureLibrary,
  spaceCircles: CircleCollider[],
  spaceBoxes: BoxCollider[],
  spaceCitizens: CitizenActor[],
  vaporatorVanes: THREE.Group[]
): { radarDish: THREE.Group; casinoPortalPos: THREE.Vector3 } {
  // Darker compacted earth/courtyard foundation so the bright sandy streets stand out unmistakably!
  const earthBaseMat = new THREE.MeshPhongMaterial({
    map: tex.cobblestonePaving,
    normalMap: tex.cobblestoneNormal,
    color: 0xb69164,
    shininess: 8,
  });
  const roadMat = new THREE.MeshPhongMaterial({
    map: tex.cobblestonePaving,
    normalMap: tex.cobblestoneNormal,
    specularMap: tex.cobblestoneSpecular,
    color: 0xe6cda1,
    shininess: 18,
  });
  const curbMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    color: 0x9e7748,
    shininess: 10,
  });
  const wallMat = new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    color: 0xd8bd94,
    shininess: 14,
    vertexColors: true,
  });
  const metalMat = new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    color: 0x525b66,
    shininess: 44,
  });

  // 1. Unified Walled City Foundation Slab (single flat base from z = -25 to +105, x = -90 to +92 — zero z-fighting!)
  const citySlab = new THREE.Mesh(new THREE.BoxGeometry(184, 0.16, 132), earthBaseMat);
  citySlab.position.set(1, -0.09, 40);
  citySlab.receiveShadow = true;
  spaceportGroup.add(citySlab);

  // Paint Central Dowager Plaza circular courtyard around (0, -3.5)
  const centralPlaza = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.8, 0.08, 32), roadMat);
  centralPlaza.position.set(0, -0.005, -3.5);
  centralPlaza.receiveShadow = true;
  spaceportGroup.add(centralPlaza);

  // Paint Diagonal Hub-and-Spoke Radial Streets FIRST (just below orthogonal road caps)
  for (const sp of MOS_EISLEY_SPOKES) {
    addDiagonalSpoke(spaceportGroup, sp, roadMat, curbMat);
  }

  // Paint All Clear Orthogonal Streets (natural weathered sandstone — no white road lines!)
  for (const r of MOS_EISLEY_ROADS) {
    addRoadSegment(spaceportGroup, r, roadMat, curbMat);
  }

  // Paint crisp intersection squares so road junctions look seamless and intentional
  [
    [0, 35, 10.6, 9.6],
    [0, 66, 26.0, 26.0],
    [0, 92, 10.6, 8.8],
    [-46, 35, 9.2, 9.6],
    [46, 35, 9.2, 9.6],
    [-46, 66, 9.2, 9.6],
    [46, 66, 9.2, 9.6],
    [-46, 92, 9.2, 8.8],
    [46, 92, 9.2, 8.8],
    [-12.6, 35, 6.0, 9.6],
    [12.6, 35, 6.0, 9.6],
  ].forEach(([ix, iz, iw, id]) => {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(iw, 0.084, id), roadMat);
    cap.position.set(ix, 0.034, iz);
    cap.receiveShadow = true;
    spaceportGroup.add(cap);
  });

  // Grand Fountain Square Circular Hub Paving Ring at (0, 66)
  const sqPaving = new THREE.Mesh(new THREE.CylinderGeometry(14.0, 14.3, 0.09, 36), roadMat);
  sqPaving.position.set(0, 0.045, 66);
  sqPaving.receiveShadow = true;
  spaceportGroup.add(sqPaving);

  const sqCurbRing = new THREE.Mesh(
    new THREE.RingGeometry(13.8, 14.4, 36),
    new THREE.MeshPhongMaterial({ color: 0x9e7748, shininess: 10 })
  );
  sqCurbRing.rotation.x = -Math.PI / 2;
  sqCurbRing.position.set(0, 0.094, 66);
  spaceportGroup.add(sqCurbRing);

  // Iconic Sandstone Street Arch Bridges — piers strictly OUTSIDE road curbs!
  [
    { x: 0, z: 48, span: 12.6, h: 6.4, rot: 0 },
    { x: 0, z: 83, span: 12.6, h: 6.4, rot: 0 },
    { x: -22, z: 35, span: 11.4, h: 6.2, rot: Math.PI / 2 },
    { x: 22, z: 35, span: 11.4, h: 6.2, rot: Math.PI / 2 },
    { x: -46, z: 50, span: 11.0, h: 6.0, rot: 0 },
    { x: 46, z: 50, span: 11.0, h: 6.0, rot: 0 },
    { x: 46, z: 80, span: 11.0, h: 6.0, rot: 0 },
    { x: -46, z: 80, span: 11.0, h: 6.0, rot: 0 },
  ].forEach((a) => {
    const bridge = buildStreetArchBridge(a.span, a.h, tex);
    bridge.position.set(a.x, 0, a.z);
    bridge.rotation.y = a.rot;
    spaceportGroup.add(bridge);
    // Add colliders strictly for the left & right piers (never inside the open road!)
    const hw = a.span * 0.5;
    if (a.rot === 0) {
      spaceBoxes.push({ minX: a.x - hw - 0.85, maxX: a.x - hw + 0.85, minZ: a.z - 1.35, maxZ: a.z + 1.35 });
      spaceBoxes.push({ minX: a.x + hw - 0.85, maxX: a.x + hw + 0.85, minZ: a.z - 1.35, maxZ: a.z + 1.35 });
    } else {
      spaceBoxes.push({ minX: a.x - 1.35, maxX: a.x + 1.35, minZ: a.z - hw - 0.85, maxZ: a.z - hw + 0.85 });
      spaceBoxes.push({ minX: a.x - 1.35, maxX: a.x + 1.35, minZ: a.z + hw - 0.85, maxZ: a.z + hw + 0.85 });
    }
  });

  // Overhead Desert Shade Sails — EVERY pole grounded flush to y=0 with stone plinth bases!
  [
    { x: 0, y: 6.2, z: 45, w: 11.2, l: 5.5, col: 0xd6b47e },
    { x: -28, y: 5.9, z: 66, w: 11.5, l: 9.6, col: 0xc2925e },
    { x: 28, y: 5.9, z: 66, w: 11.5, l: 9.6, col: 0xd9a86c },
    { x: -46, y: 5.9, z: 76, w: 9.4, l: 6.5, col: 0xa64b2a },
  ].forEach((s) => {
    const sail = buildStreetCanopy(s.w, s.l, tex, s.col, s.y);
    sail.position.set(s.x, s.y, s.z);
    spaceportGroup.add(sail);
  });

  // High Overhead Pennant Banner Strings draped above main avenues & Fountain Square approaches
  [
    { x: 0, y: 6.0, z: 41.5, span: 10.6, rot: 0 },
    { x: 0, y: 6.1, z: 54.5, span: 10.6, rot: 0 },
    { x: 0, y: 6.1, z: 78.5, span: 10.6, rot: 0 },
    { x: -19.5, y: 5.7, z: 66, span: 9.4, rot: Math.PI / 2 },
    { x: 19.5, y: 5.7, z: 66, span: 9.4, rot: Math.PI / 2 },
    { x: -46, y: 5.7, z: 44.0, span: 9.0, rot: 0 },
    { x: 46, y: 5.7, z: 44.0, span: 9.0, rot: 0 },
  ].forEach((p) => {
    const str = buildPennantString(p.span, [0xa64b2a, 0xd9a86c, 0x3b635c, 0xc27d38]);
    str.position.set(p.x, p.y, p.z);
    str.rotation.y = p.rot;
    spaceportGroup.add(str);
  });

  // 2. KRAYT'S LUCK CASINO & SABACC HALL — East of Cantina across clear East Cantina Lane!
  const casinoX = 23.2;
  const casinoZ = 20.5;
  const casinoYaw = Math.PI + 0.62;
  const casinoExt = new THREE.Group();
  casinoExt.position.set(casinoX, 0, casinoZ);
  casinoExt.rotation.y = casinoYaw;
  spaceportGroup.add(casinoExt);

  const casinoHall = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(7.0, 7.6, 7.6, 8), -3.8, 3.8, 0.56, 1.05),
    wallMat
  );
  casinoHall.position.y = 3.8;
  casinoHall.castShadow = true;
  casinoHall.receiveShadow = true;
  casinoExt.add(casinoHall);

  const casinoDome = new THREE.Mesh(
    bakeVerticalAO(new THREE.SphereGeometry(6.7, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 6.7, 0.72, 1.06),
    new THREE.MeshPhongMaterial({
      map: tex.stoneWallArcade,
      color: 0xc28a45,
      shininess: 24,
      vertexColors: true,
    })
  );
  casinoDome.position.y = 7.4;
  casinoExt.add(casinoDome);

  const casinoBand = new THREE.Mesh(
    new THREE.CylinderGeometry(7.35, 7.35, 0.34, 8),
    new THREE.MeshBasicMaterial({ color: 0x10b981 })
  );
  casinoBand.position.y = 5.4;
  casinoExt.add(casinoBand);

  const casinoArch = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(4.6, 4.9, 2.2), -2.3, 2.3, 0.62, 1.04),
    wallMat
  );
  casinoArch.position.set(0, 2.45, 6.9);
  casinoExt.add(casinoArch);

  const casinoDoorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 3.5),
    new THREE.MeshBasicMaterial({ color: 0x064e3b })
  );
  casinoDoorGlow.position.set(0, 1.75, 8.04);
  casinoExt.add(casinoDoorGlow);

  const casinoSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 1.25, 0.24),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: 0x10b981,
      emissiveIntensity: 1.25,
    })
  );
  casinoSign.position.set(0, 4.55, 8.12);
  casinoExt.add(casinoSign);

  const casinoLight = new THREE.PointLight(0x34d399, 16, 20, 1.5);
  casinoLight.position.set(0, 4.0, 9.6);
  casinoExt.add(casinoLight);

  for (const sx of [-2.2, 2.2]) {
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 1.2, 8), metalMat);
    brazier.position.set(sx, 0.6, 8.8);
    casinoExt.add(brazier);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    orb.position.set(sx, 1.35, 8.8);
    casinoExt.add(orb);
  }
  spaceCircles.push({ x: casinoX, z: casinoZ, r: 7.7 });
  const casinoPortalPos = new THREE.Vector3(0, 1.6, 8.4)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), casinoYaw)
    .add(new THREE.Vector3(casinoX, 0, casinoZ));

  // 3. DOCKING BAY 94 — Cleanly East of East Starport Road at (66, 0, 4), YT-1300 inside!
  const bay94X = 66;
  const bay94Z = 4;
  const bay94Ring = buildDockingBayRing(12.2, tex);
  bay94Ring.position.set(bay94X, 0, bay94Z);
  // rotation.y = 0 => gate faces -X (west straight toward East Starport Road!)
  spaceportGroup.add(bay94Ring);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const wx = bay94X + Math.cos(a) * 12.2;
    const wz = bay94Z + Math.sin(a) * 12.2;
    if (wx < bay94X - 9.0 && Math.abs(wz - bay94Z) < 4.4) continue;
    spaceCircles.push({ x: wx, z: wz, r: 1.5 });
  }
  const bay94Deck = new THREE.Mesh(
    new THREE.CylinderGeometry(8.8, 9.1, 0.16, 18),
    new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x5d636a, shininess: 32 })
  );
  bay94Deck.position.set(bay94X, 0.08, bay94Z);
  bay94Deck.receiveShadow = true;
  spaceportGroup.add(bay94Deck);

  const falcon = buildYT1300Freighter(tex);
  falcon.position.set(bay94X, 0.14, bay94Z - 0.5);
  falcon.rotation.y = -Math.PI * 0.45;
  spaceportGroup.add(falcon);
  spaceCircles.push({ x: bay94X, z: bay94Z - 0.5, r: 5.5 });

  const bay94Light = new THREE.PointLight(0x60a5fa, 18, 24, 1.4);
  bay94Light.position.set(bay94X - 2, 5.2, bay94Z + 4.5);
  spaceportGroup.add(bay94Light);

  // 4. STARPORT CENTRAL CONTROL TOWER — Iconic skyline beacon in NE-Midtown block (34.5, 0, 54.0)
  const { group: ctrlTower, radarDish } = buildControlTower(tex);
  ctrlTower.position.set(34.5, 0, 54.0);
  spaceportGroup.add(ctrlTower);
  spaceCircles.push({ x: 34.5, z: 54.0, r: 4.8 });

  // 5. IMPERIAL GARRISON & STORMTROOPER CHECKPOINT — NW-Midtown block facing East onto Great South Promenade
  const garrison = new THREE.Group();
  garrison.position.set(-14.0, 0, 44.6);
  garrison.rotation.y = Math.PI * 0.5;
  spaceportGroup.add(garrison);

  const bunker = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(6.8, 6.4, 10.6), -3.2, 3.2, 0.54, 1.03),
    new THREE.MeshPhongMaterial({ map: tex.stoneWallArcade, color: 0x9b8f7e, shininess: 18, vertexColors: true })
  );
  bunker.position.y = 3.2;
  bunker.castShadow = true;
  bunker.receiveShadow = true;
  garrison.add(bunker);

  const blastDoor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 0.35), metalMat);
  blastDoor.position.set(0, 1.8, 5.35);
  garrison.add(blastDoor);

  const impSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.9, 0.2),
    new THREE.MeshPhongMaterial({ color: 0x111827, emissive: 0xef4444, emissiveIntensity: 0.75 })
  );
  impSign.position.set(0, 4.65, 5.4);
  garrison.add(impSign);

  const gMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 7.5, 6), metalMat);
  gMast.position.set(2.8, 9.2, -2.8);
  garrison.add(gMast);

  const impLight = new THREE.PointLight(0xef4444, 9, 14, 1.6);
  impLight.position.set(0, 4.4, 6.6);
  garrison.add(impLight);

  for (const sx of [-2.0, 2.0]) {
    const trooper = buildStormtrooper(tex);
    trooper.position.set(sx, 0, 6.4);
    garrison.add(trooper);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 0.55), metalMat);
    bar.position.set(sx * 1.15, 0.52, 7.2);
    garrison.add(bar);
  }
  spaceBoxes.push({ minX: -19.5, maxX: -8.5, minZ: 41.0, maxZ: 48.2 });

  // 6. TOSCHE-STYLE SPEEDER REPAIR GARAGE — Cleanly OFF the road & spokes in NE-Midtown corner (13.0, 0, 44.8)
  const garage = new THREE.Group();
  garage.position.set(13.0, 0, 44.8);
  garage.rotation.y = -Math.PI * 0.5;
  spaceportGroup.add(garage);

  const garagePad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 7.6), metalMat);
  garagePad.position.y = 0.08;
  garage.add(garagePad);

  const garageCanopy = buildStreetCanopy(7.6, 8.0, tex, 0xb88d59);
  garageCanopy.position.set(0, 4.6, 0);
  garage.add(garageCanopy);

  const liftSpeeder = buildSpeederModel(tex);
  liftSpeeder.position.set(0, 1.15, 0.2);
  garage.add(liftSpeeder);
  for (const sx of [-1.2, 1.2]) {
    const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.15, 6), metalMat);
    jack.position.set(sx, 0.58, 0.2);
    garage.add(jack);
  }
  const holoBench = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.0, 0.9),
    new THREE.MeshPhongMaterial({ map: tex.holoScreen, emissive: 0x38bdf8, emissiveIntensity: 0.75 })
  );
  holoBench.position.set(-2.6, 0.5, -2.0);
  garage.add(holoBench);
  spaceBoxes.push({ minX: 9.0, maxX: 17.0, minZ: 41.2, maxZ: 48.4 });

  // 7. JAWA SANDCRAWLER SCRAPYARD — West Outer Block completely clear of West Market Street!
  const crawler = buildSandcrawler(tex);
  crawler.position.set(-68, 0, 18);
  crawler.rotation.y = 0.35;
  spaceportGroup.add(crawler);
  spaceBoxes.push({ minX: -76, maxX: -60, minZ: 8, maxZ: 28 });

  const jawa = buildJawaTrader(tex);
  jawa.position.set(-56.5, 0, 18.0);
  jawa.rotation.y = Math.PI * 0.5;
  spaceportGroup.add(jawa);
  spaceCircles.push({ x: -56.5, z: 18.0, r: 0.65 });

  // 8. DOWAGER QUEEN COLONY SHIP WRECK — East Outer Block cleanly clear of East Starport Road!
  const wreck = buildDowagerQueenWreck(tex);
  wreck.position.set(69, 0, 48.5);
  spaceportGroup.add(wreck);
  spaceCircles.push({ x: 69, z: 48.5, r: 6.4 });

  // 9. GRAND MARKET FOUNTAIN SQUARE (0, 0, 66) — central hub of the radial city!
  const sqBase = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(2.6, 3.1, 1.1, 8), -0.55, 0.55, 0.56, 1.02),
    wallMat
  );
  sqBase.position.set(0, 0.55, 66);
  spaceportGroup.add(sqBase);
  const sqVap = buildVaporator(tex);
  sqVap.group.position.set(0, 1.0, 66);
  sqVap.group.scale.setScalar(1.25);
  spaceportGroup.add(sqVap.group);
  vaporatorVanes.push(sqVap.vane);
  spaceCircles.push({ x: 0, z: 66, r: 3.0 });

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const sx = Math.cos(a) * 10.6;
    const sz = 66 + Math.sin(a) * 10.6;
    const stall = buildMarketStall(tex, [0xa64b2a, 0x3b635c, 0xc27d38, 0x7a482c][i]);
    stall.position.set(sx, 0, sz);
    stall.rotation.y = -a + Math.PI * 0.5;
    spaceportGroup.add(stall);
    spaceCircles.push({ x: sx, z: sz, r: 1.5 });
  }

  // 10. DOCKING BAY 95 — East Freighter Row at (72, 0, 66), gate facing West right onto Freighter Row!
  const bay95Ring = buildDockingBayRing(11.6, tex);
  bay95Ring.position.set(72, 0, 66);
  spaceportGroup.add(bay95Ring);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const wx = 72 + Math.cos(a) * 11.6;
    const wz = 66 + Math.sin(a) * 11.6;
    if (wx < 63.0 && Math.abs(wz - 66) < 4.4) continue;
    spaceCircles.push({ x: wx, z: wz, r: 1.5 });
  }
  const bay95Deck = new THREE.Mesh(
    new THREE.CylinderGeometry(8.2, 8.5, 0.16, 16),
    new THREE.MeshPhongMaterial({ map: tex.metalPlating, color: 0x585f67, shininess: 30 })
  );
  bay95Deck.position.set(72, 0.08, 66);
  spaceportGroup.add(bay95Deck);
  const courier = buildCourierShip(tex);
  courier.position.set(72.5, 0.16, 66);
  courier.rotation.y = Math.PI * 0.65;
  spaceportGroup.add(courier);
  spaceCircles.push({ x: 72.5, z: 66, r: 4.5 });

  // 11. Dense Low-Rise Mos Eisley City Blocks — STRICTLY INSIDE BLOCKS, ZERO STREET OVERLAPS!
  const cityBlocks = [
    // NE & NW Upper Quarter Blocks (north of Grand Bazaar Ave z < 29)
    { x: 35.0, z: 21.5, w: 8.8, h: 6.4, d: 10.5, tint: 0xcfae84, domes: 1, banners: true },
    { x: -34.0, z: 22.0, w: 9.0, h: 6.8, d: 10.0, tint: 0xd9be96, domes: 2, banners: true },
    // West of West Market Street (x <= -54)
    { x: -69.5, z: -10.5, w: 17.5, h: 7.4, d: 14.0, tint: 0xd7ba8e, domes: 2, banners: false },
    { x: -69.5, z: 50.5, w: 17.0, h: 8.0, d: 15.0, tint: 0xcfb186, domes: 2, banners: true },
    { x: -69.5, z: 79.0, w: 17.0, h: 8.6, d: 12.5, tint: 0xd9be96, domes: 2, banners: true },
    // East of East Starport Road (x >= 54)
    { x: 69.5, z: 22.5, w: 16.0, h: 7.2, d: 10.0, tint: 0xd4b68c, domes: 2, banners: false },
    { x: 69.5, z: 80.5, w: 15.5, h: 7.6, d: 10.0, tint: 0xcfae84, domes: 2, banners: true },
    // Wuher's Spice Souk (SW-Midtown block, strictly south of NW diagonal spoke & north of Freighter Row)
    { x: -33.5, z: 55.6, w: 10.6, h: 7.6, d: 6.8, tint: 0xd7ba8e, domes: 2, banners: true },
    // SW Residential Dome Compound (strictly south of Freighter Row & north of SW spoke)
    { x: -34.2, z: 74.8, w: 10.6, h: 7.4, d: 5.8, tint: 0xcba97a, domes: 2, banners: true },
    // SE Residential / Customs Dome Compound (strictly south of Freighter Row & north of SE spoke)
    { x: 34.2, z: 74.8, w: 10.6, h: 7.8, d: 5.8, tint: 0xd2b58b, domes: 2, banners: true },
    // Inner SW/SE flank blocks hugging Great South Promenade (south of SW/SE spokes, north of Rim Blvd)
    { x: -11.5, z: 82.8, w: 8.8, h: 6.8, d: 6.0, tint: 0xe0c8a0, domes: 1, banners: true },
    { x: 11.5, z: 82.8, w: 8.8, h: 7.0, d: 6.0, tint: 0xd9be96, domes: 1, banners: true },
    // Southern Rim Boulevard Rowhouses (flush inside South Outer Wall z = 97.6..103.4)
    { x: -69.5, z: 100.3, w: 19.0, h: 7.6, d: 5.4, tint: 0xd2b58b, domes: 2, banners: false },
    { x: -24.5, z: 100.3, w: 20.0, h: 7.4, d: 5.4, tint: 0xd8bd94, domes: 2, banners: false },
    { x: 24.5, z: 100.3, w: 20.0, h: 7.6, d: 5.4, tint: 0xcfad80, domes: 2, banners: false },
    { x: 69.5, z: 100.3, w: 19.0, h: 7.8, d: 5.4, tint: 0xd4b68c, domes: 2, banners: false },
  ];
  cityBlocks.forEach((b) => {
    const bldg = buildArcadeBuilding(b.w, b.h, b.d, tex, {
      wallTint: b.tint,
      hasBanners: b.banners,
      domeCount: b.domes,
    });
    bldg.position.set(b.x, 0, b.z);
    spaceportGroup.add(bldg);
    spaceBoxes.push({
      minX: b.x - b.w * 0.52,
      maxX: b.x + b.w * 0.52,
      minZ: b.z - b.d * 0.52,
      maxZ: b.z + b.d * 0.52,
    });
  });

  // 12. Complete 4-Sided Crenellated Adobe Outer City Walls + Collision Boxes + Corner Towers!
  const outerWalls = [
    // North Outer Wall extensions (connects seamlessly to North Dune Gate wall ending at x = ±20!)
    { x: -55.0, z: -24.0, w: 70.0, h: 5.4, d: 2.2 },
    { x: 56.0, z: -24.0, w: 72.0, h: 5.4, d: 2.2 },
    // South Outer Wall (leaving South Gate arch clear x in [-4.2, +4.2])
    { x: -47.0, z: 104.5, w: 86.0, h: 6.2, d: 2.2 },
    { x: 48.0, z: 104.5, w: 88.0, h: 6.2, d: 2.2 },
    // West & East Outer Perimeter Walls
    { x: -89.0, z: 40.25, w: 2.4, h: 6.4, d: 130.5 },
    { x: 91.0, z: 40.25, w: 2.4, h: 6.4, d: 130.5 },
  ];
  for (const wall of outerWalls) {
    const wMesh = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(wall.w, wall.h, wall.d), -wall.h * 0.5, wall.h * 0.5, 0.54, 1.02),
      wallMat
    );
    wMesh.position.set(wall.x, wall.h * 0.5, wall.z);
    wMesh.receiveShadow = true;
    spaceportGroup.add(wMesh);
    spaceBoxes.push({
      minX: wall.x - wall.w * 0.5,
      maxX: wall.x + wall.w * 0.5,
      minZ: wall.z - wall.d * 0.5,
      maxZ: wall.z + wall.d * 0.5,
    });
  }
  // 4 Corner Adobe Watchtowers grounding the walled city perimeter
  [
    [-89, -24],
    [91, -24],
    [-89, 104.5],
    [91, 104.5],
  ].forEach(([tx, tz]) => {
    const tower = buildCornerTower(tex);
    tower.position.set(tx, 0, tz);
    spaceportGroup.add(tower);
    spaceCircles.push({ x: tx, z: tz, r: 3.9 });
  });

  // South Outer Desert Gate Arch + sealed heavy blast gate door (no void peeking behind!)
  const southGate = buildStreetArchBridge(10.8, 6.8, tex);
  southGate.position.set(0, 0, 104.2);
  spaceportGroup.add(southGate);
  const southGateDoor = new THREE.Mesh(new THREE.BoxGeometry(9.2, 6.4, 0.9), metalMat);
  southGateDoor.position.set(0, 3.2, 105.0);
  spaceportGroup.add(southGateDoor);
  spaceBoxes.push({ minX: -5.4, maxX: 5.4, minZ: 104.0, maxZ: 105.6 });

  // Market stalls placed cleanly on sidewalk aprons OUTSIDE every road curb!
  [
    { x: -24.5, z: 40.8, yaw: 0, col: 0xa64b2a },
    { x: 24.5, z: 40.8, yaw: 0, col: 0x3b635c },
    { x: -28.0, z: 60.0, yaw: Math.PI, col: 0xc27d38 },
    { x: 28.0, z: 60.0, yaw: Math.PI, col: 0x9c5530 },
    { x: -20.0, z: 72.0, yaw: 0, col: 0x3b635c },
    { x: 20.0, z: 72.0, yaw: 0, col: 0xc27d38 },
  ].forEach((s) => {
    const stall = buildMarketStall(tex, s.col);
    stall.position.set(s.x, 0, s.z);
    stall.rotation.y = s.yaw;
    spaceportGroup.add(stall);
    spaceCircles.push({ x: s.x, z: s.z, r: 1.4 });
  });

  // Crenellated Adobe Merlons crowning all 4 Outer City Walls for an authentic fortified silhouette
  const merlonGeo = new THREE.BoxGeometry(2.6, 1.05, 1.35);
  for (let x = -84; x <= 86; x += 6.5) {
    if (Math.abs(x) < 22) continue;
    const mn = new THREE.Mesh(merlonGeo, wallMat);
    mn.position.set(x, 5.92, -24.0);
    spaceportGroup.add(mn);
  }
  for (let x = -84; x <= 86; x += 6.5) {
    if (Math.abs(x) < 8) continue;
    const ms = new THREE.Mesh(merlonGeo, wallMat);
    ms.position.set(x, 6.72, 104.5);
    spaceportGroup.add(ms);
  }
  for (let z = -18; z <= 98; z += 7.0) {
    const mw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 2.6), wallMat);
    mw.position.set(-89.0, 6.92, z);
    spaceportGroup.add(mw);
    const me = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 2.6), wallMat);
    me.position.set(91.0, 6.92, z);
    spaceportGroup.add(me);
  }

  // Shimmering Moisture Basin ring hugging the base of Grand Fountain Square Vaporator
  const basinPool = new THREE.Mesh(
    new THREE.RingGeometry(2.65, 4.1, 20),
    new THREE.MeshPhongMaterial({
      color: 0x0e7490,
      emissive: 0x083344,
      emissiveIntensity: 0.4,
      shininess: 95,
      specular: 0x67e8f9,
    })
  );
  basinPool.rotation.x = -Math.PI / 2;
  basinPool.position.set(0, 0.105, 66);
  spaceportGroup.add(basinPool);
  const basinCurb = new THREE.Mesh(
    new THREE.TorusGeometry(4.15, 0.24, 6, 20),
    wallMat
  );
  basinCurb.rotation.x = Math.PI / 2;
  basinCurb.position.set(0, 0.2, 66);
  spaceportGroup.add(basinCurb);

  // Wall-mounted glowing Aurebesh storefront signs on Spice Souk & Customs buildings
  [
    { x: -33.5, y: 4.3, z: 59.15, rot: 0, mat: tex.aurebeshSignAmber, em: 0xffaa44 },
    { x: 34.2, y: 4.3, z: 71.75, rot: Math.PI, mat: tex.aurebeshSignCyan, em: 0x38bdf8 },
    { x: -11.5, y: 4.2, z: 79.65, rot: Math.PI, mat: tex.aurebeshSignAmber, em: 0xf59e0b },
    { x: 11.5, y: 4.2, z: 79.65, rot: Math.PI, mat: tex.aurebeshSignCyan, em: 0x10b981 },
  ].forEach((sg) => {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.95, 0.18),
      new THREE.MeshPhongMaterial({
        map: sg.mat,
        emissiveMap: sg.mat,
        emissive: sg.em,
        emissiveIntensity: 1.0,
      })
    );
    sign.position.set(sg.x, sg.y, sg.z);
    sign.rotation.y = sg.rot;
    spaceportGroup.add(sign);
  });

  // Lived-In Cargo Crates & Fuel Drum Stacks tucked neatly along walls & docking bays
  [
    { x: -8.6, z: 42.5, yaw: 0.2, seed: 0 },
    { x: 18.2, z: 42.5, yaw: -0.35, seed: 1 },
    { x: -27.2, z: 56.2, yaw: 0.8, seed: 2 },
    { x: 28.8, z: 59.2, yaw: 0.1, seed: 3 },
    { x: 59.5, z: -2.0, yaw: 0.5, seed: 0 }, // inside Docking Bay 94
    { x: 73.2, z: 8.5, yaw: -0.4, seed: 2 }, // inside Docking Bay 94
    { x: 77.5, z: 61.5, yaw: 0.3, seed: 1 }, // inside Docking Bay 95
    { x: 66.2, z: 71.5, yaw: -0.2, seed: 3 }, // inside Docking Bay 95
    { x: -58.2, z: 23.0, yaw: 0.4, seed: 0 }, // Jawa Scrapyard edge
    { x: -58.5, z: 48.0, yaw: 1.2, seed: 2 },
    { x: 58.2, z: 24.5, yaw: -0.5, seed: 1 },
    { x: -19.5, z: 98.2, yaw: 0.1, seed: 3 },
    { x: 19.5, z: 98.2, yaw: -0.1, seed: 0 },
  ].forEach((c) => {
    const stack = buildCargoStack(tex, c.seed);
    stack.position.set(c.x, 0, c.z);
    stack.rotation.y = c.yaw;
    spaceportGroup.add(stack);
    spaceCircles.push({ x: c.x, z: c.z, r: 0.95 });
  });

  // Bantha / Dewback Stone Watering Troughs along outer plaza aprons
  [
    { x: -17.0, z: 54.0, yaw: 0.4 },
    { x: 22.0, z: 58.0, yaw: -0.2 },
    { x: -54.5, z: 60.0, yaw: Math.PI * 0.5 },
  ].forEach((wt) => {
    const trough = buildWaterTrough(tex);
    trough.position.set(wt.x, 0, wt.z);
    trough.rotation.y = wt.yaw;
    spaceportGroup.add(trough);
    spaceCircles.push({ x: wt.x, z: wt.z, r: 1.1 });
  });

  // Outdoor Tatooine Café Table Sets with parasols & glowing Corellian bottles
  [
    { x: 17.4, z: 28.2, col: 0xa64b2a }, // Krayt's Luck Plaza apron
    { x: -9.5, z: 58.0, col: 0x3b635c }, // Grand Fountain Square NW
    { x: 9.5, z: 58.0, col: 0xc27d38 },  // Grand Fountain Square NE
    { x: -9.5, z: 74.0, col: 0x9c5530 }, // Grand Fountain Square SW
    { x: 9.5, z: 74.0, col: 0x3b635c },  // Grand Fountain Square SE
  ].forEach((t) => {
    const cafe = buildCafeTableSet(tex, t.col);
    cafe.position.set(t.x, 0, t.z);
    spaceportGroup.add(cafe);
    spaceCircles.push({ x: t.x, z: t.z, r: 1.1 });
  });

  // Lived-In Tatooine Bazaar Market & Food Stalls with Striped Awning & Spice Jars
  [
    { x: -16.5, z: 66.0, yaw: 0.0, col: 0xd97706 }, // Spice Souk Stall 1
    { x: 16.5, z: 66.0, yaw: Math.PI, col: 0x059669 }, // Blue Milk & Food Stall 2
    { x: -32.5, z: 46.5, yaw: 1.57, col: 0xb91c1c }, // Weapons & Scrap Stall 3
    { x: 32.5, z: 46.5, yaw: -1.57, col: 0x7c2d12 }, // Cantina Patio Stall 4
  ].forEach((st) => {
    const stall = buildMarketStall(tex, st.col);
    stall.position.set(st.x, 0, st.z);
    stall.rotation.y = st.yaw;
    spaceportGroup.add(stall);
    spaceCircles.push({ x: st.x, z: st.z, r: 1.25 });
  });

  // Woven Desert Carpet & Pottery Displays in Spice Souk & Customs Row
  [
    { x: -24.5, z: 59.0, yaw: 0.25, col: 0x9b3a22 },
    { x: -34.0, z: 60.2, yaw: -0.15, col: 0x3b635c },
    { x: 34.0, z: 60.2, yaw: 0.2, col: 0xc27d38 },
    { x: -28.0, z: 71.8, yaw: 0.0, col: 0x7c3e26 },
  ].forEach((rp) => {
    const disp = buildCarpetDisplay(tex, rp.col);
    disp.position.set(rp.x, 0, rp.z);
    disp.rotation.y = rp.yaw;
    spaceportGroup.add(disp);
  });

  // Street-Corner Bounty & Spaceport Holo-Notice Kiosks
  [
    { x: -6.8, z: 42.5, yaw: 0.4, glow: 0x38bdf8 },
    { x: 6.8, z: 42.5, yaw: -0.4, glow: 0xfbbf24 },
    { x: -39.5, z: 60.0, yaw: 0.3, glow: 0x34d399 },
    { x: 39.5, z: 60.0, yaw: -0.3, glow: 0x38bdf8 },
  ].forEach((hk) => {
    const kiosk = buildHoloKiosk(tex, hk.glow);
    kiosk.position.set(hk.x, 0, hk.z);
    kiosk.rotation.y = hk.yaw;
    spaceportGroup.add(kiosk);
    spaceCircles.push({ x: hk.x, z: hk.z, r: 0.55 });
  });

  // Parked Repulsor Landspeeders neatly tucked into courtyard aprons (zero road overlap!)
  [
    { x: 33.8, z: 28.4, yaw: -Math.PI * 0.5 },
    { x: -36.5, z: 28.2, yaw: Math.PI * 0.5 },
    { x: 58.0, z: 49.0, yaw: 0.35 },
  ].forEach((sp) => {
    const speeder = buildSpeederModel(tex);
    speeder.position.set(sp.x, 0, sp.z);
    speeder.rotation.y = sp.yaw;
    spaceportGroup.add(speeder);
    spaceCircles.push({ x: sp.x, z: sp.z, r: 2.0 });
  });

  // Grounded Astromech R-Series & GNK "Gonk" Power Droids bringing docks & alleys alive!
  [
    { x: 58.5, z: 5.5, yaw: 1.2, col: 0x2563eb },   // Docking Bay 94
    { x: 65.5, z: 64.0, yaw: 2.1, col: 0xb91c1c },  // Docking Bay 95
    { x: 11.2, z: 41.2, yaw: -0.5, col: 0x059669 }, // Tosche Garage
    { x: -16.8, z: 58.2, yaw: 0.7, col: 0xd97706 }, // Spice Souk
  ].forEach((dr) => {
    const r2 = buildAstromechDroid(tex, dr.col);
    r2.position.set(dr.x, 0, dr.z);
    r2.rotation.y = dr.yaw;
    spaceportGroup.add(r2);
    spaceCircles.push({ x: dr.x, z: dr.z, r: 0.48 });
  });

  [
    { x: 61.0, z: 8.5, yaw: 0.4 },
    { x: 68.5, z: 61.5, yaw: -1.1 },
    { x: 29.0, z: 54.5, yaw: 2.2 },
  ].forEach((gk) => {
    const gonk = buildGonkDroid(tex);
    gonk.position.set(gk.x, 0, gk.z);
    gonk.rotation.y = gk.yaw;
    spaceportGroup.add(gonk);
    spaceCircles.push({ x: gk.x, z: gk.z, r: 0.58 });
  });

  // Wind-Blown Desert Sand Drifts softly banking against outer walls & building corners
  [
    { x: -86.2, z: -20.0, w: 6.5, d: 9.0, h: 1.1 },
    { x: 88.2, z: -20.0, w: 6.5, d: 9.0, h: 1.0 },
    { x: -86.5, z: 50.0, w: 5.5, d: 12.0, h: 0.9 },
    { x: 88.5, z: 50.0, w: 5.5, d: 12.0, h: 0.9 },
    { x: -86.2, z: 98.0, w: 6.8, d: 8.0, h: 1.05 },
    { x: 88.2, z: 98.0, w: 6.8, d: 8.0, h: 1.05 },
    { x: -39.5, z: 56.0, w: 4.5, d: 5.0, h: 0.42 },
    { x: 39.5, z: 72.0, w: 4.5, d: 5.0, h: 0.42 },
  ].forEach((sd) => {
    const drift = buildSandDrift(sd.w, sd.d, sd.h, tex);
    drift.position.set(sd.x, -0.02, sd.z);
    spaceportGroup.add(drift);
  });

  // Ornate Streetlamps strictly along road sidewalks OUTSIDE curbs!
  [
    [-6.0, 41.0],
    [6.0, 41.0],
    [-6.0, 52.0],
    [6.0, 52.0],
    [-6.0, 80.0],
    [6.0, 80.0],
    [-22.0, 29.2],
    [22.0, 29.2],
    [40.6, 12.0],
    [-40.6, 48.0],
    [40.6, 48.0],
    [-40.6, 78.0],
    [40.6, 78.0],
    [-51.8, 42.0],
    [51.8, 42.0],
    [-51.8, 76.0],
    [51.8, 76.0],
  ].forEach(([lx, lz]) => {
    const lamp = buildOrnateStreetlamp(tex);
    lamp.position.set(lx, 0, lz);
    spaceportGroup.add(lamp);
    spaceCircles.push({ x: lx, z: lz, r: 0.42 });
  });

  // Desert Palms planted strictly inside courtyard corners
  [
    [-24.5, 29.0, 0.92],
    [32.5, 29.0, 0.98],
    [-39.5, 42.0, 1.0],
    [39.5, 42.0, 0.96],
    [-16.5, 58.5, 0.94],
    [16.5, 58.5, 0.94],
    [-21.0, 79.5, 1.0],
    [21.0, 79.5, 1.0],
  ].forEach(([px, pz, sc]) => {
    const palm = buildFoliageTree(sc, tex);
    palm.position.set(px, 0, pz);
    spaceportGroup.add(palm);
    spaceCircles.push({ x: px, z: pz, r: 0.72 });
  });

  // Moisture Vaporators in clear open lots
  [
    [-56.0, 42.6],
    [54.5, -15.0],
    [56.5, 81.0],
  ].forEach(([vx, vz]) => {
    const vap = buildVaporator(tex);
    vap.group.position.set(vx, 0, vz);
    spaceportGroup.add(vap.group);
    vaporatorVanes.push(vap.vane);
    spaceCircles.push({ x: vx, z: vz, r: 1.3 });
  });

  // Bustling Mos Eisley Citizens across main avenues, café tables, Spice Souk & Fountain Square
  [
    { variant: 'lady_teal' as const, x: -2.0, z: 46.0, yaw: 0.0, patrol: 1.4 },
    { variant: 'merchant_sand' as const, x: 2.0, z: 54.0, yaw: Math.PI, patrol: 1.5 },
    { variant: 'noble_teal' as const, x: 46.0, z: 8.0, yaw: 0.2, patrol: 1.4 },
    { variant: 'lady_olive' as const, x: -46.0, z: 22.0, yaw: 2.1, patrol: 1.1 },
    { variant: 'merchant_sand' as const, x: -6.5, z: 62.0, yaw: 0.4, patrol: 1.6 },
    { variant: 'lady_teal' as const, x: 6.5, z: 70.0, yaw: -1.1, patrol: 1.6 },
    { variant: 'noble_teal' as const, x: -24.0, z: 66.0, yaw: 1.5, patrol: 1.8 },
    { variant: 'lady_olive' as const, x: 24.0, z: 66.0, yaw: -1.4, patrol: 1.8 },
    { variant: 'merchant_sand' as const, x: 46.0, z: 66.0, yaw: 0.0, patrol: 1.8 },
    { variant: 'lady_teal' as const, x: -46.0, z: 66.0, yaw: 0.9, patrol: 1.8 },
    { variant: 'noble_teal' as const, x: 0.0, z: 92.0, yaw: 1.57, patrol: 2.0 },
    // Extra lived-in café & dockside residents
    { variant: 'merchant_sand' as const, x: -11.4, z: 58.0, yaw: 1.4, patrol: 0.0 },
    { variant: 'lady_teal' as const, x: 11.4, z: 58.0, yaw: -1.4, patrol: 0.0 },
    { variant: 'noble_teal' as const, x: 19.2, z: 28.4, yaw: -1.5, patrol: 0.0 },
    { variant: 'lady_olive' as const, x: -24.5, z: 57.5, yaw: 0.2, patrol: 0.9 },
    { variant: 'merchant_sand' as const, x: 34.0, z: 62.2, yaw: 3.1, patrol: 0.8 },
    { variant: 'lady_teal' as const, x: 60.0, z: 2.5, yaw: 1.5, patrol: 0.7 },
    { variant: 'noble_teal' as const, x: -12.6, z: 26.0, yaw: 0.0, patrol: 1.2 },
  ].forEach((p, idx) => {
    const c = buildCitizenNPC(tex, p.variant);
    c.group.position.set(p.x, 0, p.z);
    c.group.rotation.y = p.yaw;
    spaceportGroup.add(c.group);
    spaceCitizens.push({
      ...c,
      homeX: p.x,
      homeZ: p.z,
      patrolRadius: p.patrol,
      angle: idx * 1.9,
      speed: p.patrol > 0 ? 0.5 : 0,
      hasParasol: p.variant === 'lady_olive',
    });
  });

  return { radarDish, casinoPortalPos };
}
