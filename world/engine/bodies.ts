import * as T from 'three';
import type { Game } from './game';
import type { Actor } from './actors';
import { HEAD, SUIT } from './world';
import { clamp } from './kit';

/** Something solid that moves by itself. `half` stretches it along z, for things longer than they are wide; without `push` it does not give way. */
export interface Body { p: T.Vector3; r: number; h?: number; half?: number; push?: (x: number, z: number) => void }
const N = new T.Vector3(), W = new T.Vector3();
/** How much room somebody takes up. */
const girth = (a: Actor) => (a.human ? .44 : clamp(Math.min(a.size.x, a.size.z) * .55, .16, .8));

/** Keeps the visitor, the people, the animals and the machines from walking through one another. */
export class Bodies {
  private quiet = new WeakMap<object, number>();
  constructor(private g: Game) {}
  /** Whoever can move steps aside; whoever cannot is walked round. */
  update(dt: number) {
    const g = this.g, w = g.w, A = w.actors, p = g.player; for (const a of A) if (a.ready) a.r ||= girth(a);
    for (let i = 0; i < A.length; i++) { const a = A[i]; if (!a.ready || a.s.bob) continue; for (let j = i + 1; j < A.length; j++) { const b = A[j]; if (!b.ready || b.s.bob) continue; const P = a.root.position, Q = b.root.position, dx = Q.x - P.x, dz = Q.z - P.z, m = a.r + b.r, q = dx * dx + dz * dz; if (q > m * m || q < 1e-6 || Math.abs(P.y - Q.y) > 1.4) continue; const d = Math.sqrt(q), k = (m - d) * 6; if (!a.fixed) a.shove(-dx / d * k + dz / d * .4, -dz / d * k - dx / d * .4); if (!b.fixed) b.shove(dx / d * k - dz / d * .4, dz / d * k + dx / d * .4); } }
    const B = g.board; if (B && !B.on) for (const a of A) if (a.ready && !a.s.bob && !a.fixed) { const P = a.root.position; W.copy(P); if (B.keep(W, a.r)) { const x = (W.x - P.x) * 6, z = (W.z - P.z) * 6; a.shove(x - z * .4, z + x * .4); } }
    if (g.mode !== 'play') return; const mine = g.board?.on ? .5 : .4; this.hull = g.board?.on ? g.board.hull : []; let hit = false;
    for (const a of A) if (a.ready && !a.s.bob) hit = this.meet(a.root.position, a.r + mine, a.human ? 2 : a.size.y, 0, a.fixed ? undefined : (x, z) => a.shove(x, z), a, dt) || hit;
    for (const b of w.bodies) hit = this.meet(b.p, b.r + mine, b.h ?? 2, b.half ?? 0, b.push, b, dt) || hit;
    if (hit) w.collide(p.pos, SUIT, HEAD);
  }
  /** The board under the visitor, as circles along it. */
  private hull: [number, number, number][] = [];
  private meet(c: T.Vector3, r: number, h: number, half: number, push: ((x: number, z: number) => void) | undefined, who: object, dt: number) {
    const g = this.g, p = g.player, V = p.vel, dz0 = p.pos.z - c.z; N.set(c.x - p.pos.x, 0, half ? -(dz0 - clamp(dz0, -half, half)) : c.z - p.pos.z); let d = Math.hypot(N.x, N.z);
    // on a board, whichever part of it is in deepest
    if (this.hull.length && d < r + 1.8) { const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), mine = r - .5; for (const [k, wide, o] of this.hull) { const x = c.x - p.pos.x - fx * k - fz * o, z0 = p.pos.z + fz * k - fx * o - c.z, z = half ? -(z0 - clamp(z0, -half, half)) : -z0, q = Math.hypot(x, z); if (mine + wide - q > r - d) { N.set(x, 0, z); d = q; r = mine + wide; } } } if (d > r || p.pos.y > c.y + h * .85 || c.y > p.pos.y + 2.2) return false;
    if (d < 1e-3) { N.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); d = 1e-3; } else N.divideScalar(d); const into = V.x * N.x + V.z * N.z, deep = r - d, sp = Math.hypot(V.x, V.z);
    if (push) {
      // aside, to whichever side of the way ahead they already are, and a little onwards
      let sx = -N.z, sz = N.x; if (sp > .2) { const s = V.x * N.z - V.z * N.x; W.set(V.z / sp, 0, -V.x / sp); const k = s > 0 ? -1 : 1; sx = W.x * k; sz = W.z * k; if (sx * N.x + sz * N.z < 0) { sx = -sx; sz = -sz; } }
      const k = clamp(1.3 + Math.max(0, into) * .45, 1.3, 4.6); push((sx * .8 + N.x * .6) * k, (sz * .8 + N.z * .6) * k);
    }
    const out = push && into < .3 ? .15 : 1; p.pos.x -= N.x * deep * out; p.pos.z -= N.z * deep * out; if (into > 0) { const b = into > 4 ? 1.3 : 1; V.x -= N.x * into * b; V.z -= N.z * into * b; }
    if (into > 2.2 && (this.quiet.get(who) ?? 0) < g.clock) { this.quiet.set(who, g.clock + 1.6); g.sound.hit('land', { k: clamp(into / 14, .15, .7), rate: 1.3 }); p.sv -= Math.min(1.6, into * .2); const a = who as Actor; if (a.human && a.voice) g.sound.say(into > 6 ? 'Oh! Careful.' : 'Oh!', a.voice); } void dt; return true;
  }
}
