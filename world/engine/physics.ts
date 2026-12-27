import * as T from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { World } from './world';

export type Shape = { box: [number, number, number] } | { ball: number } | { cyl: [number, number] };
export interface Toy { o: T.Object3D; s: Shape; mass: number; bounce: number; sound: string; float?: number; b?: RAPIER.RigidBody; home: T.Vector3; q: T.Quaternion; v: number; r: number }
let lib: Promise<typeof RAPIER> | null = null;
const V = new T.Vector3();

/**
 * Loose things. A rigid-body engine moves them; walls and the lie of the land
 * come from the same shapes the visitor walks on, and the visitor is a moving
 * post that shoves whatever is in the way.
 */
export class Physics {
  toys: Toy[] = []; w?: RAPIER.World; private R!: typeof RAPIER; private me?: RAPIER.RigidBody; private acc = 0; private from = new T.Vector3();
  constructor(private owner: World) {}
  add(o: T.Object3D, s: Shape, { mass = 1, bounce = .25, sound = 'crate', float }: { mass?: number; bounce?: number; sound?: string; float?: number }) { this.toys.push({ o, s, mass, bounce, sound, float, home: o.position.clone(), q: o.quaternion.clone(), v: 0, r: 'ball' in s ? s.ball : 'box' in s ? Math.max(...s.box) / 2 : Math.max(...s.cyl) }); }
  async start() {
    if (!this.toys.length) return; lib ??= import('@dimforge/rapier3d-compat').then(async (m) => { await m.init(); return m as unknown as typeof RAPIER; }); let R: typeof RAPIER; try { R = this.R = await lib; } catch { return; }
    const w = (this.w = new R.World({ x: 0, y: -12, z: 0 })), W = this.owner; w.timestep = 1 / 60;
    // the land around the toys, sampled into a height field
    const b = new T.Box3(); this.toys.forEach((t) => b.expandByPoint(t.home)); b.expandByScalar(24); const n = 72, sx = b.max.x - b.min.x, sz = b.max.z - b.min.z, h = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) h[i * (n + 1) + j] = W.ground(b.min.x + sx * i / n, b.min.z + sz * j / n);
    w.createCollider(R.ColliderDesc.heightfield(n, n, h, { x: sx, y: 1, z: sz }).setTranslation((b.min.x + b.max.x) / 2, 0, (b.min.z + b.max.z) / 2).setFriction(.8));
    for (const c of W.cols) { const y = W.ground(c.x, c.z), H = Math.min(c.h ?? 8, y + 8) - y; if (H < .05 || c.x < b.min.x || c.x > b.max.x || c.z < b.min.z || c.z > b.max.z) continue; const d = 'r' in c ? R.ColliderDesc.cylinder(H / 2, c.r) : R.ColliderDesc.cuboid(c.w / 2, H / 2, c.d / 2); if (!('r' in c)) { const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), c.ry ?? 0); d.setRotation(q); } w.createCollider(d.setTranslation(c.x, y + H / 2, c.z).setFriction(.7)); }
    this.me = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0)); w.createCollider(R.ColliderDesc.capsule(.55, .33).setFriction(.2), this.me);
    for (const t of this.toys) { const p = t.home, d = 'ball' in t.s ? R.ColliderDesc.ball(t.s.ball) : 'box' in t.s ? R.ColliderDesc.cuboid(t.s.box[0] / 2, t.s.box[1] / 2, t.s.box[2] / 2) : R.ColliderDesc.cylinder(t.s.cyl[1] / 2, t.s.cyl[0]); t.b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(t.q).setLinearDamping('ball' in t.s ? .25 : .12).setAngularDamping('ball' in t.s ? .5 : .3).setCanSleep(true).setCcdEnabled(true)); w.createCollider(d.setMass(t.mass).setRestitution(t.bounce).setFriction('ball' in t.s ? .9 : .6), t.b); }
  }
  step(dt: number, me: T.Vector3) {
    const w = this.w; if (!w || !this.me) return; w.gravity.y = -12 * this.owner.gravity; this.acc = Math.min(this.acc + dt, .1); const S = this.owner.g.sound;
    while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this.me.setNextKinematicTranslation({ x: me.x, y: me.y + .9, z: me.z }); w.step(); }
    for (const t of this.toys) {
      const b = t.b!; if (b.isSleeping()) continue; const p = b.translation(), l = b.linvel(); if (t.float !== undefined) { const d = t.float - p.y; if (d > 0) { b.applyImpulse({ x: 0, y: t.mass * Math.min(d * 2, 1) * 40 * dt, z: 0 }, true); b.setLinvel({ x: l.x * (1 - dt * 1.2), y: l.y * (1 - dt * 3), z: l.z * (1 - dt * 1.2) }, true); } }
      const v = Math.hypot(l.x, l.y, l.z), hit = t.v - v; if (hit > 1 && S.on) S.hit(t.sound, { k: Math.min(1, hit / 6), at: p, wait: .07, vary: .12 }); t.v = v;
      if (p.y < this.owner.ground(p.x, p.z) - 6 || V.set(p.x, p.y, p.z).distanceTo(t.home) > 60) { b.setTranslation(t.home, true); b.setRotation(t.q, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); }
      t.o.position.set(p.x, p.y, p.z); t.o.quaternion.copy(b.rotation() as T.Quaternion);
    }
  }
  /** Sends whatever is near `p` flying, as a kick, a click or a spell does. */
  push(p: T.Vector3, dir: T.Vector3, k: number, r = 1.2) { let n = 0; for (const t of this.toys) { if (!t.b) continue; const c = t.b.translation(), d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - t.r; if (d > r) continue; const f = k * t.mass * (1 - Math.max(0, d) / r * .6); t.b.applyImpulse({ x: dir.x * f, y: dir.y * f, z: dir.z * f }, true); t.b.applyTorqueImpulse({ x: dir.z * f * .05, y: (Math.random() - .5) * f * .05, z: -dir.x * f * .05 }, true); n++; } return n; }
  /** Sets one thing down somewhere, at rest. */
  put(o: T.Object3D, x: number, y: number, z: number) { const t = this.toys.find((q) => q.o === o); if (t?.b) { t.b.setTranslation({ x, y, z }, true); t.b.setLinvel({ x: 0, y: 0, z: 0 }, true); t.b.setAngvel({ x: 0, y: 0, z: 0 }, true); } else o.position.set(x, y, z); }
  dispose() { this.w?.free(); this.w = undefined; this.toys = []; void this.from; }
}
