// Measures where the scenery of every world stands in the way of the visitor's
// suit, beyond the simple colliders, and writes it to world/solid/<world>.json
// (read by world/engine/hard.ts). Run it after moving or adding scenery, with
// `npm run dev:world` running. ONLY=colombo,ice does some of them, WHY=1 says
// which meshes count, BASE and WORLD_BROWSER can point somewhere else.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';

const base = process.env.BASE ?? 'http://localhost:4321', all = [...readFileSync('world/worlds/index.ts', 'utf8').matchAll(/id: '(\w+)'/g)].map((m) => m[1]), ids = process.env.ONLY?.split(',') ?? all;
const browser = await chromium.launch({ channel: process.env.WORLD_BROWSER ?? 'msedge', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--mute-audio'] });

const measure = async () => {
  const g = window.__g, w = g.w, V = g.player.pos.constructor, S = .25, SUIT = .46, HEAD = .57, C = .2, NEAR = .52, LOW = .43, HIGH = 1.75; w.hard = undefined;
  const reach = () => { // everywhere the visitor can walk to
    const s = w.spawn, seen = new Map(), q = [[0, 0]]; seen.set('0,0', new V(s.x, w.floor(s.x, s.z, w.ground(s.x, s.z)), s.z));
    while (q.length && seen.size < 260000) { const [i, j] = q.shift(), a = seen.get(i + ',' + j); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + di) + ',' + (j + dj); if (seen.has(k)) continue; const n = new V(s.x + (i + di) * S, a.y, s.z + (j + dj) * S), t = n.clone(); w.collide(t, SUIT, HEAD); w.bound(t); if (Math.hypot(t.x - n.x, t.z - n.z) > .3) continue; const f = w.floor(t.x, t.z, a.y); if (f > a.y + .62) continue; t.y = f; seen.set(k, t); q.push([i + di, j + dj]); } } return [...seen.values()]; };
  const items = (L) => w.items.filter((i) => L.some((t) => Math.hypot(t.x - i.at.x, t.z - i.at.z) < i.r * .95)).map((i) => i.id);
  // what stays where it is
  const M = w.root.matrixWorld.clone(), still = new Map(), pose = (o, k) => { if (o.isInstancedMesh) { o.getMatrixAt(k, M); return M.premultiply(o.matrixWorld).elements.slice(); } return o.matrixWorld.elements.slice(); };
  const own = (o) => { for (let q = o; q; q = q.parent) if (w.actors.some((a) => a.root === q) || w.phys.toys.some((t) => t.o === q)) return true; return false; };
  const list = () => { const l = []; w.root.updateMatrixWorld(true); w.root.traverseVisible((o) => { if (!o.isMesh || o.isSkinnedMesh || o.userData.joined) return; const m = [o.material].flat()[0]; if (m.transparent || m.alphaTest > 0 || m.isShaderMaterial || own(o)) return; if (o.geometry.type === 'PlaneGeometry') { const p = o.geometry.parameters; if (Math.min(p.width, p.height) > 15) return; /* water */ } l.push(o); }); return l; };
  for (const o of list()) for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) still.set(o.uuid + k, pose(o, k));
  await new Promise((r) => setTimeout(r, 5000)); g.paused = true; const L = list(), same = (o, k) => { const a = still.get(o.uuid + k); return a && pose(o, k).every((v, i) => Math.abs(v - a[i]) < .004); };
  const seen = reach(), before = items(seen), cells = new Map(); for (const t of seen) { const k = Math.floor(t.x) + ',' + Math.floor(t.z); (cells.get(k) ?? cells.set(k, []).get(k)).push(t); }
  // ramps have walls of their own, and whoever rides up one must get over its edge
  const ramp = (x, z) => w.ramps.some((r) => { const s = Math.sin(r.ry), c = Math.cos(r.ry), X = x - r.x, Z = z - r.z, d = X * s + Z * c; return d > -.3 && d < r.L + .35 && Math.abs(X * c - Z * s) < r.w / 2 + .15; });
  const found = new Map(), why = {}, floors = new Map(), clear = (x, z) => ramp(x, z) || w.rails.some((r) => { const a = r.a ?? r.p?.[0], b = r.b ?? r.p?.at(-1); if (!a || !b) return false; const X = b.x - a.x, Z = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * X + (z - a.z) * Z) / (X * X + Z * Z || 1))); return Math.hypot(x - a.x - X * k, z - a.z - Z * k) < .3; }) || w.bodies.some((b) => Math.hypot(b.p.x - x, b.p.z - z) < (b.r ?? 1) + (b.half ?? 0) + .3);
  const spot = (x, y, z, nm) => {
    let t, bd = NEAR * NEAR; const X = Math.floor(x), Z = Math.floor(z); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of cells.get((X + i) + ',' + (Z + j)) ?? []) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd && y - q.y > .3 && y - q.y < 2.6) { bd = d; t = q; } } if (!t) return;
    const fk = Math.floor(x / C) + ',' + Math.floor(z / C) + ',' + Math.round(t.y * 5); let f = floors.get(fk); if (f === undefined) floors.set(fk, (f = Math.max(t.y, w.floor(x, z, t.y)))); const h = y - f; if (h < LOW || h > 2.5 || [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]].some(([i, j]) => y - w.ground(x + i, z + j) < LOW)) return; const e = found.get(fk) ?? found.set(fk, { x: 0, z: 0, n: 0, f, top: 0, nm }).get(fk); e.top = Math.max(e.top, h); if (h < HIGH) { e.x += x; e.z += z; e.n++; } };
  const A = new V(), B = new V(), D = new V();
  for (const o of L) { const G = o.geometry, P = G.attributes.position, I = G.index, n = G.userData.whole ?? (I ? I.count : P.count), cnt = o.isInstancedMesh ? o.count : 1; if (cnt * n > 9e6) continue; const nm = (o.isInstancedMesh ? 'many ' : '') + (o.name || [o.material].flat()[0].name || G.type);
    for (let k = 0; k < cnt; k++) { if (!same(o, k)) continue; M.fromArray(pose(o, k)); const f = (v, i) => v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(M);
      for (let i = 0; i < n; i += 3) { f(A, i); f(B, i + 1); f(D, i + 2); const x0 = Math.min(A.x, B.x, D.x) - .6, x1 = Math.max(A.x, B.x, D.x) + .6, z0 = Math.min(A.z, B.z, D.z) - .6, z1 = Math.max(A.z, B.z, D.z) + .6; if (x1 - x0 > 160 || z1 - z0 > 160) continue; let any = false; for (let X = Math.floor(x0); X <= x1 && !any; X++) for (let Z = Math.floor(z0); Z <= z1; Z++) if (cells.has(X + ',' + Z)) { any = true; break; } if (!any) continue;
        const m = Math.min(120, Math.max(1, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(D), D.distanceTo(A)) / .12))); for (let a = 0; a <= m; a++) for (let b = 0; b <= m - a; b++) { const u = a / m, v = b / m, q = 1 - u - v; spot(A.x * q + B.x * u + D.x * v, A.y * q + B.y * u + D.y * v, A.z * q + B.z * u + D.z * v, nm); } } } }
  const out = []; for (const e of found.values()) { if (!e.n) continue; const x = e.x / e.n, z = e.z / e.n; if (clear(x, z)) continue; why[e.nm] = (why[e.nm] ?? 0) + 1; out.push([Math.round(x / .05), Math.round(z / .05), Math.round(e.f * 10), e.top > 2.35 ? 0 : Math.round((e.f + e.top) * 10)]); }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const pack = (l) => { let last = 0; return l.flatMap(([x, z, f, t]) => { const d = x - last; last = x; return [d, z, f, t]; }); };
  // the first round fills whole trees; only the outside can ever be touched
  w.hard = new (window.__Hard)(pack(out)); const near = new Set(); for (const t of reach()) for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) near.add((Math.round(t.x * 4) + i) + ',' + (Math.round(t.z * 4) + j)); const flat = pack(out.filter(([x, z]) => near.has(Math.round(x * .2) + ',' + Math.round(z * .2))));
  w.hard = new (window.__Hard)(flat); const now = reach(), after = items(now); return { flat, why, was: seen.length, now: now.length, lost: before.filter((i) => !after.includes(i)), never: w.items.map((i) => i.id).filter((i) => !before.includes(i)) };
};
const visit = async (id) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); await page.goto(`${base}/?q=high&go=1&at=${id}`); await page.waitForFunction(() => window.__g?.mode === 'play', null, { timeout: 90000 }); await page.evaluate(async () => { window.__Hard = (await import('/engine/hard.ts')).Hard; });
  const r = await page.evaluate(measure); await page.close(); writeFileSync(`world/solid/${id}.json`, JSON.stringify(r.flat) + '\n');
  console.log(`${id}: ${r.flat.length / 4} points, walkable ${r.was} -> ${r.now}${r.lost.length ? `, CANNOT REACH ${r.lost}` : ''}${r.never.length ? `, off the path ${r.never}` : ''}`); if (process.env.WHY) console.log('  ' + Object.entries(r.why).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${k} ${n}`).join(' | '));
};
for (let i = 0; i < ids.length; i += 4) await Promise.all(ids.slice(i, i + 4).map(visit)); await browser.close();
