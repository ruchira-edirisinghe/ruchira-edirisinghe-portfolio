import * as T from 'three';
import type { Game } from './game';
import { clamp, lerp } from './kit';

/** Something to ride up and jump off. It starts at x, z, runs `L` along its heading and is `h(d)` high after `d` metres. */
export interface Ramp { x: number; z: number; ry: number; w: number; L: number; y: number; h: (d: number) => number; /** How much harder than its slope it throws. */ pop?: number }
/** A pipe or an edge to slide along, from one end to the other. */
export interface Rail { a: T.Vector3; b: T.Vector3; name: string; /** How thick the pipe is, from its middle. */ r: number }
/** A ring in the air to go through. */
export interface Ring { p: T.Vector3; ry: number; r: number; hit?: () => void }
interface Turn { dir: 1 | -1; u: number; T: number; more: boolean }

const TAU = Math.PI * 2, ease = (u: number) => u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u) * .55 + u * .45;
const TIMES = ['', '', 'Double ', 'Triple ', 'Quadruple '];
/** What the same moves are called on each thing there is to ride, and on foot. */
const NAMES = {
  foot: { front: 'Front flip', back: 'Backflip', spin: 'full twist', deck: 'Star jump' },
  snow: { front: 'Front flip', back: 'Backflip', spin: 'spin', deck: 'Iron cross' },
  water: { front: 'Front roll', back: 'Back roll', spin: 'spin', deck: 'Board flip' },
  skate: { front: 'Front flip', back: 'Backflip', spin: 'spin', deck: 'Kickflip' },
  hover: { front: 'Front flip', back: 'Backflip', spin: 'orbit', deck: 'Barrel roll' },
  carpet: { front: 'Loop forward', back: 'Loop back', spin: 'whirl', deck: 'Carpet roll' },
  brush: { front: 'Front flip', back: 'Backflip', spin: 'swirl', deck: 'Brush roll' },
  panel: { front: 'Front flip', back: 'Backflip', spin: 'orbit', deck: 'Panel flip' },
};
const WORTH = { front: 300, back: 350, spin: 200, deck: 150 };
type Move = keyof typeof WORTH;

/**
 * Everything that happens between leaving the ground and coming back to it: flips,
 * spins, turns of the board, slides along rails and rings to fly through. Each one
 * is worth something, and is forgotten again as soon as it has been shown.
 */
export class Tricks {
  private flip: Turn | null = null; private spin: Turn | null = null; private deck: Turn | null = null; private did: Record<Move, number> = { front: 0, back: 0, spin: 0, deck: 0 };
  private was = false; private from = new T.Vector3(); private peak = 0; private low = 0; private slope: { r: Ramp; s: number } | null = null; private px = new T.Vector3(); private stick0: number | null = null; private sparkle = 0;
  /** Seconds left on the floor after a fall. */
  down = 0; private lay = 0; private rail: { r: Rail; t: number; v: number; L: number; m: number; d: T.Vector3 } | null = null; private side = 0; private wait = 0;
  /** From 0 to 1 while the board turns under the rider. */
  get roll() { return this.deck ? ease(this.deck.u) * this.deck.dir : 0; }
  get busy() { return !!(this.flip || this.spin || this.deck); }
  get tucked() { return !!this.flip; }
  get starred() { return !!this.deck; }
  get sliding() { return !!this.rail; }
  constructor(private g: Game) {}
  reset() { this.flip = this.spin = this.deck = this.rail = this.slope = null; this.down = this.side = this.wait = 0; this.was = false; this.clear(); }
  private clear() { this.did = { front: 0, back: 0, spin: 0, deck: 0 }; }
  private get names() { const b = this.g.board; return NAMES[b?.on ? (b.kind === 'wheels' ? b.skin : b.kind) : 'foot']; }

  /** How long until the ground comes back up. */
  private left() {
    const g = this.g, p = g.player, G = (g.board?.on ? 15 : 18) * g.w.gravity; for (let t = .06; t < 4; t += .06) { const y = p.pos.y + p.vel.y * t - G * t * t / 2, x = p.pos.x + p.vel.x * t, z = p.pos.z + p.vel.z * t; if (y <= (g.board?.on ? g.board.base(x, z, y + .3) : g.w.floor(x, z, y + .3))) return t; } return 4;
  }
  /** A key pressed in the air. True if it became a trick. */
  press(code: string) {
    const g = this.g; if (!g.player.air || this.rail || this.down > 0 || g.mode !== 'play') return false; const m = code === 'KeyW' || code === 'ArrowUp' ? 'front' : code === 'KeyS' || code === 'ArrowDown' ? 'back' : code === 'KeyA' || code === 'ArrowLeft' ? 'left' : code === 'KeyD' || code === 'ArrowRight' ? 'right' : code === 'Space' ? 'deck' : ''; if (!m) return false;
    const k = m === 'front' || m === 'back' ? 'flip' : m === 'deck' ? 'deck' : 'spin', now = this[k], dir = m === 'back' || m === 'right' ? -1 : 1; if (now) { if (now.dir === dir) now.more = true; return true; }
    const t = this.left(); if (t < .34) return false; this[k] = { dir, u: 0, T: clamp(t * .86, .3, k === 'flip' ? .72 : .6), more: false }; g.sound.hit('air', { k: .5, rate: k === 'flip' ? 1.1 : 1.5 }); return true;
  }
  /** Remembers the slope underfoot, and says how fast it throws whoever has just run out of it. */
  launch(gy: number) {
    const g = this.g, p = g.player, on = g.w.rampAt(p.pos.x, p.pos.z, p.pos.y), last = this.slope; const top = on && last && on.r === last.r && last.s > .22 && on.s < .06 && p.speed > 6; if (on && !top) { this.slope = { r: on.r, s: on.s }; return 0; } if (!last) return 0; this.slope = null; if (!top && p.pos.y < gy + .22) return 0;
    const r = last.r, v = (p.vel.x * Math.sin(r.ry) + p.vel.z * Math.cos(r.ry)) * last.s; if (v < .4) return 0; g.sound.hit('air', { k: .7, rate: 1.2 }); return Math.min(10.5, v * (r.pop ?? 1.15) * (g.board?.on ? 1 : 1.35) + .5) * Math.sqrt(Math.max(.45, g.w.gravity));
  }
  /** Follows one flight. Called once a frame, after the visitor has moved. */
  update(dt: number) {
    const g = this.g, p = g.player, w = g.w; this.wait -= dt; if (this.down > 0) { this.down -= dt; const k = Math.exp(-dt * 3.2); p.vel.x *= k; p.vel.z *= k; }
    if (p.air && !this.was) { this.from.copy(p.pos); this.peak = p.pos.y; this.low = p.pos.y; this.stick0 = Math.hypot(g.stick.x, g.stick.y) > .4 ? Math.atan2(g.stick.x, g.stick.y) : null; if (!this.busy) this.clear(); }
    if (p.air) {
      this.peak = Math.max(this.peak, p.pos.y); const m = Math.hypot(g.stick.x, g.stick.y), a = Math.atan2(g.stick.x, g.stick.y); if (m < .3) this.stick0 = null; else if (m > .6 && (this.stick0 === null || Math.abs(Math.atan2(Math.sin(a - this.stick0), Math.cos(a - this.stick0))) > 1)) { this.stick0 = a; this.press(Math.abs(g.stick.x) > Math.abs(g.stick.y) ? (g.stick.x < 0 ? 'KeyA' : 'KeyD') : g.stick.y > 0 ? 'KeyW' : 'KeyS'); }
      for (const r of w.rings) { const fx = Math.sin(r.ry), fz = Math.cos(r.ry), a0 = (this.px.x - r.p.x) * fx + (this.px.z - r.p.z) * fz, a1 = (p.pos.x - r.p.x) * fx + (p.pos.z - r.p.z) * fz; if (a0 * a1 > 0 || Math.abs(a0 - a1) > 3) continue; const u = a0 / (a0 - a1 || 1), x = lerp(this.px.x, p.pos.x, u) - r.p.x, z = lerp(this.px.z, p.pos.z, u) - r.p.z, y = lerp(this.px.y, p.pos.y, u) + .85 - r.p.y; if (Math.hypot(x, y, z) < r.r) { r.hit?.(); g.sound.hit('found', { k: .9 }); g.puffs.burst(r.p, { n: 40, glow: true, color: g.def(w.id).tint, size: .1, spread: 4.5, up: 1.5, life: .9, r: r.r }); g.ui.points('Through the ring', 250); } }
      if (!this.rail && p.vel.y < .6 && this.wait < 0) this.catch();
    }
    this.px.copy(p.pos);
    for (const k of ['flip', 'spin', 'deck'] as const) { const t = this[k]; if (!t) continue; t.u += dt / t.T * (p.air ? 1 : 3); if (t.u < 1) continue; this.did[k === 'flip' ? (t.dir > 0 ? 'front' : 'back') : k]++; if (t.more && p.air && this.left() > .32) { t.u = 0; t.more = false; t.T = clamp(this.left() * .86, .3, t.T); g.sound.hit('air', { k: .5, rate: 1.3 }); } else this[k] = null; if (!p.air) this.award(); }
    if (this.busy && p.air && (this.sparkle -= dt) < 0) { this.sparkle = .03; g.puffs.burst({ x: p.pos.x, y: p.pos.y + .8, z: p.pos.z }, { n: 1, glow: true, color: g.def(w.id).tint, size: .08, spread: .9, up: .2, life: .6, r: .5 }); }
    if (!p.air && this.was) this.landed(); this.was = p.air; this.side = lerp(this.side, this.rail && g.board?.on ? 1 : 0, clamp(dt * 12));
  }
  private landed() {
    const g = this.g, p = g.player; if ([this.flip, this.spin, this.deck].some((t) => t && t.u < .7)) { this.fall(); return; }
    const up = this.peak - Math.max(this.low, p.pos.y), far = Math.hypot(p.pos.x - this.from.x, p.pos.z - this.from.z); if (up > 2.2) g.ui.points(`Big air, ${up.toFixed(1)} m`, Math.round(up * 5) * 10); if (far > 11) g.ui.points(`Long jump, ${Math.round(far)} m`, Math.round(far) * 10); if (!this.busy) this.award();
  }
  /** Shows what was done in the air, now that it has been landed. */
  private award() {
    const g = this.g, N = this.names; let n = 0; for (const k of Object.keys(this.did) as Move[]) { const c = this.did[k]; if (!c) continue; n++; g.ui.points(k === 'spin' ? `${c * 360} ${N.spin}` : (TIMES[Math.min(c, 4)] + (c > 1 ? N[k].toLowerCase() : N[k])), Math.round(WORTH[k] * c * (.75 + c * .25) / 10) * 10); } if (!n) return; this.clear(); g.puffs.burst(g.player.pos, { n: 18, glow: true, color: g.def(g.w.id).tint, size: .07, spread: 3, up: 1.6, life: .7, r: .4 }); g.sound.hit('coin', { k: .7 }); if (!g.board?.on && g.player.speed < 1) g.player.actor?.gesture('Cheer', 1);
  }
  /** Came down before the turn was finished. */
  private fall() { const g = this.g; this.lay = this.flip ? ease(this.flip.u) * this.flip.dir * TAU : 0; this.flip = this.spin = this.deck = null; this.clear(); this.down = 1.25; g.boost.off(); g.sound.hit(g.board?.on && g.board.kind === 'water' ? 'splash' : 'crate', { k: .9, rate: .8 }); g.view.kick = .16; g.ui.points('Wipeout', 0); }

  /** Takes hold of a rail that is passing under the feet. */
  private catch() {
    const g = this.g, p = g.player; for (const r of g.w.rails) { D.subVectors(r.b, r.a); const L = D.length(); D.divideScalar(L); const t = P.subVectors(p.pos, r.a).dot(D); if (t < -.2 || t > L - .3) continue; P.copy(r.a).addScaledVector(D, clamp(t, 0, L)); const dy = p.pos.y - P.y; if (dy > .3 || dy < -.45 || Math.hypot(p.pos.x - P.x, p.pos.z - P.z) > .75) continue; const v = p.vel.x * D.x + p.vel.z * D.z; if (Math.abs(v) < 1.2) continue; this.rail = { r, t, v: Math.sign(v) * Math.max(4.5, Math.abs(v)), L, m: 0, d: D.clone() }; g.sound.hit('clang', { k: .6, rate: 1.4 }); return; }
  }
  /** Moves the visitor along the rail. True while there is one underfoot. */
  slide(dt: number, hop: boolean) {
    const q = this.rail; if (!q) return false; const g = this.g, p = g.player; q.t += q.v * dt; q.m += Math.abs(q.v) * dt; const off = q.t < 0 || q.t > q.L; p.pos.copy(q.r.a).addScaledVector(q.d, clamp(q.t, 0, q.L)); p.vel.set(q.d.x * q.v, 0, q.d.z * q.v); p.speed = Math.abs(q.v); const want = Math.atan2(p.vel.x, p.vel.z); p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * clamp(dt * 10);
    g.puffs.burst({ x: p.pos.x, y: p.pos.y + .04, z: p.pos.z }, { n: 2, glow: true, color: '#ffc46a', size: .045, spread: 1.6, up: 1.3, life: .4, r: .08 }); if (!off && !hop) { p.air = true; return true; }
    this.rail = null; this.wait = .35; p.wish = 0; p.vel.y = hop ? 5 : 2.6; p.air = true; this.from.copy(p.pos); this.low = p.pos.y; this.peak = p.pos.y; g.sound.hit('jump', { k: .6 }); if (q.m > 1.5) g.ui.points(`${q.r.name}, ${Math.round(q.m)} m`, Math.round(q.m) * 20); return false;
  }
  /** Turns the body over, round its own middle. */
  apply(root: T.Object3D) {
    const p = this.g.player; let a = this.flip ? ease(this.flip.u) * this.flip.dir * TAU : 0, drop = 0; const s = (this.spin ? ease(this.spin.u) * this.spin.dir * TAU : 0) + this.side * 1.25;
    if (this.down > 0) { const u = 1 - this.down / 1.25, flat = this.lay >= 0 ? 1.42 : -1.42, i = clamp(u / .22), o = clamp((u - .62) / .38), on = i * i * (3 - 2 * i) * (1 - o * o * (3 - 2 * o)); a = u < .22 ? lerp(this.lay, this.lay > Math.PI ? TAU + flat : this.lay < -Math.PI ? -TAU + flat : flat, i) : flat * on; drop = on * .5; }
    if (!a && Math.abs(s) < .001) return; const h = .85; Q.setFromAxisAngle(P.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), a).multiply(S.setFromAxisAngle(UP, s)); P.set(root.position.x - p.pos.x, root.position.y - p.pos.y - h, root.position.z - p.pos.z).applyQuaternion(Q); root.position.set(p.pos.x + P.x, p.pos.y + h - drop + P.y, p.pos.z + P.z); root.quaternion.premultiply(Q);
  }
}
const UP = new T.Vector3(0, 1, 0), P = new T.Vector3(), D = new T.Vector3(), Q = new T.Quaternion(), S = new T.Quaternion();
