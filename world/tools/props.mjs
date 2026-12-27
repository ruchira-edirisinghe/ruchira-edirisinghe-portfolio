// Packs the photo-scanned props (Poly Haven), people and animals (Rocketbox) and the
// spaceman into small files: fewer triangles, WebP textures, meshopt.
// Usage: node world/tools/props.mjs <folder of glb/gltf> [name=triangles,texture ...]
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, weld, simplify, join, flatten, textureCompress, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [src, ...args] = process.argv.slice(2), out = 'public/world/m';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
const one = async (a) => {
  const [n, o = ''] = a.split('='), [max = 8000, tex = 512] = o.split(',').filter(Boolean).map(Number), [id, to = id] = n.split(':');
  const f = [`${src}/${id}.glb`, `${src}/${id}/${id}.gltf`].find((x) => fs.existsSync(x)); if (!f) return console.log('missing', id);
  const doc = await io.read(f); doc.setLogger(new Logger(Logger.Verbosity.ERROR)); const before = tris(doc), moving = doc.getRoot().listAnimations().length || doc.getRoot().listSkins().length;
  const s = [unpartition(), dedup(), prune({ keepLeaves: true }), resample()]; if (!moving) s.push(flatten(), join()); s.push(weld());
  if (before > max) s.push(simplify({ simplifier: MeshoptSimplifier, ratio: max / before, error: .06 }));
  s.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 80, slots: /^baseColorTexture$/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 74 }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await doc.transform(...s); const g = path.join(out, to + '.glb'); await io.write(g, doc);
  console.log(to.padEnd(18), String(Math.round(before)).padStart(8), '>', String(Math.round(tris(doc))).padStart(6), (fs.statSync(g).size / 1024 | 0) + ' KB', doc.getRoot().listAnimations().map((x) => x.getName()).join(' ').slice(0, 90));
};
for (let i = 0; i < args.length; i += 4) await Promise.all(args.slice(i, i + 4).map(one));
