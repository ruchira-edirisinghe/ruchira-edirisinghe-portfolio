import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, rnd, smooth } from '../engine/kit';

/* Natural shapes grown in code: broken blocks, and a range of mountains. */

const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x: number, z: number) => { const X = Math.floor(x), Z = Math.floor(z), u = x - X, v = z - Z, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(X, Z) * (1 - a) + hash(X + 1, Z) * a) * (1 - b) + (hash(X, Z + 1) * (1 - a) + hash(X + 1, Z + 1) * a) * b; };
export const ridge = (x: number, z: number, oct = 6) => { let s = 0, a = .5, w = 1; for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(vn(x, z) * 2 - 1), q = n * n * w; s += q * a; w = clamp(q * 1.8); a *= .5; [x, z] = [x * 1.72 + z * 1.05 + 7.3, z * 1.72 - x * 1.05 + 3.1]; } return s; };

/** Smooth normals and flat, metre-scaled texture coordinates for a displaced shape. */
export function skin(g: T.BufferGeometry, u = 1) { g.computeVertexNormals(); const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal, uv = new Float32Array(p.count * 2); for (let t = 0; t < p.count; t += 3) { let x = 0, y = 0, z = 0; for (let i = t; i < t + 3; i++) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } x = Math.abs(x); y = Math.abs(y); z = Math.abs(z); for (let i = t; i < t + 3; i++) { const a = x > y && x > z ? [p.getZ(i), p.getY(i)] : y > z ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = a[0] * u; uv[i * 2 + 1] = a[1] * u; } } q.setAttribute('uv', new T.BufferAttribute(uv, 2)); return q; }

/** A block split off along flat planes, its edges worn, about two metres across. */
export function chunk(seed: number, o: { sub?: number; planes?: number; rough?: number; u?: number } = {}) {
  const r = rnd(seed * 91 + 7), b = new T.IcosahedronGeometry(1, o.sub ?? 9); b.deleteAttribute('uv'); b.deleteAttribute('normal'); const g = mergeVertices(b, 1e-4), p = g.attributes.position, N = [...Array(o.planes ?? 13)].map(() => { const v = new T.Vector3(r() - .5, r() - .5, r() - .5).normalize(); return { v, d: .62 + r() * .3 }; }), d = new T.Vector3(), R = o.rough ?? .05;
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); let s = Math.exp(-26 * 1.05); for (const q of N) { const c = d.dot(q.v); if (c > .2) s += Math.exp(-26 * q.d / c); } let h = -Math.log(s) / 26; h += (ridge(d.x * 2.3 + d.y * 1.7 + seed, d.z * 2.3 - d.y * 1.1, 4) - .45) * R * 2; p.setXYZ(i, d.x * h, d.y * h, d.z * h); }
  return skin(g, o.u ?? 1);
}

/** Peaks all the way round, starting `near` metres out and `size` metres wide. */
export async function range(rest: () => Promise<void>, near: number, size: number, tall: number, seed = 0, seg = 220, base = 0) {
  const g = new T.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { if (i % 6000 === 5999) await rest(); const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), k = smooth(near, size * .36, d); p.setY(i, d < near ? base - 14 : base - 3 + k * tall * Math.pow(ridge(x / size * 15 + seed, z / size * 15 + seed * 1.7, 8), 1.15) * 1.3); u.setXY(i, x, z); }
  g.computeVertexNormals(); return g;
}
