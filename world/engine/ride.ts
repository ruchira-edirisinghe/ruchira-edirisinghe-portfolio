import * as T from 'three';
import type { Game } from './game';
import type { Drone } from './audio';
import { loft, Painted } from './shapes';
import { clamp, lerp, NOISE } from './kit';

import { deck, SKINS, type Skin } from './decks';

export type Ride = 'snow' | 'water' | 'wheels';
/** How each board moves, in metres and seconds. */
const FEEL = {
  snow: { cruise: 6, run: 8, top: 12.5, turn: [4.4, 1.7], grip: 7, drag: .3, hop: 4.7 },
  water: { cruise: 6.8, run: 9, top: 14.5, turn: [3.2, 1.3], grip: 2.4, drag: 1.1, hop: 4.1 },
  wheels: { cruise: 5.4, run: 7.6, top: 12, turn: [4, 1.7], grip: 8, drag: .5, hop: 4.6 },
};
/** How far each board reaches ahead of the rider and behind, and half its width. */
const SIZE: Record<Skin | 'snow' | 'water', [number, number, number]> = { snow: [1.22, .83, .3], water: [1.2, 1.4, .41], skate: [.86, .86, .25], hover: [.98, .98, .33], carpet: [1.28, 1.28, .6], brush: [1.15, 1.48, .18], panel: [.95, .97, .35] };
/** The soles stand this high above the rider's own origin. */
const DECK = .145, /** How far the surfboard's fins reach below it, how high the carpet's cloth lies, and how high the surfboard floats. */ FINS = .255, CLOTH = .12, FLOAT = .11, /** Half the surfboard's thickness. */ HALF = .14, smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const arc = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/** One alpine ski, nose forwards along z, its top face at the origin where the boot stands. */
function ski() {
  const k = new Painted(), end = (u: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 9)), .5), side = (u: number) => (.088 + .03 * u * u + (u > .55 ? .012 * (u - .55) : 0)) * end(u) + .003;
  k.add(loft(2.05, side, (u) => (.019 - .008 * Math.abs(u)) * end(u) + .002, (u) => -.02 + .2 * Math.pow(Math.max(0, (u - .7) / .3), 1.9) + .035 * Math.pow(Math.max(0, (-u - .86) / .14), 2), 56), (x, y, z) => (y < -.026 && x < .7 ? '#23b3c4' : x > .74 ? '#f4f1ea' : x > .6 || x < -.82 ? '#e8632a' : Math.abs(z) < .016 && Math.abs(x) > .36 ? '#f4f1ea' : '#1c2b3f'), .1, 0, 0, [0, 0, 0], 'shine');
  // the binding: a plate, a toe piece, a heel piece and the brake
  k.add(new T.BoxGeometry(.62, .022, .13), '#2a313b', 0, .004, 0); k.add(new T.BoxGeometry(.1, .07, .15), '#e8632a', .3, .03, 0); k.add(new T.CylinderGeometry(.034, .046, .09, 12), '#c9d0d8', .33, .05, 0, [0, 0, 0], 'shine'); k.add(new T.BoxGeometry(.12, .1, .14), '#e8632a', -.26, .045, 0, [0, 0, -.18]); k.add(new T.BoxGeometry(.09, .03, .06), '#c9d0d8', -.31, .1, 0, [0, 0, -.35], 'shine'); for (const v of [-1, 1]) k.add(new T.CylinderGeometry(.008, .008, .2, 6), '#c9d0d8', -.24, -.005, v * .11, [0, 0, 1.2], 'shine');
  const g = k.done(), o = new T.Group(); g.rotation.y = -Math.PI / 2; o.add(g); return o;
}
const POLE = 1.16;
/** A ski pole hanging from its grip: a shaft, a strap, a basket and a tip. */
function pole() {
  const k = new Painted(), L = POLE; k.add(new T.CylinderGeometry(.03, .025, .17, 12), '#1c2b3f', 0, .02, 0); k.add(new T.SphereGeometry(.036, 12, 8), '#e8632a', 0, .11, 0); k.add(new T.TorusGeometry(.055, .008, 6, 18), '#1c2b3f', 0, .05, -.05, [0, Math.PI / 2, 0]);
  k.add(new T.CylinderGeometry(.017, .011, L - .06, 10), (_, y) => (y > .3 || (y < -.18 && y > -.3) ? '#f4f1ea' : '#e8632a'), 0, -L / 2 - .03, 0, [0, 0, 0], 'shine'); k.add(new T.CylinderGeometry(.075, .06, .016, 16), '#1c2b3f', 0, -L + .1, 0); k.add(new T.ConeGeometry(.011, .06, 8), '#c9d0d8', 0, -L - .02, 0, [Math.PI, 0, 0], 'shine'); return k.done();
}
/** The surfboard's paint: a deck seen from above, a band round the rails and the hull. */
function livery() {
  const tex = (w: number, h: number, draw: (q: CanvasRenderingContext2D) => void, channel = 0) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.channel = channel; return new T.MeshStandardMaterial({ map: t, roughness: .3 }); };
  const W = 2048, H = 700, C = H / 2;
  const deck = tex(W, H, (q) => {
    q.fillStyle = '#f7efdd'; q.fillRect(0, 0, W, H);
    // the sea at the nose, and three bands that sweep from the tail up to it
    const band = (o: number, w: number, c: string) => { q.strokeStyle = c; q.lineWidth = w; for (const m of [-1, 1]) { q.beginPath(); q.moveTo(-20, C + m * (300 - o)); q.bezierCurveTo(620, C + m * (330 - o), 1240, C + m * (330 - o), 1760 - o * 1.1, C); q.stroke(); } };
    q.fillStyle = '#1f9fb2'; q.beginPath(); q.moveTo(W, 0); q.lineTo(1180, 0); q.bezierCurveTo(1500, 90, 1700, 200, 1815, C); q.bezierCurveTo(1700, H - 200, 1500, H - 90, 1180, H); q.lineTo(W, H); q.fill();
    band(0, 34, '#e8632a'); band(44, 30, '#f3b13c'); band(84, 26, '#1f9fb2');
    q.fillStyle = '#b9824a'; q.fillRect(0, C - 5, W, 10); q.fillStyle = '#e8632a'; q.beginPath(); q.arc(1890, C, 46, 0, 7); q.fill(); q.fillStyle = '#f7efdd'; q.beginPath(); q.arc(1890, C, 28, 0, 7); q.fill();
    // grip where the feet go
    for (const [x, w, h] of [[430, 500, 330], [1130, 400, 300]]) { q.save(); q.beginPath(); q.roundRect(x, C - h / 2, w, h, 60); q.fillStyle = '#26313c'; q.fill(); q.clip(); q.strokeStyle = '#3c4a58'; q.lineWidth = 5; for (let d = -h; d < w + h; d += 26) { q.beginPath(); q.moveTo(x + d, C - h / 2); q.lineTo(x + d + h, C + h / 2); q.moveTo(x + d, C + h / 2); q.lineTo(x + d + h, C - h / 2); q.stroke(); } q.restore(); q.strokeStyle = '#e8632a'; q.lineWidth = 7; q.beginPath(); q.roundRect(x + 14, C - h / 2 + 14, w - 28, h - 28, 48); q.stroke(); }
  });
  const rail = tex(8, 256, (q) => { for (const [y, h, c] of [[0, 256, '#f7efdd'], [92, 44, '#e8632a'], [136, 10, '#f7efdd'], [146, 12, '#f3b13c'], [168, 88, '#1f9fb2']] as const) { q.fillStyle = c; q.fillRect(0, y, 8, h); } }, 1);
  const hull = tex(512, 176, (q) => { q.fillStyle = '#1f9fb2'; q.fillRect(0, 0, 512, 176); q.fillStyle = '#f7efdd'; q.fillRect(0, 84, 512, 8); q.fillStyle = '#e8632a'; q.fillRect(400, 0, 26, 176); q.fillStyle = '#f3b13c'; q.fillRect(434, 0, 14, 176); });
  return [deck, rail, hull];
}
/** A thick surfboard with a small outboard motor on its tail. Returns the board and the propeller. */
function surfer() {
  const LONG = 2.4, WIDE = .41, N = 80, S = 40, pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e), W = (u: number) => WIDE * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, u * .5 + .5), 3.6)), .58) * (.76 + .24 * smooth(-1, -.3, u)) + .003, thick = (u: number) => HALF * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u < 0 ? 14 : 3.6)), .5) + .002;
  // the deck stays level while the hull curves up to it, with a lift at the nose; each side of the shell has its own paint
  const at3: number[] = [], uv: number[] = [], uv1: number[] = [], side: number[][] = [[], [], []];
  for (let i = 0; i <= N; i++) { const u = -Math.cos(i / N * Math.PI) * .5 + (i / N * 2 - 1) * .5, w = W(u), t = thick(u), y = DECK - t + .17 * Math.pow(Math.max(0, (u - .2) / .8), 2.1); for (let j = 0; j < S; j++) { const a = j / S * Math.PI * 2, h = pw(Math.sin(a), .42), z = pw(Math.cos(a), .66) * w; at3.push(u * LONG / 2, y + h * t, z); uv.push(u * .5 + .5, z / WIDE * .5 + .5); uv1.push(u * .5 + .5, h * .5 + .5); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S, c = a + S, d = b + S; side[j < 2 || j >= S - 2 || (j >= S / 2 - 2 && j < S / 2 + 2) ? 1 : j < S / 2 ? 0 : 2].push(a, c, b, b, c, d); }
  const g0 = new T.BufferGeometry(); g0.setAttribute('position', new T.Float32BufferAttribute(at3, 3)); g0.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g0.setAttribute('uv1', new T.Float32BufferAttribute(uv1, 2)); g0.setIndex(side.flat()); let at = 0; side.forEach((l, i) => { g0.addGroup(at, l.length, i); at += l.length; }); g0.computeVertexNormals();
  const shell = new T.Mesh(g0, livery()), k = new Painted(); shell.castShadow = shell.receiveShadow = true;
  // a kick pad on the tail, a cleat for the leash and three swept fins
  k.add(new T.BoxGeometry(.07, .05, .4), '#26313c', -.98, DECK + .02, 0, [0, 0, .35]); k.add(new T.CylinderGeometry(.03, .036, .014, 20), '#c9d0d8', -.82, DECK + .004, 0, [0, 0, 0], 'shine');
  const fin = new T.Shape(); fin.moveTo(.1, 0); fin.quadraticCurveTo(0, -.09, -.1, -.115); fin.quadraticCurveTo(-.06, -.05, -.08, 0); for (const [x, z] of [[-.9, 0], [-.72, .2], [-.72, -.2]]) k.add(new T.ExtrudeGeometry(fin, { depth: .014, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 2, curveSegments: 10 }), '#e8632a', x, DECK - HALF * 2 + .012, z - .007, [0, 0, 0], 'shine');
  // the motor, on a hinge of its own: a clamp, a rounded cowling, a leg into the water and a guard round the propeller
  const board = k.done(), m = new Painted(); board.add(shell); m.add(new T.BoxGeometry(.12, .1, .2), '#4a5561', -1.13, DECK + .03, 0); m.add(new T.CapsuleGeometry(.105, .13, 8, 20), (_, y) => (y > .03 ? '#e8632a' : y > .005 ? '#f4f1ea' : '#26313c'), -1.2, .37, 0, [0, 0, .12], 'shine'); m.add(new T.TorusGeometry(.04, .012, 8, 16), '#26313c', -1.2, .56, 0, [Math.PI / 2, 0, 0]);
  m.add(new T.CylinderGeometry(.035, .04, .54, 12), '#4a5561', -1.25, .0, 0, [0, 0, .06]); m.add(new T.CapsuleGeometry(.045, .14, 6, 14), '#4a5561', -1.27, -.27, 0, [0, 0, Math.PI / 2]); m.add(new T.TorusGeometry(.13, .016, 8, 26), '#26313c', -1.38, -.27, 0, [0, Math.PI / 2, 0]); m.add(new T.SphereGeometry(.018, 10, 8), '#7dffc0', -1.09, .4, .06, [0, 0, 0], 'glow');
  const g = new T.Group(), motor = new T.Group(), body = m.done(), p = new Painted(); motor.position.set(-1.12, DECK + .04, 0); body.position.copy(motor.position).negate(); motor.add(body); g.add(board, motor); for (let i = 0; i < 3; i++) { const b = new T.BoxGeometry(.012, .11, .05); b.translate(0, .06, 0); p.add(b, '#e8b13a', 0, 0, 0, [i * Math.PI * 2 / 3, .5, 0]); } const prop = p.done(); prop.position.set(-1.37, -.27, 0); body.add(prop); return { g, prop, motor };
}

/** What a board leaves behind: a groove in the snow, or a wake that spreads and fades. */
class Wake {
  n = 190; o: T.Mesh; c = new T.Color(); private a = new Float32Array(this.n * 8); private p = new Float32Array(this.n * 6); private i = 0; private last = new T.Vector3(1e9, 0, 0); private m: T.ShaderMaterial; private g = new T.BufferGeometry();
  constructor(private kind: Ride, wide = .09, private hues?: T.Color[]) {
    const n = this.n, ix: number[] = [], u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(i * 2, i * 2 + 1, j * 2, i * 2 + 1, j * 2 + 1, j * 2); u[i * 2] = -1; u[i * 2 + 1] = 1; } const g = this.g; g.setIndex(ix); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('a', new T.BufferAttribute(this.a, 4)); g.setAttribute('u', new T.BufferAttribute(u, 1));
    const wet = kind === 'water'; this.m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { t: { value: 0 }, ha: { value: hues?.[0] ?? new T.Color() }, hb: { value: hues?.[1] ?? new T.Color() } },
      vertexShader: `attribute vec4 a;attribute float u;uniform float t;varying float U;varying float A;varying float K;varying vec2 W;void main(){float age=t-a.z;U=u;A=age;K=a.w;vec3 q=position;q.xz+=a.xy*u*(${wet ? '.24+min(age,5.)*.4' : wide.toFixed(3)});W=q.xz;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
      fragmentShader: hues ? 'varying float U;varying float A;varying float K;varying vec2 W;uniform float t;uniform vec3 ha,hb;void main(){float e=abs(U),k=K*smoothstep(1.,.2,e)*exp(-A*1.1)*smoothstep(4.,2.8,A);gl_FragColor=vec4(mix(ha,hb,.5+.5*sin(A*3.+U*1.2))*1.35,k*.55);}' : wet ? `varying float U;varying float A;varying float K;varying vec2 W;uniform float t;${NOISE}void main(){float e=abs(U),f=vn(W*4.+t*.5)*.5+vn(W*11.-t*.6)*.3+vn(W*27.)*.2;e+=(vn(W*2.3)-.5)*.3;float edge=smoothstep(.3,.8,e)*smoothstep(1.02,.82,e),mid=smoothstep(.7,.0,e)*exp(-A*.8);float k=(edge*.62*exp(-A*.5)+mid*.42)*smoothstep(0.,.18,A)*smoothstep(.42,.78,f+.16*exp(-A*2.))*K*smoothstep(5.,3.6,A);gl_FragColor=vec4(vec3(.86,.95,.94),clamp(k,0.,.62));}`
        : 'varying float U;varying float A;varying float K;varying vec2 W;void main(){float e=abs(U);float lip=smoothstep(.62,.82,e)*smoothstep(1.,.86,e),cut=smoothstep(.72,.5,e);float k=K*smoothstep(26.,14.,A);gl_FragColor=vec4(mix(vec3(.2,.3,.47),vec3(.95,.98,1.05),lip),(cut*.34+lip*.13)*k);}' });
    this.o = new T.Mesh(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 2;
  }
  private put(i: number, x: number, y: number, z: number, sx: number, sz: number, t: number, k: number) { for (let s = 0; s < 2; s++) { this.p.set([x, y, z], i * 6 + s * 3); this.a.set([sx, sz, t, k], i * 8 + s * 4); } }
  add(p: { x: number; y: number; z: number }, sx: number, sz: number, k: number, t: number, step: number) {
    const n = this.n, d = Math.hypot(p.x - this.last.x, p.z - this.last.z); if (d > 3) { for (let j = 0; j < 2; j++) { this.i = (this.i + 1) % n; this.put(this.i, p.x, p.y, p.z, sx, sz, t, 0); } this.last.set(p.x, p.y, p.z); } if (d > step) { this.i = (this.i + 1) % n; this.last.set(p.x, p.y, p.z); }
    this.put(this.i, p.x, p.y, p.z, sx, sz, t, k); this.put((this.i + 1) % n, p.x, p.y, p.z, sx, sz, t, 0); const e = (this.i + 2) % n; this.a[e * 8 + 3] = this.a[e * 8 + 7] = 0; this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true;
  }
  tick(t: number) { this.m.uniforms.t.value = t; const h = this.hues; if (h && h.length > 2) { const i = Math.floor(t * .7) % h.length; this.m.uniforms.ha.value = h[i]; this.m.uniforms.hb.value = h[(i + 1) % h.length]; } }
  dispose() { this.o.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}

/**
 * Something to ride. Skis are pushed along with both poles, keep their speed, run
 * down slopes and carve; the surfboard has a motor and rises onto the surface.
 * The jets in the backpack push either of them further.
 */
export class Board {
  on = false; o: T.Group; private prop?: T.Object3D; private motor?: T.Object3D; /** From 0 in the water to 1 on land, and how much the board is raised to clear it. */ private dry = 0; private clear = 0; private wakes: Wake[]; private skis: T.Object3D[] = []; private poles: T.Object3D[] = []; private aim = [new T.Vector3(0, -1, 0), new T.Vector3(0, -1, 0)]; private plant = [new T.Vector3(), new T.Vector3()]; private planted = false; private bank = 0; private w = 0; private roll = 0; private pitch = 0; private n = new T.Vector3(0, 1, 0); private kick = -1; private rest = 0; private gas = 0; private spit = 0; private scrape = 0; private drone?: Drone; private hopped = 0; wide = 0; private lift = 0;
  private get size() { return SIZE[this.kind === 'wheels' ? this.skin : this.kind]; }
  /** Circles that together cover the board: how far ahead of the rider each one is, how wide, and how far to the side. The corners of a broad one get their own. */
  readonly hull: [number, number, number][] = [];
  /** How much further from something the rider has to stop than on foot. */
  get reach() { return this.on ? this.size[0] - .46 : 0; }
  /** What the rider does while nothing happens. */
  get stance() { return this.kind === 'snow' ? 'SkiStand' : this.sat ? 'Rug' : 'Ride'; }
  /** Nobody stands on a flying carpet. */
  private get sat() { return this.kind === 'wheels' && this.skin === 'carpet'; }
  /** Where a parked board lies seen from `p`: how far along it, how far to the side, and its deck there. Nothing if it is ridden or far off. */
  private lie(p: { x: number; z: number }) {
    const o = this.o, dx = p.x - o.position.x, dz = p.z - o.position.z; if (this.on || !o.parent || dx * dx + dz * dz > 6) return null; const snow = this.kind === 'snow', [a, b, r] = this.size; F.set(snow ? 0 : 1, 0, snow ? 1 : 0).applyQuaternion(o.quaternion); N1.set(0, 1, 0).applyQuaternion(o.quaternion); const l = Math.hypot(F.x, F.z) || 1, fx = F.x / l, fz = F.z / l;
    return { fx, fz, u: dx * fx + dz * fz, v: dx * fz - dz * fx, a, b, r: snow ? .4 : r, top: snow ? o.position.y + POLE : o.position.y + DECK - (dx * N1.x + dz * N1.z) / N1.y };
  }
  /** The deck of a parked board under somebody who jumped onto it. */
  deck(x: number, z: number, y: number) { const q = this.kind === 'snow' ? null : this.lie({ x, z }); return q && q.u < q.a + .1 && q.u > -q.b - .1 && Math.abs(q.v) < q.r + .1 && y > (q.top + this.g.w.ground(x, z)) / 2 ? q.top : -Infinity; }
  /** Keeps somebody `wide` across out of a parked board, moving them no further than `most` at a time. True if it was in the way. */
  keep(p: T.Vector3, wide: number, most = 9) {
    const q = this.lie(p); if (!q || p.y > (q.top + this.g.w.ground(p.x, p.z)) / 2 || p.y < q.top - 2) return false; const { u, v, a, b, r } = q, du = u - clamp(u, -b, a), dv = v - clamp(v, -r, r), d = Math.hypot(du, dv); if (d >= wide) return false; let nu = 0, nv = 0, deep = wide - d;
    if (d > 1e-4) { nu = du / d; nv = dv / d; } else { const end = Math.min(a - u, u + b), side = r - Math.abs(v); if (side < end) { nv = Math.sign(v) || 1; deep += side; } else { nu = a - u < u + b ? 1 : -1; deep += end; } }
    deep = Math.min(deep, most); p.x += (q.fx * nu + q.fz * nv) * deep; p.z += (q.fz * nu - q.fx * nv) * deep; return true;
  }
  private up = 0; private ripple?: (t: number) => void; private far = 0;
  constructor(private g: Game, public kind: Ride, public skin: Skin = 'skate') { if (kind === 'wheels') { const d = deck(skin), S = SKINS[skin]; this.o = d.g; this.ripple = d.tick; this.up = S.up; this.wakes = S.trail ? [new Wake(kind, .2, S.trail.map((c) => new T.Color(c)))] : []; } else if (kind === 'snow') { this.o = new T.Group(); this.skis = [ski(), ski()]; this.poles = [pole(), pole()]; this.o.add(...this.skis, ...this.poles); this.wakes = [new Wake(kind, .1), new Wake(kind, .1)]; } else { const s = surfer(); this.o = s.g; this.prop = s.prop; this.motor = s.motor; this.wakes = [new Wake(kind)]; } { const [a, b, r] = this.size, f = a - r * .9, k = b - r * .9, c = .18; this.hull.push([f, r, 0], [-k, r, 0], [f * .55, r, 0], [-k * .55, r, 0]); if (r > .3) for (const s of [c - r, r - c]) this.hull.push([a - c, c, s], [c - b, c, s]); } this.o.rotation.order = 'YXZ'; }
  /** Everything there is to draw of it, so it can be got ready before anybody is there. */
  get parts(): T.Object3D[] { return [this.o, ...this.wakes.map((w) => w.o)]; }
  /** Puts what it leaves behind into the world being walked in. */
  settle() { for (const w of this.wakes) this.g.w.root.add(w.o); return this; }
  /** The height the board rides at. */
  base(x: number, z: number, y: number) { const f = this.g.w.floor(x, z, y); return this.kind === 'water' ? Math.max(f, -.03) : f; }
  /** Steps on or off. Left behind, the board stays where it is until it is called back. */
  mount(on: boolean, quiet = false) {
    if (on === this.on) return; const g = this.g, p = g.player, a = p.actor!; this.on = on; a.busy = 0; this.w = this.roll = this.pitch = this.bank = 0; this.kick = -1; this.gas = 0;
    if (on) { a.root.add(this.o); this.o.position.set(0, 0, 0); this.o.quaternion.identity(); this.o.traverse((x) => x.layers.enable(1)); p.pos.y = quiet ? this.base(p.pos.x, p.pos.z, p.pos.y) : p.pos.y; a.play(this.stance, quiet ? 0 : .2); this.drone = g.sound.drone(this.kind === 'wheels' ? SKINS[this.skin].sound : this.kind); if (!quiet) { p.vel.y = 2.2; p.air = true; } }
    else { const x = p.pos.x, z = p.pos.z, s = p.yaw; g.w.root.attach(this.o); const away = this.kind === 'snow' ? .95 : .5 + this.size[2]; let bx = 0, bz = 0, least = 1e9; for (const q of [away, -away]) { Q1.set(x + Math.cos(s) * q, p.pos.y, z - Math.sin(s) * q); const d = this.settleIn(Q1, Math.sin(s), Math.cos(s)); if (d < least - .02) { least = d; bx = Q1.x; bz = Q1.z; } } this.o.position.set(bx, this.base(bx, bz, p.pos.y), bz); this.o.rotation.set(0, this.kind === 'snow' ? s : s - Math.PI / 2, 0); this.o.position.y += this.up; this.far = this.o.position.y; if (this.kind === 'water') this.beach(); if (this.kind === 'snow') this.rack(); this.drone?.stop(); this.drone = undefined; p.vel.multiplyScalar(.3); a.play('Idle', .25); }
    p.lean = p.tilt = 0; if (!quiet) { g.sound.hit(on ? 'jump' : this.kind === 'water' ? 'splash' : 'land', { k: .7 }); this.spray(8, 1); }
  }
  /** The skis side by side in the snow with the poles stuck in beside them. */
  private rack() { const g = this.g, o = this.o; o.position.y = g.w.ground(o.position.x, o.position.z); this.skis.forEach((q, i) => { q.position.set(i ? -.14 : .14, .05, 0); q.quaternion.identity(); }); this.poles.forEach((q, i) => { q.position.set(i ? -.36 : .36, POLE - .14, i ? .3 : .1); q.rotation.set(i ? .1 : -.06, 0, i ? .08 : -.1); }); }
  /** Leaves the board standing somewhere, waiting to be ridden. */
  park(x: number, z: number, yaw: number) { this.g.w.root.add(this.o); this.o.position.set(x, this.g.w.ground(x, z) + this.up, z); this.o.rotation.set(0, yaw - Math.PI / 2, 0); this.far = this.o.position.y; if (this.kind === 'water') this.beach(); }
  /** Lays the surfboard down: afloat, or on its fins along the slope with the motor out of the sand. */
  private beach() { const o = this.o, x = o.position.x, z = o.position.z, y = this.base(x, z, o.position.y); this.dry = y > -.025 ? 1 : 0; this.far = y; if (this.dry) { const s = o.rotation.y + Math.PI / 2; F.set(Math.sin(s), 0, Math.cos(s)); this.far = y + this.bed(x, z, y, F, N1) + FINS; F.addScaledVector(N1, -F.dot(N1)).normalize(); R.crossVectors(F, N1); o.quaternion.setFromRotationMatrix(M.makeBasis(F, N1, R)); } o.position.y = this.far; this.hinge(1); }
  private hinge(k: number) { if (this.motor) this.motor.rotation.z = lerp(this.motor.rotation.z, this.dry * -1.05, k); }
  /** The slope under the whole length of the board, and how much higher than its middle any of it has to be. */
  private bed(x: number, z: number, y: number, f: T.Vector3, n: T.Vector3) {
    const a = 1.15, b = .34, h = (l: number, s: number) => this.base(x + f.x * l + f.z * s, z + f.z * l - f.x * s, y + .5), A = h(a, 0), B = h(-a, 0), C = h(0, b), D = h(0, -b), u = clamp((A - B) / (2 * a), -.7, .7), v = clamp((C - D) / (2 * b), -.7, .7); n.set(-u * f.x - v * f.z, 1, -u * f.z + v * f.x).normalize();
    let up = 0; for (const [l, s] of BED) up = Math.max(up, Math.min(.5, h(l, s) - (y + u * l + v * s))); return up;
  }
  private spray(n: number, k: number, back = 0) { if (this.kind === 'wheels') { if (!back) this.g.puffs.burst(this.g.player.pos, { n: Math.ceil(n * .6), color: '#d8d2c8', k: .22, up: .7 * k, size: .16, life: .5, spread: 1.3 * k, r: .2 }); return; } const p = this.g.player, s = Math.sin(p.yaw), c = Math.cos(p.yaw); this.g.puffs.burst({ x: p.pos.x - s * back, y: Math.max(p.pos.y, this.kind === 'water' ? 0 : -9) + .04, z: p.pos.z - c * back }, this.kind === 'snow' ? { n, color: '#f2f7ff', k: .5, up: .9 * k, size: .17, life: .75, spread: 1.5 * k, r: .2 } : { n, color: '#dff4f2', k: .42, up: 1.7 * k, size: .13, life: .55, spread: 1.2 * k, r: .14 }); }

  /** One step. `ask` is where the rider wants to go and how hard. */
  move(dt: number, ask: { l: number; dir: number; run: boolean; left?: number }) {
    const g = this.g, S = FEEL[this.kind], p = g.player, a = p.actor!, V = p.vel, w = g.w, snow = this.kind === 'snow', { l, dir, run, left } = ask, k = g.keys; const T0 = g.tricks; if (T0.sliding) { const hop = p.wish > 0; if (T0.slide(dt, hop)) { a.play('Ollie', .15); a.animate(dt); this.drone?.set(.8, snow ? .8 : .2, dt); this.pose(); return; } } let fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = V.x * fx + V.z * fz; const go = l > .1, diff = go ? arc(p.yaw, dir) : 0, back = go && Math.abs(diff) > 2.1 && f > 1.4, jet = g.boost.k;
    // fresh from the first screen the rider still faces the camera
    if (g.turnRound > 0) { g.turnRound = f > .3 ? 0 : g.turnRound - dt; if (!go) p.yaw += arc(p.yaw, g.view.yaw) * clamp(dt * 6); }
    // steering: a board turns more slowly the faster it runs, and swings round on the spot before it sets off
    const swing = go && f < 1.4 && Math.abs(diff) > .9;
    const rate = lerp(S.turn[0], S.turn[1], clamp(f / S.top)) * (p.air ? 1.25 : swing ? 1.7 : 1); this.w = lerp(this.w, go && !back ? clamp(diff * 4.5, -rate, rate) : 0, clamp(dt * 8)); p.yaw += this.w * dt; fx = Math.sin(p.yaw); fz = Math.cos(p.yaw); f = V.x * fx + V.z * fz; let s = V.x * fz - V.z * fx;
    if (!p.air) {
      const s2 = s * Math.exp(-S.grip * dt); f = Math.sqrt(Math.max(0, f * Math.abs(f) + (s * s - s2 * s2) * .75)); s = s2; let want = go ? Math.min(l, 1) * lerp(run ? S.run : S.cruise, S.top, jet) : 0; if (left !== undefined) want = Math.min(want, .9 + left * 1.15); if (back || swing) want = 0;
      if (snow) {
        const up = clamp((w.floor(p.pos.x + fx * .5, p.pos.z + fz * .5, p.pos.y) - w.floor(p.pos.x - fx * .5, p.pos.z - fz * .5, p.pos.y)), -.6, .6); f -= up * 5.6 * dt;
        this.rest -= dt; if (this.kick < 0 && go && !back && !swing && f < want - .35 && this.rest < 0) this.kick = 0; if (this.kick >= 0) { const was = this.kick; this.kick += dt * (1.05 + f * .06); if (this.kick > .24 && this.kick < .62) { f = Math.min(Math.max(f, want), f + (10.5 + Math.max(0, up) * 14) * dt); if (was <= .24) { g.sound.step('snow', true); this.stab(fx, fz); } } if (this.kick >= 1) { this.kick = -1; this.rest = f > want * .8 ? .5 : 0; } } if (go && !back && !swing && f < 1.2) f += 1.6 * dt; if (jet && f < want) f += clamp((want - f) * 2, 0, 9.5) * jet * dt;
        f -= (S.drag + .006 * f * f) * dt; if (!go) f -= .9 * dt; if (go && f > want + .2 && left === undefined) f -= 1.6 * dt;
      } else { this.gas = lerp(this.gas, go && !back ? 1 : 0, clamp(dt * 5)); if (f < want) f += clamp((want - f) * 1.5, 0, 7.5 + 5 * jet) * this.gas * dt; else f -= (S.drag + f * .18) * dt; }
      if (left !== undefined && f > want) f -= 7 * dt; if (back) { f -= (snow ? 11 : 7) * dt; this.scrape = 1; } if (g.mode !== 'play') f *= Math.exp(-dt * 5); if (f < 0 || (!go && f < .35)) f = Math.max(0, f - dt); V.x = fx * f + fz * s; V.z = fz * f - fx * s;
    } else this.kick = -1;
    if (!p.air) { let hold = w.phys.kick(p.pos, V, .6); const [k, wide] = this.hull[0]; hold = Math.max(hold, w.phys.kick(Q1.set(p.pos.x + fx * k, p.pos.y, p.pos.z + fz * k), V, wide)); if (hold) { V.x *= 1 - hold * dt * 4; V.z *= 1 - hold * dt * 4; } } p.speed = Math.hypot(V.x, V.z); g.slide(dt); this.nose(fx, fz);
    // up and down
    const throwUp = p.air ? 0 : T0.launch(this.base(p.pos.x, p.pos.z, p.pos.y)), onRamp = p.air ? null : w.rampAt(p.pos.x, p.pos.z, p.pos.y);
    const gy = Math.max(this.base(p.pos.x, p.pos.z, p.pos.y), V.y > 0 ? -Infinity : w.perch(p.pos.x, p.pos.z, p.pos.y)), G = w.gravity; p.wish -= dt; p.coyote = p.air ? p.coyote - dt : .12; if (p.wish > 0 && p.coyote > 0 && g.mode === 'play') { V.y = S.hop + Math.max(throwUp * .75, onRamp ? Math.max(0, onRamp.s * (V.x * Math.sin(onRamp.r.ry) + V.z * Math.cos(onRamp.r.ry))) * .8 : clamp(this.lift, 0, 3) * .7); p.air = true; p.wish = p.coyote = 0; this.hopped = 0; p.sv = 2.4; g.sound.hit('jump', { k: .8 }); this.spray(snow ? 8 : 12, 1); }
    else if (throwUp && !p.air) { V.y = throwUp; p.air = true; this.hopped = 0; p.sv = 1.6; this.spray(12, 1.2); }
    if (p.air) { this.hopped += dt; V.y -= (V.y > 0 && k.has('Space') ? 10.5 : 15) * G * dt; p.pos.y += V.y * dt; if (p.pos.y <= gy) { const hit = -V.y; p.pos.y = gy; p.air = false; V.y = 0; p.sv = -Math.min(4, hit * .5); g.view.kick = Math.min(.14, hit * .016); g.sound.hit(this.kind === 'water' ? 'splash' : 'land', { k: clamp(hit / 8, .15, .9) }); this.spray(Math.min(16, 4 + hit * 1.6), .7 + hit * .1); } } else if (!snow && p.pos.y > gy + .4) { p.air = true; V.y = 0; this.hopped = .6; } else if (snow && !onRamp && (p.pos.y > gy + .4 || f > 5 && this.lift > 1.1 && (gy - p.pos.y) / Math.max(dt, .001) < this.lift - 2.4)) { p.air = true; V.y = clamp(this.lift, 0, 5); this.hopped = .6; } else { const y = p.pos.y; p.pos.y = lerp(y, gy, clamp(dt * (onRamp ? 60 : snow ? 26 : 14))); this.lift = lerp(this.lift, (p.pos.y - y) / Math.max(dt, .001), clamp(dt * 10)); }
    p.sv += (-p.sq * 190 - p.sv * 17) * dt; p.sq = clamp(p.sq + p.sv * dt, -.2, .12);
    // lean, nose and what is underneath
    const T1 = g.clock, carve = clamp(-this.w * f * (snow ? .05 : .038), -.46, .46), plane = this.kind !== 'water' || this.dry > .5 ? 0 : .2 * smooth(.6, 3.4, f) * (1 - .72 * smooth(4, 8, f)) + this.gas * .03; this.roll = lerp(this.roll, (p.air ? carve * .4 : carve) + (snow ? 0 : Math.sin(T1 * 1.7) * .03 / (1 + f * .3)), clamp(dt * 7)); this.pitch = lerp(this.pitch, p.air ? clamp(V.y * .075, -.22, .4) : plane + (snow ? 0 : Math.sin(T1 * 1.25 + 1) * .022 + Math.sin(T1 * 9) * .012 * clamp(f / 7)), clamp(dt * (p.air ? 9 : 6)));
    if (this.kind === 'water') { const land = !p.air && gy > -.025; this.dry = lerp(this.dry, land ? 1 : p.air ? this.dry : 0, clamp(dt * 9)); this.clear = lerp(this.clear, land ? FINS + (onRamp ? 0 : this.bed(p.pos.x, p.pos.z, gy, F.set(fx, 0, fz), N1)) : p.air ? this.clear : FLOAT, clamp(dt * 14)); if (land && !onRamp) this.n.lerp(N1, clamp(dt * 12)).normalize(); this.hinge(clamp(dt * 8)); }
    if (onRamp && !p.air) { N1.set(-onRamp.s * Math.sin(onRamp.r.ry), 1, -onRamp.s * Math.cos(onRamp.r.ry)).normalize(); this.n.lerp(N1, clamp(dt * 18)).normalize(); } else if (this.kind !== 'water' && !p.air) { const e = .4, x = p.pos.x, z = p.pos.z; N1.set(w.ground(x - e, z) - w.ground(x + e, z), e * 2, w.ground(x, z - e) - w.ground(x, z + e)).normalize(); this.n.lerp(N1, clamp(dt * 10)).normalize(); } else if (p.air || this.dry < .5) this.n.lerp(UP, clamp(dt * 2)).normalize();
    // the rider
    if (a.busy > 0) a.busy -= dt; this.bank = lerp(this.bank, clamp(this.w * (.35 + f * .07), -1, 1), clamp(dt * 6)); const hop = p.air && this.hopped < .6, clip = this.sat ? (f > 6.5 || T0.tucked ? 'RugFast' : 'Rug') : T0.tucked ? (snow ? 'SkiTuck' : 'Tuck') : snow ? (hop ? 'SkiHop' : this.kick >= 0 ? 'SkiPush' : f > 8.6 && Math.abs(this.bank) < .55 ? 'SkiTuck' : f > .5 || go ? 'Ski' : 'SkiStand') : hop ? 'Ollie' : f > 9.4 ? 'Tuck' : f > 2.6 ? 'Surf' : 'Ride';
    const own = g.idles.step(dt, !p.air && !go && Math.abs(f) < .35 && clip === this.stance, this.stance); a.play(own || clip, own ? .4 : clip === 'SkiPush' ? .16 : .28, hop || !!own); const act = a.acts[a.cur]; if (act) { const dial = clip === 'SkiPush' ? this.kick : clip === 'Ski' || clip === 'SkiTuck' ? (T0.tucked ? .5 : this.bank * .5 + .5) : -1; act.timeScale = dial < 0 ? 1 : 0; if (dial >= 0) act.time = clamp(dial, 0, .999) * act.getClip().duration; } a.animate(dt); this.pose(); if (snow) this.fit(dt, f, clip);
    // the sound of it, spray and marks
    const cut = Math.min(1, Math.abs(this.w) * f * .09 + Math.abs(s) * .3 + (this.scrape = Math.max(0, this.scrape - dt * 4))); this.drone?.set(p.air ? 0 : clamp(f / S.run), snow ? cut : this.gas, dt); if (this.prop) this.prop.rotation.x += dt * (6 + 60 * Math.max(this.gas, f / S.top));
    if ((this.spit -= dt) < 0 && !p.air) { this.spit = .045; if (snow) { if (f > 2.5) this.plume(cut, f, fx, fz); } else if (this.kind === 'wheels') { if (this.wakes.length && f > 2) g.puffs.burst({ x: p.pos.x - fx * .9, y: p.pos.y + .1, z: p.pos.z - fz * .9 }, { n: 1, glow: true, color: SKINS[this.skin].trail![Math.floor(T1 * .7) % SKINS[this.skin].trail!.length], size: .06, spread: .5, up: .3, life: .6, r: .2 }); } else if (f > 1.6) { this.spray(f > 6 ? 2 : 1, .45 + f * .06, 1.25); if (jet > .5) this.spray(2, 1.3, 1.5); if (cut > .4) this.spray(1, .8, -.1); } }
    this.wakes.forEach((q, i) => { const o = snow ? (i ? -.22 : .22) : 0, b = snow ? .7 : 1.1; Q1.set(p.pos.x - fx * b + fz * o, this.kind === 'wheels' ? p.pos.y + .03 : .035, p.pos.z - fz * b - fx * o); if (snow) Q1.y = w.ground(Q1.x, Q1.z) + .015; q.add(Q1, fz, -fx, p.air ? 0 : snow ? smooth(.1, .6, f) : smooth(.6, 3, f), T1, snow ? .25 : .32); });
    // the camera swings round behind and widens with speed
    const v = g.view; if (go && !back && f > 1.6 && !g.mouse.down && g.mode === 'play') v.yaw += arc(v.yaw, p.yaw) * clamp(dt * 1.25); this.wide = lerp(this.wide, g.reduce ? 0 : 7 * smooth(3, S.run, f) + 7 * smooth(S.run, S.top, f), clamp(dt * 3));
  }
  /** Both poles go into the snow ahead of the boots. */
  private stab(fx: number, fz: number) { const g = this.g, p = g.player; this.planted = true; this.plant.forEach((q, i) => { const o = i ? -.62 : .62; q.set(p.pos.x + fx * .62 + fz * o, 0, p.pos.z + fz * .62 - fx * o); q.y = g.w.ground(q.x, q.z) - .06; g.puffs.burst(q, { n: 3, color: '#f2f7ff', k: .5, up: .7, size: .12, life: .5, spread: .5, r: .05 }); }); }
  /** Snow thrown up by the edges: a little behind while running straight, a fan off the outer side in a turn. */
  private plume(cut: number, f: number, fx: number, fz: number) {
    const g = this.g, p = g.player, q = Math.sign(-this.w) || 1, hard = smooth(.25, .9, cut), n = hard > .1 ? 2 + Math.round(hard * 3) : Math.random() < clamp(f / 9) ? 1 : 0; if (!n) return;
    Q1.set(p.pos.x - fx * .35 + fz * q * .3 * hard, p.pos.y + .05, p.pos.z - fz * .35 - fx * q * .3 * hard); W1.set(p.vel.x * .45 + fz * q * hard * (1.2 + f * .22), .5 + hard * (1 + f * .1), p.vel.z * .45 - fx * q * hard * (1.2 + f * .22)); g.puffs.burst(Q1, { n, color: '#f2f7ff', k: .3 + hard * .3, up: .3, size: .14 + hard * .1, life: .5 + hard * .35, spread: .5 + hard * .5, r: .16, v: W1 });
  }
  /** Skis under the boots, poles in the hands. */
  private fit(dt: number, f: number, clip: string) {
    const p = this.g.player, a = p.actor!, r = a.root; r.updateMatrixWorld(true); I.copy(r.matrixWorld).invert(); if (this.kick < 0 || this.kick > .66) this.planted = false;
    for (let i = 0; i < 2; i++) {
      const s = i ? 'r' : 'l', q = this.skis[i], x = i ? -1 : 1; a.bones['toes' + s].getWorldPosition(Q1).applyMatrix4(I); const y = Q1.y - .026; a.bones['foot' + s].getWorldPosition(W1).applyMatrix4(I); q.position.set(W1.x, y, W1.z + .06); const X = Math.sin(Math.min(1, Math.abs(this.g.tricks.roll)) * Math.PI); q.rotation.set(p.air ? -.1 : 0, X * x * -.62, p.air ? 0 : this.roll * .35); q.position.y += X * (i ? .12 : 0);
      const o = this.poles[i], A = this.aim[i]; a.bones['handslot' + s].getWorldPosition(Q1).applyMatrix4(I); o.position.copy(Q1);
      if (this.planted) W1.copy(this.plant[i]).applyMatrix4(I).sub(Q1); else if (clip === 'SkiStand') W1.set(x * .14, -1, .12); else if (clip === 'SkiPush') W1.set(x * .1, this.kick < .24 ? -1 : -.55, this.kick < .24 ? .1 : -.85); else if (clip === 'SkiTuck') W1.set(x * .16, -.16, -1); else W1.set(x * .2, -.62, -.8 - Math.min(.3, f * .03));
      A.lerp(W1.normalize(), 1 - Math.exp(-dt * (this.planted ? 26 : 11))).normalize(); o.quaternion.setFromUnitVectors(DN, A);
    }
  }
  /** Keeps the front of the board out of things the rider's own circle would clear. */
  private nose(fx: number, fz: number) { const g = this.g, p = g.player, r = this.size[0]; for (const [k, wide, o] of this.hull) { Q1.set(p.pos.x + fx * k + fz * o, p.pos.y, p.pos.z + fz * k - fx * o); const x = Q1.x, z = Q1.z; Q1.y = clamp(g.w.floor(x, z, p.pos.y + .3), p.pos.y, p.pos.y + .9); g.w.collide(Q1, wide, wide, p.pos); g.w.hard?.push(Q1, wide); const dx = Q1.x - x, dz = Q1.z - z, d = Math.hypot(dx, dz); if (d < 1e-4) continue; const m = Math.min(d, .25) / d; p.pos.x += dx * m; p.pos.z += dz * m; const nx = dx / d, nz = dz / d, into = p.vel.x * nx + p.vel.z * nz; if (into >= 0) continue; if (k > 0 && nx * fx + nz * fz < -.3 && g.slip(fx, fz, Math.max(.04, p.speed / 75), r + .1)) { p.vel.x *= .97; p.vel.z *= .97; } else { p.vel.x -= nx * into; p.vel.z -= nz * into; } } }
  /** Moves a spot for the board out of whatever is there already, and says how far that was. */
  private settleIn(q: T.Vector3, fx: number, fz: number) { const x = q.x, z = q.z, w = this.g.w; for (let i = 0; i < 3; i++) for (const [k, wide, o] of this.hull) { W1.set(q.x + fx * k + fz * o, q.y, q.z + fz * k - fx * o); const X = W1.x, Z = W1.z; w.collide(W1, wide, wide, q); w.hard?.push(W1, wide); for (const a of w.actors) if (a.ready && !a.s.bob) { const P = a.root.position, dx = W1.x - P.x, dz = W1.z - P.z, d = Math.hypot(dx, dz), m = (a.r || .44) + wide; if (d < m && d > 1e-3 && Math.abs(P.y - W1.y) < 1.4) { W1.x = P.x + dx / d * m; W1.z = P.z + dz / d * m; } } q.x += W1.x - X; q.z += W1.z - Z; } return Math.hypot(q.x - x, q.z - z); }
  /** Puts board and rider together on whatever is under them, leaning. */
  pose() {
    const p = this.g.player, r = p.actor!.root, T0 = this.g.tricks; r.position.copy(p.pos); if (this.kind === 'wheels') r.position.y += this.up ? this.up + Math.sin(this.g.clock * 2.1) * .025 : 0; if (this.kind !== 'snow') { const q = T0.roll; this.o.rotation.x = q * Math.PI * 2; this.o.position.y = -Math.sin(Math.min(1, Math.abs(q)) * Math.PI) * .42 - (this.sat ? CLOTH : 0); if (this.sat) { this.o.rotation.y = -Math.PI / 2; r.position.y += CLOTH; } } r.position.y += this.clear; if (this.kind === 'snow') r.position.y += .05 + Math.abs(this.roll) * .12; F.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); F.addScaledVector(this.n, -F.dot(this.n)).normalize(); if (this.kind === 'snow' || this.sat) { R.crossVectors(this.n, F); M.makeBasis(R, this.n, F); r.quaternion.setFromRotationMatrix(M).multiply(Q.setFromEuler(E.set(-this.pitch, 0, this.roll, 'YXZ'))); } else { R.crossVectors(F, this.n); M.makeBasis(F, this.n, R); r.quaternion.setFromRotationMatrix(M).multiply(Q.setFromEuler(E.set(this.roll, 0, this.pitch, 'ZXY'))); } r.scale.set(1 - p.sq * .4, 1 + p.sq, 1 - p.sq * .4); T0.apply(r); p.actor!.clearHead();
  }
  /** The board on its own, rocking on the water, and the marks fading. */
  idle(t: number) { for (const w of this.wakes) w.tick(t); this.ripple?.(t); if (!this.on && this.up) this.o.position.y = this.far + Math.sin(t * 1.6) * .03; if (!this.on && this.kind === 'water' && !this.dry) { this.o.position.y = -.03 + FLOAT + Math.sin(t * 1.3) * .02; this.o.rotation.z = Math.sin(t * 1.1) * .03; } }
  dispose() { this.drone?.stop(); for (const w of this.wakes) w.dispose(); this.o.removeFromParent(); this.o.traverse((x: any) => x.geometry?.dispose()); this.on = false; }
}
const BED = [[1.15, 0], [.6, .3], [.6, -.3], [0, 0], [-.6, .34], [-.6, -.34], [-1.15, .28], [-1.15, -.28]];
const UP = new T.Vector3(0, 1, 0), DN = new T.Vector3(0, -1, 0), W1 = new T.Vector3(), I = new T.Matrix4(), N1 = new T.Vector3(), Q1 = new T.Vector3(), F = new T.Vector3(), R = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();
