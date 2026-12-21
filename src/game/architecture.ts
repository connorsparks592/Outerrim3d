import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import { bakeVerticalAO } from './vertexAO';

function makeSandstoneMat(tex: TextureLibrary, tint = 0xd6ba92) {
  return new THREE.MeshPhongMaterial({
    map: tex.stoneWallArcade,
    normalMap: tex.stoneWallNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    specularMap: tex.stoneWallSpecular,
    shininess: 14,
    specular: 0x5c4730,
    color: tint,
    vertexColors: true,
  });
}

function makeMetalMat(tex: TextureLibrary, tint = 0x706c64) {
  return new THREE.MeshPhongMaterial({
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    specularMap: tex.metalPlatingSpecular,
    color: tint,
    shininess: 48,
    specular: 0xccb89e,
  });
}

function createArchFrameGeometry(
  bayW: number,
  bayH: number,
  depth: number,
  archW: number,
  archH: number
): THREE.BufferGeometry {
  const hw = bayW / 2;
  const ahw = archW / 2;
  const straightH = Math.max(0.2, archH - ahw);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-ahw, 0);
  shape.lineTo(-ahw, straightH);
  shape.absarc(0, straightH, ahw, Math.PI, 0, true);
  shape.lineTo(ahw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, bayH);
  shape.lineTo(-hw, bayH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (uv && pos) {
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 0.25 + 0.5, pos.getY(i) * 0.25);
    }
  }
  return bakeVerticalAO(geo, 0, bayH, 0.62, 1.05);
}

/**
 * Mos Eisley Sun-Baked Adobe Parapet & Carved Sandstone Railing
 */
export function buildBalustradeRun(
  length: number,
  tex: TextureLibrary,
  stoneTint = 0xd6ba92
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, stoneTint);
  const pipeMat = makeMetalMat(tex, 0x5c5349);

  const plinthGeo = bakeVerticalAO(new THREE.BoxGeometry(length, 0.42, 0.48), -0.21, 0.21, 0.58, 0.98);
  const plinth = new THREE.Mesh(plinthGeo, stoneMat);
  plinth.position.y = 0.21;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const railGeo = bakeVerticalAO(new THREE.BoxGeometry(length + 0.1, 0.16, 0.5), -0.08, 0.08, 0.82, 1.06);
  const rail = new THREE.Mesh(railGeo, stoneMat);
  rail.position.y = 1.04;
  rail.castShadow = true;
  g.add(rail);

  // Horizontal durasteel pipe bars inside parapet gaps
  for (const py of [0.58, 0.8]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, length, 6), pipeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = py;
    g.add(bar);
  }

  // Squat tapered Tatooine sandstone piers
  const pierCount = Math.max(2, Math.round(length / 3.4) + 1);
  const pierGeo = bakeVerticalAO(new THREE.CylinderGeometry(0.24, 0.34, 1.24, 4), -0.62, 0.62, 0.58, 1.04);
  for (let i = 0; i < pierCount; i++) {
    const px = -length / 2 + (i / (pierCount - 1)) * length;
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.rotation.y = Math.PI / 4;
    pier.position.set(px, 0.62, 0);
    pier.castShadow = true;
    g.add(pier);
  }

  return g;
}

/**
 * Weathered Sandstone Stairway ascending onto Rooftop Terraces
 */
export function buildStoneStaircase(
  width: number,
  height: number,
  runLength: number,
  steps: number,
  tex: TextureLibrary
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, 0xd4b68c);
  const stepH = height / steps;
  const stepD = runLength / steps;

  for (let i = 0; i < steps; i++) {
    const curH = stepH * (i + 1);
    const geo = bakeVerticalAO(new THREE.BoxGeometry(width, curH, stepD + 0.04), -curH / 2, curH / 2, 0.58, 1.05);
    const step = new THREE.Mesh(geo, stoneMat);
    step.position.set(0, curH / 2, -runLength / 2 + (i + 0.5) * stepD);
    step.castShadow = true;
    step.receiveShadow = true;
    g.add(step);
  }

  const slopeAngle = Math.atan2(height, runLength);
  const diagLen = Math.hypot(runLength, height);
  for (const side of [-1, 1]) {
    const stringer = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.45, 0.85, diagLen), -0.42, 0.42, 0.6, 1.04),
      stoneMat
    );
    stringer.position.set(side * (width / 2 + 0.22), height / 2 + 0.35, 0);
    stringer.rotation.x = -slopeAngle;
    stringer.castShadow = true;
    g.add(stringer);
  }

  return g;
}

export function buildHangingVines(width: number, height: number, tex: TextureLibrary): THREE.Mesh {
  const geo = bakeVerticalAO(new THREE.PlaneGeometry(width, height, 4, 4), -height / 2, height / 2, 0.62, 1.05, 0xe8edd0, 0.06);
  const mat = new THREE.MeshLambertMaterial({
    map: tex.hangingVines,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Authentic Mos Eisley Domed Mud-Plaster Compound Building:
 * Tapered sun-baked adobe block, bulbous mud-plaster domes, rounded corner buttresses,
 * recessed sandstone arches with vented iron grates, external copper/steel moisture pipes,
 * striped canvas window awnings, and parapet rooftop terrace.
 */
export function buildArcadeBuilding(
  w: number,
  h: number,
  d: number,
  tex: TextureLibrary,
  opts?: {
    wallTint?: number;
    roofTint?: number;
    hasBanners?: boolean;
    domeCount?: number;
  }
): THREE.Group {
  const g = new THREE.Group();
  const wallTint = opts?.wallTint ?? 0xd8be96;
  const wallMat = makeSandstoneMat(tex, wallTint);
  const trimMat = makeSandstoneMat(tex, 0xe4cca4);
  const pipeMat = makeMetalMat(tex, 0x62584d);
  const awningMat = new THREE.MeshPhongMaterial({
    map: tex.tarpStriped,
    normalMap: tex.clothNormal,
    side: THREE.DoubleSide,
    shininess: 8,
  });
  const winMat = new THREE.MeshPhongMaterial({
    map: tex.stainedLatticeWindow,
    emissiveMap: tex.stainedLatticeEmissive,
    emissive: 0xffaa44,
    emissiveIntensity: 0.85,
    shininess: 22,
  });

  // Main mud-plaster compound block with subtle inward desert batter (taper)
  const bodyGeo = bakeVerticalAO(new THREE.BoxGeometry(w, h, d), -h / 2, h / 2, 0.56, 1.04);
  const body = new THREE.Mesh(bodyGeo, wallMat);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Thick sand-drifted base foundation collar
  const plinthGeo = bakeVerticalAO(new THREE.BoxGeometry(w + 0.5, 0.72, d + 0.5), -0.36, 0.36, 0.52, 0.96);
  const plinth = new THREE.Mesh(plinthGeo, trimMat);
  plinth.position.y = 0.36;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Rounded Adobe Corner Buttresses (classic Tatooine thick mud-brick silhouette)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const buttress = new THREE.Mesh(
        bakeVerticalAO(new THREE.CylinderGeometry(0.45, 0.68, h, 8), -h / 2, h / 2, 0.56, 1.04),
        trimMat
      );
      buttress.position.set(sx * (w / 2), h / 2, sz * (d / 2));
      buttress.castShadow = true;
      g.add(buttress);
    }
  }

  // Stepped Rooftop Parapet Rim (flat Tatooine rooftop!)
  const rimH = 0.55;
  const parapetTop = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(w + 0.32, rimH, d + 0.32), -rimH / 2, rimH / 2, 0.78, 1.06),
    trimMat
  );
  parapetTop.position.y = h + rimH * 0.5;
  parapetTop.castShadow = true;
  g.add(parapetTop);

  // Iconic Bulbous Mos Eisley Mud-Plaster Domes + Rooftop Exhaust Stacks
  const domes = opts?.domeCount ?? (w > 9 ? 2 : 1);
  for (let i = 0; i < domes; i++) {
    const dx = domes === 1 ? 0 : (i === 0 ? -w * 0.22 : w * 0.22);
    const r = Math.min(w, d) * (domes === 1 ? 0.38 : 0.28);
    const domeCollar = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(r * 1.04, r * 1.08, 0.45, 14), -0.22, 0.22, 0.75, 1.04),
      trimMat
    );
    domeCollar.position.set(dx, h + rimH + 0.15, 0);
    g.add(domeCollar);

    const dome = new THREE.Mesh(
      bakeVerticalAO(new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, r, 0.78, 1.06),
      wallMat
    );
    dome.scale.set(1, 0.85, 1);
    dome.position.set(dx, h + rimH + 0.3, 0);
    dome.castShadow = true;
    g.add(dome);
  }

  // External Rooftop Condenser Tanks & Moisture Pipes running down the facade
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.4, 8), pipeMat);
  tank.position.set(w * 0.32, h + rimH + 0.7, -d * 0.28);
  g.add(tank);

  const downPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, h, 6), pipeMat);
  downPipe.position.set(w * 0.42, h / 2, d / 2 + 0.16);
  g.add(downPipe);

  // Recessed Sandstone Arches, Slatted Vents & Sun Awnings along facades
  const midH = h * 0.5;
  const addDesertFace = (faceLength: number, faceDepth: number, rotY: number) => {
    const fg = new THREE.Group();
    fg.rotation.y = rotY;
    g.add(fg);

    const bays = Math.max(1, Math.floor((faceLength - 1.2) / 3.2));
    const spacing = (faceLength - 1.0) / bays;
    const archGeoG = createArchFrameGeometry(spacing, 3.2, 0.32, Math.min(1.65, spacing * 0.62), 2.55);

    for (let i = 0; i < bays; i++) {
      const bx = -(faceLength - 1.0) / 2 + (i + 0.5) * spacing;
      const gWin = new THREE.Mesh(new THREE.PlaneGeometry(spacing * 0.66, 2.45), winMat);
      gWin.position.set(bx, 1.9, faceDepth / 2 + 0.03);
      fg.add(gWin);

      const gArch = new THREE.Mesh(archGeoG, trimMat);
      gArch.position.set(bx, 0.72, faceDepth / 2 + 0.12);
      gArch.castShadow = true;
      fg.add(gArch);

      // Sloped striped sun awning over alternate ground bays
      if ((i + Math.round(rotY)) % 2 === 0) {
        const awning = new THREE.Mesh(new THREE.PlaneGeometry(spacing * 0.85, 1.25), awningMat);
        awning.position.set(bx, 3.3, faceDepth / 2 + 0.72);
        awning.rotation.x = -0.95;
        awning.castShadow = true;
        fg.add(awning);
      }

      // Small upper-story recessed desert vent slits
      if (h > 5.5) {
        const vent = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), winMat);
        vent.position.set(bx, midH + 1.4, faceDepth / 2 + 0.04);
        fg.add(vent);
      }
    }
  };

  addDesertFace(w, d, 0);
  addDesertFace(w, d, Math.PI);
  addDesertFace(d, w, Math.PI / 2);
  addDesertFace(d, w, -Math.PI / 2);

  if (opts?.hasBanners) {
    const bannerMat = new THREE.MeshLambertMaterial({
      map: tex.tapestryBanner,
      side: THREE.DoubleSide,
    });
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.1), bannerMat);
    ban.position.set(-w * 0.34, midH, d / 2 + 0.34);
    g.add(ban);
  }

  return g;
}

/**
 * Overhead Mos Eisley Bazaar Canopy Tarp stretched across market lanes between wooden poles
 */
export function buildStreetCanopy(
  width: number,
  length: number,
  tex: TextureLibrary,
  tint = 0xd6b88e,
  poleHeight = 4.4,
  omitPoles = false
): THREE.Group {
  const g = new THREE.Group();
  const tarpMat = new THREE.MeshPhongMaterial({
    map: tex.tarpStriped,
    normalMap: tex.clothNormal,
    color: tint,
    side: THREE.DoubleSide,
    shininess: 8,
  });
  const poleMat = makeMetalMat(tex, 0x5c4a38);
  const plinthMat = makeSandstoneMat(tex, 0xb89668);

  const geo = new THREE.PlaneGeometry(width, length, 6, 4);
  geo.rotateX(-Math.PI / 2);
  // Gentle desert cloth sag in the middle
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const sag = (1 - Math.pow(x / (width * 0.5), 2)) * -0.45 + Math.sin(z * 0.8) * 0.06;
    pos.setY(i, sag);
  }
  geo.computeVertexNormals();
  const tarp = new THREE.Mesh(geo, tarpMat);
  tarp.castShadow = true;
  g.add(tarp);

  if (!omitPoles) {
    for (const px of [-width / 2, width / 2]) {
      for (const pz of [-length / 2 + 0.2, length / 2 - 0.2]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, poleHeight, 6), poleMat);
        pole.position.set(px, -poleHeight * 0.5, pz);
        pole.castShadow = true;
        g.add(pole);

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.28, 6), plinthMat);
        base.position.set(px, -poleHeight + 0.14, pz);
        base.receiveShadow = true;
        g.add(base);
      }
    }
  }
  return g;
}

/**
 * Iconic Mos Eisley Circular Docking Bay 94 / 7 Blast Wall & Control Tower Ring!
 */
export function buildDockingBayRing(radius: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const wallMat = makeSandstoneMat(tex, 0xcfae84);
  const trimMat = makeSandstoneMat(tex, 0xdfcaa4);
  const steelMat = makeMetalMat(tex, 0x5d6268);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const floodMat = new THREE.MeshBasicMaterial({ color: 0xffe09a });

  const segs = 16;
  const segArc = (Math.PI * 2) / segs;
  const segW = 2 * radius * Math.sin(segArc * 0.5) + 0.35;

  // Leave West gate open (angle around Math.PI, i.e., segments 7 & 8) for walking right into Docking Bay 7!
  for (let i = 0; i < segs; i++) {
    const ang = i * segArc;
    // Gate opens along -X (sin(ang) ~ -1, i.e. ang ~ 1.5*PI -> let's map angle cleanly: x = cos(a)*R, z = sin(a)*R)
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const isWestGate = dirX < -0.78 && Math.abs(dirZ) < 0.55;
    if (isWestGate) continue;

    const segGroup = new THREE.Group();
    segGroup.position.set(dirX * radius, 0, dirZ * radius);
    segGroup.rotation.y = -ang + Math.PI / 2;
    g.add(segGroup);

    const wallGeo = bakeVerticalAO(new THREE.BoxGeometry(segW, 5.4, 1.35), -2.7, 2.7, 0.54, 1.04);
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.y = 2.7;
    wall.castShadow = true;
    wall.receiveShadow = true;
    segGroup.add(wall);

    // Sloped inner/outer blast buttress pilaster
    const pil = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(0.7, 5.8, 1.9), -2.9, 2.9, 0.56, 1.05),
      trimMat
    );
    pil.position.set(segW * 0.45, 2.9, 0);
    segGroup.add(pil);

    // Steel blast conduit & floodlight on every 3rd bay wall segment
    if (i % 3 === 0) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), steelMat);
      pylon.position.set(0, 3.8, -0.4);
      segGroup.add(pylon);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 0.3), floodMat);
      lamp.position.set(0, 7.3, -0.65);
      lamp.rotation.x = 0.35;
      segGroup.add(lamp);
    }
  }

  // Heavy Durasteel Blast Arch Gateway at West entrance (-X side of docking bay)
  const gateX = -radius + 0.4;
  for (const gz of [-3.4, 3.4]) {
    const gateTower = new THREE.Mesh(
      bakeVerticalAO(new THREE.BoxGeometry(2.2, 6.8, 1.8), -3.4, 3.4, 0.55, 1.05),
      trimMat
    );
    gateTower.position.set(gateX, 3.4, gz);
    gateTower.castShadow = true;
    g.add(gateTower);
  }
  const gateLintel = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(2.4, 1.6, 8.8), -0.8, 0.8, 0.72, 1.06),
    steelMat
  );
  gateLintel.position.set(gateX, 6.0, 0);
  g.add(gateLintel);

  const baySign = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 1.0, 3.6),
    new THREE.MeshPhongMaterial({
      map: tex.aurebeshSignCyan,
      emissiveMap: tex.aurebeshSignCyan,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
    })
  );
  baySign.position.set(gateX - 1.25, 5.8, 0);
  g.add(baySign);

  // Control Tower & Comms Dish overlooking East rim of Docking Bay
  const tower = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(2.2, 2.8, 9.5, 8), -4.75, 4.75, 0.56, 1.05),
    trimMat
  );
  tower.position.set(radius * 0.78, 4.75, -radius * 0.65);
  tower.castShadow = true;
  g.add(tower);

  const dish = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.7, 10, 1, true), steelMat);
  dish.rotation.x = Math.PI * 0.65;
  dish.position.set(radius * 0.78, 10.4, -radius * 0.65);
  g.add(dish);

  const towerLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), beaconMat);
  towerLight.position.set(radius * 0.78, 11.2, -radius * 0.65);
  g.add(towerLight);

  return g;
}

/**
 * Mos Eisley Central Condenser Spire / Water Fountain Monument (ANH/Special Edition Landmark!)
 */
export function buildDowagerSpire(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, 0xd8be96);
  const metalMat = makeMetalMat(tex, 0x6f675d);
  const brassMat = new THREE.MeshPhongMaterial({ color: 0xc2984e, shininess: 72 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Circular sandstone basin curb
  const basin = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(3.2, 3.5, 0.65, 16), -0.32, 0.32, 0.58, 1.02),
    stoneMat
  );
  basin.position.y = 0.32;
  basin.castShadow = true;
  basin.receiveShadow = true;
  g.add(basin);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 7.6, 10), metalMat);
  core.position.y = 4.1;
  core.castShadow = true;
  g.add(core);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 8, 14), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 5.4;
  g.add(collar);

  const domeCap = new THREE.Mesh(
    bakeVerticalAO(new THREE.SphereGeometry(0.9, 12, 8), -0.9, 0.9, 0.72, 1.06),
    stoneMat
  );
  domeCap.position.y = 8.1;
  g.add(domeCap);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 2.8, 6), brassMat);
  antenna.position.y = 9.9;
  g.add(antenna);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), glowMat);
  tip.position.y = 11.3;
  g.add(tip);

  return g;
}

/**
 * Mos Eisley North City Wall & Twin-Pylon Dune Gate separating city streets from open Dune Sea
 */
export function buildMosEisleyGateArch(
  tex: TextureLibrary,
  opts?: { omitWalls?: boolean }
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = makeSandstoneMat(tex, 0xd4b88e);
  const trimMat = makeSandstoneMat(tex, 0xe2ca9f);
  const steelMat = makeMetalMat(tex, 0x55524d);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });

  // Flanking city perimeter walls (extending west and east from the central dune gate)
  for (const side of [-1, 1]) {
    if (!opts?.omitWalls) {
      const wallSeg = new THREE.Mesh(
        bakeVerticalAO(new THREE.BoxGeometry(16, 4.4, 2.2), -2.2, 2.2, 0.56, 1.04),
        wallMat
      );
      wallSeg.position.set(side * 12.2, 2.2, 0);
      wallSeg.castShadow = true;
      wallSeg.receiveShadow = true;
      g.add(wallSeg);
    }

    // Gate Guard Pylon Tower
    const pylon = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(1.5, 2.1, 7.2, 8), -3.6, 3.6, 0.56, 1.05),
      trimMat
    );
    pylon.position.set(side * 4.4, 3.6, 0);
    pylon.castShadow = true;
    g.add(pylon);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), beaconMat);
    lamp.position.set(side * 4.4, 7.45, 0);
    g.add(lamp);
  }

  // Overhead Gate Bridge Arch
  const lintel = new THREE.Mesh(
    bakeVerticalAO(new THREE.BoxGeometry(9.2, 1.65, 2.1), -0.82, 0.82, 0.72, 1.06),
    trimMat
  );
  lintel.position.set(0, 5.4, 0);
  lintel.castShadow = true;
  g.add(lintel);

  const girder = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.35, 2.35), steelMat);
  girder.position.set(0, 4.55, 0);
  g.add(girder);

  return g;
}

/**
 * Stratified Tatooine Sandstone Mesa Butte framing the Dune Sea
 */
export function buildMesaButte(sx: number, sy: number, sz: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const mat = makeSandstoneMat(tex, 0xbc915e);

  const base = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(sx * 0.78, sx, sy * 0.55, 7), -sy * 0.27, sy * 0.27, 0.58, 1.02),
    mat
  );
  base.scale.set(1, 1, sz / sx);
  base.position.y = sy * 0.27;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const cap = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(sx * 0.56, sx * 0.74, sy * 0.48, 7), -sy * 0.24, sy * 0.24, 0.72, 1.06),
    mat
  );
  cap.scale.set(1, 1, sz / sx);
  cap.position.set(sx * 0.08, sy * 0.72, 0);
  cap.castShadow = true;
  g.add(cap);

  return g;
}

/**
 * GNK Power Droid / Tatooine Street Utility Droid prop
 */
export function buildGonkDroid(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = makeMetalMat(tex, 0x626b75);
  const footMat = makeMetalMat(tex, 0x3b3f45);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.52), metalMat);
  body.position.y = 0.74;
  body.castShadow = true;
  g.add(body);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.46), metalMat);
  top.position.y = 1.24;
  g.add(top);

  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.04), eyeMat);
  slit.position.set(0, 0.92, 0.27);
  g.add(slit);

  for (const sx of [-0.18, 0.18]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.24), footMat);
    leg.position.set(sx, 0.21, 0);
    g.add(leg);
  }

  return g;
}

/**
 * Arid Tatooine Scrub-Palm / Desert Oasis Shrub
 */
export function buildFoliageTree(scale: number, tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshPhongMaterial({
    map: tex.barkWood,
    normalMap: tex.barkNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0x826546,
    shininess: 8,
    vertexColors: true,
  });
  const leafCoolMat = new THREE.MeshLambertMaterial({
    map: tex.foliageCanopy,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  const leafWarmMat = new THREE.MeshLambertMaterial({
    map: tex.foliageCanopyWarm,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const trunkPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.36, 0),
    new THREE.Vector2(0.2, 0.65),
    new THREE.Vector2(0.15, 2.2),
    new THREE.Vector2(0.1, 3.0),
    new THREE.Vector2(0.001, 3.05),
  ];
  const trunkGeo = bakeVerticalAO(new THREE.LatheGeometry(trunkPts, 8), 0, 3.05, 0.55, 0.98);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  g.add(trunk);

  const cardGeoBase = new THREE.PlaneGeometry(1.9, 1.9);
  for (let i = 0; i < 18; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const rad = i < 10 ? 0.85 : 0.4;
    const cy = i < 10 ? 3.0 : 3.55;
    const cardGeo = bakeVerticalAO(cardGeoBase.clone(), -0.95, 0.95, 0.72, 1.06, 0xd8d0a8, 0.08);
    const card = new THREE.Mesh(cardGeo, i >= 10 ? leafWarmMat : leafCoolMat);
    card.position.set(Math.cos(angle) * rad, cy, Math.sin(angle) * rad);
    card.rotation.set(((i % 4) - 1.5) * 0.35, angle, ((i * 1.2) % 1) - 0.5);
    card.castShadow = true;
    g.add(card);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Mos Eisley Iron-Pole Desert Street Lantern
 */
export function buildOrnateStreetlamp(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const plinthMat = makeSandstoneMat(tex, 0xd2b58b);
  const poleMat = makeMetalMat(tex, 0x4b443c);
  const brassMat = new THREE.MeshPhongMaterial({ color: 0xb89250, shininess: 72 });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xffe092 });

  const base = new THREE.Mesh(
    bakeVerticalAO(new THREE.CylinderGeometry(0.32, 0.45, 0.85, 6), -0.42, 0.42, 0.56, 1.0),
    plinthMat
  );
  base.position.y = 0.42;
  base.castShadow = true;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 3.6, 8), poleMat);
  pole.position.y = 2.6;
  pole.castShadow = true;
  g.add(pole);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.48, 6), glassMat);
  lantern.position.y = 4.55;
  g.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.28, 6), brassMat);
  cap.position.y = 4.92;
  g.add(cap);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.blasterGlow,
      color: 0xffd27a,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.setScalar(2.3);
  halo.position.y = 4.55;
  g.add(halo);

  return g;
}

/**
 * Tatooine Bazaar Market Stall (Striped Canvas Awning, Adobe Counter, Glowing Spice Jars & Scrap)
 */
export function buildMarketStall(tex: TextureLibrary, awningTint: number): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeMetalMat(tex, 0x6b513b);
  const awningMat = new THREE.MeshPhongMaterial({
    map: tex.tarpStriped,
    normalMap: tex.clothNormal,
    color: awningTint,
    side: THREE.DoubleSide,
    shininess: 8,
  });
  const counterMat = makeSandstoneMat(tex, 0xceb086);

  const counter = new THREE.Mesh(bakeVerticalAO(new THREE.BoxGeometry(3.2, 0.94, 1.35), -0.47, 0.47, 0.58, 1.0), counterMat);
  counter.position.y = 0.47;
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  for (const px of [-1.48, 1.48]) {
    for (const pz of [-0.58, 0.58]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.75, 6), woodMat);
      post.position.set(px, 1.38, pz);
      g.add(post);
    }
  }

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 2.2), awningMat);
  canopy.position.set(0, 2.72, 0.15);
  canopy.rotation.x = 0.24;
  canopy.castShadow = true;
  g.add(canopy);

  for (const [jx, col] of [
    [-0.9, 0xf59e0b],
    [-0.35, 0x38bdf8],
    [0.45, 0x10b981],
    [0.98, 0xef4444],
  ] as [number, number][]) {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 0.34, 8),
      new THREE.MeshPhongMaterial({ color: col, emissive: col, emissiveIntensity: 0.32, shininess: 65 })
    );
    jar.position.set(jx, 1.1, 0.2);
    g.add(jar);
  }

  return g;
}

/**
 * Dense 360° Mos Eisley Background City Skyline:
 * Clustered mud-plaster domes, sunken docking-bay rings, moisture towers, & distant flat-top mesas!
 */
export function buildSkylineBackdrop(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeSandstoneMat(tex, 0xd4b78e);
  const mesaMat = makeSandstoneMat(tex, 0xb88b58);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xf7c96e });

  // Distant Outer Rim City Skyline strictly OUTSIDE the walled playable city (x in [-89,91], z in [-24,104.5])
  const compounds: [number, number, number, number, number, boolean][] = [
    [-112, -18, 20, 14, 18, true],
    [-114, 34, 22, 16, 18, false],
    [-108, 86, 20, 14, 18, true],
    [114, -14, 22, 15, 18, true],
    [116, 40, 24, 17, 20, false],
    [112, 88, 20, 15, 18, true],
    [-64, -68, 24, 18, 18, false],
    [64, -68, 24, 16, 18, false],
    [-46, 128, 26, 16, 18, true],
    [46, 128, 26, 15, 18, true],
    [0, 134, 28, 18, 18, true],
  ];

  compounds.forEach(([x, z, w, h, d, hasDome]) => {
    const tGeo = bakeVerticalAO(new THREE.BoxGeometry(w, h, d), -h / 2, h / 2, 0.56, 1.02);
    const tower = new THREE.Mesh(tGeo, stoneMat);
    tower.position.set(x, h / 2 - 0.8, z);
    g.add(tower);

    if (hasDome) {
      const r = Math.min(w, d) * 0.42;
      const dome = new THREE.Mesh(
        bakeVerticalAO(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, r, 0.78, 1.04),
        stoneMat
      );
      dome.position.set(x, h - 0.9, z);
      g.add(dome);
    } else {
      // Distant circular Docking Bay rim ring!
      const bayRing = new THREE.Mesh(
        bakeVerticalAO(new THREE.CylinderGeometry(w * 0.56, w * 0.62, 5.5, 14, 1, true), -2.75, 2.75, 0.65, 1.02),
        stoneMat
      );
      bayRing.material = stoneMat.clone();
      bayRing.material.side = THREE.DoubleSide;
      bayRing.position.set(x, h + 1.5, z);
      g.add(bayRing);
    }

    for (let wy = 4; wy < h - 2; wy += 4.5) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, 0.9), winMat);
      strip.position.set(x, wy, z + (z < 0 ? d / 2 + 0.14 : -d / 2 - 0.14));
      if (z >= 0) strip.rotation.y = Math.PI;
      g.add(strip);
    }
  });

  // Distant Tatooine Horizon Mesas
  const mesaRing: [number, number, number, number, number][] = [
    [-85, -92, 26, 22, 18],
    [82, -96, 30, 24, 20],
    [0, -108, 36, 19, 16],
    [-96, 4, 24, 20, 26],
    [98, 8, 26, 22, 24],
  ];
  mesaRing.forEach(([mx, mz, sx, sy, sz]) => {
    const mesa = new THREE.Mesh(
      bakeVerticalAO(new THREE.CylinderGeometry(sx * 0.72, sx, sy, 7), -sy / 2, sy / 2, 0.6, 1.0),
      mesaMat
    );
    mesa.scale.set(1, 1, sz / sx);
    mesa.position.set(mx, sy * 0.45, mz);
    g.add(mesa);
  });

  return g;
}

/**
 * Distant Outer Rim Freighter / Desert Skyhopper cruising over Mos Eisley skyline
 */
export function buildSkySkiff(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = makeMetalMat(tex, 0x8f8272);
  const accentMat = makeMetalMat(tex, 0x8c3c20);
  const engineGlow = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

  const hull = new THREE.Mesh(new THREE.ConeGeometry(0.95, 5.8, 6), hullMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.2, 1, 0.55);
  g.add(hull);

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 1.1), accentMat);
    fin.position.set(side * 1.2, 0.05, -0.8);
    fin.rotation.z = side * 0.18;
    g.add(fin);
  }

  const thruster = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), engineGlow);
  thruster.position.set(0, 0, -2.9);
  g.add(thruster);

  return g;
}

export function buildShuttleModel(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhongMaterial({
    color: 0xc2b6a6,
    map: tex.metalPlating,
    normalMap: tex.metalPlatingNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    specularMap: tex.metalPlatingSpecular,
    shininess: 64,
    specular: 0xffe8cc,
  });
  const trimMat = makeMetalMat(tex, 0x8f3a1c);
  const darkMat = makeMetalMat(tex, 0x262b30);
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0x0f172a,
    emissive: 0x082f49,
    shininess: 115,
    specular: 0x7dd3fc,
  });
  const glowMat = new THREE.MeshPhongMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
  });

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.35, -0.8);
  hullShape.lineTo(1.35, -0.8);
  hullShape.lineTo(1.75, 0.0);
  hullShape.lineTo(1.25, 1.05);
  hullShape.lineTo(-1.25, 1.05);
  hullShape.lineTo(-1.75, 0.0);
  hullShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 6.8,
    bevelEnabled: true,
    bevelThickness: 0.35,
    bevelSize: 0.25,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 1.8, -3.4);
  const body = new THREE.Mesh(bodyGeo, hullMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.4, 6), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.scale.set(1.05, 1, 0.68);
  nose.position.set(0, 1.75, 5.2);
  nose.castShadow = true;
  g.add(nose);

  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.2, 6), glassMat);
  canopy.rotation.x = Math.PI / 2 + 0.22;
  canopy.scale.set(1.05, 1, 0.48);
  canopy.position.set(0, 2.75, 3.0);
  g.add(canopy);

  const finShape = new THREE.Shape();
  finShape.moveTo(-2.2, 0);
  finShape.lineTo(1.8, 0);
  finShape.lineTo(0.4, 3.6);
  finShape.lineTo(-1.6, 3.6);
  finShape.closePath();
  const dorsalGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
  });
  dorsalGeo.rotateY(Math.PI / 2);
  dorsalGeo.translate(-0.11, 2.85, -0.8);
  const dorsal = new THREE.Mesh(dorsalGeo, trimMat);
  dorsal.castShadow = true;
  g.add(dorsal);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 3.1), hullMat);
    wing.position.set(side * 3.7, 2.35, -0.4);
    wing.rotation.z = side * 0.24;
    wing.castShadow = true;
    g.add(wing);

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.5, 8), darkMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(side * 5.7, 2.85, 0.7);
    g.add(cannon);
  }

  for (const sx of [-1.05, 1.05]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 1.8, 10), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 1.75, -4.1);
    g.add(pod);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 10), glowMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(sx, 1.75, -5.02);
    g.add(core);
  }

  for (const sx of [-1.45, 1.45]) {
    for (const sz of [-2.2, 2.4]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.05, 6), darkMat);
      strut.position.set(sx, 0.5, sz);
      g.add(strut);
    }
  }
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 2.65), trimMat);
  ramp.position.set(-2.25, 0.45, 1.8);
  ramp.rotation.y = -Math.PI / 2;
  ramp.rotation.x = 0.28;
  g.add(ramp);

  return g;
}

export function buildSpeederModel(tex: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMetalMat(tex, 0x994e2c);
  const darkMat = makeMetalMat(tex, 0x2c3034);
  const glowMat = new THREE.MeshPhongMaterial({
    color: 0xfb923c,
    emissive: 0xea580c,
    emissiveIntensity: 1.4,
  });

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.88, 3.6, 8), bodyMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.15, 1, 0.42);
  hull.position.set(0, 0.72, 0);
  hull.castShadow = true;
  g.add(hull);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.78, 10, 8), bodyMat);
  nose.scale.set(1.12, 0.42, 1.35);
  nose.position.set(0, 0.72, 1.85);
  g.add(nose);

  const windshield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.72, 0.4, 8, 1, true, -Math.PI * 0.4, Math.PI * 0.8),
    new THREE.MeshPhongMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58, shininess: 105, side: THREE.DoubleSide })
  );
  windshield.position.set(0, 1.02, 0.55);
  windshield.rotation.x = -0.35;
  g.add(windshield);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 0.65), darkMat);
  seat.position.set(0, 0.98, -0.35);
  g.add(seat);

  for (const sx of [-0.95, 0.95]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.75, 10), darkMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx, 0.72, -1.1);
    g.add(pod);

    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), glowMat);
    flame.position.set(sx, 0.72, -2.02);
    g.add(flame);
  }

  return g;
}

export function buildVaporator(tex: TextureLibrary): { group: THREE.Group; vane: THREE.Group } {
  const g = new THREE.Group();
  const mat = makeMetalMat(tex, 0x8c877c);
  const accentMat = new THREE.MeshLambertMaterial({ color: 0x4b5563 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.6, 8), mat);
  plinth.position.y = 0.3;
  plinth.castShadow = true;
  g.add(plinth);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 5.2, 10), mat);
  spire.position.y = 3.2;
  spire.castShadow = true;
  g.add(spire);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.65), accentMat);
    const angle = (i * Math.PI) / 2;
    fin.position.set(Math.cos(angle) * 0.48, 2.2, Math.sin(angle) * 0.48);
    fin.rotation.y = -angle;
    g.add(fin);
  }

  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.6, 8), accentMat);
  tank.position.set(0.55, 1.2, 0.25);
  g.add(tank);

  const vane = new THREE.Group();
  vane.position.y = 5.9;
  g.add(vane);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.18), accentMat);
    arm.rotation.y = (i * Math.PI) / 3;
    vane.add(arm);
  }

  return { group: g, vane };
}
