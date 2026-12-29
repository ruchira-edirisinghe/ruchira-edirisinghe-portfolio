import * as T from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { World } from './world';

export type Shape = { box: [number, number, number] } | { ball: number } | { cyl: [number, number] };
export interface Toy { o: T.Object3D; s: Shape; mass: number; bounce: number; sound: string; float?: number; b?: RAPIER.RigidBody; home: T.Vector3; q: T.Quaternion; v: number; r: number; /** Where it was one step ago, so that it moves smoothly between steps. */ p0: T.Vector3; q0: T.Quaternion; still: boolean; low: number }
let lib: Promise<typeof RAPIER> | null = null;
const V = new T.Vector3(), Q = new T.Quaternion(), H = 1 / 90, ZERO = { x: 0, y: 0, z: 0 }, EDGE = 1.6;
/** Somebody or something that moves by itself and that loose things bounce off. */
interface Post { p: () => T.Vector3; b: RAPIER.RigidBody; y: number; on: () => boolean }

/**
 * Loose things. A rigid-body engine moves them; walls and the lie of the land
 * come from the same shapes the visitor walks on. The visitor, the people, the
 * animals and the vehicles are moving posts that shove whatever is in the way.
 */
export class Physics {
  toys: Toy[] = []; w?: RAPIER.World; private R!: typeof RAPIER; private me?: RAPIER.RigidBody; private mine?: RAPIER.Collider; private acc = 0; private posts: Post[] = []; private known = new Set<object>(); private held: { t: Toy; at: T.Vector3 } | null = null; private kicked = new WeakMap<Toy, number>(); private time = 0;
  constructor(private owner: World) {}
  add(o: T.Object3D, s: Shape, { mass = 1, bounce = .25, sound = 'crate', float }: { mass?: number; bounce?: number; sound?: string; float?: number }) { this.toys.push({ o, s, mass, bounce, sound, float, home: o.position.clone(), q: o.quaternion.clone(), p0: o.position.clone(), q0: o.quaternion.clone(), still: false, low: 'ball' in s ? s.ball : 'box' in s ? s.box[1] / 2 : s.cyl[1] / 2, v: 0, r: 'ball' in s ? s.ball : 'box' in s ? Math.max(...s.box) / 2 : Math.max(...s.cyl) }); }
  async start() {
    if (!this.toys.length) return; lib ??= import('@dimforge/rapier3d-compat').then(async (m) => { await m.init(); return m as unknown as typeof RAPIER; }); let R: typeof RAPIER; try { R = this.R = await lib; } catch { return; }
    const w = (this.w = new R.World({ x: 0, y: -12, z: 0 })), W = this.owner; w.timestep = H; w.integrationParameters.numSolverIterations = 6;
    // the land around the toys, sampled finely enough to follow every kerb and slope
    const b = new T.Box3(); this.toys.forEach((t) => b.expandByPoint(t.home)); b.expandByScalar(26); const sx = b.max.x - b.min.x, sz = b.max.z - b.min.z, cut = (l: number) => Math.min(150, Math.max(48, Math.ceil(l / .8))), nx = cut(sx), nz = cut(sz), h = new Float32Array((nx + 1) * (nz + 1)); for (let i = 0; i <= nx; i++) { for (let j = 0; j <= nz; j++) h[i * (nz + 1) + j] = W.ground(b.min.x + sx * i / nx, b.min.z + sz * j / nz); if (i % 12 === 0) await W.rest(); }
    w.createCollider(R.ColliderDesc.heightfield(nz, nx, h, { x: sx, y: 1, z: sz }).setTranslation((b.min.x + b.max.x) / 2, 0, (b.min.z + b.max.z) / 2).setFriction(.8).setRestitution(.35));
    for (const c of W.cols) { const y = W.ground(c.x, c.z), D = Math.min(c.h ?? 8, y + 8) - y; if (D < .05 || c.x < b.min.x || c.x > b.max.x || c.z < b.min.z || c.z > b.max.z) continue; const d = 'r' in c ? R.ColliderDesc.cylinder(D / 2, c.r) : R.ColliderDesc.cuboid(c.w / 2, D / 2, c.d / 2); if (!('r' in c)) d.setRotation(Q.setFromAxisAngle(V.set(0, 1, 0), c.ry ?? 0)); w.createCollider(d.setTranslation(c.x, y + D / 2, c.z).setFriction(.6).setRestitution(.3)); }
    for (const r of W.ramps) { const s = Math.sin(r.ry), c = Math.cos(r.ry), P: number[] = []; for (let i = 0; i <= 8; i++) for (const l of [-r.w / 2, r.w / 2]) { const d = r.L * i / 8, x = r.x + s * d + c * l, z = r.z + c * d - s * l; P.push(x, r.y - .1, z, x, r.y + r.h(d), z); } const d = R.ColliderDesc.convexHull(new Float32Array(P)); if (d) w.createCollider(d.setFriction(.7).setRestitution(.3)); }
    for (const r of W.rails) { const l = r.a.distanceTo(r.b); w.createCollider(R.ColliderDesc.capsule(l / 2, r.r).setRotation(Q.setFromUnitVectors(V.set(0, 1, 0), r.b.clone().sub(r.a).divideScalar(l))).setTranslation((r.a.x + r.b.x) / 2, (r.a.y + r.b.y) / 2 - r.r, (r.a.z + r.b.z) / 2).setFriction(.4).setRestitution(.3)); }
    this.me = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0)); this.mine = w.createCollider(R.ColliderDesc.capsule(.52, .36).setFriction(.3).setRestitution(.2), this.me);
    for (const t of this.toys) { const p = t.home, ball = 'ball' in t.s, d = 'ball' in t.s ? R.ColliderDesc.ball(t.s.ball) : 'box' in t.s ? R.ColliderDesc.roundCuboid(t.s.box[0] / 2 - .015, t.s.box[1] / 2 - .015, t.s.box[2] / 2 - .015, .015) : R.ColliderDesc.cylinder(t.s.cyl[1] / 2, t.s.cyl[0]); t.b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(t.q).setLinearDamping(ball ? .12 : .06).setAngularDamping(ball ? .55 : .25).setCanSleep(true).setCcdEnabled(true)); w.createCollider(d.setMass(t.mass).setRestitution(t.bounce).setFriction(ball ? .85 : .55), t.b); }
  }
  /** Gives everybody who has arrived since the last look a body of their own. */
  private meet() {
    const W = this.owner, w = this.w!, R = this.R, put = (k: object, p: () => T.Vector3, d: RAPIER.ColliderDesc, y: number, on: () => boolean) => { this.known.add(k); const b = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0)); w.createCollider(d.setFriction(.4).setRestitution(.25), b); this.posts.push({ p, b, y, on }); };
    for (const a of W.actors) { if (!a.ready || !a.r || a.s.bob || this.known.has(a)) continue; const tall = Math.max(a.human ? 1.6 : a.size.y, a.r * 2 + .05); put(a, () => a.root.position, R.ColliderDesc.capsule(tall / 2 - a.r, a.r * .8), tall / 2, () => a.root.visible); }
    for (const c of W.bodies) if (!this.known.has(c)) put(c, () => c.p, c.half ? R.ColliderDesc.cuboid(c.r * .9, (c.h ?? 2) / 2, c.half + c.r) : R.ColliderDesc.cylinder((c.h ?? 2) / 2, c.r * .9), (c.h ?? 2) / 2, () => true);
  }
  step(dt: number, me: T.Vector3) {
    const w = this.w; if (!w || !this.me) return; const W = this.owner, S = W.g.sound; w.gravity.y = -12 * W.gravity; this.time += dt; if (this.posts.length < W.actors.length + W.bodies.length && Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) this.meet();
    this.acc = Math.min(this.acc + dt, .06); while (this.acc >= H) {
      this.acc -= H; for (const t of this.toys) { const b = t.b!; if (b.isSleeping()) continue; t.p0.copy(b.translation() as T.Vector3); t.q0.copy(b.rotation() as T.Quaternion); this.drift(t, b); }
      this.me.setNextKinematicTranslation({ x: me.x, y: me.y + .9, z: me.z }); for (const p of this.posts) { const c = p.p(), on = p.on(); p.b.setNextKinematicTranslation({ x: c.x, y: on ? c.y + p.y : -60, z: c.z }); } if (this.held) this.carry(); w.step();
    }
    const k = this.acc / H; for (const t of this.toys) {
      const b = t.b!, p = b.translation(); if (b.isSleeping()) { if (!t.still) { t.still = true; t.o.position.copy(p as T.Vector3); t.o.quaternion.copy(b.rotation() as T.Quaternion); t.v = 0; } continue; } t.still = false; const l = b.linvel(), v = Math.hypot(l.x, l.y, l.z), hit = t.v - v;
      if (hit > .7 && S.on && this.held?.t !== t) S.hit(t.sound, { k: Math.min(1, hit / 6), at: p, wait: .06, vary: .14, rate: 1.12 - Math.min(.3, t.mass * .04) }); t.v = v;
      if (p.y < W.ground(p.x, p.z) - 5 || V.copy(p as T.Vector3).distanceTo(t.home) > 60) this.back(t);
      t.o.position.lerpVectors(t.p0, V.copy(p as T.Vector3), k); t.o.quaternion.slerpQuaternions(t.q0, Q.copy(b.rotation() as T.Quaternion), k);
    }
  }
  /** What the air and the water do to something, step by step. */
  private drift(t: Toy, b: RAPIER.RigidBody) {
    const c = b.translation(), l = b.linvel(), v = Math.hypot(l.x, l.y, l.z), y = c.y;
    // the edge of the world: a little beyond where the visitor has to stop, things bounce back
    if (v > .3) { V.set(c.x, c.y, c.z); this.owner.bound(V); const ex = c.x - V.x, ez = c.z - V.z, out = Math.hypot(ex, ez); if (out > EDGE) { const nx = ex / out, nz = ez / out, n = l.x * nx + l.z * nz; b.setTranslation({ x: V.x + nx * EDGE, y: c.y, z: V.z + nz * EDGE }, true); if (n > 0) { const k = n * (1 + Math.max(.3, t.bounce)); b.setLinvel({ x: l.x - nx * k, y: l.y, z: l.z - nz * k }, true); return; } } }
    if (t.float !== undefined && t.float - y > -t.low) { const deep = Math.min(1, (t.float - y + t.low) / (t.low * 2)), f = 1 - Math.min(1, deep * 2.6 * H); b.applyImpulse({ x: 0, y: t.mass * 12 * this.owner.gravity * deep * 2.1 * H, z: 0 }, true); b.setLinvel({ x: l.x * f, y: l.y * (1 - Math.min(1, deep * 4.5 * H)) + 0, z: l.z * f }, true); const a = b.angvel(); b.setAngvel({ x: a.x * f, y: a.y * f, z: a.z * f }, true); return; }
    // light things are slowed by the air, and a spinning ball bends in flight
    if ('ball' in t.s && v > 2) { const d = Math.min(.2, .011 * v * (t.s.ball * t.s.ball * 16) / t.mass * H), a = b.angvel(), m = .0035 * H * 60; b.setLinvel({ x: l.x * (1 - d) + (a.y * l.z - a.z * l.y) * m * .06, y: l.y * (1 - d) + (a.z * l.x - a.x * l.z) * m * .06, z: l.z * (1 - d) + (a.x * l.y - a.y * l.x) * m * .06 }, true); }
  }
  private back(t: Toy) { const b = t.b!; if (this.held?.t === t) this.held = null; b.setTranslation(t.home, true); b.setRotation(t.q, true); b.setLinvel(ZERO, true); b.setAngvel(ZERO, true); t.p0.copy(t.home); t.q0.copy(t.q); }

  /** Takes hold of something. It follows `at` on a springy line until it is let go. */
  grab(t: Toy) { if (!t.b) return false; this.held = { t, at: t.o.position.clone() }; t.b.wakeUp(); t.b.setGravityScale(.15, true); t.b.setAngularDamping(3.5); return true; }
  drag(at: T.Vector3) { if (this.held) this.held.at.copy(at); }
  get holding() { return this.held?.t ?? null; }
  private carry() { const { t, at } = this.held!, b = t.b!, p = b.translation(), l = b.linvel(), k = 1 - Math.exp(-H * 26 / (1 + t.mass * .22)); V.set(at.x - p.x, at.y - p.y, at.z - p.z).multiplyScalar(11 / (1 + t.mass * .1)).clampLength(0, 17); b.setLinvel({ x: l.x + (V.x - l.x) * k, y: l.y + (V.y - l.y) * k, z: l.z + (V.z - l.z) * k }, true); }
  /** Lets go. Whatever speed it had, it keeps. */
  release() { const h = this.held; this.held = null; if (!h?.t.b) return 0; h.t.b.setGravityScale(1, true); h.t.b.setAngularDamping('ball' in h.t.s ? .55 : .25); const l = h.t.b.linvel(); return Math.hypot(l.x, l.y, l.z); }

  /** The top of something loose underfoot, if there is any: crates can be climbed. */
  top(x: number, z: number, y: number) {
    if (!this.w || !this.mine) return -Infinity; let near = false; for (const t of this.toys) { const p = t.o.position; if ('box' in t.s && Math.abs(p.x - x) < t.r + .5 && Math.abs(p.z - z) < t.r + .5) { near = true; break; } } if (!near) return -Infinity;
    const hit = this.w.castRay(new this.R.Ray({ x, y: y + .4, z }, { x: 0, y: -1, z: 0 }), 3, true, this.R.QueryFilterFlags.ONLY_DYNAMIC, undefined, this.mine, undefined, (c) => { const b = c.parent(); return !!b && b.linvel().y > -1.5 && this.toys.some((t) => t.b?.handle === b.handle && 'box' in t.s); }); return hit ? y + .4 - hit.timeOfImpact : -Infinity;
  }
  /** Running into something light kicks it: forwards, a little up, and with a spin. Something heavy slows the one who pushes. Returns how much it holds back. */
  kick(p: T.Vector3, v: T.Vector3, foot: number) {
    const sp = Math.hypot(v.x, v.z); let hold = 0; if (sp < .6) return 0;
    for (const t of this.toys) { const b = t.b; if (!b || this.held?.t === t) continue; const c = b.translation(), dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); if (d > foot + t.r + .12 || c.y - t.r > p.y + 1 || c.y + t.r < p.y - .1 || (dx * v.x + dz * v.z) / (d * sp + 1e-6) < .35) continue; if (t.mass > 1.6) { hold = Math.max(hold, Math.min(.55, t.mass * .1)); continue; }
      if (sp < 3 || (this.kicked.get(t) ?? 0) > this.time) continue; this.kicked.set(t, this.time + .35); const f = t.mass * sp * .75; b.applyImpulse({ x: (v.x / sp * .7 + dx / d * .5) * f, y: f * ('ball' in t.s ? .42 : .2), z: (v.z / sp * .7 + dz / d * .5) * f }, true); b.applyTorqueImpulse({ x: v.z / sp * f * t.r * .25, y: 0, z: -v.x / sp * f * t.r * .25 }, true); this.owner.g.sound.hit(t.sound, { k: Math.min(1, sp / 8), at: c, wait: .1 }); }
    return hold;
  }
  /** Sends whatever is near `p` flying, as a click or a spell does. */
  push(p: T.Vector3, dir: T.Vector3, k: number, r = 1.2) { let n = 0; for (const t of this.toys) { if (!t.b) continue; const c = t.b.translation(), d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - t.r; if (d > r) continue; const f = k * t.mass * (1 - Math.max(0, d) / r * .6); t.b.applyImpulse({ x: dir.x * f, y: dir.y * f, z: dir.z * f }, true); t.b.applyTorqueImpulse({ x: dir.z * f * t.r * .22, y: (Math.random() - .5) * f * t.r * .2, z: -dir.x * f * t.r * .22 }, true); n++; } return n; }
  /** Sets one thing down somewhere, at rest. */
  put(o: T.Object3D, x: number, y: number, z: number) { const t = this.toys.find((q) => q.o === o); if (t?.b) { t.b.setTranslation({ x, y, z }, true); t.b.setLinvel(ZERO, true); t.b.setAngvel(ZERO, true); t.p0.set(x, y, z); } else o.position.set(x, y, z); }
  dispose() { this.w?.free(); this.w = undefined; this.toys = []; this.posts = []; this.held = null; }
}
