import * as T from 'three';
import type { World } from '../engine/world';
import type { Game } from '../engine/game';
import { canvasTex, clamp, mat4, rnd, TAU } from '../engine/kit';
import { flames } from '../engine/fx';
import { texture } from '../engine/assets';
import { ORDER, PHRASES } from '../../lib/phrases';

/* Under the great window: the photo from the home page in a gold medallion, he
   himself standing a little out of it, and the four phrases of the About page
   as panes of coloured glass in the window's outer bays, wired to the ring. */
type Mats = Record<'gold' | 'brass' | 'marble' | 'wood' | 'candle', T.Material>;
const X = 0, Y = 4.12, Z = -32.72, R = 1.95, PW = 2.96, PH = 1.62;

/** One pane: dark glass, a border of small jewels in lead, two lines of words. */
function pane(a: string, b: string, c: string, seed: number) {
  const w = 1024, h = Math.round(w * PH / PW), el = document.createElement('canvas'), x = el.getContext('2d')!, r = rnd(seed), B = 62, base = new T.Color(c);
  el.width = w; el.height = h;
  const tint = (k: number, turn = 0) => { const q = { h: 0, s: 0, l: 0 }; base.getHSL(q); return '#' + new T.Color().setHSL((q.h + turn + 1) % 1, q.s * .85, clamp(q.l * k)).getHexString(); };
  x.fillStyle = '#07050f'; x.fillRect(0, 0, w, h);
  /* the dark field, in large quiet pieces */
  const n = 8, m = 4, at = (i: number, j: number): [number, number] => { const q = Math.sin(i * 12.9 + j * 78.2 + seed) * 43758.5, u = q - Math.floor(q), v = (q * 7.3) - Math.floor(q * 7.3), e = i > 0 && i < n, f = j > 0 && j < m; return [B + (w - B * 2) * (i + (e ? (u - .5) * .62 : 0)) / n, B + (h - B * 2) * (j + (f ? (v - .5) * .62 : 0)) / m]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], s = x.createLinearGradient(...q[0], ...q[2]), u = r() > .76 ? 0 : 1, H = u ? 236 + r() * 46 : 0, L = 15 + r() * 9; s.addColorStop(0, u ? `hsl(${H},58%,${L}%)` : tint(.4)); s.addColorStop(1, u ? `hsl(${H},62%,${L * .62}%)` : tint(.24)); x.fillStyle = s; x.beginPath(); q.forEach((c) => x.lineTo(...c)); x.closePath(); x.fill(); x.strokeStyle = '#07050f'; x.lineWidth = 6; x.stroke(); }
  const g = x.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * .5); g.addColorStop(0, tint(.62)); g.addColorStop(1, 'rgba(0,0,0,0)'); x.globalAlpha = .26; x.fillStyle = g; x.fillRect(B, B, w - B * 2, h - B * 2); x.globalAlpha = 1;
  /* the border */
  const jewel = (X0: number, Y0: number, W: number, H: number) => { const s = x.createLinearGradient(X0, Y0, X0 + W, Y0 + H), k = .62 + r() * .5, t = (r() - .5) * .07; s.addColorStop(0, tint(k * 1.16, t)); s.addColorStop(1, tint(k * .7, t)); x.fillStyle = s; x.fillRect(X0 + 4, Y0 + 4, W - 8, H - 8); };
  const run = (len: number, put: (o: number, l: number) => void) => { const m = Math.round(len / 92); for (let i = 0; i < m; i++) put(i * len / m, len / m); };
  run(w - B * 2, (o, l) => { jewel(B + o, 8, l, B - 12); jewel(B + o, h - B + 4, l, B - 12); }); run(h - B * 2, (o, l) => { jewel(8, B + o, B - 12, l); jewel(w - B + 4, B + o, B - 12, l); });
  for (const [cx, cy] of [[B / 2 + 2, B / 2 + 2], [w - B / 2 - 2, B / 2 + 2], [B / 2 + 2, h - B / 2 - 2], [w - B / 2 - 2, h - B / 2 - 2]]) { x.fillStyle = tint(1.25); x.beginPath(); x.moveTo(cx, cy - 23); x.lineTo(cx + 23, cy); x.lineTo(cx, cy + 23); x.lineTo(cx - 23, cy); x.fill(); }
  x.strokeStyle = '#d9b46a'; x.lineWidth = 3; x.strokeRect(B + 2, B + 2, w - B * 2 - 4, h - B * 2 - 4);
  /* the words */
  const fit = (t: string, f: string, wt: number, s: number) => { x.font = `${wt} ${s}px '${f}', 'Montserrat', sans-serif`; const m = x.measureText(t).width, max = w - B * 2 - 56; if (m > max) { s *= max / m; x.font = `${wt} ${s}px '${f}', 'Montserrat', sans-serif`; } return s; };
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.shadowColor = '#05030c'; x.shadowBlur = 22;
  fit(a.toUpperCase(), 'Epic Pro', 400, 78); x.fillStyle = '#fff6e6'; x.fillText(a.toUpperCase(), w / 2, h * .43);
  const s = fit(b, 'Burgundia', 400, 172), l = x.createLinearGradient(0, h * .76 - s * .62, 0, h * .76 + s * .12); l.addColorStop(0, '#fff4dc'); l.addColorStop(1, c); x.fillStyle = l; x.fillText(b, w / 2, h * .76);
  return canvasTex(el);
}

export async function shrine(w: World, g: Game, m: Mats) {
  const { kit: k, root } = w, { gold, brass, marble, wood, candle } = m, flat = (o: T.MeshBasicMaterialParameters) => new T.MeshBasicMaterial({ toneMapped: false, ...o });

  /* the plinth he stands behind */
  const F = .54, pz = -32.3; k.box(marble, 5.5, .2, 1.3, X, F, pz); k.box(gold, 5.24, .05, 1.14, X, F + .2, pz); k.box(wood, 5.1, 1.02, 1, X, F + .25, pz); k.box(gold, 5.24, .05, 1.14, X, F + 1.27, pz); k.box(marble, 5.5, .15, 1.3, X, F + 1.32, pz);
  for (const s of [-2.42, -1.42, 1.42, 2.42]) { k.box(brass, .1, .98, .06, X + s, F + .27, pz + .51); } for (const s of [-1.92, 1.92]) { k.geo(brass, new T.TorusGeometry(.27, .022, 8, 36), X + s, F + .76, pz + .51); for (let i = 0; i < 4; i++) k.geo(brass, new T.TorusGeometry(.125, .016, 6, 24), X + s + Math.cos(i * TAU / 4) * .14, F + .76 + Math.sin(i * TAU / 4) * .14, pz + .51); }
  k.box(gold, 2.56, .74, .04, X, F + .39, pz + .5); w.sign([{ t: 'Ruchira Edirisinghe', s: 118, f: 'Burgundia', w: 400, c: '#ffe9bf' }, { t: 'UI/UX ENGINEER AND GAME DEVELOPER', s: 38, f: 'Epic Pro', w: 400, c: '#e8c98a', gap: 10 }], 2.46, .64, X, F + .76, pz + .53, 0, { bg: '#1a0f12', k: 1.15 });
  w.box(X, pz, 5.5, 1.3, 0, 1.6);

  /* candles along both ends of it, and a stand of three on each side */
  const lit: [number, number, number][] = [], wax = (x: number, y: number, z: number, h: number, q = .05) => { k.cyl(candle, q * .92, q, h, x, y, z, 12); lit.push([x, y + h + .06, z]); }, top = F + 1.47;
  for (const s of [-1, 1]) {
    for (const [o, z, h] of [[2.58, .34, .34], [2.4, .46, .2], [2.62, .08, .5], [2.2, .5, .13]]) { k.cyl(brass, .1, .08, .025, X + s * o, top, pz + z, 16); wax(X + s * o, top + .02, pz + z, h); }
    const cx = X + s * 7.35, cz = pz + .1; k.lathe(gold, [[0, 0], [.34, 0], [.34, .05], [.2, .1], [.07, .2], [.05, .5], [.09, .56], [.05, .64], [.04, 1.35], [.1, 1.42], [.05, 1.5], [0, 1.5]], cx, F, cz, 24);
    k.tube(gold, [[cx - .42, F + 1.78, cz], [cx - .36, F + 1.5, cz], [cx, F + 1.36, cz], [cx + .36, F + 1.5, cz], [cx + .42, F + 1.78, cz]], .026, 28, 8); k.cyl(gold, .03, .03, .5, cx, F + 1.46, cz, 8);
    for (const [o, y] of [[-.42, 1.78], [0, 1.96], [.42, 1.78]]) { k.cyl(gold, .1, .05, .05, cx + o, F + y, cz, 16); wax(cx + o, F + y + .05, cz, .3, .045); } w.circle(cx, cz, .42, 2.4);
  }
  root.add(flames(lit, .2));

  /* the medallion */
  await w.rest(); const disc = flat({ color: '#101014' }), art = new T.Mesh(new T.CircleGeometry(R, 72), disc); art.position.set(X, Y, Z); root.add(art);
  texture('/world/img/about/me-art.webp', true, (t) => { disc.map = t; disc.color.set('#b9a9e6').multiplyScalar(.62); disc.needsUpdate = true; });
  k.geo(gold, new T.TorusGeometry(R + .06, .1, 14, 110), X, Y, Z + .03); k.geo(gold, new T.TorusGeometry(R + .3, .035, 8, 110), X, Y, Z); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; k.geo(i % 3 ? brass : gold, new T.SphereGeometry(i % 3 ? .045 : .08, 10, 8), X + Math.cos(a) * (R + .19), Y + Math.sin(a) * (R + .19), Z + .02); }
  /* he: 980 px square, where the circle is 420 px round about 490, 475 */
  const S = 980 / 420 * R, he = new T.Mesh(new T.PlaneGeometry(S, S), flat({ transparent: true, alphaTest: .02, visible: false })); he.position.set(X, Y - 15 / 420 * R, Z + .24); he.renderOrder = 2; root.add(he);
  texture('/world/img/about/me.webp', true, (t) => { const q = he.material as T.MeshBasicMaterial; q.map = t; q.color.setScalar(1.06); q.visible = true; q.needsUpdate = true; });

  /* two thin rings that turn round it, with small stars on them */
  const gem = new T.OctahedronGeometry(1), spin = [2.52, 2.86].map((q, i) => { const o = new T.Group(); o.add(new T.Mesh(new T.TorusGeometry(q, .014, 6, 140), gold)); const st = new T.InstancedMesh(gem, flat({}), 4); for (let e = 0; e < 4; e++) { const j = (e % 2) * 2 + i, a = j * .8 + (e > 1 ? Math.PI : 0); st.setMatrixAt(e, mat4(Math.cos(a) * q, Math.sin(a) * q, 0, 0, 0, 0, .075)); st.setColorAt(e, new T.Color(PHRASES[j].c).multiplyScalar(2)); } o.add(st); o.position.set(X, Y, Z - .12 - i * .1); root.add(o); return o; });

  /* the four panes, their frames, and the wires to the ring */
  const P: { glass: T.MeshBasicMaterial; path: T.QuadraticBezierCurve3; k: number; at: number }[] = [];
  const own = PHRASES.map((p) => new T.Color(p.c)), dots = new T.InstancedMesh(gem, flat({}), 4), spark = new T.Mesh(new T.SphereGeometry(.05, 10, 8), flat({ visible: false })); dots.frustumCulled = false; root.add(dots, spark);
  for (let i = 0; i < 4; i++) {
    await w.rest(); const p = PHRASES[i], s = i < 2 ? -1 : 1, up = i % 2 ? -1 : 1, x = X + s * 4.82, y = Y + up * .98, z = -33.34, glass = flat({ map: pane(p.a, p.b, p.c, 11 + i) }), q = new T.Mesh(new T.PlaneGeometry(PW, PH), glass); q.position.set(x, y, z); root.add(q);
    for (const e of [-1, 1]) { k.box(gold, PW + .14, .07, .12, x, y + e * (PH / 2 + .035) - .035, z); k.box(gold, .07, PH, .12, x + e * (PW / 2 + .035), y - PH / 2, z); }
    const a = Math.atan2(up * .62, s), from = new T.Vector3(x - s * (PW / 2 + .07), y, z + .05), to = new T.Vector3(X + Math.cos(a) * (R + .12), Y + Math.sin(a) * (R + .12), Z + .02), path = new T.QuadraticBezierCurve3(to, new T.Vector3((from.x + to.x) / 2, from.y, (from.z + to.z) / 2 + .1), from);
    k.geo(gold, new T.TubeGeometry(path, 18, .02, 6)); P.push({ glass, path, k: 0, at: 9 });
  }

  /* they light up in turn, clockwise, a spark running out along the wire first */
  let on = -1; const mid = P.map((p) => p.path.getPoint(.55)), o = new T.Object3D(), c = new T.Color(), sm = spark.material as T.MeshBasicMaterial;
  w.tick.push((dt, t) => {
    if (!g.reduce) spin.forEach((o, i) => { o.rotation.z += dt * (i ? -.07 : .1); });
    const now = g.reduce ? -1 : ORDER[Math.floor(t / 1.9) % 4]; if (now !== on) { on = now; if (P[on]) { P[on].at = 0; sm.color.copy(own[on]).multiplyScalar(4); } }
    sm.visible = !!P[on] && P[on].at + dt < .45;
    P.forEach((p, i) => { p.at += dt; const u = clamp(p.at / .45); if (i === on && u < 1) p.path.getPoint(u, spark.position); const to = g.reduce ? .5 : i === on && u >= 1 ? 1 : 0; p.k += (to - p.k) * (1 - Math.exp(-dt * 6)); p.glass.color.setScalar(.95 + p.k * .6); o.position.copy(mid[i]); o.scale.setScalar(.09 + p.k * .05); o.rotation.y = t; o.updateMatrix(); dots.setMatrixAt(i, o.matrix); dots.setColorAt(i, c.copy(own[i]).multiplyScalar(1 + p.k * 1.8)); });
    dots.instanceMatrix.needsUpdate = true; if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
  });
  w.spot('#ffd9a8', 130, [0, 8, -25], [0, 2, -32.3], .4, 16);
  return { x: X, z: pz };
}
