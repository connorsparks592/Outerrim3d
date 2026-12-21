import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { getClothTexture } from './characterTextures';

let cachedWoodTex: THREE.CanvasTexture | null = null;
function getWoodGripTexture(): THREE.CanvasTexture {
  if (cachedWoodTex) return cachedWoodTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5a341f';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const wave = Math.sin(y * 0.08) * 14 + Math.sin(y * 0.23) * 6;
      ctx.fillStyle = y % 6 === 0 ? 'rgba(32,16,8,0.34)' : 'rgba(128,82,48,0.22)';
      ctx.fillRect(0, y, 256, 2);
      ctx.fillStyle = 'rgba(25,12,6,0.18)';
      ctx.fillRect((y * 7 + wave) % 256, y, 38, 2);
    }
    // Checkered diamond grip stippling
    ctx.strokeStyle = 'rgba(18,10,5,0.4)';
    ctx.lineWidth = 1.5;
    for (let i = -256; i < 512; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 256, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  cachedWoodTex = t;
  return t;
}

export type BlasterKind = 'dl18_blaster' | 'e11_blaster' | 'carbine';

export interface BuiltBlaster {
  group: THREE.Group;
  gunSlide: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Group;
  energyBarMat: THREE.MeshBasicMaterial;
  scopeLensMat: THREE.MeshBasicMaterial;
  ventOrigins: THREE.Object3D[];
}

export interface BuiltFpvViewmodel extends BuiltBlaster {
  rightHand: THREE.Group;
  leftHand: THREE.Group;
  muzzleLight: THREE.PointLight;
}

/**
 * Helper: outward-winding LatheGeometry (strictly ascending Y so FrontSide normals always face out).
 */
function makeOutwardLathe(pts: Array<[number, number]>, segs = 12): THREE.LatheGeometry {
  const sorted = [...pts].sort((a, b) => a[1] - b[1]);
  const vecs = sorted.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(vecs, segs);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: beveled extruded hard-surface weapon profile centered along Z.
 */
function makeBeveledProfile(
  pts: Array<[number, number]>,
  depth: number,
  bevel: number,
  mat: THREE.Material,
  name = ''
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  if (name) mesh.name = name;
  return mesh;
}

/**
 * Crossed-quad star muzzle flash (hidden until fired; briefly scaled/rotated on each shot).
 */
function buildMuzzleFlash(colorHex: number, tex: TextureLibrary, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.visible = false;
  g.name = 'muzzleFlash';

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    map: tex.blasterGlow,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  // Forward flame cone
  const coneGeo = new THREE.ConeGeometry(0.068 * scale, 0.24 * scale, 8, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, 0.1 * scale);
  const cone = new THREE.Mesh(coneGeo, coreMat);
  g.add(cone);

  // Two crossed flare planes perpendicular to barrel
  const starGeo = new THREE.PlaneGeometry(0.26 * scale, 0.26 * scale);
  const p1 = new THREE.Mesh(starGeo, glowMat);
  p1.position.z = 0.025 * scale;
  g.add(p1);

  const p2 = new THREE.Mesh(starGeo, glowMat);
  p2.position.z = 0.025 * scale;
  p2.rotation.z = Math.PI / 4;
  p2.scale.setScalar(0.84);
  g.add(p2);

  // Elongated side-flash wing
  const wingGeo = new THREE.PlaneGeometry(0.32 * scale, 0.11 * scale);
  const w1 = new THREE.Mesh(wingGeo, glowMat);
  w1.position.z = 0.04 * scale;
  w1.rotation.y = Math.PI / 2;
  g.add(w1);

  const w2 = new THREE.Mesh(wingGeo, glowMat);
  w2.position.z = 0.04 * scale;
  w2.rotation.y = Math.PI / 2;
  w2.rotation.x = Math.PI / 2;
  g.add(w2);

  return g;
}

/**
 * Shared sculptural Star Wars blaster builder.
 * Local space convention:
 *   - Grip center near origin (0, 0, 0) so the hand wraps cleanly around it
 *   - Barrel points straight along +Z
 *   - Top sight/scope faces +Y
 *   - Grip descends along -Y
 */
export function buildStarWarsBlaster(
  kind: BlasterKind,
  tex: TextureLibrary,
  opts?: {
    energyColor?: number;
    scale?: number;
    flashScale?: number;
    highDetail?: boolean;
  }
): BuiltBlaster {
  const isDl18 = kind === 'dl18_blaster';
  const isE11 = kind === 'e11_blaster';
  const isCarbine = kind === 'carbine';
  const highDetail = opts?.highDetail ?? false;
  const energyHex = opts?.energyColor ?? (isDl18 ? 0x38bdf8 : isE11 ? 0xff453a : 0xf97316);

  const group = new THREE.Group();
  group.name = `weapon_${kind}`;

  const gunSlide = new THREE.Group();
  gunSlide.name = 'gunSlide';
  group.add(gunSlide);

  // Tuned PS2-remaster metallic & wood materials
  const bodyMat = new THREE.MeshPhongMaterial({
    color: isE11 ? 0x1f2329 : isCarbine ? 0x453b34 : 0x2d333d,
    map: tex.metalPlating,
    specular: isE11 ? 0xcbd5e1 : 0xdbeafe,
    shininess: isE11 ? 56 : 74,
  });
  const silverMat = new THREE.MeshPhongMaterial({
    color: isCarbine ? 0xa3855d : 0xa5b1c2,
    map: tex.metalPlating,
    specular: 0xf8fafc,
    shininess: 96,
  });
  const brassMat = new THREE.MeshPhongMaterial({
    color: 0xc89a4a,
    map: tex.metalPlating,
    specular: 0xfef3c7,
    shininess: 82,
  });
  const woodTex = getWoodGripTexture();
  const gripMat = new THREE.MeshPhongMaterial({
    color: isE11 ? 0x262930 : isCarbine ? 0xc09574 : 0xd4a47e,
    map: isE11 ? tex.metalPlating : woodTex,
    specular: isE11 ? 0x4b5563 : 0x3b2618,
    shininess: isE11 ? 26 : 16,
  });
  const guardMat = new THREE.MeshPhongMaterial({
    color: isE11 ? 0x1f2329 : isCarbine ? 0x453b34 : 0x2d333d,
    map: tex.metalPlating,
    specular: 0xdbeafe,
    shininess: 68,
    side: THREE.DoubleSide,
  });
  const energyBarMat = new THREE.MeshBasicMaterial({ color: energyHex });
  const scopeLensMat = new THREE.MeshBasicMaterial({ color: isDl18 ? 0x7dd3fc : energyHex, side: THREE.DoubleSide });
  const darkBoreMat = new THREE.MeshBasicMaterial({ color: 0x05070a, side: THREE.DoubleSide });

  const segs = highDetail ? 14 : 10;

  // --- 1. Contoured Grip & Trigger Guard ---
  const gripProfile: Array<[number, number]> = [
    [-0.014, 0.025],
    [0.026, 0.025],
    [0.012, -0.072],
    [-0.018, -0.088],
    [-0.036, -0.076],
    [-0.024, -0.01],
  ];
  const gripMesh = makeBeveledProfile(gripProfile, 0.026, 0.005, gripMat, 'blaster_grip');
  gripMesh.rotation.y = Math.PI / 2;
  gripMesh.position.set(0, -0.014, -0.002);
  gunSlide.add(gripMesh);

  // Brass pommel cap
  const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.012, 0.044), isE11 ? bodyMat : brassMat);
  pommel.position.set(0, -0.098, -0.02);
  pommel.rotation.x = 0.25;
  gunSlide.add(pommel);

  // Sculpted side grip panels / rivets
  for (const sx of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.068, 0.028), gripMat);
    panel.position.set(sx * 0.017, -0.046, -0.012);
    panel.rotation.x = 0.24;
    gunSlide.add(panel);
    if (highDetail) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.008, 6), brassMat);
      rivet.rotation.z = Math.PI / 2;
      rivet.position.set(sx * 0.02, -0.035, -0.008);
      gunSlide.add(rivet);
      const rivet2 = rivet.clone();
      rivet2.position.set(sx * 0.02, -0.065, -0.016);
      gunSlide.add(rivet2);
    }
  }

  // Trigger guard loop & curved trigger blade
  const guardPts: Array<[number, number]> = [
    [0.012, 0.006],
    [0.066, 0.006],
    [0.064, -0.03],
    [0.01, -0.03],
    [0.012, -0.02],
    [0.054, -0.02],
    [0.056, -0.002],
    [0.012, -0.002],
  ];
  const guard = makeBeveledProfile(guardPts, 0.012, 0.002, guardMat, 'trigger_guard');
  guard.rotation.y = Math.PI / 2;
  guard.position.set(0, 0.008, 0.01);
  gunSlide.add(guard);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.01), silverMat);
  trigger.position.set(0, -0.002, 0.032);
  trigger.rotation.x = -0.35;
  gunSlide.add(trigger);

  // --- 2. Main Sculpted Receiver Housing ---
  const recLen = isCarbine ? 0.25 : isE11 ? 0.24 : 0.165;
  const recZ = isCarbine ? 0.09 : isE11 ? 0.085 : 0.055;
  const recProfile: Array<[number, number]> = [
    [-recLen * 0.55, 0.0],
    [recLen * 0.52, 0.0],
    [recLen * 0.58, 0.018],
    [recLen * 0.45, 0.054],
    [-recLen * 0.35, 0.056],
    [-recLen * 0.58, 0.042],
    [-recLen * 0.62, 0.018],
  ];
  const receiver = makeBeveledProfile(recProfile, 0.036, 0.006, bodyMat, 'weapon_receiver');
  receiver.rotation.y = Math.PI / 2;
  receiver.position.set(0, 0.006, recZ);
  gunSlide.add(receiver);

  // Top metallic rail spine
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.012, recLen * 0.92),
    isDl18 ? silverMat : bodyMat
  );
  rail.position.set(0, 0.066, recZ + 0.005);
  gunSlide.add(rail);

  // Side radiator vents & greeblies
  const ventOrigins: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const ventBlock = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, recLen * 0.42), silverMat);
    ventBlock.position.set(sx * 0.024, 0.034, recZ + 0.012);
    gunSlide.add(ventBlock);

    const vObj = new THREE.Object3D();
    vObj.position.set(sx * 0.034, 0.038, recZ + 0.018);
    gunSlide.add(vObj);
    ventOrigins.push(vObj);
  }

  // Diegetic energy power cell (glows brighter when charged, shifts color in App.tsx!)
  const cellHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.024, isE11 ? 0.072 : 0.058),
    bodyMat
  );
  if (isE11) {
    // Classic Stormtrooper left-side magazine housing
    cellHousing.position.set(-0.044, 0.032, recZ + 0.025);
  } else {
    cellHousing.position.set(0, 0.028, recZ + recLen * 0.2);
  }
  gunSlide.add(cellHousing);

  const energyStrip = new THREE.Mesh(
    new THREE.BoxGeometry(isE11 ? 0.02 : 0.052, 0.01, isE11 ? 0.054 : 0.044),
    energyBarMat
  );
  energyStrip.name = 'energyBar';
  if (isE11) {
    energyStrip.position.set(-0.058, 0.032, recZ + 0.025);
  } else {
    energyStrip.position.set(0, 0.032, recZ + recLen * 0.2);
  }
  gunSlide.add(energyStrip);

  // Side charge indicator bar (visible right in front of the eye in 1st-person!)
  if (isDl18) {
    const rearCellGlow = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.007, 0.014), energyBarMat);
    rearCellGlow.position.set(0, 0.052, recZ - recLen * 0.56);
    gunSlide.add(rearCellGlow);
  }

  // Rear hammer / bolt knob
  const hammer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.012, 0.028, 8),
    silverMat
  );
  hammer.rotation.x = Math.PI / 2;
  hammer.position.set(0, 0.032, recZ - recLen * 0.64);
  gunSlide.add(hammer);

  // --- 3. Sculpted Fluted Barrel, Cooling Fins & Flared Flash Suppressor ---
  const barrelLen = isCarbine ? 0.34 : isE11 ? 0.28 : 0.165;
  const barrelStartZ = recZ + recLen * 0.52;
  const barrelY = 0.038;

  const barrelPts: Array<[number, number]> = [
    [0.019, 0],
    [0.019, barrelLen * 0.22],
    [0.015, barrelLen * 0.28],
    [0.015, barrelLen * 0.86],
    [0.021, barrelLen * 0.9],
    [0.024, barrelLen],
    [0.012, barrelLen + 0.002],
  ];
  const barrelGeo = makeOutwardLathe(barrelPts, segs);
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, isCarbine ? brassMat : silverMat);
  barrel.position.set(0, barrelY, barrelStartZ);
  barrel.name = 'weapon_barrel';
  gunSlide.add(barrel);

  // Barrel cooling fins / T-tracks
  const finCount = isCarbine ? 5 : isE11 ? 6 : 3;
  for (let i = 0; i < finCount; i++) {
    const fz = barrelStartZ + barrelLen * (0.16 + (i / finCount) * 0.62);
    const fin = new THREE.Mesh(
      new THREE.CylinderGeometry(isE11 ? 0.025 : 0.022, isE11 ? 0.025 : 0.022, 0.014, segs),
      bodyMat
    );
    fin.rotation.x = Math.PI / 2;
    fin.position.set(0, barrelY, fz);
    gunSlide.add(fin);
  }

  // Flared flash suppressor / muzzle cone
  const tipZ = barrelStartZ + barrelLen;
  const suppressorPts: Array<[number, number]> = [
    [0.018, 0],
    [0.026, 0.012],
    [0.03, 0.044],
    [0.024, 0.046],
  ];
  const suppGeo = makeOutwardLathe(suppressorPts, segs);
  suppGeo.rotateX(Math.PI / 2);
  const suppressor = new THREE.Mesh(suppGeo, isDl18 ? brassMat : bodyMat);
  suppressor.position.set(0, barrelY, tipZ - 0.006);
  gunSlide.add(suppressor);

  // Recessed dark bore face
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), darkBoreMat);
  bore.position.set(0, barrelY, tipZ + 0.041);
  gunSlide.add(bore);

  // Inner glowing plasma ring at barrel crown
  const muzzleGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.021, 0.0038, 6, 12),
    energyBarMat
  );
  muzzleGlowRing.position.set(0, barrelY, tipZ + 0.038);
  gunSlide.add(muzzleGlowRing);

  // --- 4. Iconic Optical Scope / Holo-Sight ---
  const scope = new THREE.Group();
  if (isDl18) {
    // Classic side-mounted DL-18/DL-44 offset macro-scope
    scope.position.set(0.022, 0.088, recZ + 0.008);
  } else {
    scope.position.set(0, 0.095, recZ + 0.012);
  }
  gunSlide.add(scope);

  // Scope mounting struts
  for (const sz of [-0.036, 0.036]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.014), bodyMat);
    strut.position.set(isDl18 ? -0.008 : 0, -0.016, sz);
    scope.add(strut);
  }

  // Tapered scope tube (outward lathe)
  const scopePts: Array<[number, number]> = [
    [0.018, -0.072],
    [0.014, -0.056],
    [0.012, -0.01],
    [0.014, 0.054],
    [0.019, 0.078],
  ];
  const scopeGeo = makeOutwardLathe(scopePts, segs);
  scopeGeo.rotateX(Math.PI / 2);
  const scopeBody = new THREE.Mesh(scopeGeo, bodyMat);
  scope.add(scopeBody);

  // Scope lens glow (front & rear reticle glint)
  const lensGeo = new THREE.CircleGeometry(0.013, 10);
  const frontLens = new THREE.Mesh(lensGeo, scopeLensMat);
  frontLens.position.z = 0.079;
  scope.add(frontLens);

  const rearLens = new THREE.Mesh(lensGeo, scopeLensMat);
  rearLens.rotation.y = Math.PI;
  rearLens.position.z = -0.073;
  scope.add(rearLens);

  // Brass elevation dial turret
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 8), brassMat);
  turret.position.set(0, 0.016, 0.01);
  scope.add(turret);

  // --- 5. Optional Rifle Stock & Foregrip (Carbine / E-11) ---
  if (isCarbine) {
    const stockPts: Array<[number, number]> = [
      [-0.02, 0.032],
      [-0.02, -0.006],
      [-0.22, -0.068],
      [-0.23, -0.018],
    ];
    const stock = makeBeveledProfile(stockPts, 0.024, 0.005, gripMat, 'rifle_stock');
    stock.rotation.y = Math.PI / 2;
    stock.position.set(0, 0.014, -0.03);
    gunSlide.add(stock);

    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.09, 8), gripMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.set(0, barrelY - 0.004, barrelStartZ + 0.08);
    gunSlide.add(wrap);
  } else if (isE11) {
    // Classic folded under-barrel stock strut
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.24), bodyMat);
    strut.position.set(0, -0.004, barrelStartZ + 0.05);
    gunSlide.add(strut);
  }

  // --- 6. Exact Muzzle Point & Flash Star ---
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'muzzlePoint';
  muzzlePoint.position.set(0, barrelY, tipZ + 0.048);
  gunSlide.add(muzzlePoint);

  const muzzleFlash = buildMuzzleFlash(energyHex, tex, opts?.flashScale ?? (isCarbine ? 1.2 : 1.0));
  muzzlePoint.add(muzzleFlash);

  if (opts?.scale && opts.scale !== 1) {
    group.scale.setScalar(opts.scale);
  }

  return { group, gunSlide, muzzlePoint, muzzleFlash, energyBarMat, scopeLensMat, ventOrigins };
}

/**
 * First-person sculpted DL-18 Spacer Blaster viewmodel with gloved trigger hand
 * & rising support hand for authentic Star Wars gunfeel.
 * Faces -Z (camera forward).
 */
export function buildFpvBlasterViewmodel(tex: TextureLibrary): BuiltFpvViewmodel {
  const root = new THREE.Group();
  root.name = 'fpv_blaster_root';

  const blaster = buildStarWarsBlaster('dl18_blaster', tex, {
    energyColor: 0x38bdf8,
    scale: 1.38,
    flashScale: 1.18,
    highDetail: true,
  });
  // Rotate so blaster (+Z barrel) points downrange along camera (-Z)
  blaster.group.rotation.y = Math.PI;
  root.add(blaster.group);

  // Subtle flash light mounted at the muzzle tip (0 when idle)
  const muzzleLight = new THREE.PointLight(0x38bdf8, 0, 8.5, 1.8);
  blaster.muzzlePoint.add(muzzleLight);

  // Sculpted gloved right hand gripping the blaster handle with procedural leather grain
  const gloveTex = getClothTexture(0x332821, 0x1d1612, true, 0.15);
  const cuffTex = getClothTexture(0x5b3c28, 0x2f1e14, true, 0.2);
  const gloveMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: gloveTex,
    specular: 0x6b5848,
    shininess: 18,
  });
  const cuffMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: cuffTex,
    specular: 0x3c291d,
    shininess: 12,
  });

  const rightHand = new THREE.Group();
  rightHand.name = 'fpv_right_hand';
  rightHand.position.set(0.004, -0.052, -0.012);
  blaster.gunSlide.add(rightHand);

  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.054), gloveMat);
  rPalm.rotation.x = 0.24;
  rightHand.add(rPalm);

  // Wrapped fingers around front of grip
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.018), gloveMat);
    f.position.set(0.004, 0.014 - i * 0.018, 0.024);
    rightHand.add(f);
  }
  // Thumb resting along left frame (facing camera eye)
  const rThumb = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.015, 0.042), gloveMat);
  rThumb.position.set(0.024, 0.032, 0.014);
  rThumb.rotation.y = 0.16;
  rightHand.add(rThumb);

  // Forearm sleeve angling off lower-right corner of screen
  const rWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.19, 10), cuffMat);
  rWrist.rotation.x = Math.PI * 0.44;
  rWrist.rotation.z = -0.18;
  rWrist.position.set(-0.028, -0.068, -0.098);
  rightHand.add(rWrist);

  // Left support hand rising to brace under the grip/barrel when firing or venting
  const leftHand = new THREE.Group();
  leftHand.name = 'fpv_left_hand';
  leftHand.position.set(-0.11, -0.22, -0.04);
  root.add(leftHand);

  const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.072), gloveMat);
  lPalm.rotation.set(0.18, 0.35, -0.4);
  leftHand.add(lPalm);

  const lWrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.2, 10), cuffMat);
  lWrist.rotation.set(0.95, 0.55, -0.35);
  lWrist.position.set(-0.09, -0.08, 0.09);
  leftHand.add(lWrist);

  return {
    ...blaster,
    group: root,
    rightHand,
    leftHand,
    muzzleLight,
  };
}
