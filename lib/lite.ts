/* ════════════════════════════════════════
   lite.ts - the site on computers that were never made for it.

   An old office machine, a graphics chip that shares four gigabytes with
   everything else, a browser that draws on the processor: there the glass
   panels, the moving sky and the animations that never end take more than
   the machine has, and everything else on the page waits for them. On those
   the site is the same in every other way, but its glass is solid, its sky
   stands still and what would go round for ever doesn't (html.lite in
   app/globals.css, and calm() below for what is drawn from code).

   Who gets it: whoever has little memory, a graphics chip known to be too
   old, or a page that was seen to run slowly (watchPace). The first is known
   before the first paint, and so is the last on the next visit. A quality
   picked in the 3D world's settings goes for the site too, and `?lite=1` or
   `?lite=0` tries one out for the tab's session.
   ════════════════════════════════════════ */

/** Drawn by the processor, or by a chip from before 2015 or so. */
export const OLD_CHIP = /swiftshader|llvmpipe|basic render|software|warp|Intel.*[^U]HD Graphics(?! [56]\d\d\b)|Intel.*GMA|Radeon HD|Radeon(\(TM\))? R[2-5]\b|GeForce (GT |GTS )?\d{3}M?\b|Mali-(T|4|G31|G5[127])|Adreno[^\d]*[2-5]\d\d\b|PowerVR/i;

const SLOW = 're-slow', CHIP = 're-chip';
/** How long a page that ran slowly is remembered. */
const DAYS = 14;

/** Runs in <head> before the first paint: sets <html class="lite">, or data-lite="no" where it must never be. */
export const LITE_GATE =
  "try{var d=document.documentElement,L=localStorage,S=sessionStorage,q=/[?&]lite=([01])/.exec(location.search);if(q)S.setItem('re-lite-try',q[1]);" +
  "var t=S.getItem('re-lite-try'),k=L.getItem('re-tier'),l=L.getItem('re-lite'),m=navigator.deviceMemory||8,p=matchMedia('(pointer: coarse)').matches;" +
  "if(t==='0'||(!t&&(k==='medium'||k==='high'||(k==='low'&&l==='0'))))d.setAttribute('data-lite','no');" +
  `else if(t||k==='lite'||l==='1'||m<=(p?2:4)||S.getItem('${CHIP}')==='1'||Date.now()-(+L.getItem('${SLOW}')||0)<${DAYS * 864e5})d.classList.add('lite')}catch(e){}`;

const root = () => document.documentElement;
const never = () => root().dataset.lite === 'no';

let asked = false;
/** Asks for the graphics chip's name, once a session. */
function oldChip() {
  if (asked) return false;
  asked = true;
  try {
    const known = sessionStorage.getItem(CHIP);
    if (known) return known === '1';
    // (a phone's screen is small, and its chip gets by with the glass)
    if (matchMedia('(pointer: coarse)').matches) return false;
    const gl = document.createElement('canvas').getContext('webgl'), x = gl?.getExtension('WEBGL_debug_renderer_info');
    const old = !gl || OLD_CHIP.test(String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    sessionStorage.setItem(CHIP, old ? '1' : '0');
    return old;
  } catch { return false; }
}

/** Whether this is the light version. */
export function isLite(): boolean {
  if (typeof document === 'undefined') return false;
  if (root().classList.contains('lite')) return true;
  if (never() || !oldChip()) return false;
  root().classList.add('lite');
  return true;
}

/** Whether what only decorates should stand still: the light version, or a visitor who asked for less motion. */
export const calm = (): boolean =>
  typeof window !== 'undefined' && ((window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false) || isLite());

/** Shows that something is still on its way, so it goes on turning. */
const BUSY = /^(cvv-|xg-)/;
const stop = (list: Animation[]) => {
  for (const a of list) if (a.effect?.getTiming().iterations === Infinity && !BUSY.test((a as CSSAnimation).animationName ?? '')) a.cancel();
};
const started = (e: Event) => stop((e.target as Element).getAnimations({ subtree: true }));

/** Makes the styles written for visitors who asked for less motion count for this one too: they say how everything looks when it stands still. */
function calmStyles(rules: CSSRuleList) {
  for (const r of Array.from(rules)) {
    if (r instanceof CSSMediaRule && r.conditionText.includes('prefers-reduced-motion')) r.media.mediaText = r.conditionText.includes('no-preference') ? 'not all' : 'all';
    else if (r instanceof CSSMediaRule || r instanceof CSSSupportsRule) calmStyles(r.cssRules);
  }
}

let settled = false;
/** The light version: everything stands still, on this page and any later one. Called again for each page, which brings its own styles. */
export function settle() {
  for (const s of Array.from(document.styleSheets)) try { calmStyles(s.cssRules); } catch { /* from another site: only fonts */ }
  if (settled || !document.getAnimations) return;
  settled = true;
  stop(document.getAnimations());
  document.addEventListener('animationstart', started, true);
}

/** Frames per second under which a page counts as slow, over this many frames, this often in a row. */
const LOW_FPS = 24, FRAMES = 36, TIMES = 2, WATCH_MS = 25000;

/** Watches how fast frames come for a while after a page has opened, and goes over to the light version if they keep coming late. */
export function watchPace(): () => void {
  if (isLite()) settle();
  if (never() || isLite()) return () => {};
  let raf = 0, last = 0, sum = 0, n = 0, slow = 0;
  const start = performance.now();
  const tick = (now: number) => {
    if (now - start > WATCH_MS || root().classList.contains('lite')) return;
    raf = requestAnimationFrame(tick);
    const gap = now - last;
    last = now;
    // Another window in front, a cover still up or one long stop (a page being set up) says nothing about the drawing.
    if (!document.hasFocus() || document.hidden || gap > 700 || /\b(intro|pt-cover|pt-busy)\b/.test(root().className)) { sum = n = 0; return; }
    sum += gap;
    if (++n < FRAMES) return;
    slow = n / sum * 1000 < LOW_FPS ? slow + 1 : 0;
    sum = n = 0;
    if (slow < TIMES) return;
    root().classList.add('lite');
    settle();
    try { localStorage.setItem(SLOW, String(Date.now())); } catch { /* private mode: seen again next time */ }
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
