import * as THREE from 'three';

export interface TextureLibrary {
  cobblestonePaving: THREE.CanvasTexture;
  cobblestoneNormal: THREE.CanvasTexture;
  cobblestoneSpecular: THREE.CanvasTexture;

  stoneWallArcade: THREE.CanvasTexture;
  stoneWallNormal: THREE.CanvasTexture;
  stoneWallSpecular: THREE.CanvasTexture;

  carvedBalustrade: THREE.CanvasTexture;
  stainedLatticeWindow: THREE.CanvasTexture;
  stainedLatticeEmissive: THREE.CanvasTexture;

  cantinaMosaic: THREE.CanvasTexture;
  cantinaMosaicNormal: THREE.CanvasTexture;
  cantinaMosaicSpecular: THREE.CanvasTexture;
  carpetMedallion: THREE.CanvasTexture;

  desertSand: THREE.CanvasTexture;
  desertSandNormal: THREE.CanvasTexture;

  metalPlating: THREE.CanvasTexture;
  metalPlatingNormal: THREE.CanvasTexture;
  metalPlatingSpecular: THREE.CanvasTexture;

  aurebeshSignAmber: THREE.CanvasTexture;
  aurebeshSignCyan: THREE.CanvasTexture;
  tapestryBanner: THREE.CanvasTexture;
  holoScreen: THREE.CanvasTexture;
  cargoStripe: THREE.CanvasTexture;
  clothFabric: THREE.CanvasTexture;
  clothNormal: THREE.CanvasTexture;
  tarpStriped: THREE.CanvasTexture;

  barkWood: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  foliageCanopy: THREE.CanvasTexture;
  foliageCanopyWarm: THREE.CanvasTexture;
  hangingVines: THREE.CanvasTexture;

  blobShadow: THREE.CanvasTexture;
  blasterGlow: THREE.CanvasTexture;
  ceilingPlaster: THREE.CanvasTexture;

  faceScoundrel: THREE.CanvasTexture;
  faceCitizenWarm: THREE.CanvasTexture;
  faceMechanic: THREE.CanvasTexture;
  scoundrelTorso: THREE.CanvasTexture;
  scoundrelTrousers: THREE.CanvasTexture;
  citizenGownTeal: THREE.CanvasTexture;
  citizenGownOlive: THREE.CanvasTexture;
  citizenTunicSand: THREE.CanvasTexture;
  hairBlonde: THREE.CanvasTexture;
  hairChestnut: THREE.CanvasTexture;
  hunterArmor: THREE.CanvasTexture;
  skyDomePS2: THREE.CanvasTexture;
  crowdTier: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nC, nCtx] = makeCanvas(w, h);
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nCtx.putImageData(dst, 0, 0);
  return finalizeTexture(nC, repeatX, repeatY, false, maxAnisotropy);
}

export function createProceduralTextures(maxAnisotropy: number): TextureLibrary {
  let seed = 7742;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // ==========================================================================
  // 1. MOS EISLEY PACKED SANDSTONE FLAGSTONE & DUSTY SPACEPORT STREETWAY (256x256)
  // ==========================================================================
  const [cbC, cb] = makeCanvas(256, 256);
  const [cbHC, cbH] = makeCanvas(256, 256);
  const [cbSC, cbS] = makeCanvas(256, 256);

  // Drifted windblown desert sand filling wide flagstone joints
  cb.fillStyle = '#b98f5c';
  cb.fillRect(0, 0, 256, 256);
  cbH.fillStyle = '#404040';
  cbH.fillRect(0, 0, 256, 256);
  cbS.fillStyle = '#141414';
  cbS.fillRect(0, 0, 256, 256);

  const cbRows = 6;
  const cbRowH = 256 / cbRows;
  for (let r = 0; r < cbRows; r++) {
    const numCols = r % 2 === 0 ? 4 : 5;
    let x = r % 2 === 0 ? 0 : -22;
    while (x < 256) {
      const w = Math.min(256 - x + 28, 256 / numCols + (rand() - 0.5) * 18);
      const h = cbRowH - 5;
      const y = r * cbRowH + 2.5;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;

      // Sun-bleached Tatooine sandstone slab tones
      const warm = Math.floor(rand() * 24);
      const baseR = 166 + warm;
      const baseG = 132 + Math.floor(warm * 0.85);
      const baseB = 92 + Math.floor(warm * 0.55);

      cb.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      cb.fillRect(x + 2, y + 2, Math.max(10, w - 4), h - 2);

      // Sun-worn upper bevel + dark grit edge
      cb.fillStyle = 'rgba(250, 234, 204, 0.22)';
      cb.fillRect(x + 2, y + 2, Math.max(8, w - 4), 3);
      cb.fillStyle = 'rgba(92, 64, 38, 0.28)';
      cb.fillRect(x + 2, y + h - 3, Math.max(8, w - 4), 2.5);

      // Occasional scorch / oil stain on spaceport paving
      if (rand() > 0.72) {
        const oil = cb.createRadialGradient(cx, cy, 1, cx, cy, 14);
        oil.addColorStop(0, 'rgba(42, 34, 26, 0.26)');
        oil.addColorStop(1, 'rgba(42, 34, 26, 0)');
        cb.fillStyle = oil;
        cb.fillRect(cx - 16, cy - 16, 32, 32);
      }

      // Subtle diagonal sandstone hairline crack for modern weathered realism
      if (rand() > 0.62) {
        cb.strokeStyle = 'rgba(72, 48, 28, 0.34)';
        cb.lineWidth = 1;
        cb.beginPath();
        cb.moveTo(x + 6 + rand() * Math.max(4, w - 12), y + 4);
        cb.lineTo(cx + (rand() - 0.5) * 14, cy + (rand() - 0.5) * 8);
        cb.lineTo(x + 6 + rand() * Math.max(4, w - 12), y + h - 4);
        cb.stroke();
        cbH.strokeStyle = '#383838';
        cbH.lineWidth = 1.2;
        cbH.beginPath();
        cbH.moveTo(cx, y + 4);
        cbH.lineTo(cx + (rand() - 0.5) * 8, y + h - 4);
        cbH.stroke();
      }

      // Height & gentle matte sandstone specular
      const hVal = 178 + Math.floor(rand() * 58);
      cbH.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
      cbH.fillRect(x + 3, y + 3, Math.max(8, w - 6), h - 4);

      const sVal = 42 + Math.floor(rand() * 44);
      cbS.fillStyle = `rgb(${sVal}, ${sVal}, ${sVal})`;
      cbS.fillRect(x + 3, y + 3, Math.max(8, w - 6), h - 4);

      x += w;
    }
  }
  // Fine sand grit and wind-ripples across slabs
  for (let i = 0; i < 3200; i++) {
    cb.fillStyle = rand() > 0.5 ? 'rgba(255, 238, 204, 0.17)' : 'rgba(98, 66, 36, 0.14)';
    cb.fillRect(rand() * 256, rand() * 256, 1.5 + rand() * 2.8, 1.5);
  }
  const cobblestonePaving = finalizeTexture(cbC, 8, 8, true, maxAnisotropy);
  const cobblestoneNormal = buildNormalFromHeightCanvas(cbHC, 2.8, 8, 8, maxAnisotropy);
  const cobblestoneSpecular = finalizeTexture(cbSC, 8, 8, false, maxAnisotropy);

  // ==========================================================================
  // 2. MOS EISLEY SUN-BAKED MUD PLASTER & CHIPPED ADOBE STONE + NORMAL/SPECULAR
  // ==========================================================================
  const [swC, sw] = makeCanvas(256, 256);
  const [swHC, swH] = makeCanvas(256, 256);
  const [swSC, swS] = makeCanvas(256, 256);

  const swGrad = sw.createLinearGradient(0, 0, 0, 256);
  swGrad.addColorStop(0, '#dfc7a3'); // Sunlit top plaster
  swGrad.addColorStop(0.55, '#caa97f'); // Warm Tatooine ochre stucco
  swGrad.addColorStop(1, '#9c7852'); // Dust-stained base wall
  sw.fillStyle = swGrad;
  sw.fillRect(0, 0, 256, 256);

  swH.fillStyle = '#a0a0a0';
  swH.fillRect(0, 0, 256, 256);
  swS.fillStyle = '#282828';
  swS.fillRect(0, 0, 256, 256);

  // Subtle horizontal adobe plaster strata & trowel marks
  for (let y = 0; y < 256; y += 32) {
    sw.fillStyle = 'rgba(110, 78, 48, 0.12)';
    sw.fillRect(0, y, 256, 2);
    swH.fillStyle = '#848484';
    swH.fillRect(0, y, 256, 2);
  }
  // Exposed rough sandstone patches where stucco flaked away
  for (let p = 0; p < 14; p++) {
    const px = rand() * 220 + 16;
    const py = rand() * 220 + 16;
    const pw = 18 + rand() * 34;
    const ph = 10 + rand() * 18;
    sw.fillStyle = 'rgba(128, 92, 56, 0.34)';
    sw.fillRect(px, py, pw, ph);
    sw.strokeStyle = 'rgba(246, 228, 198, 0.32)';
    sw.lineWidth = 1.5;
    sw.strokeRect(px, py, pw, ph);
    swH.fillStyle = '#525252';
    swH.fillRect(px, py, pw, ph);
  }
  // Heat/water drip stains near eaves + recessed vertical vent slits
  for (let x = 24; x < 256; x += 48) {
    const drip = sw.createLinearGradient(0, 0, 0, 95);
    drip.addColorStop(0, 'rgba(84, 58, 36, 0.3)');
    drip.addColorStop(1, 'rgba(84, 58, 36, 0)');
    sw.fillStyle = drip;
    sw.fillRect(x, 0, 12, 95);
  }
  // Coarse stucco plaster stippling + bright sun-bleached micro-grains
  for (let i = 0; i < 3600; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    sw.fillStyle = rand() > 0.48 ? 'rgba(255, 244, 222, 0.13)' : 'rgba(92, 64, 38, 0.12)';
    sw.fillRect(px, py, 1.5 + rand() * 2.5, 1.8);
    const hv = 110 + Math.floor(rand() * 105);
    swH.fillStyle = `rgba(${hv},${hv},${hv},0.42)`;
    swH.fillRect(px, py, 2, 2);
  }
  // Subtle stucco hairline fissures
  sw.strokeStyle = 'rgba(78, 52, 30, 0.3)';
  sw.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    let cx = rand() * 256;
    let cy = rand() * 200;
    sw.beginPath();
    sw.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (rand() - 0.5) * 20;
      cy += 8 + rand() * 14;
      sw.lineTo(cx, cy);
    }
    sw.stroke();
  }
  const stoneWallArcade = finalizeTexture(swC, 2, 1, true, maxAnisotropy);
  const stoneWallNormal = buildNormalFromHeightCanvas(swHC, 2.5, 2, 1, maxAnisotropy);
  const stoneWallSpecular = finalizeTexture(swSC, 2, 1, false, maxAnisotropy);

  // ==========================================================================
  // 3. CARVED ADOBE PARAPET & TATOOINE VENTED SHUTTER WINDOW
  // ==========================================================================
  const [blC, bl] = makeCanvas(256, 128);
  bl.fillStyle = '#c4a379';
  bl.fillRect(0, 0, 256, 128);
  bl.fillStyle = '#dec096';
  bl.fillRect(0, 0, 256, 22);
  bl.fillStyle = '#6c5238';
  bl.fillRect(0, 22, 256, 6);
  bl.fillRect(0, 102, 256, 26);
  for (let x = 10; x < 256; x += 32) {
    bl.fillStyle = '#503d2a';
    bl.fillRect(x, 30, 18, 68);
  }
  const carvedBalustrade = finalizeTexture(blC, 2, 1, true, maxAnisotropy);

  // Warm recessed Tatooine iron-slatted window / condenser vent
  const [wnC, wn] = makeCanvas(128, 256);
  const [wneC, wne] = makeCanvas(128, 256);
  const wnGrad = wn.createRadialGradient(64, 120, 10, 64, 128, 120);
  wnGrad.addColorStop(0, '#ffefba');
  wnGrad.addColorStop(0.5, '#e8a84e');
  wnGrad.addColorStop(0.88, '#875124');
  wnGrad.addColorStop(1, '#2b1b10');
  wn.fillStyle = wnGrad;
  wn.fillRect(0, 0, 128, 256);
  wne.fillStyle = wnGrad;
  wne.fillRect(0, 0, 128, 256);

  // Horizontal desert sun-louvers & vertical iron security bars
  wn.fillStyle = '#29211a';
  wne.fillStyle = '#090604';
  for (let y = 16; y < 248; y += 22) {
    wn.fillRect(6, y, 116, 7);
    wne.fillRect(6, y, 116, 7);
  }
  for (const x of [36, 92]) {
    wn.fillRect(x - 3, 6, 6, 244);
    wne.fillRect(x - 3, 6, 6, 244);
  }
  wn.strokeStyle = '#3c3024';
  wne.strokeStyle = '#0a0704';
  wn.lineWidth = 8;
  wn.strokeRect(4, 4, 120, 248);
  const stainedLatticeWindow = finalizeTexture(wnC, 1, 1, true, maxAnisotropy);
  const stainedLatticeEmissive = finalizeTexture(wneC, 1, 1, true, maxAnisotropy);

  // ==========================================================================
  // 4. CANTINA STONE-PLASTER MOSAIC FLOOR + MEDALLION CARPET
  // ==========================================================================
  const [cfC, cf] = makeCanvas(256, 256);
  const [cfHC, cfH] = makeCanvas(256, 256);
  const [cfSC, cfS] = makeCanvas(256, 256);
  cf.fillStyle = '#2d2118';
  cf.fillRect(0, 0, 256, 256);
  cfH.fillStyle = '#242424';
  cfH.fillRect(0, 0, 256, 256);
  cfS.fillStyle = '#222222';
  cfS.fillRect(0, 0, 256, 256);

  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const v = 78 + Math.floor(rand() * 26);
      const tx = gx * 64 + 2;
      const ty = gy * 64 + 2;
      const g = cf.createLinearGradient(tx, ty, tx + 60, ty + 60);
      g.addColorStop(0, `rgb(${v + 38}, ${v + 20}, ${v - 2})`);
      g.addColorStop(1, `rgb(${v + 6}, ${v - 6}, ${v - 14})`);
      cf.fillStyle = g;
      cf.fillRect(tx, ty, 60, 60);

      cf.strokeStyle = (gx + gy) % 2 === 0 ? 'rgba(218, 166, 86, 0.32)' : 'rgba(92, 148, 152, 0.22)';
      cf.lineWidth = 2;
      cf.strokeRect(tx + 7, ty + 7, 46, 46);

      cfH.fillStyle = '#c8c8c8';
      cfH.fillRect(tx + 1, ty + 1, 58, 58);
      cfS.fillStyle = (gx + gy) % 2 === 0 ? '#969696' : '#6c6c6c';
      cfS.fillRect(tx + 2, ty + 2, 56, 56);
    }
  }
  const cantinaMosaic = finalizeTexture(cfC, 6, 6, true, maxAnisotropy);
  const cantinaMosaicNormal = buildNormalFromHeightCanvas(cfHC, 1.9, 6, 6, maxAnisotropy);
  const cantinaMosaicSpecular = finalizeTexture(cfSC, 6, 6, false, maxAnisotropy);

  const [cmC, cm] = makeCanvas(256, 256);
  cm.fillStyle = '#4e1d18';
  cm.fillRect(0, 0, 256, 256);
  const radG = cm.createRadialGradient(128, 128, 18, 128, 128, 126);
  radG.addColorStop(0, '#78271e');
  radG.addColorStop(0.7, '#5a1e18');
  radG.addColorStop(0.9, '#c99b4a');
  radG.addColorStop(1, '#311410');
  cm.fillStyle = radG;
  cm.fillRect(0, 0, 256, 256);
  cm.strokeStyle = '#e5bd6e';
  cm.lineWidth = 5;
  cm.beginPath();
  cm.arc(128, 128, 112, 0, Math.PI * 2);
  cm.stroke();
  cm.lineWidth = 2.5;
  cm.beginPath();
  cm.arc(128, 128, 92, 0, Math.PI * 2);
  cm.stroke();
  const carpetMedallion = finalizeTexture(cmC, 1, 1, true, maxAnisotropy);

  // ==========================================================================
  // 5. TATOOINE DUNE SEA SAND RIPPLES + NORMAL MAP
  // ==========================================================================
  const [dsC, ds] = makeCanvas(256, 256);
  const [dsHC, dsH] = makeCanvas(256, 256);
  ds.fillStyle = '#d3a66e';
  ds.fillRect(0, 0, 256, 256);
  dsH.fillStyle = '#808080';
  dsH.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    const isCrest = y % 16 === 0;
    ds.fillStyle = isCrest ? 'rgba(252, 232, 196, 0.18)' : 'rgba(134, 92, 48, 0.12)';
    dsH.fillStyle = isCrest ? '#c4c4c4' : '#4a4a4a';
    for (const ctx of [ds, dsH]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) {
        ctx.lineTo(x, y + Math.sin((x / 256) * Math.PI * 2) * 3.5);
      }
      ctx.lineTo(256, y + 4.5);
      ctx.lineTo(0, y + 4.5);
      ctx.closePath();
      ctx.fill();
    }
  }
  for (let i = 0; i < 1800; i++) {
    ds.fillStyle = rand() > 0.5 ? 'rgba(252, 232, 196, 0.1)' : 'rgba(104, 74, 42, 0.09)';
    ds.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  const desertSand = finalizeTexture(dsC, 18, 18, true, maxAnisotropy);
  const desertSandNormal = buildNormalFromHeightCanvas(dsHC, 1.5, 18, 18, maxAnisotropy);

  // ==========================================================================
  // 6. WEATHERED OUTER RIM DURASTEEL PLATING + NORMAL & SPECULAR
  // ==========================================================================
  const [mpC, mp] = makeCanvas(256, 256);
  const [mpHC, mpH] = makeCanvas(256, 256);
  const [mpSC, mpS] = makeCanvas(256, 256);
  mp.fillStyle = '#686b6e';
  mp.fillRect(0, 0, 256, 256);
  mpH.fillStyle = '#9a9a9a';
  mpH.fillRect(0, 0, 256, 256);
  mpS.fillStyle = '#787878';
  mpS.fillRect(0, 0, 256, 256);

  mp.strokeStyle = '#2d3034';
  mp.lineWidth = 3;
  mp.strokeRect(4, 4, 248, 248);
  mp.strokeRect(4, 128, 248, 124);
  mp.strokeRect(128, 4, 124, 124);
  mp.strokeStyle = '#a0a6ac';
  mp.lineWidth = 1;
  mp.strokeRect(7, 7, 242, 118);

  // Subtle desert rust patches on metal panels
  for (let r = 0; r < 6; r++) {
    const rx = rand() * 210 + 16;
    const ry = rand() * 210 + 16;
    const rg = mp.createRadialGradient(rx, ry, 2, rx, ry, 24);
    rg.addColorStop(0, 'rgba(138, 76, 36, 0.34)');
    rg.addColorStop(1, 'rgba(138, 76, 36, 0)');
    mp.fillStyle = rg;
    mp.fillRect(rx - 26, ry - 26, 52, 52);
  }

  mpH.strokeStyle = '#2c2c2c';
  mpH.lineWidth = 3;
  mpH.strokeRect(4, 4, 248, 248);
  mpH.strokeRect(4, 128, 248, 124);
  mpH.strokeRect(128, 4, 124, 124);

  for (const rx of [14, 118, 138, 242]) {
    for (const ry of [14, 118, 138, 242]) {
      mp.fillStyle = '#262a30';
      mp.beginPath();
      mp.arc(rx, ry, 2.8, 0, Math.PI * 2);
      mp.fill();
      mpH.fillStyle = '#efefef';
      mpH.beginPath();
      mpH.arc(rx, ry, 2.8, 0, Math.PI * 2);
      mpH.fill();
      mpS.fillStyle = '#d4d4d4';
      mpS.beginPath();
      mpS.arc(rx, ry, 3, 0, Math.PI * 2);
      mpS.fill();
    }
  }
  const metalPlating = finalizeTexture(mpC, 1, 1, true, maxAnisotropy);
  const metalPlatingNormal = buildNormalFromHeightCanvas(mpHC, 2.0, 1, 1, maxAnisotropy);
  const metalPlatingSpecular = finalizeTexture(mpSC, 1, 1, false, maxAnisotropy);

  // ==========================================================================
  // 7. AUREBESH SIGNS, TAPESTRIES, SUN-BLEACHED MARKET TARPS, SCRUB FOLIAGE
  // ==========================================================================
  const makeSign = (bg: string, fg: string, accent: string) => {
    const [c, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = accent;
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(16, 20 + i * 20, 14, 10);
      ctx.fillRect(226, 20 + i * 20, 14, 10);
    }
    ctx.strokeStyle = fg;
    ctx.fillStyle = fg;
    ctx.lineWidth = 5;
    const glyphs = [
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y + 36);
        ctx.lineTo(x + 12, y);
        ctx.lineTo(x + 24, y + 36);
        ctx.moveTo(x + 4, y + 22);
        ctx.lineTo(x + 22, y + 22);
        ctx.stroke();
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 22, y);
        ctx.lineTo(x + 12, y + 18);
        ctx.lineTo(x + 22, y + 36);
        ctx.lineTo(x, y + 36);
        ctx.stroke();
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x + 4, y);
        ctx.lineTo(x + 4, y + 36);
        ctx.moveTo(x + 4, y + 12);
        ctx.lineTo(x + 22, y + 4);
        ctx.lineTo(x + 22, y + 36);
        ctx.stroke();
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y + 8);
        ctx.lineTo(x + 22, y + 8);
        ctx.moveTo(x + 11, y + 8);
        ctx.lineTo(x + 11, y + 36);
        ctx.fillRect(x + 2, y + 28, 18, 6);
        ctx.stroke();
      },
      (x: number, y: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 20, y + 18);
        ctx.lineTo(x, y + 36);
        ctx.moveTo(x + 18, y);
        ctx.lineTo(x + 18, y + 36);
        ctx.stroke();
      },
    ];
    for (let i = 0; i < 5; i++) glyphs[i](44 + i * 36, 44);
    return finalizeTexture(c, 1, 1, true, maxAnisotropy);
  };
  const aurebeshSignAmber = makeSign('#241810', '#f6c978', '#c88032');
  const aurebeshSignCyan = makeSign('#101d24', '#6ee7ec', '#2da0b5');

  const [tbC, tb] = makeCanvas(128, 256);
  const tbGrad = tb.createLinearGradient(0, 0, 0, 256);
  tbGrad.addColorStop(0, '#78442a');
  tbGrad.addColorStop(0.5, '#925434');
  tbGrad.addColorStop(1, '#4c2918');
  tb.fillStyle = tbGrad;
  tb.fillRect(0, 0, 128, 256);
  tb.strokeStyle = '#dcaf64';
  tb.lineWidth = 4;
  tb.strokeRect(10, 10, 108, 236);
  tb.strokeStyle = '#b48b48';
  tb.lineWidth = 2;
  tb.beginPath();
  tb.arc(64, 110, 32, 0, Math.PI * 2);
  tb.stroke();
  tb.fillStyle = '#e0b668';
  tb.beginPath();
  tb.moveTo(64, 58);
  tb.lineTo(82, 110);
  tb.lineTo(64, 162);
  tb.lineTo(46, 110);
  tb.closePath();
  tb.fill();
  const tapestryBanner = finalizeTexture(tbC, 1, 1, true, maxAnisotropy);

  // Sun-Bleached Mos Eisley Bazaar Striped Sailcloth Tarp (256x256)
  const [tpC, tp] = makeCanvas(256, 256);
  tp.fillStyle = '#c8aa7e';
  tp.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    tp.fillStyle = (x / 32) % 2 === 0 ? '#9c4c2a' : '#d6bc92';
    tp.fillRect(x, 0, 32, 256);
  }
  for (let i = 0; i < 1200; i++) {
    tp.fillStyle = rand() > 0.5 ? 'rgba(255,244,218,0.1)' : 'rgba(65,42,24,0.14)';
    tp.fillRect(rand() * 256, rand() * 256, 3, 2);
  }
  const tarpStriped = finalizeTexture(tpC, 2, 1, true, maxAnisotropy);

  const [hcC, hc] = makeCanvas(128, 128);
  hc.fillStyle = '#061922';
  hc.fillRect(0, 0, 128, 128);
  hc.strokeStyle = 'rgba(34, 211, 238, 0.35)';
  hc.lineWidth = 1;
  for (let i = 0; i < 128; i += 16) {
    hc.beginPath();
    hc.moveTo(i, 0);
    hc.lineTo(i, 128);
    hc.moveTo(0, i);
    hc.lineTo(128, i);
    hc.stroke();
  }
  hc.strokeStyle = '#38bdf8';
  hc.lineWidth = 2;
  hc.beginPath();
  hc.arc(64, 64, 34, 0, Math.PI * 2);
  hc.stroke();
  hc.fillStyle = '#f59e0b';
  hc.fillRect(78, 36, 10, 10);
  const holoScreen = finalizeTexture(hcC, 1, 1, true, maxAnisotropy);

  const [csC, cs] = makeCanvas(128, 128);
  cs.fillStyle = '#5c5349';
  cs.fillRect(0, 0, 128, 128);
  cs.fillStyle = '#cc8636';
  cs.fillRect(0, 16, 128, 20);
  cs.fillStyle = '#25211c';
  for (let x = -16; x < 144; x += 24) {
    cs.beginPath();
    cs.moveTo(x, 16);
    cs.lineTo(x + 12, 16);
    cs.lineTo(x + 2, 36);
    cs.lineTo(x - 10, 36);
    cs.closePath();
    cs.fill();
  }
  cs.strokeStyle = '#302b25';
  cs.lineWidth = 4;
  cs.strokeRect(2, 2, 124, 124);
  const cargoStripe = finalizeTexture(csC, 1, 1, true, maxAnisotropy);

  const [clC, cl] = makeCanvas(128, 128);
  const [clHC, clH] = makeCanvas(128, 128);
  cl.fillStyle = '#735a44';
  cl.fillRect(0, 0, 128, 128);
  clH.fillStyle = '#808080';
  clH.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    cl.fillStyle = y % 8 === 0 ? 'rgba(245,220,185,0.08)' : 'rgba(20,12,6,0.11)';
    cl.fillRect(0, y, 128, 2);
    clH.fillStyle = y % 8 === 0 ? '#a8a8a8' : '#585858';
    clH.fillRect(0, y, 128, 2);
  }
  const clothFabric = finalizeTexture(clC, 2, 2, true, maxAnisotropy);
  const clothNormal = buildNormalFromHeightCanvas(clHC, 1.3, 2, 2, maxAnisotropy);

  const [bkC, bk] = makeCanvas(128, 128);
  const [bkHC, bkH] = makeCanvas(128, 128);
  bk.fillStyle = '#634b35';
  bk.fillRect(0, 0, 128, 128);
  bkH.fillStyle = '#787878';
  bkH.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 4) {
    const dark = rand() > 0.45;
    bk.fillStyle = dark ? 'rgba(28, 20, 12, 0.38)' : 'rgba(155, 128, 92, 0.22)';
    bk.fillRect(x, 0, 2 + rand() * 2, 128);
    bkH.fillStyle = dark ? '#343434' : '#b8b8b8';
    bkH.fillRect(x, 0, 2 + rand() * 2, 128);
  }
  const barkWood = finalizeTexture(bkC, 1, 2, true, maxAnisotropy);
  const barkNormal = buildNormalFromHeightCanvas(bkHC, 2.2, 1, 2, maxAnisotropy);

  // Arid Tatooine Scrub Palm & Sun-Parched Desert Shrub Fronds
  const makeLeafTex = (warmShift: number) => {
    const [flC, fl] = makeCanvas(256, 256);
    fl.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 185; i++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * 102;
      const lx = 128 + Math.cos(a) * dist;
      const ly = 128 + Math.sin(a) * dist;
      const rx = 12 + rand() * 14;
      const ry = 3.5 + rand() * 5;
      const heightRatio = 1 - ly / 256;
      const g = Math.floor(88 + heightRatio * 42 + (rand() - 0.5) * 24);
      const r = Math.floor(86 + warmShift + heightRatio * 44 + (rand() - 0.5) * 20);
      const b = Math.floor(38 + (rand() - 0.5) * 14);
      fl.save();
      fl.translate(lx, ly);
      fl.rotate(a + (rand() - 0.5) * 0.6);
      fl.fillStyle = `rgba(${r}, ${g}, ${b}, 0.94)`;
      fl.beginPath();
      fl.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      fl.fill();
      fl.restore();
    }
    const t = finalizeTexture(flC, 1, 1, true, maxAnisotropy);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  const foliageCanopy = makeLeafTex(0);
  const foliageCanopyWarm = makeLeafTex(24);

  const [hvC, hv] = makeCanvas(256, 256);
  hv.clearRect(0, 0, 256, 256);
  for (let vx = 10; vx < 250; vx += 14) {
    const strandLen = 120 + rand() * 115;
    hv.strokeStyle = '#5c4b2c';
    hv.lineWidth = 2.2;
    hv.beginPath();
    hv.moveTo(vx, 0);
    let cx = vx;
    for (let vy = 16; vy < strandLen; vy += 16) {
      cx += (rand() - 0.5) * 8;
      hv.lineTo(cx, vy);
    }
    hv.stroke();
    for (let vy = 10; vy < strandLen; vy += 12) {
      const lx = vx + (rand() - 0.5) * 14;
      hv.fillStyle = 'rgba(110, 118, 56, 0.9)';
      hv.beginPath();
      hv.ellipse(lx, vy, 7 + rand() * 4, 3.5 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
      hv.fill();
    }
  }
  const hangingVines = finalizeTexture(hvC, 1, 1, true, maxAnisotropy);
  hangingVines.wrapS = THREE.RepeatWrapping;
  hangingVines.wrapT = THREE.ClampToEdgeWrapping;

  // ==========================================================================
  // 8. BLOB SHADOW, BLASTER GLOW & CANTINA MUD-PLASTER CEILING
  // ==========================================================================
  const [bsC, bs] = makeCanvas(128, 128);
  const bsGrad = bs.createRadialGradient(64, 64, 8, 64, 64, 60);
  bsGrad.addColorStop(0, 'rgba(10, 8, 6, 0.72)');
  bsGrad.addColorStop(0.55, 'rgba(10, 8, 6, 0.34)');
  bsGrad.addColorStop(1, 'rgba(10, 8, 6, 0)');
  bs.fillStyle = bsGrad;
  bs.fillRect(0, 0, 128, 128);
  const blobShadow = finalizeTexture(bsC, 1, 1, true, 1);
  blobShadow.wrapS = THREE.ClampToEdgeWrapping;
  blobShadow.wrapT = THREE.ClampToEdgeWrapping;

  const [bgC, bg] = makeCanvas(64, 64);
  const bgGrad = bg.createRadialGradient(32, 32, 2, 32, 32, 30);
  bgGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  bgGrad.addColorStop(0.35, 'rgba(255, 210, 130, 0.85)');
  bgGrad.addColorStop(1, 'rgba(255, 140, 50, 0)');
  bg.fillStyle = bgGrad;
  bg.fillRect(0, 0, 64, 64);
  const blasterGlow = finalizeTexture(bgC, 1, 1, true, 1);
  blasterGlow.wrapS = THREE.ClampToEdgeWrapping;
  blasterGlow.wrapT = THREE.ClampToEdgeWrapping;

  const [cpC, cp] = makeCanvas(128, 128);
  cp.fillStyle = '#5c4632';
  cp.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    cp.fillStyle = rand() > 0.5 ? 'rgba(24, 16, 10, 0.14)' : 'rgba(205, 166, 118, 0.09)';
    cp.fillRect(rand() * 128, rand() * 128, 3, 3);
  }
  const ceilingPlaster = finalizeTexture(cpC, 4, 4, true, maxAnisotropy);

  // ==========================================================================
  // 9. HAND-PAINTED PS2 FACES & OUTFIT TEXTURES + TATOOINE TWIN-SUN SKY DOME
  // ==========================================================================
  const makePS2Face = (
    skinBase: string,
    skinShadow: string,
    eyeIris: string,
    hairTone: string,
    lipTone: string,
    scarsOrStubble: boolean
  ) => {
    const [fc, f] = makeCanvas(256, 256);
    const baseGrad = f.createRadialGradient(128, 124, 18, 128, 130, 118);
    baseGrad.addColorStop(0, skinBase);
    baseGrad.addColorStop(0.68, skinBase);
    baseGrad.addColorStop(1, skinShadow);
    f.fillStyle = baseGrad;
    f.fillRect(0, 0, 256, 256);

    const chinSh = f.createLinearGradient(0, 155, 0, 230);
    chinSh.addColorStop(0, 'rgba(110, 62, 38, 0)');
    chinSh.addColorStop(1, 'rgba(92, 48, 28, 0.34)');
    f.fillStyle = chinSh;
    f.fillRect(60, 155, 136, 75);

    const cheekL = f.createRadialGradient(104, 138, 2, 104, 138, 17);
    cheekL.addColorStop(0, 'rgba(195, 104, 82, 0.22)');
    cheekL.addColorStop(1, 'rgba(195, 104, 82, 0)');
    f.fillStyle = cheekL;
    f.fillRect(82, 118, 44, 44);

    const cheekR = f.createRadialGradient(152, 138, 2, 152, 138, 17);
    cheekR.addColorStop(0, 'rgba(195, 104, 82, 0.22)');
    cheekR.addColorStop(1, 'rgba(195, 104, 82, 0)');
    f.fillStyle = cheekR;
    f.fillRect(130, 118, 44, 44);

    f.fillStyle = hairTone;
    f.fillRect(0, 0, 70, 256);
    f.fillRect(186, 0, 70, 256);
    f.fillRect(0, 0, 256, 68);

    const drawEye = (ex: number, ey: number, flip: number) => {
      f.fillStyle = 'rgba(85, 48, 34, 0.26)';
      f.beginPath();
      f.ellipse(ex, ey - 2, 13, 8.5, 0, 0, Math.PI * 2);
      f.fill();
      f.fillStyle = '#faf6f0';
      f.beginPath();
      f.ellipse(ex, ey, 10.5, 6.2, 0, 0, Math.PI * 2);
      f.fill();
      const irisGrad = f.createRadialGradient(ex, ey - 1, 1, ex, ey, 5.2);
      irisGrad.addColorStop(0, '#ffffff');
      irisGrad.addColorStop(0.35, eyeIris);
      irisGrad.addColorStop(1, '#182436');
      f.fillStyle = irisGrad;
      f.beginPath();
      f.arc(ex, ey, 5.2, 0, Math.PI * 2);
      f.fill();
      f.fillStyle = '#101218';
      f.beginPath();
      f.arc(ex, ey, 2.3, 0, Math.PI * 2);
      f.fill();
      f.fillStyle = '#ffffff';
      f.beginPath();
      f.arc(ex - 1.7, ey - 1.7, 1.5, 0, Math.PI * 2);
      f.fill();
      f.strokeStyle = '#1e1410';
      f.lineWidth = 2.6;
      f.beginPath();
      f.moveTo(ex - 11.5, ey - 1);
      f.quadraticCurveTo(ex, ey - 8, ex + 11.5, ey - 1);
      f.stroke();
      f.strokeStyle = hairTone;
      f.lineWidth = 2.4;
      f.beginPath();
      f.moveTo(ex - 11 * flip, ey - 10.5);
      f.quadraticCurveTo(ex, ey - 14.8, ex + 10 * flip, ey - 9.5);
      f.stroke();
    };
    drawEye(106, 118, 1);
    drawEye(150, 118, -1);

    f.fillStyle = 'rgba(255, 240, 224, 0.28)';
    f.fillRect(126.5, 118, 3, 18);
    f.fillStyle = 'rgba(128, 72, 48, 0.34)';
    f.beginPath();
    f.moveTo(128, 118);
    f.lineTo(132.5, 139);
    f.lineTo(123.5, 140);
    f.closePath();
    f.fill();

    f.fillStyle = lipTone;
    f.beginPath();
    f.ellipse(128, 153, 9.5, 2.8, 0, 0, Math.PI * 2);
    f.fill();
    f.strokeStyle = '#75382e';
    f.lineWidth = 1.6;
    f.beginPath();
    f.moveTo(118, 153);
    f.quadraticCurveTo(128, 155.5, 138, 153);
    f.stroke();

    if (scarsOrStubble) {
      f.fillStyle = 'rgba(42, 32, 26, 0.16)';
      f.fillRect(88, 146, 80, 34);
    }

    const t = finalizeTexture(fc, 1, 1, true, maxAnisotropy);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };

  const faceScoundrel = makePS2Face('#eac2a2', '#b8825e', '#3b82f6', '#b8965c', '#c78874', false);
  const faceCitizenWarm = makePS2Face('#e9c2a0', '#b47f5a', '#4f6d5a', '#6d4e34', '#c97e72', false);
  const faceMechanic = makePS2Face('#d69c72', '#9a603c', '#7c4a21', '#2f2620', '#9f6552', true);

  const [stC, st] = makeCanvas(256, 256);
  const stSkin = st.createLinearGradient(0, 0, 0, 256);
  stSkin.addColorStop(0, '#dfb592');
  stSkin.addColorStop(0.55, '#cf9d78');
  stSkin.addColorStop(1, '#a97452');
  st.fillStyle = stSkin;
  st.fillRect(0, 0, 256, 256);
  for (const cx of [64, 192]) {
    const sh = st.createRadialGradient(cx, 84, 4, cx, 84, 44);
    sh.addColorStop(0, 'rgba(130, 74, 46, 0.3)');
    sh.addColorStop(1, 'rgba(130, 74, 46, 0)');
    st.fillStyle = sh;
    st.fillRect(cx - 48, 34, 96, 100);
  }
  st.fillStyle = 'rgba(116, 62, 38, 0.22)';
  st.fillRect(190, 24, 4, 128);
  st.fillRect(62, 50, 4, 96);

  const sashGrad = st.createLinearGradient(0, 168, 0, 256);
  sashGrad.addColorStop(0, '#a3281d');
  sashGrad.addColorStop(0.5, '#7c1a12');
  sashGrad.addColorStop(1, '#3d1d17');
  st.fillStyle = sashGrad;
  st.fillRect(0, 168, 256, 88);
  st.fillStyle = '#dcb266';
  st.fillRect(0, 172, 256, 5);
  st.fillRect(0, 226, 256, 4);
  for (let x = 8; x < 256; x += 28) {
    st.fillStyle = 'rgba(0,0,0,0.24)';
    st.fillRect(x, 178, 8, 48);
  }
  const scoundrelTorso = finalizeTexture(stC, 1, 1, true, maxAnisotropy);

  const [trC, tr] = makeCanvas(256, 256);
  tr.fillStyle = '#312924';
  tr.fillRect(0, 0, 256, 256);
  tr.fillStyle = '#298392';
  tr.fillRect(108, 0, 40, 88);
  tr.fillStyle = '#1b5561';
  for (let y = 10; y < 86; y += 14) tr.fillRect(112, y, 32, 4);
  tr.strokeStyle = '#7b6550';
  tr.lineWidth = 3;
  for (let y = 40; y < 240; y += 36) {
    tr.beginPath();
    tr.moveTo(0, y);
    tr.lineTo(256, y + 14);
    tr.stroke();
  }
  tr.fillStyle = '#4e545c';
  tr.fillRect(0, 145, 256, 111);
  for (let y = 154; y < 248; y += 22) {
    tr.fillStyle = 'rgba(20, 22, 26, 0.48)';
    tr.fillRect(0, y, 256, 4);
    tr.fillStyle = 'rgba(215, 222, 230, 0.16)';
    tr.fillRect(0, y + 4, 256, 2);
  }
  const scoundrelTrousers = finalizeTexture(trC, 1, 1, true, maxAnisotropy);

  const makeGownTexture = (bodiceCol: string, skirtTop: string, skirtBot: string, trimCol: string) => {
    const [gc, g] = makeCanvas(256, 256);
    g.fillStyle = '#e2ba96';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = bodiceCol;
    g.fillRect(0, 24, 256, 78);
    g.fillStyle = '#e2ba96';
    g.beginPath();
    g.moveTo(106, 20);
    g.lineTo(150, 20);
    g.lineTo(128, 72);
    g.closePath();
    g.fill();
    g.fillStyle = '#5f4534';
    g.fillRect(0, 88, 256, 24);
    g.fillStyle = '#e2d6bc';
    for (let x = 0; x < 256; x += 16) {
      g.beginPath();
      g.arc(x + 8, 112, 6, 0, Math.PI);
      g.fill();
    }
    g.strokeStyle = trimCol;
    g.lineWidth = 2.5;
    g.strokeRect(0, 88, 256, 22);
    const sg = g.createLinearGradient(0, 112, 0, 256);
    sg.addColorStop(0, skirtTop);
    sg.addColorStop(1, skirtBot);
    g.fillStyle = sg;
    g.fillRect(0, 112, 256, 144);
    for (let x = 10; x < 256; x += 22) {
      g.fillStyle = 'rgba(15, 20, 24, 0.16)';
      g.fillRect(x, 114, 6, 140);
      g.fillStyle = 'rgba(255, 250, 235, 0.08)';
      g.fillRect(x + 6, 114, 4, 140);
    }
    g.fillStyle = trimCol;
    g.fillRect(0, 236, 256, 14);
    g.strokeStyle = trimCol;
    for (let x = 12; x < 256; x += 24) {
      g.beginPath();
      g.arc(x, 230, 8, Math.PI, 0);
      g.stroke();
    }
    return finalizeTexture(gc, 1, 1, true, maxAnisotropy);
  };
  const citizenGownTeal = makeGownTexture('#9b7e58', '#687a78', '#425050', '#d8b468');
  const citizenGownOlive = makeGownTexture('#7c5238', '#8c6b4e', '#58422f', '#cca258');
  const citizenTunicSand = makeGownTexture('#b89b72', '#7d6952', '#4c3f30', '#c49d56');

  const makeHairTex = (c1: string, c2: string) => {
    const [hc2, h2] = makeCanvas(128, 128);
    const hg = h2.createLinearGradient(0, 0, 0, 128);
    hg.addColorStop(0, c1);
    hg.addColorStop(1, c2);
    h2.fillStyle = hg;
    h2.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 2.5) {
      h2.fillStyle = rand() > 0.45 ? 'rgba(255,245,215,0.2)' : 'rgba(25,18,12,0.22)';
      h2.fillRect(x, 0, 1.5, 128);
    }
    return finalizeTexture(hc2, 1, 1, true, maxAnisotropy);
  };
  const hairBlonde = makeHairTex('#dec082', '#9c7c44');
  const hairChestnut = makeHairTex('#725238', '#3d2a1b');

  const [haC, ha] = makeCanvas(256, 256);
  const haGrad = ha.createLinearGradient(0, 0, 256, 256);
  haGrad.addColorStop(0, '#464f5c');
  haGrad.addColorStop(0.5, '#2e3540');
  haGrad.addColorStop(1, '#1c2129');
  ha.fillStyle = haGrad;
  ha.fillRect(0, 0, 256, 256);
  ha.strokeStyle = '#aeb9c7';
  ha.lineWidth = 4;
  ha.strokeRect(10, 10, 236, 236);
  ha.strokeStyle = '#d4a853';
  ha.lineWidth = 2.5;
  ha.beginPath();
  ha.moveTo(128, 16);
  ha.lineTo(222, 128);
  ha.lineTo(128, 240);
  ha.lineTo(34, 128);
  ha.closePath();
  ha.stroke();
  const hunterArmor = finalizeTexture(haC, 1, 1, true, maxAnisotropy);

  // Tatooine Binary-Sun Desert Horizon Sky Dome (warm blue-dust zenith -> sunlit gold-sand haze)
  const [skC, sk] = makeCanvas(256, 256);
  const skGrad = sk.createLinearGradient(0, 0, 0, 256);
  skGrad.addColorStop(0.0, '#4e6f8f'); // Crisp high desert sky
  skGrad.addColorStop(0.24, '#8b999c'); // Dusty turquoise-slate
  skGrad.addColorStop(0.44, '#d6b687'); // Sun-baked Tatooine haze
  skGrad.addColorStop(0.58, '#e8c488'); // Glowing binary-sun horizon
  skGrad.addColorStop(1.0, '#c89b64');
  sk.fillStyle = skGrad;
  sk.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const cx = rand() * 256;
    const cy = 54 + rand() * 76;
    const w = 30 + rand() * 68;
    const h = 3 + rand() * 8;
    sk.fillStyle = rand() > 0.4 ? 'rgba(255, 242, 212, 0.16)' : 'rgba(136, 114, 92, 0.12)';
    sk.beginPath();
    sk.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
    sk.fill();
  }
  const skyDomePS2 = finalizeTexture(skC, 1, 1, true, maxAnisotropy);
  skyDomePS2.wrapS = THREE.ClampToEdgeWrapping;
  skyDomePS2.wrapT = THREE.ClampToEdgeWrapping;

  // Mos Espa Grandstand Tiered Crowd Texture (stepped stone risers + packed spectators)
  const [crC, cr] = makeCanvas(256, 256);
  cr.fillStyle = '#9a7852';
  cr.fillRect(0, 0, 256, 256);
  const crowdPalette = [
    '#d9b68c', '#8c5332', '#2f5d6b', '#b86e2e', '#d6c6ad',
    '#6b3c28', '#3e4e68', '#c79348', '#526348', '#9e3e2f',
  ];
  const rowH = 16;
  for (let row = 0; row < 16; row++) {
    const ry = row * rowH;
    // Stone riser shadow band + sunlit lip
    cr.fillStyle = '#6f5236';
    cr.fillRect(0, ry, 256, 4);
    cr.fillStyle = '#bfa074';
    cr.fillRect(0, ry + 4, 256, 2);
    cr.fillStyle = '#8b6a46';
    cr.fillRect(0, ry + 6, 256, rowH - 6);
    // Seated spectator shoulders & heads packed along row
    for (let sx = 2; sx < 254; sx += 5 + Math.floor(rand() * 3)) {
      const robe = crowdPalette[Math.floor(rand() * crowdPalette.length)];
      const headShade = rand() > 0.35 ? '#caa074' : '#7c5336';
      cr.fillStyle = robe;
      cr.fillRect(sx, ry + 7, 4, 8);
      cr.fillStyle = headShade;
      cr.fillRect(sx + 1, ry + 3, 2.5, 4);
    }
  }
  // Subtle vertical sandstone aisle divider lines
  cr.fillStyle = '#cdb085';
  cr.fillRect(0, 0, 6, 256);
  cr.fillRect(126, 0, 6, 256);
  const crowdTier = finalizeTexture(crC, 4, 3, true, maxAnisotropy);

  return {
    cobblestonePaving,
    cobblestoneNormal,
    cobblestoneSpecular,
    stoneWallArcade,
    stoneWallNormal,
    stoneWallSpecular,
    carvedBalustrade,
    stainedLatticeWindow,
    stainedLatticeEmissive,
    cantinaMosaic,
    cantinaMosaicNormal,
    cantinaMosaicSpecular,
    carpetMedallion,
    desertSand,
    desertSandNormal,
    metalPlating,
    metalPlatingNormal,
    metalPlatingSpecular,
    aurebeshSignAmber,
    aurebeshSignCyan,
    tapestryBanner,
    holoScreen,
    cargoStripe,
    clothFabric,
    clothNormal,
    tarpStriped,
    barkWood,
    barkNormal,
    foliageCanopy,
    foliageCanopyWarm,
    hangingVines,
    blobShadow,
    blasterGlow,
    ceilingPlaster,
    faceScoundrel,
    faceCitizenWarm,
    faceMechanic,
    scoundrelTorso,
    scoundrelTrousers,
    citizenGownTeal,
    citizenGownOlive,
    citizenTunicSand,
    hairBlonde,
    hairChestnut,
    hunterArmor,
    skyDomePS2,
    crowdTier,
  };
}
