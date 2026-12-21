import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import {
  getArmorTexture,
  getClothTexture,
  getFaceTexture,
  getDroidTexture,
} from './characterTextures';
import type { JointedActorRig } from './actors';
import { buildStarWarsBlaster, type BuiltBlaster } from './weapons';

export type CharacterArchetype =
  | 'bounty_hunter'
  | 'protocol_droid'
  | 'mechanic'
  | 'citizen_lady'
  | 'citizen_merchant'
  | 'raider'
  | 'raider_captain'
  | 'stormtrooper'
  | 'jawa'
  | 'hooded_hunter';

export type VisorStyle = 't_visor' | 'slit' | 'goggles' | 'photoreceptor' | 'eyes' | 'none';
export type WeaponAttachment =
  | 'dl18_blaster'
  | 'carbine'
  | 'e11_blaster'
  | 'ion_blaster'
  | 'wrench'
  | 'tray'
  | 'parasol'
  | 'none';

export interface StarWarsCharacterConfig {
  archetype: CharacterArchetype;
  primaryColor: number;
  secondaryColor?: number;
  accentColor?: number;
  clothColor?: number;
  skinTone?: number;
  hairColor?: number;
  eyeColor?: number;
  visorColor?: number;
  visorStyle?: VisorStyle;
  rimTint?: number;
  hasCloak?: boolean;
  hasPoncho?: boolean;
  hasKama?: boolean;
  hasScarf?: boolean;
  hasRangefinder?: boolean;
  hasJetpack?: boolean;
  hasBandolier?: boolean;
  hasHolsters?: boolean;
  hasGoggles?: boolean;
  hasHood?: boolean;
  hasSpacerHat?: boolean;
  hasCrest?: boolean;
  hasParasol?: boolean;
  stubble?: boolean;
  scar?: boolean;
  weathered?: boolean;
  feminine?: boolean;
  scale?: number;
  weapon?: WeaponAttachment;
  shoulderDecal?: boolean;
}

/** Shared contact blob shadow anchored cleanly under boots */
function buildContactShadow(tex: THREE.CanvasTexture, radius: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.028;
  mesh.name = 'blobShadow';
  return mesh;
}

/**
 * Helper for sculpted beveled ExtrudeGeometry hard-surface parts.
 * Forces FrontSide + outward winding + computeVertexNormals.
 */
function buildExtrudedPart(
  pts: [number, number][],
  depth: number,
  bevelSize: number,
  mat: THREE.Material,
  name = 'armor_part'
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  m.visible = true;
  m.name = name;
  return m;
}

/**
 * Guarantees strictly BOTTOM-to-TOP ascending Y ordering for Three.js LatheGeometry
 * so normals ALWAYS point outward (never inside-out/culled under FrontSide!).
 */
function makeOutwardLathe(pts: THREE.Vector2[], segs = 12): THREE.LatheGeometry {
  const sorted = [...pts].sort((a, b) => a.y - b.y);
  const geo = new THREE.LatheGeometry(sorted, segs);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted anatomical tapered limb extending downward from y = 0 to y = -length.
 * Uses outward-wound LatheGeometry (bottom -> top!) for thick muscular proportions
 * (wide deltoids/quads tapering to clean joint sockets).
 */
function buildTaperedLimb(
  rTop: number,
  rMid: number,
  rBot: number,
  length: number,
  mat: THREE.Material,
  name: string,
  segs = 12
): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.002, -length),
    new THREE.Vector2(rBot, -length * 0.94),
    new THREE.Vector2(rBot * 1.08, -length * 0.72),
    new THREE.Vector2(rMid, -length * 0.36),
    new THREE.Vector2(rTop, -length * 0.08),
    new THREE.Vector2(rTop * 0.92, 0),
    new THREE.Vector2(0.002, 0.015),
  ];
  const mesh = new THREE.Mesh(makeOutwardLathe(pts, segs), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = true;
  mesh.name = name;
  return mesh;
}

/** Sculpted articulated boot with beveled sole, rounded toe cap & flared cuff */
function buildSculptedBoot(
  bootMat: THREE.Material,
  armorMat: THREE.Material,
  armored: boolean,
  sideLabel: string
): THREE.Group {
  const g = new THREE.Group();
  g.name = `boot_${sideLabel}`;

  // Thick solid boot ankle cuff
  const cuff = new THREE.Mesh(
    makeOutwardLathe(
      [
        new THREE.Vector2(0.002, -0.02),
        new THREE.Vector2(0.056, -0.01),
        new THREE.Vector2(0.058, 0.06),
        new THREE.Vector2(0.064, 0.13),
        new THREE.Vector2(0.002, 0.135),
      ],
      10
    ),
    armored ? armorMat : bootMat
  );
  cuff.castShadow = true;
  g.add(cuff);

  // Solid tread sole + rounded sculpted vamp extending forward (+Z)
  const sole = buildExtrudedPart(
    [
      [-0.052, -0.035],
      [0.052, -0.035],
      [0.056, 0.06],
      [0.04, 0.15],
      [-0.04, 0.15],
      [-0.056, 0.06],
    ],
    0.038,
    0.008,
    bootMat,
    `boot_sole_${sideLabel}`
  );
  sole.rotation.x = Math.PI / 2;
  sole.position.set(0, -0.01, 0.015);
  g.add(sole);

  const toeCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 10, 8),
    armored ? armorMat : bootMat
  );
  toeCap.scale.set(0.95, 0.68, 1.48);
  toeCap.position.set(0, 0.018, 0.075);
  toeCap.castShadow = true;
  g.add(toeCap);

  return g;
}

/** Tapered sculpted 3D hair strand with clean diamond cross-section */
function buildHairLock(
  length: number,
  width: number,
  thickness: number,
  archY: number,
  flareZ: number,
  mat: THREE.Material
): THREE.Mesh {
  const segs = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const taper = Math.sin((1 - t * 0.9) * Math.PI * 0.5);
    const w = width * taper * 0.5;
    const h = thickness * taper * 0.5;
    const z = t * length;
    const y = Math.sin(t * Math.PI * 0.85) * archY - t * t * flareZ;
    positions.push(0, y + h, z, w, y, z, 0, y - h, z, -w, y, z);
    uvs.push(0.5, t, 1, t, 0.5, t, 0, t);
  }
  for (let i = 0; i < segs; i++) {
    const b = i * 4;
    const n = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      indices.push(b + k, n + k, n + k2, b + k, n + k2, b + k2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

/**
 * Reusable AAA PS2-era Sculpted Character Factory (inspired by Star Wars: Bounty Hunter,
 * KOTOR, and Battlefront II on PS2).
 *
 * Strictly builds a complete OPAQUE INNER BASE BODY first (pelvis, torso, neck, head,
 * upperArmL/R, forearmL/R, thighL/R, shinL/R, bootL/R) with outward-wound normals,
 * then layers armor & cloth slightly outside (+0.02–0.05m) so nothing is ever hollow or invisible.
 */
export function createStarWarsCharacter(
  cfg: StarWarsCharacterConfig,
  tex: TextureLibrary
): JointedActorRig {
  const group = new THREE.Group();
  group.name = `char_${cfg.archetype}`;

  const shadowRad =
    cfg.archetype === 'raider_captain'
      ? 0.66
      : cfg.archetype === 'jawa'
      ? 0.44
      : cfg.archetype === 'protocol_droid'
      ? 0.6
      : 0.55;
  const blobShadow = buildContactShadow(tex.blobShadow, shadowRad);
  group.add(blobShadow);

  const primary = cfg.primaryColor;
  const secondary = cfg.secondaryColor ?? 0x3b3530;
  const accent = cfg.accentColor ?? 0xd4a448;
  const cloth = cfg.clothColor ?? secondary;
  const skin = cfg.skinTone ?? 0xdcb490;
  const hairHex = cfg.hairColor ?? 0x4b3526;
  const eyeHex = cfg.eyeColor ?? 0x3b6e8c;
  const visorHex = cfg.visorColor ?? 0x0f172a;
  const rimTint = cfg.rimTint ?? 0x262018;

  // Opaque inner base suit / flightsuit material (guarantees solid body silhouette everywhere!)
  const bodySuitMat = new THREE.MeshPhongMaterial({
    map: getClothTexture(secondary, primary, false, 0.2),
    specular: 0x2c2824,
    shininess: 6,
    side: THREE.FrontSide,
    emissive: new THREE.Color(rimTint),
    emissiveIntensity: 0.08,
  });

  // Metallic armor & trim (catches warm amber cantina lights & desert sun)
  const armorTex = getArmorTexture(
    primary,
    accent,
    cfg.archetype === 'stormtrooper' ? 0.12 : 0.26,
    Boolean(cfg.shoulderDecal)
  );
  const armorMat = new THREE.MeshPhongMaterial({
    map: armorTex,
    specular: 0xdbe6f4,
    shininess: 76,
    side: THREE.FrontSide,
    emissive: new THREE.Color(rimTint),
    emissiveIntensity: 0.09,
  });
  const trimMetalMat = new THREE.MeshPhongMaterial({
    map: getArmorTexture(accent, primary, 0.12, false),
    specular: 0xfff0c8,
    shininess: 88,
    side: THREE.FrontSide,
    emissive: new THREE.Color(accent),
    emissiveIntensity: 0.07,
  });
  const darkMetalMat = new THREE.MeshPhongMaterial({
    map: getArmorTexture(0x2d333d, accent, 0.22, false),
    specular: 0x9aa8bc,
    shininess: 68,
    side: THREE.FrontSide,
    emissive: new THREE.Color(0x161c24),
    emissiveIntensity: 0.1,
  });

  // Thin layered cloth/ponchos/scarves/capes use DoubleSide + matte shininess (0-8)
  const clothMat = new THREE.MeshPhongMaterial({
    map: getClothTexture(cloth, accent, false, 0.26),
    specular: 0x241e18,
    shininess: 4,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(rimTint),
    emissiveIntensity: 0.08,
  });
  const primaryClothMat = new THREE.MeshPhongMaterial({
    map: getClothTexture(primary, accent, false, 0.22),
    specular: 0x241e18,
    shininess: 4,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(rimTint),
    emissiveIntensity: 0.08,
  });
  const leatherMat = new THREE.MeshPhongMaterial({
    map: getClothTexture(secondary, accent, true, 0.26),
    specular: 0x453528,
    shininess: 8,
    side: THREE.FrontSide,
    emissive: new THREE.Color(0x1c140e),
    emissiveIntensity: 0.08,
  });
  const skinMat = new THREE.MeshPhongMaterial({
    color: skin,
    specular: 0x3b261c,
    shininess: 6,
    side: THREE.FrontSide,
    emissive: new THREE.Color(0x241610),
    emissiveIntensity: 0.08,
  });
  const visorMat = new THREE.MeshPhongMaterial({
    color: visorHex,
    specular: 0xffffff,
    shininess: 112,
    side: THREE.FrontSide,
    emissive: new THREE.Color(cfg.visorStyle === 't_visor' ? 0x0e2a47 : visorHex),
    emissiveIntensity:
      cfg.visorStyle === 'slit' || cfg.visorStyle === 'goggles' || cfg.visorStyle === 'photoreceptor'
        ? 1.35
        : 0.34,
  });

  // ==========================================================================
  // SPECIAL ARCHETYPE: SLEEK PROTOCOL / BARTENDER DROID (WA-7)
  // ==========================================================================
  if (cfg.archetype === 'protocol_droid') {
    const droidTex = getDroidTexture(primary, accent);
    const bodyMat = new THREE.MeshPhongMaterial({
      map: droidTex,
      specular: 0xffe4b8,
      shininess: 92,
      side: THREE.FrontSide,
      emissive: new THREE.Color(rimTint),
      emissiveIntensity: 0.1,
    });
    const torso = new THREE.Group();
    torso.name = 'torso';
    group.add(torso);

    const chassisPts = [
      new THREE.Vector2(0.002, 0),
      new THREE.Vector2(0.38, 0.02),
      new THREE.Vector2(0.32, 0.16),
      new THREE.Vector2(0.18, 0.36),
      new THREE.Vector2(0.115, 0.64),
      new THREE.Vector2(0.148, 0.84),
      new THREE.Vector2(0.26, 1.08),
      new THREE.Vector2(0.28, 1.32),
      new THREE.Vector2(0.165, 1.44),
      new THREE.Vector2(0.002, 1.47),
    ];
    const chassis = new THREE.Mesh(makeOutwardLathe(chassisPts, 18), bodyMat);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    chassis.name = 'torsoMesh';
    torso.add(chassis);

    const waistRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.022, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    waistRing.rotation.x = Math.PI / 2;
    waistRing.position.y = 0.82;
    torso.add(waistRing);

    const chestFlange = buildExtrudedPart(
      [[-0.14, 0.1], [0.14, 0.1], [0.09, -0.1], [-0.09, -0.1]],
      0.06,
      0.015,
      trimMetalMat,
      'droid_chest_flange'
    );
    chestFlange.position.set(0, 1.22, 0.27);
    torso.add(chestFlange);

    for (let i = 0; i < 3; i++) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075 - i * 0.006, 0.017, 6, 14), darkMetalMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.44 + i * 0.044;
      torso.add(collar);
    }

    const head = new THREE.Group();
    head.name = 'head';
    head.position.y = 1.63;
    torso.add(head);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), bodyMat);
    dome.scale.set(0.92, 0.9, 1.15);
    dome.castShadow = true;
    dome.name = 'headMesh';
    head.add(dome);

    const cowl = buildExtrudedPart(
      [[-0.16, 0.04], [0.16, 0.04], [0.14, -0.06], [-0.14, -0.06]],
      0.08,
      0.014,
      trimMetalMat,
      'droid_cowl'
    );
    cowl.position.set(0, -0.02, 0.145);
    head.add(cowl);

    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.07, 12), darkMetalMat);
    socket.rotation.x = Math.PI / 2;
    socket.position.set(0, 0.015, 0.18);
    head.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), visorMat);
    eye.position.set(0, 0.015, 0.215);
    head.add(eye);

    const eyeHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.blasterGlow,
        color: visorHex,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    eyeHalo.scale.setScalar(0.28);
    eyeHalo.position.set(0, 0.015, 0.235);
    head.add(eyeHalo);

    const fin = buildExtrudedPart([[0, 0], [0.04, 0.08], [0.015, 0.15], [-0.015, 0.02]], 0.016, 0.004, trimMetalMat);
    fin.position.set(0.145, 0.08, -0.02);
    head.add(fin);

    const leftArm = new THREE.Group();
    leftArm.name = 'shoulderPivotL';
    leftArm.position.set(-0.31, 1.3, 0);
    torso.add(leftArm);
    const lPauld = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), trimMetalMat);
    lPauld.scale.set(1.15, 0.82, 1.0);
    leftArm.add(lPauld);
    leftArm.add(buildTaperedLimb(0.052, 0.044, 0.036, 0.24, darkMetalMat, 'upperArmL', 10));
    const leftForearm = new THREE.Group();
    leftForearm.name = 'elbowPivotL';
    leftForearm.position.y = -0.24;
    leftArm.add(leftForearm);
    leftForearm.add(buildTaperedLimb(0.04, 0.038, 0.03, 0.22, bodyMat, 'forearmL', 10));

    const rightArm = new THREE.Group();
    rightArm.name = 'shoulderPivotR';
    rightArm.position.set(0.31, 1.3, 0);
    rightArm.rotation.x = -0.32;
    torso.add(rightArm);
    const rPauld = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), trimMetalMat);
    rPauld.scale.set(1.15, 0.82, 1.0);
    rightArm.add(rPauld);
    rightArm.add(buildTaperedLimb(0.052, 0.044, 0.036, 0.24, darkMetalMat, 'upperArmR', 10));
    const rightForearm = new THREE.Group();
    rightForearm.name = 'elbowPivotR';
    rightForearm.position.y = -0.24;
    rightForearm.rotation.x = -0.38;
    rightArm.add(rightForearm);
    rightForearm.add(buildTaperedLimb(0.04, 0.038, 0.03, 0.22, bodyMat, 'forearmR', 10));

    if (cfg.weapon === 'tray') {
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.21, 0.038, 14), trimMetalMat);
      tray.position.set(0.0, -0.14, 0.34);
      tray.rotation.x = 0.7;
      rightForearm.add(tray);
      for (const [dx, dz, col] of [
        [-0.07, -0.04, 0x38bdf8],
        [0.07, 0.04, 0xfbbf24],
      ] as [number, number, number][]) {
        const glass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.028, 0.13, 10),
          new THREE.MeshPhongMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, shininess: 95 })
        );
        glass.position.set(dx, -0.07, 0.34 + dz);
        glass.rotation.x = 0.7;
        rightForearm.add(glass);
      }
    }

    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    const muzzlePoint = new THREE.Object3D();
    return {
      group,
      leftArm,
      rightArm,
      leftForearm,
      rightForearm,
      leftLeg,
      rightLeg,
      torso,
      head,
      blobShadow,
      muzzlePoint,
    };
  }

  // ==========================================================================
  // SPECIAL ARCHETYPE: SCULPTED HOODED JAWA TRADER
  // ==========================================================================
  if (cfg.archetype === 'jawa') {
    const torso = new THREE.Group();
    torso.name = 'torso';
    group.add(torso);
    const robePts = [
      new THREE.Vector2(0.002, 0),
      new THREE.Vector2(0.34, 0.02),
      new THREE.Vector2(0.28, 0.38),
      new THREE.Vector2(0.22, 0.74),
      new THREE.Vector2(0.145, 0.94),
      new THREE.Vector2(0.002, 0.96),
    ];
    const robe = new THREE.Mesh(makeOutwardLathe(robePts, 14), primaryClothMat);
    robe.castShadow = true;
    robe.receiveShadow = true;
    robe.name = 'torsoMesh';
    torso.add(robe);

    for (const s of [-1, 1]) {
      const strap = buildExtrudedPart(
        [[-0.032, -0.22], [0.032, -0.22], [0.032, 0.22], [-0.032, 0.22]],
        0.38,
        0.008,
        leatherMat
      );
      strap.position.set(0, 0.62, 0.02);
      strap.rotation.z = s * 0.56;
      torso.add(strap);
    }
    const pouch = buildExtrudedPart(
      [[-0.06, -0.05], [0.06, -0.05], [0.055, 0.05], [-0.055, 0.05]],
      0.06,
      0.01,
      leatherMat
    );
    pouch.position.set(-0.24, 0.48, 0.1);
    torso.add(pouch);

    const head = new THREE.Group();
    head.name = 'head';
    head.position.set(0, 0.98, 0);
    torso.add(head);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), primaryClothMat);
    hood.scale.set(0.95, 1.12, 1.18);
    hood.castShadow = true;
    hood.name = 'headMesh';
    head.add(hood);
    const voidFace = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0x050303 }));
    voidFace.position.set(0, -0.01, 0.11);
    head.add(voidFace);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    for (const sx of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), eyeMat);
      eye.position.set(sx, 0.01, 0.225);
      head.add(eye);
    }

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.25, 0.72, 0);
    leftArm.add(buildTaperedLimb(0.054, 0.048, 0.04, 0.34, primaryClothMat, 'upperArmL', 8));
    torso.add(leftArm);
    const rightArm = new THREE.Group();
    rightArm.position.set(0.25, 0.72, 0);
    rightArm.add(buildTaperedLimb(0.054, 0.048, 0.04, 0.34, primaryClothMat, 'upperArmR', 8));
    torso.add(rightArm);

    if (cfg.weapon === 'ion_blaster') {
      const gun = buildExtrudedPart([[-0.03, -0.04], [0.03, -0.04], [0.03, 0.06], [-0.03, 0.06]], 0.34, 0.008, darkMetalMat);
      gun.position.set(0, -0.26, 0.18);
      rightArm.add(gun);
    }
    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, -0.26, 0.38);
    rightArm.add(muzzlePoint);
    return { group, leftArm, rightArm, leftLeg, rightLeg, torso, head, blobShadow, muzzlePoint };
  }

  // ==========================================================================
  // STANDARD HUMANOID SCULPTED PS2 RIG
  // STEP 1: Build complete OPAQUE INNER BASE BODY FIRST
  // ==========================================================================
  const isLady = cfg.archetype === 'citizen_lady';
  const isArmored =
    cfg.archetype === 'bounty_hunter' ||
    cfg.archetype === 'stormtrooper' ||
    cfg.archetype === 'raider' ||
    cfg.archetype === 'raider_captain' ||
    cfg.archetype === 'hooded_hunter';
  const baseBodyMat = isArmored
    ? bodySuitMat
    : cfg.archetype === 'mechanic'
    ? leatherMat
    : primaryClothMat;

  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.y = 0.88;
  group.add(torso);

  // Solid Pelvis Mesh (bridges waist & hips seamlessly so there is NEVER a gap!)
  const pelvisGeo = new THREE.CapsuleGeometry(isLady ? 0.125 : 0.132, isLady ? 0.08 : 0.09, 5, 12);
  pelvisGeo.rotateZ(Math.PI / 2);
  pelvisGeo.scale(1.02, 0.82, 0.78);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, isLady ? primaryClothMat : baseBodyMat);
  pelvisMesh.position.set(0, -0.02, 0);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvisMesh.name = 'pelvisMesh';
  torso.add(pelvisMesh);

  // Solid Athletic Tapered Base Torso (broad shoulders -> muscular ribcage -> narrow waist)
  const torsoPts = isLady
    ? [
        new THREE.Vector2(0.002, -0.06),
        new THREE.Vector2(0.124, -0.02),
        new THREE.Vector2(0.1, 0.16),
        new THREE.Vector2(0.142, 0.4),
        new THREE.Vector2(0.122, 0.51),
        new THREE.Vector2(0.056, 0.56),
        new THREE.Vector2(0.002, 0.57),
      ]
    : [
        new THREE.Vector2(0.002, -0.06),
        new THREE.Vector2(0.138, -0.02),
        new THREE.Vector2(0.118, 0.14),
        new THREE.Vector2(0.175, 0.42),
        new THREE.Vector2(0.155, 0.53),
        new THREE.Vector2(0.066, 0.58),
        new THREE.Vector2(0.002, 0.59),
      ];
  const torsoGeo = makeOutwardLathe(torsoPts, 16);
  torsoGeo.scale(1.16, 1.0, 0.76);
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, baseBodyMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoMesh.name = 'torsoMesh';
  torso.add(torsoMesh);

  // Solid Neck Cylinder seated deeply inside the shoulder collar!
  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.058, 0.16, 10),
    isArmored ? darkMetalMat : skinMat
  );
  neckMesh.position.y = 0.58;
  neckMesh.castShadow = true;
  neckMesh.name = 'neckMesh';
  torso.add(neckMesh);

  // ==========================================================================
  // STEP 2: LAYER ARMOR & CLOTH SLIGHTLY OUTSIDE BASE BODY (+0.02 - 0.05m)
  // ==========================================================================
  if (isArmored) {
    // Broad sculpted chest armor carapace wrapped clearly outside torsoMesh
    const chestPlate = buildExtrudedPart(
      [
        [-0.165, 0.13],
        [0.165, 0.13],
        [0.142, -0.02],
        [0.092, -0.145],
        [-0.092, -0.145],
        [-0.142, -0.02],
      ],
      0.068,
      0.018,
      armorMat,
      'chestArmorFront'
    );
    chestPlate.position.set(0, 0.37, 0.125);
    torso.add(chestPlate);

    // Solid matching back armor plate
    const backPlate = buildExtrudedPart(
      [
        [-0.15, 0.125],
        [0.15, 0.125],
        [0.125, -0.08],
        [-0.125, -0.08],
      ],
      0.048,
      0.014,
      armorMat,
      'chestArmorBack'
    );
    backPlate.position.set(0, 0.38, -0.12);
    torso.add(backPlate);

    // Sculpted abdomen armor segments
    const absPlate = buildExtrudedPart(
      [[-0.105, 0.052], [0.105, 0.052], [0.092, -0.062], [-0.092, -0.062]],
      0.046,
      0.01,
      trimMetalMat,
      'absArmor'
    );
    absPlate.position.set(0, 0.17, 0.122);
    torso.add(absPlate);
  }

  // Sculpted flight-jacket lapels & open collar for grizzled mechanic
  if (cfg.archetype === 'mechanic') {
    for (const side of [-1, 1]) {
      const lapel = buildExtrudedPart(
        [[0, 0.16], [0.075, 0.16], [0.095, -0.18], [0, -0.18]],
        0.048,
        0.01,
        clothMat,
        `lapel_${side > 0 ? 'R' : 'L'}`
      );
      lapel.position.set(side * 0.088, 0.35, 0.128);
      torso.add(lapel);
    }
  }

  // Diagonal Extruded Bandolier with cartridge cells
  if (cfg.hasBandolier) {
    const band = buildExtrudedPart(
      [[-0.03, -0.28], [0.03, -0.28], [0.03, 0.28], [-0.03, 0.28]],
      0.305,
      0.008,
      leatherMat,
      'bandolier'
    );
    band.position.set(0, 0.33, 0.015);
    band.rotation.z = 0.56;
    torso.add(band);
    for (let i = -2; i <= 2; i++) {
      const cell = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.03, 3, 6), trimMetalMat);
      cell.position.set(i * -0.052, 0.33 + i * 0.064, 0.175);
      cell.rotation.z = 0.56;
      torso.add(cell);
    }
  }

  // Sculpted Mini Jetpack Thruster Pack (offset cleanly behind backplate)
  if (cfg.hasJetpack) {
    const pack = new THREE.Group();
    pack.name = 'jetpack';
    pack.position.set(0, 0.36, -0.19);
    torso.add(pack);
    const body = buildExtrudedPart(
      [[-0.125, 0.145], [0.125, 0.145], [0.105, -0.12], [-0.105, -0.12]],
      0.082,
      0.016,
      darkMetalMat
    );
    pack.add(body);
    for (const sx of [-0.09, 0.09]) {
      const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.18, 4, 8), armorMat);
      tube.position.set(sx, 0.01, -0.015);
      pack.add(tube);
      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.065, 8), trimMetalMat);
      nozzle.position.set(sx, -0.145, -0.015);
      pack.add(nozzle);
    }
    const rocketTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 8), trimMetalMat);
    rocketTip.position.set(0, 0.225, -0.015);
    pack.add(rocketTip);
  }

  // Draped Neck Scarf (thick sculpted collar torus)
  if (cfg.hasScarf) {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.038, 8, 16), clothMat);
    scarf.rotation.x = Math.PI / 2 - 0.14;
    scarf.scale.set(1.12, 0.9, 1.0);
    scarf.position.set(0, 0.555, 0.012);
    scarf.castShadow = true;
    torso.add(scarf);
  }

  // Outward-wound Layered Desert Poncho (DoubleSide!)
  if (cfg.hasPoncho) {
    const ponchoPts = [
      new THREE.Vector2(0.37, 0.08),
      new THREE.Vector2(0.33, 0.22),
      new THREE.Vector2(0.25, 0.43),
      new THREE.Vector2(0.105, 0.55),
    ];
    const ponchoGeo = makeOutwardLathe(ponchoPts, 16);
    ponchoGeo.scale(1.08, 1, 0.88);
    ponchoGeo.computeVertexNormals();
    const poncho = new THREE.Mesh(ponchoGeo, clothMat);
    poncho.castShadow = true;
    poncho.name = 'poncho';
    torso.add(poncho);
  }

  // Waist Utility Belt + Beveled Extruded Buckle + Dual Hip Holsters
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.156, 0.105, 16), leatherMat);
  belt.scale.set(1.14, 1, 0.8);
  belt.position.y = 0.04;
  belt.name = 'belt';
  torso.add(belt);

  const buckle = buildExtrudedPart(
    [[-0.048, -0.04], [0.048, -0.04], [0.058, 0], [0.048, 0.04], [-0.048, 0.04], [-0.058, 0]],
    0.03,
    0.008,
    trimMetalMat,
    'belt_buckle'
  );
  buckle.position.set(0, 0.04, 0.132);
  torso.add(buckle);

  let holsterWeapon: THREE.Group | undefined;
  if (cfg.hasHolsters) {
    for (const sx of [-1, 1]) {
      const holster = buildExtrudedPart(
        [[-0.036, 0.085], [0.036, 0.085], [0.025, -0.11], [-0.025, -0.11]],
        0.048,
        0.009,
        leatherMat,
        `holster_${sx > 0 ? 'R' : 'L'}`
      );
      holster.position.set(sx * 0.195, -0.08, 0.02);
      holster.rotation.z = sx * 0.12;
      torso.add(holster);

      if (sx === 1 && cfg.weapon === 'dl18_blaster') {
        const holsteredBuilt = buildStarWarsBlaster('dl18_blaster', tex, {
          energyColor: 0x38bdf8,
          scale: 0.78,
          flashScale: 0.1,
        });
        holsterWeapon = holsteredBuilt.group;
        holsterWeapon.name = 'holsterWeapon';
        // Tuck barrel straight down into right holster, grip protruding up-rear for natural draw
        holsterWeapon.position.set(0.205, 0.022, 0.032);
        holsterWeapon.rotation.set(Math.PI * 0.56, 0.08, 0.12);
        holsterWeapon.visible = true;
        torso.add(holsterWeapon);
      } else {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.068, 0.044), darkMetalMat);
        grip.position.set(sx * 0.2, 0.025, 0.025);
        grip.rotation.x = -0.3;
        torso.add(grip);
      }
    }
  }

  // Secondary Motion Group: Swaying Kama / Coat-tails / Cloak / Overskirt
  const coatTail = new THREE.Group();
  coatTail.name = 'coatTail';
  coatTail.position.y = 0.02;
  torso.add(coatTail);

  if (isLady) {
    const peplum = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.188, 0.16, 14), primaryClothMat);
    peplum.scale.set(1.08, 1, 0.84);
    peplum.position.y = 0.02;
    coatTail.add(peplum);

    const skirtGeo = new THREE.CylinderGeometry(0.138, 0.268, 0.8, 16, 1, true, 0.45, Math.PI * 1.66);
    skirtGeo.scale(1.08, 1, 0.86);
    const skirt = new THREE.Mesh(skirtGeo, primaryClothMat);
    skirt.position.y = -0.4;
    skirt.rotation.y = Math.PI * 0.25;
    skirt.castShadow = true;
    coatTail.add(skirt);
  } else if (cfg.hasKama) {
    for (const sx of [-1, 1]) {
      const flap = buildExtrudedPart(
        [[-0.085, 0], [0.085, 0], [0.115, -0.34], [-0.075, -0.36]],
        0.016,
        0.004,
        clothMat
      );
      flap.position.set(sx * 0.155, -0.02, -0.02);
      flap.rotation.y = sx * 0.95;
      coatTail.add(flap);
    }
    const backFlap = buildExtrudedPart(
      [[-0.15, 0], [0.15, 0], [0.18, -0.38], [-0.18, -0.38]],
      0.018,
      0.004,
      clothMat
    );
    backFlap.position.set(0, -0.02, -0.135);
    backFlap.rotation.x = 0.16;
    coatTail.add(backFlap);
  }

  if (cfg.hasCloak) {
    const capeGeo = new THREE.CylinderGeometry(0.16, 0.37, 0.94, 14, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
    const cape = new THREE.Mesh(capeGeo, clothMat);
    cape.position.set(0, -0.02, -0.12);
    cape.rotation.y = Math.PI;
    cape.rotation.x = 0.18;
    cape.castShadow = true;
    coatTail.add(cape);
  }

  if (cfg.hasScarf) {
    const tail = buildHairLock(0.32, 0.088, 0.02, 0.018, -0.025, clothMat);
    tail.position.set(0.055, 0.49, -0.145);
    tail.rotation.set(Math.PI * 0.56, 0.1, 0.08);
    coatTail.add(tail);
  }

  // ==========================================================================
  // SCULPTED HEAD / OUTWARD-WOUND HELMET / T-VISOR
  // ==========================================================================
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = 0.74;
  torso.add(head);

  if (cfg.archetype === 'bounty_hunter' || cfg.archetype === 'stormtrooper') {
    // Solid inner under-head inside helmet so no gap ever shows underneath jaw!
    const innerHead = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10), darkMetalMat);
    innerHead.scale.set(0.95, 1.05, 1.0);
    innerHead.name = 'headMesh';
    head.add(innerHead);

    // Outward-wound Mandalorian / Trooper Helmet Shell (bottom -> top points!)
    const helmPts = [
      new THREE.Vector2(0.095, -0.132),
      new THREE.Vector2(0.122, -0.105),
      new THREE.Vector2(0.134, -0.02),
      new THREE.Vector2(0.132, 0.072),
      new THREE.Vector2(0.09, 0.138),
      new THREE.Vector2(0.002, 0.156),
    ];
    const helmGeo = makeOutwardLathe(helmPts, 18);
    helmGeo.scale(0.98, 1.04, 1.1);
    helmGeo.computeVertexNormals();
    const helmet = new THREE.Mesh(helmGeo, armorMat);
    helmet.castShadow = true;
    helmet.receiveShadow = true;
    helmet.name = 'helmetShell';
    head.add(helmet);

    // Sharp beveled Mandalore T-Visor seated cleanly outside helmet front (+0.135)
    const tVisor = buildExtrudedPart(
      [
        [-0.1, 0.044],
        [0.1, 0.044],
        [0.096, 0.004],
        [0.024, 0.004],
        [0.02, -0.092],
        [-0.02, -0.092],
        [-0.024, 0.004],
        [-0.096, 0.004],
      ],
      0.036,
      0.006,
      visorMat,
      'tVisor'
    );
    tVisor.position.set(0, -0.008, 0.132);
    head.add(tVisor);

    // Helmet brow overhang ridge for crisp PS2 silhouette
    const brow = buildExtrudedPart(
      [[-0.115, 0.018], [0.115, 0.018], [0.108, -0.016], [-0.108, -0.016]],
      0.04,
      0.006,
      trimMetalMat,
      'helmetBrow'
    );
    brow.position.set(0, 0.044, 0.136);
    head.add(brow);

    if (cfg.archetype === 'stormtrooper') {
      // Iconic Stormtrooper black mouth aerator filter traps & cheek trapezoids
      const mouthGrill = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.026, 0.02), visorMat);
      mouthGrill.position.set(0, -0.058, 0.134);
      head.add(mouthGrill);

      for (const sx of [-1, 1]) {
        const aeratorRib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.016), visorMat);
        aeratorRib.position.set(sx * 0.042, -0.038, 0.132);
        head.add(aeratorRib);
      }
    }

    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.036, 10), trimMetalMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx * 0.132, -0.015, 0.01);
      head.add(cap);
    }

    if (cfg.hasCrest) {
      const fin = buildExtrudedPart(
        [[-0.02, -0.04], [0.1, -0.02], [0.06, 0.085], [-0.08, 0.065]],
        0.026,
        0.006,
        trimMetalMat
      );
      fin.rotation.y = Math.PI / 2;
      fin.position.set(0, 0.145, 0);
      head.add(fin);
    }

    if (cfg.hasRangefinder) {
      const rfStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.22, 6), trimMetalMat);
      rfStalk.position.set(0.145, 0.1, 0.015);
      head.add(rfStalk);
      const rfHead = buildExtrudedPart(
        [[-0.038, -0.014], [0.022, -0.014], [0.022, 0.015], [-0.038, 0.015]],
        0.024,
        0.004,
        darkMetalMat
      );
      rfHead.position.set(0.125, 0.21, 0.015);
      head.add(rfHead);
      const rfLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.009, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      rfLight.position.set(0.09, 0.21, 0.026);
      head.add(rfLight);
    }
  } else if (cfg.archetype === 'raider' || cfg.archetype === 'raider_captain' || cfg.archetype === 'hooded_hunter') {
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 12), primaryClothMat);
    cranium.scale.set(0.95, 1.15, 1.08);
    cranium.castShadow = true;
    cranium.name = 'headMesh';
    head.add(cranium);

    if (cfg.hasHood) {
      const hoodGeo = new THREE.SphereGeometry(0.17, 14, 10, -Math.PI * 0.25, Math.PI * 1.5, 0, Math.PI * 0.72);
      const hood = new THREE.Mesh(hoodGeo, clothMat);
      hood.position.set(0, 0.01, -0.02);
      hood.rotation.x = -0.22;
      head.add(hood);
    }

    const mask = buildExtrudedPart(
      [[-0.085, 0.052], [0.085, 0.052], [0.068, -0.078], [-0.068, -0.078]],
      0.095,
      0.012,
      armorMat
    );
    mask.position.set(0, -0.04, 0.078);
    head.add(mask);

    const visor = buildExtrudedPart(
      [[-0.095, 0.024], [0.095, 0.024], [0.084, -0.024], [-0.084, -0.024]],
      0.038,
      0.005,
      visorMat
    );
    visor.position.set(0, 0.025, 0.122);
    head.add(visor);

    if (cfg.hasCrest) {
      const crest = buildExtrudedPart(
        [[-0.04, -0.04], [0.12, -0.02], [0.08, 0.115], [-0.08, 0.08]],
        0.028,
        0.006,
        trimMetalMat
      );
      crest.rotation.y = Math.PI / 2;
      crest.position.set(0, 0.135, 0);
      head.add(crest);
    }
  } else {
    // Sculpted Organic PS2 Head: tapered jaw/chin + brow ridge + nose bridge + ears + painterly 256px face!
    const faceTex = getFaceTexture({
      skinHex: skin,
      eyeHex,
      browHex: hairHex,
      stubble: cfg.stubble,
      scar: cfg.scar,
      feminine: cfg.feminine,
      weathered: cfg.weathered,
    });
    const faceMat = new THREE.MeshPhongMaterial({
      map: faceTex,
      specular: 0x3b261c,
      shininess: 6,
      side: THREE.FrontSide,
      emissive: new THREE.Color(0x1f140d),
      emissiveIntensity: 0.08,
    });
    const headGeo = new THREE.SphereGeometry(0.112, 18, 14);
    const pos = headGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Face points along +X on SphereGeometry before -PI/2 Y rotation
      const faceDot = x / 0.112;
      if (y < 0) {
        const t = Math.min(1, -y / 0.112);
        z *= 1 - t * 0.4; // tapered jaw
        x *= 1 - t * 0.2;
        if (faceDot > 0.35) x += t * 0.022; // sculpted chin
      }
      // Subtle sculpted brow ridge & nose bridge along +X center
      if (faceDot > 0.7 && Math.abs(z) < 0.028 && y > -0.04 && y < 0.045) {
        x += (1 - Math.abs(z) / 0.028) * 0.015;
      }
      pos.setXYZ(i, x * 1.06, y * 1.15, z);
    }
    headGeo.computeVertexNormals();
    const cranium = new THREE.Mesh(headGeo, faceMat);
    cranium.rotation.y = -Math.PI / 2;
    cranium.castShadow = true;
    cranium.name = 'headMesh';
    head.add(cranium);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), skinMat);
      ear.scale.set(0.45, 1.12, 0.75);
      ear.position.set(sx * 0.106, -0.005, -0.006);
      head.add(ear);
    }

    const hairMat = new THREE.MeshPhongMaterial({
      color: hairHex,
      specular: 0x6b563c,
      shininess: 16,
      side: THREE.FrontSide,
    });
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    cap.position.set(0, 0.016, -0.012);
    cap.rotation.x = -0.25;
    head.add(cap);

    if (isLady) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), hairMat);
      bun.position.set(0, 0.048, -0.112);
      head.add(bun);
      const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.011, 6, 16), trimMetalMat);
      circlet.rotation.x = Math.PI / 2 - 0.34;
      circlet.position.set(0, 0.06, -0.005);
      head.add(circlet);
    } else {
      for (let i = -2; i <= 2; i++) {
        const lock = buildHairLock(0.13, 0.046, 0.022, 0.018, 0.02, hairMat);
        lock.position.set(i * 0.036, 0.095, 0.01);
        lock.rotation.set(0.32, -i * 0.14, -i * 0.18);
        head.add(lock);
      }
    }

    if (cfg.hasGoggles) {
      for (const gx of [-0.044, 0.044]) {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), trimMetalMat);
        rim.rotation.x = Math.PI / 2 - 0.22;
        rim.position.set(gx, 0.072, 0.112);
        head.add(rim);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 8), visorMat);
        lens.position.set(gx, 0.076, 0.129);
        lens.rotation.x = -0.22;
        head.add(lens);
      }
    }

    if (cfg.hasSpacerHat) {
      // Iconic Outer Rim wide-brimmed leather/canvas spacer hat covering the head cleanly
      const hatGroup = new THREE.Group();
      hatGroup.name = 'spacerHat';
      hatGroup.position.set(0, 0.088, -0.008);
      hatGroup.rotation.x = -0.08;
      head.add(hatGroup);

      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.245, 0.268, 0.022, 18),
        leatherMat
      );
      brim.scale.set(1.06, 1.0, 1.18);
      brim.castShadow = true;
      brim.receiveShadow = true;
      hatGroup.add(brim);

      const crown = new THREE.Mesh(
        makeOutwardLathe(
          [
            new THREE.Vector2(0.116, 0.006),
            new THREE.Vector2(0.132, 0.015),
            new THREE.Vector2(0.122, 0.095),
            new THREE.Vector2(0.096, 0.145),
            new THREE.Vector2(0.004, 0.156),
          ],
          16
        ),
        clothMat
      );
      crown.scale.set(0.98, 1.0, 1.08);
      crown.castShadow = true;
      hatGroup.add(crown);

      const hatBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.131, 0.135, 0.028, 16),
        trimMetalMat
      );
      hatBand.scale.set(0.99, 1.0, 1.09);
      hatBand.position.y = 0.03;
      hatGroup.add(hatBand);

      // Subtle brow buckle & front lip tilt
      const bandClasp = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.034, 0.018),
        darkMetalMat
      );
      bandClasp.position.set(0.068, 0.03, 0.126);
      bandClasp.rotation.y = 0.45;
      hatGroup.add(bandClasp);
    }
  }

  // ==========================================================================
  // STEP 3: 2-BONE ARTICULATED ARMS (shoulderPivot -> upperArm -> elbowPivot -> forearm -> hand)
  // ==========================================================================
  const buildArm = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';
    const arm = new THREE.Group();
    arm.name = `shoulderPivot${label}`;
    arm.position.set(side * (isLady ? 0.175 : 0.225), 0.47, 0);
    torso.add(arm);

    // Solid rounded deltoid cap bridging shoulder socket seamlessly
    const deltoid = new THREE.Mesh(
      new THREE.SphereGeometry(isLady ? 0.052 : 0.072, 10, 8),
      isLady ? skinMat : baseBodyMat
    );
    deltoid.name = `deltoid${label}`;
    deltoid.castShadow = true;
    arm.add(deltoid);

    // Solid opaque upper arm limb (outward-wound LatheGeometry!)
    const upperMat = isLady ? skinMat : baseBodyMat;
    arm.add(
      buildTaperedLimb(
        isLady ? 0.044 : 0.064,
        isLady ? 0.038 : 0.056,
        isLady ? 0.03 : 0.046,
        0.26,
        upperMat,
        `upperArm${label}`,
        10
      )
    );

    if (isArmored) {
      // Pauldron layered clearly outside deltoid (+0.035m radius!)
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        side === -1 && cfg.archetype === 'raider_captain' ? trimMetalMat : armorMat
      );
      pauldron.scale.set(1.08, 0.9, 1.12);
      pauldron.position.set(side * 0.025, 0.015, 0);
      pauldron.rotation.z = -side * 0.45;
      pauldron.castShadow = true;
      pauldron.name = `pauldron${label}`;
      arm.add(pauldron);

      const flange = buildExtrudedPart(
        [[-0.065, 0], [0.065, 0], [0.078, -0.042], [-0.078, -0.042]],
        0.02,
        0.004,
        trimMetalMat
      );
      flange.position.set(side * 0.075, -0.03, 0);
      flange.rotation.y = Math.PI / 2;
      flange.rotation.z = side * 0.25;
      arm.add(flange);
    }

    // Elbow Pivot (2-bone hinge!)
    const forearm = new THREE.Group();
    forearm.name = `elbowPivot${label}`;
    forearm.position.y = -0.25;
    arm.add(forearm);

    const elbowBall = new THREE.Mesh(
      new THREE.SphereGeometry(isLady ? 0.032 : 0.046, 8, 6),
      isLady ? skinMat : baseBodyMat
    );
    forearm.add(elbowBall);

    // Solid opaque forearm + armored bracer layered slightly outside
    forearm.add(
      buildTaperedLimb(
        isLady ? 0.034 : 0.052,
        isLady ? 0.031 : 0.048,
        isLady ? 0.025 : 0.038,
        0.23,
        isLady ? skinMat : baseBodyMat,
        `forearm${label}`,
        10
      )
    );
    if (isArmored) {
      const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.14, 10), armorMat);
      bracer.position.y = -0.11;
      bracer.castShadow = true;
      forearm.add(bracer);
    }

    const hand = new THREE.Mesh(
      new THREE.CapsuleGeometry(isLady ? 0.025 : 0.036, 0.035, 4, 8),
      isLady ? skinMat : leatherMat
    );
    hand.position.set(0, -0.245, 0.008);
    hand.name = `hand${label}`;
    forearm.add(hand);

    return { arm, forearm };
  };

  const lArmObj = buildArm(-1);
  const rArmObj = buildArm(1);

  let muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.24, 0.34);
  let builtWeapon: BuiltBlaster | undefined;

  if (cfg.weapon === 'dl18_blaster' || cfg.weapon === 'e11_blaster' || cfg.weapon === 'carbine') {
    const energyColor =
      cfg.weapon === 'dl18_blaster'
        ? 0x38bdf8
        : cfg.weapon === 'e11_blaster'
        ? 0xff453a
        : 0xf97316;
    builtWeapon = buildStarWarsBlaster(cfg.weapon, tex, {
      energyColor,
      scale: 0.96,
      flashScale: cfg.weapon === 'carbine' ? 1.25 : 1.0,
    });
    // CRITICAL ALIGNMENT: Rotate +PI/2 around X so barrel (+Z local) aligns down forearm (-Y).
    // When arm raises straight forward (arm.rotation.x = -PI/2), barrel points DEAD FORWARD (+Z),
    // top scope points UP (+Y), and grip rests straight down into the palm (-Y)!
    builtWeapon.group.position.set(0, -0.265, 0.025);
    builtWeapon.group.rotation.x = Math.PI / 2;
    rArmObj.forearm.add(builtWeapon.group);
    muzzlePoint = builtWeapon.muzzlePoint;
  } else if (cfg.weapon === 'wrench') {
    const wrench = buildExtrudedPart(
      [[-0.024, -0.024], [0.024, -0.024], [0.024, 0.024], [-0.024, 0.024]],
      0.36,
      0.004,
      trimMetalMat
    );
    wrench.position.set(0, -0.24, 0.16);
    rArmObj.forearm.add(wrench);
    rArmObj.arm.rotation.x = -0.45;
    rArmObj.forearm.rotation.x = -0.5;
    rArmObj.forearm.add(muzzlePoint);
  } else if (cfg.weapon === 'parasol' || cfg.hasParasol) {
    rArmObj.arm.rotation.x = -0.82;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.94, 6), leatherMat);
    pole.position.set(0, -0.35, 0.32);
    pole.rotation.x = 0.55;
    rArmObj.arm.add(pole);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 0.19, 14, 1, true),
      new THREE.MeshPhongMaterial({
        color: 0x7c4f42,
        map: tex.tapestryBanner,
        side: THREE.DoubleSide,
        shininess: 6,
      })
    );
    canopy.position.set(0, 0.06, 0.55);
    canopy.rotation.x = 0.55;
    canopy.castShadow = true;
    rArmObj.arm.add(canopy);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 6), trimMetalMat);
    finial.position.set(0, 0.15, 0.6);
    finial.rotation.x = 0.55;
    rArmObj.arm.add(finial);
    rArmObj.forearm.add(muzzlePoint);
  } else {
    rArmObj.forearm.add(muzzlePoint);
  }

  // ==========================================================================
  // STEP 4: 2-BONE ARTICULATED LEGS (hipPivot -> thigh -> kneePivot -> shin -> boot)
  // ==========================================================================
  const legBaseMat = isLady ? skinMat : baseBodyMat;

  const buildLeg = (side: -1 | 1) => {
    const label = side < 0 ? 'L' : 'R';
    const leg = new THREE.Group();
    leg.name = `hipPivot${label}`;
    leg.position.set(side * (isLady ? 0.088 : 0.102), 0.86, 0);
    group.add(leg);

    // Solid hip ball joint inside pelvis
    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(isLady ? 0.062 : 0.078, 10, 8), legBaseMat);
    leg.add(hipBall);

    // Athletic tapered thigh (wide quads tapering to knee!)
    leg.add(
      buildTaperedLimb(
        isLady ? 0.066 : 0.088,
        isLady ? 0.058 : 0.078,
        isLady ? 0.044 : 0.058,
        0.41,
        legBaseMat,
        `thigh${label}`,
        12
      )
    );

    if (isArmored) {
      // Curved thigh armor plate layered slightly outside front quad (+0.025m)
      const thighPlate = buildExtrudedPart(
        [[-0.064, 0.1], [0.064, 0.1], [0.052, -0.11], [-0.052, -0.11]],
        0.04,
        0.01,
        armorMat,
        `thighArmor${label}`
      );
      thighPlate.position.set(0, -0.19, 0.065);
      leg.add(thighPlate);
    }

    // Knee Pivot (2-bone hinge: bends backward with +rotation.x!)
    const shin = new THREE.Group();
    shin.name = `kneePivot${label}`;
    shin.position.y = -0.4;
    leg.add(shin);

    const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(isLady ? 0.046 : 0.058, 8, 6), legBaseMat);
    shin.add(kneeBall);

    // Solid tapered calf / shin
    shin.add(
      buildTaperedLimb(
        isLady ? 0.046 : 0.062,
        isLady ? 0.044 : 0.06,
        isLady ? 0.032 : 0.044,
        0.4,
        legBaseMat,
        `shin${label}`,
        12
      )
    );

    if (isArmored) {
      // Sculpted knee pad + front shin greave layered outside base shin
      const kneePad = buildExtrudedPart(
        [[-0.046, 0.046], [0.046, 0.046], [0.038, -0.044], [-0.038, -0.044]],
        0.032,
        0.008,
        trimMetalMat,
        `kneePad${label}`
      );
      kneePad.position.set(0, -0.008, 0.06);
      shin.add(kneePad);

      const greave = buildExtrudedPart(
        [[-0.05, 0.12], [0.05, 0.12], [0.042, -0.13], [-0.042, -0.13]],
        0.034,
        0.008,
        armorMat,
        `greave${label}`
      );
      greave.position.set(0, -0.18, 0.055);
      shin.add(greave);
    }

    const boot = buildSculptedBoot(leatherMat, armorMat, isArmored, label);
    boot.position.set(0, -0.42, 0);
    shin.add(boot);

    return { leg, shin };
  };

  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  if (cfg.scale && cfg.scale !== 1) {
    group.scale.setScalar(cfg.scale);
  }

  return {
    group,
    leftArm: lArmObj.arm,
    rightArm: rArmObj.arm,
    leftForearm: lArmObj.forearm,
    rightForearm: rArmObj.forearm,
    leftLeg: lLeg.leg,
    rightLeg: rLeg.leg,
    leftShin: lLeg.shin,
    rightShin: rLeg.shin,
    torso,
    head,
    coatTail,
    blobShadow,
    muzzlePoint,
    handWeapon: builtWeapon?.group,
    holsterWeapon,
    gunSlide: builtWeapon?.gunSlide,
    muzzleFlash: builtWeapon?.muzzleFlash,
    energyBarMat: builtWeapon?.energyBarMat,
    ventOrigins: builtWeapon?.ventOrigins,
  };
}

/**
 * Lightweight debug check verifying opaque visibility, bounding box extents,
 * and valid articulated knee/elbow pivots.
 */
export function validateCharacterRig(label: string, rig: JointedActorRig): {
  ok: boolean;
  meshCount: number;
  hiddenCount: number;
  size: [number, number, number];
  hasKnees: boolean;
  hasElbows: boolean;
} {
  rig.group.updateMatrixWorld(true);
  let meshCount = 0;
  let hiddenCount = 0;
  rig.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      meshCount++;
      if (!o.visible) hiddenCount++;
    }
  });
  const box = new THREE.Box3().setFromObject(rig.group);
  const sz = new THREE.Vector3();
  box.getSize(sz);
  const hasKnees = Boolean(rig.leftShin && rig.rightShin);
  const hasElbows = Boolean(rig.leftForearm && rig.rightForearm);
  const ok = hiddenCount === 0 && sz.y > 0.8 && sz.x > 0.3 && sz.z > 0.25 && meshCount > 0;
  return {
    ok,
    meshCount,
    hiddenCount,
    size: [Number(sz.x.toFixed(2)), Number(sz.y.toFixed(2)), Number(sz.z.toFixed(2))],
    hasKnees,
    hasElbows,
  };
}
