import * as T from 'three';
import type { World } from '../engine/world';
import type { Game } from '../engine/game';
import type { Night } from '../engine/scope';
import { clamp, glow, Kit, std, TAU } from '../engine/kit';

/* Things to do that more than one world has. Each takes a spot and brings its
   own shapes, sounds and rules. */

/** What has been found so far, kept while the page is open so a second visit carries on. */
const found = new Map<string, Set<number>>();
const best = (id: string, v?: number) => { try { const k = 're-best-' + id; if (v !== undefined) localStorage.setItem(k, String(v)); return +(localStorage.getItem(k) ?? 0); } catch { return 0; } };
const quiet = (g: Game) => g.mode !== 'play';

/** Small things hidden all over a world. Walk or ride through one to pick it up. */
export function hunt(w: World, g: Game, o: { id: string; what: string; geo: T.BufferGeometry; color: string; at: [number, number, number?][]; end: string; lift?: number; mat?: T.Material }) {
  const have = found.get(o.id) ?? found.set(o.id, new Set()).get(o.id)!, m = o.mat ?? std({ color: o.color, emissive: o.color, emissiveIntensity: .9, roughness: .25 }, { own: true }), ring = new T.TorusGeometry(.42, .018, 6, 40).rotateX(Math.PI / 2), rm = glow(o.color, 2.2);
  const all = o.at.map(([x, z, y], i) => { const q = new T.Group(), b = new T.Mesh(o.geo, m), c = new T.Mesh(ring, rm), h = y ?? Math.max(w.ground(x, z), w.ride === 'water' ? 0 : -99); b.castShadow = true; b.position.y = o.lift ?? .8; c.position.y = .06; q.add(b, c); q.position.set(x, h, z); q.visible = !have.has(i); w.root.add(q); return { q, b, c, t: -1 }; });
  w.tick.push((dt, t) => { const p = g.player.pos; all.forEach((a, i) => {
    if (!a.q.visible) return; const d = Math.hypot(p.x - a.q.position.x, p.z - a.q.position.z); if (d > 60) return; a.b.rotation.y += dt * (a.t < 0 ? 1.1 : 14); a.b.position.y = (o.lift ?? .8) + Math.sin(t * 1.8 + i) * .07 + (a.t < 0 ? 0 : a.t * 2.4); a.c.scale.setScalar(1 + Math.sin(t * 2.4 + i) * .06);
    if (a.t >= 0) { a.t += dt; a.q.scale.setScalar(Math.max(.01, 1 - a.t / .55)); if (a.t > .55) a.q.visible = false; return; }
    if (quiet(g) || d > 1.15 || Math.abs(p.y - a.q.position.y) > 1.8) return; a.t = 0; have.add(i); const n = have.size, N = all.length; g.sound.hit('coin', { rate: 1 + n / N * .5 }); g.sound.hit('sparkle', { k: .6 }); g.ui.points('Found one', 100); if (n === N) { g.sound.hit('spell'); g.player.actor?.gesture('Cheer', 1.6); g.ui.toast(o.end); } else g.ui.toast(`${n} of ${N} ${o.what}`);
  }); });
}

/** Tiles that light up and sound a note when somebody steps, skis or rides over them. */
export function tiles(w: World, g: Game, at: [number, number, number][], o: { y?: number; notes?: number[]; size?: number; colors?: string[]; round?: boolean; sound?: string } = {}) {
  const { notes = [0, 2, 4, 7, 9, 12, 14, 16], size = 1.15, colors = ['#ff7a8a', '#ffb15c', '#ffe27a', '#7dffb0', '#5fe0d2', '#8fd0ff', '#b99aff', '#ff9ad8'] } = o, geo = o.round ? new T.CylinderGeometry(size / 2, size / 2 + .05, .06, 36) : new T.BoxGeometry(size, .05, size);
  const all = at.map(([x, z, ry], i) => { const c = new T.Color(colors[i % colors.length]), m = new T.MeshStandardMaterial({ color: c.clone().multiplyScalar(.2), emissive: c, emissiveIntensity: .1, roughness: .7 }), q = new T.Mesh(geo, m); q.position.set(x, (o.y ?? w.ground(x, z)) + .03, z); q.rotation.y = ry; q.receiveShadow = true; w.root.add(q); return { q, m, on: false, k: 0 }; });
  w.tick.push((dt) => { const p = g.player.pos; all.forEach((a, i) => { const over = Math.hypot(p.x - a.q.position.x, p.z - a.q.position.z) < size * .56 && Math.abs(p.y - a.q.position.y) < .5; if (over && !a.on && !quiet(g)) { a.k = 1; g.sound.hit(o.sound ?? 'bell', { k: .55, rate: Math.pow(2, (notes[i % notes.length] - 5) / 12), vary: 0 }); } a.on = over; if (a.k > 0 || over) { a.k = Math.max(over ? .45 : 0, a.k - dt * 1.4); a.m.emissiveIntensity = .1 + a.k * 2.5; } }); });
}

/** A timed run through gates, one after another. The next one is lit. */
export function course(w: World, g: Game, o: { id: string; name: string; at: [number, number, number][]; wide?: number; gate: (i: number, lit: T.MeshBasicMaterial, k: Kit) => void; y?: number; start: string }) {
  const N = o.at.length, wide = o.wide ?? 2.4, dim = new T.Color('#3d4a5c'), next = new T.Color('#7dffb0').multiplyScalar(3), first = new T.Color('#ffd25c').multiplyScalar(2.6), past = new T.Color('#8fd0ff').multiplyScalar(1.1); let at = 0, t0 = 0, left = 0;
  const lit = o.at.map(([x, z, ry], i) => { const m = new T.MeshBasicMaterial({ color: i ? dim : first, toneMapped: false }), G = new T.Group(), k = new Kit(G); o.gate(i, m, k); k.flush(true, false); G.position.set(x, o.y ?? w.ground(x, z), z); G.rotation.y = ry; w.root.add(G); return m; });
  const reset = () => { at = 0; lit.forEach((m, i) => m.color.copy(i ? dim : first)); }, clock = () => performance.now() / 1000;
  w.tick.push((dt) => {
    if (at === N) return; if (quiet(g)) { t0 += dt; return; } if (at) { left -= dt; if (left < 0) { reset(); g.ui.toast('Run over. Start again at the yellow gate.'); return; } }
    const [x, z] = o.at[at], p = g.player.pos; if (Math.hypot(p.x - x, p.z - z) > wide) { if (at && Math.hypot(p.x - o.at[0][0], p.z - o.at[0][1]) < wide * .7 && at > 2) { reset(); } return; }
    if (!at) { t0 = clock(); g.ui.toast(o.start); } lit[at].color.copy(past); g.sound.hit('confirm', { rate: .9 + at / N * .5, vary: 0 }); at++; left = 14; g.ui.points(at === N ? `${o.name}, finished` : `Gate ${at}`, at === N ? 500 : 50);
    if (at === N) { const s = clock() - t0, b = best(o.id); g.sound.hit('found'); g.sound.hit('spell', { k: .7 }); if (!b || s < b) { best(o.id, s); g.ui.toast(b ? `${s.toFixed(1)} seconds. A new best, by ${(b - s).toFixed(1)}!` : `${s.toFixed(1)} seconds. That is your time to beat.`); } else g.ui.toast(`${s.toFixed(1)} seconds. Your best is ${b.toFixed(1)}.`); setTimeout(reset, 2500); } else lit[at].color.copy(next);
  });
}

const speed = (w: World, o: T.Object3D, v: T.Vector3, spin?: T.Vector3) => { const b = w.phys.toys.find((t) => t.o === o)?.b; if (!b) return false; b.setLinvel({ x: v.x, y: v.y, z: v.z }, true); b.setAngvel(spin ?? { x: 0, y: 0, z: 0 }, true); return true; };
const put = (w: World, o: T.Object3D, x: number, y: number, z: number) => { const b = w.phys.toys.find((t) => t.o === o)?.b; b?.setTranslation({ x, y, z }, true); };

/** A hoop on a post, with a ball that is thrown from wherever you stand. `ry` is the way the board faces. */
export function hoop(w: World, g: Game, x: number, z: number, ry: number, o: { h?: number; ball: [number, number]; frame: T.Material; board: T.Material; color?: string }) {
  const H = o.h ?? 3, k = new Kit(w.root), f = new T.Vector3(Math.sin(ry), 0, Math.cos(ry)), y0 = w.ground(x, z), rim = new T.Vector3(x + f.x * .62, y0 + H, z + f.z * .62), lit = glow(o.color ?? '#ff8a3a', 2.4);
  k.cyl(o.frame, .07, .1, H + .5, x - f.x * .2, y0, z - f.z * .2, 14); k.cyl(o.frame, .45, .55, .14, x - f.x * .2, y0, z - f.z * .2, 24); k.box(o.board, 1.7, 1.1, .07, x, y0 + H - .1, z, ry); k.geo(lit, new T.TorusGeometry(.38, .028, 10, 40), rim.x, rim.y, rim.z, 0, Math.PI / 2); k.box(lit, .62, .04, .02, x + f.x * .045, y0 + H + .52, z + f.z * .045, ry); k.box(lit, .62, .04, .02, x + f.x * .045, y0 + H + .1, z + f.z * .045, ry);
  const net = std({ color: '#f1ece2', roughness: .8 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = a + .5; k.tube(net, [[rim.x + Math.cos(a) * .37, rim.y, rim.z + Math.sin(a) * .37], [rim.x + Math.cos((a + b) / 2) * .3, rim.y - .24, rim.z + Math.sin((a + b) / 2) * .3], [rim.x + Math.cos(b) * .22, rim.y - .46, rim.z + Math.sin(b) * .22]], .009, 6, 4); } k.flush(); w.circle(x - f.x * .2, z - f.z * .2, .3, y0 + H);
  const R = .22, [bx, bz] = o.ball, ball = new T.Mesh(new T.SphereGeometry(R, 32, 22), std({ color: '#d8692a', roughness: .7 }, { own: true })); { const bk = new Kit(ball), dark = std({ color: '#2a1a12', roughness: .8 }); for (const [a, b] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) bk.geo(dark, new T.TorusGeometry(R, .006, 5, 40), 0, 0, 0, a, b); bk.flush(false, false); }
  ball.position.set(bx, w.ground(bx, bz) + R + .02, bz); ball.castShadow = true; w.root.add(ball); w.toy(ball, { ball: R }, { mass: .6, bounce: .74, sound: 'ball' });
  let was = 0, n = 0, wait = 0; w.tick.push((dt) => { wait -= dt; const p = ball.position; if (wait < 0 && was > rim.y && p.y <= rim.y && Math.hypot(p.x - rim.x, p.z - rim.z) < .33) { wait = 1; n++; g.sound.hit('found'); g.player.actor?.gesture('Cheer', 1.4); g.ui.points('Basket', 200); g.ui.toast(n === 1 ? 'In! Nothing but net.' : `${n} in. Try it from further away.`); } was = p.y; });
  w.items.push({ id: 'hoop', name: 'Ball', verb: 'Throw the', at: ball.position, r: 1.8, top: .8, run: () => { const p = g.player.pos, d = Math.hypot(rim.x - p.x, rim.z - p.z), G = 12 * w.gravity, sy = p.y + 1.7, top = Math.max(rim.y + .9 + d * .12, sy + .6), up = Math.sqrt(2 * G * (top - sy)), T1 = up / G + Math.sqrt(2 * (top - rim.y) / G), off = d < 3 ? .04 : .05 + d * .022, ex = (Math.random() - .5) * off * 2, ez = (Math.random() - .5) * off * 2; g.player.yaw = Math.atan2(rim.x - p.x, rim.z - p.z); put(w, ball, p.x + Math.sin(g.player.yaw) * .35, sy, p.z + Math.cos(g.player.yaw) * .35); const sx = p.x + Math.sin(g.player.yaw) * .35, sz = p.z + Math.cos(g.player.yaw) * .35; if (speed(w, ball, new T.Vector3((rim.x + ex - sx) / T1, up, (rim.z + ez - sz) / T1), new T.Vector3(-4, 0, 2))) { was = 0; g.player.actor?.gesture('Cheer', .7); g.sound.hit('jump'); } } });
}

/** Six pins and something heavy to roll at them. The lane runs from the first point to the second. */
export function pins(w: World, g: Game, a: [number, number], b: [number, number], o: { pin: T.Material; ball: T.Material; band: T.Material; name: string }) {
  const f = new T.Vector2(b[0] - a[0], b[1] - a[1]).normalize(), s = new T.Vector2(-f.y, f.x), H = .78, prof = [[0, 0], [.1, 0], [.12, .1], [.145, .25], [.12, .42], [.062, .55], [.075, .66], [.06, .75], [0, .78]].map((p) => new T.Vector2(p[0], p[1] - H / 2)), pg = new T.LatheGeometry(prof, 26), bg = new T.TorusGeometry(.068, .012, 6, 26).rotateX(Math.PI / 2), R = .27;
  const P = [[0, 0], [1, -.5], [1, .5], [2, -1], [2, 0], [2, 1]].map(([d, l]) => { const x = b[0] + f.x * d * .52 + s.x * l * .6, z = b[1] + f.y * d * .52 + s.y * l * .6, m = new T.Mesh(pg, o.pin), r = new T.Mesh(bg, o.band); r.position.y = .17; m.add(r); m.position.set(x, w.ground(x, z) + H / 2 + .01, z); m.castShadow = true; w.root.add(m); w.toy(m, { cyl: [.12, H] }, { mass: .5, bounce: .2, sound: 'glass' }); return m; });
  const ball = new T.Mesh(new T.SphereGeometry(R, 32, 22), o.ball); ball.position.set(a[0], w.ground(...a) + R + .01, a[1]); ball.castShadow = true; w.root.add(ball); w.toy(ball, { ball: R }, { mass: 4, bounce: .1, sound: 'stone' });
  const home = () => { for (const t of w.phys.toys) if (t.b && (t.o === ball || (P as T.Object3D[]).includes(t.o))) { t.b.setTranslation(t.home, true); t.b.setRotation(t.q, true); t.b.setLinvel({ x: 0, y: 0, z: 0 }, true); t.b.setAngvel({ x: 0, y: 0, z: 0 }, true); } }; let busy = false; const U = new T.Vector3();
  w.items.push({ id: 'pins', name: o.name, verb: 'Bowl at the', at: new T.Vector3(a[0], w.ground(...a), a[1]), r: 2.4, top: 1.2, run: () => { if (busy) return; busy = true; home(); const c = (Math.random() - .5) * .1; setTimeout(() => speed(w, ball, new T.Vector3((f.x + s.x * c) * 9, 0, (f.y + s.y * c) * 9)), 120); g.sound.hit('stone'); g.player.yaw = Math.atan2(f.x, f.y); setTimeout(() => { const n = P.filter((m) => U.set(0, 1, 0).applyQuaternion(m.quaternion).y < .8).length; busy = false; if (g.w !== w) return; g.sound.hit(n > 3 ? 'found' : 'blip'); if (n === 6) g.player.actor?.gesture('Cheer', 1.6); if (n) g.ui.points(n === 6 ? 'Strike' : `${n} pins`, n === 6 ? 500 : n * 50); g.ui.toast(n === 6 ? 'Strike! All six.' : n ? `${n} down. They stand themselves up again.` : 'Straight past. The pins are being polite about it.'); }, 3600); } });
}

/** Screens that turn slowly round a lit stand. */
export function carousel(w: World, g: Game, x: number, z: number, o: { slugs: string[]; id: string; name: string; title: string; say: string; base: T.Material; trim: T.Material; r?: number }) {
  const R = o.r ?? 1.9, y = w.ground(x, z), k = new Kit(w.root), D = g.ui.data.projects, G = new T.Group(); k.cyl(o.base, R * .62, R * .78, .3, x, y, z, 40); k.cyl(o.base, .3, .5, .7, x, y + .3, z, 28); k.geo(o.trim, new T.TorusGeometry(R * .62, .03, 6, 60), x, y + .31, z, 0, Math.PI / 2); k.geo(o.trim, new T.TorusGeometry(.3, .025, 6, 40), x, y + 1.01, z, 0, Math.PI / 2); k.flush(); w.circle(x, z, R * .8, y + 2.6);
  o.slugs.forEach((s, i) => { const a = i / o.slugs.length * TAU, q = w.screen(D[s].cover, 1.25, .8, 1.15), b = w.screen(D[s].cover, 1.25, .8, 1.15); q.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); q.rotation.y = a; b.position.copy(q.position).multiplyScalar(.985); b.rotation.y = a + Math.PI; G.add(q, b); }); G.position.set(x, y + 2.1, z); w.root.add(G); w.tick.push((dt, t) => { G.rotation.y += dt * .22; G.position.y = y + 2.1 + Math.sin(t * .8) * .05; });
  w.item(o.id, o.name, 'Look through', x, z, () => g.ui.grid(o.name, o.title, o.say, o.slugs.map((s) => ({ t: D[s].title, s: D[s].label ?? D[s].tags?.slice(0, 2).join(', '), img: D[s].cover, run: () => g.ui.project(s) }))), { r: R + 1.3, top: 3.1 });
}

/** A telescope on three legs. */
export function telescope(w: World, g: Game, x: number, z: number, ry: number, o: { id: string; name: string; night: Night; tube: T.Material; trim: T.Material; s?: number }) {
  const s = o.s ?? 1, y = w.ground(x, z), G = new T.Group(), k = new Kit(G); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; k.tube(o.trim, [[Math.sin(a) * .62, 0, Math.cos(a) * .62], [Math.sin(a) * .08, 1.25, Math.cos(a) * .08]], .035, 3, 8); } k.geo(o.trim, new T.SphereGeometry(.13, 20, 14), 0, 1.3, 0);
  const T0 = -.62; for (const [r0, r1, l, at, m] of [[.15, .17, 1.1, .35, o.tube], [.18, .18, .1, .9, o.trim], [.11, .12, .7, -.5, o.tube], [.13, .13, .07, -.84, o.trim], [.05, .07, .16, -.94, o.trim]] as [number, number, number, number, T.Material][]) { const c = new T.CylinderGeometry(r1, r0, l, 28); k.geo(m, c, 0, 1.46 - Math.sin(T0) * at, Math.cos(T0) * at, 0, Math.PI / 2 + T0); } k.flush(); G.position.set(x, y, z); G.rotation.y = ry; G.scale.setScalar(s); w.root.add(G); w.circle(x, z, .5 * s, y + 1.6); let n = 0;
  w.item(o.id, o.name, 'Look through the', x - Math.sin(ry) * .9, z - Math.cos(ry) * .9, () => { g.player.yaw = ry; void g.gaze(o.night, n++); }, { r: 1.9, top: 2.2 * s }); w.tick.push(g.nearScope({ x, z }, o.night));
}

/** Somewhere for eyes to rest: a crystal cluster that hums a note when touched. */
export function crystals(w: World, g: Game, at: [number, number, number, number][], m: T.Material, o: { id: string; name: string; light?: string }) {
  const k = new Kit(w.root), one = new T.CylinderGeometry(.0, .5, 1, 6, 1).translate(0, .5, 0), body = new T.CylinderGeometry(.5, .38, 1.6, 6, 1).translate(0, .8, 0); at.forEach(([x, z, s, n], j) => {
    const y = w.ground(x, z) - .15; for (let i = 0; i < 6; i++) { const a = i * 2.4 + j, d = i ? .32 * s + (i % 2) * .2 * s : 0, h = s * (i ? .45 + (i * 37 % 10) / 22 : 1), t = i ? .5 : .06, e = [Math.sin(a) * d, Math.cos(a) * d]; for (const [q, dy] of [[body, 0], [one, 1.6]] as [T.BufferGeometry, number][]) { const M = new T.Matrix4().makeTranslation(x + e[0], y, z + e[1]).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.cos(a) * t, a, -Math.sin(a) * t, 'YXZ'))).multiply(new T.Matrix4().makeScale(h * .55, h, h * .55)).multiply(new T.Matrix4().makeTranslation(0, dy, 0)); k.add(m, q, M); } }
    w.circle(x, z, .5 * s, y + 2 * s); if (o.light && j % 2 === 0) w.point(o.light, 14, x, y + 1.6 * s, z, 7 * s); w.item(j ? `${o.id}-${j}` : o.id, o.name, 'Touch the', x, z, () => { for (const [q, d] of [[0, 0], [7, .12], [12, .24]]) g.sound.hit('bell', { k: .5, rate: Math.pow(2, (n + q - 9) / 12), vary: 0, wait: 0, at: undefined }), void d; g.sound.chord([n - 5, n, n + 7], 1.4); }, { r: 1.7 + s * .4, top: 1.5 * s + .9 }); }); k.flush();
}

/** A wide canvas that takes thrown paint. */
export function canvas(w: World, g: Game, x: number, z: number, ry: number, W: number, H: number, frame: T.Material) {
  const y = w.ground(x, z), c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * H / W); const q = c.getContext('2d')!, clean = () => { q.fillStyle = '#f6f0e4'; q.fillRect(0, 0, c.width, c.height); }; clean(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const m = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: t, roughness: .7 })), f = [Math.sin(ry), Math.cos(ry)]; m.position.set(x + f[0] * .08, y + .7 + H / 2, z + f[1] * .08); m.rotation.y = ry; m.receiveShadow = true; w.root.add(m);
  const k = new Kit(w.root), sx = Math.cos(ry), sz = -Math.sin(ry); k.box(frame, W + .3, H + .3, .1, x, y + .55, z, ry); for (const s of [-1, 1]) k.box(frame, .16, H + 1.2, .2, x + sx * s * W * .4 - f[0] * .1, y, z + sz * s * W * .4 - f[1] * .1, ry, -.03); k.flush(); w.box(x, z, W + .3, .4, ry, y + H + .8); const C = ['#ff6fae', '#ffb15c', '#5fe0d2', '#8fd0ff', '#b48cff', '#7dffb0', '#ff5a4a', '#ffe27a']; let n = 0;
  const splat = (u: number, v: number, col: string, r: number) => { q.fillStyle = col; q.beginPath(); const N = 40; for (let i = 0; i <= N; i++) { const a = i / N * TAU, d = r * (.72 + .22 * Math.sin(a * 5 + n) + .16 * Math.sin(a * 9 + n * 2)); q.lineTo(u + Math.cos(a) * d, v + Math.sin(a) * d); } q.fill(); for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, d = r * (1.1 + Math.random() * 1.3); q.beginPath(); q.arc(u + Math.cos(a) * d, v + Math.sin(a) * d, r * (.03 + Math.random() * .12), 0, TAU); q.fill(); } for (let i = 0; i < 4; i++) { const a = (Math.random() - .5) * r * 1.3, l = r * (.8 + Math.random() * 1.6), e = r * (.04 + Math.random() * .05); q.beginPath(); q.roundRect(u + a - e, v, e * 2, l, e); q.fill(); } };
  const drop = new T.Mesh(new T.SphereGeometry(.14, 18, 12), new T.MeshStandardMaterial({ roughness: .3 })); drop.visible = false; w.root.add(drop); let fly = -1; const A = new T.Vector3(), B = new T.Vector3(); let hit: [number, number, string] = [0, 0, ''];
  w.tick.push((dt) => { if (fly < 0) return; fly += dt / .42; const u = clamp(fly); drop.position.lerpVectors(A, B, u); drop.position.y += Math.sin(u * Math.PI) * .7; if (u >= 1) { fly = -1; drop.visible = false; splat(...hit, 46 + Math.random() * 70); t.needsUpdate = true; g.sound.hit('splash', { rate: 1.5, k: .7 }); n++; if (n === 8) g.ui.toast('That is a proper painting now. Critics are being called.'); } });
  w.item('paint', 'Big canvas', 'Throw paint at the', x + f[0] * 3, z + f[1] * 3, () => { if (fly >= 0) return; const u = .1 + Math.random() * .8, v = .14 + Math.random() * .66, p = g.player.pos, col = C[Math.floor(Math.random() * C.length)]; if (n >= 26) { clean(); n = 0; t.needsUpdate = true; g.ui.toast('A fresh canvas.'); } A.set(p.x, p.y + 1.3, p.z); B.set(x + sx * (u - .5) * W + f[0] * .1, y + .7 + H * (1 - v), z + sz * (u - .5) * W + f[1] * .1); hit = [u * c.width, v * c.height, col]; (drop.material as T.MeshStandardMaterial).color.set(col); drop.visible = true; fly = 0; g.player.yaw = Math.atan2(B.x - p.x, B.z - p.z); g.player.actor?.gesture('Cheer', .6); g.sound.hit('jump'); }, { r: 3.4, top: 2 });
}
