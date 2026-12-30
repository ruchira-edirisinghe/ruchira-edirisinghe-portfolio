import * as T from 'three';
import { boxGeo, Kit, mat4, rnd, std, TAU } from '../engine/kit';

/** An outrigger fishing canoe with a square sail. */
export function oruwa(sail = '#c9733a') {
  const g = new T.Group(), k = new Kit(g), wood = std({ color: '#5b3a22', roughness: .8 }), cloth = std({ color: sail, roughness: .9, side: T.DoubleSide }), hull = new T.SphereGeometry(1, 24, 12, 0, TAU, Math.PI / 2, Math.PI / 2); hull.scale(.42, .6, 3.4); k.geo(wood, hull, 0, .55, 0); k.box(wood, .5, .3, 5.4, 0, .5, 0); k.geo(wood, new T.CylinderGeometry(.12, .08, 4.6, 10), 2.2, .16, 0, 0, Math.PI / 2); k.tube(wood, [[0, .8, 1.3], [1.3, .95, 1.3], [2.2, .2, 1.3]], .05, 14); k.tube(wood, [[0, .8, -1.3], [1.3, .95, -1.3], [2.2, .2, -1.3]], .05, 14); k.geo(wood, new T.CylinderGeometry(.05, .07, 5.4, 8), 0, 3.1, .3, 0, .08); k.geo(wood, new T.CylinderGeometry(.04, .05, 5.6, 8), 0, 3.3, -.5, 0, -.5);
  const s = new T.PlaneGeometry(3.4, 3.8, 10, 10), p = s.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos(p.getX(i) / 3.4 * 3) * .5); s.computeVertexNormals(); k.geo(cloth, s, 0, 3.5, .1, Math.PI / 2 + .2); k.flush(); return g;
}
/** The sides of a book that can ever be seen on its shelf: top, right, spine, left and the top once more. Whichever are wanted lie next to one another. */
const SIDES = [2, 0, 4, 1, 2], book = (() => { let g: T.BufferGeometry | null = null; return () => { if (g) return g; g = new T.BoxGeometry(1, 1, 1); const a = Array.from(g.index!.array); g.clearGroups(); g.setIndex(SIDES.flatMap((s) => a.slice(s * 6, s * 6 + 6))); return g; }; })();
/**
 * Books: a tidy or untidy shelf run, instanced. They stand in runs along the wall,
 * so those behind the camera are left out, and of the others only the sides that
 * face it are drawn. Shelves on one wall share a run for every `RUN` metres.
 */
const RUN = 12.4, LEAN = .17, EYE = new T.Vector3();
export function books(places: { x: number; y: number; z: number; ry: number; w: number }[], seed = 4, palette = ['#6b1f24', '#1f3a4f', '#3d2b1a', '#254a34', '#7a5a22', '#4a2a55', '#8a3a1e', '#23242c']) {
  interface Run { M: T.Matrix4[]; C: T.Color[]; ry: number; u0: number; u1: number; y0: number; y1: number }
  const r = rnd(seed), runs = new Map<string, Run>(); for (const p of places) { const c = Math.cos(p.ry), s = -Math.sin(p.ry), along = p.x * c + p.z * s, k = [p.ry.toFixed(3), Math.round(p.x * -s + p.z * c), Math.floor(along / RUN), +(p.y > 5.2)].join(), q = runs.get(k) ?? runs.set(k, { M: [], C: [], ry: p.ry, u0: 1e9, u1: -1e9, y0: 1e9, y1: -1e9 }).get(k)!; q.u0 = Math.min(q.u0, along - p.w / 2); q.u1 = Math.max(q.u1, along + p.w / 2); q.y0 = Math.min(q.y0, p.y); q.y1 = Math.max(q.y1, p.y + .4);
    let u = -p.w / 2; while (u < p.w / 2 - .06) { const t = .035 + r() * .055, h = .24 + r() * .13, d = .19 + r() * .05, tilt = r() > .93 ? .16 : 0; if (r() > .06) { q.M.push(mat4(p.x + Math.cos(p.ry) * (u + t / 2), p.y + h / 2, p.z - Math.sin(p.ry) * (u + t / 2), p.ry, 0, tilt, [t, h, d])); q.C.push(new T.Color(palette[Math.floor(r() * palette.length)]).offsetHSL(0, 0, (r() - .5) * .08)); } u += t + .004; } }
  const m = std({ color: '#fff', roughness: .62 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bp;varying vec3 bn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbp=position;bn=normal;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 bp;varying vec3 bn;').replace('#include <color_fragment>', `#include <color_fragment>
    float pg=max(step(.5,abs(bn.y)),step(.5,-bn.z));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.63,.47)*(.8+.2*sin(bp.x*160.)),pg*step(abs(bp.x),.4));float gd=step(.5,bn.z)*(step(abs(abs(bp.y)-.34),.018)+step(abs(abs(bp.y)-.28),.006)+step(abs(bp.y-.12),.07)*step(abs(bp.x),.3)*step(.4,fract(bp.y*46.)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.6,.24),clamp(gd,0.,1.)*.85);`); }; m.customProgramCacheKey = () => 'book';
  const all = new T.Group(); for (const q of runs.values()) {
    const g = book().clone(), o = new T.InstancedMesh(g, m, q.M.length), c = Math.cos(q.ry), s = -Math.sin(q.ry); q.M.forEach((x, i) => { o.setMatrixAt(i, x); o.setColorAt(i, q.C[i]); }); o.receiveShadow = true; o.computeBoundingSphere(); o.userData.size = 3;
    // some lean over a little, so the right and left sides are let go only once the camera is well past the last book
    o.onBeforeRender = (_r, _s, cam) => { const e = o.worldToLocal(EYE.setFromMatrixPosition(cam.matrixWorld)), u = e.x * c + e.z * s, slack = LEAN * Math.max(Math.abs(e.y - q.y0), Math.abs(e.y - q.y1)), right = u > q.u0 - slack, left = u < q.u1 + slack, top = e.y > q.y0, from = right ? (top ? 0 : 1) : 2, to = left ? (top && !right ? 5 : 4) : 3; g.setDrawRange(from * 6, (to - from) * 6); };
    all.add(o); }
  return all;
}
export { boxGeo };
