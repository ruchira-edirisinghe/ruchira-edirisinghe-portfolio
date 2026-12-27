#!/usr/bin/env node
/**
 * Makes the built site work from a folder instead of the root of a domain.
 *
 * With NEXT_PUBLIC_BASE_PATH set (GitHub Pages serves this repo from
 * /<repo>/), Next prefixes its own code and <Link>s, but not the files named
 * in the markup, styles and data. This adds the folder to those. The 3D world
 * has no router, so there the links to pages get it too. Without the variable
 * nothing is touched. Runs before csp-hashes.mjs, which pins the final code.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
if (!base) process.exit(0);
if (!/^(\/[\w.-]+)+$/.test(base)) { console.error(`base-path: "${base}" should look like /folder`); process.exit(1); }

const OUT = fileURLToPath(new URL('../out/', import.meta.url));
const FILES = '(?:Images|audio|docs|lottie|models|world)/|ruchira-edirisinghe\\.vcf';
const PAGES = '(?:home|about|experience|projects|contact|links|coming-soon)/';
// A path starts right after a quote, a bracket or a comma (srcset, image-set).
const START = '(?<=["\'`(]|&quot;|&#x27;|,\\s?)/';
const files = new RegExp(`${START}(?=${FILES})`, 'g');
const filesAndPages = new RegExp(`${START}(?=${FILES}|${PAGES})`, 'g');

let changed = 0, paths = 0;
for (const e of await readdir(OUT, { withFileTypes: true, recursive: true })) {
  if (!e.isFile() || !/\.(html|js|css|json|txt|svg|webmanifest)$/.test(e.name)) continue;
  const file = path.join(e.parentPath, e.name), rel = path.relative(OUT, file).replaceAll('\\', '/');
  const before = await readFile(file, 'utf8');
  const world = rel === 'index.html' || rel === 'world/data.json' || rel.startsWith('world/code/');
  const after = before.replace(world ? filesAndPages : files, () => { paths++; return `${base}/`; });
  if (after !== before) { await writeFile(file, after); changed++; }
}
console.log(`base-path: ${paths} paths in ${changed} files moved under ${base}/`);
