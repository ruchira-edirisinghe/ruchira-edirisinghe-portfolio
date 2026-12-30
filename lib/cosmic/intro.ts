/* ════════════════════════════════════════
   intro.ts - the intro on a visitor's first page of a session (markup:
   components/cosmic/CosmicPreloader.tsx, styles: styles/cosmic.css), drawn on
   the liquid stage (lib/cosmic/liquid.ts).

     loading   the screen is liquid space. As the page really loads
               (LoadingProgressManager) it pours from one scene into the next,
               the WebGL liquid texture loader's morph: a violet nebula, the
               Webb photo of the Carina Nebula's Cosmic Cliffs, a cyan and
               magenta nebula, then the site's own calm navy. Meanwhile drops
               of liquid glass gather into the RUCHIRA EDIRISINGHE logotype
     loaded    the letters set into the real logo, the page's tagline (from
               <Preloader tagline>) under them, and a sheen sweeps them
     drain     the liquid drains off the screen from the bottom up, past the
               logo, uncovering the page as its entrance (preloader:reveal)
               plays

   The stage draws and tweens in a thread of its own, so a page busy loading
   behind it never holds it up. One pour runs at a time, and the next starts only
   once the real progress has passed its share, so a slow load holds on a
   flowing scene and a fast one still gets the whole sequence (MORPH_S each).
   The percentage and the logo follow whichever is behind, the load or the
   pours, so they never get ahead of what is real or of what is on screen.
   Skip goes straight to the drain; a watchdog opens the page whatever
   happens. With reduced motion it is a still nebula and logo, then a fade;
   without WebGL, the plain logo on the dark sky. The light version
   (lib/lite.ts) has streaks of light flying past that logo and a rocket on the
   loading line instead (lite-sky.ts).
   ════════════════════════════════════════ */
import { gsap } from 'gsap';
import { cover, reveal } from './controller';
import { collectInitial, startLoad, type LoadState } from './progress';
import { MAIN_ROUTES, warmSite } from './warm';
import { LiquidStage, logoBox } from './liquid';
import { calm, isLite } from '@/lib/lite';
import { liteMotion, rocket, warp } from './lite-sky';

const KEY = 're-intro';
const MORPH_S = 1.15; // one pour from scene to scene
const WATCHDOG_MS = 20000; // nothing can hold the intro longer than this
const PHOTO = { sm: '/Images/intro/cosmic-cliffs-sm.webp', lg: '/Images/intro/cosmic-cliffs.webp' };

/** The scenes, in order: palettes (lib/cosmic/liquid.ts) or the photo. */
const SEQUENCE: (number | 'photo')[] = [0, 'photo', 1, 3];
const STATUS = ['Charting the void', 'Through the Cosmic Cliffs', 'Bending starlight', 'Ready for launch'];

/** What else to wait for. The 3D world (world/main.ts) loads itself behind the same intro. */
export interface IntroOptions {
  tasks?: { name: string; work: Promise<unknown>; weight?: number }[];
  /** Fetch the other pages too (the website does). */
  warm?: boolean;
  watchdog?: number;
}

export function runIntro(root: HTMLElement, options: IntroOptions = {}): () => void {
  const { tasks = [], warm = true, watchdog: limit = WATCHDOG_MS } = options;
  const html = document.documentElement;
  const q = <T extends Element>(sel: string) => root.querySelector(sel) as T;
  const meta = q<HTMLElement>('.cz-meta');
  const num = q<HTMLElement>('.cz-num');
  const track = q<HTMLElement>('.cz-track');
  const status = q<HTMLElement>('.cz-status');
  const skip = q<HTMLButtonElement>('.cz-skip');
  const credit = q<HTMLElement>('.cz-credit');
  const tag = q<HTMLElement>('.cz-tag');
  const reduce = calm(), light = liteMotion();

  let alive = true;
  // Slow frames (the page hydrating, images decoding) don't skip the
  // timelines ahead: past 50 ms a frame counts as 33 ms, so every pour and
  // the drain play out in full.
  gsap.ticker.lagSmoothing(50, 33);
  try { sessionStorage.setItem(KEY, '1'); } catch { /* private mode: it just plays again */ }
  cover();

  // ── The stage ──
  let stage: LiquidStage | null = null;
  // The tagline sits under the logo, wherever the stage puts it.
  const onResize = () => {
    if (stage) stage.bar = track.getBoundingClientRect();
    const box = stage?.layout() ?? logoBox('logotype', window.innerWidth, window.innerHeight);
    root.style.setProperty('--logo-bottom', `${(box.y + box.h).toFixed(1)}px`);
  };
  onResize();
  window.addEventListener('resize', onResize);

  // ── Real progress ──
  const load = startLoad();
  let state: LoadState = load.state;
  const unsub = load.subscribe((s) => { state = s; });
  collectInitial(load);
  // The other pages' models, music, code and first-screen images, so the
  // visit never stalls on them later (it waits on them for a few seconds at most).
  // (not on a machine that has its hands full with this page alone)
  if (warm && !isLite()) load.add('the rest of the site', warmSite(MAIN_ROUTES), 2);
  for (const t of tasks) load.add(t.name, t.work, t.weight, limit);

  // The photo is one of the scenes: the load waits for it like any image. A
  // teal nebula takes its place if it hasn't come in by then.
  const photoImg = new Image();
  let hasPhoto = false;
  if (!reduce && !isLite()) {
    photoImg.decoding = 'async';
    photoImg.src = window.innerWidth * (window.devicePixelRatio || 1) > 1100 ? PHOTO.lg : PHOTO.sm;
    load.add('nebula photo', photoImg.decode());
  }
  requestAnimationFrame(() => load.seal());

  if (light) {
    root.classList.add('lt');
    q('.cz-fallback').before(warp());
    track.appendChild(rocket());
  }

  const steps = reduce ? 1 : SEQUENCE.length;
  let settled = false; // whether there is a stage, or never will be
  void LiquidStage.create(q<HTMLCanvasElement>('.cz-gl'), 'logotype').then((s) => {
    settled = true;
    if (!alive) { s?.destroy(); return; }
    if (!s) { root.classList.add('no-gl'); return; }
    stage = s;
    s.onFirstFrame = () => root.classList.add('is-gl');
    s.onLost = () => { stage = null; root.classList.remove('is-gl'); root.classList.add('no-gl'); };
    onResize();
    s.show(SEQUENCE[0], SEQUENCE[0], { in: 1, ...(reduce ? { speed: 0, fx: 0, form: 1 } : {}) });
    s.run(true);
    if (reduce) return;
    // The other skies are baked a slice a frame, so no pour waits on one.
    void s.prebake(SEQUENCE.filter((x): x is number => x !== 'photo'));
    photoImg.decode().then(() => s.image(photoImg)).then(() => { hasPhoto = true; }).catch(() => {});
  });

  let step = 0, pouring = false, pourAt = 0;
  /** Pours the next scene in. */
  function pour(on: LiquidStage) {
    const next = step + 1;
    pouring = true;
    pourAt = performance.now();
    on.show(SEQUENCE[step], SEQUENCE[next], { mix: 0, angle: Math.random() * Math.PI * 2 });
    root.classList.toggle('is-photo', SEQUENCE[next] === 'photo' && hasPhoto);
    swap(status, STATUS[next], 0.9);
    void on.to({ mix: 1 }, MORPH_S * 1000).then(() => { step = next; pouring = false; });
  }

  /** Crossfades the status line: the old rises away through a blur as the new rises in. */
  function swap(slot: HTMLElement, text: string, duration: number) {
    const old = Array.from(slot.children).filter((el) => !el.classList.contains('is-out')) as HTMLElement[];
    const el = document.createElement('i');
    el.textContent = text;
    slot.appendChild(el);
    // (the browser's own animations: they keep running while the page is busy)
    const ms = duration * 1000, up = [{ opacity: 0, transform: 'translateY(45%)' }, { opacity: 1, transform: 'none' }];
    el.animate(up, { duration: ms, easing: 'cubic-bezier(.33, 1, .68, 1)', fill: 'both' });
    for (const o of old) {
      o.classList.add('is-out');
      o.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-45%)' }], { duration: ms * 0.7, easing: 'ease-in', fill: 'both' }).onfinish = () => o.remove();
    }
  }

  /** The count: a plain count up, one number at a time. */
  let numShown = 0;
  function count(v: number) {
    if (v === numShown) return;
    numShown = v;
    num.textContent = String(v);
  }

  let shown = 0, sent = -1, raf = 0, last = 0, said = 0;
  const tick = (now: number) => {
    if (!alive) return;
    // A long frame counts as a short one, so nothing jumps ahead (or gets skipped).
    // (the light version keeps to the clock: there, long frames are the rule)
    const dt = last ? Math.min(light ? 0.12 : 0.034, (now - last) / 1000) : 0.016;
    last = now;
    // Smoothed, but never ahead of the real state, and 100% only when complete.
    const goal = state.complete ? 1 : Math.min(state.progress, 0.99);
    shown += (goal - shown) * Math.min(1, dt * (light ? 7 : reduce ? 30 : 4.5));
    if (goal === 1 && shown > 0.997) shown = 1;

    // The next pour once the load has passed its share.
    const owed = steps > 1 ? Math.floor(shown * (steps - 1) + 1e-6) : 0;
    if (stage && !pouring && step < owed) pour(stage);
    // Nothing pours in the light version, but it says where we are all the same.
    const place = light ? Math.floor(shown * (SEQUENCE.length - 1) + 1e-6) : 0;
    if (place > said) swap(status, STATUS[(said = place)], 0.5);

    // What's on screen: the load, held back to the pours.
    const poured = steps === 1 || (settled && !stage) ? 1 : (step + (pouring ? Math.min(0.98, (now - pourAt) / (MORPH_S * 1000)) : 0)) / (steps - 1) + 0.2;
    const p = Math.min(shown, poured);
    // Counts up a step at a time towards it, never skipping a number by much.
    const target = p >= 1 ? 100 : Math.floor(p * 100);
    const pct = Math.min(target, numShown + Math.max(1, Math.round((target - numShown) * 0.25)));
    root.style.setProperty('--p', p.toFixed(4));
    count(pct);
    meta.setAttribute('aria-valuenow', String(pct));
    // The logo gathers on its own soft curve, so it never jumps with the load,
    // and the thread flows to the progress rather than stepping to it.
    if (stage && Math.abs(p - sent) > 0.002) {
      sent = p;
      if (!reduce) stage.chase({ form: 0.06 + 0.94 * p }, 2.2);
      stage.chase({ prog: p }, reduce ? 30 : 3.5);
    }

    if (shown === 1 && numShown === 100 && settled && (!stage || (step === steps - 1 && !pouring))) finish();
    else raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  // ── Loaded: the letters set, then the liquid drains away ──
  let played = false;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  function finish() {
    if (played || !alive) return;
    played = true;
    cancelAnimationFrame(raf);
    root.style.setProperty('--p', '1');
    count(100);
    void stage?.to({ prog: 1 }, 400, 'sineOut');
    root.classList.add('is-loaded');

    if (!stage || reduce) { fade(0.15); return; }
    void stage.to({ form: 1 }, 550, 'sineOut');
    void stage.to({ flash: 1 }, 950, 'sine', 120);
    void stage.to({ barOn: 0 }, 500, 'sineIn', 480);
    gsap.to([meta, skip, credit], { opacity: 0, duration: 0.45, delay: 0.5, ease: 'sine.out' });
    // (the drain ends the intro)
    leaving = setTimeout(() => drain(), 950);
  }

  /** The liquid drains off the screen, uncovering the page. */
  function drain(duration = 1.45) {
    if (!alive || root.classList.contains('is-leaving')) return;
    reveal();
    root.classList.add('is-leaving');
    if (!stage) { fade(0); return; }
    void stage.to({ out: 1 }, duration * 1000).then(done);
    void stage.to({ form: 0.55 }, duration * 750, 'sineIn');
    gsap.to(tag, { opacity: 0, y: -8, duration: duration * 0.4, delay: duration * 0.2, ease: 'sine.in' });
  }

  /** Without the liquid (or with reduced motion): a plain fade. */
  function fade(delay: number) {
    reveal();
    root.classList.add('is-leaving');
    if (light) {
      // Past the logo and out: the browser plays it, however busy the page opening behind it is.
      const time = { duration: 520, delay: delay * 1000, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'both' as const };
      q('.cz-fallback').animate({ transform: ['translate(-50%, -50%)', 'translate(-50%, -50%) scale(1.14)'] }, time);
      root.animate({ opacity: [1, 0] }, time).onfinish = done;
      return;
    }
    gsap.to(root, { opacity: 0, duration: 0.45, delay, ease: 'power1.out', onComplete: done });
  }

  /** Skip, or the watchdog: straight to the drain. */
  function leave() {
    if (!alive || root.classList.contains('is-leaving')) return;
    played = true;
    cancelAnimationFrame(raf);
    root.classList.add('is-loaded');
    clearTimeout(leaving);
    gsap.to([meta, skip, credit, tag], { opacity: 0, duration: 0.25 });
    void stage?.to({ barOn: 0 }, 300);
    if (!stage || reduce) { fade(0); return; }
    drain(1.1);
  }

  function done() {
    if (!alive) return;
    // Focus back to the page if it was on the overlay (the Skip button).
    if (root.contains(document.activeElement)) {
      const main = document.querySelector('main') as HTMLElement | null;
      if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
    }
    // Hidden, not removed: the node is React's (.czr is display: none without .intro).
    html.classList.remove('intro');
    cleanup();
  }

  function cleanup() {
    alive = false;
    gsap.ticker.lagSmoothing(500, 33); // GSAP's default, for the rest of the site
    cancelAnimationFrame(raf);
    unsub();
    gsap.killTweensOf([root, meta, skip, credit, tag]);
    if (light) root.querySelectorAll('.lt-bit').forEach((el) => el.remove());
    clearTimeout(watchdog);
    clearTimeout(leaving);
    window.removeEventListener('resize', onResize);
    stage?.destroy();
  }

  const watchdog = setTimeout(leave, limit);
  skip.addEventListener('click', leave);

  return cleanup;
}
