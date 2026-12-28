import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { World } from '../engine/world';
import type { Game } from '../engine/game';
import type { ActorSpec } from '../engine/actors';
import { clamp, coat, glow, Kit, panels, std, TAU } from '../engine/kit';

/** Somebody from much further away, with a voice to match. */
export const alien = (w: World, id: string, name: string, role: string, s: ActorSpec, say: string[], more?: { label: string; run: () => void }[]) => w.person(id, name, role, s, say, more, 'Talk', { f: 230 + name.length * 18, size: .72, kind: 'alien', rate: 1.15 });

/** How much larger the slab robot stands than it was first drawn. */
const BIG = 2;
/** A robot made of four hinged slabs, after the plain machines of long-haul ships. It walks by swinging them. */
export function slabRobot(w: World) {
  const root = new T.Group(), steel = std({ ...panels({ base: '#8f959c', tile: 1.3, seed: 41, metal: .88, rough: .36, plates: 3, marks: false }) }, { scale: .4 }), dark = std({ color: '#16181c', roughness: .4, metalness: .6 }), lit = glow('#9fe8ff', 2.2), slabs: T.Group[] = [], cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const x = cv.getContext('2d')!, tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
  for (let i = 0; i < 4; i++) { const g = new T.Group(), k = new Kit(g), W = i === 1 || i === 2 ? .23 : .17; g.position.set([-.32, -.118, .118, .32][i], .82, 0); k.geo(steel, new RoundedBoxGeometry(W, 1.5, .27, 3, .018), 0, 0, 0); for (const y of [-.36, 0, .36]) k.box(dark, W + .006, .012, .276, 0, y, 0); k.box(dark, W * .6, .03, .28, 0, -.68, 0); if (i === 2) { k.box(lit, .016, .3, .005, .07, .3, .137); } for (const y of [.62, -.5]) k.geo(dark, new T.CylinderGeometry(.018, .018, .28, 12), 0, y, 0, 0, Math.PI / 2); k.flush(); root.add(g); slabs.push(g); }
  const scr = new T.Mesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ map: tx, toneMapped: false })); scr.position.set(0, .5, .138); slabs[1].add(scr); let ph = 0, dance = 0;
  return { root, dance: () => { dance = 4; }, update(dt: number, t: number, v: number, chat: boolean) { ph += dt * (v * 3.1 / BIG); dance = Math.max(0, dance - dt); const m = Math.min(1, v), s = Math.sin(ph) * .42 * m; slabs.forEach((g, i) => { const inn = i === 1 || i === 2 ? 1 : -1; g.rotation.x = s * inn + (dance ? Math.sin(t * 7 + i * 1.3) * .35 : 0); g.position.y = .82 + Math.abs(Math.cos(ph)) * .03 * m + (dance ? Math.abs(Math.sin(t * 7 + i)) * .16 : 0); g.rotation.y = dance ? Math.sin(t * 3.5) * .4 : 0; }); x.fillStyle = '#04080c'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#9fe8ff'; for (let i = 0; i < 14; i++) { const h = (chat ? 10 + 22 * Math.abs(Math.sin(t * 9 + i * 1.9) * Math.sin(t * 5.3 + i)) : 3 + 3 * Math.abs(Math.sin(t * 1.6 + i * .7))); x.fillRect(6 + i * 8.5, 32 - h / 2, 5, h); } tx.needsUpdate = true; } };
}

/** A slab robot that walks its round, stops for whoever comes near and turns to face them. */
export function stroll(w: World, g: Game, at: [number, number][], pace = 1.1) {
  const b = slabRobot(w), pts = at.map((q) => new T.Vector3(q[0], 0, q[1])), p = b.root.position; b.root.scale.setScalar(BIG); let i = 0, wait = 0, v = 0; w.root.add(b.root); p.copy(pts[0]); const aside = new T.Vector3(); w.bodies.push({ p, r: .48 * BIG, h: 1.6 * BIG, push: (x, z) => { if (Math.hypot(x, z) > aside.length()) aside.set(x, 0, z); } });
  w.tick.push((dt, t) => { if (aside.lengthSq() > .02) { p.addScaledVector(aside, dt); aside.multiplyScalar(Math.exp(-dt * 5)); w.collide(p, .46 * BIG); } const me = g.player.pos, near = Math.hypot(p.x - me.x, p.z - me.z) < 3.8, d = pts[i].clone().sub(p); d.y = 0; v += ((near || wait > 0 ? 0 : pace) - v) * clamp(dt * 4); wait -= dt; if (d.length() < .2) { i = (i + 1) % pts.length; wait = 1.5; } else { d.normalize(); p.addScaledVector(d, v * dt); const to = near ? Math.atan2(me.x - p.x, me.z - p.z) : Math.atan2(d.x, d.z); let q = (to - b.root.rotation.y) % TAU; if (q > Math.PI) q -= TAU; if (q < -Math.PI) q += TAU; b.root.rotation.y += q * clamp(dt * 3); } p.y = w.ground(p.x, p.z); b.update(dt, t, v, g.mode === 'talk' && near); });
  return b;
}

/** The ring ship: twelve modules around a spine, turning to make its own weight. */
export function ringShip(r = 9) {
  const g = new T.Group(), ring = new T.Group(), k = new Kit(ring), hull = std({ ...panels({ base: '#cfcac0', tile: 4, seed: 61, metal: .35, rough: .5 }) }), dark = std({ ...panels({ base: '#4a4d54', tile: 3, seed: 62, metal: .7, rough: .45 }) }), lit = glow('#ffd9a0', 2.4), blue = glow('#a6d8ff', 3);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r; k.geo(i % 3 ? hull : dark, new RoundedBoxGeometry(r * .42, r * .2, r * .3, 3, r * .02), x, y, 0, 0, 0, a + Math.PI / 2); k.box(dark, r * .12, r * .12, r * .16, Math.cos(a + .262) * r * .99, Math.sin(a + .262) * r * .99 - r * .06, 0, 0, 0, a + .262); for (let j = 0; j < 4; j++) k.box(lit, r * .03, .02, r * .02, x + Math.cos(a + Math.PI / 2) * (j - 1.5) * r * .08 - Math.cos(a) * r * .1, y + Math.sin(a + Math.PI / 2) * (j - 1.5) * r * .08 - Math.sin(a) * r * .1, r * .11, 0, 0, a); if (i % 3 === 0) k.geo(dark, new T.CylinderGeometry(r * .024, r * .024, r * .82, 10), x * .52, y * .52, 0, 0, 0, a + Math.PI / 2); }
  k.geo(hull, new T.CylinderGeometry(r * .16, r * .16, r * .62, 20), 0, 0, 0, 0, Math.PI / 2); k.geo(dark, new T.CylinderGeometry(r * .19, r * .19, r * .14, 20), 0, 0, r * .1, 0, Math.PI / 2); k.geo(hull, new T.ConeGeometry(r * .11, r * .3, 18), 0, 0, r * .44, 0, Math.PI / 2); for (let i = 0; i < 4; i++) k.geo(blue, new T.CircleGeometry(r * .04, 16), Math.cos(i * 1.57) * r * .08, Math.sin(i * 1.57) * r * .08, -r * .312, Math.PI); k.flush(false, true); g.add(ring); return { root: g, ring };
}
export { coat };
