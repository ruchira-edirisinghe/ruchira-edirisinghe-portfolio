import { marked } from './early';
import * as T from 'three';
import { LITE } from './lite';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const loader = new SVGLoader();
let letters: Promise<any> | null = null, logo: Promise<string> | null = null;
const extrude = (svg: string, depth: number, bevel: number, seg: number, pick?: (c: string) => boolean) => {
  const gs: T.BufferGeometry[] = [];
  for (const p of loader.parse(svg).paths) {
    const fill = String((p.userData as any)?.style?.fill ?? '#fff').toLowerCase(); if (fill === 'none' || (pick && !pick(fill))) continue;
    for (const s of (p as any).toShapes()) gs.push(new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: LITE.on ? 1 : 2, curveSegments: LITE.on ? Math.ceil(seg / 2) : seg }));
  }
  const g = gs.length ? mergeGeometries(gs) : null; if (g) { let o = 0; for (const x of gs) for (const q of x.groups) g.addGroup(o + q.start, q.count, q.materialIndex), (q === x.groups[x.groups.length - 1]) && (o += x.attributes.position.count); } gs.forEach((x) => x.dispose()); return g;
};
const place = (g: T.BufferGeometry, k: number, cx: number, cy: number, depth: number) => { g.translate(-cx, -cy, -depth / 2); g.scale(k, -k, k); const p = g.index; if (p) for (let i = 0; i < p.count; i += 3) { const a = p.getX(i); p.setX(i, p.getX(i + 2)); p.setX(i + 2, a); } else { for (const n of Object.keys(g.attributes)) { const at = g.attributes[n] as T.BufferAttribute, z = at.itemSize; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < z; c++) { const a = at.array[i * z + c]; at.array[i * z + c] = at.array[(i + 2) * z + c]; at.array[(i + 2) * z + c] = a; } } } g.computeVertexNormals(); return g; };

/** Any of the prepared words as solid letters, centred, `height` metres tall. */
export async function words(text: string, height: number, mat: T.Material | T.Material[], depth = .35) {
  letters ??= fetch(marked('/world/letters.json')).then((r) => r.json());
  const L = await letters, w = L[text], cap = L._.cap, d = cap * depth;
  if (!w) { console.warn('no letters for', text); const none = new T.Mesh(new T.BufferGeometry(), mat as T.Material); none.visible = false; (none as any).width = 0; return none; }
  const g = extrude(`<svg><path d="${w.d}"/></svg>`, d, cap * .02, 4)!;
  const m = new T.Mesh(place(g, height / cap, w.w / 2, -cap / 2, d), mat as T.Material); m.castShadow = true;
  (m as any).width = w.w * height / cap; return m;
}
/** The logo wordmark, cut from solid metal. `width` in metres. */
export async function wordmark(width: number, body: T.Material, accent: T.Material, depth = 26) {
  logo ??= fetch('/Images/logo.svg').then((r) => r.text());
  const svg = await logo, k = width / 1034, o = new T.Group(), cyan = (c: string) => c.includes('00d6eb');
  for (const [pick, m] of [[(c: string) => !cyan(c), body], [cyan, accent]] as const) { const g = extrude(svg, depth, 1.6, 3, pick); if (g) { const x = new T.Mesh(place(g, k, 517, 118, depth), m); x.castShadow = true; o.add(x); } }
  return o;
}
