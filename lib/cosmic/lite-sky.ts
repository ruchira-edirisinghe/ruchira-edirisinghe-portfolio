/* ════════════════════════════════════════
   lite-sky.ts - the space the light version (lib/lite.ts) moves through: a
   few stars that twinkle behind the page and now and then one that falls,
   streaks of light flying past while something loads, a rocket on the
   intro's loading line and a moon going round the monogram between pages.

   All of it is a handful of small plain elements that only move, turn and
   fade (the lt- animations in styles/cosmic.css). The browser does that on
   its own, without drawing them again and without the page's scripts, so it
   goes on evenly even while a slow computer has its hands full with loading.
   Visitors who asked for less motion get none of it.
   ════════════════════════════════════════ */
import { isLite } from '@/lib/lite';

/** Whether this is the light version, for someone who doesn't mind motion. */
export const liteMotion = () => isLite() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A box of n small elements, each with its own values for the styles. */
function field(name: string, n: number, values: (i: number) => Record<string, string>) {
  const box = document.createElement('div');
  box.className = `lt-bit ${name}`;
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const el = box.appendChild(document.createElement('i')), v = values(i);
    for (const k in v) el.style.setProperty(k, v[k]);
  }
  return box;
}
const some = (from: number, to: number) => from + Math.random() * (to - from);

/** Streaks of light flying outwards from the middle, as from a ship at full speed. */
export function warp(n = 14) {
  return field('lt-warp', n, (i) => {
    const t = some(1.3, 2.3);
    // (spread evenly all the way round, and already on their way when they appear)
    return { '--a': `${((i + some(0.15, 0.85)) * 360 / n).toFixed(1)}deg`, '--l': `${some(60, 150).toFixed(0)}px`, '--t': `${t.toFixed(2)}s`, '--d': `${(-Math.random() * t).toFixed(2)}s` };
  });
}

/** A moon on its way round what is in the middle of the box it is put into. */
export function moon() {
  const box = field('lt-moon', 1, () => ({}));
  box.firstElementChild!.appendChild(document.createElement('b'));
  return box;
}

/** Lucide's rocket, flying along the loading line. */
export function rocket() {
  const box = field('lt-rocket', 0, () => ({}));
  box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09"/><path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05"/></svg>';
  return box;
}

/** The stars behind the page. Called on every page; they are only made once. */
export function sky() {
  if (!liteMotion() || document.querySelector('.lt-sky')) return;
  document.documentElement.classList.add('lt-on');
  const box = field('lt-sky', 16, (i) => ({
    left: `${((i * 61.8 + some(0, 12)) % 100).toFixed(1)}%`, top: `${((i * 38.2 + some(0, 14)) % 100).toFixed(1)}%`,
    '--s': `${some(2, 3.6).toFixed(1)}px`, '--t': `${some(3.2, 6).toFixed(2)}s`, '--d': `${(-Math.random() * 6).toFixed(2)}s`,
  }));
  box.appendChild(document.createElement('b'));
  // (first in the page, so whatever lies on the same level comes after it, and over it)
  document.body.prepend(box);
  // While the page scrolls, that is all a slow computer should be doing, and nobody looks at the stars.
  let rest: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('scroll', () => {
    if (rest === undefined) document.documentElement.classList.add('lt-hold');
    clearTimeout(rest);
    rest = setTimeout(() => { rest = undefined; document.documentElement.classList.remove('lt-hold'); }, 300);
  }, { passive: true });
}
