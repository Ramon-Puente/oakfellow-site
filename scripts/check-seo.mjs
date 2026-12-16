#!/usr/bin/env node
/**
 * Post-build SEO check over dist/. Runs after every build and fails it on
 * errors: missing or duplicate titles and descriptions, wrong canonicals,
 * missing H1s or alt text, invalid or misleading structured data, sitemap
 * entries that are noindex or missing, and indexable pages nothing links to.
 *
 * The sitemap defines which pages are indexable, so preview builds check the
 * same set production will publish.
 */
import { readFile, readdir, stat } from 'node:fs/promises';
import { parse as parseYaml } from 'yaml';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOINDEX_PATHS } from '../src/config/indexing.mjs';
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  checkPage,
  checkStructuredData,
  offBrandTerms,
  parsePage,
  priceLeaks,
} from './lib/seo-check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const production = process.env.SITE_ENV === 'production';

async function htmlFiles(dir) {
  const out = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) out.push(...(await htmlFiles(full)));
    else if (item.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const exists = (p) =>
  stat(p).then(
    () => true,
    () => false,
  );

/** Formatted ranges of every service price that is not public, e.g. "$500–$1,500". */
async function hiddenPriceRanges() {
  const { showPricing } = JSON.parse(
    await readFile(path.join(root, 'src/data/settings/pricing.json'), 'utf8'),
  );
  const dir = path.join(root, 'src/content/services');
  const usd = (n) => `$${Number(n).toLocaleString('en-US')}`;
  const hidden = new Set();
  const published = new Set();
  for (const name of await readdir(dir)) {
    if (!/\.mdx?$/.test(name) || name.startsWith('_')) continue;
    const raw = await readFile(path.join(dir, name), 'utf8');
    const pricing = parseYaml(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '')?.pricing;
    if (!pricing?.from || !pricing?.to) continue;
    const range = pricing.from === pricing.to ? usd(pricing.from) : `${usd(pricing.from)}–${usd(pricing.to)}`;
    (showPricing && pricing.public ? published : hidden).add(range);
  }
  // A range shared with a published service cannot be told apart in the output.
  return [...hidden].filter((range) => !published.has(range));
}
const hiddenRanges = await hiddenPriceRanges();

const errors = [];
const warnings = [];
const report = (list, where, messages) => messages.forEach((m) => list.push(`${where}: ${m}`));

// 1. Every built page.
const pages = new Map();
for (const file of await htmlFiles(dist)) {
  const rel = path.relative(dist, file).split(path.sep).join('/');
  const pagePath = rel === 'index.html' ? '/' : `/${rel.replace(/index\.html$/, '')}`;
  const page = parsePage(await readFile(file, 'utf8'));
  pages.set(pagePath, page);
  const isSpecial = NOINDEX_PATHS.some((p) => pagePath.startsWith(p)) || pagePath === '/404.html';
  const onPage = checkPage(page, { path: pagePath, checkCanonical: !isSpecial });
  const data = checkStructuredData(page);
  report(errors, pagePath, [...onPage.errors, ...data.errors]);
  const terms = offBrandTerms(page.text);
  if (terms.length) report(errors, pagePath, [`off-brand wording: ${terms.join(', ')}`]);
  // The brand guide demonstrates the price component with sample figures.
  if (!pagePath.startsWith('/brand/')) report(errors, pagePath, priceLeaks(page, hiddenRanges));
  report(warnings, pagePath, [...onPage.warnings, ...data.warnings]);
}

// 2. Sitemap: the list of indexable pages.
const sitemapFile = path.join(dist, 'sitemap.xml');
const sitemap = (await exists(sitemapFile)) ? await readFile(sitemapFile, 'utf8') : '';
if (!sitemap) errors.push('sitemap.xml was not generated');
const indexable = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

for (const loc of indexable) {
  const page = pages.get(loc);
  if (!page) {
    errors.push(`sitemap lists ${loc}, which was not built`);
    continue;
  }
  if (NOINDEX_PATHS.some((p) => loc.startsWith(p))) errors.push(`sitemap lists noindex path ${loc}`);
  if (production && page.robots.includes('noindex')) errors.push(`${loc}: in the sitemap but marked noindex`);
  const title = page.titles[0] ?? '';
  if (title.length > TITLE_MAX)
    warnings.push(`${loc}: title is ${title.length} characters (aim for ≤${TITLE_MAX})`);
  const length = page.description?.length ?? 0;
  if (length && (length < DESCRIPTION_MIN || length > DESCRIPTION_MAX)) {
    warnings.push(
      `${loc}: description is ${length} characters (aim for ${DESCRIPTION_MIN}–${DESCRIPTION_MAX})`,
    );
  }
}

// 3. Indexable pages must have unique titles and descriptions.
for (const field of ['title', 'description']) {
  const seen = new Map();
  for (const loc of indexable) {
    const page = pages.get(loc);
    const value = field === 'title' ? page?.titles[0] : page?.description;
    if (!value) continue;
    if (seen.has(value)) errors.push(`${loc}: duplicate ${field} — also used by ${seen.get(value)}`);
    else seen.set(value, loc);
  }
}

// 4. Every indexable page needs at least one crawlable link from another page.
const inbound = new Map(indexable.map((loc) => [loc, 0]));
for (const [from, page] of pages) {
  for (const href of new Set(page.links)) {
    if (href !== from && inbound.has(href)) inbound.set(href, inbound.get(href) + 1);
  }
}
for (const [loc, count] of inbound) {
  if (loc !== '/' && count === 0) errors.push(`${loc}: indexable but no other page links to it (orphan)`);
}

// 5. robots.txt must exist; in production it must point at the sitemap.
const robotsFile = path.join(dist, 'robots.txt');
const robots = (await exists(robotsFile)) ? await readFile(robotsFile, 'utf8') : '';
if (!robots) errors.push('robots.txt was not generated');
if (production && !/^Sitemap: https:\/\/\S+\/sitemap\.xml$/m.test(robots)) {
  errors.push('robots.txt does not reference the sitemap');
}

console.log(`SEO check: ${pages.size} pages, ${indexable.length} in the sitemap.`);
if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  warnings.forEach((w) => console.log(`  ! ${w}`));
}
if (errors.length) {
  console.log(`\nErrors (${errors.length}):`);
  errors.forEach((e) => console.log(`  ✖ ${e}`));
  process.exit(1);
}
console.log(warnings.length ? '\nNo blocking SEO errors.' : 'All SEO checks passed.');
