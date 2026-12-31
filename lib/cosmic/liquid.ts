/* ════════════════════════════════════════
   liquid.ts - the liquid space stage, as the intro and the page transition
   use it (lib/cosmic/intro.ts, lib/cosmic/transition.ts).

   The drawing (liquid-core.ts) happens in a worker with the canvas handed
   over to it, and so do its tweens: whatever the page is busy with, the liquid
   keeps its frame rate. Where a worker can't draw (older Safari), the same
   code runs in the page.
   ════════════════════════════════════════ */
import type { Bar, Ease, LiquidCore, Msg, Reply, Scene, Values } from './liquid-core';
import { isLite } from '@/lib/lite';
import { logoBox, MARKS, type Mark } from './liquid-shared';

export { logoBox, PALETTES } from './liquid-shared';

const env = () => ({ vw: window.innerWidth, vh: window.innerHeight, dpr: window.devicePixelRatio || 1 });
const canWork = (c: HTMLCanvasElement) => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && 'transferControlToOffscreen' in c && typeof createImageBitmap === 'function';

export class LiquidStage {
  onFirstFrame?: () => void;
  onLost?: () => void;
  /** The progress thread's box (CSS px, from the top left). */
  bar: Bar | null = null;
  private send: (m: Msg, move?: Transferable[]) => void;
  private stop: () => void;
  private wait = new Map<number, () => void>();
  private id = 0;
  private dead = false;
  /** Drawn in a worker, which takes bitmaps but no canvases. */
  private away = false;
  private img: HTMLImageElement | null = null;
  private rasterW = 0;

  /** A stage, or null if this browser can't draw one. */
  static async create(canvas: HTMLCanvasElement, mark: Mark): Promise<LiquidStage | null> {
    if (isLite()) return null; // a screen full of liquid is more than such a machine can draw (lib/lite.ts)
    try {
      if (canWork(canvas)) return new LiquidStage(canvas, mark, null);
      return new LiquidStage(canvas, mark, (await import('./liquid-core')).LiquidCore);
    } catch (e) {
      if (process.env.NODE_ENV !== 'production') console.warn('[liquid] no stage:', e);
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, private mark: Mark, Core: typeof LiquidCore | null) {
    if (Core) {
      const core = new Core(canvas, mark, env(), (r) => queueMicrotask(() => this.hear(r)));
      this.send = (m) => core.handle(m);
      this.stop = () => core.handle({ t: 'end' });
    } else {
      const w = new Worker(new URL('./liquid.worker.ts', import.meta.url), { type: 'module' }), off = canvas.transferControlToOffscreen();
      w.onmessage = (e: MessageEvent<Reply>) => this.hear(e.data);
      w.onerror = () => this.hear({ t: 'lost' });
      w.postMessage({ t: 'open', canvas: off, mark, env: env() }, [off]);
      this.away = true;
      this.send = (m, move = []) => w.postMessage(m, move);
      this.stop = () => { w.postMessage({ t: 'end' }); setTimeout(() => w.terminate(), 400); };
    }
    const img = new Image();
    img.src = MARKS[mark].src;
    img.decode().then(() => { this.img = img; return this.raster(); }).catch(() => { /* the liquid flows without the mark */ });
  }

  private hear(r: Reply) {
    if (r.t === 'first') this.onFirstFrame?.();
    if (r.t === 'done') { this.wait.get(r.id)?.(); this.wait.delete(r.id); }
    if (r.t === 'lost' && !this.dead) { this.dead = true; this.onLost?.(); this.wait.forEach((f) => f()); this.wait.clear(); }
  }
  private ask(m: (id: number) => Msg): Promise<void> {
    if (this.dead) return Promise.resolve();
    return new Promise((f) => { const id = ++this.id; this.wait.set(id, f); this.send(m(id)); });
  }

  /** The two scenes on screen (`mix` pours a into b), with values that change in the same frame. */
  show(a: Scene, b: Scene = a, v?: Partial<Values>) { this.send({ t: 'show', a, b, v }); }
  set(v: Partial<Values>) { this.send({ t: 'set', v }); }
  /** Moves values over ms. Resolves when they're there, or something else took them over. */
  to(v: Partial<Values>, ms: number, ease: Ease = 'sine', delay = 0) { return this.ask((id) => ({ t: 'to', id, v, ms, ease, delay })); }
  /** Lets values drift towards a goal that keeps changing, `rate` of the way a second. */
  chase(v: Partial<Values>, rate: number) { this.send({ t: 'chase', v, rate }); }
  /** Bakes skies ahead, a slice at a time. */
  prebake(list: number[]) { return this.ask((id) => ({ t: 'bake', id, list })); }
  /** Resolves once a frame with everything sent so far is drawn. */
  frame() { return this.ask((id) => ({ t: 'ping', id })); }
  run(on: boolean) { this.send({ t: 'run', on }); }

  /** A photo as the scene called 'photo'. */
  async image(img: HTMLImageElement) { const b = await this.pixels(img, 'none'); this.send({ t: 'photo', img: b }, b instanceof HTMLElement ? [] : [b]); }

  /** Fits the stage and the mark to the window. */
  layout() {
    const box = logoBox(this.mark, window.innerWidth, window.innerHeight), r = this.bar;
    this.send({ t: 'size', env: env(), bar: r && { left: r.left, top: r.top, width: r.width, height: r.height } });
    if (this.img && Math.abs(box.w - this.rasterW) > this.rasterW * 0.2) this.raster().catch(() => { /* the mark it has stays */ });
    return box;
  }

  destroy() {
    this.dead = true;
    this.wait.forEach((f) => f());
    this.wait.clear();
    this.stop();
  }

  private async pixels(src: HTMLImageElement | HTMLCanvasElement, premultiplyAlpha: PremultiplyAlpha) {
    try { return await createImageBitmap(src, { imageOrientation: 'flipY', premultiplyAlpha }); } catch { if (!this.away) return src as HTMLCanvasElement; }
    // no such options, or no room for it: the same by hand (and if that fails too, the liquid flows without)
    const c = document.createElement('canvas'), w = 'naturalWidth' in src ? src.naturalWidth : src.width, h = 'naturalHeight' in src ? src.naturalHeight : src.height, x = c.getContext('2d')!;
    c.width = w; c.height = h; x.scale(1, -1); x.drawImage(src, 0, -h);
    return createImageBitmap(c);
  }

  /** Draws the mark twice: crisp (its own colours) and blurred (for the drops). */
  private async raster() {
    const img = this.img!, m = MARKS[this.mark], box = logoBox(this.mark, window.innerWidth, window.innerHeight);
    this.rasterW = box.w;
    const dw = Math.round(Math.min(2048, box.w * Math.min(window.devicePixelRatio || 1, 2))), dh = Math.round((dw * m.h) / m.w), pad = Math.round(dh * 0.35);
    const draw = (blur: number) => {
      const c = document.createElement('canvas');
      c.width = dw + pad * 2;
      c.height = dh + pad * 2;
      const ctx = c.getContext('2d')!;
      if (blur) {
        ctx.filter = `blur(${blur}px)`;
        if (ctx.filter === 'none' || !ctx.filter) {
          // No canvas filters (older Safari): blur by shrinking and growing.
          const s = document.createElement('canvas');
          s.width = Math.max(8, Math.round(c.width / (blur * 0.6)));
          s.height = Math.max(4, Math.round(c.height / (blur * 0.6)));
          const sc = s.getContext('2d')!;
          sc.drawImage(img, (pad / c.width) * s.width, (pad / c.height) * s.height, (dw / c.width) * s.width, (dh / c.height) * s.height);
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(s, 0, 0, c.width, c.height);
          return c;
        }
      }
      ctx.drawImage(img, pad, pad, dw, dh);
      return c;
    };
    const [crisp, blur] = await Promise.all([this.pixels(draw(0), 'premultiply'), this.pixels(draw(dh * 0.07), 'premultiply')]);
    if (!this.dead) this.send({ t: 'mark', crisp, blur, letterH: dh }, [crisp, blur].filter((b) => !(b instanceof HTMLElement)) as ImageBitmap[]);
  }
}
