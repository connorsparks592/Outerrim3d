import * as THREE from 'three';

/**
 * Bakes Final Fantasy XII-style per-vertex ambient occlusion & warm/cool tinting
 * directly onto any BufferGeometry so wall-floor joints darken naturally and cornices catch light.
 */
export function bakeVerticalAO(
  geo: THREE.BufferGeometry,
  minY: number,
  maxY: number,
  bottomFactor = 0.52,
  topFactor = 1.06,
  baseHex = 0xffffff,
  noiseAmt = 0.05
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const base = new THREE.Color(baseHex);
  const span = Math.max(0.001, maxY - minY);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((y - minY) / span, 0, 1);
    const smoothT = t * t * (3 - 2 * t);
    const hash = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    const jitter = ((hash - Math.floor(hash)) - 0.5) * 2 * noiseAmt;
    const shade = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(bottomFactor, topFactor, smoothT) + jitter,
      0.28,
      1.15
    );
    // Warm highlights, slightly cooler grounded shadows
    colors[i * 3] = base.r * shade;
    colors[i * 3 + 1] = base.g * shade * THREE.MathUtils.lerp(0.96, 1.0, smoothT);
    colors[i * 3 + 2] = base.b * shade * THREE.MathUtils.lerp(1.03, 0.96, smoothT);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Bakes per-vertex sunlight & deep shadow into terrain or cobblestone ground meshes
 * with darkened AO along plaza edges, building footprints, and sunken recesses.
 */
export function bakeGroundAO(
  geo: THREE.BufferGeometry,
  zone: 'cantina' | 'spaceport'
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let shade = 0.96;
    if (zone === 'cantina') {
      const r = Math.hypot(x, z);
      // Darken near outer wall bases & central bar base
      const wallAO = THREE.MathUtils.smoothstep(r, 14.5, 11.2);
      const barAO = THREE.MathUtils.smoothstep(r, 2.8, 4.4);
      shade = 0.62 + 0.38 * wallAO * (0.68 + 0.32 * barAO);
    } else {
      // Transition cleanly from packed Mos Eisley sandstone street grid (|x|<42, -25<z<26) to rolling Dune Sea
      const inPlazaX = THREE.MathUtils.smoothstep(Math.abs(x), 45, 36);
      const inPlazaZ = THREE.MathUtils.smoothstep(z, -28, -22) * THREE.MathUtils.smoothstep(z, 29, 22);
      const onPromenade = inPlazaX * inPlazaZ;

      // Darken street gutters along West Bazaar alleys (-22..-13) & Cantina/Docking Bay perimeter
      const bazaarAO =
        x < -12 && x > -38 && z > -21 && z < 18
          ? 0.78 + 0.22 * THREE.MathUtils.smoothstep(Math.abs(x + 22), 0, 8)
          : 1.0;

      // Subtle mottled sandstone & windblown sand variation
      const mottle = Math.sin(x * 0.22 + z * 0.18) * Math.cos(x * 0.11 - z * 0.25) * 0.065;
      const duneLit = THREE.MathUtils.clamp(0.9 + y * 0.042 + mottle, 0.72, 1.08);
      shade = THREE.MathUtils.lerp(duneLit, 0.91 * bazaarAO + mottle, onPromenade);
    }

    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.985;
    colors[i * 3 + 2] = shade * 0.95;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Generates an FFXII-style PS2 half/quarter-res bloom post-process quad material
 * using the 640x480 main render target + downsampled 160x120 glow buffer.
 */
export function createPS2BloomMaterials(
  sceneTex: THREE.Texture,
  bloomTex: THREE.Texture
): {
  extractMat: THREE.ShaderMaterial;
  compositeMat: THREE.ShaderMaterial;
} {
  const extractMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: sceneTex },
      texelSize: { value: new THREE.Vector2(1 / 640, 1 / 480) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 texelSize;
      varying vec2 vUv;
      vec3 sampleBright(vec2 uv) {
        vec3 c = texture2D(tDiffuse, uv).rgb;
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        float soft = smoothstep(0.58, 0.96, lum);
        return c * soft;
      }
      void main() {
        vec2 o = texelSize * 2.5;
        vec3 sum = sampleBright(vUv) * 0.28;
        sum += sampleBright(vUv + vec2(o.x, 0.0)) * 0.18;
        sum += sampleBright(vUv - vec2(o.x, 0.0)) * 0.18;
        sum += sampleBright(vUv + vec2(0.0, o.y)) * 0.18;
        sum += sampleBright(vUv - vec2(0.0, o.y)) * 0.18;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: sceneTex },
      tBloom: { value: bloomTex },
      bloomStrength: { value: 0.46 },
      bloomTexel: { value: new THREE.Vector2(1 / 160, 1 / 120) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tBloom;
      uniform float bloomStrength;
      uniform vec2 bloomTexel;
      varying vec2 vUv;
      void main() {
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        vec2 o = bloomTexel * 1.5;
        vec3 glow = texture2D(tBloom, vUv).rgb * 0.36;
        glow += texture2D(tBloom, vUv + vec2(o.x, o.y)).rgb * 0.16;
        glow += texture2D(tBloom, vUv + vec2(-o.x, o.y)).rgb * 0.16;
        glow += texture2D(tBloom, vUv + vec2(o.x, -o.y)).rgb * 0.16;
        glow += texture2D(tBloom, vUv + vec2(-o.x, -o.y)).rgb * 0.16;
        vec3 finalCol = base + glow * bloomStrength;
        // Gentle PS2 Archades warm-highlight filmic rolloff
        finalCol = finalCol / (vec3(1.0) + finalCol * 0.1);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });

  return { extractMat, compositeMat };
}
