// Takes the pictures of the worlds shown inside the portals and on the map. Start
// `npm run dev:world` first, then: node world/tools/stills.mjs [world ...]
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const VIEWS = { station: [0, .1], library: [0, .45], sea: [0, 1], colombo: [0, .12], ice: [0, .1], gallery: [0, 1], signal: [0, .75] };
const base = process.env.BASE ?? 'http://localhost:4321', out = 'public/world/still', ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(VIEWS);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--hide-scrollbars'] });
const take = async (id) => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1000 } }), [shot, u] = VIEWS[id];
  await page.goto(`${base}/?q=high&at=${id}&go`); await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 90000 });
  await page.addStyleTag({ content: '#hud{display:none!important}' });
  await page.evaluate(([shot, u]) => { const g = window.__g, s = g.w.shots[shot], end = s.look2 ?? s.look, at = (a, b) => a.map((v, i) => v + (b[i] - v) * u); g.w.shots = [{ from: at(s.from, s.to), to: at(s.from, s.to), look: at(s.look, end) }]; g.shotI = 0; g.shotT = 0; g.shotDur = 999; g.mode = 'shot'; g.player.actor.root.visible = false; }, [shot, u]);
  await page.waitForTimeout(2500); const png = await page.screenshot(); await page.close();
  await sharp(png).resize(512, 512, { fit: 'cover' }).webp({ quality: 74 }).toFile(`${out}/${id}.webp`);
  if (id === 'station') { await sharp(png).resize(1600).webp({ quality: 70 }).toFile(`${out}/start.webp`); await sharp(png).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 84, mozjpeg: true }).toFile('public/world/og.jpg'); }
  console.log(id);
};
for (let i = 0; i < ids.length; i += 3) await Promise.all(ids.slice(i, i + 3).map(take));
await browser.close();
