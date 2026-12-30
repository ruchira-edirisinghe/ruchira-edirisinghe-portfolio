import * as T from 'three';
import { rich } from './materials';
import { LITE } from './lite';

/**
 * One material for everything that is only painted. Its colour, polish, metal and
 * wear travel with the shape, so a whole world of painted things is one draw.
 * What gives them their finish is a trim sheet: one picture of long strips, worn
 * edges, brushed metal and planed wood, that every flat side borrows a strip of.
 */
const W = 1024, STRIPS = 4, H = 128;
function sheet() {
  const d = new Uint8Array(W * H * STRIPS * 4), row = (seed: number, n: number) => { const a = new Float32Array(n); let s = seed; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 4294967296; } return a; };
  const wave = (g: Float32Array, x: number, n: number) => { const u = x / W * n, i = u | 0, f = u - i, t = f * f * (3 - 2 * f); return g[i % n] * (1 - t) + g[(i + 1) % n] * t; };
  for (let s = 0; s < STRIPS; s++) for (let y = 0; y < H; y++) {
    const v = y / (H - 1), edge = Math.min(v, 1 - v) * 2, long = row(s * 977 + y * 31 + 5, 24), fine = row(s * 131 + y * 17 + 9, 340), chips = row(s * 71 + 3 + (v > .5 ? 1 : 0), 90), wide = row(s * 53 + (y >> 4) * 7, 12);
    for (let x = 0; x < W; x++) {
      const L = wave(long, x, 24), F = wave(fine, x, 340), C = wave(chips, x, 90), O = wave(wide, x, 12); let a = 1, r = .5;
      if (s === 1) { a = .94 + (L - .5) * .16 + (O - .5) * .08; r = .5 + (L - .5) * .5; const wear = Math.max(0, 1 - edge * 9); a += wear * .3 * C; r -= wear * .22 * C; } // brushed metal, bright along its edges
      if (s === 2) { const ring = Math.sin((v * 9 + O * 2.6 + L * .7) * 6.283) * .5 + .5; a = .86 + ring * .16 + (F - .5) * .12; r = .5 + (1 - ring) * .16; const seam = Math.max(0, 1 - edge * 14); a -= seam * .24; } // planed wood
      if (s === 3) { a = 1 + (O - .5) * .1; const chip = edge < .05 + C * C * .13 ? 1 : 0; a += chip * (C - .35) * .4; r = .5 + (O - .5) * .16 + chip * .2; } // paint, chipped along its edges
      const o = ((s * H + y) * W + x) * 4; d[o] = Math.max(0, Math.min(255, a * 128)); d[o + 1] = Math.max(0, Math.min(255, r * 255)); d[o + 3] = 255;
    }
  }
  const t = new T.DataTexture(d, W, H * STRIPS); t.wrapS = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.userData.keep = true; return t;
}

let made: T.MeshStandardMaterial | null = null;
export function painted() {
  if (made) return made; if (LITE.on) { const q = (made = new T.MeshStandardMaterial({ vertexColors: true })); q.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM;varying vec4 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=aM;vColor.rgb*=4.;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y;'); }; q.customProgramCacheKey = () => '|painted'; return q; } const m = (made = rich(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), {})), prev = m.onBeforeCompile, tS = { value: sheet() };
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.uniforms.tS = tS;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM,aK;attribute vec2 trim;varying vec4 vM,vK;varying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=aM;vK=aK*vec4(8.,1.,1.,1.);vT=trim;vColor.rgb*=4.;');
    s.fragmentShader = s.fragmentShader.replace('uniform vec4 dK;', 'varying vec4 vM,vK;varying vec2 vT;uniform sampler2D tS;\n#define dK vK\n').replace('#include <map_fragment>', `float tI=floor(vM.z*255.+.5);vec4 tC=texture2D(tS,vec2(vT.x*.5,(tI+mix(.03,.97,clamp(vT.y,0.,1.)))/${STRIPS}.));diffuseColor.rgb*=tC.r*1.992;\n#include <map_fragment>`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vM.x+(tC.g-.5)*.5,.03,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y;'); };
  m.customProgramCacheKey = () => '|painted'; return m;
}

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'envMap', 'lightMap', 'displacementMap'], HSL = { h: 0, s: 0, l: 0 };
/** Whether a material is paint and nothing else. */
export function plain(m: any) {
  if (m.type !== 'MeshStandardMaterial' || !m.userData.k || m.transparent || m.side !== T.FrontSide || m.vertexColors || m.flatShading || m.opacity !== 1 || m.envMapIntensity !== 1 || m.alphaTest || !m.depthWrite || m.wireframe || MAPS.some((k) => m[k])) return false;
  const c = m.color, e = m.emissive; return !(e.r + e.g + e.b) && Math.max(c.r, c.g, c.b) <= 4 && m.customProgramCacheKey() === '|rich00' && m.userData.k.dK.value.x <= 8;
}
/** Writes a paint into a shape. */
export function dip(g: T.BufferGeometry, m: any) {
  const n = g.attributes.position.count, c = m.color as T.Color, k = m.userData.k.dK.value as T.Vector4, col = new Uint16Array(n * 3), M = new Uint8Array(n * 4), K = new Uint8Array(n * 4), b = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255); c.getHSL(HSL);
  const strip = !g.attributes.trim ? 0 : m.metalness > .5 ? 1 : HSL.h > .03 && HSL.h < .13 && HSL.s > .2 && HSL.l < .42 && m.roughness > .45 ? 2 : 3, C = [c.r, c.g, c.b].map((v) => Math.round(v / 4 * 65535)), R = [b(m.roughness), b(m.metalness), strip, 255], Q = [b(k.x / 8), b(k.y), b(k.z), b(k.w)];
  for (let i = 0; i < n; i++) { col.set(C, i * 3); M.set(R, i * 4); K.set(Q, i * 4); }
  g.deleteAttribute('uv'); if (!g.attributes.trim) g.setAttribute('trim', new T.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('color', new T.BufferAttribute(col, 3, true)); g.setAttribute('aM', new T.BufferAttribute(M, 4, true)); g.setAttribute('aK', new T.BufferAttribute(K, 4, true)); return g;
}
