import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface BatchStats {
  originalMeshes: number;
  batchedMeshes: number;
  originalCasters: number;
  batchedCasters: number;
  uniqueMaterialsBefore: number;
  uniqueMaterialsAfter: number;
}

function getMaterialKey(mat: THREE.Material): string {
  const m = mat as THREE.MeshPhongMaterial & THREE.MeshLambertMaterial & THREE.MeshBasicMaterial;
  const parts: (string | number | boolean | undefined)[] = [
    mat.type,
    m.color ? m.color.getHex() : -1,
    m.emissive ? m.emissive.getHex() : -1,
    m.emissiveIntensity ?? 0,
    m.specular ? m.specular.getHex() : -1,
    m.shininess ?? 0,
    m.map?.uuid ?? '',
    m.normalMap?.uuid ?? '',
    m.normalScale ? `${m.normalScale.x.toFixed(2)},${m.normalScale.y.toFixed(2)}` : '',
    m.specularMap?.uuid ?? '',
    m.emissiveMap?.uuid ?? '',
    mat.side,
    mat.transparent,
    mat.opacity.toFixed(3),
    mat.depthWrite,
    mat.depthTest,
    mat.vertexColors,
    m.fog ?? true,
    m.alphaTest ?? 0,
    m.wireframe ?? false,
  ];
  return parts.join('|');
}

function normalizeGeometry(raw: THREE.BufferGeometry, worldMatrix: THREE.Matrix4, wantColor: boolean): THREE.BufferGeometry | null {
  const posAttr = raw.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  let g = raw.index ? raw.toNonIndexed() : raw.clone();
  g.applyMatrix4(worldMatrix);

  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const vCount = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }

  // Ensure matching attribute layout across every merged geometry in a bucket
  if (wantColor) {
    if (!g.getAttribute('color')) {
      const ones = new Float32Array(vCount * 3);
      ones.fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(ones, 3));
    } else if (g.getAttribute('color').itemSize !== 3) {
      g.deleteAttribute('color');
      const ones = new Float32Array(vCount * 3);
      ones.fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(ones, 3));
    }
  } else if (g.getAttribute('color')) {
    g.deleteAttribute('color');
  }

  // Strip stray non-shared attributes (tangent/uv1/uv2/skinIndex/skinWeight)
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv' && attrName !== 'color') {
      g.deleteAttribute(attrName);
    }
  }

  // Normalize Float32Array item layout for mergeGeometries strictness
  for (const key of ['position', 'normal', 'uv', 'color']) {
    const attr = g.getAttribute(key);
    if (!attr) continue;
    if (!(attr instanceof THREE.BufferAttribute) || !(attr.array instanceof Float32Array)) {
      const itemSize = attr.itemSize;
      const arr = new Float32Array(attr.count * itemSize);
      for (let i = 0; i < attr.count; i++) {
        for (let k = 0; k < itemSize; k++) {
          arr[i * itemSize + k] = attr.array[i * itemSize + k];
        }
      }
      g.setAttribute(key, new THREE.BufferAttribute(arr, itemSize));
    }
  }

  return g;
}

/**
 * Collapses thousands of static architectural/prop meshes inside an outdoor zone group
 * into a small set of merged draw calls while deduplicating identical materials and
 * keeping crisp shadows on real silhouette-casting structures.
 *
 * Explicitly skips any object inside `excludeSet` (and all its descendants), plus Lights,
 * Sprites, Points, LineSegments, InstancedMeshes, and transparent/animated meshes tagged
 * with `userData.dynamic = true`.
 */
export function batchStaticGroup(
  root: THREE.Group,
  excludeSet: Set<THREE.Object3D>,
  minShadowRadius = 0.55
): BatchStats {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const matsBefore = new Set<THREE.Material>();
  const matsAfter = new Map<string, THREE.Material>();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    hasColor: boolean;
    geos: THREE.BufferGeometry[];
  }
  const buckets = new Map<string, Bucket>();
  const meshesToRemove: THREE.Mesh[] = [];
  let originalMeshes = 0;
  let originalCasters = 0;

  const isExcluded = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (excludeSet.has(cur) || cur.userData?.dynamic === true) return true;
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (isExcluded(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (Array.isArray(mesh.material)) return;
    if (!mesh.geometry || !mesh.material) return;
    if (!mesh.visible) return;
    if (mesh.material.transparent) return; // preserve alpha sort order

    // Skip huge sky domes / non-standard shader materials
    if (mesh.material.type === 'ShaderMaterial') return;

    originalMeshes++;
    matsBefore.add(mesh.material);
    if (mesh.castShadow) originalCasters++;

    const geo = mesh.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const scale = new THREE.Vector3();
    mesh.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
    const maxScale = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
    const worldRadius = (geo.boundingSphere?.radius ?? 0) * maxScale;

    // Disable expensive shadow casting on tiny trims, flags, bottles, flat planes, and thin lines
    const isPlane = geo.type === 'PlaneGeometry' || geo.type === 'RingGeometry' || geo.type === 'CircleGeometry';
    const castShadow = mesh.castShadow && worldRadius >= minShadowRadius && !isPlane;
    const receiveShadow = mesh.receiveShadow;

    const matKey = getMaterialKey(mesh.material);
    let sharedMat = matsAfter.get(matKey);
    if (!sharedMat) {
      sharedMat = mesh.material;
      matsAfter.set(matKey, sharedMat);
    }

    const hasColor = Boolean(geo.getAttribute('color')) && sharedMat.vertexColors;
    const bucketKey = `${matKey}#${castShadow ? 1 : 0}#${receiveShadow ? 1 : 0}#${hasColor ? 1 : 0}`;

    const relMatrix = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
    const normalized = normalizeGeometry(geo, relMatrix, hasColor);
    if (!normalized) return;

    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        material: sharedMat,
        castShadow,
        receiveShadow,
        hasColor,
        geos: [],
      };
      buckets.set(bucketKey, bucket);
    }
    bucket.geos.push(normalized);
    meshesToRemove.push(mesh);
  });

  // Remove original static meshes from their parents only after all geometries are cloned & transformed
  for (const m of meshesToRemove) {
    m.parent?.remove(m);
  }

  // Create merged draw-call batches directly under root
  const batchGroup = new THREE.Group();
  batchGroup.name = 'static_city_batches';
  let batchedMeshes = 0;
  let batchedCasters = 0;

  buckets.forEach((b) => {
    if (b.geos.length === 0) return;
    if (b.geos.length === 1) {
      const single = new THREE.Mesh(b.geos[0], b.material);
      single.castShadow = b.castShadow;
      single.receiveShadow = b.receiveShadow;
      batchGroup.add(single);
      batchedMeshes++;
      if (b.castShadow) batchedCasters++;
      return;
    }
    const merged = mergeGeometries(b.geos, false);
    for (const g of b.geos) g.dispose();
    if (!merged) return;
    merged.computeBoundingSphere();
    const batchMesh = new THREE.Mesh(merged, b.material);
    batchMesh.castShadow = b.castShadow;
    batchMesh.receiveShadow = b.receiveShadow;
    batchGroup.add(batchMesh);
    batchedMeshes++;
    if (b.castShadow) batchedCasters++;
  });

  root.add(batchGroup);

  return {
    originalMeshes,
    batchedMeshes,
    originalCasters,
    batchedCasters,
    uniqueMaterialsBefore: matsBefore.size,
    uniqueMaterialsAfter: matsAfter.size,
  };
}
