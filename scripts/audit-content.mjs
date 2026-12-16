#!/usr/bin/env node
/**
 * Content audit. Runs before every build (`npm run build`) and blocks the
 * build on errors. Warnings are printed but do not fail the build.
 *
 * SITE_ENV=production upgrades launch-readiness warnings to errors.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { auditContent } from './lib/content-audit.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'src/content');

// Folder name → collection key in src/content.config.ts.
const FOLDERS = {
  services: 'services',
  industries: 'industries',
  locations: 'locations',
  'local-services': 'localServices',
  articles: 'articles',
  resources: 'resources',
  tools: 'tools',
  'case-studies': 'caseStudies',
  team: 'team',
  testimonials: 'testimonials',
};

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: raw };
  return { data: parseYaml(match[1]) ?? {}, body: match[2] };
}

async function walk(dir) {
  const out = [];
  let items = [];
  try {
    items = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const item of items) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) out.push(...(await walk(full)));
    else if (/\.(md|mdx)$/.test(item.name) && !item.name.startsWith('_')) out.push(full);
  }
  return out;
}

const entries = [];
for (const [folder, collection] of Object.entries(FOLDERS)) {
  for (const file of await walk(path.join(contentDir, folder))) {
    const { data, body } = parseFrontmatter(await readFile(file, 'utf8'));
    const id = path.relative(path.join(contentDir, folder), file).replace(/\.(md|mdx)$/, '');
    entries.push({
      collection,
      id,
      file: path.relative(root, file),
      data: { status: 'draft', ...data },
      body,
    });
  }
}

// Fixed pages take part in the duplicate title / description / keyword checks.
const seoFile = 'src/data/settings/seo.json';
const seoSettings = JSON.parse(await readFile(path.join(root, seoFile), 'utf8'));
for (const [key, seo] of Object.entries(seoSettings.pages ?? {})) {
  entries.push({
    collection: 'pages',
    id: key,
    file: `${seoFile} (${key})`,
    data: { status: 'published', title: seo.title, seo },
    body: '',
  });
}

const business = JSON.parse(await readFile(path.join(root, 'src/data/settings/business.json'), 'utf8'));
const production = process.env.SITE_ENV === 'production';
const { issues, publishedCount, draftCount } = auditContent(entries, { settings: { business }, production });

const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
const print = (i) => console.log(`  ${i.level === 'error' ? '✖' : '!'} ${i.file}: ${i.message}`);

console.log(
  `Content audit (${production ? 'production' : 'non-production'}): ${publishedCount} published, ${draftCount} draft/review`,
);
if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  warnings.forEach(print);
}
if (errors.length) {
  console.log(`\nErrors (${errors.length}) — fix these before publishing:`);
  errors.forEach(print);
  process.exit(1);
}
console.log(errors.length || warnings.length ? '\nNo blocking errors.' : 'All checks passed.');
