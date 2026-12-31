// Takes the pictures of a model that is only ever seen from far away (world/engine/afar.ts).
//   node art/afar.mjs <base address of a running world> <world> <model> <x,y,z,height,turn> [pixels] [degrees between two]
// Writes public/world/far/<model>.webp and prints the line for the world.
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const [base, world, model, place, N = '384', step = '4.5'] = process.argv.slice(2), [x, y, z, h, ry] = place.split(',').map(Number), n = +N, SS = 3;
const b = await chromium.launch({ channel: process.env.WORLD_BROWSER ?? 'msedge', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--mute-audio'] }), p = await b.newPage();
await p.goto(`${base}/?q=high&go=1&at=${world}`); await p.waitForFunction(() => window.__g?.mode === 'play', null, { timeout: 60000 });
await p.evaluate(([m, x, y, z, h, ry]) => { window.__o = __g.w.put(m, x, y, z, h, ry, { cast: false }); }, [model, x, y, z, h, ry]); await p.waitForTimeout(5000);
const out = await p.evaluate(async ([n, SS, step]) => {
  const g = __g, w = g.w, r = g.r, o = __o, V = g.player.pos.constructor, S = [], D = Math.PI / 180; g.draw = () => {};
  let ms = []; o.updateWorldMatrix(true, true); o.traverse((q) => q.isMesh && ms.push(q)); const lo = new V(1e9, 1e9, 1e9), hi = new V(-1e9, -1e9, -1e9), v = new V();
  for (const q of ms) { const a = q.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(q.matrixWorld); lo.min(v); hi.max(v); } }
  const c = lo.clone().add(hi).multiplyScalar(.5), H = (hi.y - lo.y) / 2; let W = 0; for (const q of ms) { const a = q.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(q.matrixWorld); W = Math.max(W, Math.hypot(v.x - c.x, v.z - c.z)); } }
  // every place one can stand, and the camera a few metres round it
  for (let X = -220; X <= 220; X += 4) for (let Z = -220; Z <= 220; Z += 4) { v.set(X, 0, Z); w.bound(v); if (Math.hypot(v.x - X, v.z - Z) < .5) S.push([X, Z]); }
  const mid = Math.atan2(w.spawn.x - c.x, w.spawn.z - c.z), A = S.map(([X, Z]) => { let a = Math.atan2(X - c.x, Z - c.z) - mid; return a - Math.PI * 2 * Math.round(a / Math.PI / 2); }), near = Math.min(...S.map(([X, Z]) => Math.hypot(X - c.x, Z - c.z)));
  const a0 = mid + Math.min(...A) - 3 * D, a1 = mid + Math.max(...A) + 3 * D, k = Math.ceil((a1 - a0) / (step * D)) + 1, da = (a1 - a0) / (k - 1);
  const L = 9, sun = w.sun.shadow.camera.clone(), RT = w.sun.shadow.map.constructor; sun.layers.set(L); w.root.traverse((q) => q.isLight && q.layers.enable(L)); for (const q of ms) { q.layers.set(L); q.receiveShadow = false; }
  Object.assign(sun, { left: -W, right: W, top: H, bottom: -H, near: .1, far: W * 2 + 60, zoom: 1 }); sun.updateProjectionMatrix(); const s = n * SS, rt = new RT(s, s, { type: 1016 }), F = new Float32Array(s * s * 4), views = [], bg = g.scene.background, fog = g.scene.fog; g.scene.background = null; g.scene.fog = null; r.setClearColor(0, 0); r.shadowMap.autoUpdate = false;
  for (let i = 0; i < k; i++) {
    const a = a0 + da * i; sun.position.set(c.x + Math.sin(a) * (W + 30), c.y, c.z + Math.cos(a) * (W + 30)); sun.up.set(0, 1, 0); sun.lookAt(c); sun.updateMatrixWorld(); r.setRenderTarget(rt); r.clear(); r.render(g.scene, sun);
    const U = new Uint16Array(s * s * 4); r.readRenderTargetPixels(rt, 0, 0, s, s, U); const half = (q) => { const e = (q >> 10) & 31, f = q & 1023; return (q >> 15 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : f * 2 ** -24); }; for (let j = 0; j < U.length; j++) F[j] = half(U[j]);
    // to its final size in plain light, then packed as a square root; empty places take the colour next to them
    const T = new Uint8Array(n * n * 4), C = new Float32Array(n * n * 4); for (let Y = 0; Y < n; Y++) for (let X = 0; X < n; X++) { const t = [0, 0, 0, 0]; for (let q = 0; q < SS; q++) for (let e = 0; e < SS; e++) { const j = ((Y * SS + q) * s + X * SS + e) * 4, al = Math.min(1, F[j + 3]); t[0] += Math.min(4, F[j]) * al; t[1] += Math.min(4, F[j + 1]) * al; t[2] += Math.min(4, F[j + 2]) * al; t[3] += al; } const j = (Y * n + X) * 4; for (let q = 0; q < 3; q++) C[j + q] = t[3] ? t[q] / t[3] : -1; C[j + 3] = t[3] / SS / SS; }
    for (let pass = 0; pass < 6; pass++) { const B = C.slice(); for (let Y = 0; Y < n; Y++) for (let X = 0; X < n; X++) { const j = (Y * n + X) * 4; if (B[j] >= 0) continue; let m = 0; const t = [0, 0, 0]; for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x2 = X + e, y2 = Y + f; if (x2 < 0 || y2 < 0 || x2 >= n || y2 >= n) continue; const J = (y2 * n + x2) * 4; if (B[J] < 0) continue; m++; for (let q = 0; q < 3; q++) t[q] += B[J + q]; } if (m) for (let q = 0; q < 3; q++) C[j + q] = t[q] / m; } }
    for (let Y = 0; Y < n; Y++) for (let X = 0; X < n; X++) { const j = (Y * n + X) * 4, J = ((n - 1 - Y) * n + X) * 4; for (let q = 0; q < 3; q++) T[J + q] = Math.round(Math.sqrt(Math.max(0, C[j + q]) / 4) * 255); T[J + 3] = Math.round(C[j + 3] * 255); }
    let str = ''; for (let j = 0; j < T.length; j += 8192) str += String.fromCharCode(...T.subarray(j, j + 8192)); views.push(btoa(str));
  }
  return { views, near, c: c.toArray(), s: [W, H], a: [a0, da, k] };
}, [n, SS, +step]);
await b.close();
const cols = Math.min(8, Math.ceil(Math.sqrt(out.a[2]))), rows = Math.ceil(out.a[2] / cols), f = (v) => +v.toFixed(4);
mkdirSync('public/world/far', { recursive: true });
// the first picture is at the bottom left, as pictures are read from the bottom up
await sharp({ create: { width: cols * n, height: rows * n, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(out.views.map((v, i) => ({ input: Buffer.from(v, 'base64'), raw: { width: n, height: n, channels: 4 }, left: (i % cols) * n, top: (rows - 1 - Math.floor(i / cols)) * n }))).webp({ quality: 88, alphaQuality: 95, effort: 6, exact: true }).toFile(`public/world/far/${model}.webp`);
console.log(`nearest ${out.near.toFixed(0)} m, ${cols * n}x${rows * n}\nafar(w, '${model}', { c: [${out.c.map(f)}], s: [${out.s.map(f)}], a: [${f(out.a[0])}, ${f(out.a[1])}, ${out.a[2]}], g: [${cols}, ${rows}] });`);
