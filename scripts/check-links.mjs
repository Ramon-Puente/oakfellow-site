#!/usr/bin/env node
/**
 * Verifies that every root-relative link and asset reference in the built
 * site (dist/) resolves to a real file. Links marked data-planned (navigation
 * to pages not built yet, non-production only) are skipped.
 */
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

async function htmlFiles(dir) {
  const out = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) out.push(...(await htmlFiles(full)));
    else if (item.name.endsWith('.html')) out.push(full);
  }
  return out;
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function resolves(url) {
  const clean = decodeURI(url.split(/[?#]/)[0]);
  if (clean === '' || clean === '/') return exists(path.join(dist, 'index.html'));
  const target = path.join(dist, clean);
  if (clean.endsWith('/')) return exists(path.join(target, 'index.html'));
  return (await exists(target)) && (await stat(target)).isFile();
}

const broken = [];
const missingSlash = [];
let checked = 0;

for (const file of await htmlFiles(dist)) {
  const html = await readFile(file, 'utf8');
  const page = '/' + path.relative(dist, file).replace(/index\.html$/, '');
  const tags = html.match(/<(a|link|img|script|source)\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    if (/\sdata-planned\b/.test(tag)) continue;
    const refs = [...tag.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    const srcset = tag.match(/\ssrcset="([^"]+)"/)?.[1];
    if (srcset) refs.push(...srcset.split(',').map((s) => s.trim().split(/\s+/)[0]));
    for (const ref of refs) {
      if (!ref.startsWith('/') || ref.startsWith('//')) continue;
      checked++;
      if (!(await resolves(ref))) broken.push({ page, ref });
      const pathname = ref.split(/[?#]/)[0];
      if (/^<a\b/i.test(tag) && !pathname.endsWith('/') && !path.extname(pathname)) {
        missingSlash.push({ page, ref });
      }
    }
  }
}

console.log(`Link check: ${checked} internal references checked.`);
if (missingSlash.length) {
  console.log(`\nLinks without a trailing slash (cause redirects):`);
  missingSlash.forEach(({ page, ref }) => console.log(`  ${page} → ${ref}`));
}
if (broken.length) {
  console.log(`\nBroken internal references (${broken.length}):`);
  broken.forEach(({ page, ref }) => console.log(`  ${page} → ${ref}`));
  process.exit(1);
}
if (missingSlash.length) process.exit(1);
console.log('All internal links resolve.');
