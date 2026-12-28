// Shrinks what people.py wrote and puts it where the world looks for it.
//   node art/pack.mjs <folder with the .glb files> [names,csv]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [from, only] = process.argv.slice(2), to = 'public/world/m/p';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
let sum = 0;
for (const f of readdirSync(from).filter((f) => f.endsWith('.glb') && (!only || only.split(',').includes(f.slice(0, -4))))) {
  const d = await io.read(join(from, f)), moves = f === 'moves.glb';
  if (moves) for (const a of d.getRoot().listAnimations()) for (const c of a.listChannels()) if (c.getTargetPath() === 'scale' || (c.getTargetPath() === 'translation' && c.getTargetNode()?.getName() !== 'hips')) c.dispose();
  await d.transform(dedup(), weld(), resample({ tolerance: moves ? 2e-3 : 1e-4 }), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 13, quantizeNormal: 8, quantizeColor: 8 }));
  const out = join(to, f); await io.write(out, d); const n = statSync(out).size; sum += n; console.log(f, (n / 1024).toFixed(0) + ' KB');
}
console.log('all', (sum / 1024).toFixed(0) + ' KB');
