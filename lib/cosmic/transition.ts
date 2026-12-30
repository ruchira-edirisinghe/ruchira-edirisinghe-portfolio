/* ════════════════════════════════════════
   transition.ts - the short page transition (markup:
   components/cosmic/PageTransitionOverlay.tsx, styles: styles/cosmic.css),
   drawn on the intro's liquid stage (lib/cosmic/liquid.ts).

   The intro's liquid, in about a second each way, and a different sky every
   time (one of the stage's PALETTES, never the one before). On a click the
   page floods from the bottom up with the sky the last transition left,
   while drops gather in the middle into the RE monogram. While the
   destination loads, that liquid pours into a new sky and the monogram sets,
   both at its real readiness,
   with its tagline under it (held long enough to read, TAG_MS). Then a sheen
   sweeps the monogram and the liquid drains off from the bottom up onto the
   new page, the tagline fading as the surface passes it.

     click -> flood (~1.05 s) -> navigate -> hold until the destination's
     above-the-fold images and critical work are ready -> drain (~1.2 s)

   Back/forward and other route changes the click handler didn't see start
   already flooded (before paint) and go straight to hold and drain. A full
   reload that isn't a session's first page starts covered from the head
   script (.pt-cover) and does the same, waiting on the page's initial load.
   The hold is capped (HOLD_CAP_MS) on top of the manager's own timeouts, so a
   slow asset never strands the visitor. The stage is set up, and the two skies
   the next transition needs are baked, when the browser is idle. It draws and
   tweens in a thread of its own, so the router rendering the next page doesn't
   hold it up, and a slow frame never skips an animation ahead. Without
   WebGL, or with reduced motion, a plain panel fades in and out with the
   monogram on it; the light version (lib/lite.ts) adds streaks of light and a
   moon going round the monogram (lite-sky.ts).
   ════════════════════════════════════════ */
import { calm } from '@/lib/lite';
import { cover, onTagline, reveal, setTagline, whenRevealed } from './controller';
import { collectImages, collectInitial, startLoad, type LoadingProgressManager } from './progress';
import { liteMotion, moon, warp } from './lite-sky';
import { LiquidStage, logoBox, PALETTES } from './liquid';

const IN_MS = 1050;
const OUT_MS = 1220;
const MIN_HOLD_MS = 280; // long enough for the pour and the monogram to register
const HOLD_CAP_MS = 6000;
const TAG_MS = 1000; // the destination's tagline stays up at least this long, to be read
const FORM_COVERED = 0.32; // how far the monogram has gathered once the page is flooded

type Phase = 'idle' | 'covering' | 'holding' | 'revealing';
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Any sky but `not`. */
const otherSky = (not: number) => (not + 1 + Math.floor(Math.random() * (PALETTES.length - 1))) % PALETTES.length;

/* Scrolling is held while the cover is up by swallowing the gestures and keys
   that scroll, not with `overflow: hidden`: toggling that on <html>/<body>
   throws the page back to the top in mobile Safari and Chrome on Android
   (lib/scroll-lock.ts), which showed through the flood as a jump to the top
   before the next page opened. */
const SCROLL_KEYS = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown']);
const swallow = (e: Event) => { if (e.cancelable) e.preventDefault(); };
const swallowKeys = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (SCROLL_KEYS.has(e.key)) swallow(e);
};
let scrollHeld = false;
function holdScroll(on: boolean) {
  if (on === scrollHeld) return;
  scrollHeld = on;
  if (on) {
    window.addEventListener('wheel', swallow, { passive: false });
    window.addEventListener('touchmove', swallow, { passive: false });
    window.addEventListener('keydown', swallowKeys);
  } else {
    window.removeEventListener('wheel', swallow);
    window.removeEventListener('touchmove', swallow);
    window.removeEventListener('keydown', swallowKeys);
  }
}

export class PageTransitions {
  private phase: Phase = 'idle';
  private load: LoadingProgressManager | null = null;
  private routed = false;
  private covered: Promise<void> = Promise.resolve();
  private reduce = calm();
  /** The light version's own way in and out (ms): a little longer than a plain fade, and in real time however slow the frames. */
  private light = liteMotion();
  private stage: LiquidStage | null = null;
  private making: Promise<void> | null = null;
  /** The sky the last transition left, and the one the next will pour into (baked ahead). */
  private sky = Math.floor(Math.random() * PALETTES.length);
  private next = otherSky(this.sky);
  private idleId = 0;
  private alive = true;
  /** When the destination's tagline came up (0: none yet, or the page has none). */
  private tagAt = 0;
  private offTag: () => void;
  private offIntro: () => void = () => {};

  constructor(private root: HTMLElement, private push: (href: string) => void) {
    // Timed from when it first appears (a page re-rendering sets it again).
    this.offTag = onTagline((t) => { this.tagAt = !t ? 0 : this.tagAt || performance.now(); });
    this.layout();
    window.addEventListener('resize', this.layout);
    // When the browser has nothing better to do, and not under the intro.
    const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500));
    this.offIntro = whenRevealed(() => { this.idleId = idle(() => { if (this.alive) void this.ensure(); }, { timeout: 4000 }); });
  }

  get busy() { return this.phase !== 'idle'; }

  /** Sets the stage up the first time it's needed (there is none without WebGL or with reduced motion). */
  private ensure() {
    return (this.making ??= (async () => {
      const s = this.reduce ? null : await LiquidStage.create(this.root.querySelector<HTMLCanvasElement>('.pt-gl')!, 'monogram');
      if (!this.alive) { s?.destroy(); return; }
      if (s) {
        s.onFirstFrame = () => this.root.classList.add('is-gl');
        s.onLost = () => {
          this.stage = null;
          this.root.classList.remove('is-gl');
          this.root.classList.add('no-gl');
          this.set('--f', this.phase === 'idle' ? 0 : 1);
        };
        this.stage = s;
        // Baked while nothing is happening, so a click never waits on a sky.
        void s.prebake([this.sky, this.next]);
      } else this.root.classList.add('no-gl');
      if (this.light) this.root.querySelector('.pt-fallback')!.prepend(warp(12), moon());
      this.layout();
    })());
  }

  /** Keeps the stage and the tagline (under the monogram) fitted to the window. */
  private layout = () => {
    const box = this.stage?.layout() ?? logoBox('monogram', window.innerWidth, window.innerHeight);
    this.root.style.setProperty('--mono-top', `${box.y.toFixed(1)}px`);
    this.root.style.setProperty('--mono-bottom', `${(box.y + box.h).toFixed(1)}px`);
    this.root.style.setProperty('--mono-w', `${box.w.toFixed(1)}px`);
  };

  /** A link was clicked: flood, then navigate. */
  go(href: string) {
    if (this.busy) { this.push(href); return; }
    this.phase = 'covering';
    this.covered = this.ensure().then(() => {
      this.begin('covering', { in: 0, form: 0 });
      const s = this.stage;
      if (!s) return this.tween(this.light ? 280 : this.reduce ? 150 : IN_MS, (k) => this.set('--f', k));
      void s.to({ form: FORM_COVERED }, IN_MS, 'cubicOut');
      return s.to({ in: 1 }, IN_MS, 'cubic');
    }).then(() => {
      if (!this.alive) return;
      this.root.dataset.state = 'holding';
      this.push(href);
    });
  }

  /** The route changed (from the layout, before paint). */
  routeChanged() {
    if (this.phase === 'idle') {
      // Back/forward or a programmatic change: be flooded already.
      this.covers();
    }
    if (this.routed) return;
    this.routed = true;
    this.covered.then(() => this.hold(false));
  }

  /** A full page load that isn't the session's first (.pt-cover from the head script). The 3D world
   *  (world/main.ts) has more to wait for, and longer. */
  initial({ tasks = [], cap }: { tasks?: { name: string; work: Promise<unknown>; weight?: number }[]; cap?: number } = {}) {
    this.covers();
    this.routed = true;
    for (const t of tasks) this.load?.add(t.name, t.work, t.weight, cap);
    this.hold(true, cap);
  }

  /** Flooded already. The plain cover is up at once, until the liquid has drawn a frame. */
  private covers() {
    this.root.classList.add('is-wait');
    this.set('--f', 1);
    this.begin('holding', { in: 1, form: FORM_COVERED });
    void this.ensure().then(() => {
      if (this.phase === 'idle' || !this.stage) return;
      this.scenes({ in: 1, form: FORM_COVERED });
      return this.stage.frame();
    }).then(() => this.root.classList.remove('is-wait'));
  }

  private scenes(v: { in: number; form: number }) {
    const s = this.stage;
    if (!s) return;
    s.show(this.sky, this.next, { mix: 0, out: 0, flash: 0, angle: Math.random() * Math.PI * 2, ...v });
    s.run(true);
  }

  private begin(phase: Phase, v: { in: number; form: number }) {
    this.phase = phase;
    this.routed = false;
    cover();
    setTagline(null);
    this.load = startLoad();
    this.root.dataset.state = phase;
    this.set('--p', 0);
    document.documentElement.classList.add('pt-busy');
    holdScroll(true);
    this.scenes(v);
  }

  private async hold(initial: boolean, cap = HOLD_CAP_MS) {
    if (!this.alive || !this.load) return;
    const load = this.load;
    this.phase = 'holding';
    this.root.dataset.state = 'holding';
    // Let the destination render a frame, then see what's on its first screen.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (initial) collectInitial(load); else collectImages(load);
    load.seal();
    const start = performance.now();
    await new Promise<void>((resolve) => {
      let shown = 0, last = start;
      const step = () => {
        if (!this.alive) return resolve();
        const now = performance.now();
        const dt = Math.min(0.034, (now - last) / 1000);
        last = now;
        const s = load.state;
        const goal = s.complete ? 1 : Math.min(s.progress, 0.99);
        shown += (goal - shown) * Math.min(1, dt * 7);
        this.set('--p', shown);
        this.stage?.chase({ mix: inOut(shown), form: FORM_COVERED + (1 - FORM_COVERED) * shown }, 16);
        const t = now - start;
        const read = !this.tagAt || now - this.tagAt >= TAG_MS;
        if ((s.complete && t >= MIN_HOLD_MS && shown > 0.985 && read) || t > cap) return resolve();
        requestAnimationFrame(step);
      };
      step();
    });
    this.set('--p', 1);
    void this.stage?.to({ mix: 1, form: 1 }, 120, 'sineOut');
    this.open();
  }

  private async open() {
    if (!this.alive) return;
    this.phase = 'revealing';
    this.root.dataset.state = 'revealing';
    reveal();
    holdScroll(false); // like .re-open: scrolling during the drain isn't ignored
    const s = this.stage;
    if (s) {
      void s.to({ flash: 1 }, OUT_MS / 1.8, 'linear');
      void s.to({ form: 0.6 }, OUT_MS, 'quadIn');
      await s.to({ out: 1 }, OUT_MS, 'cubic');
    } else await this.tween(this.light ? 420 : this.reduce ? 200 : OUT_MS, (k) => this.set('--f', 1 - k));
    if (!this.alive) return;
    this.stage?.run(false);
    if (this.stage) this.set('--f', 0);
    // This sky stays for the next flood; pick (and bake) the one after.
    this.sky = this.next;
    this.next = otherSky(this.sky);
    void this.stage?.prebake([this.next]);
    this.phase = 'idle';
    this.root.dataset.state = 'idle';
    document.documentElement.classList.remove('pt-busy', 'pt-cover');
  }

  private set(name: string, v: number) { this.root.style.setProperty(name, v.toFixed(4)); }

  /** Runs fn(0-1) over ms, one frame at a time. A long frame (the router
   *  rendering the next page) counts as a short one, so the animation plays
   *  out in full rather than jumping ahead. */
  private tween(ms: number, fn: (k: number) => void) {
    return new Promise<void>((resolve) => {
      let t = 0, last = performance.now();
      const frame = (now: number) => {
        if (!this.alive) return resolve();
        t += Math.min(this.light ? 90 : 34, now - last);
        last = now;
        const k = Math.min(1, t / ms);
        fn(k);
        if (k < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }

  destroy() {
    this.alive = false;
    holdScroll(false);
    this.offTag();
    this.offIntro();
    window.cancelIdleCallback?.(this.idleId);
    window.removeEventListener('resize', this.layout);
    this.stage?.destroy();
  }
}
