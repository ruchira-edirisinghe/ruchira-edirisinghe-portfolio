import * as T from 'three';
import type { World } from '../engine/world';
import { Kit } from '../engine/kit';

/* Things to jump off, slide along and fly through. Every world builds them out of its own stuff. */

export interface Look { top: T.Material; side: T.Material; /** The edge that is left last, and what it glows with. */ lip: T.Material; mark?: T.Material }
/** The body of a ramp: its surface, two sides and a back, all with their own faces. */
function wedge(W: number, L: number, h: (d: number) => number, y0: number) {
  const N = 28, H = [...Array(N + 1)].map((_, i) => h(L * i / N)), top: number[] = [], tu: number[] = [], ti: number[] = [], side: number[] = [], su: number[] = [], si: number[] = []; let run = 0;
  for (let i = 0; i <= N; i++) { const z = L * i / N; if (i) run += Math.hypot(L / N, H[i] - H[i - 1]); for (const x of [-W / 2, W / 2]) { top.push(x, H[i], z); tu.push(x, run); } if (i < N) { const a = i * 2; ti.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const b = side.length / 3, z0 = L * i / N, z1 = L * (i + 1) / N, x = s * W / 2; side.push(x, y0, z0, x, H[i], z0, x, y0, z1, x, H[i + 1], z1); su.push(z0, y0, z0, H[i], z1, y0, z1, H[i + 1]); if (s < 0) si.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); else si.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  { const b = side.length / 3, e = H[N]; side.push(-W / 2, y0, L, W / 2, y0, L, -W / 2, e, L, W / 2, e, L); su.push(0, y0, W, y0, 0, e, W, e); si.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  const make = (p: number[], u: number[], i: number[]) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(i); g.computeVertexNormals(); return g; }; return { top: make(top, tu, ti), side: make(side, su, si) };
}
/** Arrows on the way up, bent to the surface. */
function arrows(W: number, L: number, h: (d: number) => number, from: number, to: number, n: number) {
  const p: number[] = [], ix: number[] = [], w = Math.min(.62, W * .24); for (let i = 0; i < n; i++) { const z = from + (to - from) * (i + .5) / n; for (const s of [-1, 1]) { const b = p.length / 3, P = (x: number, d: number) => p.push(x, h(Math.min(L, Math.max(0, d))) + .016, Math.min(L, d)); for (let j = 0; j <= 4; j++) { const u = j / 4, x = s * w * u; P(x, z + .3 - u * .34); P(x, z + .14 - u * .34); } for (let j = 0; j < 4; j++) { const a = b + j * 2; if (s > 0) ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export interface Shape { w?: number; L?: number; h?: number; /** A flat top this long, and a way down again behind it. */ flat?: number; down?: number; pop?: number; y?: number; base?: number }
/** A ramp whose foot is at x, z and which runs up along `ry`. */
export function ramp(w: World, x: number, z: number, ry: number, m: Look, o: Shape = {}) {
  const W = o.w ?? 3, up = o.L ?? 4.6, H = o.h ?? 1.35, F = o.flat ?? 0, B = o.down ?? 0, L = up + F + B, y = o.y ?? w.ground(x, z), curve = (u: number) => H * (.3 * u + .7 * u ** 1.9), h = (d: number) => d <= up ? curve(Math.max(0, d) / up) : d <= up + F ? H : H * (1 - (d - up - F) / Math.max(B, .01)), k = w.kit, g = wedge(W, L, h, o.base ?? -.08);
  k.geo(m.top, g.top, x, y, z, ry); k.geo(m.side, g.side, x, y, z, ry); const at = (lx: number, d: number): [number, number] => [x + Math.sin(ry) * d + Math.cos(ry) * lx, z + Math.cos(ry) * d - Math.sin(ry) * lx], lip = (d: number, a: number) => { const [X, Z] = at(0, d); k.geo(m.lip, new T.CylinderGeometry(.045, .045, W + .04, 14).rotateZ(Math.PI / 2), X, y + a, Z, ry); }; if (F) { lip(up, H - .015); lip(up + F, H - .015); } else lip(L, H - .02); if (m.mark) k.geo(m.mark, arrows(W, L, h, up * .16, up * .86, 3), x, y, z, ry);
  w.ramps.push({ x, z, ry, w: W, L, y, h, pop: o.pop }); return { x, y, z, ry, L, h, at };
}
/** A rail on posts. Heights are above the ground at each end. */
export function rail(w: World, a: [number, number, number], b: [number, number, number], m: { pipe: T.Material; post: T.Material }, o: { name?: string; r?: number; abs?: boolean; posts?: number; foot?: number } = {}) {
  const k = w.kit, A = new T.Vector3(a[0], a[1] + (o.abs ? 0 : w.ground(a[0], a[2])), a[2]), B = new T.Vector3(b[0], b[1] + (o.abs ? 0 : w.ground(b[0], b[2])), b[2]), r = o.r ?? .06, L = A.distanceTo(B), d = B.clone().sub(A).normalize(), q = new T.CapsuleGeometry(r, L, 8, 16); q.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d)); k.geo(m.pipe, q, (A.x + B.x) / 2, (A.y + B.y) / 2 - r, (A.z + B.z) / 2); const n = o.posts ?? Math.max(2, Math.round(L / 2.6) + 1);
  for (let i = 0; i < n; i++) { const u = .05 + .9 * i / (n - 1), p = A.clone().lerp(B, u), y = o.foot ?? w.ground(p.x, p.z), H = p.y - r - y; if (H < .05) continue; k.cyl(m.post, r * .62, r * .62, H, p.x, y, p.z, 12); k.cyl(m.post, r * 2.6, r * 3, .035, p.x, y, p.z, 18); } w.rails.push({ a: A, b: B, r, name: o.name ?? 'Rail slide' });
}
/** A ring of light in the air. It swells when somebody flies through. */
export function halo(w: World, x: number, y: number, z: number, ry: number, color: string, o: { r?: number; posts?: T.Material; foot?: number } = {}) {
  const r = o.r ?? 1.5, lit = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(2.1), toneMapped: false }), G = new T.Group(), k = new Kit(G); k.geo(lit, new T.TorusGeometry(r, .06, 14, 90)); k.geo(lit, new T.TorusGeometry(r + .17, .014, 8, 90)); k.flush(false, false); G.position.set(x, y, z); G.rotation.y = ry; w.root.add(G); const c0 = lit.color.clone(); let hot = 0; w.tick.push((dt, t) => { hot = Math.max(0, hot - dt * 1.1); G.scale.setScalar(1 + hot * .35 * Math.sin(hot * 9) + hot * .1); G.rotation.z = t * .2; lit.color.copy(c0).multiplyScalar(.8 + Math.sin(t * 2 + x) * .14 + hot * 1.6); });
  if (o.posts) for (const s of [-1, 1]) { const X = x + Math.cos(ry) * (r + .3) * s, Z = z - Math.sin(ry) * (r + .3) * s, f = o.foot ?? w.ground(X, Z); w.kit.cyl(o.posts, .05, .07, y - f + .2, X, f, Z, 14); w.kit.cyl(o.posts, .22, .26, .08, X, f, Z, 22); w.kit.geo(o.posts, new T.SphereGeometry(.1, 18, 12), X, y + .22, Z); w.circle(X, Z, .16, y); }
  w.rings.push({ p: new T.Vector3(x, y, z), ry, r, hit: () => { hot = 1; } });
}
