import * as T from 'three';

/** Plainer versions of a shape, each a stretch of its index: where it starts, how long it is and how far off it is, in the shape's own units. */
export type Steps = [number, number, number][];
let worker: Worker | null = null, n = 0; const waiting = new Map<number, (d: { all: Uint32Array; steps: Steps }) => void>();
const ask = (m: object, t: Transferable[]) => new Promise<{ all: Uint32Array; steps: Steps }>((f) => { if (!worker) { worker = new Worker(new URL('./lod.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); }; } const id = n++; waiting.set(id, f); worker.postMessage({ id, ...m }, t); });

/** Whether everything is drawn in full, which baking shadows asks for. */
export const FULL = { on: false };
/** Asks for the plainer versions of a shape, away from the main thread. They share its points, so they cost next to no memory. */
export async function ease(g: T.BufferGeometry, lock = false) {
  if (g.userData.steps !== undefined || typeof Worker !== 'function') return; g.userData.steps = null; const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, c = P.count, p = new Float32Array(c * 3), a = new Float32Array(c * 5);
  for (let i = 0; i < c; i++) { p[i * 3] = P.getX(i); p[i * 3 + 1] = P.getY(i); p[i * 3 + 2] = P.getZ(i); if (N) { a[i * 5] = N.getX(i); a[i * 5 + 1] = N.getY(i); a[i * 5 + 2] = N.getZ(i); } if (U) { a[i * 5 + 3] = U.getX(i); a[i * 5 + 4] = U.getY(i); } }
  const ix = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: c }, (_, i) => i), whole = ix.length, was = g.index, r = await ask({ p, a, ix, lock }, [p.buffer, a.buffer, ix.buffer]);
  if (!r.steps.length || g.index !== was || g.userData.changed) return; g.setIndex(new T.BufferAttribute(c < 65536 ? Uint16Array.from(r.all) : r.all, 1)); g.setDrawRange(0, whole); g.userData.whole = whole; g.userData.steps = r.steps;
}
/** Has a thing drawn with whichever version its entry asks for. */
export function follow(o: any, e: { step: number }) {
  const g = o.geometry as T.BufferGeometry, on = () => { const s = FULL.on || e.step < 0 ? null : (g.userData.steps as Steps | null)?.[e.step]; if (s) g.setDrawRange(s[0], s[1]); }, off = () => { if (g.userData.whole) g.setDrawRange(0, g.userData.whole); }; o.onBeforeRender = o.onBeforeShadow = on; o.onAfterRender = o.onAfterShadow = off;
}
