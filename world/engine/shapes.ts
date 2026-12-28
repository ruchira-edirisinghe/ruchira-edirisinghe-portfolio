import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAINT } from './actors';

/** Small painted things made of coloured parts, joined so that each finish is drawn once. */
export class Painted {
  private parts: Record<'soft' | 'shine' | 'glow', T.BufferGeometry[]> = { soft: [], shine: [], glow: [] }; private M = new T.Matrix4(); private E = new T.Euler(); private Q = new T.Quaternion();
  add(g: T.BufferGeometry, color: string | ((x: number, y: number, z: number) => string), x = 0, y = 0, z = 0, r: [number, number, number] = [0, 0, 0], finish: 'soft' | 'shine' | 'glow' = 'soft') {
    const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, c = new Float32Array(p.count * 3), C = new T.Color(); for (const n of Object.keys(q.attributes)) if (n !== 'position' && n !== 'normal') q.deleteAttribute(n);
    for (let i = 0; i < p.count; i += 3) { C.set(typeof color === 'string' ? color : color((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3)); for (let k = 0; k < 3; k++) c.set([C.r, C.g, C.b], (i + k) * 3); }
    q.setAttribute('color', new T.BufferAttribute(c, 3)); q.applyMatrix4(this.M.compose(new T.Vector3(x, y, z), this.Q.setFromEuler(this.E.set(...r)), new T.Vector3(1, 1, 1))); this.parts[finish].push(q); return this;
  }
  done() { const g = new T.Group(); for (const [n, l] of Object.entries(this.parts)) if (l.length) { const m = new T.Mesh(mergeGeometries(l), PAINT[n]); m.castShadow = n !== 'glow'; m.receiveShadow = true; g.add(m); } return g; }
}
/** A closed body along x: how wide, thick and high it is at every point of its length. */
export function loft(L: number, wide: (u: number) => number, thick: (u: number) => number, rise: (u: number) => number, N = 44, M = 20) {
  const p: number[] = [], ix: number[] = [], pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, w = wide(u), t = thick(u), y = rise(u); for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2; p.push(u * L / 2, y + pw(Math.sin(a), .55) * t, pw(Math.cos(a), .8) * w); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M, c = a + M, d = b + M; ix.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
