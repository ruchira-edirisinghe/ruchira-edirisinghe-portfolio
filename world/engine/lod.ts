import * as T from 'three';

/** Plainer versions of a shape, each a stretch of its index: where it starts, how long it is and how far off it is, in the shape's own units. */
export type Steps = [number, number, number][];
const hands: Worker[] = [], HANDS = 1; let n = 0; const waiting = new Map<number, (d: { all: Uint16Array | Uint32Array; steps: Steps }) => void>();
const ask = (m: object, t: Transferable[]) => new Promise<{ all: Uint16Array | Uint32Array; steps: Steps }>((f) => { const id = n++, k = id % HANDS; if (!hands[k]) { hands[k] = new Worker(new URL('./lod.worker.ts', import.meta.url), { type: 'module' }); hands[k].onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); }; } waiting.set(id, f); hands[k].postMessage({ id, ...m }, t); });

// only a few shapes are handed over at a time: a copy of each goes along, and a world that was left again has no more use for the rest
let out = 0; const line: (() => void)[] = [], turn = () => new Promise<void>((f) => { if (out < HANDS + 1) { out++; f(); } else line.push(f); }), next = () => { const f = line.shift(); if (f) f(); else out--; };

/** Whether everything is drawn in full, which baking shadows asks for. */
export const FULL = { on: false };
/** Asks for the plainer versions of a shape, away from the main thread. They share its points, so they cost next to no memory. */
const easing = new WeakMap<T.BufferGeometry, Promise<void>>();
export const ease = (g: T.BufferGeometry, lock = false) => { let p = easing.get(g); if (!p) easing.set(g, (p = plain(g, lock))); return p; };
async function plain(g: T.BufferGeometry, lock: boolean) {
  if (g.userData.steps !== undefined || typeof Worker !== 'function') return; g.userData.steps = null; let gone = false; const over = () => { gone = true; }; g.addEventListener('dispose', over); await turn(); try { if (!gone) await work(g, lock, () => gone); } finally { g.removeEventListener('dispose', over); /* with a breath in between, so nobody notices it going on */ setTimeout(next, 50); }
}
async function work(g: T.BufferGeometry, lock: boolean, gone: () => boolean) {
  const c = g.attributes.position.count, raw = new Map<any, any>();
  // the numbers go over as they are, and are unpacked there: reading them one by one here would hold everything up
  const part = (a: any) => { if (!a) return null; const from = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!raw.has(from)) raw.set(from, from.slice()); return { d: raw.get(from), step: a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, at: a.offset ?? 0, unit: !!a.normalized, half: !!a.isFloat16BufferAttribute }; };
  const P = part(g.attributes.position), N = part(g.attributes.normal), U = part(g.attributes.uv), ix = g.index ? g.index.array.slice() : null, whole = ix?.length ?? c, was = g.index, r = await ask({ c, P, N, U, ix, lock }, [...[...raw.values()].map((x) => x.buffer), ...(ix ? [ix.buffer as ArrayBuffer] : [])]);
  if (!r.steps.length || gone() || g.index !== was || g.userData.changed) return; g.setIndex(new T.BufferAttribute(r.all, 1)); g.setDrawRange(0, whole); g.userData.whole = whole; g.userData.steps = r.steps;
}
/** How far a shadow's outline may be off, in metres: a point of the small shadow map is some three times as wide. */
const EDGE = .012;
/** The plainest version that is no further off than `far`. */
const upTo = (s: Steps | null | undefined, k: number, far: number, least = -1) => { let n = least; if (s) for (let i = n + 1; i < s.length; i++) if (s[i][2] * k < far) n = i; return n; };
const pick = (g: T.BufferGeometry, n: number) => { const s = FULL.on || n < 0 ? null : (g.userData.steps as Steps | null)?.[n]; if (s) g.setDrawRange(s[0], s[1]); }, whole = (g: T.BufferGeometry) => { if (g.userData.whole) g.setDrawRange(0, g.userData.whole); };
/** Has a thing drawn with whichever version its entry asks for, and its shadow with one that throws the same shadow. */
export function follow(o: any, e: { step: number; k: number }) {
  const g = o.geometry as T.BufferGeometry; o.onBeforeRender = () => pick(g, e.step); o.onBeforeShadow = () => pick(g, upTo(g.userData.steps, e.k, EDGE, e.step)); o.onAfterRender = o.onAfterShadow = () => whole(g);
}
const AT = new T.Vector3(), EYE = new T.Vector3();
/** The same for somebody who moves. They bend, so they are kept finer than something stiff would be; `near` is for the visitor, who is always looked at closely. */
export function alive(o: any, near = false) {
  const g = o.geometry as T.BufferGeometry; if (o.userData.follows) return; o.userData.follows = true; if (!g.boundingSphere) g.computeBoundingSphere();
  // the bones may carry a scale of their own, so sizes are taken from how large the whole figure turned out
  const R = g.userData.reach ? g.userData.reach.radius / 1.5 : g.boundingSphere!.radius, k = R / g.boundingSphere!.radius * 2.5; let size = 0; const scale = () => (size ||= o.matrixWorld.getMaxScaleOnAxis()) * k;
  if (!near) o.onBeforeRender = (r: T.WebGLRenderer, _: unknown, c: T.PerspectiveCamera) => { const d = Math.max(.3, EYE.setFromMatrixPosition(c.matrixWorld).distanceTo(AT.setFromMatrixPosition(o.matrixWorld)) - R * scale() / k); pick(g, upTo(g.userData.steps, scale(), .9 * d / (c.projectionMatrix.elements[5] * r.domElement.height / 2))); };
  o.onBeforeShadow = () => pick(g, upTo(g.userData.steps, scale(), EDGE * 1.6)); o.onAfterRender = o.onAfterShadow = () => whole(g);
}
