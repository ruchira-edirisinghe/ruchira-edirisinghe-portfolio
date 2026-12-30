import type * as T from 'three';
import type { Game } from './game';
import { clamp } from './kit';

/** What a face can do. The first ones move the mouth, and only one of those is on at a time. */
export type Look = 'joy' | 'wow' | 'calm' | 'ouch' | 'ah' | 'oo' | 'firm';
type Brow = 'up' | 'down' | 'worry';
const MOUTH: Look[] = ['joy', 'wow', 'calm', 'ouch', 'ah', 'oo', 'firm'], BROW: Record<Look, Brow | undefined> = { joy: 'up', wow: 'up', calm: undefined, ouch: 'down', ah: undefined, oo: 'up', firm: 'down' };

/**
 * The visitor's face. It smiles when there is nothing else to do, and otherwise
 * goes along with whatever is happening: jumps, falls, drinks, talk and speed.
 */
export class Face {
  private now: Record<string, number> = {}; private want: Record<string, number> = {}; private held?: Look; private left = 0; private blink = 2; private look = 0; private glance = 3; private idle = 0; private fell = 0;
  /** Which of its looks is on, for checks. */ get on() { return MOUTH.find((n) => (this.now[n] ?? 0) > .5) ?? 'smile'; }
  constructor(private g: Game) {}
  /** Something happened: this look, for so long. */
  feel(l: Look, secs = 1.3) { this.held = l; this.left = secs; }
  /** The look that goes with what is going on, and how far the eyes are closed. */
  private mood(t: number): [Look | null, number] {
    const g = this.g, p = g.player, k = g.tricks, talk = (s: number): Look | null => (Math.sin(t * s) + Math.sin(t * s * .43 + 1) > .3 ? 'ah' : Math.sin(t * s * .71) > .5 ? 'oo' : null);
    if (k.down > 0) return [k.down > .5 ? 'ouch' : 'calm', k.down > .7 ? .85 : 0]; if (g.meal) return g.meal.face; if (g.mode === 'dive' || g.mode === 'travel') return ['wow', 0];
    if (this.left > 0 && this.held) return [this.held === 'ah' ? talk(15) : this.held, this.held === 'joy' ? .28 : this.held === 'ouch' ? .6 : 0];
    if (g.mode === 'play') { if (p.air) return k.busy ? ['wow', 0] : p.vel.y > 1 ? ['oo', 0] : ['wow', 0]; if (k.sliding) return ['firm', .15]; if (g.boost.k > .4 && p.speed > 3) return [g.board?.on ? 'joy' : 'firm', g.board?.on ? .2 : .1]; if (g.board?.on && p.speed > 5) return [null, 0]; }
    if (g.mode === 'talk') return [Math.sin(t * .9) > .55 ? 'calm' : Math.sin(t * .53 + 2) > .8 ? 'oo' : null, 0]; if (this.idle > 24 && this.idle % 24 < 2.2) return ['wow', this.idle % 24 > .5 ? .9 : .3]; return [this.idle > 7 ? 'calm' : null, 0];
  }
  update(dt: number, t: number) {
    const g = this.g, a = g.player.actor, ms = a?.moods; if (!a || !ms?.length) return; this.left -= dt; const still = g.mode === 'play' && g.player.speed < .2 && !g.player.air; this.idle = still ? this.idle + dt : 0; if (g.player.air) this.fell = Math.max(this.fell, -g.player.vel.y); else { if (this.fell > 9.5 && g.tricks.down <= 0) this.feel('ouch', .55); this.fell = 0; }
    if ((a.cur === 'Wave' || a.cur === 'Hail') && this.left <= 0) this.feel('ah', .2); if ((a.cur === 'Cheer' || a.cur === 'Dance' || a.cur === 'Guitar') && this.left <= 0) this.feel('joy', .3);
    const [m, shut] = this.mood(t), W = this.want; for (const n of MOUTH) W[n] = +(n === m); const b = m && BROW[m]; W.up = +(b === 'up'); W.down = +(b === 'down') * .9; W.worry = this.idle > 24 && this.idle % 24 < 2.2 ? .6 : 0;
    if ((this.blink -= dt) < -.13) this.blink = 1.6 + Math.random() * 3.6; W.blink = this.blink < 0 ? 1 : shut; if ((this.glance -= dt) < 0) { this.glance = .7 + Math.random() * 2.6; this.look = Math.random() < .5 || !still && g.mode !== 'talk' ? 0 : Math.random() * 2 - 1; } W.left = clamp(this.look); W.right = clamp(-this.look);
    for (const n in W) { const v = this.now[n] ?? 0, d = W[n] - v; this.now[n] = Math.abs(d) < .002 ? W[n] : v + d * (1 - Math.exp(-dt * (n === 'blink' ? 34 : n === 'left' || n === 'right' ? 26 : 15))); }
    for (const o of ms) { const D = o.morphTargetDictionary!, I = o.morphTargetInfluences!; for (const n in this.now) if (D[n] !== undefined) I[D[n]] = this.now[n]; }
  }
}
export type Moods = T.Mesh[];
