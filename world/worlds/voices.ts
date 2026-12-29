import * as T from 'three';
import type { World } from '../engine/world';
import type { Game } from '../engine/game';
import { photo } from '../engine/assets';
import { canvasTex, clamp, Kit, rnd, TAU } from '../engine/kit';
import { esc } from '../ui';

/* The windows of the observatory: one for everybody who has written something
   kind about working with me. Each is a star chart in glass, with a face where
   the planet would be and the whole of what they said under it. */

export interface Voice { name: string; role: string; img: string; quote: string }
/** Where a window is: its foot in the middle of the glass, and which way the wall lies from the middle of the room. */
export interface Pane { x: number; y: number; z: number; a: number }
const W = 2.7, H = 4.7, HUE = ['#8fc8ff', '#ffd98a', '#c9a4ff', '#7fe0d0', '#ff9ad8', '#9ab4ff', '#ffb98a', '#a8e6a0', '#e8c8ff'];
/** The outline of the glass, its foot at the origin. */
export const arch = () => { const s = new T.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, 2.8); s.quadraticCurveTo(1.2, 4, 0, H); s.quadraticCurveTo(-1.2, 4, -W / 2, 2.8); return s; };

/** Breaks words into lines no wider than `w`. */
const lines = (x: CanvasRenderingContext2D, t: string, w: number) => { const out: string[] = []; let l = ''; for (const q of t.split(/\s+/)) { const n = l ? l + ' ' + q : q; if (l && x.measureText(n).width > w) { out.push(l); l = q; } else l = n; } out.push(l); if (out.length > 1 && out.at(-1)!.length < 9) { const b = out[out.length - 2].split(' '), q = b.pop()!; out[out.length - 2] = b.join(' '); out[out.length - 1] = q + ' ' + out.at(-1); } return out; };

function chart(v: Voice, i: number, face: HTMLImageElement | null, s: number) {
  const c = document.createElement('canvas'), w = 800, h = Math.round(w * H / W), hue = HUE[i % HUE.length], r = rnd(40 + i * 7), gold = '#e2bd6c'; c.width = w * s; c.height = h * s; const x = c.getContext('2d')!; x.scale(s, s); x.lineCap = x.lineJoin = 'round';
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1d2b74'); g.addColorStop(.42, '#131c52'); g.addColorStop(1, '#0a0f30'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const cx = w / 2, cy = 452, R = 128, blot = (a: number, b: number, q: number, k: string) => { const n = x.createRadialGradient(a, b, 0, a, b, q); n.addColorStop(0, k); n.addColorStop(1, k.slice(0, 7) + '00'); x.fillStyle = n; x.fillRect(0, 0, w, h); }; blot(cx, cy, 460, hue + '66'); blot(120, 160, 330, '#7a4ad055'); blot(720, 900, 420, '#3a62d044');
  for (let j = 0; j < 260; j++) { const q = r(); x.globalAlpha = .25 + q * .6; x.fillStyle = j % 6 ? '#dfe6ff' : gold; x.beginPath(); x.arc(r() * w, r() * h * (j % 3 ? .5 : 1), .6 + q * q * 2, 0, 7); x.fill(); } x.globalAlpha = 1;
  // the instrument round the face: rings, a scale, and small planets on their way
  x.strokeStyle = gold; const ring = (q: number, l: number, a = 1) => { x.globalAlpha = a; x.lineWidth = l; x.beginPath(); x.arc(cx, cy, q, 0, 7); x.stroke(); x.globalAlpha = 1; }; ring(R + 14, 5); ring(R + 52, 1.6, .8); ring(R + 74, 1.6, .8); ring(R + 128, 1.4, .5); for (let j = 0; j < 72; j++) { const a = j / 72 * TAU, q = j % 6 ? R + 64 : R + 54; x.globalAlpha = .8; x.lineWidth = j % 6 ? 1.4 : 3; x.beginPath(); x.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); x.lineTo(cx + Math.cos(a) * (R + 74), cy + Math.sin(a) * (R + 74)); x.stroke(); } x.globalAlpha = 1;
  for (let j = 0; j < 3; j++) { const a = r() * TAU, q = [R + 128, R + 33, R + 128][j], X = cx + Math.cos(a) * q, Y = cy + Math.sin(a) * q; x.shadowColor = hue; x.shadowBlur = 18; x.fillStyle = [hue, '#fff3cf', gold][j]; x.beginPath(); x.arc(X, Y, [13, 7, 9][j], 0, 7); x.fill(); x.shadowBlur = 0; if (!j) { x.lineWidth = 3; x.beginPath(); x.ellipse(X, Y, 25, 6, -.35, 0, 7); x.stroke(); } }
  // a figure of stars in the point of the arch
  { const n = 5 + i % 3, P = [...Array(n)].map((_, j) => [cx - 120 + j / (n - 1) * 240, 200 + (r() - .5) * 78 - Math.sin(j / (n - 1) * Math.PI) * 34]); x.strokeStyle = hue; x.globalAlpha = .75; x.lineWidth = 2; x.beginPath(); P.forEach(([a, b], j) => (j ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.globalAlpha = 1; for (const [a, b] of P) { x.shadowColor = hue; x.shadowBlur = 16; x.fillStyle = '#fff'; x.beginPath(); for (let j = 0; j < 8; j++) { const q = j % 2 ? 3 : 10, t = j / 8 * TAU; x.lineTo(a + Math.cos(t) * q, b + Math.sin(t) * q); } x.fill(); } x.shadowBlur = 0; }
  x.save(); x.beginPath(); x.arc(cx, cy, R + 6, 0, 7); x.clip(); x.fillStyle = '#27346e'; x.fillRect(cx - 150, cy - 150, 300, 300); if (face) { x.imageSmoothingQuality = 'high'; x.drawImage(face, cx - R - 6, cy - R - 6, R * 2 + 12, R * 2 + 12); } x.restore();
  // who, what they do, and all of what they said, as large as it will go
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; let z = 46; do x.font = `400 ${z}px 'Epic Pro',Montserrat,sans-serif`; while (x.measureText(v.name.toUpperCase()).width > 660 && --z > 24); x.fillText(v.name.toUpperCase(), cx, 734); x.fillStyle = hue; x.font = '700 24px Montserrat,sans-serif'; let y = 774; for (const l of lines(x, v.role.replace(' - ', ', '), 640)) { x.fillText(l, cx, y); y += 30; }
  x.strokeStyle = x.fillStyle = gold; x.lineWidth = 2; y += 6; for (const q of [-1, 1]) { x.beginPath(); x.moveTo(cx + q * 22, y); x.lineTo(cx + q * 190, y); x.stroke(); } x.beginPath(); x.moveTo(cx, y - 9); x.lineTo(cx + 9, y); x.lineTo(cx, y + 9); x.lineTo(cx - 9, y); x.fill();
  const top = y + 22, room = h - 62 - top; let q = 37, L: string[] = []; do { x.font = `600 ${q}px Montserrat,sans-serif`; L = lines(x, v.quote, 664); } while (L.length * q * 1.36 > room && --q > 18); x.fillStyle = '#f4f1ff'; const lead = q * 1.36; y = top + (room - L.length * lead) / 2 + q; for (const l of L) { x.fillText(l, cx, y); y += lead; }
  // a line of gold inside the lead
  x.strokeStyle = gold; x.lineWidth = 4; const e = 24, k = w / W; x.beginPath(); x.moveTo(e, h - e); x.lineTo(w - e, h - e); x.lineTo(w - e, h - 2.8 * k); x.quadraticCurveTo(cx + 1.2 * k - e, h - 4 * k + e * .6, cx, e * 1.5); x.quadraticCurveTo(cx - 1.2 * k + e, h - 4 * k + e * .6, e, h - 2.8 * k); x.closePath(); x.stroke();
  const t = canvasTex(c); t.anisotropy = 8; return t;
}

export function voices(w: World, g: Game, k: Kit, gold: T.Material, panes: Pane[], C: { x: number; z: number; r: number }, V: Voice[]) {
  const shape = arch(), glass = new T.ShapeGeometry(shape, 28), uv = glass.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W + .5, uv.getY(i) / H); const rim = new T.TubeGeometry(new T.CatmullRomCurve3(shape.getSpacedPoints(110).slice(0, -1).map((p) => new T.Vector3(p.x, p.y, 0)), true, 'catmullrom', 0), 240, .05, 10, true), items: World['items'] = [];
  const read = (n: number) => { const v = V[n]; g.asked = items[n]; const d = g.ui.sheet(v.role.replace(' - ', ', '), v.name, `<blockquote class="p-said">${esc(v.quote)}</blockquote><div class="p-act"><button class="b2" data-d="-1">Previous</button><button class="b1" data-d="1">Next window</button></div><p class="p-of">${n + 1} of ${V.length} windows</p>`, { accent: HUE[n % HUE.length] }); d.querySelectorAll<HTMLElement>('[data-d]').forEach((b) => (b.onclick = () => { g.sound.hit('glass', { k: .3 }); read((n + +b.dataset.d! + V.length) % V.length); })); };
  const all = panes.slice(0, V.length).map((p, n) => {
    const m = new T.MeshBasicMaterial({ color: '#18225c', toneMapped: false }), o = new T.Mesh(glass, m), sx = Math.sin(p.a), cz = Math.cos(p.a), at = (d: number) => [C.x + sx * d, C.z + cz * d] as const; o.position.set(p.x, p.y, p.z); o.rotation.y = p.a + Math.PI; w.root.add(o); k.geo(gold, rim, p.x - sx * .07, p.y, p.z - cz * .07, p.a + Math.PI);
    const [ix, iz] = at(C.r - 2.7), [fx, fz] = at(C.r - 5.2); w.item(n ? 'said-' + n : 'said', `${V[n].name}, in glass`, 'Read what was said by', ix, iz, () => { g.sound.hit('glass', { k: .4 }); read(n); }, { r: 2.1, top: 3.2, see: new T.Vector3(p.x, p.y + H * .52, p.z), from: new T.Vector3(fx, p.y + H * .5, fz) }); const i = w.items.at(-1)!; i.name = V[n].name; items.push(i); return { m, x: ix, z: iz, on: 0, k: .5, ready: false };
  });
  /* drawn the first time somebody comes near, one after another, and lit up for whoever stands before them */
  let asked = false; w.tick.push((dt) => { const P = g.player.pos; if (Math.hypot(P.x - C.x, P.z - C.z) > C.r + 14) return; if (!asked) { asked = true; void (async () => { await document.fonts.ready; for (const [n, q] of all.entries()) { const f = await photo(V[n].img).catch(() => null); await new Promise((r) => setTimeout(r, 30)); q.m.map = chart(V[n], n, f, g.tier === 'low' ? .8 : 1.15); q.m.needsUpdate = true; q.ready = true; } })(); }
    for (const q of all) { const near = Math.hypot(P.x - q.x, P.z - q.z) < 3 ? 1 : 0; q.on += (near - q.on) * clamp(dt * 3); if (q.ready) q.m.color.setScalar(.74 + q.on * .2); } });
}
