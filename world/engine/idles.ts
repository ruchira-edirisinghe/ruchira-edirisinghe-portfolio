import * as T from 'three';
import type { Game } from './game';
import { Painted } from './shapes';
import { clamp } from './kit';

/** What there is room for, by how far the arms go out. */
const CLOSE = ['Look', 'Check'], NEAR = ['Rock', 'Juggle', 'Kick', 'Jog'], WIDE = ['Stretch', 'Dance', 'Guitar', 'Balance'], CALM = new Set(['Look', 'Check', 'Rock']);
/** The juggling: every hand throws once a second, and what it throws is in the air for this long. */
const AIR = 1.12, V = new T.Vector3(), A = new T.Vector3(), B = new T.Vector3(), I = new T.Matrix4();
const ease = (k: number) => { k = clamp(k); return k * k * (3 - 2 * k); };

function planets() {
  const o = new T.Group(), one = (r: number, color: (y: number) => string, ring?: string) => { const k = new Painted(); k.add(new T.SphereGeometry(r, 26, 18), (_, y) => color(y / r)); if (ring) k.add(new T.TorusGeometry(r * 1.55, r * .13, 6, 40).scale(1, 1, .35), ring, 0, 0, 0, [Math.PI / 2 - .35, 0, 0]); o.add(k.done()); };
  one(.062, (y) => (Math.abs(y - .1) < .16 ? '#ffe1a8' : Math.abs(y + .45) < .14 ? '#c9622a' : '#f0923f'), '#ffd98a'); one(.066, (y) => (Math.abs(y) > .8 ? '#ffffff' : Math.sin(y * 9) > .3 ? '#3aa86a' : '#2f7fd8')); one(.058, (y) => (Math.sin(y * 13) > .55 ? '#ffd0ec' : '#b06be0')); return o;
}

/**
 * What the visitor does while nobody tells them anything: a look round, a stretch, a
 * little dance, three planets to juggle. Any step ends it at once, and the ones with
 * the arms out are left for places that have the room.
 */
export class Idles {
  now = ''; private t = 0; private len = 0; private next = 5; private last: string[] = []; private o?: T.Group; private beat = -1;
  constructor(private g: Game) {}
  /** Has to be asked every frame; gives the move to play, or nothing. */
  step(dt: number, still: boolean, riding?: 'Ride' | 'SkiStand' | 'Rug'): string {
    const g = this.g, a = g.player.actor!; if (!still || g.mode !== 'play' || a.busy > 0) { this.stop(); return ''; }
    if (this.now) { this.t += dt; if (this.t < this.len) { this.extras(); return this.now; } this.stop(); this.next = 2.5 + Math.random() * 3; }
    if ((this.next -= dt) > 0) return ''; const all = (riding ? { Ride: ['RideLook', 'RideSway'], SkiStand: ['SkiLook'], Rug: ['RugLook'] }[riding] : this.room()).filter((n) => a.acts[n] && (riding || !g.reduce || CALM.has(n))), pool = all.filter((n) => !this.last.includes(n)), n = (pool.length ? pool : all)[Math.floor(Math.random() * (pool.length || all.length))]; if (!n) return '';
    this.last = [n, ...this.last].slice(0, 4); this.now = n; this.t = 0; this.beat = -1; this.len = a.acts[n].getClip().duration; return n;
  }
  /** Straight back to standing, and a few seconds of peace first. */
  stop() { if (this.o) this.o.visible = false; this.now = ''; this.next = 5; }
  private room() {
    const g = this.g, p = g.player.pos, free = (r: number) => { V.copy(p); g.w.collide(V, r, 1.5); g.board?.keep(V, r); return Math.hypot(V.x - p.x, V.z - p.z) < .02 && !g.w.actors.some((q) => Math.hypot(q.root.position.x - p.x, q.root.position.z - p.z) < r + .4); }; return [...CLOSE, ...(free(.62) ? NEAR : []), ...(free(.82) ? WIDE : [])];
  }
  private extras() {
    const g = this.g, t = this.t, k = t / this.len, at = (n: number) => { const b = Math.floor(n); if (b === this.beat) return false; this.beat = b; return true; };
    if (this.now === 'Kick' && at(k / .42) && this.beat === 1) { const p = g.player; g.puffs.burst(V.set(p.pos.x + Math.sin(p.yaw) * .42, p.pos.y + .08, p.pos.z + Math.cos(p.yaw) * .42), { n: 7, color: '#cfc6b4', k: .35, size: .11, spread: .3, up: .5, life: .6, v: A.set(Math.sin(p.yaw) * 1.1, 0, Math.cos(p.yaw) * 1.1) }); g.sound.step(g.under(), true); }
    if (this.now === 'Jog' && k > .08 && k < .9 && at(k * 12)) g.sound.step(g.under()); if (this.now === 'Juggle') this.juggle(t);
  }
  /** Three planets go from hand to hand, well in front of the helmet. */
  private juggle(t: number) {
    const a = this.g.player.actor!, R = a.root; if (!this.o) { this.o = planets(); this.o.traverse((x) => x.layers.enable(1)); } if (this.o.parent !== R) R.add(this.o); this.o.visible = true; R.updateMatrixWorld(true); I.copy(R.matrixWorld).invert(); const on = Math.min(ease((t - .55) / .3), 1 - ease((t - this.len + .85) / .3)), hand = (l: boolean, v: T.Vector3) => { (l ? a.bones.handslotl : a.bones.handslotr).getWorldPosition(v).applyMatrix4(I); v.y += .13; v.z += .03; return v; };
    this.o.children.forEach((b, i) => {
      // throw number j leaves the left hand when it is even, and the same planet comes round every third throw
      const j = Math.floor(((t - .25) / .5 - i) / 3) * 3 + i, s = t - (.25 + j * .5), l = ((j % 2) + 2) % 2 === 0, u = clamp(s / AIR); hand(l, A); hand(!l, B); b.position.lerpVectors(A, B, u < 1 ? u : 1); const h = 4 * u * (1 - u); b.position.y += h * .62; b.position.z += Math.pow(h, .55) * .34; b.rotation.set(.3, t * 2.4 + i, .25); b.scale.setScalar(Math.max(.001, on));
      if (u < 1 && s < .04 && on > .5) this.g.sound.hit('ball', { k: .05, rate: 1.9, wait: .1 });
    });
  }
}
