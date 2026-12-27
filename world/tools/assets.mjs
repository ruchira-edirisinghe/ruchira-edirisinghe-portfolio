// Downloads the Poly Haven surfaces the 3D world uses and resizes them to WebP.
// Output: public/world/t/*.webp. Raw files stay in .cache. Models: see props.mjs.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const UA = { 'User-Agent': 'Mozilla/5.0' };
const root = path.resolve(import.meta.dirname, '../..');
const cache = path.join(root, '.cache');
const outT = path.join(root, 'public/world/t');
for (const d of [cache, outT]) fs.mkdirSync(d, { recursive: true });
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

// Poly Haven textures: [id, size]
const textures = [
  ['asphalt_02', 1024], ['brick_pavement_02', 1024], ['clay_roof_tiles_02', 1024], ['coast_sand_01', 1024],
  ['coral_fort_wall_01', 1024], ['corrugated_iron', 512], ['damp_beach_sand', 1024], ['dark_wood', 1024],
  ['herringbone_parquet', 1024], ['leafy_grass', 1024], ['marble_01', 1024], ['medieval_blocks_02', 1024],
  ['painted_plaster_wall', 1024], ['red_laterite_soil_stones', 1024], ['rock_face_03', 1024], ['slate_floor', 1024],
  ['snow_02', 1024], ['snow_field_aerial', 1024],
];
const failed = [];
const guard = async (n, fn) => { try { await fn(); } catch (e) { failed.push(n); console.log('FAILED', n, e.message.slice(0, 160)); } };
const want = (n) => !only.length || only.includes(n);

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
