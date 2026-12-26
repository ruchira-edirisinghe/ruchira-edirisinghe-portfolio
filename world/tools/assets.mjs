// Downloads the open-licensed models and textures the 3D world uses, then
// shrinks them: unused clips dropped, meshes joined and simplified, textures
// resized to WebP and everything packed with meshopt.
// Output: public/world/m/*.glb, public/world/t/*.webp. Raw files stay in .cache.
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld, simplify, join, flatten, textureCompress, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const UA = { 'User-Agent': 'Mozilla/5.0' };
const root = path.resolve(import.meta.dirname, '../..');
const cache = path.join(root, '.cache');
const outM = path.join(root, 'public/world/m');
const outT = path.join(root, 'public/world/t');
for (const d of [cache, outM, outT]) fs.mkdirSync(d, { recursive: true });
const only = process.argv.slice(2);

const get = async (url, file) => {
  const f = path.join(cache, file);
  if (fs.existsSync(f) && fs.statSync(f).size) return f;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  return f;
};

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

async function pack(doc, name, { clips, max = 6000, tex = 512 }) {
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const all = doc.getRoot().listAnimations();
  const kept = new Set();
  for (const a of all) {
    const n = a.getName().split('|').pop();
    const hit = clips ? clips.find((c) => n === c || n.endsWith('_' + c)) : n;
    if (!hit || kept.has(hit)) { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) s.dispose(); a.dispose(); } else { a.setName(hit); kept.add(hit); }
  }
  const before = tris(doc);
  const steps = [unpartition(), dedup(), prune(), resample()];
  if (!kept.size) steps.push(flatten(), join());
  steps.push(weld());
  if (before > max) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: max / before, error: 0.02 }));
  steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 80, slots: /^(baseColor|emissive)Texture$/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex / 2, tex / 2], quality: 80 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await doc.transform(...steps);
  const f = path.join(outM, name + '.glb');
  await io.write(f, doc);
  const mats = doc.getRoot().listMaterials().map((m) => m.getName()).join(',');
  console.log(name.padEnd(12), String(Math.round(before)).padStart(7), '>', String(Math.round(tris(doc))).padStart(6), (fs.statSync(f).size / 1024).toFixed(0).padStart(5) + ' KB', [...kept].join(','), '|', mats.slice(0, 120));
}

const pizza = JSON.parse(fs.readFileSync(path.join(root, 'world/tools/models.json'), 'utf8'));
// Poly Haven models: [id, output name, triangle budget, texture size]
const haven = [
  ['modular_fort_01', 'fort', 28000, 1024], ['brass_diya_lantern', 'diya', 4000, 512],
  ['book_encyclopedia_set_01', 'books2', 5000, 1024], ['brass_candleholders', 'candles', 6000, 512], ['carved_wooden_elephant', 'elephantwood', 3000, 512],
  ['marble_bust_01', 'bust', 8000, 512], ['moon_rock_01', 'rock1', 1500, 512], ['moon_rock_03', 'rock3', 1500, 512],
  ['fancy_picture_frame_01', 'frame', 938, 512], ['Chandelier_01', 'chandelier', 9000, 512], ['potted_plant_02', 'plant', 5000, 512],
  ['street_lamp_01', 'lamp', 3000, 512], ['wooden_lantern_01', 'lantern', 3000, 512], ['dutch_ship_medium', 'galleon', 14000, 1024],
  ['large_castle_door', 'castledoor', 4000, 1024], ['chess_set', 'chess', 14000, 512], ['CoffeeCart_01', 'cart', 9000, 1024], ['sofa_02', 'sofa', 4000, 512],
];
// Poly Haven textures: [id, size]
const textures = [
  ['asphalt_02', 1024], ['coral_fort_wall_01', 1024], ['clay_roof_tiles_02', 1024], ['painted_plaster_wall', 1024], ['leafy_grass', 1024],
  ['coast_sand_01', 1024], ['damp_beach_sand', 1024], ['brick_pavement_02', 1024], ['concrete_wall_006', 1024], ['medieval_blocks_02', 1024],
  ['dark_wood', 1024], ['herringbone_parquet', 1024], ['marble_01', 1024], ['snow_02', 1024],
  ['red_laterite_soil_stones', 1024], ['slate_floor', 1024], ['corrugated_iron', 512],
];
const failed = [];
const guard = async (n, fn) => { try { await fn(); } catch (e) { failed.push(n); console.log('FAILED', n, e.message.slice(0, 160)); } };
const want = (n) => !only.length || only.includes(n);

for (const m of pizza) if (want(m.name)) await guard(m.name, async () => pack(await io.read(await get(m.url, `pizza/${m.name}.glb`)), m.name, m));
for (const [id, name, max, tex] of haven) if (want(name)) await guard(name, async () => {
  const j = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA })).json();
  const g = j.gltf['1k'].gltf;
  const f = await get(g.url, `haven/${id}/${id}.gltf`);
  await Promise.all(Object.entries(g.include).map(([p, v]) => get(v.url, `haven/${id}/${p}`)));
  await pack(await io.read(f), name, { max, tex });
});
await Promise.all(textures.filter(([id]) => want(id)).map(([id, size]) => guard(id, async () => {
  const j = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA })).json();
  const src = { d: j.Diffuse, n: j.nor_gl, a: j.arm };
  let kb = 0;
  for (const [k, v] of Object.entries(src)) {
    if (!v) { console.log(id, 'has no', k); continue; }
    const f = await get(v['1k'].jpg.url, `tex/${id}_${k}.jpg`);
    const o = path.join(outT, `${id}_${k}.webp`);
    await sharp(f).resize(k === 'a' ? size / 2 : size).webp({ quality: k === 'n' ? 80 : 74 }).toFile(o);
    kb += fs.statSync(o).size / 1024;
  }
  console.log(id.padEnd(26), kb.toFixed(0) + ' KB');
})));
console.log(failed.length ? 'failed: ' + failed.join(', ') : 'all done');
