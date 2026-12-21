import * as THREE from 'three';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function shadeHex(hex: number, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r * factor)}, ${clamp(g * factor)}, ${clamp(b * factor)})`;
}

function rgbaHex(hex: number, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function finalizeCharTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const cache = new Map<string, THREE.CanvasTexture>();

export function disposeCharacterTextureCache() {
  cache.forEach((t) => t.dispose());
  cache.clear();
}

/**
 * 256x256 procedural PS2/modern Star Wars armor plate texture:
 * Panel seams, bevel highlights, rivets, edge wear chipping, carbon-scoring scratches,
 * lower-leg Tatooine sand dust gradient, and optional squad markings/stripe decal.
 */
export function getArmorTexture(
  baseHex: number,
  accentHex: number,
  dustAmount = 0.28,
  withMarking = false
): THREE.CanvasTexture {
  const key = `armor_${baseHex.toString(16)}_${accentHex.toString(16)}_${dustAmount.toFixed(2)}_${withMarking ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256);
  const rand = makeRng(hashStr(key));

  // Brushed directional metallic base gradient (classic PS2 top-down AO baked into armor)
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, shadeHex(baseHex, 1.18));
  bg.addColorStop(0.45, shadeHex(baseHex, 1.0));
  bg.addColorStop(0.82, shadeHex(baseHex, 0.78));
  bg.addColorStop(1.0, shadeHex(baseHex, 0.62));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Fine brushed metal horizontal micro-grain
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, 256, 1);
  }

  // Painted armor panel grid seams with bright bevel edge & dark shadow groove
  const panels = [
    [10, 10, 114, 108],
    [132, 10, 114, 108],
    [10, 128, 236, 56],
    [10, 194, 110, 52],
    [130, 194, 116, 52],
  ];
  panels.forEach(([x, y, w, h]) => {
    // Inner panel subtle tonal variation
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, w, h);
    // Dark recessed seam
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.68)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    // Top-left specular bevel edge
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + h - 2);
    ctx.lineTo(x + 2, y + 2);
    ctx.lineTo(x + w - 2, y + 2);
    ctx.stroke();

    // Corner rivets
    for (const [rx, ry] of [
      [x + 8, y + 8],
      [x + w - 8, y + 8],
      [x + 8, y + h - 8],
      [x + w - 8, y + h - 8],
    ]) {
      ctx.fillStyle = 'rgba(20, 20, 24, 0.65)';
      ctx.beginPath();
      ctx.arc(rx + 1, ry + 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 240, 248, 0.45)';
      ctx.beginPath();
      ctx.arc(rx, ry, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Optional painted squad stripe / geometric shoulder marking
  if (withMarking) {
    ctx.fillStyle = rgbaHex(accentHex, 0.9);
    ctx.fillRect(0, 44, 256, 22);
    ctx.fillStyle = rgbaHex(accentHex, 0.72);
    ctx.beginPath();
    ctx.moveTo(106, 134);
    ctx.lineTo(150, 134);
    ctx.lineTo(164, 178);
    ctx.lineTo(92, 178);
    ctx.closePath();
    ctx.fill();
    // Subtle weathering chip marks across painted stripe
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = shadeHex(baseHex, 1.15);
      ctx.fillRect(rand() * 256, 44 + rand() * 22, 2 + rand() * 5, 1 + rand() * 2);
    }
  }

  // Carbon-scoring blaster grazes & metallic edge-wear scratches
  for (let i = 0; i < 12; i++) {
    const sx = rand() * 230 + 12;
    const sy = rand() * 220 + 12;
    const r = 4 + rand() * 14;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    sg.addColorStop(0, 'rgba(18, 16, 14, 0.42)');
    sg.addColorStop(1, 'rgba(18, 16, 14, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.strokeStyle = 'rgba(235, 240, 246, 0.48)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 28; i++) {
    const x1 = rand() * 256;
    const y1 = rand() * 256;
    const len = 6 + rand() * 20;
    const ang = (rand() - 0.5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Tatooine sandstone dust & faint rust accumulating near lower edges / boots
  if (dustAmount > 0.01) {
    const dust = ctx.createLinearGradient(0, 145, 0, 256);
    dust.addColorStop(0, 'rgba(196, 152, 98, 0)');
    dust.addColorStop(0.65, `rgba(196, 152, 98, ${dustAmount * 0.65})`);
    dust.addColorStop(1, `rgba(176, 128, 76, ${dustAmount})`);
    ctx.fillStyle = dust;
    ctx.fillRect(0, 145, 256, 111);
  }

  const tex = finalizeCharTex(c, 1, 1);
  cache.set(key, tex);
  return tex;
}

/**
 * 256x256 procedural cloth/leather texture with woven grain, stitching lines,
 * baked PS2 crease AO shadows, weathered hems, and optional desert sand dusting.
 */
export function getClothTexture(
  baseHex: number,
  stitchHex: number,
  isLeather = false,
  dustAmount = 0.24
): THREE.CanvasTexture {
  const key = `cloth_${baseHex.toString(16)}_${stitchHex.toString(16)}_${isLeather ? 1 : 0}_${dustAmount.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256);
  const rand = makeRng(hashStr(key));

  // Top-lit -> bottom-dark AO gradient (classic PS2 hand-painted lighting depth)
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, shadeHex(baseHex, 1.16));
  bg.addColorStop(0.55, shadeHex(baseHex, 0.98));
  bg.addColorStop(1, shadeHex(baseHex, 0.7));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  if (isLeather) {
    // Pebbled leather grain + subtle sheen creases
    for (let i = 0; i < 650; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 1.2 + rand() * 2.6;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,240,220,0.045)' : 'rgba(0,0,0,0.08)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Worn crease highlights
    for (let i = 0; i < 16; i++) {
      const y = 18 + rand() * 220;
      ctx.strokeStyle = rand() > 0.45 ? 'rgba(255,228,195,0.12)' : 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + (rand() - 0.5) * 20, 170, y + (rand() - 0.5) * 20, 256, y);
      ctx.stroke();
    }
  } else {
    // Tight woven linen/wool crosshatch
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, 256, 1);
    }
    for (let x = 0; x < 256; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(x, 0, 1, 256);
    }
    // Soft vertical drape fold AO shadows
    for (let i = 0; i < 7; i++) {
      const fx = i * 38 + 12 + (rand() - 0.5) * 10;
      const fg = ctx.createLinearGradient(fx - 16, 0, fx + 16, 0);
      fg.addColorStop(0, 'rgba(0,0,0,0)');
      fg.addColorStop(0.5, 'rgba(0,0,0,0.22)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(fx - 16, 0, 32, 256);
    }
  }

  // Tailored seam & dashed stitching borders
  ctx.strokeStyle = 'rgba(0,0,0,0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.strokeStyle = rgbaHex(stitchHex, 0.72);
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(14, 14, 228, 228);
  ctx.beginPath();
  ctx.moveTo(128, 14);
  ctx.lineTo(128, 242);
  ctx.stroke();
  ctx.setLineDash([]);

  // Embroidered lower hem band
  ctx.fillStyle = rgbaHex(stitchHex, 0.52);
  ctx.fillRect(0, 226, 256, 8);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 234, 256, 4);

  // Subtle desert dust creeping up from hem
  if (dustAmount > 0.01) {
    const dust = ctx.createLinearGradient(0, 175, 0, 256);
    dust.addColorStop(0, 'rgba(198, 155, 102, 0)');
    dust.addColorStop(1, `rgba(182, 134, 82, ${dustAmount})`);
    ctx.fillStyle = dust;
    ctx.fillRect(0, 175, 256, 81);
  }

  const tex = finalizeCharTex(c, 1, 1);
  cache.set(key, tex);
  return tex;
}

/**
 * 256x256 painterly PS2-era Star Wars character face texture:
 * Warm shading, sculpted brow shadow, nose bridge highlight, expressive eyes + catchlights,
 * optional grizzled stubble, scar, or beauty mark/lip tint.
 */
export function getFaceTexture(opts: {
  skinHex: number;
  eyeHex: number;
  browHex: number;
  stubble?: boolean;
  scar?: boolean;
  feminine?: boolean;
  weathered?: boolean;
}): THREE.CanvasTexture {
  const key = `face_${opts.skinHex.toString(16)}_${opts.eyeHex.toString(16)}_${opts.browHex.toString(16)}_${opts.stubble ? 1 : 0}_${opts.scar ? 1 : 0}_${opts.feminine ? 1 : 0}_${opts.weathered ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256);
  const rand = makeRng(hashStr(key));

  // Skin base with subtle vertical contour shading (forehead lit, jaw/neck grounded in shadow)
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, shadeHex(opts.skinHex, 0.92));
  bg.addColorStop(0.35, shadeHex(opts.skinHex, 1.08));
  bg.addColorStop(0.75, shadeHex(opts.skinHex, 0.96));
  bg.addColorStop(1, shadeHex(opts.skinHex, 0.72));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheek blush & nose warmth
  const cheek = (cx: number, cy: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  cheek(102, 138, 22, opts.feminine ? 'rgba(195, 92, 86, 0.28)' : 'rgba(170, 92, 74, 0.16)');
  cheek(154, 138, 22, opts.feminine ? 'rgba(195, 92, 86, 0.28)' : 'rgba(170, 92, 74, 0.16)');

  // Brow & orbital eye socket shadow (SphereGeometry UV center front faces u=0.5 => x=128)
  cheek(108, 108, 22, 'rgba(62, 34, 22, 0.34)');
  cheek(148, 108, 22, 'rgba(62, 34, 22, 0.34)');

  // Nose bridge highlight & subtle nostril shadow
  ctx.fillStyle = 'rgba(255, 240, 220, 0.28)';
  ctx.beginPath();
  ctx.ellipse(128, 122, 6, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(68, 36, 22, 0.38)';
  ctx.beginPath();
  ctx.ellipse(128, 141, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive PS2 painted eyes + crisp catchlights
  for (const ex of [108, 148]) {
    ctx.fillStyle = '#ede7de';
    ctx.beginPath();
    ctx.ellipse(ex, 110, 9.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = shadeHex(opts.eyeHex, 1.0);
    ctx.beginPath();
    ctx.arc(ex, 110, 4.6, 0, Math.PI * 2);
    ctx.fill();
    // Pupil
    ctx.fillStyle = '#0f1218';
    ctx.beginPath();
    ctx.arc(ex, 110, 2.3, 0, Math.PI * 2);
    ctx.fill();
    // Specular catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1.8, 108.2, 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash / lid shadow
    ctx.strokeStyle = opts.feminine ? '#1e1312' : '#2d1c14';
    ctx.lineWidth = opts.feminine ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.ellipse(ex, 109.5, 10, 5.2, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }

  // Painted eyebrows
  ctx.strokeStyle = shadeHex(opts.browHex, 0.9);
  ctx.lineWidth = opts.feminine ? 3.0 : 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(95, 97);
  ctx.quadraticCurveTo(108, 92, 120, 96);
  ctx.moveTo(136, 96);
  ctx.quadraticCurveTo(148, 92, 161, 97);
  ctx.stroke();

  // Mouth / lips
  ctx.fillStyle = opts.feminine ? 'rgba(176, 82, 78, 0.78)' : 'rgba(132, 72, 62, 0.56)';
  ctx.beginPath();
  ctx.ellipse(128, 162, 12, opts.feminine ? 4.4 : 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(58, 28, 22, 0.58)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(116, 162);
  ctx.quadraticCurveTo(128, 164, 140, 162);
  ctx.stroke();

  // Optional grizzled stubble across jaw
  if (opts.stubble) {
    for (let i = 0; i < 420; i++) {
      const x = 90 + rand() * 76;
      const y = 148 + rand() * 52;
      if (Math.hypot((x - 128) * 0.95, y - 166) < 42) {
        ctx.fillStyle = 'rgba(38, 28, 22, 0.28)';
        ctx.fillRect(x, y, 1.5, 2.2);
      }
    }
  }

  // Optional weathered cheek/eye lines
  if (opts.weathered) {
    ctx.strokeStyle = 'rgba(72, 42, 26, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(104, 82);
    ctx.quadraticCurveTo(128, 79, 152, 82);
    ctx.moveTo(96, 126);
    ctx.lineTo(106, 146);
    ctx.moveTo(160, 126);
    ctx.lineTo(150, 146);
    ctx.stroke();
  }

  // Optional bounty hunter cheek scar
  if (opts.scar) {
    ctx.strokeStyle = 'rgba(130, 58, 48, 0.62)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(146, 94);
    ctx.lineTo(154, 134);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 228, 206, 0.35)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(148, 94);
    ctx.lineTo(156, 134);
    ctx.stroke();
  }

  const tex = finalizeCharTex(c, 1, 1);
  cache.set(key, tex);
  return tex;
}

/**
 * 256x256 brushed droid chassis texture with heat vents, circular joint collars,
 * indicator dots, and subtle oil grime streaks.
 */
export function getDroidTexture(baseHex: number, trimHex: number): THREE.CanvasTexture {
  const key = `droid_${baseHex.toString(16)}_${trimHex.toString(16)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const [c, ctx] = makeCanvas(256);
  const rand = makeRng(hashStr(key));

  const bg = ctx.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, shadeHex(baseHex, 1.25));
  bg.addColorStop(0.5, shadeHex(baseHex, 1.0));
  bg.addColorStop(1, shadeHex(baseHex, 0.68));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal lathe spin sheen lines
  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(0, y, 256, 1);
  }

  // Chassis plating seams & cooling vents
  ctx.strokeStyle = 'rgba(15, 16, 20, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(12, 16, 232, 92);
  ctx.strokeRect(12, 120, 110, 116);
  ctx.strokeRect(134, 120, 110, 116);

  // Cooling vent louvers
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(15, 18, 22, 0.8)';
    ctx.fillRect(32, 140 + i * 13, 68, 6);
    ctx.fillStyle = rgbaHex(trimHex, 0.45);
    ctx.fillRect(32, 146 + i * 13, 68, 2);
  }

  // Accent telemetry stripe + circular socket collar
  ctx.fillStyle = rgbaHex(trimHex, 0.85);
  ctx.fillRect(12, 54, 232, 12);
  ctx.strokeStyle = rgbaHex(trimHex, 0.9);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(189, 178, 24, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle oil streak grime
  for (let i = 0; i < 10; i++) {
    const x = 18 + rand() * 220;
    const y = 20 + rand() * 140;
    ctx.fillStyle = 'rgba(22, 18, 12, 0.24)';
    ctx.fillRect(x, y, 2 + rand() * 3, 24 + rand() * 55);
  }

  const tex = finalizeCharTex(c, 1, 1);
  cache.set(key, tex);
  return tex;
}
