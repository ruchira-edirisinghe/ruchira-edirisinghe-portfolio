import type { Game } from './engine/game';

const R = 56, DEAD = .1, buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* not every phone may */ } };

/**
 * The phone's controls. The pad appears under the thumb wherever it lands on the
 * left, and follows when the thumb goes too far, so nobody has to look for it. The
 * rest of the screen turns the view, both at once if wanted, and two fingers zoom.
 */
export class Touch {
  private id = -1; private ox = 0; private oy = 0; private t0 = 0; private live = false; private x = 0; private y = 0; private latch = false; private idle = 0; private lit = '';
  private fast!: HTMLElement; /** Seconds since the view was last turned by hand. */ free = 9;
  constructor(private g: Game, private pad: HTMLElement, buttons: { jump: HTMLElement; boost: HTMLElement }) {
    const { jump, boost } = buttons, k = g.keys; this.fast = boost;
    const hold = (b: HTMLElement, on: () => void, off: () => void) => { let id = -1; b.addEventListener('pointerdown', (e) => { if (id >= 0) return; id = e.pointerId; b.setPointerCapture(id); b.classList.add('on'); buzz(8); on(); }); const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; b.classList.remove('on'); off(); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('contextmenu', (e) => e.preventDefault()); };
    hold(jump, () => { k.add('Space'); if (!g.tricks.press('Space')) g.player.wish = .14; }, () => k.delete('Space'));
    // held for as long as it is wanted, or tapped to keep going until the thumb leaves the pad
    let at = 0, was = false; hold(boost, () => { at = performance.now(); was = this.latch; this.latch = false; k.add('ShiftLeft'); }, () => { if (performance.now() - at < 260 && !was) this.latch = true; else k.delete('ShiftLeft'); });
  }
  /** A finger on the left takes the pad. */
  down(e: PointerEvent) {
    if (e.pointerType !== 'touch' || this.id >= 0 || this.g.mode !== 'play' || e.clientX > innerWidth * .46 || e.clientY < innerHeight * .34) return false;
    this.id = e.pointerId; this.g.canvas.setPointerCapture(this.id); this.ox = e.clientX; this.oy = e.clientY; this.t0 = performance.now(); this.live = false; return true;
  }
  move(e: PointerEvent) {
    if (e.pointerId !== this.id) return false; let dx = e.clientX - this.ox, dy = e.clientY - this.oy, l = Math.hypot(dx, dy); if (!this.live) { if (l < 7) return true; this.live = true; this.pad.classList.add('live'); }
    if (l > R * 1.3) { const k = 1 - R * 1.3 / l; this.ox += dx * k; this.oy += dy * k; dx = e.clientX - this.ox; dy = e.clientY - this.oy; l = Math.hypot(dx, dy); }
    const v = Math.min(1, l / R), a = Math.pow(Math.max(0, (v - DEAD) / (1 - DEAD)), 1.2); this.x = l ? dx / l * a : 0; this.y = l ? -dy / l * a : 0;
    const s = this.pad.style; s.setProperty('--x', `${this.ox}px`); s.setProperty('--y', `${this.oy}px`); s.setProperty('--dx', `${l ? dx / l * v * R : 0}px`); s.setProperty('--dy', `${l ? dy / l * v * R : 0}px`); s.setProperty('--a', `${Math.atan2(dx, -dy)}rad`); return true;
  }
  up(e: PointerEvent) { if (e.pointerId !== this.id) return false; const tap = !this.live && performance.now() - this.t0 < 280 && e.type === 'pointerup'; this.drop(); if (tap) this.g.tap(e.clientX, e.clientY); return true; }
  drop() { this.id = -1; this.live = false; this.x = this.y = 0; this.pad.classList.remove('live'); this.pad.style.cssText = ''; }
  /** Evens out the thumb and keeps the view behind whoever is walking. */
  tick(dt: number) {
    const s = this.g.stick, k = 1 - Math.exp(-dt * (this.id < 0 ? 26 : 18)); s.x += (this.x - s.x) * k; s.y += (this.y - s.y) * k; if (this.id < 0 && Math.hypot(s.x, s.y) < .03) s.x = s.y = 0; const m = Math.hypot(s.x, s.y); this.free += dt;
    if (this.latch) { this.idle = m > .2 || this.g.goal ? 0 : this.idle + dt; if (this.idle > .35) { this.latch = false; this.g.keys.delete('ShiftLeft'); } } else this.idle = 0;
    const lit = (m > RUN ? 'r' : '') + (this.latch ? 'b' : ''); if (lit !== this.lit) { if (lit.includes('r') && !this.lit.includes('r')) buzz(6); this.lit = lit; this.pad.classList.toggle('run', lit.includes('r')); this.fast.classList.toggle('kept', lit.includes('b')); }
    if (m > .3 && this.free > 1.1 && this.g.mode === 'play' && s.y > -.35) { const p = this.g.player, v = this.g.view; let d = (p.yaw - v.yaw) % (Math.PI * 2); if (this.g.board?.on) d = 0; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; v.yaw += d * (1 - Math.exp(-dt * .75 * m)); }
  }
}
/** How far the thumb has to go before walking turns into running. */
export const RUN = .74;
