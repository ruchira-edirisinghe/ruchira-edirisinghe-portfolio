import * as T from 'three';

/**
 * Lays something wide and flat out in `n` by `n` tiles, so that what lies behind
 * the camera costs nothing. The tiles share its points. `lift` is how far its
 * shader may raise or lower it, which its own outline knows nothing about.
 */
export function tiles(o: T.Mesh, n: number, lift: number) {
  const g = o.geometry, p = g.attributes.position, a = g.index!.array, box = new T.Box3().setFromBufferAttribute(p as T.BufferAttribute), s = box.getSize(new T.Vector3()), at = (v: number, lo: number, w: number) => Math.min(n - 1, Math.floor((v - lo) / w * n)), cells = new Map<number, number[]>();
  for (let i = 0; i < a.length; i += 3) { const k = at((p.getX(a[i]) + p.getX(a[i + 1]) + p.getX(a[i + 2])) / 3, box.min.x, s.x) * n + at((p.getZ(a[i]) + p.getZ(a[i + 1]) + p.getZ(a[i + 2])) / 3, box.min.z, s.z); (cells.get(k) ?? cells.set(k, []).get(k)!).push(a[i], a[i + 1], a[i + 2]); }
  const all = new T.Group(), v = new T.Vector3(); all.position.copy(o.position); all.quaternion.copy(o.quaternion); all.scale.copy(o.scale);
  for (const l of cells.values()) { const q = new T.BufferGeometry(), b = new T.Box3(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(l); for (const i of l) b.expandByPoint(v.fromBufferAttribute(p, i)); b.min.y -= lift; b.max.y += lift; q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new T.Sphere()); const e = new T.Mesh(q, o.material); e.castShadow = o.castShadow; e.receiveShadow = o.receiveShadow; e.renderOrder = o.renderOrder; e.onBeforeRender = o.onBeforeRender; e.userData.waves = true; all.add(e); }
  return all;
}
