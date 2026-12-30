import { DataUtils } from 'three/src/extras/DataUtils.js';
// @ts-expect-error it comes without types
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';

/** Works out plainer versions of a shape: the same points, fewer triangles between them. */
interface Part { d: any; step: number; at: number; unit: boolean; half: boolean }
/** Unpacks some of a shape's numbers into plain ones. */
function read(q: Part | null, n: number, size: number, to: Float32Array, step: number, at: number) {
  if (!q) return; const d = q.d, top = !q.unit ? 1 : d instanceof Int8Array ? 127 : d instanceof Uint8Array ? 255 : d instanceof Int16Array ? 32767 : d instanceof Uint16Array ? 65535 : 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) { const v = d[i * q.step + q.at + j]; to[i * step + at + j] = q.half ? DataUtils.fromHalfFloat(v) : Math.max(v / top, q.unit ? -1 : -Infinity); }
}
addEventListener('message', async ({ data }: MessageEvent<{ id: number; c: number; P: Part; N: Part | null; U: Part | null; ix: Uint16Array | Uint32Array | null; lock: boolean }>) => {
  const { id, c: n, lock } = data, p = new Float32Array(n * 3), a = new Float32Array(n * 5), ix = data.ix ? Uint32Array.from(data.ix) : Uint32Array.from({ length: n }, (_, i) => i); read(data.P, n, 3, p, 3, 0); read(data.N, n, 3, a, 5, 0); read(data.U, n, 2, a, 5, 3); await S.ready; const first = new Uint32Array(n);
  // points that are the same in every way count as one, or the shape would fall apart along them
  const key = new Int32Array(n * 8), at8 = (i: number) => i * 8; let slots = 1; while (slots < n * 2) slots *= 2; const table = new Int32Array(slots).fill(-1);
  for (let i = 0; i < n; i++) {
    const o = at8(i); let h = 7; for (let j = 0; j < 8; j++) { const v = Math.round(j < 3 ? p[i * 3 + j] * 2e4 : j < 6 ? a[i * 5 + j - 3] * 60 : a[i * 5 + j - 3] * 400); key[o + j] = v; h = Math.imul(h ^ v, 0x5bd1e995); h ^= h >>> 15; }
    let q = h & (slots - 1); for (;; q = (q + 1) & (slots - 1)) { const w = table[q]; if (w < 0) { table[q] = first[i] = i; break; } const e = at8(w); let same = true; for (let j = 0; j < 8 && same; j++) same = key[e + j] === key[o + j]; if (same) { first[i] = w; break; } }
  }
  const base = ix.map((i) => first[i]), size = S.getScale(p, 3), out: Uint32Array[] = [], steps: [number, number, number][] = []; let at = ix.length, last = ix.length;
  // where every edge is a seam (letters, rocks, houses) nothing may move unless seams are allowed to close up, so that is tried next
  const less = (keep: number, err: number, more: string[]): [Uint32Array, number] => S.simplifyWithAttributes(base, p, 3, a, 5, [.6, .6, .6, .1, .1], null, Math.floor(ix.length * keep / 3) * 3, err, lock ? ['LockBorder', ...more] : more);
  // a leaf has only a few corners, so each one it loses counts for more
  const loose = ix.length < 600 ? 7 : 1;
  for (const [keep, err] of [[.5, .004], [.2, .012], [.07, .035], [.02, .08]]) { let [q, e] = less(keep, err * loose, []); if (q.length > last * .8) [q, e] = less(keep, err * loose, loose > 1 ? ['Permissive'] : ['Permissive', 'Prune']); if (q.length > last * .8 || !q.length) continue; steps.push([at, q.length, Math.max(e, 1e-5) * size]); out.push(q); at += q.length; last = q.length; }
  const all = n < 65536 ? new Uint16Array(at) : new Uint32Array(at); all.set(ix); let o = ix.length; for (const q of out) { all.set(q, o); o += q.length; } postMessage({ id, all, steps }, { transfer: [all.buffer] });
});
