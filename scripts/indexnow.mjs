#!/usr/bin/env node
/**
 * Notify IndexNow search engines (Bing, Yandex, Seznam, Naver and others)
 * about pages on the live site. Run after a production deploy:
 *
 *   npm run indexnow                       all URLs in the live sitemap
 *   npm run indexnow -- --since=2027-01-10 only URLs with lastmod on/after a date
 *   npm run indexnow -- --dry-run          list what would be sent
 *
 * Needs INDEXNOW_KEY (in .env or the shell); SITE_URL defaults to the production domain. The same key must be
 * set in Cloudflare so the build publishes /<key>.txt for verification.
 * Reads the deployed sitemap rather than dist/, so only live pages are sent.
 */
import { isValidIndexNowKey } from '../src/lib/robots.mjs';
import { PRODUCTION_URL } from '../src/config/indexing.mjs';

const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key, value = 'true'] = arg.replace(/^--/, '').split('=');
    return [key, value];
  }),
);
const dryRun = args.has('dry-run');
const since = args.get('since') ? new Date(args.get('since')) : null;
const siteUrl = (process.env.SITE_URL || PRODUCTION_URL).replace(/\/$/, '');
const key = process.env.INDEXNOW_KEY;

const fail = (message) => {
  console.error(`IndexNow: ${message}`);
  process.exit(1);
};

if (!/^https:\/\//.test(siteUrl)) fail('SITE_URL must be the live https:// address.');
if (!isValidIndexNowKey(key)) fail('INDEXNOW_KEY is missing or invalid (8–128 letters, numbers or dashes).');
if (since && Number.isNaN(since.getTime())) fail('--since must be a date such as 2027-01-10.');

const keyLocation = `${siteUrl}/${key}.txt`;
const keyResponse = await fetch(keyLocation);
if (!keyResponse.ok || (await keyResponse.text()).trim() !== key) {
  fail(`${keyLocation} does not serve the key. Set INDEXNOW_KEY in Cloudflare and redeploy first.`);
}

const sitemapResponse = await fetch(`${siteUrl}/sitemap.xml`);
if (!sitemapResponse.ok) fail(`could not fetch ${siteUrl}/sitemap.xml (${sitemapResponse.status}).`);
const sitemap = await sitemapResponse.text();
const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
  loc: m[1].match(/<loc>([^<]+)<\/loc>/)?.[1],
  lastmod: m[1].match(/<lastmod>([^<]+)<\/lastmod>/)?.[1],
}));
const urlList = entries
  .filter((e) => e.loc && (!since || (e.lastmod && new Date(e.lastmod) >= since)))
  .map((e) => e.loc);

if (!urlList.length) {
  console.log('IndexNow: no URLs to submit.');
  process.exit(0);
}
console.log(`IndexNow: ${urlList.length} URL(s)${dryRun ? ' (dry run)' : ''}`);
urlList.forEach((url) => console.log(`  ${url}`));
if (dryRun) process.exit(0);

const response = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(siteUrl).host, key, keyLocation, urlList }),
});
const meaning = {
  200: 'accepted',
  202: 'received; key validation pending',
  400: 'bad request',
  403: 'key not valid for this host',
  422: 'URLs do not belong to this host',
  429: 'too many requests — try again later',
};
console.log(`IndexNow: ${response.status} ${meaning[response.status] ?? response.statusText}`);
if (response.status >= 400) process.exit(1);
