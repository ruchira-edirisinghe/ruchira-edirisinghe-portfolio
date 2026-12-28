import { Whirl, type Go } from './whirl.gl';

/** The passage's canvas over the page, drawn from a worker where the browser can. */
export class Passage {
  el = document.createElement('canvas'); private w?: Worker; private here?: Whirl; private heard = () => {}; private n = 0;
  constructor() {
    this.el.className = 'whirl'; this.el.setAttribute('aria-hidden', 'true'); this.el.hidden = true; document.body.append(this.el);
    if ('transferControlToOffscreen' in this.el && typeof Worker === 'function') { try { this.w = new Worker(new URL('./whirl.worker.ts', import.meta.url), { type: 'module' }); this.w.onmessage = () => this.heard(); const c = this.el.transferControlToOffscreen(); this.w.postMessage({ canvas: c }, [c]); return; } catch { /* drawn on this thread instead */ } } this.here = new Whirl(this.el, () => this.heard());
  }
  /** Melts the given picture into the next world's light; resolves once it covers everything. */
  enter(g: Omit<Go, 'w' | 'h'>, k = 1) { this.n++; const s = Math.min(devicePixelRatio, 1) * k, go = { ...g, w: Math.round(innerWidth * s), h: Math.round(innerHeight * s) }; this.el.hidden = false; this.el.style.transition = 'none'; this.el.style.opacity = '1'; return new Promise<void>((f) => { const x = setTimeout(f, 1500); this.heard = () => { clearTimeout(x); f(); }; this.w ? this.w.postMessage({ go }, [g.frame]) : this.here!.go(go); }); }
  clear(s = .5) { const n = ++this.n; this.el.style.transition = `opacity ${s}s ease-out`; this.el.style.opacity = '0'; setTimeout(() => { if (n !== this.n) return; this.el.hidden = true; this.w ? this.w.postMessage({ stop: true }) : this.here?.stop(); }, s * 1000); }
}
