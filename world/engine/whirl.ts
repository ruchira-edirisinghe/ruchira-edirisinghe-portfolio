import { Whirl, type Go } from './whirl.gl';

/** The whirlpool's canvas over the page, drawn from a worker where the browser can. */
export class Passage {
  el = document.createElement('canvas'); private w?: Worker; private here?: Whirl; private wait: Record<string, () => void> = {};
  constructor() {
    this.el.className = 'whirl'; this.el.setAttribute('aria-hidden', 'true'); this.el.hidden = true; document.body.append(this.el); const heard = (m: string) => this.wait[m]?.();
    if ('transferControlToOffscreen' in this.el && typeof Worker === 'function') { try { this.w = new Worker(new URL('./whirl.worker.ts', import.meta.url), { type: 'module' }); this.w.onmessage = (e) => heard(e.data); const c = this.el.transferControlToOffscreen(); this.w.postMessage({ canvas: c }, [c]); return; } catch { /* drawn on this thread instead */ } } this.here = new Whirl(this.el, heard);
  }
  private hear(m: string) { return new Promise<void>((f) => { const x = setTimeout(f, 20000); this.wait[m] = () => { clearTimeout(x); f(); }; }); }
  /** Winds the given picture into the hole; resolves once it is gone. */
  enter(g: Omit<Go, 'w' | 'h'>, k = 1) { const s = Math.min(devicePixelRatio, 1.5) * k, go = { ...g, w: Math.round(innerWidth * s), h: Math.round(innerHeight * s) }, p = this.hear('in'); this.el.hidden = false; this.el.style.transition = 'none'; this.el.style.opacity = '1'; this.w ? this.w.postMessage({ go }, [g.frame]) : this.here!.go(go); return p; }
  /** Flies out of the far end; resolves when everything is white. */
  leave() { const p = this.hear('white'); this.w ? this.w.postMessage({ end: true }) : this.here!.end(); return p; }
  clear(s = 1) { this.el.style.transition = `opacity ${s}s ease-out`; this.el.style.opacity = '0'; setTimeout(() => (this.el.hidden = true), s * 1000); }
}
