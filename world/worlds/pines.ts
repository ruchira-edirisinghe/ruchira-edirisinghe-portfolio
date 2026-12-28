import * as T from 'three';
import type { World } from '../engine/world';
import { mat4, rnd, smooth, std, TAU } from '../engine/kit';
import { plant } from '../engine/fx';

/** A pine under snow: a tapering trunk and rings of drooping boughs, each a ridge with ragged edges, white on top and dark beneath. */
function pine(seed: number) {
  const r = rnd(seed), P: number[] = [], C: number[] = [], I: number[] = [], H = 6.4 + r() * 2.6, snow = new T.Color('#f2f7ff'), dark = new T.Color('#1d3b33'), mid = new T.Color('#3c6a58'), bark = new T.Color('#4a382e'), c = new T.Color();
  const put = (x: number, y: number, z: number, k: T.Color) => { P.push(x, y, z); C.push(k.r, k.g, k.b); return P.length / 3 - 1; }; const lean = (r() - .5) * .3, at = (y: number) => lean * Math.pow(y / H, 2);
  for (let j = 0; j <= 5; j++) for (let i = 0; i < 7; i++) { const y = j / 5 * H * .97, a = i / 7 * TAU, R = .2 * (1 - j / 5.3) * (j ? 1 : 1.35); put(at(y) + Math.cos(a) * R, y - .3, Math.sin(a) * R, bark); if (j && i < 7) { const a0 = (j - 1) * 7 + i, a1 = (j - 1) * 7 + (i + 1) % 7; I.push(a0, a0 + 7, a1, a1, a0 + 7, a1 + 7); } }
  const tiers = 11; for (let t = 0; t < tiers; t++) { const u = t / (tiers - 1), y = H * (.15 + u * .82), L = (H * .29) * Math.pow(1 - u, .8) + .24, n = Math.round(11 - u * 5), a0 = r() * TAU;
    for (let b = 0; b < n; b++) { const a = a0 + (b + (r() - .5) * .5) / n * TAU, l = L * (.82 + r() * .3), w = l * .3 + .05, sag = .34 + r() * .16 - u * .3, sx = -Math.sin(a), sz = Math.cos(a), S = 6, load = .55 + r() * .45, from = P.length / 3;
      for (let i = 0; i <= S; i++) { const v = i / S, out = l * v, h = y - sag * l * v * v + .1 * l * Math.sin(v * 3), k = w * Math.sin(Math.PI * Math.min(1, v * .86 + .12)) * (i % 2 ? 1.12 : .74), th = .13 * l * (1 - v) + .03, x = at(y) + Math.cos(a) * out, z = Math.sin(a) * out; c.copy(mid).lerp(snow, smooth(.1, .5, load)); put(x, h + th, z, c); c.copy(mid).lerp(snow, smooth(.45, .9, load + (r() - .5) * .5)); put(x + sx * k, h - k * .42, z + sz * k, c); put(x - sx * k, h - k * .42, z - sz * k, c); put(x, h - .05, z, dark); }
      for (let i = 0; i < S; i++) { const o = from + i * 4, q = o + 4; I.push(o, o + 1, q, q, o + 1, q + 1, o, q, o + 2, o + 2, q, q + 2, o + 3, q + 3, o + 1, o + 1, q + 3, q + 1, o + 3, o + 2, q + 3, q + 3, o + 2, q + 2); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

/** Woods on the slopes. `free` says where there is room. */
export function pines(w: World, n: number, place: (r: () => number) => [number, number], free: (x: number, z: number) => boolean) {
  const r = rnd(404), m = std({ vertexColors: true, roughness: .82, side: T.DoubleSide }, { scale: .7, bump: .5, stain: .15 }), at: [number, number][] = [], K = [5, 17, 29, 41].map((s) => new T.Mesh(pine(s), m)), M: T.Matrix4[][] = K.map(() => []);
  for (let i = 0; i < n * 8 && at.length < n; i++) { const [x, z] = place(r); if (!free(x, z) || at.some(([a, b]) => Math.hypot(a - x, b - z) < 2.6)) continue; at.push([x, z]); const s = .62 + Math.pow(r(), 1.6) * .75; M[at.length % K.length].push(mat4(x, w.ground(x, z) - .1, z, r() * TAU, (r() - .5) * .06, 0, s)); w.circle(x, z, .34 * s + .1); }
  K.forEach((k, i) => plant(w, k, M[i]));
}
