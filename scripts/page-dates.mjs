#!/usr/bin/env node
/**
 * Gives every page in the sitemap the day its content last changed.
 *
 * The site is rebuilt twice a day for the GitHub numbers, so the day of the
 * build says nothing. This takes what a search engine reads on each built page
 * (title, description, words, links and pictures), without the GitHub panel,
 * and compares its fingerprint with the one in page-dates.json. Same
 * fingerprint, same date. A local build records what changed; commit the file
 * with the change. On Vercel nothing can be recorded, so a page that changed
 * without it takes the date of the commit being built, which stays the same
 * however often that commit is rebuilt.
 *
 *   node scripts/page-dates.mjs                part of the build
 *   node scripts/page-dates.mjs --print <out>  only list a build's fingerprints
 */
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), STORE = path.join(here, 'page-dates.json');
const print = process.argv[2] === '--print', OUT = print ? process.argv[3] : path.join(here, '../out');

/** Cuts the element that starts with `open`, up to its own closing tag. */
function without(html, open) {
  const from = html.search(open);
  if (from < 0) return html;
  const tag = html.slice(from).match(/^<(\w+)/)[1], ends = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g');
  ends.lastIndex = from;
  for (let depth = 0, m; (m = ends.exec(html)); ) if (!(depth += m[1] ? -1 : 1)) return html.slice(0, from) + html.slice(ends.lastIndex);
  throw new Error(`page-dates: <${tag}> is never closed`);
}

function fingerprint(html) {
  const head = [html.match(/<title>([^<]*)/)?.[1], html.match(/<meta name="description" content="([^"]*)/)?.[1]];
  let body = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html.match(/<body[\s\S]*<\/body>/)[0];
  body = without(body, /<\w+[^>]* class="gh-panel[ "]/).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, '');
  const seen = [...body.matchAll(/\s(?:alt|href|src)="([^"?]*)/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:'));
  const words = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(JSON.stringify([head, words, seen])).digest('hex').slice(0, 16);
}

const mapFile = path.join(OUT, 'sitemap.xml'), base = process.env.NEXT_PUBLIC_BASE_PATH || '';
let map = readFileSync(mapFile, 'utf8');
const route = (url) => { const p = new URL(url).pathname; return base && p.startsWith(base) ? p.slice(base.length) : p; };
const now = Object.fromEntries([...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => route(m[1])).map((r) => [r, fingerprint(readFileSync(path.join(OUT, r, 'index.html'), 'utf8'))]));
if (print) { console.log(JSON.stringify(now)); process.exit(0); }

const was = JSON.parse(readFileSync(STORE, 'utf8')), ci = !!(process.env.VERCEL || process.env.CI);
const changed = Object.keys(now).filter((r) => was[r]?.is !== now[r]);
const day = changed.length ? (ci ? execSync('git log -1 --format=%cs', { cwd: here, encoding: 'utf8' }).trim() : new Date().toISOString().slice(0, 10)) : '';
const dates = Object.fromEntries(Object.keys(now).map((r) => [r, changed.includes(r) ? { on: day, is: now[r] } : was[r]]));

map = map.replace(/<loc>([^<]+)<\/loc>/g, (all, url) => `${all}\n<lastmod>${dates[route(url)].on}</lastmod>`);
writeFileSync(mapFile, map);
if (!ci) writeFileSync(STORE, `{\n${Object.entries(dates).map(([r, d]) => `  ${JSON.stringify(r)}: ${JSON.stringify(d)}`).join(',\n')}\n}\n`);
console.log(`page-dates: ${changed.length ? `${changed.length} changed (${day}): ${changed.slice(0, 8).join(' ')}` : 'nothing changed'}`);
