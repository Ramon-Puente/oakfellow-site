import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_TRAINING_AGENTS,
  TRAINING_PREFERENCE_TOKEN,
  buildRobotsTxt,
  isValidIndexNowKey,
} from '../src/lib/robots.mjs';
import {
  checkPage,
  checkStructuredData,
  decodeEntities,
  offBrandTerms,
  parsePage,
  priceLeaks,
} from '../scripts/lib/seo-check.mjs';

const sitemapUrl = 'https://oakfellowco.com/sitemap.xml';
const robots = (overrides) =>
  buildRobotsTxt({
    indexable: true,
    allowSearch: true,
    allowTraining: true,
    sitemapUrl,
    disallow: ['/api/'],
    ...overrides,
  });

test('robots: preview builds block everything and advertise no sitemap', () => {
  const txt = robots({ indexable: false });
  assert.match(txt, /User-agent: \*\nDisallow: \/\n/);
  assert.doesNotMatch(txt, /Sitemap:/);
});

test('robots: production allows search, lists the sitemap and keeps /api/ out', () => {
  const txt = robots();
  assert.match(
    txt,
    /User-agent: \*\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\nAllow: \/\nDisallow: \/api\//,
  );
  assert.match(txt, new RegExp(`User-agent: ${TRAINING_PREFERENCE_TOKEN}\\nAllow: /`));
  assert.match(txt, /^Sitemap: https:\/\/oakfellowco\.com\/sitemap\.xml$/m);
  for (const agent of AI_TRAINING_AGENTS) assert.doesNotMatch(txt, new RegExp(`User-agent: ${agent}\\b`));
});

test('robots: opting out of training blocks only training crawlers', () => {
  const txt = robots({ allowTraining: false });
  assert.match(txt, /ai-train=no/);
  for (const agent of AI_TRAINING_AGENTS) assert.match(txt, new RegExp(`User-agent: ${agent}\\n`));
  assert.match(txt, new RegExp(`User-agent: ${TRAINING_PREFERENCE_TOKEN}\\nDisallow: /`));
  for (const searchBot of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot']) {
    assert.doesNotMatch(txt, new RegExp(searchBot), `${searchBot} must never be blocked`);
  }
});

test('robots: turning search off blocks all crawlers', () => {
  assert.match(robots({ allowSearch: false }), /User-agent: \*\nDisallow: \/\n/);
});

test('IndexNow key format', () => {
  assert.ok(isValidIndexNowKey('a1b2c3d4e5f6'));
  assert.ok(!isValidIndexNowKey('short'));
  assert.ok(!isValidIndexNowKey('has spaces in it'));
  assert.ok(!isValidIndexNowKey(undefined));
});

const html = ({ head = '', body = '', jsonLd = [] } = {}) =>
  `<!doctype html><html lang="en"><head><title>Pricing | Oakfellow</title>
<meta name="description" content="Typical prices.">
<link rel="canonical" href="https://oakfellowco.com/pricing/">
<meta property="og:image" content="https://oakfellowco.com/og/default.png">${head}
${jsonLd.map((d) => `<script type="application/ld+json">${JSON.stringify(d)}</script>`).join('')}
</head><body>${body}</body></html>`;

const webPage = { '@type': 'WebPage', url: 'https://oakfellowco.com/pricing/' };
const ld = (...nodes) => ({ '@context': 'https://schema.org', '@graph': [webPage, ...nodes] });
const faq = (question, answer) => ({
  '@type': 'FAQPage',
  mainEntity: [{ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } }],
});

test('seo check: a well-formed page passes', () => {
  const page = parsePage(
    html({
      body: '<h1>Pricing</h1><h2>Questions</h2><h3>Are quotes free?</h3><p>Yes, they&#39;re free.</p>',
      jsonLd: [ld(faq('Are quotes free?', "Yes, they're free."))],
    }),
  );
  assert.deepEqual(checkPage(page, { path: '/pricing/' }).errors, []);
  assert.deepEqual(checkStructuredData(page).errors, []);
});

test('seo check: FAQ markup must match visible text', () => {
  const page = parsePage(
    html({ body: '<h1>Pricing</h1><p>Yes.</p>', jsonLd: [ld(faq('Are quotes free?', 'Yes, always.'))] }),
  );
  const { errors } = checkStructuredData(page);
  assert.ok(errors.some((e) => e.includes('question not visible')));
  assert.ok(errors.some((e) => e.includes('answer not visible')));
});

test('seo check: ratings and reviews are rejected', () => {
  const page = parsePage(
    html({
      body: '<h1>x</h1>',
      jsonLd: [ld({ '@type': 'Organization', aggregateRating: { ratingValue: 5 } })],
    }),
  );
  assert.ok(checkStructuredData(page).errors.some((e) => e.includes('aggregateRating')));
});

test('seo check: service prices in markup must appear on the page', () => {
  const service = {
    '@type': 'Service',
    name: 'QuickBooks cleanup',
    provider: { '@id': '#org' },
    offers: { priceSpecification: { minPrice: 500, maxPrice: 1500 } },
  };
  const shown = parsePage(html({ body: '<h1>x</h1><p>$500–$1,500</p>', jsonLd: [ld(service)] }));
  assert.deepEqual(checkStructuredData(shown).errors, []);
  const hidden = parsePage(html({ body: '<h1>x</h1><p>$500</p>', jsonLd: [ld(service)] }));
  assert.ok(checkStructuredData(hidden).errors.some((e) => e.includes('$1,500')));
});

test('seo check: hidden prices must not appear in text or structured data', () => {
  const service = { '@type': 'Service', offers: { priceSpecification: { minPrice: 500, maxPrice: 1500 } } };
  const leaked = parsePage(html({ body: '<h1>x</h1><p>From $500–$1,500</p>', jsonLd: [ld(service)] }));
  const leaks = priceLeaks(leaked, ['$500–$1,500']);
  assert.ok(leaks.some((l) => l.includes('visible')));
  assert.ok(leaks.some((l) => l.includes('structured data')));
  const budget = parsePage(html({ body: '<h1>x</h1><option>$500–$1,000</option>' }));
  assert.deepEqual(priceLeaks(budget, ['$500–$1,500']), []);
});

test('seo check: price-led wording is flagged', () => {
  assert.deepEqual(offBrandTerms('An affordable, low-cost and Budget-Friendly option. Cheaper too.'), [
    'affordable',
    'low-cost',
    'budget-friendly',
    'cheaper',
  ]);
  assert.deepEqual(
    offBrandTerms('A fixed fee agreed before work begins. Cost centres and discount analysis.'),
    [],
  );
});

test('seo check: on-page basics', () => {
  const page = parsePage(html({ body: '<h1>a</h1><h1>b</h1><img src="/x.png">' }));
  const { errors } = checkPage(page, { path: '/other/' });
  assert.ok(errors.some((e) => e.includes('one <h1>, found 2')));
  assert.ok(errors.some((e) => e.includes('without an alt')));
  assert.ok(errors.some((e) => e.includes('canonical points to /pricing/')));
});

test('seo check: inline SVG titles are not page titles', () => {
  const page = parsePage(html({ body: '<h1>x</h1><svg><title>Logo</title></svg>' }));
  assert.equal(page.titles.length, 1);
});

test('decodeEntities handles named and numeric entities', () => {
  assert.equal(decodeEntities('A &amp; B &#39;c&#x27; &quot;d&quot;'), `A & B 'c' "d"`);
});
