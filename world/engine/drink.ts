import * as T from 'three';
import type { Look } from './face';
import type { Game } from './game';
import { Painted } from './shapes';
import { clamp, lerp } from './kit';

export type Cup = 'mug' | 'glass' | 'tin';
const ease = (k: number) => { k = clamp(k); return k * k * (3 - 2 * k); };
const OFF = 34 / 30, SIP = 5, ON = 34 / 30, V = new T.Vector3(), P = new T.Vector3(), H = new T.Vector3(), Q = new T.Quaternion(), QH = new T.Quaternion(), S = new T.Vector3(), M = new T.Matrix4(), I = new T.Matrix4();

function cup(kind: Cup) {
  const k = new Painted(), body = { mug: '#e8632a', glass: '#b8662a', tin: '#eef2f4' }[kind], drink = { mug: '#2c1409', glass: '#7a3410', tin: '#7a3a14' }[kind], fin = kind === 'glass' ? 'shine' : kind === 'tin' ? 'shine' : 'soft', r = kind === 'glass' ? .078 : .092, h = kind === 'glass' ? .22 : .18;
  k.add(new T.LatheGeometry([[0, 0], [r * .86, 0], [r * .94, .012], [r, h], [r * .9, h], [r * .84, h * .78], [0, h * .78]].map(([x, y]) => new T.Vector2(x, y - h / 2)), 28), (_, y) => (kind === 'tin' && y > h / 2 - .02 ? '#2a62b8' : kind === 'glass' && y > h * .32 ? '#f3e3cd' : body), 0, 0, 0, [0, 0, 0], fin);
  k.add(new T.CircleGeometry(r * .86, 24), drink, 0, h * .29, 0, [-Math.PI / 2, 0, 0], 'shine'); if (kind !== 'glass') k.add(new T.TorusGeometry(.055, .016, 8, 20), kind === 'tin' ? '#2a62b8' : body, -r - .02, 0, 0, [0, 0, 0], fin); return k.done();
}

/**
 * Having a drink. Both hands lift the helmet off and tuck it under an arm, a cup
 * comes up for a few sips, and the helmet goes back on where it was.
 */
export class Drink {
  t = 0; private part = 0; private helmet?: T.Object3D; private head!: T.Object3D; private cup: T.Object3D; private p0 = new T.Vector3(); private q0 = new T.Quaternion(); private s0 = new T.Vector3(1, 1, 1); private yaw: number; private steam = 0; private sips = 0; private low = 0; private ends!: () => void; over = new Promise<void>((f) => (this.ends = f));
  constructor(private g: Game, kind: Cup, from?: { x: number; z: number }) {
    const p = g.player, a = p.actor!; this.head = a.bones.Head; this.yaw = from ? Math.atan2(p.pos.x - from.x, p.pos.z - from.z) : p.yaw; this.cup = cup(kind); this.cup.visible = false; a.root.add(this.cup);
    if (a.helmet) { this.helmet = a.helmet; this.p0.copy(a.helmet.position); this.q0.copy(a.helmet.quaternion); this.s0.copy(a.helmet.scale); a.root.add(a.helmet); } a.busy = 0; a.play('HelmetOff', .2, true); g.sound.hit('lever', { k: .5, rate: 1.5 });
  }
  /** What the mouth does meanwhile, and how far the eyes are closed. */
  get face(): [Look | null, number] { if (this.part !== 1) return ['calm', 0]; const k = this.t / SIP; return this.low > .45 ? ['oo', .7] : k > .86 ? ['ah', .75] : k > .45 ? ['joy', .3] : [null, 0]; }
  /** Straight to putting the helmet back on. */
  hurry() { if (this.part === 1 && this.t < SIP - .5) { this.next(); } }
  private next() { const a = this.g.player.actor!; this.part++; this.t = 0; if (this.part === 1) { a.play('Drink', .15, true); this.g.sound.hit('dishes', { k: .5 }); } if (this.part === 2) { a.play('HelmetOn', .15, true); this.g.sound.hit('dishes', { k: .3, rate: .8 }); } }
  update(dt: number) {
    const g = this.g, p = g.player, a = p.actor!, R = a.root; this.t += dt; let d = (this.yaw - p.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; p.yaw += d * clamp(dt * 7); a.animate(dt); g.pose(); R.updateMatrixWorld(true); I.copy(R.matrixWorld).invert();
    if (this.part === 0 && this.t >= OFF || this.part === 1 && this.t >= SIP) this.next(); else if (this.part === 2 && this.t >= ON) return this.finish();
    if (this.helmet) this.carry(this.part === 0 ? this.t / OFF : this.part === 1 ? 1 : 1 - this.t / ON); this.pour(dt);
  }
  /** The helmet's way from the head (0) up, over and down under the left arm (1). */
  private carry(k: number) {
    const h = this.helmet!, R = this.g.player.actor!.root, up = ease((k - .3) / .26), side = ease((k - .56) / .42); M.compose(this.p0, this.q0, this.s0).premultiply(this.head.matrixWorld).premultiply(I).decompose(H, QH, S);
    this.g.player.actor!.bones.handslotl.getWorldPosition(P).applyMatrix4(I); P.add(V.set(-.03, -.02, .2)); h.position.copy(H); h.position.y += up * .56; h.position.z += up * .05; h.position.lerp(P, side); h.position.x += Math.sin(side * Math.PI) * .3; h.position.z += Math.sin(side * Math.PI) * .22;
    h.quaternion.copy(QH).slerp(Q.setFromEuler(E.set(-.25, .5, -.3)), side); h.scale.copy(S).multiplyScalar(lerp(1, .74, side)); void R;
  }
  /** The cup sits in the right hand, tips when it is drunk from and steams while it waits. */
  private pour(dt: number) {
    const c = this.cup, a = this.g.player.actor!, k = this.part === 1 ? this.t / SIP : this.part ? 1 : 0, on = this.part === 1 ? Math.min(ease((k - .03) / .05), 1 - ease((k - .95) / .05)) : 0; c.visible = on > .01; if (!c.visible) return;
    const up = Math.max(ease((k - .16) / .1) * (1 - ease((k - .42) / .08)), ease((k - .56) / .09) * (1 - ease((k - .8) / .08))); a.bones.handslotr.getWorldPosition(P).applyMatrix4(I); c.position.copy(P).add(V.set(0, .05, .07)); c.rotation.set(-up * (.55 + k * .55), 0, 0); c.scale.setScalar(on * 1.15);
    if (up > .9 && this.low <= .9) { this.sips++; this.g.sound.sip(); setTimeout(() => this.part === 1 && this.g.sound.sip(), 620); } this.low = up; if (k > .86 && this.sips < 9) { this.sips = 9; this.g.sound.say('Ahh.', { f: 150, size: 1, rate: .55 }); }
    if ((this.steam -= dt) < 0 && up < .5) { this.steam = .11; c.getWorldPosition(P).y += .12; this.g.puffs.burst(P, { n: 1, color: '#ffffff', k: .13, size: .07, spread: .05, up: .42, life: 1.1, r: .02 }); }
  }
  private finish() { const a = this.g.player.actor!; if (this.helmet) { this.head.add(this.helmet); this.helmet.position.copy(this.p0); this.helmet.quaternion.copy(this.q0); this.helmet.scale.copy(this.s0); } this.cup.removeFromParent(); this.cup.traverse((o: any) => o.geometry?.dispose()); a.play('Idle', .3); this.g.sound.hit('lever', { k: .5, rate: 1.2 }); this.ends(); this.g.drinking = undefined; if (this.g.mode === 'drink') this.g.mode = 'play'; }
}
const E = new T.Euler();
