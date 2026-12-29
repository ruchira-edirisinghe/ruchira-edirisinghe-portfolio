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
  const { id, c: n, lock } = data, p = new Float32Array(n * 3), a = new Float32Array(n * 5), ix = data.ix ? Uint32Array.from(data.ix) : Uint32Array.from({ length: n }, (_, i) => i); read(data.P, n, 3, p, 3, 0); read(data.N, n, 3, a, 5, 0); read(data.U, n, 2, a, 5, 3); await S.ready; const first = new Uint32Array(n), seen = new Map<string, number>(), r = (v: number, k: number) => Math.round(v * k);
  // points that are the same in every way count as one, or the shape would fall apart along them
  for (let i = 0; i < n; i++) { const k = `${r(p[i * 3], 2e4)},${r(p[i * 3 + 1], 2e4)},${r(p[i * 3 + 2], 2e4)},${r(a[i * 5], 60)},${r(a[i * 5 + 1], 60)},${r(a[i * 5 + 2], 60)},${r(a[i * 5 + 3], 400)},${r(a[i * 5 + 4], 400)}`, j = seen.get(k); if (j === undefined) { seen.set(k, i); first[i] = i; } else first[i] = j; }
  const base = ix.map((i) => first[i]), size = S.getScale(p, 3), out: Uint32Array[] = [], steps: [number, number, number][] = []; let at = ix.length, last = ix.length;
  for (const [keep, err] of [[.5, .004], [.2, .012], [.07, .035]]) { const [q, e] = S.simplifyWithAttributes(base, p, 3, a, 5, [.6, .6, .6, .1, .1], null, Math.floor(ix.length * keep / 3) * 3, err, lock ? ['LockBorder'] : []); if (q.length > last * .8 || !q.length) continue; steps.push([at, q.length, Math.max(e, 1e-5) * size]); out.push(q); at += q.length; last = q.length; }
  const all = new Uint32Array(at); all.set(ix); let o = ix.length; for (const q of out) { all.set(q, o); o += q.length; } postMessage({ id, all, steps }, { transfer: [all.buffer] });
});
