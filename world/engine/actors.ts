import * as T from 'three';
import { spawnModel } from './assets';
import { clamp } from './kit';

export interface ActorSpec {
  model: string; at: [number, number, number?]; yaw?: number; h?: number;
  colors?: Record<string, string>; idle?: string; walk?: string; run?: string; wave?: string;
  path?: [number, number][]; speed?: number; wander?: number; still?: boolean; look?: boolean; bob?: number; scaleBy?: 'y' | 'max';
}
const V = new T.Vector3();
const turn = (a: number, b: number, k: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

/** A person, animal or machine: walks its path, turns to visitors, waves once. */
export class Actor {
  root = new T.Group(); mixer?: T.AnimationMixer; acts: Record<string, T.AnimationAction> = {}; cur = ''; size = new T.Vector3(1, 1.7, 1);
  yaw = 0; i = 0; wait = 0; busy = 0; greeted = false; home = new T.Vector3(); goal: T.Vector3 | null = null; talking = false; ready = false; onGround?: (x: number, z: number) => number;
  constructor(public s: ActorSpec) { this.root.position.set(s.at[0], s.at[2] ?? 0, s.at[1]); this.home.copy(this.root.position); this.yaw = this.root.rotation.y = s.yaw ?? 0; }
  async load() {
    const { root, clips, size } = await spawnModel(this.s.model, this.s.h ?? 1.75, this.s.scaleBy);
    this.size.copy(size); this.root.add(root);
    if (this.s.colors) { const done = new Map<any, any>(); root.traverse((m: any) => { if (!m.isMesh) return; const f = (x: any) => { const c = this.s.colors![x.name] ?? this.s.colors!['*']; if (!c) return x; let n = done.get(x); if (!n) { n = x.clone(); n.color.set(c); done.set(x, n); } return n; }; m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); }); }
    root.traverse((m: any) => { for (const x of [m.material].flat()) if (x?.isMeshStandardMaterial) { x.metalness = Math.min(x.metalness, .1); x.roughness = Math.max(.45, x.roughness); x.envMapIntensity = 1.5; } });
    if (clips.length) { this.mixer = new T.AnimationMixer(root); for (const c of clips) this.acts[c.name] = this.mixer.clipAction(c); this.play(this.s.idle ?? (this.acts.Idle ? 'Idle' : clips[0].name)); this.mixer.update(Math.random() * 3); }
    this.ready = true; return this;
  }
  play(n: string, fade = .25, once = false) {
    const a = this.acts[n]; if (!a || this.cur === n) return; const o = this.acts[this.cur];
    a.reset(); a.setLoop(once ? T.LoopOnce : T.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once; a.fadeIn(fade).play(); o?.fadeOut(fade); this.cur = n;
  }
  gesture(n: string, secs = 1.6) { if (this.acts[n]) { this.play(n, .2, true); this.busy = secs; } }
  update(dt: number, t: number, player: T.Vector3) {
    if (!this.ready) return;
    const s = this.s, p = this.root.position, d = Math.hypot(player.x - p.x, player.z - p.z), idle = s.idle ?? 'Idle', walk = s.walk ?? 'Walk';
    if (d < 46) this.mixer?.update(dt);
    if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) this.play(idle); }
    const near = d < 3.4 && s.look !== false && !s.still;
    if (near && !this.greeted) { this.greeted = true; this.gesture(s.wave ?? 'Wave'); }
    if ((near && !(s.path && s.speed && s.speed > 3)) || this.talking) { if (this.busy <= 0) this.play(idle); this.yaw = turn(this.yaw, Math.atan2(player.x - p.x, player.z - p.z), clamp(dt * 5)); }
    else if (s.path || s.wander) {
      if (this.wait > 0) { this.wait -= dt; if (this.busy <= 0) this.play(idle); } else {
        if (!this.goal) { if (s.path) { const q = s.path[this.i++ % s.path.length]; this.goal = V.set(q[0], 0, q[1]).clone(); } else { const a = Math.random() * 6.28, r = Math.random() * s.wander!; this.goal = new T.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r); } }
        const dx = this.goal.x - p.x, dz = this.goal.z - p.z, l = Math.hypot(dx, dz), v = s.speed ?? 1.2;
        if (l < .25) { this.goal = null; this.wait = s.speed && s.speed > 2.4 ? 0 : 1 + Math.random() * 4; } else {
          this.yaw = turn(this.yaw, Math.atan2(dx, dz), clamp(dt * 5)); const st = Math.min(l, v * dt); p.x += dx / l * st; p.z += dz / l * st; if (this.busy <= 0) this.play(walk);
          const a = this.acts[walk]; if (a) a.timeScale = clamp(v / 1.4, .7, 2);
        }
      }
    }
    if (this.onGround) p.y = this.onGround(p.x, p.z) + (s.at[2] ?? 0);
    if (s.bob) p.y = this.home.y + Math.sin(t * 1.3 + this.home.x) * s.bob;
    this.root.rotation.y = this.yaw;
  }
}
