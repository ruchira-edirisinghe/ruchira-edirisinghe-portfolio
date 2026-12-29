import * as T from 'three';
import { photo } from './assets';

/* Star signs drawn out of the things I build with: one figure for every shelf
   of the stack, one star for every tool. The same figures hang over a world and
   are looked at through a telescope. */

export interface Tool { name: string; logo: string }
export interface Sign { /** What the figure looks like. */ n: string; group: string; c: string; pts: [number, number][]; l: [number, number][]; tools: Tool[]; low: number }

/** Ten stars each, a unit being half a figure's width. */
const FIGURES: { n: string; pts: [number, number][]; l: [number, number][] }[] = [
  { n: 'The Controller', pts: [[-.62, .5], [-.2, .36], [.2, .36], [.62, .5], [1, -.02], [.86, -.6], [.38, -.24], [-.38, -.24], [-.86, -.6], [-1, -.02]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0]] },
  { n: 'The Brackets', pts: [[-.62, .62], [-1, 0], [-.62, -.62], [.17, .78], [.06, .26], [-.06, -.26], [-.17, -.78], [.62, .62], [1, 0], [.62, -.62]], l: [[0, 1], [1, 2], [3, 4], [4, 5], [5, 6], [7, 8], [8, 9]] },
  { n: 'The Rocket', pts: [[0, .92], [-.38, .44], [.38, .44], [-.38, -.14], [.38, -.14], [-.86, -.5], [.86, -.5], [-.24, -.5], [.24, -.5], [0, -.92]], l: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 7], [6, 8], [3, 7], [4, 8], [7, 9], [8, 9]] },
  { n: 'The Whale', pts: [[-1, 0], [-.62, .4], [-.1, .42], [.34, .12], [.7, .26], [.5, .74], [1, .7], [.36, -.36], [-.2, -.54], [-.7, -.44]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [4, 7], [7, 8], [8, 9], [9, 0]] },
  { n: 'The Pen', pts: [[0, -.9], [-.46, -.14], [.46, -.14], [-.32, .3], [.32, .3], [-.32, .74], [.32, .74], [0, -.12], [-.96, .74], [.96, .74]], l: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 6], [0, 7], [5, 8], [6, 9]] },
  { n: 'The Robot', pts: [[0, .92], [0, .48], [-.58, .46], [.58, .46], [-.54, -.6], [.54, -.6], [-.25, .02], [.25, .02], [-.98, -.06], [.98, -.06]], l: [[0, 1], [1, 2], [1, 3], [2, 8], [8, 4], [4, 5], [5, 9], [9, 3], [6, 7]] },
];
/** How far a figure reaches to each side, and the size of a label under a star, all in radians of sky. */
export const WIDE = .222; const LW = .108, LH = .0972, TW = .32, TH = .108, TOP = 1 / 3;
const CW = 320, CH = 288, COLS = 8, TC = COLS * CW / 3;

export const signsOf = (stack: { name: string; c: string; tools: Tool[] }[]): Sign[] => stack.slice(0, FIGURES.length).map((s, i) => {
  const f = FIGURES[i], n = Math.min(f.pts.length, s.tools.length), pts = f.pts.slice(0, n).map(([x, y]) => [x * WIDE, y * WIDE] as [number, number]);
  return { n: f.n, group: s.name, c: s.c, pts, l: f.l.filter(([a, b]) => a < n && b < n), tools: s.tools.slice(0, n), low: Math.min(...pts.map((p) => p[1])) - LH * (1 - TOP) - TH * .5 };
});

/** Pictures without a size of their own are given one, or some browsers draw nothing. */
const logos = new Map<string, Promise<HTMLImageElement | null>>();
const logo = (url: string) => logos.get(url) ?? logos.set(url, (async () => {
  if (!url.endsWith('.svg')) return photo(url); const s = await (await fetch(url)).text(), d = new DOMParser().parseFromString(s, 'image/svg+xml').documentElement, v = d.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  if (v?.length === 4) { const k = 320 / Math.max(v[2], v[3]); d.setAttribute('width', String(v[2] * k)); d.setAttribute('height', String(v[3] * k)); } return photo('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(d)));
})().catch(() => null)).get(url)!;

const rows = (S: Sign[]) => Math.ceil(S.reduce((a, s) => a + s.tools.length, 0) / COLS);
const height = (S: Sign[]) => (rows(S) + Math.ceil(S.length / 3)) * CH;
/** Every logo with its name under it, and the name of every figure, on one sheet. */
export async function atlas(S: Sign[], k: number) {
  const all = S.flatMap((s) => s.tools), pics = await Promise.all(all.map((t) => logo(t.logo))), c = document.createElement('canvas'), H = height(S); c.width = COLS * CW * k; c.height = H * k; const x = c.getContext('2d')!; x.scale(k, k); x.textAlign = 'center'; x.textBaseline = 'middle'; await Promise.all([document.fonts.load('700 46px Montserrat'), document.fonts.load("400 100px 'Epic Pro'")]).catch(() => {});
  all.forEach((t, i) => {
    const X = (i % COLS) * CW + CW / 2, Y = Math.floor(i / COLS) * CH, im = pics[i]; if (im) { const a = im.naturalWidth / im.naturalHeight || 1, R = a > 1.6 ? 176 : 136, w = a > 1 ? R : R * a, h = a > 1 ? R / a : R; x.save(); x.shadowColor = 'rgba(4,4,20,.9)'; x.shadowBlur = 14 * k; x.drawImage(im, X - w / 2, Y + CH * TOP - h / 2, w, h); x.restore(); }
    let z = 45; const font = () => (x.font = `700 ${z}px Montserrat,sans-serif`), L: string[] = []; font(); let cur = ''; for (const q of t.name.split(' ')) { const n = cur ? cur + ' ' + q : q; if (cur && x.measureText(n).width > CW - 26) { L.push(cur); cur = q; } else cur = n; } L.push(cur); const W = Math.max(...L.map((q) => x.measureText(q).width)); if (W > CW - 26) { z *= (CW - 26) / W; font(); }
    x.save(); x.fillStyle = '#fff'; x.shadowColor = 'rgba(4,4,20,1)'; x.shadowBlur = 12 * k; L.forEach((q, j) => { x.fillText(q, X, Y + 200 + j * 47); x.fillText(q, X, Y + 200 + j * 47); }); x.restore();
  });
  S.forEach((s, i) => { const X = (i % 3 + .5) * TC, Y = (rows(S) + Math.floor(i / 3)) * CH; x.save(); x.shadowColor = 'rgba(4,4,20,1)'; x.shadowBlur = 18 * k; x.fillStyle = '#fff'; let z = 104; x.font = `400 ${z}px 'Epic Pro',Montserrat,sans-serif`; const n = s.group.toUpperCase(), W = x.measureText(n).width; if (W > TC - 60) { z *= (TC - 60) / W; x.font = `400 ${z}px 'Epic Pro',Montserrat,sans-serif`; } x.fillText(n, X, Y + 106); x.fillStyle = s.c; x.font = '700 58px Montserrat,sans-serif'; x.fillText(s.n, X, Y + 204); x.restore(); });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t;
}

/** All the figures as one shape. `d`: what a corner belongs to (0 a line, 1 a star, 2 words), which figure, a number of its own. */
export function drawn(S: Sign[]) {
  const p: number[] = [], e: number[] = [], u: number[] = [], d: number[] = [], c: number[] = [], ix: number[] = [], H = height(S), Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; let n = 0;
  const quad = (P: number[][], E: number[][], U: number[][], D: number[], col: T.Color) => { const b = p.length / 2; for (let i = 0; i < 4; i++) { p.push(...P[i]); e.push(...E[i]); u.push(...U[i]); d.push(...D); c.push(col.r, col.g, col.b); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  S.forEach((s, i) => {
    const col = new T.Color(s.c); s.l.forEach(([a, b], j) => { const A = s.pts[a], B = s.pts[b], x = B[0] - A[0], y = B[1] - A[1], L = Math.hypot(x, y), g = Math.min(.03, L * .3) / L, N = [-y / L, x / L], at = (k: number) => [A[0] + x * k, A[1] + y * k]; quad([at(g), at(1 - g), at(1 - g), at(g)], [N.map((v) => -v), N.map((v) => -v), N, N], [[0, -1], [1, -1], [1, 1], [0, 1]], [0, i, j / s.l.length], col); });
    s.pts.forEach((q, j) => quad([q, q, q, q], Q.map((v) => v.map((k) => k * .058)), Q, [1, i, j / 10 + .03], col));
    s.pts.forEach((q, j) => { const m = n + j, x0 = (m % COLS) / COLS, y0 = 1 - Math.floor(m / COLS) * CH / H; quad([q, q, q, q], Q.map(([a, b]) => [a * LW / 2, LH * (b > 0 ? TOP : TOP - 1)]), Q.map(([a, b]) => [x0 + (a > 0 ? 1 / COLS : 0), y0 - (b > 0 ? 0 : CH / H)]), [2, i, j / 10], col); }); n += s.pts.length;
    { const x0 = (i % 3) / 3, y0 = 1 - (rows(S) + Math.floor(i / 3)) * CH / H, q = [0, s.low]; quad([q, q, q, q], Q.map(([a, b]) => [a * TW / 2, b * TH / 2]), Q.map(([a, b]) => [x0 + (a > 0 ? 1 / 3 : 0), y0 - (b > 0 ? 0 : CH / H)]), [2, i, .98], col); }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(p.length / 2 * 3), 3)); for (const [k, v, z] of [['p', p, 2], ['e', e, 2], ['u', u, 2], ['d', d, 3], ['c', c, 3]] as [string, number[], number][]) g.setAttribute(k, new T.Float32BufferAttribute(v, z)); g.setIndex(ix); return g;
}
/** Where a corner is, in radians from the middle of its figure, and what colour a point of it gets. */
export const PLACE = 'attribute vec2 p,e,u;attribute vec3 d,c;varying vec2 vU;varying vec3 vT,vC;uniform float line;vec2 spot(){vU=u;vT=d;vC=c;return p+(d.x<.5?e*line*2.2:e);}';
export const INK = `varying vec2 vU;varying vec3 vT,vC;uniform sampler2D sheet;uniform float t,show,hot;
vec4 ink(){float on=smoothstep(0.,.35,show*1.9-vT.y*.12-vT.z*.5),me=step(abs(vT.y-hot),.4);
  if(vT.x<.5){float a=1.-abs(vU.y),b=exp(-vU.y*vU.y*7.)*smoothstep(0.,.2,a),run=pow(fract(vU.x*.5+vT.z*3.-t*.16),14.);return vec4(mix(vC,vec3(1.),.3)*b*(.7+me*.6+run*1.9)*on,0.);}
  if(vT.x<1.5){float l=length(vU),w=.86+.14*sin(t*(1.3+vT.z*2.)+vT.z*40.+vT.y*9.);vec2 q=abs(vU);float x=exp(-q.x*46.)*exp(-q.y*4.6)+exp(-q.y*46.)*exp(-q.x*4.6);vec3 k=mix(vC,vec3(1.),.55);return vec4((vC*exp(-l*l*7.)*(.34+me*.16)+k*x*1.05*w)*smoothstep(1.,.6,l)*on,0.);}
  vec4 s=texture2D(sheet,vU);return s*on*(.9+me*.1);}`;
export const MIX = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } as const;

/** Two rows of three with the same gap `d` between neighbours in every direction, all of them facing away from the compass point behind `mid`. */
export function rows3(mid: number, low: number, d: number): [number, number][] { return [low, low + d].flatMap((e) => { const s = 2 * Math.asin(Math.sin(d / 2) / Math.cos(e)); return [s, 0, -s].map((a) => [mid + a, e] as [number, number]); }); }

/** The figures overhead. `at` is where each one is, by compass and height, in radians, and `size` how large they are drawn. */
export class Heaven {
  o: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private want = 0;
  constructor(public signs: Sign[], public at: [number, number][], centre: T.Vector3, size = 1) {
    this.o = new T.Mesh(drawn(signs), new T.ShaderMaterial({ ...MIX, uniforms: { sheet: { value: null }, at: { value: at.map((a) => new T.Vector2(...a)) }, o: { value: centre }, t: { value: 0 }, show: { value: 0 }, hot: { value: -1 }, line: { value: .001 }, size: { value: size } }, vertexShader: `uniform vec2 at[${at.length}];uniform vec3 o;uniform float size;${PLACE}void main(){vec2 q=spot()*size,a=at[int(d.y+.5)];float s=sin(a.x),c=cos(a.x),e=sin(a.y),k=cos(a.y);vec3 v=normalize(vec3(s*k,e,c*k)+vec3(-c,0.,s)*q.x+vec3(-s*e,k,-c*e)*q.y);gl_Position=projectionMatrix*viewMatrix*vec4(o+v*420.,1.);}`, fragmentShader: INK + 'void main(){gl_FragColor=ink();}' }));
    this.o.frustumCulled = false; this.o.renderOrder = 2; this.o.visible = false;
  }
  /** Lights them, one after another, or lets them go out. */
  update(dt: number, on: boolean, cam: T.PerspectiveCamera, high: number) {
    const u = this.o.material.uniforms; this.want = on && u.sheet.value ? 1 : 0; const s = u.show.value; u.show.value = Math.max(0, Math.min(1, s + (this.want ? dt * .42 : -dt * 1.6))); this.o.visible = u.show.value > 0; if (!this.o.visible) return;
    u.t.value += dt; u.line.value = Math.max(.0013, 1.1 * Math.tan(cam.fov * Math.PI / 360) / high * 2); const f = cam.getWorldDirection(F), e = Math.asin(f.y), h = Math.atan2(f.x, f.z); let b = -1, d = .3; this.at.forEach(([x, y], i) => { const q = Math.hypot(Math.atan2(Math.sin(h - x), Math.cos(h - x)) * Math.cos(y), e - y); if (q < d) { d = q; b = i; } }); u.hot.value = b;
  }
}
const F = new T.Vector3();
