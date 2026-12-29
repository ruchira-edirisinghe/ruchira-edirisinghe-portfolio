import * as T from 'three';
import { HEAD, SUIT, type World } from './world';

/** Finds a way on foot from one place to another, round whatever is in between. */
export class Route {
  private n: number; private s: number; private x0: number; private z0: number; private open: Int8Array; private p = new T.Vector3();
  /** Something in the way for now, that may be gone the next time. */
  shut?: (x: number, z: number) => boolean;
  constructor(public w: World) { const { r, at = [0, 0] } = w.plan, R = r * 1.08; this.s = Math.max(.7, R / 95); this.n = Math.ceil(R * 2 / this.s); this.x0 = at[0] - R; this.z0 = at[1] - R; this.open = new Int8Array(this.n * this.n); }
  private free(i: number, j: number) {
    if (i < 0 || j < 0 || i >= this.n || j >= this.n || this.shut?.(this.x0 + (i + .5) * this.s, this.z0 + (j + .5) * this.s)) return false; const k = j * this.n + i; if (this.open[k]) return this.open[k] > 0;
    const x = this.x0 + (i + .5) * this.s, z = this.z0 + (j + .5) * this.s, p = this.p; p.set(x, this.w.ground(x, z), z); this.w.collide(p, SUIT + .03, HEAD + .03); let ok = Math.hypot(p.x - x, p.z - z) < .06; if (ok) for (const q of this.w.items) if (q.portal && Math.hypot(q.at.x - x, q.at.z - z) < 1.7) { ok = false; break; }
    this.open[k] = ok ? 1 : -1; return ok;
  }
  private near(x: number, z: number): [number, number] | null { const i = Math.floor((x - this.x0) / this.s), j = Math.floor((z - this.z0) / this.s); for (let r = 0; r < 9; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && this.free(i + a, j + b)) return [i + a, j + b]; return null; }
  private clear(a: [number, number], b: [number, number]) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d * 2); for (let k = 1; k < n; k++) if (!this.free(Math.round(a[0] + (b[0] - a[0]) * k / n), Math.round(a[1] + (b[1] - a[1]) * k / n))) return false; return true; }
  find(a: { x: number; z: number }, b: { x: number; z: number }): T.Vector3[] {
    const s = this.near(a.x, a.z), e = this.near(b.x, b.z), at = (x: number, z: number) => new T.Vector3(x, this.w.ground(x, z), z), last = at(b.x, b.z); if (!s || !e) return [at(a.x, a.z), last]; const n = this.n, key = (i: number, j: number) => j * n + i, g = new Float32Array(n * n).fill(1e9), from = new Int32Array(n * n).fill(-1), heap: [number, number][] = [];
    const push = (f: number, k: number) => { let i = heap.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    const E = key(...e), S = key(...s); g[S] = 0; push(0, S); let ok = S === E;
    while (heap.length) { const [, k] = pop(); if (k === E) { ok = true; break; } const i = k % n, j = (k - i) / n; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) { if (!x && !y || !this.free(i + x, j + y) || (x && y && !(this.free(i + x, j) && this.free(i, j + y)))) continue; const q = key(i + x, j + y), c = g[k] + (x && y ? 1.414 : 1); if (c < g[q]) { g[q] = c; from[q] = k; push(c + Math.hypot(i + x - e[0], j + y - e[1]), q); } } }
    if (!ok) return [at(a.x, a.z), last]; const cells: [number, number][] = []; for (let k = E; k >= 0; k = from[k]) cells.unshift([k % n, Math.floor(k / n)]); const out: [number, number][] = [cells[0]]; for (let i = 0; i < cells.length - 1;) { let j = Math.min(cells.length - 1, i + 40); while (j > i + 1 && !this.clear(cells[i], cells[j])) j--; out.push(cells[j]); i = j; }
    return [at(a.x, a.z), ...out.slice(1, -1).map(([i, j]) => at(this.x0 + (i + .5) * this.s, this.z0 + (j + .5) * this.s)), last];
  }
}
export const length = (p: T.Vector3[]) => p.reduce((s, q, i) => s + (i ? Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);

/** Arrows along the ground that lead the way. */
export class Trail {
  o: T.InstancedMesh; path: T.Vector3[] = []; private m = new T.Matrix4(); private q = new T.Quaternion(); private e = new T.Euler(); private s = new T.Vector3(); private v = new T.Vector3();
  constructor() { const g = new T.BufferGeometry(), A = [[0, .42], [.5, -.08], [.5, -.42], [0, .08], [-.5, -.42], [-.5, -.08]], O = [[0, .6], [.62, -.02], [.62, -.66], [0, -.12], [-.62, -.66], [-.62, -.02]], I = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]; g.setAttribute('position', new T.Float32BufferAttribute([...O.flatMap(([x, z]) => [x, 0, z]), ...A.flatMap(([x, z]) => [x, .02, z])], 3)); g.setAttribute('color', new T.Float32BufferAttribute([...O.flatMap(() => [.012, .014, .05]), ...A.flatMap(() => [1.5, 1.5, 1.6])], 3)); g.setIndex([...I, ...I.map((i) => i + 6)]); this.o = new T.InstancedMesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .94, depthWrite: false, toneMapped: false }), 34); this.o.count = 0; this.o.frustumCulled = false; this.o.renderOrder = 3; }
  update(t: number, w: World) {
    let n = 0; const gap = 1.5, off = (t * 1.5) % gap; if (this.path.length > 1) { let d = gap * .9 + off, acc = 0; for (let i = 1; i < this.path.length && n < 34; i++) { const a = this.path[i - 1], b = this.path[i], l = Math.hypot(b.x - a.x, b.z - a.z); while (d < acc + l && n < 34) { const k = (d - acc) / l, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, f = Math.min(1, (d - .8) / 1.2) * Math.min(1, (42 - d) / 6); this.v.set(x, w.floor(x, z, a.y + 1) + .16 + Math.sin(t * 3 - d) * .04, z); this.q.setFromEuler(this.e.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0)); this.s.setScalar(Math.max(.01, f) * .85); this.o.setMatrixAt(n++, this.m.compose(this.v, this.q, this.s)); d += gap; } acc += l; } }
    this.o.count = n; this.o.instanceMatrix.needsUpdate = true;
  }
}
