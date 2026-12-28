/* The liquid stage's own thread (lib/cosmic/liquid.ts). */
import { LiquidCore, type Env, type Msg, type Reply } from './liquid-core';
import type { Mark } from './liquid-shared';

const me = self as unknown as { postMessage(r: Reply): void; onmessage: ((e: MessageEvent) => void) | null };
let core: LiquidCore | null = null;
me.onmessage = (e: MessageEvent<Msg | { t: 'open'; canvas: OffscreenCanvas; mark: Mark; env: Env }>) => {
  const m = e.data;
  if (m.t !== 'open') { if (core) core.handle(m); else if ('id' in m) me.postMessage({ t: 'done', id: m.id }); return; }
  try { core = new LiquidCore(m.canvas, m.mark, m.env, (r) => me.postMessage(r)); } catch { me.postMessage({ t: 'lost' }); }
};
