import * as T from 'three';
import { Painted } from './shapes';
import { clamp, rnd } from './kit';

export type Dish = 'mug' | 'glass' | 'tin' | 'coconut' | 'vade' | 'hopper' | 'kottu' | 'curd';
/** Something to eat or drink. The eater is on its -z side, and its middle is where it is held. */
export interface Served {
  o: T.Group; way: 'Drink' | 'Eat' | 'Scoop';
  /** Eaten by hand: how it looks after no, one and two bites, and how far its near edge is from the middle. */ left?: T.Object3D[]; r?: number;
  /** Drunk: the edge or straw the mouth goes to, and how far it is tipped. */ lip?: T.Vector3; tip?: number;
  /** Eaten from a dish: what is in it, and the fork or spoon with a mouthful at its end. */ rest?: T.Object3D; low?: number; tool?: T.Object3D; bit?: T.Object3D;
  hot?: boolean; crumb: string;
}
/** How long the fork and the spoon are. */
export const LONG = .2;
const lathe = (p: [number, number][], n = 28) => new T.LatheGeometry(p.map(([x, y]) => new T.Vector2(x, y)), n);

function cup(kind: 'mug' | 'glass' | 'tin'): Served {
  const k = new Painted(), body = { mug: '#e8632a', glass: '#b8662a', tin: '#eef2f4' }[kind], drink = { mug: '#2c1409', glass: '#7a3410', tin: '#7a3a14' }[kind], fin = kind === 'mug' ? 'soft' : 'shine', r = kind === 'glass' ? .088 : .104, h = kind === 'glass' ? .24 : .2;
  k.add(lathe([[0, 0], [r * .86, 0], [r * .94, .012], [r, h], [r * .9, h], [r * .84, h * .78], [0, h * .78]].map(([x, y]) => [x, y - h / 2])), (_, y) => (kind === 'tin' && y > h / 2 - .02 ? '#2a62b8' : kind === 'glass' && y > h * .32 ? '#f3e3cd' : body), 0, 0, 0, [0, 0, 0], fin);
  k.add(new T.CircleGeometry(r * .86, 24), drink, 0, h * .29, 0, [-Math.PI / 2, 0, 0], 'shine'); if (kind !== 'glass') k.add(new T.TorusGeometry(.058, .017, 8, 20), kind === 'tin' ? '#2a62b8' : body, 0, 0, r + .02, [0, Math.PI / 2, 0], fin);
  return { o: k.done(), way: 'Drink', lip: new T.Vector3(0, h / 2, -r), tip: .62, hot: true, crumb: '#ffffff' };
}
/** A king coconut with its top cut off, a straw and a paper umbrella. */
function coconut(): Served {
  const k = new Painted(), R = .118, H = R * 1.12, cut = Math.acos(.8);
  k.add(new T.SphereGeometry(R, 32, 22, 0, Math.PI * 2, cut).scale(1, 1.12, 1), (x, y) => (y < -H * .72 ? '#c8661a' : Math.sin(Math.atan2(x, y) * 5) > .86 ? '#e07f1c' : '#f0962a'), 0, 0, 0, [0, 0, 0], 'shine');
  k.add(new T.RingGeometry(R * .26, R * .6, 28), '#fff4dc', 0, H * .8, 0, [-Math.PI / 2, 0, 0]); k.add(new T.CircleGeometry(R * .26, 20), '#e9d6ae', 0, H * .8 - .006, 0, [-Math.PI / 2, 0, 0], 'shine');
  const a = new T.Vector3(0, H * .5, .012), b = new T.Vector3(0, H + .055, -.012), c = new T.Vector3(0, H + .092, -.072); k.add(new T.TubeGeometry(new T.CatmullRomCurve3([a, b, c]), 14, .0085, 9), (_, y) => (Math.sin(y * 260) > 0 ? '#ff4f6a' : '#ffffff'));
  k.add(new T.CylinderGeometry(.003, .003, .12, 6), '#c9a26a', .045, H * .8 + .05, .03, [.25, 0, -.35]); k.add(new T.ConeGeometry(.058, .03, 8, 1, true), (x, _, z) => (Math.floor((Math.atan2(z, x) / Math.PI + 1) * 4) % 2 ? '#ff8ad0' : '#ffe06a'), .066, H * .8 + .106, .044, [.25, 0, -.35]); k.add(new T.ConeGeometry(.056, .028, 8, 1, true).scale(-1, 1, 1), '#d86aa8', .066, H * .8 + .104, .044, [.25, 0, -.35]);
  return { o: k.done(), way: 'Drink', lip: c, tip: .12, crumb: '#fff4dc' };
}

type Rim = (x: number, z: number) => boolean;
/** A flat round thing of radius r with bites taken out of its near side. Heights go by the place, so what is left does not change shape. */
function round(k: Painted, r: number, n: number, top: (d: number, x: number, z: number) => number, low: (d: number, x: number, z: number) => number, skin: (d: number, y: number, x: number, z: number) => string, inside: string) {
  const B: [number, number, number][] = [[-.4, -.95, .36], [0, -.84, .4], [.4, -.95, .36], ...(n > 1 ? [[-.72, -.42, .42], [-.24, -.24, .4], [.26, -.2, .42], [.74, -.44, .42]] as [number, number, number][] : [])].slice(0, n ? undefined : 0) as [number, number, number][];
  const out: Rim = (x, z) => Math.hypot(x, z) > 1 || B.some(([a, b, q]) => Math.hypot(x - a, z - b) < q), N = 84, M = 9, C = .55, L: number[] = [];
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); let t = 0; while (t < 2 && !out(s * t, C + c * t)) t += .02; for (let j = 0; j < 5; j++) t += out(s * t, C + c * t) ? -.02 / 2 ** (j + 1) : .02 / 2 ** (j + 1); L.push(t); }
  const face = (h: typeof top, up: boolean) => { const p: number[] = [], ix: number[] = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = i / N * Math.PI * 2, t = L[i] * j / M, x = Math.sin(a) * t, z = C + Math.cos(a) * t; p.push(x * r, h(Math.min(1, Math.hypot(x, z)), x, z), z * r); } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1; if (up) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const paint = (x: number, y: number, z: number) => skin(Math.hypot(x, z) / r, y, x / r, z / r); k.add(face(top, true), paint); k.add(face(low, false), paint);
  const p: number[] = [], ix: number[] = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, x = Math.sin(a) * L[i], z = C + Math.cos(a) * L[i], d = Math.min(1, Math.hypot(x, z)); p.push(x * r, top(d, x, z), z * r, x * r, low(d, x, z), z * r); } for (let i = 0; i < N; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); k.add(g, (x, y, z) => (Math.hypot(x, z) / r > .97 ? paint(x, y, z) : inside)); return k;
}
/** A lentil cake with a prawn on top. */
function vade(): Served {
  const r = .112, bump = (x: number, z: number) => (Math.sin(x * 23 + z * 7) * Math.sin(z * 21 - x * 5) + Math.sin(x * 41) * Math.sin(z * 37) * .6) * .0035, left = [0, 1, 2].map((n) => {
    const k = round(new Painted(), r, n, (d, x, z) => .031 * Math.sqrt(1 - d ** 4) + bump(x, z) * (1 - d ** 6), (d, x, z) => -.027 * Math.sqrt(1 - d ** 4) + bump(z, x) * (1 - d ** 6), (d, y, x, z) => { const q = Math.sin(x * 31 + 2) * Math.sin(z * 29 + y * 90); return q > .62 ? '#e9b45a' : q < -.6 ? '#7c3a10' : d > .86 ? '#94480f' : '#b8651c'; }, '#e8b566');
    const P: [number, number, number][] = [[-.05, .033, .02], [-.03, .044, .055], [.008, .047, .066], [.042, .044, .048], [.055, .037, .012]]; k.add(new T.TubeGeometry(new T.CatmullRomCurve3(P.map((p) => new T.Vector3(...p))), 26, .0155, 10), (x) => (Math.sin(x * 210) > .35 ? '#ffd2b0' : '#ff7a45'), 0, 0, 0, [0, 0, 0], 'shine'); k.add(new T.SphereGeometry(.0155, 12, 10), '#ff7a45', -.05, .033, .02, [0, 0, 0], 'shine'); for (const s of [-.5, .5]) k.add(new T.SphereGeometry(.014, 10, 8).scale(.55, .3, 1.3), '#ff5a3a', .058 + s * .012, .034, -.004, [0, -s, 0], 'shine');
    return k.done(); });
  const o = new T.Group(); o.add(...left); return { o, way: 'Eat', left, r, crumb: '#d08a3a' };
}
/** A bowl-shaped pancake: soft in the middle, paper at the edge, with an egg in it. */
function hopper(): Served {
  const r = .15, dip = (d: number) => .085 * d ** 2.6 - .03, left = [0, 1, 2].map((n) => {
    const k = round(new Painted(), r, n, (d, x, z) => dip(d) + (d > .9 ? Math.sin(Math.atan2(x, z) * 17) * .004 : 0), (d, x, z) => dip(d) - .012 + .009 * d ** 3 + (d > .9 ? Math.sin(Math.atan2(x, z) * 17) * .004 : 0), (d, _, x, z) => (d > .94 ? '#a4601f' : d > .84 ? '#d3903a' : d > .68 ? '#eac07a' : Math.sin(x * 37) * Math.sin(z * 33) > .7 ? '#f3dfb8' : '#fbf1dc'), '#fff6e2');
    if (n < 2) { k.add(new T.SphereGeometry(.05, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .22, 1), '#ffffff', 0, -.03, .012, [0, 0, 0], 'shine'); k.add(new T.SphereGeometry(.023, 20, 12).scale(1, .72, 1), '#ffad1f', .004, -.019, .014, [0, 0, 0], 'shine'); } return k.done(); });
  const o = new T.Group(); o.add(...left); return { o, way: 'Eat', left, r, crumb: '#f0cf94' };
}

/** Chopped roti, leek, carrot and egg, scattered over a small heap. */
function heap(k: Painted, n: number, R: number, H: number, y: number, seed: number, s = 1) { const q = rnd(seed), C = ['#e8b765', '#d99a42', '#f3d590', '#f2742a', '#5f9e3c', '#ffd23f', '#c9842f']; for (let i = 0; i < n; i++) { const a = q() * Math.PI * 2, d = Math.sqrt(q()), c = C[Math.floor(q() * C.length)]; k.add(new T.BoxGeometry(.034 * s * (.7 + q() * .6), .008 * s, .014 * s), c, Math.cos(a) * d * R, y + H * (1 - d * d) + q() * .006, Math.sin(a) * d * R, [q() - .5, q() * 6, q() - .5]); } }
function fork() { const k = new Painted(), c = '#dfe5ea'; k.add(new T.CylinderGeometry(.0055, .0075, .15, 10).rotateX(Math.PI / 2), c, 0, 0, .075, [0, 0, 0], 'shine'); k.add(new T.BoxGeometry(.034, .006, .016), c, 0, 0, .152, [0, 0, 0], 'shine'); for (const x of [-.0135, 0, .0135]) k.add(new T.BoxGeometry(.0055, .005, .042), c, x, 0, .178, [0, 0, 0], 'shine'); return k.done(); }
function spoon() { const k = new Painted(), c = '#b98350'; k.add(new T.CylinderGeometry(.0065, .008, .15, 10).rotateX(Math.PI / 2), c, 0, 0, .075); k.add(new T.SphereGeometry(.026, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, .5, 1.25), c, 0, .004, .172); k.add(new T.CircleGeometry(.024, 18).scale(1, 1.25, 1), '#a06f40', 0, .001, .172, [-Math.PI / 2, 0, 0]); return k.done(); }
/** A paper box of kottu and a fork. */
function kottu(): Served {
  const k = new Painted(), h = .13, t = Math.SQRT2; k.add(new T.CylinderGeometry(.09 * t, .064 * t, h, 4, 1, true, Math.PI / 4), (_, y) => (Math.abs(y + .005) < .036 ? '#d8362a' : '#fff8ec')); k.add(new T.CylinderGeometry(.086 * t, .06 * t, h, 4, 1, true, Math.PI / 4).scale(-1, 1, 1), '#e6d8bd'); k.add(new T.PlaneGeometry(.128, .128), '#e6d8bd', 0, -h / 2 + .002, 0, [-Math.PI / 2, 0, 0]); k.add(new T.PlaneGeometry(.128, .128), '#fff8ec', 0, -h / 2, 0, [Math.PI / 2, 0, 0]);
  const f = new Painted(); f.add(new T.CylinderGeometry(.08 * t, .066 * t, .07, 4, 1, false, Math.PI / 4), '#c98a3c', 0, .012, 0); heap(f, 90, .078, .034, .05, 5); const rest = f.done(), b = new Painted(); heap(b, 11, .02, .014, .004, 9, .72); const bit = b.done(), tool = fork(); bit.position.z = LONG - .02; tool.add(bit); const o = new T.Group(); o.add(k.done(), rest); return { o, way: 'Scoop', rest, low: .055, tool, bit, hot: true, crumb: '#e8b765' };
}
/** A clay pot of curd with treacle over it, and a wooden spoon. */
function curd(): Served {
  const k = new Painted(), R = .1; k.add(lathe([[0, -.065], [R * .62, -.065], [R * .98, -.02], [R * 1.02, .02], [R * .9, .05], [R * .98, .062], [R * .9, .066], [R * .8, .05], [R * .88, .01], [R * .7, -.04], [0, -.052]], 32), (_, y) => (y > .046 ? '#8a3f1e' : Math.sin(y * 170) > .8 ? '#8f4522' : '#a9542b'));
  const f = new Painted(); f.add(lathe([[R * .82, -.03], [R * .86, .02], [R * .8, .036], [R * .4, .044], [0, .046]], 30), '#fffaf0'); const S: T.Vector3[] = []; for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * 13; S.push(new T.Vector3(Math.cos(a) * R * .7 * u, .046 - .01 * u * u, Math.sin(a) * R * .7 * u)); } f.add(new T.TubeGeometry(new T.CatmullRomCurve3(S), 110, .0065, 7), '#5c2508', 0, 0, 0, [0, 0, 0], 'shine');
  const rest = f.done(), b = new Painted(); b.add(new T.SphereGeometry(.021, 16, 12).scale(1, .62, 1.15), '#fffaf0', 0, .009, 0); b.add(new T.SphereGeometry(.011, 12, 10).scale(1, .5, 1.3), '#6a2c0a', .002, .021, 0, [0, 0, 0], 'shine'); const bit = b.done(), tool = spoon(); bit.position.z = LONG - .028; tool.add(bit); const o = new T.Group(); o.add(k.done(), rest); return { o, way: 'Scoop', rest, low: .05, tool, bit, crumb: '#fffaf0' };
}

export function serve(d: Dish): Served { const s = d === 'coconut' ? coconut() : d === 'vade' ? vade() : d === 'hopper' ? hopper() : d === 'kottu' ? kottu() : d === 'curd' ? curd() : cup(d); s.left?.forEach((q, i) => (q.visible = !i)); return s; }
export const eased = (k: number) => { k = clamp(k); return k * k * (3 - 2 * k); };
