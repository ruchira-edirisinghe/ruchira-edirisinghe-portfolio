// Shrinks the website's figures (public/models) in place.
//   node art/figures.mjs
// Their shaders bend them in model space, so the shapes stay in plain numbers at the size
// they have: positions are only rounded to a step nobody can see, which packs far better.
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const f of ['contact/astronaut-wave', 'contact/astronaut', 'contact/desk', 'contact/gloves', 'about/ufo']) {
  const p = `public/models/${f}.glb`, was = statSync(p).size, d = await io.read(p);
  if (d.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'EXT_meshopt_compression')) { console.log(f, 'done before'); continue; }
  await d.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE] }), weld());
  const seen = new Set();
  for (const m of d.getRoot().listMeshes()) for (const q of m.listPrimitives()) {
    const a = q.getAttribute('POSITION'); if (!a || seen.has(a)) continue; seen.add(a);
    const lo = a.getMin([]), hi = a.getMax([]), step = 2 ** Math.floor(Math.log2(Math.max(...hi.map((v, i) => v - lo[i])) / 16384));
    a.setArray(a.getArray().map((v) => Math.round(v / step) * step));
  }
  await d.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD_\d)$/, quantizeNormal: 10, quantizeTexcoord: 14 }), prune({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.BUFFER], keepAttributes: true, keepLeaves: true }));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(p, d); console.log(f, (was / 1024).toFixed(0), '->', (statSync(p).size / 1024).toFixed(0), 'KB');
}
