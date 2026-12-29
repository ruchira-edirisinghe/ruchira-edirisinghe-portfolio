import * as T from 'three';

/** Plainer versions of a shape, each a stretch of its index: where it starts, how long it is and how far off it is, in the shape's own units. */
export type Steps = [number, number, number][];
const hands: Worker[] = [], HANDS = Math.max(1, Math.min(3, (navigator.hardwareConcurrency ?? 4) - 2)); let n = 0; const waiting = new Map<number, (d: { all: Uint32Array; steps: Steps }) => void>();
const ask = (m: object, t: Transferable[]) => new Promise<{ all: Uint32Array; steps: Steps }>((f) => { const id = n++, k = id % HANDS; if (!hands[k]) { hands[k] = new Worker(new URL('./lod.worker.ts', import.meta.url), { type: 'module' }); hands[k].onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); }; } waiting.set(id, f); hands[k].postMessage({ id, ...m }, t); });

/** Whether everything is drawn in full, which baking shadows asks for. */
export const FULL = { on: false };
/** Asks for the plainer versions of a shape, away from the main thread. They share its points, so they cost next to no memory. */
const easing = new WeakMap<T.BufferGeometry, Promise<void>>();
export const ease = (g: T.BufferGeometry, lock = false) => { let p = easing.get(g); if (!p) easing.set(g, (p = plain(g, lock))); return p; };
async function plain(g: T.BufferGeometry, lock: boolean) {
  if (g.userData.steps !== undefined || typeof Worker !== 'function') return; g.userData.steps = null; const c = g.attributes.position.count, raw = new Map<any, any>();
  // the numbers go over as they are, and are unpacked there: reading them one by one here would hold everything up
  const part = (a: any) => { if (!a) return null; const from = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!raw.has(from)) raw.set(from, from.slice()); return { d: raw.get(from), step: a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, at: a.offset ?? 0, unit: !!a.normalized, half: !!a.isFloat16BufferAttribute }; };
  const P = part(g.attributes.position), N = part(g.attributes.normal), U = part(g.attributes.uv), ix = g.index ? g.index.array.slice() : null, whole = ix?.length ?? c, was = g.index, r = await ask({ c, P, N, U, ix, lock }, [...[...raw.values()].map((x) => x.buffer), ...(ix ? [ix.buffer as ArrayBuffer] : [])]);
  if (!r.steps.length || g.index !== was || g.userData.changed) return; g.setIndex(new T.BufferAttribute(c < 65536 ? Uint16Array.from(r.all) : r.all, 1)); g.setDrawRange(0, whole); g.userData.whole = whole; g.userData.steps = r.steps;
}
/** Has a thing drawn with whichever version its entry asks for. */
export function follow(o: any, e: { step: number }) {
  const g = o.geometry as T.BufferGeometry, on = () => { const s = FULL.on || e.step < 0 ? null : (g.userData.steps as Steps | null)?.[e.step]; if (s) g.setDrawRange(s[0], s[1]); }, off = () => { if (g.userData.whole) g.setDrawRange(0, g.userData.whole); }; o.onBeforeRender = o.onBeforeShadow = on; o.onAfterRender = o.onAfterShadow = off;
}
