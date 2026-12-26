import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skinClone } from 'three/addons/utils/SkeletonUtils.js';

/** One place that loads and remembers models and textures. */
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const texLoader = new T.TextureLoader();
const models = new Map<string, Promise<GLTF>>();
const textures = new Map<string, T.Texture>();
const ready = new Map<T.Texture, Promise<unknown>>();
let aniso = 8;
export const setAniso = (n: number) => { aniso = n; };

let pending = 0, done = 0;
const waiting: Promise<unknown>[] = [];
export let onProgress: (f: number) => void = () => {};
export const setProgress = (fn: (f: number) => void) => { onProgress = fn; };
const track = <V>(p: Promise<V>): Promise<V> => {
  pending++;
  const q = p.catch((e) => { console.warn('asset missing', e?.message ?? e); return null as V; }).then((v) => { done++; onProgress(done / pending); return v; });
  waiting.push(q);
  return q;
};
/** Resolves when everything asked for so far has arrived. */
export const settled = async () => { while (waiting.length) await Promise.all(waiting.splice(0)); pending = done = 0; };

export const model = (name: string) => {
  let p = models.get(name);
  if (!p) { p = track(gltf.loadAsync(`/world/m/${name}.glb`)); models.set(name, p); }
  return p;
};

/** A copy of a model, scaled so it stands `height` tall with its feet at 0. */
export async function spawnModel(name: string, height?: number, by: 'y' | 'max' = 'y') {
  const g = await model(name);
  const root = new T.Group();
  if (!g) return { root, clips: [] as T.AnimationClip[], size: new T.Vector3(1, 1, 1) };
  const o = skinClone(g.scene) as T.Object3D;
  o.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(o, true), s = b.getSize(new T.Vector3());
  const k = height ? height / (by === 'y' ? s.y : Math.max(s.x, s.y, s.z)) : 1;
  o.scale.multiplyScalar(k);
  const c = b.getCenter(new T.Vector3());
  o.position.set(-c.x * k, -b.min.y * k, -c.z * k);
  o.traverse((m: any) => {
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    if (m.isSkinnedMesh) m.frustumCulled = false;
  });
  root.add(o);
  return { root, clips: g.animations, size: s.multiplyScalar(k) };
}

export const texture = (url: string, srgb = true, onload?: (t: T.Texture) => void) => {
  let t = textures.get(url);
  if (t) { if (onload) { const have = t; if (t.image) onload(t); else ready.get(t)?.then(() => onload(have)); } return t; }
  t = new T.Texture();
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  t.anisotropy = aniso;
  textures.set(url, t);
  const tex = t;
  ready.set(tex, track(texLoader.loadAsync(url).then((r) => { tex.image = r.image; tex.needsUpdate = true; onload?.(tex); })));
  return t;
};

/** A photographed surface (colour, normal, occlusion/roughness/metal), tiled every `tile` metres. */
export const surface = (id: string, tile = 2) => {
  const get = (k: string, srgb: boolean) => {
    const base = texture(`/world/t/${id}_${k}.webp`, srgb);
    const key = `${id}_${k}@${tile}`;
    let c = textures.get(key);
    if (!c) {
      c = base.clone(); c.wrapS = c.wrapT = T.RepeatWrapping; c.repeat.setScalar(1 / tile);
      textures.set(key, c);
      const dst = c;
      ready.get(base)?.then(() => { if (base.image) dst.needsUpdate = true; });
    }
    return c;
  };
  const a = get('a', false);
  return { map: get('d', true), normalMap: get('n', false), roughnessMap: a, aoMap: a, metalnessMap: a };
};

/** Frees the GPU copies of everything below `root`; sources stay cached for a quick return. */
export function dispose(root: T.Object3D) {
  const seen = new Set<any>();
  root.traverse((o: any) => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    for (const m of [o.material].flat()) if (m && !seen.has(m)) {
      seen.add(m);
      for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'aoMap', 'metalnessMap']) m[k]?.dispose?.();
      for (const u of Object.values<any>(m.uniforms ?? {})) if (u?.value?.isTexture) u.value.dispose();
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
    if (o.isSkinnedMesh) o.skeleton.dispose();
    if (o.isLight) o.dispose?.();
  });
  // Anything still wanted is uploaded again the next time it is drawn.
  textures.forEach((t) => t.dispose());
}
