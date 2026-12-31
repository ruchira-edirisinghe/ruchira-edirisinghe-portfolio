// Turns round every closed piece of a packed model whose faces look inwards: such a tube shows its far wall and hides its near one.
//   node art/outwards.mjs <a.glb> [b.glb …]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** The connected pieces of a primitive (corners at one place count as one), each with its volume and its number of open edges. */
function pieces(p) {
  const P = p.getAttribute('POSITION'), ix = p.getIndices().getArray(), n = P.getCount(), key = new Map(), id = new Int32Array(n), pos = [], q = [];
  for (let i = 0; i < n; i++) { P.getElement(i, q); const k = q.map((v) => Math.round(v * 1e5)).join(); let j = key.get(k); if (j === undefined) { j = pos.length; key.set(k, j); pos.push([...q]); } id[i] = j; }
  const up = pos.map((_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < ix.length; i += 3) { up[root(id[ix[i]])] = root(id[ix[i + 1]]); up[root(id[ix[i + 1]])] = root(id[ix[i + 2]]); }
  const all = new Map();
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => id[ix[i + k]]), k = root(a); let e = all.get(k); if (!e) all.set(k, e = { size: 0, tris: [], edges: new Map() });
    e.tris.push(i); if (a === b || b === c || a === c) continue;
    const [A, B, C] = [pos[a], pos[b], pos[c]]; e.size += (A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    for (const [x, y] of [[a, b], [b, c], [c, a]]) { const w = x < y ? `${x}_${y}` : `${y}_${x}`; e.edges.set(w, (e.edges.get(w) ?? 0) + (x < y ? 1 : -1)); }
  }
  return [...all.values()].map((e) => ({ tris: e.tris, size: e.size, open: [...e.edges.values()].some(Boolean) }));
}

for (const f of process.argv.slice(2)) {
  const d = await io.read(f); let turned = 0, tris = 0;
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    if (p.getMode() !== 4 || !p.getIndices()) continue;
    const bad = pieces(p).filter((e) => e.size < -1e-6 && !e.open); if (!bad.length) continue;
    const I = p.getIndices(), ix = I.getArray().slice(), seen = new Set(), q = [];
    for (const e of bad) { turned++; tris += e.tris.length; for (const t of e.tris) { for (let k = 0; k < 3; k++) seen.add(ix[t + k]); [ix[t + 1], ix[t + 2]] = [ix[t + 2], ix[t + 1]]; } }
    I.setArray(ix);
    for (const N of [p.getAttribute('NORMAL'), ...p.listTargets().map((t) => t.getAttribute('NORMAL'))]) if (N) for (const i of seen) { N.getElement(i, q); N.setElement(i, q.map((v) => -v)); }
  }
  if (turned) await io.write(f, d);
  console.log(f, turned ? `${turned} pieces (${tris} triangles) turned round` : 'fine');
}
