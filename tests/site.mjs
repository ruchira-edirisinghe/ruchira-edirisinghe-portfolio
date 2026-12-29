// Checks the built site: run `npm run build` first, then `npm test`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = 'out', bad = [], walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const pages = walk(root).filter((f) => f.endsWith('.html') && !/google\w+\.html$/.test(f)), home = join(root, 'index.html');
const say = (p, m) => bad.push(`${p.slice(root.length).replace(/\\/g, '/')}: ${m}`);
// built for a folder (NEXT_PUBLIC_BASE_PATH), every path has to start with it
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
const text = (u) => u.replace(/&amp;/g, '&'), file = (u) => { if (!u.startsWith(base + '/')) return join(root, 'outside the folder'); u = u.slice(base.length); const p = join(root, decodeURIComponent(u)); return u.endsWith('/') ? join(p, 'index.html') : p; };

for (const p of pages) {
  const h = readFileSync(p, 'utf8');
  if (!/<title>[^<]+/.test(h)) say(p, 'no title');
  if (!/http-equiv="Content-Security-Policy"/.test(h)) say(p, 'its scripts are not pinned');
  const urls = [...h.matchAll(/\s(?:href|src)="(\/[^"/][^"]*|\/)"/g)].map((m) => text(m[1]));
  for (const u of new Set(urls)) { const path = u.split(/[?#]/)[0]; if (!existsSync(file(path))) say(p, `dead link ${u}`); }
  if (p === home) { if (!h.includes('id="gate"') || !h.includes(`href="${base}/home/"`)) say(p, 'the start screen is missing'); }
  else { if (/world\/code\//.test(h)) say(p, 'loads the 3D world'); if (new RegExp(`<a [^>]*href="${base}/"`).test(h)) say(p, 'a home link leads to the 3D world instead of /home/'); }
}
for (const f of ['home/index.html', '404.html', 'sitemap.xml', 'robots.txt', 'favicon.ico', '_headers', 'world/data.json', 'world/letters.json', 'world/og.jpg']) if (!existsSync(join(root, f))) bad.push(`${f} is missing`);
const map = readFileSync(join(root, 'sitemap.xml'), 'utf8'); for (const [, u] of map.matchAll(/<loc>https?:\/\/[^/]+([^<]*)/g)) if (!existsSync(file(u))) bad.push(`the sitemap lists ${u}`);
// what search engines read
const titles = new Map(), at = (p) => p.slice(root.length).replace(/\\/g, '/').replace(/index\.html$/, '');
for (const p of pages) { const h = readFileSync(p, 'utf8'); if (/name="robots" content="[^"]*noindex/.test(h) || /404|errors|^\/_/.test(at(p))) continue; const t = h.match(/<title>([^<]+)/)?.[1], c = h.match(/rel="canonical" href="https?:\/\/[^/"]+([^"]*)"/)?.[1]; if (titles.has(t)) say(p, `has the same title as ${titles.get(t)}`); titles.set(t, at(p)); if (c !== base + at(p)) say(p, `its canonical address is ${c}`); if (!/name="description" content="[^"]{50,}/.test(h)) say(p, 'no description'); for (const [, j] of h.matchAll(/<script type="application\/ld\+json">([^<]*)/g)) try { JSON.parse(j); } catch { say(p, 'its structured data does not parse'); } }
for (const [, u] of map.matchAll(/<loc>([^<]+)<\/loc>(?!\s*<lastmod>\d{4}-\d\d-\d\d<\/lastmod>)/g)) bad.push(`the sitemap has no date for ${u}`);
if (!/\/home\/<\/loc>/.test(map)) bad.push('the sitemap has no /home/');

// everything the 3D world points at
const data = readFileSync('public/world/data.json', 'utf8'), refs = new Set([...data.matchAll(/"(\/[^"\s]+)"/g)].map((m) => m[1]));
const src = walk('world').filter((f) => f.endsWith('.ts')).map((f) => readFileSync(f, 'utf8')).join('\n');
for (const [, u] of src.matchAll(/href: '(\/[^']*)'/g)) refs.add(u); for (const [, u] of src.matchAll(/["'(](\/(?:Images|docs|world\/(?:img|fonts))\/[^"')]+)/g)) refs.add(u);
for (const u of refs) if (!existsSync(file(base + u.split('#')[0]))) bad.push(`the 3D world points at ${u}`);
for (const re of [/w\.put\('(\w+)'/g, /model: '(\w+)'/g, /spawnModel\('(\w+)'/g]) for (const [, m] of src.matchAll(re)) if (![`${m}.glb`, `p/${m}.glb`].some((f) => existsSync(`public/world/m/${f}`))) bad.push(`missing model ${m}`);
for (const [, t] of src.matchAll(/(?:pbr|surface)\('(\w+)'/g)) if (!existsSync(`public/world/t/${t}_d.webp`)) bad.push(`missing texture ${t}`);
console.log(`${pages.length} pages checked, 3D world ${(walk(join(root, 'world')).reduce((a, f) => a + statSync(f).size, 0) / 1048576).toFixed(1)} MB in all`);
if (bad.length) { console.error([...new Set(bad)].slice(0, 60).join('\n') + `\n${bad.length} problems`); process.exit(1); } console.log('All good');
