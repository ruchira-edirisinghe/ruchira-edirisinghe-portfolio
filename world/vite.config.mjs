import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { jsonLd } from '../lib/jsonld';
import { startGraph } from '../lib/person';
import { PAGES } from '../lib/site';

const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://ruchiraedirisinghe.com').replace(/\/+$/, '');
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

// Every model and data file carries a mark of its contents in its address, so a
// browser never pairs one it kept from an earlier visit with newer code.
const files = resolve(import.meta.dirname, '../public/world');
const marks = Object.fromEntries(readdirSync(files, { recursive: true }).filter((f) => /\.(glb|json|bin)$/.test(f)).map((f) => [f.replaceAll('\\', '/'), createHash('sha1').update(readFileSync(resolve(files, f))).digest('hex').slice(0, 6)]));

// The code the first screen needs is asked for with the page itself, instead of
// one step after another once each piece has been read.
const first = { name: 'first-code', transformIndexHtml: { order: 'post', handler(html, { bundle }) {
  if (!bundle) return html; const all = new Set(), take = (f) => { if (all.has(f) || !bundle[f]) return; all.add(f); (bundle[f].imports ?? []).forEach(take); };
  for (const c of Object.values(bundle)) if (c.type === 'chunk' && /world[\\/](engine[\\/]game|ui|worlds[\\/]station)\.ts$/.test(c.facadeModuleId ?? '')) take(c.fileName);
  return [...all].filter((f) => !html.includes(f)).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `${basePath}/${f}` }, injectTo: 'head' }));
} } };

// The 3D world is one page, kept apart from the website: it is built after the
// website and placed at the root of out/. While developing, everything that is
// not the 3D page comes from the website's own dev server.
export default defineConfig({
  root: import.meta.dirname,
  base: `${basePath}/`,
  define: { 'process.env.NEXT_PUBLIC_BASE_PATH': JSON.stringify(basePath), __MARKS__: JSON.stringify(marks) },
  publicDir: '../public',
  resolve: { alias: { '@': resolve(import.meta.dirname, '..') } },
  build: { outDir: '../out', emptyOutDir: false, copyPublicDir: false, assetsDir: 'world/code', chunkSizeWarningLimit: 900, target: 'es2022' },
  server: { port: 4321, strictPort: true, fs: { allow: ['..'] }, proxy: { '^/(home|about|experience|projects|contact|links|coming-soon|errors|_next)(/|$)': 'http://localhost:3000' } },
  plugins: [first, { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE%', site).replace('%YEAR%', new Date().getFullYear()).replace('%PERSON%', () => jsonLd(startGraph)).replace('%PAGES%', () => PAGES.filter((p) => p.route.split('/').length < 4 && p.route !== '/contact/').map((p) => `<a href="${basePath}${p.route}">${p.name}</a>`).join('')).replace('%CONTACT%', `${basePath}/contact/`) }],
});
