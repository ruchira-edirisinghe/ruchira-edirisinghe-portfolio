import * as T from 'three';
import type { Game } from './game';
import type { Drone } from './audio';
import { loft, Painted } from './shapes';
import { clamp, lerp, NOISE } from './kit';

export type Ride = 'snow' | 'water';
/** How each board moves, in metres and seconds. */
const FEEL = {
  snow: { cruise: 5.2, top: 8.8, turn: [4.6, 2], grip: 6.5, drag: .35, hop: 4.7, mark: .1 },
  water: { cruise: 6.6, top: 11.5, turn: [3.2, 1.45], grip: 2.4, drag: 1.1, hop: 4.1, mark: .2 },
};
/** The soles stand this high above the rider's own origin. */
const DECK = .145, smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const arc = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/** A deck on a single ski, for snow. */
function skate() {
  const k = new Painted(), tip = (u: number) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 7)));
  k.add(loft(1.36, (u) => .185 * tip(u) + .004, (u) => .017 * tip(u) + .002, (u) => DECK - .017 + .085 * Math.pow(Math.max(0, (Math.abs(u) - .66) / .34), 1.7)), (x, y) => (y < DECK - .018 && Math.abs(x) < .45 ? '#e8632a' : Math.abs(Math.abs(x) - .5) < .025 ? '#e8632a' : Math.abs(x) < .045 ? '#f4f1ea' : '#1c2b3f'));
  k.add(loft(1.24, (u) => .078 * tip(u) + .003, (u) => .012 * tip(u) + .002, (u) => .016 + .1 * Math.pow(Math.max(0, (Math.abs(u) - .72) / .28), 1.8)), (x) => (Math.abs(x) < .3 ? '#f4f1ea' : '#e8632a'), 0, 0, 0, [0, 0, 0], 'shine');
  for (const x of [-.36, .36]) { k.add(new T.CylinderGeometry(.045, .075, .08, 14), '#8d98a5', x, .07, 0, [0, 0, 0], 'shine'); k.add(new T.CylinderGeometry(.03, .03, .2, 12), '#e8b13a', x, .09, 0, [Math.PI / 2, 0, 0]); } return k.done();
}
/** A surfboard with a small outboard motor on its tail. Returns the board and the propeller. */
function surfer() {
  const k = new Painted(), W = (u: number) => .37 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, u * .5 + .5), 3.4)), .62) * (.74 + .26 * smooth(-1, -.35, u)) + .004;
  k.add(loft(2.35, W, (u) => .058 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 6))) + .003, (u) => DECK - .058 + .13 * Math.pow(Math.max(0, (u - .25) / .75), 2)), (x, y, z) => (y < DECK - .07 ? '#f4f1ea' : Math.abs(z) < .022 ? '#e8632a' : x > .62 && x < .74 ? '#e8632a' : x > .78 && x < .84 ? '#23b3c4' : '#f6f0e2'), 0, 0, 0, [0, 0, 0], 'shine');
  for (const [x, w] of [[.36, .3], [-.34, .34]]) for (let i = -1; i < 2; i++) k.add(new T.BoxGeometry(w, .012, .1), '#26313c', x, DECK + .002, i * .125);
  for (const z of [-.16, .16]) k.add(new T.ConeGeometry(.08, .2, 4), '#23b3c4', -.86, -.02, z, [Math.PI, Math.PI / 4, 0]);
  // the motor: a clamp, a rounded cowling, a leg into the water and a guard round the propeller
  k.add(new T.BoxGeometry(.12, .1, .2), '#4a5561', -1.1, DECK + .03, 0); k.add(new T.CapsuleGeometry(.105, .13, 8, 20), (_, y) => (y > .03 ? '#e8632a' : y > .005 ? '#f4f1ea' : '#26313c'), -1.2, .37, 0, [0, 0, .12], 'shine'); k.add(new T.TorusGeometry(.04, .012, 8, 16), '#26313c', -1.2, .56, 0, [Math.PI / 2, 0, 0]);
  k.add(new T.CylinderGeometry(.035, .04, .42, 12), '#4a5561', -1.23, .06, 0, [0, 0, .06]); k.add(new T.CapsuleGeometry(.045, .14, 6, 14), '#4a5561', -1.25, -.15, 0, [0, 0, Math.PI / 2]); k.add(new T.TorusGeometry(.13, .016, 8, 26), '#26313c', -1.36, -.15, 0, [0, Math.PI / 2, 0]); k.add(new T.SphereGeometry(.018, 10, 8), '#7dffc0', -1.09, .4, .06, [0, 0, 0], 'glow');
  const g = k.done(), p = new Painted(); for (let i = 0; i < 3; i++) { const b = new T.BoxGeometry(.012, .11, .05); b.translate(0, .06, 0); p.add(b, '#e8b13a', 0, 0, 0, [i * Math.PI * 2 / 3, .5, 0]); } const prop = p.done(); prop.position.set(-1.35, -.15, 0); g.add(prop); return { g, prop };
}

/** What a board leaves behind: a groove in the snow, or a wake that spreads and fades. */
class Wake {
  n = 190; o: T.Mesh; private a = new Float32Array(this.n * 8); private p = new Float32Array(this.n * 6); private i = 0; private last = new T.Vector3(1e9, 0, 0); private m: T.ShaderMaterial; private g = new T.BufferGeometry();
  constructor(private kind: Ride) {
    const n = this.n, ix: number[] = [], u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(i * 2, i * 2 + 1, j * 2, i * 2 + 1, j * 2 + 1, j * 2); u[i * 2] = -1; u[i * 2 + 1] = 1; } const g = this.g; g.setIndex(ix); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('a', new T.BufferAttribute(this.a, 4)); g.setAttribute('u', new T.BufferAttribute(u, 1));
    const wet = kind === 'water'; this.m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { t: { value: 0 } },
      vertexShader: `attribute vec4 a;attribute float u;uniform float t;varying float U;varying float A;varying float K;varying vec2 W;void main(){float age=t-a.z;U=u;A=age;K=a.w;vec3 q=position;q.xz+=a.xy*u*(${wet ? '.24+min(age,5.)*.4' : '.09'});W=q.xz;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
      fragmentShader: wet ? `varying float U;varying float A;varying float K;varying vec2 W;uniform float t;${NOISE}void main(){float e=abs(U),f=vn(W*4.+t*.5)*.5+vn(W*11.-t*.6)*.3+vn(W*27.)*.2;e+=(vn(W*2.3)-.5)*.3;float edge=smoothstep(.3,.8,e)*smoothstep(1.02,.82,e),mid=smoothstep(.7,.0,e)*exp(-A*.8);float k=(edge*.62*exp(-A*.5)+mid*.42)*smoothstep(0.,.18,A)*smoothstep(.42,.78,f+.16*exp(-A*2.))*K*smoothstep(5.,3.6,A);gl_FragColor=vec4(vec3(.86,.95,.94),clamp(k,0.,.62));}`
        : 'varying float U;varying float A;varying float K;varying vec2 W;void main(){float e=abs(U);float lip=smoothstep(.62,.82,e)*smoothstep(1.,.86,e),cut=smoothstep(.72,.5,e);float k=K*smoothstep(26.,14.,A);gl_FragColor=vec4(mix(vec3(.2,.3,.47),vec3(.95,.98,1.05),lip),(cut*.34+lip*.13)*k);}' });
    this.o = new T.Mesh(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 2;
  }
  private put(i: number, x: number, y: number, z: number, sx: number, sz: number, t: number, k: number) { for (let s = 0; s < 2; s++) { this.p.set([x, y, z], i * 6 + s * 3); this.a.set([sx, sz, t, k], i * 8 + s * 4); } }
  add(p: { x: number; y: number; z: number }, sx: number, sz: number, k: number, t: number, step: number) {
    const n = this.n, d = Math.hypot(p.x - this.last.x, p.z - this.last.z); if (d > 3) { for (let j = 0; j < 2; j++) { this.i = (this.i + 1) % n; this.put(this.i, p.x, p.y, p.z, sx, sz, t, 0); } this.last.set(p.x, p.y, p.z); } if (d > step) { this.i = (this.i + 1) % n; this.last.set(p.x, p.y, p.z); }
    this.put(this.i, p.x, p.y, p.z, sx, sz, t, k); this.put((this.i + 1) % n, p.x, p.y, p.z, sx, sz, t, 0); const e = (this.i + 2) % n; this.a[e * 8 + 3] = this.a[e * 8 + 7] = 0; this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true;
  }
  tick(t: number) { this.m.uniforms.t.value = t; }
  dispose() { this.o.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}

/**
 * A board to ride. On snow it is pushed along with a foot, keeps its speed, runs
 * down slopes and carves; on water a motor drives it and it rises onto the surface.
 */
export class Board {
  on = false; o: T.Group; private prop?: T.Object3D; private wake: Wake; private w = 0; private roll = 0; private pitch = 0; private n = new T.Vector3(0, 1, 0); private kick = -1; private rest = 0; private gas = 0; private spit = 0; private scrape = 0; private drone?: Drone; private hopped = 0; wide = 0; private lift = 0;
  constructor(private g: Game, public kind: Ride) { if (kind === 'snow') this.o = skate(); else { const s = surfer(); this.o = s.g; this.prop = s.prop; } this.wake = new Wake(kind); g.w.root.add(this.wake.o); }
  /** The height the board rides at. */
  base(x: number, z: number, y: number) { const f = this.g.w.floor(x, z, y); return this.kind === 'water' ? Math.max(f, -.03) : f; }
  /** Steps on or off. Left behind, the board stays where it is until it is called back. */
  mount(on: boolean, quiet = false) {
    if (on === this.on) return; const g = this.g, p = g.player, a = p.actor!; this.on = on; a.busy = 0; this.w = this.roll = this.pitch = 0; this.kick = -1; this.gas = 0;
    if (on) { a.root.add(this.o); this.o.position.set(0, 0, 0); this.o.quaternion.identity(); this.o.traverse((x) => x.layers.enable(1)); p.pos.y = quiet ? this.base(p.pos.x, p.pos.z, p.pos.y) : p.pos.y; a.play('Ride', quiet ? 0 : .2); this.drone = g.sound.drone(this.kind); if (!quiet) { p.vel.y = 2.2; p.air = true; } }
    else { const x = p.pos.x, z = p.pos.z, s = p.yaw; g.w.root.attach(this.o); this.o.position.set(x + Math.cos(s) * .75, this.base(x, z, p.pos.y), z - Math.sin(s) * .75); this.o.rotation.set(0, s - Math.PI / 2, 0); if (this.kind === 'snow') this.o.position.y = g.w.ground(this.o.position.x, this.o.position.z) + .01; this.drone?.stop(); this.drone = undefined; p.vel.multiplyScalar(.3); a.play('Idle', .25); }
    p.lean = p.tilt = 0; if (!quiet) { g.sound.hit(on ? 'jump' : this.kind === 'water' ? 'splash' : 'land', { k: .7 }); this.spray(8, 1); }
  }
  private spray(n: number, k: number, back = 0) { const p = this.g.player, s = Math.sin(p.yaw), c = Math.cos(p.yaw); this.g.puffs.burst({ x: p.pos.x - s * back, y: Math.max(p.pos.y, this.kind === 'water' ? 0 : -9) + .04, z: p.pos.z - c * back }, this.kind === 'snow' ? { n, color: '#f2f7ff', k: .5, up: .9 * k, size: .17, life: .75, spread: 1.5 * k, r: .2 } : { n, color: '#dff4f2', k: .42, up: 1.7 * k, size: .13, life: .55, spread: 1.2 * k, r: .14 }); }

  /** One step. `ask` is where the rider wants to go and how hard. */
  move(dt: number, ask: { l: number; dir: number; run: boolean; left?: number }) {
    const g = this.g, S = FEEL[this.kind], p = g.player, a = p.actor!, V = p.vel, w = g.w, snow = this.kind === 'snow', { l, dir, run, left } = ask, k = g.keys; let fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = V.x * fx + V.z * fz; const go = l > .1, diff = go ? arc(p.yaw, dir) : 0, back = go && Math.abs(diff) > 2.1 && f > 1.4;
    // fresh from the first screen the rider still faces the camera
    if (g.turnRound > 0) { g.turnRound = f > .3 ? 0 : g.turnRound - dt; if (!go) p.yaw += arc(p.yaw, g.view.yaw) * clamp(dt * 6); }
    // steering: a board turns more slowly the faster it runs, and swings round on the spot before it sets off
    const swing = go && f < 1.4 && Math.abs(diff) > .9;
    const rate = lerp(S.turn[0], S.turn[1], clamp(f / S.top)) * (p.air ? 1.25 : swing ? 1.7 : 1); this.w = lerp(this.w, go && !back ? clamp(diff * 4.5, -rate, rate) : 0, clamp(dt * 8)); p.yaw += this.w * dt; fx = Math.sin(p.yaw); fz = Math.cos(p.yaw); f = V.x * fx + V.z * fz; let s = V.x * fz - V.z * fx;
    if (!p.air) {
      const s2 = s * Math.exp(-S.grip * dt); f = Math.sqrt(Math.max(0, f * Math.abs(f) + (s * s - s2 * s2) * .75)); s = s2; let want = go ? Math.min(l, 1) * (run ? S.top : S.cruise) : 0; if (left !== undefined) want = Math.min(want, .9 + left * 1.15); if (back || swing) want = 0;
      if (snow) {
        const up = clamp((w.floor(p.pos.x + fx * .5, p.pos.z + fz * .5, p.pos.y) - w.floor(p.pos.x - fx * .5, p.pos.z - fz * .5, p.pos.y)), -.6, .6); f -= up * 5.6 * dt;
        this.rest -= dt; if (this.kick < 0 && go && !back && !swing && f < want - .35 && this.rest < 0) this.kick = .1; if (this.kick >= 0) { const was = this.kick; this.kick += dt * (1.15 + f * .06); if (this.kick > .24 && this.kick < .62) { f = Math.min(Math.max(f, want), f + (10 + Math.max(0, up) * 14) * dt); if (was <= .24) { g.sound.step('snow', true); this.spray(3, .6); } } if (this.kick >= 1) { this.kick = -1; this.rest = f > want * .8 ? .5 : 0; } } if (go && !back && !swing && f < 1.2) f += 1.6 * dt;
        f -= (S.drag + .006 * f * f) * dt; if (!go) f -= .9 * dt; if (go && f > want + .2 && left === undefined) f -= 1.1 * dt;
      } else { this.gas = lerp(this.gas, go && !back ? 1 : 0, clamp(dt * 5)); if (f < want) f += clamp((want - f) * 1.5, 0, 7.5) * this.gas * dt; else f -= (S.drag + f * .18) * dt; }
      if (left !== undefined && f > want) f -= 7 * dt; if (back) { f -= (snow ? 11 : 7) * dt; this.scrape = 1; } if (g.mode !== 'play') f *= Math.exp(-dt * 5); if (f < 0 || (!go && f < .35)) f = Math.max(0, f - dt); V.x = fx * f + fz * s; V.z = fz * f - fx * s;
    } else this.kick = -1;
    p.speed = Math.hypot(V.x, V.z); g.slide(dt); this.nose(fx, fz);
    // up and down
    const gy = this.base(p.pos.x, p.pos.z, p.pos.y), G = w.gravity; p.wish -= dt; p.coyote = p.air ? p.coyote - dt : .12; if (p.wish > 0 && p.coyote > 0 && g.mode === 'play') { V.y = S.hop + clamp(this.lift, 0, 3) * .7; p.air = true; p.wish = p.coyote = 0; this.hopped = 0; p.sv = 2.4; g.sound.hit('jump', { k: .8 }); this.spray(snow ? 8 : 12, 1); }
    if (p.air) { this.hopped += dt; V.y -= (V.y > 0 && k.has('Space') ? 10.5 : 15) * G * dt; p.pos.y += V.y * dt; if (p.pos.y <= gy) { const hit = -V.y; p.pos.y = gy; p.air = false; V.y = 0; p.sv = -Math.min(4, hit * .5); g.view.kick = Math.min(.14, hit * .016); g.sound.hit(snow ? 'land' : 'splash', { k: clamp(hit / 8, .15, .9) }); this.spray(Math.min(16, 4 + hit * 1.6), .7 + hit * .1); } } else if (snow && p.pos.y > gy + .4) { p.air = true; V.y = 0; this.hopped = 0; } else { const y = p.pos.y; p.pos.y = lerp(y, gy, clamp(dt * (snow ? 26 : 14))); this.lift = lerp(this.lift, (p.pos.y - y) / Math.max(dt, .001), clamp(dt * 10)); }
    p.sv += (-p.sq * 190 - p.sv * 17) * dt; p.sq = clamp(p.sq + p.sv * dt, -.2, .12);
    // lean, nose and what is underneath
    const T1 = g.clock, carve = clamp(-this.w * f * (snow ? .05 : .038), -.46, .46), plane = snow ? 0 : .2 * smooth(.6, 3.4, f) * (1 - .72 * smooth(4, 8, f)) + this.gas * .03; this.roll = lerp(this.roll, (p.air ? carve * .4 : carve) + (snow ? 0 : Math.sin(T1 * 1.7) * .03 / (1 + f * .3)), clamp(dt * 7)); this.pitch = lerp(this.pitch, p.air ? clamp(V.y * .075, -.22, .4) : plane + (snow ? 0 : Math.sin(T1 * 1.25 + 1) * .022 + Math.sin(T1 * 9) * .012 * clamp(f / 7)), clamp(dt * (p.air ? 9 : 6)));
    if (snow && !p.air) { const e = .4, x = p.pos.x, z = p.pos.z; N1.set(w.ground(x - e, z) - w.ground(x + e, z), e * 2, w.ground(x, z - e) - w.ground(x, z + e)).normalize(); this.n.lerp(N1, clamp(dt * 10)).normalize(); } else this.n.lerp(UP, clamp(dt * 2)).normalize();
    // the rider
    if (a.busy > 0) a.busy -= dt; const clip = p.air && this.hopped < .55 ? 'Ollie' : this.kick >= 0 ? 'Push' : f > (snow ? 6.4 : 8.6) ? 'Tuck' : !snow && f > 2.6 ? 'Surf' : 'Ride'; a.play(clip, clip === 'Push' ? .14 : .22, clip === 'Ollie'); const act = a.acts[a.cur]; if (act) { if (clip === 'Push') { act.timeScale = 0; act.time = Math.min(.999, this.kick) * act.getClip().duration; } else act.timeScale = 1; } a.mixer!.update(dt); this.pose();
    // the sound of it, spray and marks
    const cut = Math.min(1, Math.abs(this.w) * f * .09 + Math.abs(s) * .3 + (this.scrape = Math.max(0, this.scrape - dt * 4))); this.drone?.set(p.air ? 0 : clamp(f / S.top), snow ? cut : this.gas, dt); if (this.prop) this.prop.rotation.x += dt * (6 + 60 * Math.max(this.gas, f / S.top));
    if ((this.spit -= dt) < 0 && !p.air) { this.spit = .045; if (snow) { if (cut > .3 && f > 2) this.spray(cut > .7 ? 3 : 2, .5 + cut * .6, .45); } else if (f > 1.6) { this.spray(f > 6 ? 2 : 1, .45 + f * .06, 1.25); if (cut > .4) this.spray(1, .8, -.1); } }
    this.wake.add({ x: p.pos.x - fx * (snow ? .5 : 1.1), y: snow ? w.ground(p.pos.x - fx * .5, p.pos.z - fz * .5) + .015 : .035, z: p.pos.z - fz * (snow ? .5 : 1.1) }, fz, -fx, p.air ? 0 : snow ? smooth(.1, .6, f) : smooth(.6, 3, f), T1, snow ? .25 : .32);
    // the camera swings round behind and widens with speed
    const v = g.view; if (go && !back && f > 1.6 && !g.mouse.down && g.mode === 'play') v.yaw += arc(v.yaw, p.yaw) * clamp(dt * 1.25); this.wide = lerp(this.wide, g.reduce ? 0 : 9 * smooth(3, S.top, f), clamp(dt * 3));
  }
  /** Keeps the front of the board out of things the rider's own circle would clear. */
  private nose(fx: number, fz: number) { const g = this.g, p = g.player, r = this.kind === 'snow' ? .5 : .95; for (const k of [r, -r * .9]) { Q1.set(p.pos.x + fx * k, p.pos.y, p.pos.z + fz * k); const x = Q1.x, z = Q1.z; g.w.collide(Q1, .2); const dx = Q1.x - x, dz = Q1.z - z, d = Math.hypot(dx, dz); if (d < 1e-4) continue; const m = Math.min(d, .25) / d; p.pos.x += dx * m; p.pos.z += dz * m; const nx = dx / d, nz = dz / d, into = p.vel.x * nx + p.vel.z * nz; if (into < 0) { p.vel.x -= nx * into; p.vel.z -= nz * into; } } }
  /** Puts board and rider together on whatever is under them, leaning. */
  pose() {
    const p = this.g.player, r = p.actor!.root; r.position.copy(p.pos); F.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); F.addScaledVector(this.n, -F.dot(this.n)).normalize(); R.crossVectors(F, this.n); M.makeBasis(F, this.n, R); r.quaternion.setFromRotationMatrix(M).multiply(Q.setFromEuler(E.set(this.roll, 0, this.pitch, 'ZXY'))); r.scale.set(1 - p.sq * .4, 1 + p.sq, 1 - p.sq * .4);
  }
  /** The board on its own, rocking on the water, and the marks fading. */
  idle(t: number) { this.wake.tick(t); if (!this.on && this.kind === 'water') { this.o.position.y = -.03 + Math.sin(t * 1.3) * .02; this.o.rotation.z = Math.sin(t * 1.1) * .03; } }
  dispose() { this.drone?.stop(); this.wake.dispose(); this.o.removeFromParent(); this.o.traverse((x: any) => x.geometry?.dispose()); this.on = false; }
}
const UP = new T.Vector3(0, 1, 0), N1 = new T.Vector3(), Q1 = new T.Vector3(), F = new T.Vector3(), R = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();
