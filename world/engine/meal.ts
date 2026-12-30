import * as T from 'three';
import type { Look } from './face';
import type { Game } from './game';
import { eased, LONG, serve, type Dish, type Served } from './food';
import { clamp, lerp } from './kit';

/** Seconds: the latch at the collar, a drink, a meal, and how long the helmet is on its way. */
const LATCH = 40 / 30, SIP = 5, EAT = 170 / 30, FLY = 1.7;
/** When the three bites come, as in the recording of the move. */
const BITES = [.13, .36, .59];
const P = new T.Vector3(), H = new T.Vector3(), L = new T.Vector3(), R = new T.Vector3(), W = new T.Vector3(), MO = new T.Vector3(), D = new T.Vector3(), Q = new T.Quaternion(), QH = new T.Quaternion(), S = new T.Vector3(), M = new T.Matrix4(), I = new T.Matrix4(), E = new T.Euler(), AHEAD = new T.Vector3(0, 0, 1);

/**
 * Having something to eat or drink. The visitor steps clear of the stall and undoes
 * the latch at the collar. The helmet lifts itself off, hovers next to them while they
 * have what they came for, and comes back down at the end. No hand ever touches it.
 */
export class Meal {
  private t = 0; private part = -1; private fly = 0; private leave = false; private helmet?: T.Object3D; private head: T.Object3D; private p0 = new T.Vector3(); private q0 = new T.Quaternion(); private s0 = new T.Vector3(1, 1, 1); private yaw: number; private spot = new T.Vector3(); private f: Served; private steam = 0; private done = 0; private low = 0; private said = false; private ends!: () => void; over = new Promise<void>((f) => (this.ends = f));
  /** Which side the helmet waits on: 1 is the left, 0 is overhead where there is no room beside. */ side = 1;
  constructor(private g: Game, dish: Dish, from?: { x: number; z: number }) {
    const p = g.player, a = p.actor!, w = g.w; this.head = a.bones.Head; this.yaw = from ? Math.atan2(p.pos.x - from.x, p.pos.z - from.z) : p.yaw; this.f = serve(dish); this.f.o.visible = false; a.root.add(this.f.o); if (this.f.tool) { this.f.tool.visible = false; a.root.add(this.f.tool); } this.helmet = a.helmet; a.busy = 0;
    this.spot.copy(p.pos); for (let i = 0; i < 4; i++) w.collide(this.spot, .82, 1.5); if (Math.abs(w.floor(this.spot.x, this.spot.z, p.pos.y) - p.pos.y) > .3) this.spot.copy(p.pos);
    const free = (s: number) => { P.set(this.spot.x + Math.cos(this.yaw) * s * .95, p.pos.y, this.spot.z - Math.sin(this.yaw) * s * .95); H.copy(P); w.collide(P, .42, 1.6); return Math.hypot(P.x - H.x, P.z - H.z) < .03 && !w.actors.some((q) => Math.hypot(q.root.position.x - H.x, q.root.position.z - H.z) < .8); }; this.side = free(1) ? 1 : free(-1) ? -1 : 0;
  }
  private get long() { return this.f.way === 'Drink' ? SIP : EAT; }
  /** What the mouth does meanwhile, and how far the eyes are closed. */
  get face(): [Look | null, number] {
    if (this.part !== 1) return ['calm', 0]; const k = this.t / this.long; if (this.f.way === 'Drink') return this.low > .45 ? ['oo', .7] : k > .86 ? ['ah', .75] : k > .45 ? ['joy', .3] : [null, 0];
    if (k > .82) return ['joy', .35]; const b = BITES.findLast((q) => k > q) ?? -1, s = k - b; if (b < 0) return [null, 0]; return s < .065 ? [s > .02 ? 'ah' : null, 0] : s < .2 ? [Math.sin(this.t * 17) > 0 ? 'oo' : 'calm', .25] : ['joy', .15];
  }
  /** Finishes early: whatever is left goes, and the helmet comes back. */
  hurry() { if (this.part === 1 && !this.leave) this.leave = true; }
  private next() {
    const g = this.g, a = g.player.actor!; this.part++; this.t = 0;
    if (this.part === 0) { if (this.helmet) { const h = this.helmet; this.p0.copy(h.position); this.q0.copy(h.quaternion); this.s0.copy(h.scale); a.root.add(h); } a.play('HelmetOff', .2, true); g.sound.hit('lever', { k: .5, rate: 1.5 }); }
    if (this.part === 1) { a.play(this.f.way, .2, true); g.sound.hit(this.f.way === 'Eat' ? 'paper' : 'dishes', { k: .5 }); }
    if (this.part === 2) a.play('HelmetOn', .25, true);
  }
  update(dt: number) {
    const g = this.g, p = g.player, a = p.actor!, o = a.root; this.t += dt; let d = (this.yaw - p.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; p.yaw += d * clamp(dt * 7);
    if (this.part < 0) { // a step or two out into the open first
      const x = this.spot.x - p.pos.x, z = this.spot.z - p.pos.z, l = Math.hypot(x, z), s = Math.min(l, dt * 1.35); if (l > .02 && this.t < 1.2) { p.pos.x += x / l * s; p.pos.z += z / l * s; p.pos.y = lerp(p.pos.y, g.w.floor(p.pos.x, p.pos.z, p.pos.y), clamp(dt * 12)); a.play('Walk', .15); } else if (Math.abs(d) < .25 || this.t > 1.2) this.next(); }
    else if (this.part === 0 && this.t >= LATCH) this.next(); else if (this.part === 1 && (this.t > this.long - .5 || this.leave)) { this.leave = true; if (this.fly < .56 || !this.helmet) this.next(); } else if (this.part === 2 && this.t >= LATCH) return this.finish();
    a.animate(dt); g.pose(); o.updateMatrixWorld(true); I.copy(o.matrixWorld).invert(); if (this.helmet && this.part >= 0) this.carry(dt); this.head.getWorldPosition(MO).applyMatrix4(I); this.head.getWorldQuaternion(Q).premultiply(QH.setFromRotationMatrix(I)); MO.add(D.set(0, .165, .4).applyQuaternion(Q)); this.hold(dt);
  }
  /** The helmet's way from the head (0): straight up until it is clear of the hair, then over to where it waits (1). */
  private carry(dt: number) {
    const h = this.helmet!, was = this.fly, out = !this.leave; if (out ? this.part > 0 || this.t > .5 : true) this.fly = clamp(this.fly + (out ? dt : -dt) / FLY); const k = this.fly, up = eased(k / .42), by = eased((k - .35) / .35), down = eased((k - .66) / .34), s = this.side, t = this.g.clock; M.compose(this.p0, this.q0, this.s0).premultiply(this.head.matrixWorld).premultiply(I).decompose(H, QH, S);
    if (!was && k || was && !k) { this.g.sound.hit(k ? 'air' : 'lever', { k: k ? .22 : .5, rate: k ? 1.6 : 1.2 }); for (const x of [-.3, .3]) this.g.puffs.burst(P.set(x, .86, .2).applyMatrix4(this.g.player.actor!.root.matrixWorld), { n: 4, color: '#ffffff', k: .3, size: .12, spread: .5, up: .12, life: .6, r: .04 }); }
    h.position.copy(H); h.position.y += up * .92; P.set(s * .98, s ? .92 : 1.98, s ? -.12 : -.05).add(D.set(0, Math.sin(t * 2.1) * .03, 0)); const y = h.position.y; h.position.lerp(P, by); h.position.y = lerp(y + Math.sin(by * Math.PI) * .06, P.y, s ? down : by); h.quaternion.copy(QH).slerp(Q.setFromEuler(E.set(Math.sin(t * 1.3) * .05, s * -.3, Math.sin(t * 1.7) * .05 - s * .08)), Math.max(up * .6, by)); h.scale.copy(S).multiplyScalar(lerp(1, .8, by));
    if (k > .1 && Math.random() < dt * 9) this.g.puffs.burst(P.copy(h.position).setY(h.position.y + .02).applyMatrix4(this.g.player.actor!.root.matrixWorld), { n: 1, color: '#bfe6ff', k: .22, size: .09, spread: .12, up: -.5, life: .5, r: .12 });
  }
  /** What is eaten, between the hands and the mouth. */
  private hold(dt: number) {
    const f = this.f, a = this.g.player.actor!, k = this.part === 1 ? this.t / this.long : 0, end = f.way === 'Drink' ? .93 : f.way === 'Eat' ? .72 : .86, on = this.part === 1 && !(this.leave && k < end - .02) ? Math.min(eased((k - .035) / .05), 1 - eased((k - end) / .05)) : 0; f.o.visible = on > .01 && !(f.way === 'Eat' && this.done > 2); if (f.tool) f.tool.visible = f.o.visible; if (!f.o.visible) return;
    a.bones.handslotl.getWorldPosition(L).applyMatrix4(I); a.bones.handslotr.getWorldPosition(R).applyMatrix4(I); P.addVectors(L, R).multiplyScalar(.5); f.o.scale.setScalar(on); const w = a.root.matrixWorld;
    if (f.way === 'Drink') {
      const up = Math.max(eased((k - .16) / .1) * (1 - eased((k - .42) / .08)), eased((k - .56) / .09) * (1 - eased((k - .8) / .08))); f.o.rotation.set(-up * f.tip! * (.7 + k * .4), 0, 0); P.y += .07; P.z += .05; f.o.position.copy(P).lerp(D.copy(f.lip!).applyEuler(f.o.rotation).negate().add(MO), up);
      if (up > .9 && this.low <= .9) { this.done++; this.g.sound.sip(); setTimeout(() => this.part === 1 && this.g.sound.sip(), 620); } this.low = up; if (k > .86) this.happy('Ahh.');
      if (f.hot) this.puff(dt, up); return;
    }
    const up = Math.max(...BITES.map((b, i) => (i < this.done && f.way === 'Eat' && i > 1 ? 0 : eased((k - b) / .06) * (1 - eased((k - b - .09) / .06))))), n = BITES.filter((b) => k > b + (f.way === 'Eat' ? .075 : .085)).length;
    if (n > this.done) { this.done = n; this.g.sound.bite(f.way === 'Eat'); for (const s of [330, 620, 900]) setTimeout(() => this.part === 1 && this.g.sound.bite(false, .4), s); this.g.puffs.burst(W.copy(MO).applyMatrix4(w), { n: f.way === 'Eat' ? 9 : 3, color: f.crumb, k: 1, size: .03, spread: .55, up: .35, life: .6, r: .03, fall: true }); f.left?.forEach((q, i) => (q.visible = i === n)); } if (k > .84) this.happy('Mmm!');
    if (f.way === 'Eat') { const near = [1, .5, -.12][Math.min(2, this.done)] * f.r!; P.y += .06; P.z += .07; D.set(MO.x, MO.y - .04, MO.z + near - (k % 1 ? .03 : 0)); f.o.position.copy(P).lerp(D, up); f.o.rotation.set(.28 * (1 - up) + .06 * up, 0, 0); return; }
    // a dish in the left hand; the right one goes between it and the mouth
    f.o.position.copy(L).add(D.set(-.01, .125, .075)); f.o.rotation.set(.1, .15, .06); f.rest!.position.y = -f.low! * this.done / 3; const dig = Math.max(...BITES.map((b) => Math.sin(clamp((k - b + .08) / .08) * Math.PI))), T0 = f.tool!, at = W.copy(f.o.position).add(D.set(-.015, .1 - dig * .055 - f.low! * this.done / 3, 0)); at.lerp(D.set(MO.x, MO.y - .02, MO.z + .012), up); D.subVectors(at, R).normalize(); T0.quaternion.setFromUnitVectors(AHEAD, D); T0.position.copy(at).addScaledVector(D, -LONG); T0.scale.setScalar(on);
    f.bit!.visible = BITES.some((b, i) => k > b - .04 && i >= this.done); if (f.hot) this.puff(dt, up);
  }
  private happy(s: string) { if (this.said) return; this.said = true; this.g.sound.say(s, { f: 150, size: 1, rate: .55 }); }
  private puff(dt: number, up: number) { if ((this.steam -= dt) > 0 || up > .5) return; this.steam = .11; this.f.o.getWorldPosition(P).y += .12; this.g.puffs.burst(P, { n: 1, color: '#ffffff', k: .13, size: .07, spread: .05, up: .42, life: 1.1, r: .02 }); }
  private finish() {
    const a = this.g.player.actor!, h = this.helmet; if (h) { this.head.add(h); h.position.copy(this.p0); h.quaternion.copy(this.q0); h.scale.copy(this.s0); } for (const o of [this.f.o, this.f.tool]) { o?.removeFromParent(); o?.traverse((x: any) => x.geometry?.dispose()); }
    a.play('Idle', .3); this.ends(); this.g.meal = undefined; if (this.g.mode === 'drink') this.g.mode = 'play';
  }
}
