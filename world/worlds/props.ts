import * as T from 'three';
import { boxGeo, glow, Kit, mat4, rnd, std, TAU } from '../engine/kit';

/** An outrigger fishing canoe with a square sail. */
export function oruwa(sail = '#c9733a') {
  const g = new T.Group(), k = new Kit(g), wood = std({ color: '#5b3a22', roughness: .8 }), cloth = std({ color: sail, roughness: .9, side: T.DoubleSide }), hull = new T.SphereGeometry(1, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2); hull.scale(.42, .6, 3.4); k.geo(wood, hull, 0, .55, 0); k.box(wood, .5, .3, 5.4, 0, .5, 0); k.geo(wood, new T.CylinderGeometry(.12, .08, 4.6, 10), 2.2, .16, 0, 0, Math.PI / 2); k.tube(wood, [[0, .8, 1.3], [1.3, .95, 1.3], [2.2, .2, 1.3]], .05, 14); k.tube(wood, [[0, .8, -1.3], [1.3, .95, -1.3], [2.2, .2, -1.3]], .05, 14); k.geo(wood, new T.CylinderGeometry(.05, .07, 5.4, 8), 0, 3.1, .3, 0, .08); k.geo(wood, new T.CylinderGeometry(.04, .05, 5.6, 8), 0, 3.3, -.5, 0, -.5);
  const s = new T.PlaneGeometry(3.4, 3.8, 10, 10), p = s.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos(p.getX(i) / 3.4 * 3) * .5); s.computeVertexNormals(); k.geo(cloth, s, 0, 3.5, .1, Math.PI / 2 + .2); k.flush(); return g;
}
/** Books: a tidy or untidy shelf run, instanced. */
export function books(places: { x: number; y: number; z: number; ry: number; w: number }[], seed = 4, palette = ['#6b1f24', '#1f3a4f', '#3d2b1a', '#254a34', '#7a5a22', '#4a2a55', '#8a3a1e', '#23242c']) {
  const r = rnd(seed), M: T.Matrix4[] = [], C: T.Color[] = []; for (const p of places) { let u = -p.w / 2; while (u < p.w / 2 - .06) { const t = .035 + r() * .055, h = .24 + r() * .13, d = .19 + r() * .05, tilt = r() > .93 ? .16 : 0; if (r() > .06) { M.push(mat4(p.x + Math.cos(p.ry) * (u + t / 2), p.y + h / 2, p.z - Math.sin(p.ry) * (u + t / 2), p.ry, 0, tilt, [t, h, d])); C.push(new T.Color(palette[Math.floor(r() * palette.length)]).offsetHSL(0, 0, (r() - .5) * .08)); } u += t + .004; } }
  const m = std({ color: '#fff', roughness: .62 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bp;varying vec3 bn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbp=position;bn=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 bp;varying vec3 bn;').replace('#include <color_fragment>', `#include <color_fragment>
    float pg=max(step(.5,abs(bn.y)),step(.5,-bn.z));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.63,.47)*(.8+.2*sin(bp.x*160.)),pg*step(abs(bp.x),.4));float gd=step(.5,bn.z)*(step(abs(abs(bp.y)-.34),.018)+step(abs(abs(bp.y)-.28),.006)+step(abs(bp.y-.12),.07)*step(abs(bp.x),.3)*step(.4,fract(bp.y*46.)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.6,.24),clamp(gd,0.,1.)*.85);`); }; m.customProgramCacheKey = () => 'book';
  const o = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), m, M.length); M.forEach((x, i) => { o.setMatrixAt(i, x); o.setColorAt(i, C[i]); }); o.receiveShadow = true; o.computeBoundingSphere(); return o;
}
export { boxGeo };
const clampT = (v: number) => Math.min(1, Math.max(0, v));
