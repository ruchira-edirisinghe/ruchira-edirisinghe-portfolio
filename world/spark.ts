import type { Game } from './engine/game';

/** The pointer: a ring that says what a click will do, and a little stardust behind it. */
export class Spark {
  c = document.createElement('canvas'); ring = document.createElement('div'); private x = this.c.getContext('2d')!; private p: { x: number; y: number; vx: number; vy: number; t: number; l: number; s: number; c: string }[] = []; private raf = 0; private last = 0; private at = { x: -99, y: -99, rx: -99, ry: -99, d: 0 }; private word = '';
  constructor(private g: Game) {
    this.c.className = 'spark'; this.ring.className = 'cur'; this.ring.innerHTML = '<i></i><span></span>'; document.body.append(this.c, this.ring); const fit = () => { this.c.width = innerWidth; this.c.height = innerHeight; }; fit(); addEventListener('resize', fit);
    addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const a = this.at; a.d += Math.hypot(e.clientX - a.x, e.clientY - a.y); a.x = e.clientX; a.y = e.clientY; if (a.rx < 0) { a.rx = a.x; a.ry = a.y; } const over = e.target === g.canvas || !!(e.target as HTMLElement).closest?.('#gate'); this.ring.classList.toggle('on', e.target === g.canvas); if (over && a.d > 26 && !g.reduce) { a.d = 0; this.add(a.x, a.y, 1, 14, .7); } });
    document.addEventListener('pointerleave', () => this.ring.classList.remove('on'));
  }
  private add(x: number, y: number, n: number, v: number, l: number) { const tint = getComputedStyle(document.documentElement).getPropertyValue('--w') || '#ffd59a'; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (.4 + Math.random()); this.p.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, l: l * (.6 + Math.random() * .7), s: 1.5 + Math.random() * 3.2, c: Math.random() < .4 ? '#fff' : tint }); } if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.step); } }
  burst(x: number, y: number, big: boolean) { if (!this.g.reduce) this.add(x, y, big ? 26 : 10, big ? 170 : 90, big ? .9 : .6); this.ring.classList.remove('hit'); void this.ring.offsetWidth; this.ring.classList.add('hit'); }
  private step = (now: number) => {
    const dt = Math.min(.04, (now - this.last) / 1000), c = this.x; this.last = now; c.clearRect(0, 0, this.c.width, this.c.height); c.globalCompositeOperation = 'lighter';
    this.p = this.p.filter((q) => (q.t += dt) < q.l); for (const q of this.p) { q.vy += 70 * dt; q.vx *= 1 - 2.2 * dt; q.vy *= 1 - 2.2 * dt; q.x += q.vx * dt; q.y += q.vy * dt; const k = 1 - q.t / q.l, s = q.s * k * (.75 + .25 * Math.sin(q.t * 30)); c.globalAlpha = k; c.fillStyle = q.c; c.beginPath(); c.moveTo(q.x, q.y - s * 1.9); c.quadraticCurveTo(q.x, q.y, q.x + s * 1.9, q.y); c.quadraticCurveTo(q.x, q.y, q.x, q.y + s * 1.9); c.quadraticCurveTo(q.x, q.y, q.x - s * 1.9, q.y); c.quadraticCurveTo(q.x, q.y, q.x, q.y - s * 1.9); c.fill(); }
    this.raf = this.p.length ? requestAnimationFrame(this.step) : 0; if (!this.raf) c.clearRect(0, 0, this.c.width, this.c.height);
  };
  frame() {
    const a = this.at, h = this.g.hover, m = this.g.mode; if (a.x < 0) return; a.rx += (a.x - a.rx) * .32; a.ry += (a.y - a.ry) * .32; this.ring.style.transform = `translate(${a.rx}px,${a.ry}px)`;
    const w = m !== 'play' && m !== 'gate' ? '' : h?.kind === 'item' ? `${h.i.verb} ${h.i.name}` : this.g.w?.phys.holding ? 'Throw' : h?.kind === 'toy' ? 'Grab' : h?.kind === 'me' ? 'Say hi' : ''; if (w !== this.word) { this.word = w; this.ring.classList.toggle('big', !!w); if (w) { this.ring.lastElementChild!.textContent = w; this.g.sound.hit('hover', { k: .35, wait: .12 }); } }
  }
}
