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
/** The soles stand this high above the rider's own origin. */
const DECK = .145, /** How far the surfboard's fins reach below it, how high the carpet's cloth lies, and how high the surfboard floats. */ FINS = .17, CLOTH = .12, FLOAT = .09, smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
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
/** A surfboard with a small outboard motor on its tail. Returns the board and the propeller. */
function surfer() {
  const k = new Painted(), W = (u: number) => .37 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, u * .5 + .5), 3.4)), .62) * (.74 + .26 * smooth(-1, -.35, u)) + .004;
  k.add(loft(2.35, W, (u) => .1 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 5))) + .003, (u) => DECK - .1 + .13 * Math.pow(Math.max(0, (u - .25) / .75), 2)), (x, y, z) => (y < DECK - .15 ? '#23b3c4' : y < DECK - .085 && y > DECK - .125 ? '#e8632a' : y < DECK - .07 ? '#f4f1ea' : Math.abs(z) < .022 ? '#e8632a' : x > .62 && x < .74 ? '#e8632a' : x > .78 && x < .84 ? '#23b3c4' : '#f6f0e2'), 0, 0, 0, [0, 0, 0], 'shine');
  for (const [x, w] of [[.36, .3], [-.34, .34]]) for (let i = -1; i < 2; i++) k.add(new T.BoxGeometry(w, .012, .1), '#26313c', x, DECK + .002, i * .125);
  for (const z of [-.16, .16]) k.add(new T.ConeGeometry(.08, .16, 4), '#23b3c4', -.86, -.09, z, [Math.PI, Math.PI / 4, 0]);
  // the motor, on a hinge of its own: a clamp, a rounded cowling, a leg into the water and a guard round the propeller
  const board = k.done(), m = new Painted(); m.add(new T.BoxGeometry(.12, .1, .2), '#4a5561', -1.1, DECK + .03, 0); m.add(new T.CapsuleGeometry(.105, .13, 8, 20), (_, y) => (y > .03 ? '#e8632a' : y > .005 ? '#f4f1ea' : '#26313c'), -1.2, .37, 0, [0, 0, .12], 'shine'); m.add(new T.TorusGeometry(.04, .012, 8, 16), '#26313c', -1.2, .56, 0, [Math.PI / 2, 0, 0]);
  m.add(new T.CylinderGeometry(.035, .04, .42, 12), '#4a5561', -1.23, .06, 0, [0, 0, .06]); m.add(new T.CapsuleGeometry(.045, .14, 6, 14), '#4a5561', -1.25, -.15, 0, [0, 0, Math.PI / 2]); m.add(new T.TorusGeometry(.13, .016, 8, 26), '#26313c', -1.36, -.15, 0, [0, Math.PI / 2, 0]); m.add(new T.SphereGeometry(.018, 10, 8), '#7dffc0', -1.09, .4, .06, [0, 0, 0], 'glow');
  const g = new T.Group(), motor = new T.Group(), body = m.done(), p = new Painted(); motor.position.set(-1.12, DECK + .04, 0); body.position.copy(motor.position).negate(); motor.add(body); g.add(board, motor); for (let i = 0; i < 3; i++) { const b = new T.BoxGeometry(.012, .11, .05); b.translate(0, .06, 0); p.add(b, '#e8b13a', 0, 0, 0, [i * Math.PI * 2 / 3, .5, 0]); } const prop = p.done(); prop.position.set(-1.35, -.15, 0); body.add(prop); return { g, prop, motor };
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
  /** What the rider does while nothing happens. */
  get stance() { return this.kind === 'snow' ? 'SkiStand' : this.sat ? 'Rug' : 'Ride'; }
  /** Nobody stands on a flying carpet. */
  private get sat() { return this.kind === 'wheels' && this.skin === 'carpet'; }
  private up = 0; private ripple?: (t: number) => void; private far = 0;
  constructor(private g: Game, public kind: Ride, public skin: Skin = 'skate') { if (kind === 'wheels') { const d = deck(skin), S = SKINS[skin]; this.o = d.g; this.ripple = d.tick; this.up = S.up; this.wakes = S.trail ? [new Wake(kind, .2, S.trail.map((c) => new T.Color(c)))] : []; } else if (kind === 'snow') { this.o = new T.Group(); this.skis = [ski(), ski()]; this.poles = [pole(), pole()]; this.o.add(...this.skis, ...this.poles); this.wakes = [new Wake(kind, .1), new Wake(kind, .1)]; } else { const s = surfer(); this.o = s.g; this.prop = s.prop; this.motor = s.motor; this.wakes = [new Wake(kind)]; } this.o.rotation.order = 'YXZ'; for (const w of this.wakes) g.w.root.add(w.o); }
  /** The height the board rides at. */
  base(x: number, z: number, y: number) { const f = this.g.w.floor(x, z, y); return this.kind === 'water' ? Math.max(f, -.03) : f; }
  /** Steps on or off. Left behind, the board stays where it is until it is called back. */
  mount(on: boolean, quiet = false) {
    if (on === this.on) return; const g = this.g, p = g.player, a = p.actor!; this.on = on; a.busy = 0; this.w = this.roll = this.pitch = this.bank = 0; this.kick = -1; this.gas = 0;
    if (on) { a.root.add(this.o); this.o.position.set(0, 0, 0); this.o.quaternion.identity(); this.o.traverse((x) => x.layers.enable(1)); p.pos.y = quiet ? this.base(p.pos.x, p.pos.z, p.pos.y) : p.pos.y; a.play(this.stance, quiet ? 0 : .2); this.drone = g.sound.drone(this.kind === 'wheels' ? SKINS[this.skin].sound : this.kind); if (!quiet) { p.vel.y = 2.2; p.air = true; } }
    else { const x = p.pos.x, z = p.pos.z, s = p.yaw; g.w.root.attach(this.o); const away = this.kind === 'snow' ? .95 : .75; this.o.position.set(x + Math.cos(s) * away, this.base(x, z, p.pos.y), z - Math.sin(s) * away); this.o.rotation.set(0, this.kind === 'snow' ? s : s - Math.PI / 2, 0); this.o.position.y += this.up; this.far = this.o.position.y; if (this.kind === 'water') this.beach(); if (this.kind === 'snow') this.rack(); this.drone?.stop(); this.drone = undefined; p.vel.multiplyScalar(.3); a.play('Idle', .25); }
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
    if (!p.air) { const hold = w.phys.kick(p.pos, V, .6); if (hold) { V.x *= 1 - hold * dt * 4; V.z *= 1 - hold * dt * 4; } } p.speed = Math.hypot(V.x, V.z); g.slide(dt); this.nose(fx, fz);
    // up and down
    const throwUp = p.air ? 0 : T0.launch(this.base(p.pos.x, p.pos.z, p.pos.y)), onRamp = p.air ? null : w.rampAt(p.pos.x, p.pos.z, p.pos.y);
    const gy = this.base(p.pos.x, p.pos.z, p.pos.y), G = w.gravity; p.wish -= dt; p.coyote = p.air ? p.coyote - dt : .12; if (p.wish > 0 && p.coyote > 0 && g.mode === 'play') { V.y = S.hop + Math.max(throwUp * .75, onRamp ? Math.max(0, onRamp.s * (V.x * Math.sin(onRamp.r.ry) + V.z * Math.cos(onRamp.r.ry))) * .8 : clamp(this.lift, 0, 3) * .7); p.air = true; p.wish = p.coyote = 0; this.hopped = 0; p.sv = 2.4; g.sound.hit('jump', { k: .8 }); this.spray(snow ? 8 : 12, 1); }
    else if (throwUp && !p.air) { V.y = throwUp; p.air = true; this.hopped = 0; p.sv = 1.6; this.spray(12, 1.2); }
    if (p.air) { this.hopped += dt; V.y -= (V.y > 0 && k.has('Space') ? 10.5 : 15) * G * dt; p.pos.y += V.y * dt; if (p.pos.y <= gy) { const hit = -V.y; p.pos.y = gy; p.air = false; V.y = 0; p.sv = -Math.min(4, hit * .5); g.view.kick = Math.min(.14, hit * .016); g.sound.hit(this.kind === 'water' ? 'splash' : 'land', { k: clamp(hit / 8, .15, .9) }); this.spray(Math.min(16, 4 + hit * 1.6), .7 + hit * .1); } } else if (!snow && p.pos.y > gy + .4) { p.air = true; V.y = 0; this.hopped = .6; } else if (snow && !onRamp && (p.pos.y > gy + .4 || f > 5 && this.lift > 1.1 && (gy - p.pos.y) / Math.max(dt, .001) < this.lift - 2.4)) { p.air = true; V.y = clamp(this.lift, 0, 5); this.hopped = .6; } else { const y = p.pos.y; p.pos.y = lerp(y, gy, clamp(dt * (onRamp ? 60 : snow ? 26 : 14))); this.lift = lerp(this.lift, (p.pos.y - y) / Math.max(dt, .001), clamp(dt * 10)); }
    p.sv += (-p.sq * 190 - p.sv * 17) * dt; p.sq = clamp(p.sq + p.sv * dt, -.2, .12);
    // lean, nose and what is underneath
    const T1 = g.clock, carve = clamp(-this.w * f * (snow ? .05 : .038), -.46, .46), plane = this.kind !== 'water' || this.dry > .5 ? 0 : .2 * smooth(.6, 3.4, f) * (1 - .72 * smooth(4, 8, f)) + this.gas * .03; this.roll = lerp(this.roll, (p.air ? carve * .4 : carve) + (snow ? 0 : Math.sin(T1 * 1.7) * .03 / (1 + f * .3)), clamp(dt * 7)); this.pitch = lerp(this.pitch, p.air ? clamp(V.y * .075, -.22, .4) : plane + (snow ? 0 : Math.sin(T1 * 1.25 + 1) * .022 + Math.sin(T1 * 9) * .012 * clamp(f / 7)), clamp(dt * (p.air ? 9 : 6)));
    if (this.kind === 'water') { const land = !p.air && gy > -.025; this.dry = lerp(this.dry, land ? 1 : p.air ? this.dry : 0, clamp(dt * 9)); this.clear = lerp(this.clear, land ? FINS + (onRamp ? 0 : this.bed(p.pos.x, p.pos.z, gy, F.set(fx, 0, fz), N1)) : p.air ? this.clear : FLOAT, clamp(dt * 14)); if (land && !onRamp) this.n.lerp(N1, clamp(dt * 12)).normalize(); this.hinge(clamp(dt * 8)); }
    if (onRamp && !p.air) { N1.set(-onRamp.s * Math.sin(onRamp.r.ry), 1, -onRamp.s * Math.cos(onRamp.r.ry)).normalize(); this.n.lerp(N1, clamp(dt * 18)).normalize(); } else if (this.kind !== 'water' && !p.air) { const e = .4, x = p.pos.x, z = p.pos.z; N1.set(w.ground(x - e, z) - w.ground(x + e, z), e * 2, w.ground(x, z - e) - w.ground(x, z + e)).normalize(); this.n.lerp(N1, clamp(dt * 10)).normalize(); } else if (p.air || this.dry < .5) this.n.lerp(UP, clamp(dt * 2)).normalize();
    // the rider
    if (a.busy > 0) a.busy -= dt; this.bank = lerp(this.bank, clamp(this.w * (.35 + f * .07), -1, 1), clamp(dt * 6)); const hop = p.air && this.hopped < .6, clip = this.sat ? (f > 6.5 || T0.tucked ? 'RugFast' : 'Rug') : T0.tucked ? (snow ? 'SkiTuck' : 'Tuck') : snow ? (hop ? 'SkiHop' : this.kick >= 0 ? 'SkiPush' : f > 8.6 && Math.abs(this.bank) < .55 ? 'SkiTuck' : f > .5 || go ? 'Ski' : 'SkiStand') : hop ? 'Ollie' : f > 9.4 ? 'Tuck' : f > 2.6 ? 'Surf' : 'Ride';
    a.play(clip, clip === 'SkiPush' ? .16 : .28, hop); const act = a.acts[a.cur]; if (act) { const dial = clip === 'SkiPush' ? this.kick : clip === 'Ski' || clip === 'SkiTuck' ? (T0.tucked ? .5 : this.bank * .5 + .5) : -1; act.timeScale = dial < 0 ? 1 : 0; if (dial >= 0) act.time = clamp(dial, 0, .999) * act.getClip().duration; } a.animate(dt); this.pose(); if (snow) this.fit(dt, f, clip);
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
  private nose(fx: number, fz: number) { const g = this.g, p = g.player, r = this.kind === 'snow' ? .75 : .95; for (const k of [r, -r * .9]) { Q1.set(p.pos.x + fx * k, p.pos.y, p.pos.z + fz * k); const x = Q1.x, z = Q1.z; g.w.collide(Q1, .2); const dx = Q1.x - x, dz = Q1.z - z, d = Math.hypot(dx, dz); if (d < 1e-4) continue; const m = Math.min(d, .25) / d; p.pos.x += dx * m; p.pos.z += dz * m; const nx = dx / d, nz = dz / d, into = p.vel.x * nx + p.vel.z * nz; if (into >= 0) continue; if (k > 0 && nx * fx + nz * fz < -.3 && g.slip(fx, fz, Math.max(.04, p.speed / 75), r + .1)) { p.vel.x *= .97; p.vel.z *= .97; } else { p.vel.x -= nx * into; p.vel.z -= nz * into; } } }
  /** Puts board and rider together on whatever is under them, leaning. */
  pose() {
    const p = this.g.player, r = p.actor!.root, T0 = this.g.tricks; r.position.copy(p.pos); if (this.kind === 'wheels') r.position.y += this.up ? this.up + Math.sin(this.g.clock * 2.1) * .025 : 0; if (this.kind !== 'snow') { const q = T0.roll; this.o.rotation.x = q * Math.PI * 2; this.o.position.y = -Math.sin(Math.min(1, Math.abs(q)) * Math.PI) * .42 - (this.sat ? CLOTH : 0); if (this.sat) { this.o.rotation.y = -Math.PI / 2; r.position.y += CLOTH; } } r.position.y += this.clear; if (this.kind === 'snow') r.position.y += .05 + Math.abs(this.roll) * .12; F.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); F.addScaledVector(this.n, -F.dot(this.n)).normalize(); if (this.kind === 'snow' || this.sat) { R.crossVectors(this.n, F); M.makeBasis(R, this.n, F); r.quaternion.setFromRotationMatrix(M).multiply(Q.setFromEuler(E.set(-this.pitch, 0, this.roll, 'YXZ'))); } else { R.crossVectors(F, this.n); M.makeBasis(F, this.n, R); r.quaternion.setFromRotationMatrix(M).multiply(Q.setFromEuler(E.set(this.roll, 0, this.pitch, 'ZXY'))); } r.scale.set(1 - p.sq * .4, 1 + p.sq, 1 - p.sq * .4); T0.apply(r);
  }
  /** The board on its own, rocking on the water, and the marks fading. */
  idle(t: number) { for (const w of this.wakes) w.tick(t); this.ripple?.(t); if (!this.on && this.up) this.o.position.y = this.far + Math.sin(t * 1.6) * .03; if (!this.on && this.kind === 'water' && !this.dry) { this.o.position.y = -.03 + FLOAT + Math.sin(t * 1.3) * .02; this.o.rotation.z = Math.sin(t * 1.1) * .03; } }
  dispose() { this.drone?.stop(); for (const w of this.wakes) w.dispose(); this.o.removeFromParent(); this.o.traverse((x: any) => x.geometry?.dispose()); this.on = false; }
}
const BED = [[1.15, 0], [.6, .3], [.6, -.3], [0, 0], [-.6, .34], [-.6, -.34], [-1.15, .28], [-1.15, -.28]];
const UP = new T.Vector3(0, 1, 0), DN = new T.Vector3(0, -1, 0), W1 = new T.Vector3(), I = new T.Matrix4(), N1 = new T.Vector3(), Q1 = new T.Vector3(), F = new T.Vector3(), R = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();
