import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skinClone } from 'three/addons/utils/SkeletonUtils.js';

import { grab, marked } from './early';
import { LITE } from './lite';

/** One place that loads and remembers models and textures. */
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// on a small computer only the colours of a model are unpacked, not its relief and polish
gltf.register((p: any) => ({ name: 'colours-only', beforeRoot() { if (LITE.on) for (const m of p.json.materials ?? []) { delete m.normalTexture; delete m.occlusionTexture; const q = m.pbrMetallicRoughness; if (q?.metallicRoughnessTexture) { delete q.metallicRoughnessTexture; q.metallicFactor = Math.min(q.metallicFactor ?? 1, .15); q.roughnessFactor = Math.min(q.roughnessFactor ?? 1, .8); } } return null; } }) as any);
const texLoader = new T.TextureLoader(); export const canBitmap = typeof createImageBitmap === 'function' && !/^((?!chrome|android).)*safari/i.test(navigator.userAgent);
/** Which worlds use each picture, so leaving one keeps what another still needs. */
const owners = new Map<string, Set<string>>(); let owner = ''; export const own = (id: string) => { owner = id; };
const mark = (key: string) => (owners.get(key) ?? owners.set(key, new Set()).get(key)!).add(owner);
/** Fetches a picture and unpacks it away from the main thread. */
async function picture(url: string): Promise<{ image: any; flip: boolean }> { if (!canBitmap) { const image = (await texLoader.loadAsync(url)).image as HTMLImageElement; await image.decode?.().catch(() => {}); return { image, flip: true }; } return { image: await createImageBitmap(await grab(url), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), flip: false }; }
/** A plain image, for drawing onto a canvas. */
export const photo = (url: string) => track(new Promise<HTMLImageElement>((f, no) => { const i = new Image(); i.onload = () => f(i); i.onerror = () => no(new Error(url)); i.src = url; }));
const models = new Map<string, Promise<GLTF>>();
const textures = new Map<string, T.Texture>();
const ready = new Map<T.Texture, Promise<unknown>>();
let aniso = 8;
export const setAniso = (n: number) => { aniso = n; };

let pending = 0, done = 0;
const waiting: Promise<unknown>[] = [];
export let onProgress: (f: number) => void = () => {};
export const setProgress = (fn: (f: number) => void) => { onProgress = fn; };
export const track = <V>(p: Promise<V>): Promise<V> => {
  pending++;
  const q = p.catch((e) => { console.warn('asset missing', e?.message ?? e); return null as V; }).then((v) => { done++; onProgress(done / pending); return v; });
  waiting.push(q);
  return q;
};
/** Resolves when everything asked for so far has arrived. */
export const settled = async () => { while (waiting.length) await Promise.all(waiting.splice(0)); pending = done = 0; };

/** Glass that bends the light needs a second picture of the whole world, drawn every frame. No model here is worth that: its panes are plain see-through ones. */
const clear = (g: GLTF) => g.scene.traverse((o: any) => { for (const m of [o.material].flat()) if (m?.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, .3); m.depthWrite = false; } });
const tidy = (g: GLTF) => { clear(g); for (const c of g.animations) c.tracks = c.tracks.filter((t) => !/Nub\.|Footsteps\.|\.scale$/.test(t.name)); return g; };
export const model = (name: string) => {
  let p = models.get(name);
  if (!p) { p = track(grab(marked(`/world/m/${name}.glb`)).then((b) => b.arrayBuffer()).then((b) => gltf.parseAsync(b, '/world/m/')).then(tidy).then((g) => { g.scene.traverse((o: any) => { if (o.geometry) o.geometry.userData.keep = true; }); for (const t of worn(g.scene)) t.userData.press = true; return g; })); models.set(name, p); }
  return p;
};

const boxes = new Map<string, T.Box3>();
/** A copy of a model, scaled so it stands `height` tall with its feet at 0. */
export async function spawnModel(name: string, height?: number, by: 'y' | 'max' = 'y') {
  const g = await model(name);
  const root = new T.Group();
  if (!g) return { root, clips: [] as T.AnimationClip[], size: new T.Vector3(1, 1, 1) };
  const o = skinClone(g.scene) as T.Object3D;
  o.updateMatrixWorld(true);
  let b = boxes.get(name); if (!b) boxes.set(name, (b = new T.Box3().setFromObject(o, true))); const s = b.getSize(new T.Vector3());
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
  mark(url); let t = textures.get(url);
  if (t) { if (onload) { const have = t; if (t.image) onload(t); else ready.get(t)?.then(() => onload(have)); } return t; }
  t = new T.Texture();
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  t.anisotropy = aniso;
  textures.set(url, t);
  const tex = t;
  ready.set(tex, track(picture(url).then((r) => { tex.image = r.image; tex.flipY = r.flip; tex.needsUpdate = true; onload?.(tex); })));
  return t;
};

/** A photographed surface (colour, normal, occlusion/roughness/metal), tiled every `tile` metres. */
export const surface = (id: string, tile = 2) => {
  const get = (k: string, srgb: boolean) => {
    const base = texture(`/world/t/${id}_${k}.webp`, srgb);
    const key = `${id}_${k}@${tile}`;
    mark(key); let c = textures.get(key);
    if (!c) {
      base.userData.press = true; c = base.clone(); c.wrapS = c.wrapT = T.RepeatWrapping; c.repeat.setScalar(1 / tile); (c as any).from = base;
      textures.set(key, c);
      const dst = c;
      ready.get(base)?.then(() => { if (base.image) { dst.flipY = base.flipY; dst.needsUpdate = true; } });
    }
    return c;
  };
  if (LITE.on) return { map: get('d', true) } as { map: T.Texture; normalMap?: T.Texture; roughnessMap?: T.Texture; aoMap?: T.Texture; metalnessMap?: T.Texture };
  const a = get('a', false);
  return { map: get('d', true), normalMap: get('n', false), roughnessMap: a, aoMap: a, metalnessMap: a };
};

/** Every picture on the surfaces of a world. */
const worn = (root: T.Object3D, to = new Set<T.Texture>()) => { const mats = new Set<any>(), add = (t: any) => { if (t?.isTexture && !t.isRenderTargetTexture && !t.userData.keep) to.add(t); }; root.traverse((o: any) => { for (const m of [o.material].flat()) if (m && !mats.has(m)) { mats.add(m); for (const v of Object.values<any>(m)) add(v); for (const u of Object.values<any>(m.uniforms ?? {})) add(u?.value); } }); return to; };
/** Frees a world's shapes and the pictures only it used; `rest` is everything that stays. Materials are kept: they are small, and dropping them would throw away compiled shaders. */
export function dispose(root: T.Object3D, id: string, rest: T.Object3D[]) {
  // the pictures inside models are remembered for the next visit, but must not stay on the graphics card until then
  const stay = new Set<T.Texture>(); for (const o of rest) worn(o, stay); for (const t of worn(root)) if (!stay.has(t)) t.dispose();
  const seen = new Set<any>();
  root.traverse((o: any) => {
    if (o.geometry && !o.geometry.userData.keep && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    for (const m of [o.material].flat()) if (m && !seen.has(m)) {
      seen.add(m);
      for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'aoMap', 'metalnessMap']) if (m[k]?.isCanvasTexture) m[k].dispose();
    }
    if (o.isInstancedMesh) o.dispose();
    if (o.isSkinnedMesh) o.skeleton.dispose();
    if (o.isLight) o.dispose?.();
  });
  for (const [k, w] of owners) if (w.delete(id) && !w.size) { textures.get(k)?.dispose(); textures.delete(k); owners.delete(k); }
}

/** Plant and rock scans come as a row of variants: this cuts the row into single pieces standing on their own origin. */
const cut = new Map<string, Promise<{ geo: T.BufferGeometry; mat: T.Material; h: number }[][]>>();
export function pieces(name: string) {
  let p = cut.get(name); if (p) return p;
  p = model(name).then((g) => {
    const out: { geo: T.BufferGeometry; mat: T.Material; h: number }[][] = []; if (!g) return out; g.scene.updateMatrixWorld(true); const all: { geo: T.BufferGeometry; mat: T.Material; lo: number[]; hi: number[] }[] = [];
    g.scene.traverse((m: any) => { if (!m.isMesh) return; const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()) as T.BufferGeometry; for (const k of Object.keys(q.attributes)) { const a = q.attributes[k] as any; if (!['position', 'normal', 'uv'].includes(k)) { q.deleteAttribute(k); continue; } const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); q.setAttribute(k, new T.BufferAttribute(f, a.itemSize)); } q.applyMatrix4(m.matrixWorld); const x = q.attributes.position, lo: number[] = [], hi: number[] = []; for (let i = 0; i < x.count; i += 3) { const a = x.getX(i), b = x.getX(i + 1), c = x.getX(i + 2); lo.push(Math.min(a, b, c)); hi.push(Math.max(a, b, c)); } all.push({ geo: q, mat: m.material, lo, hi }); });
    const n = 700, min = Math.min(...all.map((a) => a.lo.reduce((x, y) => Math.min(x, y), 1e9))), max = Math.max(...all.map((a) => a.hi.reduce((x, y) => Math.max(x, y), -1e9))), full = new Uint8Array(n + 1), at = (v: number) => Math.floor((v - min) / (max - min) * n); for (const a of all) for (let i = 0; i < a.lo.length; i++) for (let j = at(a.lo[i]); j <= at(a.hi[i]); j++) full[j] = 1;
    const runs: [number, number][] = []; for (let i = 0; i <= n; i++) if (full[i]) { const s = i; while (i <= n && full[i]) i++; if (i - s > 6) runs.push([min + (s - .5) / n * (max - min), min + (i + .5) / n * (max - min)]); }
    for (const [a, b] of runs) {
      const set: { geo: T.BufferGeometry; mat: T.Material; h: number }[] = [], bx = new T.Box3(); for (const s of all) { const keep: number[] = []; for (let i = 0; i < s.lo.length; i++) if (s.lo[i] >= a && s.hi[i] <= b) keep.push(i); if (!keep.length) continue; const q = new T.BufferGeometry(); for (const k of Object.keys(s.geo.attributes)) { const src = s.geo.attributes[k] as T.BufferAttribute, z = src.itemSize * 3, f = new Float32Array(keep.length * z); keep.forEach((t, j) => f.set((src.array as Float32Array).subarray(t * z, t * z + z), j * z)); q.setAttribute(k, new T.BufferAttribute(f, src.itemSize)); } q.computeBoundingBox(); bx.union(q.boundingBox!); set.push({ geo: q, mat: s.mat, h: 0 }); }
      const c = bx.getCenter(new T.Vector3()); for (const s of set) { s.geo.translate(-c.x, -bx.min.y, -c.z); s.h = bx.max.y - bx.min.y; } if (set.length) out.push(set);
    } return out;
  }); cut.set(name, p); return p;
}
