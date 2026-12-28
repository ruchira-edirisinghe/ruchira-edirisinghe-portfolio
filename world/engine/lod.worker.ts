// @ts-expect-error it comes without types
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';

/** Works out plainer versions of a shape: the same points, fewer triangles between them. */
addEventListener('message', async ({ data }: MessageEvent<{ id: number; p: Float32Array; a: Float32Array; ix: Uint32Array; lock: boolean }>) => {
  const { id, p, a, ix, lock } = data; await S.ready; const n = p.length / 3, first = new Uint32Array(n), seen = new Map<string, number>(), r = (v: number, k: number) => Math.round(v * k);
  // points that are the same in every way count as one, or the shape would fall apart along them
  for (let i = 0; i < n; i++) { const k = `${r(p[i * 3], 2e4)},${r(p[i * 3 + 1], 2e4)},${r(p[i * 3 + 2], 2e4)},${r(a[i * 5], 60)},${r(a[i * 5 + 1], 60)},${r(a[i * 5 + 2], 60)},${r(a[i * 5 + 3], 400)},${r(a[i * 5 + 4], 400)}`, j = seen.get(k); if (j === undefined) { seen.set(k, i); first[i] = i; } else first[i] = j; }
  const base = ix.map((i) => first[i]), size = S.getScale(p, 3), out: Uint32Array[] = [], steps: [number, number, number][] = []; let at = ix.length, last = ix.length;
  for (const [keep, err] of [[.5, .004], [.2, .012], [.07, .035]]) { const [q, e] = S.simplifyWithAttributes(base, p, 3, a, 5, [.6, .6, .6, .1, .1], null, Math.floor(ix.length * keep / 3) * 3, err, lock ? ['LockBorder'] : []); if (q.length > last * .8 || !q.length) continue; steps.push([at, q.length, Math.max(e, 1e-5) * size]); out.push(q); at += q.length; last = q.length; }
  const all = new Uint32Array(at); all.set(ix); let o = ix.length; for (const q of out) { all.set(q, o); o += q.length; } postMessage({ id, all, steps }, { transfer: [all.buffer] });
});
