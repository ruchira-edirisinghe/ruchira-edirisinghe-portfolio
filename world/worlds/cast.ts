import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { World } from '../engine/world';
import type { Game } from '../engine/game';
import type { ActorSpec } from '../engine/actors';
import { clamp, coat, glow, Kit, lerp, panels, std, TAU } from '../engine/kit';

const eyes = () => new T.MeshPhysicalMaterial({ color: '#050608', roughness: .04, clearcoat: 1, clearcoatRoughness: .02 });
/** Hangs something on a bone, measured in metres from it with y up and z forward. */
export const wear = (a: { root: T.Object3D; bones: Record<string, T.Object3D> }, bone: string, o: T.Object3D, y = 0, z = 0) => { const b = a.bones[bone]; if (!b) return; a.root.updateWorldMatrix(true, true); const h = new T.Object3D(), p = b.getWorldPosition(new T.Vector3()), f = new T.Vector3(0, 0, 1).applyQuaternion(a.root.getWorldQuaternion(new T.Quaternion())); h.position.copy(p).addScaledVector(f, z); h.position.y += y; a.root.getWorldQuaternion(h.quaternion); h.updateMatrixWorld(); h.add(o); b.attach(h); };

/** Somebody from much further away: a person's movements, a longer face, dark eyes and skin that glows from inside. */
export function alien(w: World, id: string, name: string, role: string, s: ActorSpec, tint: string, say: string[], more?: { label: string; run: () => void }[]) {
  const a = w.person(id, name, role, { ...s, each: (m) => { for (const x of [m.material].flat()) { if (/head/i.test(x.name)) { x.color.set(tint); x.roughness = .38; x.map = null; x.needsUpdate = true; } } } }, say, more, 'Talk', { f: 230 + name.length * 18, size: .72, kind: 'alien', rate: 1.15 });
  w.loads.push(a.loaded.then(() => {
    const B = a.bones, hd = B.Head; if (!hd) return; a.root.updateWorldMatrix(true, true); const q = a.root.getWorldQuaternion(new T.Quaternion()), f = new T.Vector3(0, 0, 1).applyQuaternion(q), r = new T.Vector3(1, 0, 0).applyQuaternion(q), at = hd.getWorldPosition(new T.Vector3()), k = a.size.y / 1.7;
    const E = new T.SphereGeometry(1, 24, 18), em = eyes(), skin = std({ color: tint, roughness: .38 }, { sss: '#39c7a0', glow: .8, scale: .2, bump: .2 }); const top = new T.Group();
    const dome = new T.Mesh(new T.SphereGeometry(.125, 32, 24), skin); dome.scale.set(.86, 1.12, 1.12); dome.position.set(0, .145, -.005); dome.castShadow = true; top.add(dome);
    for (const s2 of [-1, 1]) { const e = new T.Mesh(E, em); e.scale.set(.034, .05, .02); e.position.set(s2 * .046, .088, .104); e.rotation.set(-.1, s2 * .42, s2 * -.42); top.add(e); const st = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(s2 * .03, .27, 0), new T.Vector3(s2 * .06, .34, -.02), new T.Vector3(s2 * .1, .38, -.07)]), 10, .006, 6), skin), bulb = new T.Mesh(new T.SphereGeometry(.015, 12, 10), glow('#9dffe0', 2.4)); bulb.position.set(s2 * .1, .38, -.07); top.add(st, bulb); }
    top.scale.setScalar(k); const h = new T.Object3D(); h.position.copy(at); h.quaternion.copy(q); h.updateMatrixWorld(); h.add(top); hd.attach(h); void f; void r;
  })); return a;
}

/** A tall hat and a white beard turn a scholar into something else. */
export function wizard(w: World, a: { root: T.Object3D; bones: Record<string, T.Object3D>; loaded: Promise<unknown>; size: T.Vector3 }, felt: string, beard = true) {
  w.loads.push(a.loaded.then(() => {
    const g = new T.Group(), k = new Kit(g), cloth = std({ color: felt, roughness: .95, side: T.DoubleSide }, { scale: .3, bump: .5, sss: felt, glow: .1 }), band = std({ color: '#c79a4a', metalness: .9, roughness: .35 }), P: T.Vector2[] = [[.235, .0], [.2, .012], [.125, .03], [.112, .07], [.092, .16], [.066, .25], [.036, .34], [.012, .41], [0, .43]].map((p) => new T.Vector2(p[0], p[1])), hat = new T.LatheGeometry(P, 36), p = hat.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a2 = Math.atan2(p.getZ(i), p.getX(i)); p.setX(i, p.getX(i) + Math.max(0, y - .2) ** 2 * 1.3); p.setZ(i, p.getZ(i) - Math.max(0, y - .14) ** 2 * 2.1); if (y < .02) p.setY(i, y + Math.sin(a2 * 3) * .012); else p.setX(i, p.getX(i) + Math.sin(y * 60) * .006); } hat.computeVertexNormals(); k.geo(cloth, hat); k.geo(band, new T.TorusGeometry(.114, .009, 8, 40), 0, .06, 0, 0, Math.PI / 2); k.flush(); g.rotation.x = -.12; wear(a, 'Head', g, .125 * a.size.y / 1.75, -.005);
    { const pr = [[.075, 1.5], [.1, 1.475], [.17, 1.44], [.225, 1.38], [.262, 1.2], [.28, .95], [.31, .6], [.36, .25], [.41, .05], [.4, .04]].map((p) => new T.Vector2(p[0], p[1])), r = new T.LatheGeometry(pr, 72), q = r.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), an = Math.atan2(q.getX(i), q.getZ(i)), f = 1 + .055 * clamp((1.4 - y) / 1.2) * Math.sin(an * 13 + Math.sin(an * 3) * 1.4); q.setX(i, q.getX(i) * f); q.setZ(i, q.getZ(i) * f * (y > 1.2 ? .74 : lerp(.95, .74, clamp(y / 1.2)))); } r.computeVertexNormals(); const o = new T.Mesh(r, cloth), t = new T.Group(); o.castShadow = o.receiveShadow = true; t.add(o); const kk = new Kit(t); kk.geo(band, new T.TorusGeometry(.085, .012, 8, 40), 0, 1.485, .01, 0, Math.PI / 2); kk.geo(band, new T.SphereGeometry(.028, 16, 12), 0, 1.44, .135); kk.flush(); t.scale.setScalar(a.size.y / 1.75); a.root.add(t); }
    if (beard) { const hair = std({ color: '#d9d6cf', roughness: .9 }, { scale: .1, bump: 1.1, sss: '#d9c9b0', glow: .3 }), bg = new T.CylinderGeometry(.062, .006, .3, 20, 10), q = bg.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), an = Math.atan2(q.getZ(i), q.getX(i)); q.setX(i, q.getX(i) * (1 + .1 * Math.sin(an * 9 + y * 20))); q.setZ(i, q.getZ(i) * .62 + Math.sin(y * 14) * .012); } bg.computeVertexNormals(); const b = new T.Mesh(bg, hair); b.castShadow = true; const o = new T.Group(); b.position.y = -.15; b.rotation.x = -.16; o.add(b); wear(a, 'Head', o, -.035, .085); }
  }));
}

/** A robot made of four hinged slabs, after the plain machines of long-haul ships. It walks by swinging them. */
export function slabRobot(w: World) {
  const root = new T.Group(), steel = std({ ...panels({ base: '#8f959c', tile: 1.3, seed: 41, metal: .88, rough: .36, plates: 3, marks: false }) }, { scale: .4 }), dark = std({ color: '#16181c', roughness: .4, metalness: .6 }), lit = glow('#9fe8ff', 2.2), slabs: T.Group[] = [], cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const x = cv.getContext('2d')!, tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
  for (let i = 0; i < 4; i++) { const g = new T.Group(), k = new Kit(g), W = i === 1 || i === 2 ? .23 : .17; g.position.set([-.32, -.118, .118, .32][i], .82, 0); k.geo(steel, new RoundedBoxGeometry(W, 1.5, .27, 3, .018), 0, 0, 0); for (const y of [-.36, 0, .36]) k.box(dark, W + .006, .012, .276, 0, y, 0); k.box(dark, W * .6, .03, .28, 0, -.68, 0); if (i === 2) { k.box(lit, .016, .3, .005, .07, .3, .137); } for (const y of [.62, -.5]) k.geo(dark, new T.CylinderGeometry(.018, .018, .28, 12), 0, y, 0, 0, Math.PI / 2); k.flush(); root.add(g); slabs.push(g); }
  const scr = new T.Mesh(new T.PlaneGeometry(.18, .1), new T.MeshBasicMaterial({ map: tx, toneMapped: false })); scr.position.set(0, .5, .138); slabs[1].add(scr); let ph = 0, dance = 0;
  return { root, dance: () => { dance = 4; }, update(dt: number, t: number, v: number, chat: boolean) { ph += dt * (v * 3.1); dance = Math.max(0, dance - dt); const m = Math.min(1, v), s = Math.sin(ph) * .42 * m; slabs.forEach((g, i) => { const inn = i === 1 || i === 2 ? 1 : -1; g.rotation.x = s * inn + (dance ? Math.sin(t * 7 + i * 1.3) * .35 : 0); g.position.y = .82 + Math.abs(Math.cos(ph)) * .03 * m + (dance ? Math.abs(Math.sin(t * 7 + i)) * .16 : 0); g.rotation.y = dance ? Math.sin(t * 3.5) * .4 : 0; }); x.fillStyle = '#04080c'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#9fe8ff'; for (let i = 0; i < 14; i++) { const h = (chat ? 10 + 22 * Math.abs(Math.sin(t * 9 + i * 1.9) * Math.sin(t * 5.3 + i)) : 3 + 3 * Math.abs(Math.sin(t * 1.6 + i * .7))); x.fillRect(6 + i * 8.5, 32 - h / 2, 5, h); } tx.needsUpdate = true; } };
}

/** A slab robot that walks its round, stops for whoever comes near and turns to face them. */
export function stroll(w: World, g: Game, at: [number, number][], pace = 1.1) {
  const b = slabRobot(w), pts = at.map((q) => new T.Vector3(q[0], 0, q[1])), p = b.root.position; let i = 0, wait = 0, v = 0; w.root.add(b.root); p.copy(pts[0]);
  w.tick.push((dt, t) => { const me = g.player.pos, near = Math.hypot(p.x - me.x, p.z - me.z) < 2.6, d = pts[i].clone().sub(p); d.y = 0; v += ((near || wait > 0 ? 0 : pace) - v) * clamp(dt * 4); wait -= dt; if (d.length() < .2) { i = (i + 1) % pts.length; wait = 1.5; } else { d.normalize(); p.addScaledVector(d, v * dt); const to = near ? Math.atan2(me.x - p.x, me.z - p.z) : Math.atan2(d.x, d.z); let q = (to - b.root.rotation.y) % TAU; if (q > Math.PI) q -= TAU; if (q < -Math.PI) q += TAU; b.root.rotation.y += q * clamp(dt * 3); } p.y = w.ground(p.x, p.z); b.update(dt, t, v, g.mode === 'talk' && near); });
  return b;
}

/** The ring ship: twelve modules around a spine, turning to make its own weight. */
export function ringShip(r = 9) {
  const g = new T.Group(), ring = new T.Group(), k = new Kit(ring), hull = std({ ...panels({ base: '#cfcac0', tile: 4, seed: 61, metal: .35, rough: .5 }) }), dark = std({ ...panels({ base: '#4a4d54', tile: 3, seed: 62, metal: .7, rough: .45 }) }), lit = glow('#ffd9a0', 2.4), blue = glow('#a6d8ff', 3);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r; k.geo(i % 3 ? hull : dark, new RoundedBoxGeometry(r * .42, r * .2, r * .3, 3, r * .02), x, y, 0, 0, 0, a + Math.PI / 2); k.box(dark, r * .12, r * .12, r * .16, Math.cos(a + .262) * r * .99, Math.sin(a + .262) * r * .99 - r * .06, 0, 0, 0, a + .262); for (let j = 0; j < 4; j++) k.box(lit, r * .03, .02, r * .02, x + Math.cos(a + Math.PI / 2) * (j - 1.5) * r * .08 - Math.cos(a) * r * .1, y + Math.sin(a + Math.PI / 2) * (j - 1.5) * r * .08 - Math.sin(a) * r * .1, r * .11, 0, 0, a); if (i % 3 === 0) k.geo(dark, new T.CylinderGeometry(r * .024, r * .024, r * .82, 10), x * .52, y * .52, 0, 0, 0, a + Math.PI / 2); }
  k.geo(hull, new T.CylinderGeometry(r * .16, r * .16, r * .62, 20), 0, 0, 0, 0, Math.PI / 2); k.geo(dark, new T.CylinderGeometry(r * .19, r * .19, r * .14, 20), 0, 0, r * .1, 0, Math.PI / 2); k.geo(hull, new T.ConeGeometry(r * .11, r * .3, 18), 0, 0, r * .44, 0, Math.PI / 2); for (let i = 0; i < 4; i++) k.geo(blue, new T.CircleGeometry(r * .04, 16), Math.cos(i * 1.57) * r * .08, Math.sin(i * 1.57) * r * .08, -r * .312, Math.PI); k.flush(false, true); g.add(ring); return { root: g, ring };
}
export { coat };
