// Walks through all seven worlds in a real browser. Run `npm run build` and
// serve out/ on port 4321 first. BASE and WORLD_BROWSER can point somewhere else,
// and ONLY=ice,sea walks through just those.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const base = process.env.BASE ?? 'http://localhost:4321', bad = [], browser = await chromium.launch({ channel: process.env.WORLD_BROWSER ?? 'msedge', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const src = readFileSync('world/worlds/index.ts', 'utf8'), worlds = [...src.matchAll(/id: '(\w+)'.*?stops: (\[\[.*?\]\])/g)].map((m) => ({ id: m[1], stops: [...m[2].matchAll(/\['([^']+)'/g)].map((x) => x[1]) }));
const cards = Object.values(JSON.parse(readFileSync('public/world/data.json', 'utf8')).projects), page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
page.on('pageerror', (e) => bad.push('script error: ' + e.message)); page.on('response', (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));

const t0 = Date.now(); await page.goto(base + '/' + (process.env.TIER ? '?q=' + process.env.TIER : '')); await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 });
console.log(`start screen ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`); await page.click('[data-start=play]'); await page.waitForFunction(() => window.__g.mode === 'play');
const all = new Set();
const only = process.env.ONLY?.split(',');
for (const w of worlds.filter((x) => !only || only.includes(x.id))) {
  const t = Date.now(); await page.evaluate((id) => window.__g.travel(id), w.id); await page.waitForFunction((id) => window.__g.w.id === id && window.__g.mode === 'play', w.id, { timeout: 60000 });
  const r = await page.evaluate(() => { const g = window.__g, w = g.w, out = { ids: w.items.map((i) => i.id), stuck: [], broken: [], gates: Object.keys(w.arrivals) };
    for (const i of w.items) { g.goto(i.id); const p = g.player.pos.clone(); w.bound(p); const d = Math.hypot(p.x - i.at.x, p.z - i.at.z); if (d > i.r + 1.4) out.stuck.push(`${i.id} (${d.toFixed(1)} m)`); }
    for (const i of w.items) { if (/^(link|gate)-/.test(i.id)) continue; try { i.run(); } catch (e) { out.broken.push(`${i.id}: ${e.message}`); } g.ui.closeAll(); } g.mode = 'play'; return out; });
  for (const s of w.stops) if (!r.ids.includes(s)) bad.push(`${w.id}: the map points at "${s}", which is not there`);
  r.stuck.forEach((s) => bad.push(`${w.id}: cannot get close to ${s}`)); r.broken.forEach((s) => bad.push(`${w.id}: ${s}`)); if (w.id !== 'station' && !r.gates.includes('station')) bad.push(`${w.id}: no way back to the ship`);
  const rides = { ice: 'snow', sea: 'water' }[w.id] ?? 'wheels', starts = rides !== 'wheels', on = await page.evaluate(() => { const g = window.__g; return [g.w.ride, !!g.board?.on]; }); if (on[0] !== rides || on[1] !== starts) bad.push(`${w.id}: should have a board for ${rides}, and start ${starts ? 'on it' : 'on foot'}`);
  { await page.evaluate(() => { const g = window.__g, s = g.w.spawn; g.ride(true, true); g.stand(s.x, s.z, s.yaw); g.keys.add('KeyW'); }); await page.waitForTimeout(2500); const v = await page.evaluate(() => { const g = window.__g, v = g.player.speed; g.keys.clear(); g.ride(false); return v; }); if (!(v > 2)) bad.push(`${w.id}: the board barely moves (${v.toFixed(1)} m/s)`); }
  if (w.id === 'station' || w.id === 'colombo') { const back = await page.evaluate(async (what) => { const g = window.__g, a = g.player.actor, h = a.helmet, was = h.parent, x = a.root.children.length; const d = g.have(what); let off = false; const id = setInterval(() => (off ||= h.parent !== was), 50); await d; clearInterval(id); return off && h.parent === was && g.mode === 'play' && a.root.children.length === x; }, w.id === 'station' ? 'mug' : 'kottu'); if (!back) bad.push(`${w.id}: the helmet does not come off and go back on for a meal`); }
  if (w.id === 'station') { const own = await page.evaluate(async () => { const g = window.__g, s = g.w.spawn; g.stand(s.x, s.z, s.yaw); g.idles.next = 0; await new Promise((f) => setTimeout(f, 900)); const n = g.player.actor.cur, on = !!g.idles.now && n === g.idles.now; g.keys.add('KeyW'); await new Promise((f) => setTimeout(f, 700)); g.keys.clear(); return on && !g.idles.now; }); if (!own) bad.push('station: left alone, the visitor does nothing, or does not stop when told to walk'); }
  const dup = r.ids.filter((x, i) => r.ids.indexOf(x) !== i); if (dup.length) bad.push(`${w.id}: ids used twice: ${dup}`); r.ids.forEach((i) => all.add(w.id + '/' + i));
  console.log(`${w.id.padEnd(8)} ${r.ids.length} things to do, gates to ${r.gates.join(', ')} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
if (!only || only.includes('colombo') && only.includes('ice')) for (const c of cards) if (![`colombo/game-${c.slug}`, `ice/app-${c.slug}`].some((x) => all.has(x))) bad.push(`${c.slug} has no place in the worlds`);
await browser.close(); if (bad.length) { console.error([...new Set(bad)].join('\n')); process.exit(1); } console.log('All good');
