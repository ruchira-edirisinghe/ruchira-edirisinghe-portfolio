import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canBitmap, surface, track } from './assets';
import { bumps } from './normal';
import { rich, type Rich } from './materials';
import { LITE } from './lite';
import { dip, painted, plain } from './trim';

export const rnd = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

export const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.7;a*=.5;}return s;}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn3(p);p=p*2.03+17.7;a*=.5;}return s;}
`;

/** The same noise painted once, 64 steps wide, for patterns that are looked up on every point of the screen. */
export const PAINTED = { value: null as T.Texture | null };
export const LOOKUP = 'uniform sampler2D nT;float fbmT(vec2 p){return texture2D(nT,p/64.+.5).r;}';
export function paintNoise(r: T.WebGLRenderer) {
  const t = new T.WebGLRenderTarget(1024, 1024, { format: T.RedFormat, type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping }), was = r.getRenderTarget();
  const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + NOISE + 'void main(){gl_FragColor=vec4(fbm((v-.5)*64.),0.,0.,1.);}' }), o = new T.Mesh(new T.PlaneGeometry(2, 2), m); o.frustumCulled = false;
  r.setRenderTarget(t); r.render(o, new T.Camera()); r.setRenderTarget(was); m.dispose(); o.geometry.dispose(); t.texture.userData.keep = true; PAINTED.value = t.texture;
}

/** Adds shader code to a standard material without losing its lighting. */
export function patch(m: T.Material, key: string, fn: (s: any) => void) {
  const prev = m.onBeforeCompile, pk = m.customProgramCacheKey?.bind(m);
  const had = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
  m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); fn(s); };
  m.customProgramCacheKey = () => (had ? pk() : '') + '|' + key;
  return m;
}
const worldPos = (s: any) => {
  if (s.vertexShader.includes('vWp;')) return;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
    .replace('#include <project_vertex>', `#include <project_vertex>
    vec4 wpp=vec4(transformed,1.);
    #ifdef USE_INSTANCING
    wpp=instanceMatrix*wpp;
    #endif
    vWp=(modelMatrix*wpp).xyz;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\n' + NOISE + (LITE.on ? LOOKUP + '\n#define fbm fbmT\n' : '')); if (LITE.on) s.uniforms.nT = PAINTED;
};
/** Large soft stains, so tiled photographs never look tiled. */
export const grime = <M extends T.Material>(m: M, amount = 0.35, scale = 0.12) => LITE.on ? m : patch(m, 'grime', (s) => {
  worldPos(s); s.uniforms.gK = { value: new T.Vector2(amount, scale) }; s.uniforms.nT = PAINTED;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 gK;' + LOOKUP).replace('#include <map_fragment>', `#include <map_fragment>
  float gA=fbmT(vWp.xz*gK.y+vWp.y*gK.y*1.7);
  diffuseColor.rgb*=mix(1.,.45+gA*1.15,gK.x);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor=clamp(roughnessFactor*(1.+(gA-.5)*gK.x*1.4),.04,1.);`);
}) as M;
export { worldPos };

export const std = (p: T.MeshStandardMaterialParameters, o: Rich = {}) => rich(new T.MeshStandardMaterial({ roughness: 0.6, metalness: 0, ...p }), { bump: p.normalMap ? .18 : .45, stain: p.map ? .22 : .4, ...o });
/** Lacquer, glass and wet paint: a clear coat over the colour. */
export const coat = (p: T.MeshPhysicalMaterialParameters, o: Rich = {}) => rich(new T.MeshPhysicalMaterial({ roughness: .5, clearcoat: 1, clearcoatRoughness: .12, ...p }), { bump: .15, stain: .2, ...o });
export const pbr = (id: string, tile = 2, p: T.MeshStandardMaterialParameters = {}, g = 0.35) => grime(rich(new T.MeshStandardMaterial({ ...surface(id, tile), roughness: 1, metalness: 0, ...p }), { bump: .22, stain: .25, scale: .8 }), g);
/** A light: brighter than white, so the bloom picks it up. */
export const glow = (c: T.ColorRepresentation, k = 3) => { const m = new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), toneMapped: false }); m.userData.glow = true; return m; };
/** Every light in a kit is drawn in one go, each with its own colour. */
const GLOW = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

const M4 = new T.Matrix4(), Q = new T.Quaternion(), EU = new T.Euler(), V = new T.Vector3(), S = new T.Vector3();
export const mat4 = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s: number | [number, number, number] = 1) => {
  EU.set(rx, ry, rz, 'YXZ'); Q.setFromEuler(EU);
  typeof s === 'number' ? S.setScalar(s) : S.set(...s);
  return M4.compose(V.set(x, y, z), Q, S).clone();
};

/**
 * A box with softened edges and texture coordinates in metres. Real things have
 * no razor edges: the thin bevel is what catches the light.
 */
export function boxGeo(w: number, h: number, d: number, bevel = Math.min(.035, Math.min(w, h, d) * .16)) {
  const x = w / 2, y = h / 2, z = d / 2, b = bevel, P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  const quad = (p: number[][], n: number[][], ax: 0 | 1 | 2) => {
    const o = P.length / 3, e1 = p[1].map((v, i) => v - p[0][i]), e2 = p[2].map((v, i) => v - p[0][i]), c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], out = c[0] * n[0][0] + c[1] * n[0][1] + c[2] * n[0][2] > 0;
    p.forEach((q, i) => { P.push(...q); N.push(...n[i]); U.push(...(ax === 0 ? [q[2] + z, q[1] + y] : ax === 1 ? [q[0] + x, q[2] + z] : [q[0] + x, q[1] + y])); });
    const t = p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]; for (let i = 0; i < t.length; i += 3) I.push(o + t[i], o + t[i + (out ? 1 : 2)], o + t[i + (out ? 2 : 1)]);
  };
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], S = (v: number[], s: number) => v.map((k) => k * s);
  const fx = (s: number, j: number, k: number) => [s * x, j * (y - b), k * (z - b)], fy = (s: number, i: number, k: number) => [i * (x - b), s * y, k * (z - b)], fz = (s: number, i: number, j: number) => [i * (x - b), j * (y - b), s * z];
  for (const s of [-1, 1]) {
    quad([fx(s, -1, -1), fx(s, 1, -1), fx(s, 1, 1), fx(s, -1, 1)], [0, 0, 0, 0].map(() => S(X, s)), 0);
    quad([fy(s, -1, -1), fy(s, 1, -1), fy(s, 1, 1), fy(s, -1, 1)], [0, 0, 0, 0].map(() => S(Y, s)), 1);
    quad([fz(s, -1, -1), fz(s, 1, -1), fz(s, 1, 1), fz(s, -1, 1)], [0, 0, 0, 0].map(() => S(Z, s)), 2);
    for (const t of [-1, 1]) {
      quad([fx(s, t, -1), fx(s, t, 1), fy(t, s, 1), fy(t, s, -1)], [S(X, s), S(X, s), S(Y, t), S(Y, t)], 0);
      quad([fx(s, -1, t), fx(s, 1, t), fz(t, s, 1), fz(t, s, -1)], [S(X, s), S(X, s), S(Z, t), S(Z, t)], 0);
      quad([fy(s, -1, t), fy(s, 1, t), fz(t, 1, s), fz(t, -1, s)], [S(Y, s), S(Y, s), S(Z, t), S(Z, t)], 1);
      for (const q of [-1, 1]) quad([fx(s, t, q), fy(t, s, q), fz(q, s, t)], [S(X, s), S(Y, t), S(Z, q)], 0);
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
  // which part of a trim strip each corner gets: along the longer way of its side, and from edge to edge across the other
  const F = new Float32Array(U.length); for (let i = 0; i < U.length; i += 2) { const j = i / 2 * 3, ax = Math.abs(N[j]) > .5 ? 0 : Math.abs(N[j + 1]) > .5 ? 1 : 2, u = ax === 0 ? d : w, v = ax === 1 ? d : h; if (u >= v) { F[i] = U[i]; F[i + 1] = U[i + 1] / v; } else { F[i] = U[i + 1]; F[i + 1] = U[i] / u; } } g.setAttribute('trim', new T.BufferAttribute(F, 2)); return g;
}
export function scaleUV(g: T.BufferGeometry, u: number, v: number) {
  const a = g.attributes.uv as T.BufferAttribute; if (!a) return g;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v);
  return g;
}

/** Shapes asked for again and again are only worked out once. */
const boxes = new Map<string, T.BufferGeometry>();
const boxOf = (w: number, h: number, d: number) => { const k = `${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)}`; let g = boxes.get(k); if (!g) { if (boxes.size > 4000) boxes.clear(); boxes.set(k, (g = boxGeo(w, h, d))); } return g; };

/** Collects pieces and merges them by material: a whole building in a few draw calls. */
export class Kit {
  parts = new Map<T.Material, T.BufferGeometry[]>();
  constructor(public root: T.Object3D) {}
  add(m: T.Material, g: T.BufferGeometry, at: T.Matrix4) {
    let q = g.index ? g : g;
    if (!q.index) { q = q.clone(); q.setIndex([...Array(q.attributes.position.count).keys()]); } else q = q.clone();
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'trim'].includes(k)) q.deleteAttribute(k);
    if (!q.attributes.uv) q.setAttribute('uv', new T.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
    q.morphAttributes = {};
    q.applyMatrix4(at);
    if (m.userData.glow && !m.transparent && m.side === T.FrontSide) { const c = (m as T.MeshBasicMaterial).color, n = q.attributes.position.count, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) { f[i * 3] = c.r; f[i * 3 + 1] = c.g; f[i * 3 + 2] = c.b; } q.setAttribute('color', new T.BufferAttribute(f, 3)); m = GLOW; }
    (this.parts.get(m) ?? this.parts.set(m, []).get(m)!).push(q);
    return this;
  }
  /** Box standing on y. */
  box(m: T.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) { return this.add(m, boxOf(w, h, d), mat4(x, y + h / 2, z, ry, rx, rz)); }
  cyl(m: T.Material, rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 20, open = false) {
    return this.add(m, scaleUV(new T.CylinderGeometry(rt, rb, h, seg, 1, open), TAU * Math.max(rt, rb), h), mat4(x, y + h / 2, z));
  }
  geo(m: T.Material, g: T.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s: number | [number, number, number] = 1) { return this.add(m, g, mat4(x, y, z, ry, rx, rz, s)); }
  lathe(m: T.Material, pts: [number, number][], x: number, y: number, z: number, seg = 32) {
    return this.add(m, scaleUV(new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), seg), 8, 8), mat4(x, y, z));
  }
  tube(m: T.Material, pts: [number, number, number][], r: number, seg = 24, rs = 6) {
    return this.add(m, scaleUV(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), seg, r, rs), 6, 1), mat4(0, 0, 0));
  }
  /** The same as flush, with a rest between materials. */
  async settle(rest: () => Promise<void>) { const all: [T.Material, T.BufferGeometry[]][][] = [], paint: T.BufferGeometry[] = []; for (const p of [...this.parts]) if (plain(p[0])) { for (const g of p[1]) { await rest(); paint.push(dip(g, p[0])); } } else all.push([p]); if (paint.length) all.push([[painted(), paint]]); for (const p of all) { this.parts = new Map(p); this.flush(); await rest(); } this.parts.clear(); }
  flush(cast = true, receive = true) {
    const out: T.Mesh[] = [];
    // whatever is only painted goes into one shape, each piece with its own paint
    for (const [m, gs] of [...this.parts]) if (plain(m)) { gs.forEach((q) => dip(q, m)); const M = painted(); this.parts.delete(m); this.parts.set(M, [...(this.parts.get(M) ?? []), ...gs]); } else if (m !== painted()) gs.forEach((q) => q.deleteAttribute('trim'));
    for (const [m, gs] of this.parts) {
      const g = mergeGeometries(gs, false); if (!g) { console.warn('merge failed', m.name); continue; }
      const mesh = new T.Mesh(g, m);
      const lit = !(m as any).isMeshBasicMaterial && !(m as any).transparent;
      mesh.castShadow = cast && lit; mesh.receiveShadow = receive && lit;
      this.root.add(mesh); out.push(mesh); gs.forEach((q) => q.dispose());
    }
    this.parts.clear();
    return out;
  }
}

/* ---- surfaces drawn in code ---- */
const cv = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
export const canvasTex = (c: HTMLCanvasElement, srgb = true, repeat = false) => {
  const t = new T.CanvasTexture(c); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
};
/** Height map to normal map, worked out in a worker where the browser can. */
let bumper: Worker | undefined, asks = 0; const answers = new Map<number, (b: ImageBitmap) => void>();
function normalFrom(c: HTMLCanvasElement, k = 2): T.Texture {
  if (!canBitmap) { const w = c.width, h = c.height, s = c.getContext('2d')!.getImageData(0, 0, w, h).data, [o, x] = cv(w, h), im = x.createImageData(w, h); bumps(s, new Uint32Array(im.data.buffer), w, h, k); x.putImageData(im, 0, 0); return canvasTex(o, false, true); }
  if (!bumper) { bumper = new Worker(new URL('./normal.worker.ts', import.meta.url), { type: 'module' }); bumper.onmessage = ({ data }) => { answers.get(data.id)?.(data.b); answers.delete(data.id); }; }
  const t = new T.Texture(), id = ++asks; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; t.flipY = false; (t as any).isCanvasTexture = true; t.userData.press = true;
  track(new Promise<void>((f) => { answers.set(id, (b) => { t.image = b; t.needsUpdate = true; f(); }); })); void createImageBitmap(c).then((p) => bumper!.postMessage({ id, p, k }, [p])); return t;
}
/** Spacecraft panelling: plates, seams, bolts, scratches and stencils. */
type Plates = { base?: string; tile?: number; seed?: number; metal?: number; rough?: number; plates?: number; marks?: boolean };
const plated = new Map<string, ReturnType<typeof plate>>();
export const panels = (o: Plates = {}) => { const k = JSON.stringify(o); let p = plated.get(k); if (!p) plated.set(k, (p = plate(o))); return p; };
function plate(opts: Plates) {
  const { base = '#8d939c', tile = 4, seed = 1, metal = 0.55, rough = 0.5, plates = 5, marks = true } = opts, n = 1024, r = rnd(seed);
  const [c, x] = cv(n), [hc, hx] = cv(n), [rc, rx] = cv(n);
  x.fillStyle = base; x.fillRect(0, 0, n, n); hx.fillStyle = '#999'; hx.fillRect(0, 0, n, n); rx.fillStyle = `rgb(255,${rough * 255},${metal * 255})`; rx.fillRect(0, 0, n, n);
  const split = (X: number, Y: number, W: number, H: number, d: number) => {
    if (d > 0 && (W > 150 || H > 150) && (d > plates - 2 || r() > .22)) {
      const t = [.25, .5, .5, .75, .33][Math.floor(r() * 5)];
      if (W > H) { split(X, Y, W * t, H, d - 1); split(X + W * t, Y, W * (1 - t), H, d - 1); } else { split(X, Y, W, H * t, d - 1); split(X, Y + H * t, W, H * (1 - t), d - 1); }
      return;
    }
    const v = (r() - .5) * .2; x.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v * 1.6})`; x.fillRect(X, Y, W, H);
    const lift = 150 + r() * 60; hx.fillStyle = `rgb(${lift},${lift},${lift})`; hx.fillRect(X + 3, Y + 3, W - 6, H - 6);
    hx.strokeStyle = '#222'; hx.lineWidth = 5; hx.strokeRect(X, Y, W, H); x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 3; x.strokeRect(X, Y, W, H);
    x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1.5; x.strokeRect(X + 4, Y + 4, W - 8, H - 8);
    const rr = rough + (r() - .5) * .3; rx.fillStyle = `rgb(255,${clamp(rr) * 255},${metal * 255})`; rx.fillRect(X + 3, Y + 3, W - 6, H - 6);
    if (W > 90 && H > 90) for (const [a, b] of [[14, 14], [W - 14, 14], [14, H - 14], [W - 14, H - 14]]) { hx.fillStyle = '#eee'; hx.beginPath(); hx.arc(X + a, Y + b, 4, 0, 7); hx.fill(); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(X + a, Y + b, 4, 0, 7); x.fill(); }
    if (r() > .74 && W > 120 && H > 90) { for (let i = 0; i < 7; i++) { hx.fillStyle = '#333'; hx.fillRect(X + W * .2, Y + H * .3 + i * 11, W * .6, 5); x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(X + W * .2, Y + H * .3 + i * 11, W * .6, 5); } } else if (marks && r() > .82 && W > 100) {
      x.save(); x.translate(X + 26, Y + H - 26); x.fillStyle = r() > .5 ? 'rgba(255,170,60,.75)' : 'rgba(20,24,30,.6)'; x.font = '700 22px Montserrat,sans-serif'; x.fillText(['RE-04', 'BAY 7', 'O2', 'LOCK', '25-A', 'AIR'][Math.floor(r() * 6)], 0, 0); x.restore();
    }
  };
  split(0, 0, n, n, plates + 2);
  for (let i = 0; i < 260; i++) { const a = r() * n, b = r() * n, l = r() * 60, t = r() * 6.3; x.strokeStyle = `rgba(${r() > .5 ? '255,255,255' : '0,0,0'},${r() * .12})`; x.lineWidth = r() * 1.6; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke(); }
  for (let i = 0; i < 40; i++) { const a = r() * n, b = r() * n, R = 40 + r() * 140, g = x.createRadialGradient(a, b, 0, a, b, R); g.addColorStop(0, `rgba(20,16,12,${r() * .22})`); g.addColorStop(1, 'rgba(20,16,12,0)'); x.fillStyle = g; x.fillRect(a - R, b - R, R * 2, R * 2); }
  const fit = (t: T.Texture) => { t.repeat.setScalar(1 / tile); t.userData.press = true; return t; }; if (LITE.on) return { map: fit(canvasTex(c, true, true)), roughness: rough, metalness: metal * .6 } as { map: T.Texture; normalMap?: T.Texture; roughnessMap?: T.Texture; metalnessMap?: T.Texture; roughness: number; metalness: number }; const a = fit(canvasTex(rc, false, true));
  return { map: fit(canvasTex(c, true, true)), normalMap: fit(normalFrom(hc, 2.4)), roughnessMap: a, metalnessMap: a, roughness: 1, metalness: 1 };
}

/** Text on a transparent canvas. Lines may set their own size, colour and font. */
export interface Line { t: string; s?: number; c?: string; f?: string; w?: number; gap?: number }
export function textCanvas(lines: (string | Line)[], o: { w?: number; h?: number; bg?: string; align?: CanvasTextAlign; pad?: number; color?: string; radius?: number; border?: string; glow?: string } = {}) {
  const { w = 1024, h = 512, align = 'center', pad = 48, color = '#fff' } = o, [c, x] = cv(w, h);
  if (o.bg) { x.fillStyle = o.bg; x.beginPath(); x.roundRect(0, 0, w, h, o.radius ?? 0); x.fill(); }
  if (o.border) { x.strokeStyle = o.border; x.lineWidth = 8; x.beginPath(); x.roundRect(12, 12, w - 24, h - 24, o.radius ?? 8); x.stroke(); }
  const L = lines.map((l) => (typeof l === 'string' ? { t: l } : l)) as Line[];
  const rows: { t: string; l: Line; s: number }[] = [];
  for (const l of L) {
    let s = l.s ?? 64; const font = () => { x.font = `${l.w ?? 600} ${s}px ${l.f ?? 'Montserrat'}, 'Gemunu', sans-serif`; };
    font();
    if (l.s && l.f) for (let i = 0, a = 0; i < 6 && s > 12 && (a = x.measureText(l.t).width) > w - pad * 2; i++) { s = Math.max(12, Math.floor(s * (w - pad * 2) / a)); font(); }
    // most lines fit as they are, and measuring is slow
    if (!l.t.startsWith(' ') && x.measureText(l.t).width <= w - pad * 2) { rows.push({ t: l.t, l, s }); continue; }
    let cur = '';
    for (const word of l.t.split(' ')) { const n = cur ? cur + ' ' + word : word; if (x.measureText(n).width > w - pad * 2 && cur) { rows.push({ t: cur, l, s }); cur = word; } else cur = n; }
    rows.push({ t: cur, l, s });
  }
  const H = rows.reduce((a, r) => a + r.s * 1.25 + (r.l.gap ?? 0), 0);
  let y = (h - H) / 2; x.textAlign = align; x.textBaseline = 'middle';
  for (const r of rows) {
    x.font = `${r.l.w ?? 600} ${r.s}px ${r.l.f ?? 'Montserrat'}, 'Gemunu', sans-serif`; x.fillStyle = r.l.c ?? color;
    if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = r.s * .5; }
    x.fillText(r.t, align === 'center' ? w / 2 : align === 'left' ? pad : w - pad, y + r.s * .62); y += r.s * 1.25 + (r.l.gap ?? 0);
  }
  return c;
}
/** A lit sign: a plate with words that glow. */
export function signMesh(lines: (string | Line)[], wM: number, hM: number, o: Parameters<typeof textCanvas>[1] & { k?: number; both?: boolean } = {}) {
  const w = Math.min(2048, Math.max(1024, Math.round(wM * 220))), h = Math.round(w * hM / wM);
  const t = canvasTex(textCanvas(lines, { w, h, ...o }));
  const m = new T.MeshBasicMaterial({ map: t, transparent: !o.bg || !!o.radius, toneMapped: false, side: o.both ? T.DoubleSide : T.FrontSide, depthWrite: !!o.bg });
  m.color.setScalar(o.k ?? 1.6);
  return new T.Mesh(new T.PlaneGeometry(wM, hM), m);
}
