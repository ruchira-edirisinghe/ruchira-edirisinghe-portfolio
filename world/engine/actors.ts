import * as T from 'three';
import { model, spawnModel } from './assets';
import { clamp } from './kit';
import { rich } from './materials';
import type { Voice } from './audio';

export interface ActorSpec {
  model: string; at: [number, number, number?]; yaw?: number; h?: number;
  colors?: Record<string, string>; idle?: string; walk?: string; run?: string; wave?: string;
  path?: [number, number][]; speed?: number; wander?: number; still?: boolean; look?: boolean; bob?: number; scaleBy?: 'y' | 'max'; each?: (m: any) => void;
}
/** Everybody made by art/people.py. They share one skeleton, one set of moves and three materials. */
export const WOMEN = new Set(['captain', 'mechanic', 'scholar', 'pupil', 'cook', 'walker', 'commuter', 'archivist', 'curator', 'painter']);
const PEOPLE = new Set([...WOMEN, 'spaceman', 'sailor', 'keeper', 'vendor', 'driver', 'officer', 'fisher', 'guide', 'student', 'boy', 'climber', 'pilot', 'engineer', 'vikk', 'blip', 'zuri', 'ooru']);
/** Everybody made by art/animals.py: bones of their own, and moved by formula. */
const BEASTS = new Set(['dog', 'beagle', 'husky', 'cat', 'cow', 'goat', 'deer', 'goose']), GRAZE = new Set(['cow', 'goat', 'deer', 'goose']);
export const PAINT: Record<string, T.Material> = {
  soft: new T.MeshStandardMaterial({ vertexColors: true, roughness: .66 }), shine: new T.MeshStandardMaterial({ vertexColors: true, roughness: .12, envMapIntensity: 1.5 }),
  glow: new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(2.6, 2.6, 2.6), toneMapped: false }),
  // clear glass: only what it reflects is added to the picture
  visor: new T.MeshStandardMaterial({ color: '#000', roughness: .06, envMapIntensity: 2.2, emissive: '#0b1626', emissiveIntensity: .5, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }),
};
for (const [n, m] of Object.entries(PAINT)) m.name = n;

/** A person, animal or machine: walks its path, turns to visitors, waves once. */
export class Actor {
  root = new T.Group(); mixer?: T.AnimationMixer; acts: Record<string, T.AnimationAction> = {}; cur = ''; size = new T.Vector3(1, 1.7, 1); bones: Record<string, T.Object3D> = {};
  yaw = 0; i = 0; private w = 0; private late = 0; wait = 0; busy = 0; greeted = false; home = new T.Vector3(); goal: T.Vector3 | null = null; talking = false; ready = false; onGround?: (x: number, z: number) => number; turnHead = 0; pet = false; human = false; beast = false; helmet?: T.Object3D; /** Parts of the face that can change shape. */ moods: T.Mesh[] = []; ph = Math.random() * 9; v = 0; loaded: Promise<unknown>; private yes!: (v: unknown) => void;
  constructor(public s: ActorSpec) { this.loaded = new Promise((f) => (this.yes = f)); this.root.position.set(s.at[0], s.at[2] ?? 0, s.at[1]); this.home.copy(this.root.position); this.yaw = this.root.rotation.y = s.yaw ?? 0; }
  async load() {
    const n = this.s.model, human = PEOPLE.has(n), beast = this.beast = BEASTS.has(n), [{ root, clips, size }, mv] = await Promise.all([spawnModel(human || beast ? 'p/' + n : n, human ? undefined : this.s.h ?? 1.75, this.s.scaleBy), human ? model('p/moves') : null]);
    this.size.copy(size); this.root.add(root); this.human = human; const seen = new Map<any, any>();
    root.traverse((m: any) => {
      if (m.isBone || m.type === 'Bone') this.bones[m.name.replace(/^[A-Za-z0-9]+_/, '')] = m; if (!m.isMesh) return;
      if (human || beast) { m.material = PAINT[m.material.name] ?? PAINT.soft; if (m.material === PAINT.visor) { m.castShadow = false; m.renderOrder = 3; } this.s.each?.(m); return; }
      const fix = (x: any) => { let q = seen.get(x); if (q) return q; q = x.clone(); const c = this.s.colors?.[x.name] ?? this.s.colors?.['*']; if (c) q.color.set(c); if (q.isMeshStandardMaterial) { rich(q, { own: true, scale: .5, bump: .2, stain: .15, rough: .25 }); q.envMapIntensity = 1.1; } seen.set(x, q); return q; };
      m.material = Array.isArray(m.material) ? m.material.map(fix) : fix(m.material); this.s.each?.(m);
    });
    if (human) { this.bones.Head = this.bones.head; this.bones.Neck = this.bones.chest; this.root.traverse((o) => { if (o.name === 'helmet') this.helmet = o; if ((o as T.Mesh).morphTargetInfluences?.length) this.moods.push(o as T.Mesh); }); }
    const all = [...clips, ...(mv?.animations ?? [])]; if (all.length) { this.mixer = new T.AnimationMixer(root); const names = new Set<string>(); root.traverse((o) => names.add(o.name)); for (const c of all) this.acts[c.name] ??= this.mixer.clipAction(c.tracks.every((t) => names.has(t.name.slice(0, t.name.lastIndexOf('.')))) ? c : new T.AnimationClip(c.name, c.duration, c.tracks.filter((t) => names.has(t.name.slice(0, t.name.lastIndexOf('.')))))); this.play(this.s.idle ?? (this.acts.Idle ? 'Idle' : all[0].name)); this.mixer.update(Math.random() * 6); }
    this.root.updateMatrixWorld(true); this.root.traverse((o: any) => { if (!o.isSkinnedMesh) return; const u = o.geometry.userData; if (!u.reach) { /* every sixth point is plenty for a reach with this much room in it */ const b = new T.Box3(), v = new T.Vector3(); for (let i = 0; i < o.geometry.attributes.position.count; i += 6) b.expandByPoint(o.getVertexPosition(i, v)); u.reach = b.getBoundingSphere(new T.Sphere()); u.reach.radius *= 1.5; } o.boundingSphere = u.reach.clone(); o.frustumCulled = true; });
    this.pet = !all.length; this.ready = true; this.yes(this); return this;
  }
  play(n: string, fade = .25, once = false) {
    if (!this.acts[n] && !this.acts[this.cur]) n = 'Idle'; const a = this.acts[n]; if (!a || this.cur === n) return; const o = this.acts[this.cur];
    a.reset(); a.timeScale = PACE[n] ?? 1; a.setLoop(once ? T.LoopOnce : T.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once; if (o && STEP.has(n) && STEP.has(this.cur)) a.time = o.time / o.getClip().duration * a.getClip().duration; if (fade > 0 && o) { a.fadeIn(fade).play(); o.fadeOut(fade); } else { o?.stop(); a.setEffectiveWeight(1).play(); } this.cur = n;
  }
  private bent = new Map<T.Object3D, T.Quaternion>();
  /**
   * Moves the recorded animation on. Turns added on top of it with `bend` are taken
   * off first: the mixer leaves a bone alone while its recording holds still, so
   * they would otherwise add up from frame to frame and wring the neck.
   */
  private unbend() { this.bent.forEach((q, b) => b.quaternion.copy(q)); }
  animate(dt: number) { this.unbend(); this.mixer?.update(dt); this.bent.forEach((q, b) => q.copy(b.quaternion)); }
  /** Turns a bone a little further than its recording has it, for this frame only. */
  bend(b: T.Object3D, axis: T.Vector3, a: number) { if (!this.bent.has(b)) this.bent.set(b, b.quaternion.clone()); b.parent!.updateWorldMatrix(true, false); b.quaternion.premultiply(QB.setFromAxisAngle(AB.copy(axis).applyQuaternion(b.parent!.getWorldQuaternion(QB).invert()), a)); }
  /** The room the head takes up, with whatever is worn on it, and how the arms are put together. */
  private skull?: { c: T.Vector3; r: T.Vector3; map: Float32Array; arms: { s: T.Object3D; h: T.Object3D; e: T.Object3D; w: T.Object3D; k: number }[] };
  private measure() {
    const B = this.bones; if (!B.head || !B.upperarml || !B.handslotl) return; const box = new T.Box3(), v = new T.Vector3(), all: number[] = []; this.root.updateMatrixWorld(true); const inv = B.head.matrixWorld.clone().invert();
    this.root.traverse((o: any) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, I = o.geometry.attributes.skinIndex, W = o.geometry.attributes.skinWeight, n = o.isSkinnedMesh ? o.skeleton.bones.indexOf(B.head) : -1; if (o.userData.thin) return; let on = false; for (let q = o; q; q = q.parent) on ||= q === B.head; if (!on && n < 0) return; for (let i = 0; i < P.count; i += 3) { if (o.isSkinnedMesh) { if (I.getX(i) !== n || W.getX(i) < .6) continue; o.getVertexPosition(i, v); } else v.fromBufferAttribute(P, i); box.expandByPoint(v.applyMatrix4(o.matrixWorld).applyMatrix4(inv)); all.push(v.x, v.y, v.z); } });
    if (box.isEmpty()) return; const arm = (x: string) => ({ s: B['upperarm' + x], h: B['handslot' + x], e: B['lowerarm' + x], w: B['wrist' + x], k: 0 }); const c = box.getCenter(new T.Vector3()); this.skull = { c, map: outline(all, c), r: box.getSize(new T.Vector3()).multiplyScalar(.5), arms: [arm('l'), arm('r')] };
  }
  /**
   * Heads here are big and arms short, so a wave would go straight through a helmet.
   * A raised hand is led round the head instead, and the arm reaches a little for it.
   */
  clearHead() {
    if (NEAR.has(this.cur)) { if (this.skull) for (const a of this.skull.arms) if (a.k > 0) { a.k = 0; a.s.scale.setScalar(1); } return; } if (!this.human) return; if (!this.skull) { this.measure(); if (!this.skull) return; } const { c, map, arms } = this.skull, H = this.bones.head; H.updateWorldMatrix(true, false); const M = H.matrixWorld, inv = IV.copy(M).invert(), pad = .1 / M.getMaxScaleOnAxis(), slim = .105 / M.getMaxScaleOnAxis(), off = (h: T.Object3D) => { h.getWorldPosition(HB); HA.copy(HB).applyMatrix4(inv).sub(c); return HA.length() / (reach(map, HA) + pad * h.parent!.scale.x); };
    for (const a of arms) {
      const want = this.cur === 'Hail' ? 0 : clamp((SOFT - off(a.h)) / (SOFT - 1)); a.k += (want - a.k) * .3; if (a.k < .01 && want === 0) { if (a.k) { a.k = 0; a.s.scale.setScalar(1); } this.clearArm(a, M, inv, slim * a.s.scale.x); continue; }
      a.s.scale.setScalar(1 + a.k * .36);
      for (let i = 0; i < 3; i++) {
        const l = off(a.h); if (l >= SOFT) break; const to = 1.01 + l / SOFT * (SOFT - 1.01); if (l > to) break; HA.multiplyScalar(to / Math.max(l, .05)).add(c).applyMatrix4(M);
        a.s.getWorldPosition(SH); HB.sub(SH).normalize(); HA.sub(SH).normalize(); const ang = HB.angleTo(HA); if (ang < .01) break; this.bend(a.s, AX.crossVectors(HB, HA).normalize(), ang);
      }
      this.clearArm(a, M, inv, slim * a.s.scale.x);
    }
  }
  /** The same for the forearm, which can be inside while the hand is well past: the arm is swung out until all of it is clear. */
  private clearArm(a: { s: T.Object3D; e: T.Object3D; w: T.Object3D }, M: T.Matrix4, inv: T.Matrix4, pad: number) {
    if (!a.e || !a.w) return; const { c, map } = this.skull!;
    for (let i = 0; i < 6; i++) {
      a.e.getWorldPosition(EL); a.w.getWorldPosition(WR); let least = .995; for (const k of ALONG) { HA.lerpVectors(EL, WR, k).applyMatrix4(inv).sub(c); const q = HA.length() / (reach(map, HA) + (k > 1 ? pad * 1.1 : pad)); if (q < least) { least = q; HB.lerpVectors(EL, WR, k); } } if (least >= .995) return;
      HA.copy(HB).applyMatrix4(inv).sub(c).multiplyScalar(1.01 / Math.max(least, .05)).add(c).applyMatrix4(M); a.s.getWorldPosition(SH); HB.sub(SH).normalize(); HA.sub(SH).normalize(); const ang = HB.angleTo(HA); if (ang < .004) return; this.bend(a.s, AX.crossVectors(HB, HA).normalize(), ang);
    }
  }
  /** How much room they take up, their voice, and what keeps them out of the walls. */
  r = 0; voice?: Voice; solid?: (p: T.Vector3) => void; private nudge = new T.Vector3(); private astray = false; private yaw0 = 0; private seen = false; private back = false;
  /** Busy at something, sitting or tied to a spot: other people have to go round. */
  get fixed() { return !!this.s.still || (!!this.s.idle && this.s.idle !== 'Idle' && !this.s.path && !this.s.wander); }
  /** Pushes them aside; the push runs out by itself. */
  shove(x: number, z: number) { const n = this.nudge, l = Math.hypot(x, z); if (l > n.length()) n.set(x, 0, z); if (!this.s.path && !this.s.wander) this.astray = true; }
  private go = 0; private beat = 0;
  gesture(n: string, secs?: number) { if (n === 'Wave' && this.helmet && this.acts.Hail) n = 'Hail'; const a = this.acts[n]; if (a) { this.play(n, .28, true); this.busy = secs ?? Math.min(6, a.getClip().duration - .3); } else if (this.pet) this.busy = secs ?? 1; }
  /** Turns towards a direction, gathering and losing speed like something with weight. */
  face(to: number, dt: number, rate = 5) { let d = (to - this.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.w += (clamp(d * rate, -4.4, 4.4) - this.w) * (1 - Math.exp(-dt * 9)); this.yaw += this.w * dt; return Math.abs(d); }
  update(dt: number, t: number, player: T.Vector3, eye = player) {
    if (!this.ready) return; this.unbend(); const s = this.s, p = this.root.position, d = Math.hypot(player.x - p.x, player.z - p.z), idle = this.talking && this.acts.Talk ? 'Talk' : s.idle ?? 'Idle', walk = s.walk ?? 'Walk';
    // people far from the camera are moved on every few frames, which nobody can see from there; nobody ever stands frozen
    const seen = Math.hypot(eye.x - p.x, eye.z - p.z); this.late += dt; if (seen < 16 || ++this.beat % (seen < 28 ? 2 : seen < 60 ? 3 : 8) === 0) { this.animate(this.late); this.late = 0; } if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) this.play(idle, .35); }
    const near = d < 3.4 && s.look !== false && !s.still; let v = 0; if (near && !this.greeted) { this.greeted = true; this.gesture(s.wave ?? 'Wave'); }
    if (!this.seen) { this.seen = true; this.yaw0 = this.yaw; } const nudged = this.nudge.lengthSq() > .04; if (nudged) { p.addScaledVector(this.nudge, dt); this.nudge.multiplyScalar(Math.exp(-dt * 5)); this.solid?.(p); if (this.busy <= 0 && !this.pet) this.play(walk, .15); }
    if (nudged) v = 0; else if ((near && !(s.path && s.speed && s.speed > 3)) || this.talking) { if (this.busy <= 0 && this.go < .2) this.play(idle, .35); if (!s.still) this.face(Math.atan2(player.x - p.x, player.z - p.z), dt, 3.6); }
    else if (s.path || s.wander || this.astray) {
      if (this.wait > 0) { this.wait -= dt; if (this.busy <= 0 && this.go < .2) this.play(idle, .35); } else {
        if (!this.goal) { if (this.astray) this.goal = new T.Vector3(this.home.x, 0, this.home.z); else if (s.path) { const q = s.path[this.i++ % s.path.length]; this.goal = new T.Vector3(q[0], 0, q[1]); } else { const a = Math.random() * 6.28, r = Math.random() * s.wander!; this.goal = new T.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r); } }
        const dx = this.goal.x - p.x, dz = this.goal.z - p.z, l = Math.hypot(dx, dz); v = s.speed ?? 1.2;
        const hasty = !!s.speed && s.speed > 2.4;
          if (l < (hasty ? .7 : .3)) { this.goal = null; this.wait = hasty ? 0 : 1 + Math.random() * 4; if (!hasty) v = 0; if (this.astray) { this.astray = false; this.wait = 0; this.back = true; } } else { const off = this.face(Math.atan2(dx, dz), dt); v *= clamp(1.15 - off * .8, .12, 1); if (!hasty) v = Math.min(v, .35 + l * 1.3); }
      }
    }
    else if (this.back) { if (this.busy <= 0 && this.go < .2) this.play(idle, .35); if (this.face(this.yaw0, dt, 3) < .03) this.back = false; }
    // speed builds up and runs out; the feet keep up with whatever it is
    this.go += (v - this.go) * (1 - Math.exp(-dt * (v > this.go ? 3.2 : 5.5))); if (this.go > .03 && (s.path || s.wander || this.astray || this.back)) {
      if (this.goal) { const dx = this.goal.x - p.x, dz = this.goal.z - p.z, l = Math.hypot(dx, dz) || 1, m = .55; const hx = Math.sin(this.yaw) * m + dx / l * (1 - m), hz = Math.cos(this.yaw) * m + dz / l * (1 - m); p.x += hx * this.go * dt; p.z += hz * this.go * dt; } else { p.x += Math.sin(this.yaw) * this.go * dt; p.z += Math.cos(this.yaw) * this.go * dt; }
      if (this.busy <= 0 && this.go > .28) this.play(walk, .35); const a = this.acts[walk]; if (a) a.timeScale = this.human ? clamp(this.go / (this.size.y * .6), .55, 2) : clamp(this.go / (this.size.y * .76), .5, 2);
    }
    if (this.onGround) p.y = this.onGround(p.x, p.z) + (s.at[2] ?? 0); if (s.bob) p.y = this.home.y + Math.sin(t * 1.3 + this.home.x) * s.bob; this.root.rotation.y = this.yaw;
    // the head follows the visitor a little before the body does
    const h = this.bones.Head, nk = this.bones.Neck; let want = 0; if (d < 6 && s.look !== false) { let a = (Math.atan2(player.x - p.x, player.z - p.z) - this.yaw) % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; want = Math.abs(a) < 1.7 ? clamp(a, -.85, .85) : 0; } this.turnHead += (want - this.turnHead) * (1 - Math.exp(-dt * 4));
    if (h && nk && !this.pet && Math.abs(this.turnHead) > .01) for (const b of [nk, h]) this.bend(b, UP, this.turnHead * .5); if (seen < 24) this.clearHead();
    if (this.pet && seen < 70) this.trot(dt, t, this.go, d);
  }
  private rest?: Map<T.Object3D, T.Vector3>; private down = 0; private still = 0; private blink = 2 + Math.random() * 3; private ear = 1;
  /** Animals have bones but no recordings: they breathe, look about, blink, wag, graze and trot by formula. */
  private trot(dt: number, t: number, v: number, d: number) {
    const B = this.bones, n = this.s.model; if (!B.body) return; this.rest ??= new Map(Object.values(B).map((b) => [b, b.position.clone()])); const R = this.rest, bird = n === 'goose', dog = n === 'dog' || n === 'beagle' || n === 'husky', glad = this.busy > 0 || this.talking, near = d < 3.4;
    this.v += (v - this.v) * clamp(dt * 6); const m = clamp(this.v / .5), k = clamp(this.v / 1.6); this.ph += dt * (2 + this.v / Math.max(.3, this.size.y) * 4.6) * (m > .02 ? 1 : 0); const a = this.ph;
    for (const [q, s] of [['legfl', 0], ['legbr', .35], ['legfr', Math.PI], ['legbl', Math.PI + .35]] as [string, number][]) { const b = B[q]; if (!b) continue; b.rotation.x = -Math.sin(a + s) * (.42 + k * .25) * m; b.position.y = R.get(b)!.y + Math.max(0, Math.cos(a + s)) * .055 * m; }
    this.still = v > .1 || near || glad ? 0 : this.still + dt; const eat = GRAZE.has(n) && this.still > 2.5 && Math.sin(t * .23 + this.home.x) > -.25 ? 1 : 0; this.down += (eat - this.down) * clamp(dt * 1.6); const e = this.down, hop = dog && glad ? Math.abs(Math.sin(t * 9)) * .07 : 0, br = Math.sin(t * 1.9 + this.home.x);
    B.body.position.y = R.get(B.body)!.y + Math.abs(Math.sin(a)) * .035 * m + hop; B.body.scale.set(1 + br * .008, 1 + br * .012, 1); B.body.rotation.set(Math.sin(a * 2) * .025 * m - hop * .8, Math.sin(a) * .04 * m, Math.sin(a) * (bird ? .15 : .045) * m);
    const nod = Math.sin(t * 5.5) * .05 * e, look = Math.sin(t * .37 + this.home.x) * Math.sin(t * .19 + this.home.z) * .4 * (1 - e) * (near ? .2 : 1), tilt = near && !glad ? Math.sin(t * .8) * .2 : 0; B.neck.rotation.set(e * (bird ? 1.25 : .72) + Math.sin(a * 2) * .04 * m + (bird ? m * .16 : 0), this.turnHead * .35, 0); B.head.rotation.set(e * .42 + nod + Math.sin(t * .5 + this.home.z) * .05 - (bird ? m * .16 : 0), this.turnHead * .6 + look, tilt);
    const wag = dog ? (glad || near ? 15 : 5) : 1.7, wide = dog ? (glad || near ? .6 : .22) : n === 'cat' ? .3 : .25; if (B.tail) B.tail.rotation.set(0, Math.sin(t * wag) * wide, n === 'cow' ? Math.sin(t * 1.7) * .22 : 0); if (B.tail2) B.tail2.rotation.set(0, Math.sin(t * wag - .8) * wide * .8, n === 'cat' ? Math.sin(t * 1.3) * .3 : n === 'cow' ? Math.sin(t * 1.7 - .8) * .4 : 0);
    if ((this.ear -= dt) < 0) this.ear = 2.5 + Math.random() * 5; const f = this.ear < .35 ? Math.sin(this.ear / .35 * Math.PI * 2) * .3 : 0, flop = Math.sin(a * 2) * .1 * m + hop * 3; if (B.earl) B.earl.rotation.z = flop + f; if (B.earr) B.earr.rotation.z = -flop - (this.home.x % 2 > 0 ? f : 0);
    if (B.wingl) { const w = glad ? .55 + Math.sin(t * 24) * .75 : Math.max(0, Math.sin(t * .31 + this.home.x) - .97) * 26 * Math.abs(Math.sin(t * 18)); B.wingl.rotation.z = w; B.wingr.rotation.z = -w; }
    if ((this.blink -= dt) < 0) this.blink = 1.8 + Math.random() * 4; if (B.eyes) B.eyes.scale.y = this.blink < .14 ? .1 : 1;
  }
}
/** Moves whose feet should stay in step when one becomes the other. */
const STEP = new Set(['Walk', 'Run']);
/** The pack breathes fast; standing about should be calm. */
const PACE: Record<string, number> = { Idle: .5, Air: .8 };
/** Moves that bring the hands to the head on purpose. */
const NEAR = new Set(['HelmetOff', 'HelmetOn', 'Drink', 'Eat', 'Scoop']);
/** How far a head reaches in every direction from its middle, on a grid of 30 by 15 steps. */
const AZ = 30, EL_ = 15;
function outline(p: number[], c: T.Vector3) {
  const m = new Float32Array(AZ * EL_); for (let i = 0; i < p.length; i += 3) { const x = p[i] - c.x, y = p[i + 1] - c.y, z = p[i + 2] - c.z, l = Math.hypot(x, y, z), a = Math.floor((Math.atan2(x, z) / Math.PI * .5 + .5) * AZ) % AZ, e = Math.min(EL_ - 1, Math.floor(Math.acos(y / l) / Math.PI * EL_)); m[e * AZ + a] = Math.max(m[e * AZ + a], l); }
  for (let k = 0; k < 8 && m.includes(0); k++) { const o = m.slice(); for (let e = 0; e < EL_; e++) for (let a = 0; a < AZ; a++) if (!o[e * AZ + a]) m[e * AZ + a] = Math.max(o[e * AZ + (a + 1) % AZ], o[e * AZ + (a + AZ - 1) % AZ], e ? o[(e - 1) * AZ + a] : 0, e < EL_ - 1 ? o[(e + 1) * AZ + a] : 0); } return m;
}
function reach(m: Float32Array, v: T.Vector3) {
  const l = v.length() || 1, x = (Math.atan2(v.x, v.z) / Math.PI * .5 + .5) * AZ - .5 + AZ, y = clamp(Math.acos(clamp(v.y / l, -1, 1)) / Math.PI * EL_ - .5, 0, EL_ - 1.001), a = Math.floor(x), e = Math.floor(y), u = x - a, w = y - e, q = (i: number, j: number) => m[i * AZ + j % AZ];
  return (q(e, a) * (1 - u) + q(e, a + 1) * u) * (1 - w) + (q(e + 1, a) * (1 - u) + q(e + 1, a + 1) * u) * w;
}
/** From here in, measured in heads, a hand is led round. */
const SOFT = 1.18;
const ALONG = [0, .35, .7, 1, 1.35, 1.7], EL = new T.Vector3(), WR = new T.Vector3(), HA = new T.Vector3(), HB = new T.Vector3(), SH = new T.Vector3(), AX = new T.Vector3(), IV = new T.Matrix4();
const UP = new T.Vector3(0, 1, 0), AB = new T.Vector3(), QB = new T.Quaternion();
