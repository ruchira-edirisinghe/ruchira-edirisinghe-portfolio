// Adds the moves in a file to the ones everybody shares, replacing those with the same name.
//   node art/join.mjs <moves to add.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, prune, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const to = 'public/world/m/p/moves.glb', d = await io.read(to), s = await io.read(process.argv[2]), root = d.getRoot(), node = new Map(root.listNodes().map((n) => [n.getName(), n])), buf = root.listBuffers()[0];
await d.transform(dequantize());
const copy = (a) => d.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buf);
for (const a of s.getRoot().listAnimations()) {
  root.listAnimations().find((x) => x.getName() === a.getName())?.dispose(); const out = d.createAnimation(a.getName()), seen = new Map(), acc = (x) => seen.get(x) ?? seen.set(x, copy(x)).get(x);
  for (const c of a.listChannels()) {
    const n = node.get(c.getTargetNode().getName()), path = c.getTargetPath(); if (!n || path === 'scale' || (path === 'translation' && n.getName() !== 'hips')) continue; const q = c.getSampler();
    const m = d.createAnimationSampler().setInterpolation(q.getInterpolation()).setInput(acc(q.getInput())).setOutput(acc(q.getOutput())); out.addSampler(m).addChannel(d.createAnimationChannel().setTargetNode(n).setTargetPath(path).setSampler(m));
  }
  console.log(a.getName(), out.listChannels().length);
}
await d.transform(resample({ tolerance: 2e-3 }), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(to, d);
console.log(root.listAnimations().map((a) => a.getName()).join(' '));
