import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { getArmorTexture, getClothTexture, getDroidTexture } from './characterTextures';

export type AlienSpecies = 'rodian' | 'twilek' | 'bith' | 'ithorian' | 'trandoshan';
export type DroidKind = 'astromech_blue' | 'astromech_red' | 'astromech_ochre' | 'protocol_gold' | 'protocol_silver' | 'hover_probe' | 'mouse';
export type AmbientVoiceKind = 'astromech' | 'protocol' | 'huttese' | 'rodian' | 'twilek' | 'bith' | 'ithorian' | 'jawa' | 'trandoshan' | 'tusken';

export interface AnimatedDroid {
  group: THREE.Group;
  head?: THREE.Group;
  blinkMat?: THREE.MeshBasicMaterial;
  baseY: number;
  baseX: number;
  baseZ: number;
  kind: DroidKind;
  phase: number;
  patrolDist?: number;
  patrolAxis?: 'x' | 'z';
  speed?: number;
}

export interface AnimatedAlien {
  group: THREE.Group;
  head: THREE.Group;
  species: AlienSpecies;
  baseX: number;
  baseZ: number;
  phase: number;
  lekku?: THREE.Group;
}

export interface AmbientVoiceEmitter {
  x: number;
  z: number;
  kind: AmbientVoiceKind;
  radius: number;
  minDelay: number;
  maxDelay: number;
  cooldown: number;
}

/** Outward-winding LatheGeometry (strictly ascending Y so FrontSide normals always point out). */
function makeOutwardLathe(pts: Array<[number, number]>, segs = 14): THREE.LatheGeometry {
  const sorted = [...pts].sort((a, b) => a[1] - b[1]);
  const vecs = sorted.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(vecs, segs);
  geo.computeVertexNormals();
  return geo;
}

function makeBlobShadow(tex: THREE.CanvasTexture, radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.7 })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

/**
 * Iconic Star Wars Astromech (R2 / R5 / R4), Protocol (gold / silver), Hover Probe, or MSE-6 Mouse Droid.
 */
export function buildStarWarsDroid(kind: DroidKind, tex: TextureLibrary): AnimatedDroid {
  const group = new THREE.Group();
  group.name = `droid_${kind}`;

  if (kind === 'astromech_blue' || kind === 'astromech_red' || kind === 'astromech_ochre') {
    const accent = kind === 'astromech_blue' ? 0x1d4ed8 : kind === 'astromech_red' ? 0xb91c1c : 0xd97706;
    const bodyTex = getDroidTexture(0xe2e8f0, accent);
    const bodyMat = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      map: bodyTex,
      specular: 0xe2e8f0,
      shininess: 68,
    });
    const trimMat = new THREE.MeshPhongMaterial({
      color: accent,
      map: tex.metalPlating,
      specular: 0xf8fafc,
      shininess: 76,
    });
    const domeMat = new THREE.MeshPhongMaterial({
      color: kind === 'astromech_blue' ? 0xcbd5e1 : 0xf1f5f9,
      map: tex.metalPlating,
      specular: 0xffffff,
      shininess: 92,
    });
    const darkMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, shininess: 24 });
    const blinkMat = new THREE.MeshBasicMaterial({ color: kind === 'astromech_red' ? 0xfbbf24 : 0xef4444 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    group.add(makeBlobShadow(tex.blobShadow, 0.44));

    // Cylindrical astromech body (slight tilt back like the films)
    const chassis = new THREE.Group();
    chassis.rotation.x = -0.1;
    group.add(chassis);

    const bodyGeo = makeOutwardLathe(
      [[0.24, 0.26], [0.27, 0.3], [0.275, 0.78], [0.25, 0.82]],
      16
    );
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    chassis.add(body);

    // Front recessed panel vents
    for (const py of [0.56, 0.48]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.03), trimMat);
      vent.position.set(0, py, 0.266);
      chassis.add(vent);
    }

    // Center retractable third leg
    const midFoot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.24), bodyMat);
    midFoot.position.set(0, 0.04, 0.14);
    midFoot.castShadow = true;
    group.add(midFoot);
    const midLeg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.1), trimMat);
    midLeg.position.set(0, 0.17, 0.12);
    midLeg.rotation.x = 0.25;
    group.add(midLeg);

    // Left & right angled shoulder struts & treaded feet
    for (const sx of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.18), trimMat);
      shoulder.position.set(sx * 0.31, 0.66, -0.02);
      shoulder.castShadow = true;
      group.add(shoulder);

      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.12), bodyMat);
      leg.position.set(sx * 0.31, 0.35, -0.01);
      leg.castShadow = true;
      group.add(leg);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.34), bodyMat);
      foot.position.set(sx * 0.31, 0.05, 0.02);
      foot.castShadow = true;
      group.add(foot);

      const cable = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.12), darkMat);
      cable.position.set(sx * 0.31, 0.12, 0.12);
      group.add(cable);
    }

    // Rotating hemispherical dome head (outward-winding lathe!)
    const head = new THREE.Group();
    head.position.set(0, 0.81, 0);
    chassis.add(head);

    const domePts: Array<[number, number]> =
      kind === 'astromech_red'
        ? [[0.272, 0], [0.25, 0.14], [0.16, 0.26], [0.005, 0.28]] // R5-D4 conical top
        : [[0.272, 0], [0.265, 0.08], [0.22, 0.18], [0.12, 0.255], [0.005, 0.275]]; // R2 dome
    const dome = new THREE.Mesh(makeOutwardLathe(domePts, 16), domeMat);
    dome.castShadow = true;
    head.add(dome);

    // Painted dome accent band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.276, 0.276, 0.06, 16, 1, true), trimMat);
    band.position.y = 0.04;
    head.add(band);

    // Primary radar eye & holoprojector lens
    const eyeBox = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.04), trimMat);
    eyeBox.position.set(0, 0.14, 0.22);
    eyeBox.rotation.x = -0.35;
    head.add(eyeBox);

    const eyeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.025, 10), eyeMat);
    eyeLens.rotation.x = Math.PI / 2 - 0.35;
    eyeLens.position.set(0, 0.14, 0.24);
    head.add(eyeLens);

    const logicLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.02), blinkMat);
    logicLed.position.set(0.11, 0.09, 0.24);
    head.add(logicLed);

    const holo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.024, 0.03, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    holo.rotation.x = Math.PI / 2 - 0.2;
    holo.position.set(-0.08, 0.17, 0.21);
    head.add(holo);

    return { group, head, blinkMat, baseY: 0, baseX: 0, baseZ: 0, kind, phase: Math.random() * 6.28 };
  }

  if (kind === 'protocol_gold' || kind === 'protocol_silver') {
    const baseHex = kind === 'protocol_gold' ? 0xd4a64a : 0xcbd5e1;
    const metalTex = getArmorTexture(baseHex, 0x334155, 0.18, false);
    const mat = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      map: metalTex,
      specular: 0xfef9c3,
      shininess: 96,
    });
    const wireMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, shininess: 18 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    group.add(makeBlobShadow(tex.blobShadow, 0.42));

    // Legs & feet
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(makeOutwardLathe([[0.055, 0.04], [0.065, 0.44], [0.082, 0.86]], 10), mat);
      leg.position.x = sx * 0.11;
      leg.castShadow = true;
      group.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.22), mat);
      foot.position.set(sx * 0.11, 0.03, 0.04);
      group.add(foot);
    }
    // Exposed dark midriff wiring
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.2, 10), wireMat);
    mid.position.y = 0.94;
    group.add(mid);
    // Broad sculpted chest plate
    const chest = new THREE.Mesh(makeOutwardLathe([[0.13, 1.02], [0.195, 1.28], [0.18, 1.4], [0.08, 1.43]], 12), mat);
    chest.scale.z = 0.72;
    chest.castShadow = true;
    group.add(chest);
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), wireMat);
    coreRing.position.set(0, 1.22, 0.145);
    group.add(coreRing);

    // Classic stiff bent protocol arms
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), mat);
      pauldron.position.set(sx * 0.23, 1.33, 0);
      group.add(pauldron);
      const uArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.28, 8), mat);
      uArm.position.set(sx * 0.24, 1.16, 0.02);
      uArm.rotation.z = sx * 0.1;
      group.add(uArm);
      const fArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.24, 8), mat);
      fArm.position.set(sx * 0.25, 0.98, 0.12);
      fArm.rotation.x = -0.85;
      group.add(fArm);
    }

    const head = new THREE.Group();
    head.position.set(0, 1.56, 0);
    group.add(head);
    const skull = new THREE.Mesh(makeOutwardLathe([[0.055, -0.1], [0.095, -0.04], [0.105, 0.08], [0.075, 0.16], [0.005, 0.18]], 12), mat);
    skull.scale.z = 0.9;
    skull.castShadow = true;
    head.add(skull);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.024, 8), eyeMat);
      eye.position.set(sx * 0.04, 0.05, 0.096);
      head.add(eye);
    }
    return { group, head, blinkMat: eyeMat, baseY: 0, baseX: 0, baseZ: 0, kind, phase: Math.random() * 6.28 };
  }

  if (kind === 'hover_probe') {
    const bodyMat = new THREE.MeshPhongMaterial({
      color: 0x334155,
      map: tex.metalPlating,
      specular: 0xe2e8f0,
      shininess: 84,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    group.add(makeBlobShadow(tex.blobShadow, 0.36));

    const head = new THREE.Group();
    head.position.y = 1.65;
    group.add(head);

    const orb = new THREE.Mesh(makeOutwardLathe([[0.12, -0.12], [0.22, 0.0], [0.2, 0.12], [0.08, 0.2], [0.005, 0.22]], 12), bodyMat);
    orb.castShadow = true;
    head.add(orb);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeMat);
    lens.position.set(0, 0.02, 0.21);
    head.add(lens);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.26, 6), bodyMat);
    antenna.position.set(0.06, 0.28, -0.05);
    head.add(antenna);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.03), bodyMat);
      leg.position.set(Math.sin(a) * 0.14, -0.22, Math.cos(a) * 0.14);
      leg.rotation.z = -Math.sin(a) * 0.25;
      leg.rotation.x = Math.cos(a) * 0.25;
      head.add(leg);
    }
    return { group, head, blinkMat: eyeMat, baseY: 1.65, baseX: 0, baseZ: 0, kind, phase: Math.random() * 6.28 };
  }

  // MSE-6 Mouse Droid zipping along streets
  const shellMat = new THREE.MeshPhongMaterial({ color: 0x1e222a, map: tex.metalPlating, specular: 0x94a3b8, shininess: 62 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.44), shellMat);
  body.position.y = 0.11;
  body.castShadow = true;
  group.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.34), shellMat);
  top.position.y = 0.2;
  group.add(top);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.022, 0.4), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  stripe.position.y = 0.13;
  group.add(stripe);
  group.add(makeBlobShadow(tex.blobShadow, 0.28));
  return { group, baseY: 0, baseX: 0, baseZ: 0, kind, phase: Math.random() * 6.28 };
}

/**
 * Builds a customizable player/teammate companion droid (Astromech or Protocol)
 * using any body/accent paint preset from src/game/droids.ts.
 */
export function buildCustomCompanionDroid(
  type: 'astromech' | 'protocol',
  bodyHex: number,
  accentHex: number,
  tex: TextureLibrary
): { group: THREE.Group; head: THREE.Group; blinkMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  group.name = `companion_${type}`;

  if (type === 'astromech') {
    const bodyTex = getDroidTexture(bodyHex, accentHex);
    const bodyMat = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      map: bodyTex,
      specular: 0xe2e8f0,
      shininess: 74,
    });
    const trimMat = new THREE.MeshPhongMaterial({
      color: accentHex,
      map: tex.metalPlating,
      specular: 0xf8fafc,
      shininess: 82,
    });
    const domeMat = new THREE.MeshPhongMaterial({
      color: bodyHex === 0x2b313c ? 0x3b4252 : 0xdbe3ec,
      map: tex.metalPlating,
      specular: 0xffffff,
      shininess: 96,
    });
    const darkMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, shininess: 24 });
    const blinkMat = new THREE.MeshBasicMaterial({ color: accentHex });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    group.add(makeBlobShadow(tex.blobShadow, 0.42));

    const chassis = new THREE.Group();
    chassis.rotation.x = -0.09;
    group.add(chassis);

    const body = new THREE.Mesh(
      makeOutwardLathe([[0.23, 0.25], [0.26, 0.29], [0.265, 0.74], [0.24, 0.78]], 16),
      bodyMat
    );
    body.castShadow = true;
    chassis.add(body);

    for (const py of [0.54, 0.46]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.042, 0.03), trimMat);
      vent.position.set(0, py, 0.258);
      chassis.add(vent);
    }

    const midFoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.22), bodyMat);
    midFoot.position.set(0, 0.038, 0.13);
    midFoot.castShadow = true;
    group.add(midFoot);
    const midLeg = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.09), trimMat);
    midLeg.position.set(0, 0.16, 0.11);
    midLeg.rotation.x = 0.24;
    group.add(midLeg);

    for (const sx of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.15, 0.17), trimMat);
      shoulder.position.set(sx * 0.295, 0.62, -0.02);
      shoulder.castShadow = true;
      group.add(shoulder);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.58, 0.115), bodyMat);
      leg.position.set(sx * 0.295, 0.33, -0.01);
      leg.castShadow = true;
      group.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.095, 0.32), bodyMat);
      foot.position.set(sx * 0.295, 0.048, 0.02);
      foot.castShadow = true;
      group.add(foot);
      const cable = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.075, 0.11), darkMat);
      cable.position.set(sx * 0.295, 0.11, 0.11);
      group.add(cable);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.77, 0);
    chassis.add(head);

    const dome = new THREE.Mesh(
      makeOutwardLathe([[0.262, 0], [0.255, 0.075], [0.21, 0.175], [0.115, 0.245], [0.005, 0.265]], 16),
      domeMat
    );
    dome.castShadow = true;
    head.add(dome);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.266, 0.266, 0.06, 16, 1, true), trimMat);
    band.position.y = 0.04;
    head.add(band);

    const eyeBox = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.072, 0.04), trimMat);
    eyeBox.position.set(0, 0.135, 0.21);
    eyeBox.rotation.x = -0.35;
    head.add(eyeBox);

    const eyeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.024, 10), eyeMat);
    eyeLens.rotation.x = Math.PI / 2 - 0.35;
    eyeLens.position.set(0, 0.135, 0.23);
    head.add(eyeLens);

    const logicLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.026, 0.02), blinkMat);
    logicLed.position.set(0.105, 0.085, 0.232);
    head.add(logicLed);

    const holo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.028, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    holo.rotation.x = Math.PI / 2 - 0.2;
    holo.position.set(-0.075, 0.16, 0.205);
    head.add(holo);

    group.scale.setScalar(0.92);
    return { group, head, blinkMat };
  }

  // Customizable Protocol Droid
  const metalTex = getArmorTexture(bodyHex, accentHex, 0.16, false);
  const mat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: metalTex,
    specular: 0xfef9c3,
    shininess: 96,
  });
  const trimMat = new THREE.MeshPhongMaterial({
    color: accentHex,
    map: tex.metalPlating,
    specular: 0xfef08a,
    shininess: 84,
  });
  const wireMat = new THREE.MeshPhongMaterial({ color: 0x1e293b, shininess: 18 });
  const blinkMat = new THREE.MeshBasicMaterial({ color: accentHex === 0x475569 ? 0xfef08a : accentHex });

  group.add(makeBlobShadow(tex.blobShadow, 0.4));

  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(makeOutwardLathe([[0.05, 0.04], [0.06, 0.42], [0.076, 0.82]], 10), mat);
    leg.position.x = sx * 0.105;
    leg.castShadow = true;
    group.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.058, 0.2), trimMat);
    foot.position.set(sx * 0.105, 0.03, 0.04);
    group.add(foot);
  }
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.19, 10), wireMat);
  mid.position.y = 0.9;
  group.add(mid);
  const chest = new THREE.Mesh(makeOutwardLathe([[0.125, 0.98], [0.185, 1.22], [0.17, 1.34], [0.075, 1.37]], 12), mat);
  chest.scale.z = 0.72;
  chest.castShadow = true;
  group.add(chest);
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12), trimMat);
  coreRing.position.set(0, 1.18, 0.138);
  group.add(coreRing);

  for (const sx of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), trimMat);
    pauldron.position.set(sx * 0.22, 1.27, 0);
    group.add(pauldron);
    const uArm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.26, 8), mat);
    uArm.position.set(sx * 0.23, 1.11, 0.02);
    uArm.rotation.z = sx * 0.1;
    group.add(uArm);
    const fArm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.22, 8), mat);
    fArm.position.set(sx * 0.24, 0.94, 0.11);
    fArm.rotation.x = -0.82;
    group.add(fArm);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.49, 0);
  group.add(head);
  const skull = new THREE.Mesh(makeOutwardLathe([[0.052, -0.095], [0.09, -0.038], [0.1, 0.075], [0.072, 0.15], [0.005, 0.17]], 12), mat);
  skull.scale.z = 0.9;
  skull.castShadow = true;
  head.add(skull);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.024, 8), blinkMat);
    eye.position.set(sx * 0.038, 0.045, 0.092);
    head.add(eye);
  }
  group.scale.setScalar(0.86);
  return { group, head, blinkMat };
}

/**
 * Iconic sculpted Star Wars Alien NPC (Rodian, Twi'lek, Bith, Ithorian, Trandoshan)
 * built with opaque outward-winding athletic bodies so nothing ever looks invisible or boxy.
 */
export function buildAlienNPC(
  species: AlienSpecies,
  tex: TextureLibrary,
  opts?: { tunicHex?: number; accentHex?: number; yaw?: number }
): AnimatedAlien {
  const group = new THREE.Group();
  group.name = `alien_${species}`;
  group.add(makeBlobShadow(tex.blobShadow, 0.5));

  const tunicHex =
    opts?.tunicHex ??
    (species === 'rodian'
      ? 0x7a5634
      : species === 'twilek'
      ? 0x6d2c3f
      : species === 'bith'
      ? 0x2b303a
      : species === 'ithorian'
      ? 0x8d6e4c
      : 0x4b5542);
  const skinHex =
    species === 'rodian'
      ? 0x5c8b54
      : species === 'twilek'
      ? opts?.accentHex ?? 0x3b8ea5
      : species === 'bith'
      ? 0xd8b79f
      : species === 'ithorian'
      ? 0xa47a54
      : 0x5a6e3e;

  const tunicTex = getClothTexture(tunicHex, 0x271e16, false, 0.26);
  const trouserTex = getClothTexture(0x3a2e25, 0x1e1610, false, 0.34);
  const tunicMat = new THREE.MeshPhongMaterial({ color: 0xffffff, map: tunicTex, shininess: 6 });
  const trouserMat = new THREE.MeshPhongMaterial({ color: 0xffffff, map: trouserTex, shininess: 5 });
  const skinMat = new THREE.MeshPhongMaterial({ color: skinHex, specular: 0x222222, shininess: species === 'rodian' ? 18 : 10 });
  const bootMat = new THREE.MeshPhongMaterial({ color: 0x3a2417, shininess: 14 });
  const eyeGloss = new THREE.MeshBasicMaterial({ color: 0x05070a });
  const amberEye = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  // Legs & boots
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(makeOutwardLathe([[0.068, 0.24], [0.085, 0.56], [0.105, 0.88]], 10), trouserMat);
    leg.position.x = sx * 0.115;
    leg.castShadow = true;
    group.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.19), bootMat);
    boot.position.set(sx * 0.115, 0.11, 0.03);
    boot.castShadow = true;
    group.add(boot);
  }

  // Opaque torso & shoulders
  const torso = new THREE.Mesh(makeOutwardLathe([[0.155, 0.86], [0.145, 0.96], [0.22, 1.28], [0.2, 1.4], [0.09, 1.44]], 12), tunicMat);
  torso.scale.z = 0.7;
  torso.castShadow = true;
  group.add(torso);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.162, 0.075, 12), bootMat);
  belt.scale.z = 0.74;
  belt.position.y = 0.96;
  group.add(belt);

  // Relaxed natural arms
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(makeOutwardLathe([[0.048, 0.86], [0.056, 1.12], [0.072, 1.36]], 10), tunicMat);
    arm.position.set(sx * 0.24, 0, 0.02);
    arm.rotation.z = sx * 0.1;
    arm.castShadow = true;
    group.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hand.position.set(sx * 0.28, 0.84, 0.03);
    group.add(hand);
  }

  // Sculpted Species Head
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0.01);
  group.add(head);
  let lekku: THREE.Group | undefined;

  if (species === 'rodian') {
    const skull = new THREE.Mesh(makeOutwardLathe([[0.06, -0.1], [0.11, -0.02], [0.118, 0.1], [0.08, 0.18], [0.005, 0.2]], 12), skinMat);
    skull.castShadow = true;
    head.add(skull);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.058, 0.16, 10), skinMat);
    snout.rotation.x = Math.PI * 0.56;
    snout.position.set(0, 0.0, 0.14);
    head.add(snout);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), eyeGloss);
      eye.scale.set(0.95, 1.05, 0.72);
      eye.position.set(sx * 0.072, 0.065, 0.09);
      head.add(eye);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.12, 6), skinMat);
      ant.position.set(sx * 0.065, 0.2, 0.02);
      ant.rotation.z = sx * -0.35;
      head.add(ant);
    }
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.16), skinMat);
    crest.position.set(0, 0.17, -0.01);
    head.add(crest);
  } else if (species === 'twilek') {
    const skull = new THREE.Mesh(makeOutwardLathe([[0.055, -0.1], [0.1, -0.02], [0.105, 0.09], [0.085, 0.16], [0.005, 0.185]], 12), skinMat);
    skull.castShadow = true;
    head.add(skull);
    // Draped twin lekku head-tails behind shoulders
    lekku = new THREE.Group();
    lekku.position.set(0, 0.09, -0.06);
    head.add(lekku);
    for (const sx of [-1, 1]) {
      const tail = new THREE.Mesh(makeOutwardLathe([[0.018, -0.44], [0.036, -0.26], [0.054, -0.06], [0.062, 0.04]], 10), skinMat);
      tail.position.set(sx * 0.075, -0.02, -0.04);
      tail.rotation.x = 0.25;
      tail.rotation.z = sx * 0.14;
      tail.castShadow = true;
      lekku.add(tail);
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.02, 8), eyeGloss);
      eye.position.set(sx * 0.042, 0.055, 0.1);
      head.add(eye);
    }
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.018, 6, 12), bootMat);
    wrap.rotation.x = Math.PI / 2 - 0.18;
    wrap.position.y = 0.11;
    head.add(wrap);
  } else if (species === 'bith') {
    const cranium = new THREE.Mesh(makeOutwardLathe([[0.058, -0.1], [0.105, 0], [0.155, 0.1], [0.145, 0.2], [0.02, 0.24]], 14), skinMat);
    cranium.castShadow = true;
    head.add(cranium);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), eyeGloss);
      eye.scale.set(0.85, 1.15, 0.65);
      eye.position.set(sx * 0.062, 0.055, 0.11);
      head.add(eye);
    }
  } else if (species === 'ithorian') {
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 0.24, 10), skinMat);
    neck.position.set(0, 0.04, 0.04);
    neck.rotation.x = 0.35;
    head.add(neck);
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.14), skinMat);
    hammer.position.set(0, 0.18, 0.1);
    hammer.castShadow = true;
    head.add(hammer);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), amberEye);
      eye.position.set(sx * 0.215, 0.18, 0.13);
      head.add(eye);
    }
  } else {
    // Trandoshan reptilian hunter
    const skull = new THREE.Mesh(makeOutwardLathe([[0.065, -0.1], [0.115, -0.01], [0.112, 0.1], [0.075, 0.16], [0.005, 0.18]], 10), skinMat);
    skull.castShadow = true;
    head.add(skull);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.15), skinMat);
    snout.position.set(0, 0.01, 0.12);
    head.add(snout);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), amberEye);
      eye.position.set(sx * 0.056, 0.075, 0.09);
      head.add(eye);
    }
  }

  if (opts?.yaw) group.rotation.y = opts.yaw;
  return { group, head, species, baseX: 0, baseZ: 0, phase: Math.random() * 6.28, lekku };
}
