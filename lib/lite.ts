/* ════════════════════════════════════════
   lite.ts - the site on computers that were never made for it.

   An old office machine, a graphics chip that shares four gigabytes with
   everything else, a browser that draws on the processor: there the glass
   panels, the moving sky and the animations that never end take more than
   the machine has, and everything else on the page waits for them. On those
   the site is the same in every other way, but its glass is solid, its sky
   is a still one with a few twinkling stars (lib/cosmic/lite-sky.ts) and what would go round for ever doesn't (html.lite in
   app/globals.css, and calm() below for what is drawn from code).

   Who gets it is measured, not asked: some browsers make up what they say
   about the computer (little memory, a graphics chip without a name), so a
   strong one would be taken for a weak one. A small drawing is timed once a
   session (power). A fast chip never gets the light version, whatever else is
   said about it; a slow one does, and so does one in between if its name is
   known to be too old, its memory is small, or a page was seen to run slowly on
   it (watchPace). The answer is kept for the tab, and only that a chip is fast
   for longer. A quality picked in the 3D world's settings goes for the site
   too, and `?lite=1` or `?lite=0` tries one out for the tab's session.
   ════════════════════════════════════════ */

/** Drawn by the processor, or by a chip from before 2015 or so. */
export const OLD_CHIP = /swiftshader|llvmpipe|basic render|software|warp|Intel.*[^U]HD Graphics(?! [56]\d\d\b)|Intel.*GMA|Radeon HD|Radeon(\(TM\))? R[2-5]\b|GeForce (GT |GTS )?\d{3}M?\b|Mali-(T|4|G31|G5[127])|Adreno[^\d]*[2-5]\d\d\b|PowerVR/i;

/** Quick beyond doubt, so there is no need to time it, and nothing that keeps it busy can make it look slow. */
const FAST_CHIP = /RTX|GTX 1[06]|Radeon (RX|Pro)|Apple M\d/i;

/** Kept for good: the best time of a quick chip. Kept for the tab: what was measured, whether that means the light version, and whether the 3D world found itself too slow. */
const BEST = 're-best', POWER = 're-power', LIGHT = 're-light', WORLD = 're-lite';

/** Runs in <head> before the first paint: sets <html class="lite">, or data-lite="no" where it must never be. */
export const LITE_GATE =
  "try{var d=document.documentElement,L=localStorage,S=sessionStorage,q=/[?&]lite=([01])/.exec(location.search);if(q)S.setItem('re-lite-try',q[1]);" +
  // (what earlier versions remembered for good may have been wrong)
  "L.removeItem('re-slow');if(L.getItem('re-lite')==='1')L.removeItem('re-lite');" +
  "var t=S.getItem('re-lite-try'),k=L.getItem('re-tier'),l=L.getItem('re-lite');" +
  "if(t==='0'||(!t&&(k==='medium'||k==='high'||(k==='low'&&l==='0'))))d.setAttribute('data-lite','no');" +
  `else if(t||k==='lite'||S.getItem('${LIGHT}')==='1'||S.getItem('${WORLD}')==='1')d.classList.add('lite')}catch(e){}`;

const root = () => document.documentElement;
const never = () => root().dataset.lite === 'no';

/** How long the drawing takes, in milliseconds, and whether the chip has the name of one that is too old. */
export type Power = { ms: number; old: boolean };
/** Quicker than FAST is quick enough for everything here, slower than SLOW for nothing but the light version. A card of its own takes about half a millisecond, the graphics in a processor of the last years 3 to 10, the processor on its own 17 and more. */
export const FAST = 5, STRONG = 1.6;
const SLOW = 14, SLOW_PHONE = 30, SMALL_SLOW = 10;

const VERT = '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}';
const FRAG = '#version 300 es\nprecision highp float;uniform int n;out vec4 o;void main(){vec4 a=gl_FragCoord.xyxy*.013,b=a.yzwx;for(int i=0;i<n;i++){a=fract(a*b.wxyz+.37);b=fract(b*1.7+a);}o=a+b;}';

/** Draws the same small picture again and again and takes the best time: a chip that was asleep needs a moment to get going, and other programs get in between. */
function timed(gl: WebGL2RenderingContext) {
  const p = gl.createProgram()!, px = new Uint8Array(4);
  for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'n'), 128);
  const start = performance.now();
  let best = 1e9, n = 0, spent = 0;
  do {
    const t = performance.now();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    best = Math.min(best, performance.now() - t);
    spent = performance.now() - start;
    n++;
  } while (n < 6 || (best > STRONG / 2 && spent < (best < FAST ? 140 : 220)));
  // a clock too coarse for one drawing still tells how long all of them took
  return best || spent / n;
}

/** The best time this same chip has had on any visit: one that was quick once is a quick one, whatever else keeps it busy today. */
function best(name: string) {
  try { const [, ms, chip] = /^(\S+) (.*)$/.exec(localStorage.getItem(BEST)!)!; if (chip === name && +ms > 0) return +ms; } catch { /* none yet */ }
  return 1e9;
}

let known: Power | null = null;
/** What this computer's graphics can do. Measured once a session. */
export function power(): Power {
  if (known) return known;
  try { const [ms, old] = sessionStorage.getItem(POWER)!.split(' '); if (+ms > 0 || ms === '0') return (known = { ms: +ms, old: old === 'old' }); } catch { /* not measured yet, or a private window */ }
  known = { ms: 99, old: true };
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const gl = c.getContext('webgl2', { depth: false, antialias: false, powerPreference: 'high-performance' });
    if (gl) {
      const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      known = FAST_CHIP.test(name) ? { ms: 3, old: false } : { ms: Math.min(+timed(gl).toFixed(2), best(name)), old: OLD_CHIP.test(name) };
      if (known.ms < FAST) try { localStorage.setItem(BEST, `${known.ms} ${name}`); } catch { /* private window */ }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { /* no graphics at all */ }
  try { sessionStorage.setItem(POWER, `${known.ms} ${known.old ? 'old' : 'ok'}`); } catch { /* private window: measured again on the next page */ }
  return known;
}

/** Whether the graphics are too slow for the full version. The 3D world asks more of a phone than the pages do. */
export function tooWeak(world = false): boolean {
  const phone = matchMedia('(pointer: coarse)').matches, ram = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (phone && !world && ram > 2) return false;
  const { ms, old } = power();
  if (ms < FAST) return false;
  if (phone) return ms > SLOW_PHONE || ram <= 2 || (world && old);
  return old || ms > SLOW || (ram <= 4 && ms > SMALL_SLOW);
}

/** Whether the light version was found to be needed, asked once a session. */
function light() {
  try {
    const kept = sessionStorage.getItem(LIGHT);
    if (kept) return kept === '1';
    const weak = tooWeak();
    sessionStorage.setItem(LIGHT, weak ? '1' : '0');
    return weak;
  } catch { return tooWeak(); }
}

/** Whether this is the light version. */
export function isLite(): boolean {
  if (typeof document === 'undefined') return false;
  if (root().classList.contains('lite')) return true;
  if (never() || !light()) return false;
  root().classList.add('lite');
  return true;
}

/** Whether what only decorates should stand still: the light version, or a visitor who asked for less motion. */
export const calm = (): boolean =>
  typeof window !== 'undefined' && ((window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false) || isLite());

/** Shows that something is still on its way, or is the light version's own (lib/cosmic/lite-sky.ts), so it goes on. */
const BUSY = /^(cvv-|xg-|lt-)/;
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

/** Watches how fast frames come for a while after a page has opened, and goes over to the light version if they keep coming late. `onLight` is called when this is or becomes the light version. */
export function watchPace(onLight?: () => void): () => void {
  if (isLite()) { settle(); onLight?.(); }
  if (never() || isLite() || (!matchMedia('(pointer: coarse)').matches && power().ms < FAST)) return () => {};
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
    onLight?.();
    try { sessionStorage.setItem(LIGHT, '1'); } catch { /* private mode: seen again on the next page */ }
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
