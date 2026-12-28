// Takes moves nobody uses out of the shared file.
//   node art/drop.mjs <name> <name> ...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const at = 'public/world/m/p/moves.glb', d = await io.read(at); for (const a of d.getRoot().listAnimations()) if (process.argv.includes(a.getName())) { a.listSamplers().forEach((s) => s.dispose()); a.dispose(); }
await d.transform(prune({ keepLeaves: true, keepAttributes: true })); await io.write(at, d); console.log(d.getRoot().listAnimations().map((a) => a.getName()).join(' '));
