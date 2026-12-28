import * as T from 'three';

/**
 * Packs the shapes made in code the way the loaded models already are: a
 * direction needs one byte a number instead of four, a colour two, and an index
 * two when there are few points. The card reads less for every corner it draws.
 */
export function pack(root: T.Object3D) {
  const done = new Map<T.BufferAttribute, T.BufferAttribute>(), glossy = (m: any) => [m].flat().some((x: any) => (x.roughness ?? 1) < .35 || x.clearcoat);
  root.traverse((o: any) => {
    if (!o.isMesh || o.isSkinnedMesh || o.userData.joined) return; const g = o.geometry as T.BufferGeometry, n = g.attributes.normal as T.BufferAttribute, c = g.attributes.color as T.BufferAttribute, ix = g.index;
    if (plain(n)) g.setAttribute('normal', done.get(n) ?? put(n, direction(n, glossy(o.material)))); if (plain(c) && c.itemSize === 3) g.setAttribute('color', done.get(c) ?? put(c, half(c))); if (ix && ix.array instanceof Uint32Array && g.attributes.position.count < 65536) g.setIndex(done.get(ix) ?? put(ix, new T.BufferAttribute(Uint16Array.from(ix.array), 1)));
  });
  function plain(a?: any): a is T.BufferAttribute { return !!a && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && a.array instanceof Float32Array && a.usage === T.StaticDrawUsage; }
  function put(a: T.BufferAttribute, b: T.BufferAttribute) { done.set(a, b); return b; }
}
const direction = (a: T.BufferAttribute, fine: boolean) => { const n = a.count, s = a.array, k = fine ? 32767 : 127, d = fine ? new Int16Array(n * 4) : new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) d[i * 4 + j] = Math.round(Math.max(-1, Math.min(1, s[i * 3 + j])) * k); return new T.BufferAttribute(d, 4, true); };
const half = (a: T.BufferAttribute) => { const n = a.count, s = a.array, d = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) d[i * 4 + j] = T.DataUtils.toHalfFloat(s[i * 3 + j]); d[i * 4 + 3] = 15360; } return new T.Float16BufferAttribute(d, 4); };
