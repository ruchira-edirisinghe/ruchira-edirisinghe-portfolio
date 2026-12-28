import { Color } from 'three';

/** A pale sheet of the next world's own light, drawn over everything while one world is swapped for another. */
export class Veil {
  el = document.createElement('div'); private n = 0; private slow = 0;
  constructor() { this.el.className = 'veil'; this.el.setAttribute('aria-hidden', 'true'); this.el.hidden = true; this.el.innerHTML = '<b></b><i></i>'; document.body.append(this.el); }
  /** Bleaches the picture; resolves once nothing of it is left. */
  cover(tint: string, name: string, s: number) {
    const n = ++this.n, e = this.el; e.style.background = '#' + new Color(tint).lerp(new Color('#fffaf6'), .8).getHexString(); e.firstElementChild!.textContent = name; e.classList.remove('slow'); this.progress(0); e.style.transition = 'none'; e.style.opacity = '0'; e.hidden = false; void e.offsetWidth; e.style.transition = `opacity ${s}s cubic-bezier(.4,0,.8,.6)`; e.style.opacity = '1';
    // only a world that takes its time gets to show that it is on its way
    clearTimeout(this.slow); this.slow = window.setTimeout(() => n === this.n && e.classList.add('slow'), s * 1000 + 700); return new Promise<void>((f) => setTimeout(f, s * 1000 + 20));
  }
  progress(f: number) { this.el.style.setProperty('--p', String(f)); }
  /** Lets the new world come up through it. */
  clear(s: number) { const n = ++this.n, e = this.el; clearTimeout(this.slow); e.classList.remove('slow'); e.style.transition = `opacity ${s}s cubic-bezier(.3,0,.3,1)`; e.style.opacity = '0'; setTimeout(() => { if (n === this.n) e.hidden = true; }, s * 1000); }
}
