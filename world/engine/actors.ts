import * as T from 'three';
import { model, spawnModel } from './assets';
import { clamp } from './kit';
import { rich } from './materials';

export interface ActorSpec {
  model: string; at: [number, number, number?]; yaw?: number; h?: number;
  colors?: Record<string, string>; idle?: string; walk?: string; run?: string; wave?: string;
  path?: [number, number][]; speed?: number; wander?: number; still?: boolean; look?: boolean; bob?: number; scaleBy?: 'y' | 'max'; each?: (m: any) => void;
}
const V = new T.Vector3(), turn = (a: number, b: number, k: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
/** People who share one skeleton share one set of movements, recorded from real actors. */
export const WOMEN = new Set(['captain', 'scholar', 'pupil', 'cook', 'walker', 'commuter', 'curator', 'painter', 'astronomer']);
export const MEN = new Set(['doctor', 'engineer', 'tech', 'keeper', 'reader', 'vendor', 'driver', 'officer', 'boy', 'student', 'fisher', 'sailor', 'guide', 'climber', 'visitor', 'operator']);
const SKIN = '#c4553a';

/** A person, animal or machine: walks its path, turns to visitors, waves once. */
export class Actor {
  root = new T.Group(); mixer?: T.AnimationMixer; acts: Record<string, T.AnimationAction> = {}; cur = ''; size = new T.Vector3(1, 1.7, 1); bones: Record<string, T.Object3D> = {};
  yaw = 0; i = 0; wait = 0; busy = 0; greeted = false; home = new T.Vector3(); goal: T.Vector3 | null = null; talking = false; ready = false; onGround?: (x: number, z: number) => number; turnHead = 0; pet = false; ph = Math.random() * 9; v = 0; loaded: Promise<unknown>; private yes!: (v: unknown) => void;
  constructor(public s: ActorSpec) { this.loaded = new Promise((f) => (this.yes = f)); this.root.position.set(s.at[0], s.at[2] ?? 0, s.at[1]); this.home.copy(this.root.position); this.yaw = this.root.rotation.y = s.yaw ?? 0; }
  async load() {
    const n = this.s.model, human = WOMEN.has(n) ? 'moves_f' : MEN.has(n) ? 'moves_m' : ''; const [{ root, clips, size }, mv] = await Promise.all([spawnModel(n, this.s.h ?? (human ? undefined : 1.75), this.s.scaleBy), human ? model(human) : null]);
    this.size.copy(size); this.root.add(root); const seen = new Map<any, any>();
    root.traverse((m: any) => {
      if (m.isBone || m.type === 'Bone') this.bones[m.name.replace(/^[A-Za-z0-9]+_/, '')] = m; if (!m.isMesh) return;
      const fix = (x: any) => { let q = seen.get(x); if (q) return q; q = x.clone(); const c = this.s.colors?.[x.name] ?? this.s.colors?.['*']; if (c) q.color.set(c); if (q.isMeshStandardMaterial) { const skin = /head|skin|body/i.test(x.name) && !!human; if (human) { q.metalness = 0; q.roughness = Math.max(.52, q.roughness ?? .7); } rich(q, { own: true, scale: human ? .22 : .5, bump: human ? .12 : .2, stain: human ? .08 : .15, rough: .25, ...(skin && /head/i.test(x.name) ? { sss: SKIN, glow: .35 } : {}) }); q.envMapIntensity = 1.1; } seen.set(x, q); return q; };
      m.material = Array.isArray(m.material) ? m.material.map(fix) : fix(m.material); this.s.each?.(m); for (const x of [m.material].flat()) if (/pistol/.test(x.name)) m.visible = false;
    });
    const all = [...clips, ...(mv?.animations ?? [])]; if (all.length) { this.mixer = new T.AnimationMixer(root); const names = new Set<string>(); root.traverse((o) => names.add(o.name)); for (const c of all) this.acts[c.name] ??= this.mixer.clipAction(c.tracks.every((t) => names.has(t.name.slice(0, t.name.lastIndexOf('.')))) ? c : new T.AnimationClip(c.name, c.duration, c.tracks.filter((t) => names.has(t.name.slice(0, t.name.lastIndexOf('.')))))); this.play(this.s.idle ?? (this.acts.Idle ? 'Idle' : all[0].name)); this.mixer.update(Math.random() * 6); }
    this.pet = !all.length; this.ready = true; this.yes(this); return this;
  }
  play(n: string, fade = .25, once = false) {
    const a = this.acts[n]; if (!a || this.cur === n) return; const o = this.acts[this.cur];
    a.reset(); a.setLoop(once ? T.LoopOnce : T.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once; a.fadeIn(fade).play(); o?.fadeOut(fade); this.cur = n;
  }
  gesture(n: string, secs?: number) { const a = this.acts[n]; if (a) { this.play(n, .28, true); this.busy = secs ?? Math.min(6, a.getClip().duration - .3); } else if (this.pet) this.busy = secs ?? 1; }
  update(dt: number, t: number, player: T.Vector3) {
    if (!this.ready) return; const s = this.s, p = this.root.position, d = Math.hypot(player.x - p.x, player.z - p.z), idle = this.talking && this.acts.Talk ? 'Talk' : s.idle ?? 'Idle', walk = s.walk ?? 'Walk';
    if (d < 46) this.mixer?.update(dt); if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) this.play(idle, .35); }
    const near = d < 3.4 && s.look !== false && !s.still; let v = 0; if (near && !this.greeted) { this.greeted = true; this.gesture(s.wave ?? 'Wave'); }
    if ((near && !(s.path && s.speed && s.speed > 3)) || this.talking) { if (this.busy <= 0) this.play(idle, .35); if (!s.still) this.yaw = turn(this.yaw, Math.atan2(player.x - p.x, player.z - p.z), clamp(dt * 4)); }
    else if (s.path || s.wander) {
      if (this.wait > 0) { this.wait -= dt; if (this.busy <= 0) this.play(idle, .35); } else {
        if (!this.goal) { if (s.path) { const q = s.path[this.i++ % s.path.length]; this.goal = V.set(q[0], 0, q[1]).clone(); } else { const a = Math.random() * 6.28, r = Math.random() * s.wander!; this.goal = new T.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r); } }
        const dx = this.goal.x - p.x, dz = this.goal.z - p.z, l = Math.hypot(dx, dz); v = s.speed ?? 1.2;
        if (l < .25) { this.goal = null; v = 0; this.wait = s.speed && s.speed > 2.4 ? 0 : 1 + Math.random() * 4; } else {
          this.yaw = turn(this.yaw, Math.atan2(dx, dz), clamp(dt * 4)); const st = Math.min(l, v * dt); p.x += dx / l * st; p.z += dz / l * st; if (this.busy <= 0) this.play(walk, .3);
          const a = this.acts[walk]; if (a) a.timeScale = clamp(v / (this.size.y * .76), .6, 2);
        }
      }
    }
    if (this.onGround) p.y = this.onGround(p.x, p.z) + (s.at[2] ?? 0); if (s.bob) p.y = this.home.y + Math.sin(t * 1.3 + this.home.x) * s.bob; this.root.rotation.y = this.yaw;
    // the head follows the visitor a little before the body does
    const h = this.bones.Head, nk = this.bones.Neck; let want = 0; if (d < 6 && s.look !== false) { let a = (Math.atan2(player.x - p.x, player.z - p.z) - this.yaw) % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; want = Math.abs(a) < 1.7 ? clamp(a, -.85, .85) : 0; } this.turnHead += (want - this.turnHead) * clamp(dt * 4);
    if (h && nk && !this.pet && Math.abs(this.turnHead) > .01) for (const b of [nk, h]) { b.parent!.updateWorldMatrix(true, false); AX.set(0, 1, 0).applyQuaternion(b.parent!.getWorldQuaternion(QT).invert()); b.quaternion.premultiply(QT.setFromAxisAngle(AX, this.turnHead * .5)); }
    if (this.pet && d < 40) this.critter(dt, t, v);
  }
  private rest = new Map<T.Object3D, T.Quaternion>(); private legs?: { b: T.Object3D; s: number; k: number }[]; private tails: T.Object3D[] = []; private heads: T.Object3D[] = [];
  /** Animals have bones but no recordings: they breathe, look about, wag and trot by formula. */
  private critter(dt: number, t: number, v: number) {
    if (!this.legs) { this.legs = []; for (const [n, b] of Object.entries(this.bones)) { this.rest.set(b, b.quaternion.clone()); const side = /^R_/.test(n) ? 1 : 0, back = /Thigh|Calf|HorseLink|Leg/.test(n) ? 1 : 0; if (/Thigh|UpperArm/.test(n)) this.legs.push({ b, s: Math.PI * ((side + back) % 2), k: .55 }); else if (/Calf|Forearm/.test(n)) this.legs.push({ b, s: Math.PI * ((side + back) % 2) + 1.1, k: .4 }); if (/Tail/.test(n)) this.tails.push(b); if (/^(Neck|Head)$/.test(n)) this.heads.push(b); } }
    this.v += (v - this.v) * clamp(dt * 6); this.ph += dt * (4 + this.v * 4.4); const m = clamp(this.v / 1.1), set = (b: T.Object3D, x: number, y: number, z: number) => b.quaternion.copy(this.rest.get(b)!).multiply(QT.setFromEuler(EU.set(x, y, z)));
    for (const l of this.legs) set(l.b, 0, 0, Math.sin(this.ph + l.s) * l.k * m); this.tails.forEach((b, i) => set(b, 0, Math.sin(t * (this.busy > 0 || this.talking ? 13 : 3.2) - i * .6) * (this.busy > 0 ? .3 : .12), 0)); this.heads.forEach((b, i) => set(b, Math.sin(t * .43 + this.home.x + i) * .12, 0, Math.sin(t * .31 + this.home.z + i) * .16)); this.root.children[0].position.y = Math.abs(Math.sin(this.ph)) * .025 * m * this.size.y;
  }
}
const AX = new T.Vector3(), QT = new T.Quaternion(), EU = new T.Euler();
