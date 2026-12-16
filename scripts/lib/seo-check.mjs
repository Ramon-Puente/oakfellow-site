/**
 * Checks over built HTML. Pure functions so they can be unit tested; the
 * runner (scripts/check-seo.mjs) feeds them pages from dist/.
 */

export const TITLE_MAX = 60;
export const DESCRIPTION_MIN = 70;
export const DESCRIPTION_MAX = 160;

/** Properties that would assert reviews or ratings; the site has none to report. */
const FORBIDDEN_KEYS = ['aggregateRating', 'review', 'reviews'];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return String.fromCodePoint(n);
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

const squash = (text) => text.replace(/\s+/g, ' ').trim();

/** Visible text of the page body, without scripts, styles or tags. */
export function visibleText(html) {
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  return squash(
    decodeEntities(
      body
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' '),
    ),
  );
}

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'));
  return m ? decodeEntities(m[1]) : undefined;
};

function metaContent(html, key, value) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (attr(tag, key) === value) return attr(tag, 'content');
  }
  return undefined;
}

/** Extracts the SEO-relevant facts from one HTML document. */
export function parsePage(html) {
  // Head only: inline SVGs carry their own <title> elements.
  const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  const titles = [...head.matchAll(/<title>([\s\S]*?)<\/title>/gi)].map((m) => squash(decodeEntities(m[1])));
  const canonicalTag = (html.match(/<link\b[^>]*>/gi) ?? []).find((t) => attr(t, 'rel') === 'canonical');
  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) => m[1],
  );
  const headings = [...html.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
  const imagesWithoutAlt = (html.match(/<img\b[^>]*>/gi) ?? []).filter((t) => !/\salt="/i.test(t)).length;
  const links = (html.match(/<a\b[^>]*>/gi) ?? [])
    .filter((t) => !/\sdata-planned\b/i.test(t))
    .map((t) => attr(t, 'href'))
    .filter((href) => href && href.startsWith('/') && !href.startsWith('//'))
    .map((href) => href.split(/[?#]/)[0]);
  return {
    titles,
    description: metaContent(html, 'name', 'description'),
    robots: metaContent(html, 'name', 'robots') ?? '',
    canonical: canonicalTag ? attr(canonicalTag, 'href') : undefined,
    ogImage: metaContent(html, 'property', 'og:image'),
    lang: html.match(/<html\b[^>]*\slang="([^"]+)"/i)?.[1],
    h1Count: headings.filter((h) => h === 1).length,
    headings,
    imagesWithoutAlt,
    jsonLd,
    links,
    text: visibleText(html),
  };
}

function nodesOf(data) {
  const out = [];
  const walk = (value) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') {
      out.push(value);
      Object.values(value).forEach(walk);
    }
  };
  walk(data);
  return out;
}

const typesOf = (node) => [node['@type']].flat().filter(Boolean);
const PAGE_TYPES = ['WebPage', 'AboutPage', 'ContactPage', 'CollectionPage'];
const formatUsd = (n) => `$${Number(n).toLocaleString('en-US')}`;

/**
 * Structured-data checks: valid JSON, typed graph nodes, no review/rating
 * claims, and markup that matches what the visitor can actually read.
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkStructuredData(page) {
  const errors = [];
  const warnings = [];
  const nodes = [];
  for (const raw of page.jsonLd) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      errors.push(`invalid JSON-LD (${error.message})`);
      continue;
    }
    if (data['@context'] !== 'https://schema.org') errors.push('JSON-LD @context must be https://schema.org');
    for (const node of data['@graph'] ?? [data]) {
      if (!node['@type']) errors.push('JSON-LD graph node without @type');
    }
    nodes.push(...nodesOf(data));
  }

  for (const node of nodes) {
    for (const key of FORBIDDEN_KEYS) {
      if (key in node)
        errors.push(`structured data contains "${key}" — ratings and reviews must never be added`);
    }
    const types = typesOf(node);

    if (
      types.some((t) => PAGE_TYPES.includes(t)) &&
      node.url &&
      page.canonical &&
      node.url !== page.canonical
    ) {
      errors.push(`${types[0]} url ${node.url} does not match canonical ${page.canonical}`);
    }

    if (types.includes('FAQPage')) {
      const questions = node.mainEntity ?? [];
      if (!questions.length) errors.push('FAQPage has no questions');
      for (const q of questions) {
        if (!page.text.includes(squash(q.name ?? '')))
          errors.push(`FAQ question not visible on page: "${q.name}"`);
        const answer = squash(q.acceptedAnswer?.text ?? '');
        if (!page.text.includes(answer))
          errors.push(`FAQ answer not visible on page: "${answer.slice(0, 60)}…"`);
      }
    }

    if (types.includes('Service')) {
      if (!node.name || !node.provider) errors.push('Service needs name and provider');
      const spec = node.offers?.priceSpecification;
      if (spec) {
        for (const price of [spec.minPrice, spec.maxPrice]) {
          if (!page.text.includes(formatUsd(price))) {
            errors.push(
              `Service price ${formatUsd(price)} is in structured data but not visible on the page`,
            );
          }
        }
      }
    }

    if (types.includes('BreadcrumbList')) {
      (node.itemListElement ?? []).forEach((item, i) => {
        if (item.position !== i + 1) errors.push('BreadcrumbList positions must run 1, 2, 3…');
        if (!/^https?:\/\//.test(item.item ?? '')) errors.push('BreadcrumbList items need absolute URLs');
      });
    }
  }

  if (!nodes.some((n) => typesOf(n).some((t) => PAGE_TYPES.includes(t)))) {
    warnings.push('no WebPage node in structured data');
  }
  return { errors, warnings };
}

/** Price-led wording that contradicts the positioning (expertise and outcomes, not cost). */
export const OFF_BRAND_TERMS =
  /\b(affordable|cheap(?:er|est)?|budget[- ]friendly|low[- ]cost|inexpensive|bargain|cost[- ]effective|lowest prices?)\b/gi;

export function offBrandTerms(text) {
  return [...new Set((text.match(OFF_BRAND_TERMS) ?? []).map((t) => t.toLowerCase()))];
}

/**
 * Hidden prices that leaked into a page: visible range text, or a Service
 * offer in structured data.
 * @param {ReturnType<typeof parsePage>} page
 * @param {string[]} hiddenRanges formatted ranges such as "$500–$1,500"
 */
export function priceLeaks(page, hiddenRanges) {
  const leaks = hiddenRanges
    .filter((range) => page.text.includes(range))
    .map((r) => `hidden price ${r} is visible`);
  for (const raw of page.jsonLd) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      continue;
    }
    for (const node of nodesOf(data)) {
      const spec = typesOf(node).includes('Service') && node.offers?.priceSpecification;
      if (spec && hiddenRanges.includes(`${formatUsd(spec.minPrice)}–${formatUsd(spec.maxPrice)}`)) {
        leaks.push(
          `hidden price ${formatUsd(spec.minPrice)}–${formatUsd(spec.maxPrice)} is in structured data`,
        );
      }
    }
  }
  return leaks;
}

/**
 * On-page checks that apply to every HTML document.
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkPage(page, { path, checkCanonical = true }) {
  const errors = [];
  const warnings = [];
  if (page.titles.length !== 1) errors.push(`expected one <title>, found ${page.titles.length}`);
  if (!page.description) errors.push('missing meta description');
  if (!page.canonical) errors.push('missing canonical link');
  if (!page.lang) errors.push('missing <html lang>');
  if (!page.ogImage) errors.push('missing og:image');
  if (page.h1Count !== 1) errors.push(`expected one <h1>, found ${page.h1Count}`);
  if (page.imagesWithoutAlt) errors.push(`${page.imagesWithoutAlt} image(s) without an alt attribute`);
  for (let i = 1; i < page.headings.length; i++) {
    if (page.headings[i] > page.headings[i - 1] + 1) {
      warnings.push(`heading level skips from h${page.headings[i - 1]} to h${page.headings[i]}`);
      break;
    }
  }
  if (page.canonical && checkCanonical) {
    const canonicalPath = new URL(page.canonical).pathname;
    if (canonicalPath !== path) errors.push(`canonical points to ${canonicalPath}, expected ${path}`);
  }
  return { errors, warnings };
}
