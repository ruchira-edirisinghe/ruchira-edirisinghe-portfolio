/* ════════════════════════════════════════
   beat.ts - one slow clock for everything that moves behind the pages.

   The space background and the seasonal scene each cover the whole screen,
   and every time either of them changes the browser puts the page together
   again, blurring what lies behind each glass panel. Drawn on their own
   clocks (one of them as often as the screen refreshes) that never stopped,
   which kept a laptop's graphics chip busy on a page nobody was touching.
   Here both are drawn in the same frame, 30 times a second, and half as
   often while another window is in use.
   ════════════════════════════════════════ */

import { isLite } from '@/lib/lite';

const FRAME_MS = 1000 / 30;

type Draw = (now: number) => void;
const draws = new Set<Draw>();
let raf = 0;
let last = 0;

function tick(now: number) {
  // The light version (lib/lite.ts), if the page went over to it: everything stays as it was last drawn.
  if (isLite()) { raf = 0; return; }
  raf = requestAnimationFrame(tick);
  // The slack absorbs the jitter of the screen's own clock.
  if (now - last < (document.hasFocus() ? FRAME_MS : FRAME_MS * 2) - 2) return;
  last = now;
  for (const d of draws) d(now);
}

/** Calls `draw` on every beat until the returned function is called. */
export function onBeat(draw: Draw): () => void {
  draws.add(draw);
  if (!raf) raf = requestAnimationFrame(tick);
  return () => {
    draws.delete(draw);
    if (!draws.size) { cancelAnimationFrame(raf); raf = 0; }
  };
}
