// Writes down which files every world asks for while it is being made, so the
// page can fetch them all at once (world/engine/early.ts). Run it after adding
// or removing models and pictures, with `npm run dev:world` running.
// BASE and WORLD_BROWSER can point somewhere else.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';

const base = process.env.BASE ?? 'http://localhost:4321', ids = [...readFileSync('world/worlds/index.ts', 'utf8').matchAll(/id: '(\w+)'/g)].map((m) => m[1]), out = {};
const browser = await chromium.launch({ channel: process.env.WORLD_BROWSER ?? 'msedge', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--mute-audio'] });
const visit = async (id) => {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } }), seen = new Set(); page.on('request', (r) => { const u = new URL(r.url()); if (/^\/world\/(m|t|sky|still|img|far)\/.*\.(glb|webp|png|jpg)$/.test(u.pathname)) seen.add(u.pathname); });
  // without the early start, so only what the world itself asks for is seen
  await page.route('**/needs.json*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export default {}' }));
  await page.goto(`${base}/?q=high&go=1&at=${id}`); await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 40000 }); await page.close(); out[id] = [...seen].sort();
};
for (let i = 0; i < ids.length; i += 2) await Promise.all(ids.slice(i, i + 2).map(visit));
await browser.close(); writeFileSync('world/needs.json', JSON.stringify(Object.fromEntries(ids.map((i) => [i, out[i]])), null, 1) + '\n'); console.log(ids.map((i) => `${i} ${out[i].length}`).join(', '));
