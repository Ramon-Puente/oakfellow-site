/**
 * Publish-readiness rules that need to see every entry at once. Zod schemas in
 * src/content.config.ts handle per-field validation; this module handles
 * completeness, duplicates, placeholders, sourcing and approval rules.
 *
 * Pure functions over parsed entries so they can be unit tested.
 */

export const PLACEHOLDER_PATTERN = /\[\[[^\]]*\]\]|\bTODO\b|\bTBD\b|lorem ipsum|placeholder text/i;

/** Minimum counts a published entry must have, per collection. */
export const COMPLETENESS = {
  services: { symptoms: 3, deliverables: 3, process: 3, faqs: 3 },
  industries: { problems: 3, services: 1 },
  locations: { sources: 2, localIndustries: 2, services: 1 },
  localServices: { sources: 1 },
};

export const LOCATION_SIMILARITY_LIMIT = 0.45;

const isPublished = (e) => e.data.status === 'published';
const collectionUsesStatus = (collection) => !['team', 'testimonials'].includes(collection);

function issue(level, entry, message) {
  return { level, file: entry.file, collection: entry.collection, message };
}

function normalise(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Jaccard similarity of 5-word shingles; 0 = unrelated, 1 = identical. */
export function similarity(a, b, size = 5) {
  const shingles = (text) => {
    const words = normalise(text).split(' ').filter(Boolean);
    const set = new Set();
    for (let i = 0; i + size <= words.length; i++) set.add(words.slice(i, i + size).join(' '));
    return set;
  };
  const sa = shingles(a);
  const sb = shingles(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let shared = 0;
  for (const s of sa) if (sb.has(s)) shared++;
  return shared / (sa.size + sb.size - shared);
}

function findPlaceholders(value, path = '') {
  if (typeof value === 'string') return PLACEHOLDER_PATTERN.test(value) ? [path || 'body'] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findPlaceholders(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => findPlaceholders(v, path ? `${path}.${k}` : k));
  }
  return [];
}

/** Accepts an entry id, a repo path written by Pages CMS, or a resolved { id } reference. */
export const refId = (ref) => {
  const raw = typeof ref === 'string' ? ref : ref?.id;
  return typeof raw === 'string' ? raw.replace(/^.*\//, '').replace(/\.mdx?$/, '') : raw;
};

/**
 * @param {Array<{collection: string, id: string, file: string, data: any, body: string}>} entries
 * @param {{ settings?: { business?: any }, production?: boolean }} options
 */
export function auditContent(entries, { settings = {}, production = false } = {}) {
  const issues = [];
  const published = entries.filter((e) => collectionUsesStatus(e.collection) && isPublished(e));
  const publishedIds = new Set(published.map((e) => `${e.collection}:${e.id}`));

  // 1. Placeholders in anything that will render publicly.
  for (const e of entries) {
    const visible =
      (collectionUsesStatus(e.collection) && isPublished(e)) ||
      (e.collection === 'testimonials' && e.data.approved && e.data.consentOnFile);
    if (!visible) continue;
    const hits = [...findPlaceholders(e.data), ...findPlaceholders(e.body, 'body')];
    for (const field of hits) issues.push(issue('error', e, `placeholder text in ${field}`));
  }
  for (const e of entries.filter((x) => x.collection === 'team' && x.data.visibility !== 'hidden')) {
    if (findPlaceholders(e.data.anonymousBio).length)
      issues.push(issue('error', e, 'placeholder text in anonymousBio'));
    if (e.data.visibility === 'public' && findPlaceholders(e.body, 'body').length) {
      issues.push(issue('error', e, 'public profile bio still contains placeholder text'));
    }
  }

  // 2. Duplicate titles, descriptions and primary keyword themes across published pages.
  const seen = { title: new Map(), description: new Map(), primaryKeyword: new Map() };
  for (const e of published) {
    const seo = e.data.seo ?? {};
    const values = {
      title: normalise(seo.title ?? e.data.title ?? e.data.city),
      description: normalise(seo.description),
      primaryKeyword: normalise(seo.primaryKeyword),
    };
    for (const [kind, value] of Object.entries(values)) {
      if (!value) continue;
      const other = seen[kind].get(value);
      if (other) {
        const label = kind === 'primaryKeyword' ? 'primary keyword theme (pages would compete)' : kind;
        issues.push(issue('error', e, `duplicate ${label} — also used by ${other}`));
      } else {
        seen[kind].set(value, e.file);
      }
    }
  }

  // 3. Completeness per collection.
  for (const e of published) {
    const rules = COMPLETENESS[e.collection];
    if (rules) {
      for (const [field, min] of Object.entries(rules)) {
        const count = Array.isArray(e.data[field]) ? e.data[field].length : 0;
        if (count < min)
          issues.push(issue('error', e, `needs at least ${min} ${field} to publish (has ${count})`));
      }
    }
    if (e.collection === 'services' && !e.data.headline)
      issues.push(issue('error', e, 'needs a headline to publish'));
    if (e.collection === 'services' && !e.data.problem)
      issues.push(issue('error', e, 'needs a problem statement to publish'));
    if (e.collection === 'locations' && !e.data.serviceDelivery) {
      issues.push(issue('error', e, 'needs a serviceDelivery statement to publish'));
    }
    if (e.collection === 'localServices') {
      if (!e.data.demandEvidence) issues.push(issue('error', e, 'needs demandEvidence to publish'));
      for (const [col, ref] of [
        ['locations', e.data.location],
        ['services', e.data.service],
      ]) {
        if (!publishedIds.has(`${col}:${refId(ref)}`)) {
          issues.push(issue('error', e, `references ${col}/${refId(ref)}, which is not published`));
        }
      }
    }
    if (e.collection === 'articles') {
      if (!e.data.publishedAt) issues.push(issue('error', e, 'needs publishedAt to publish'));
      if (e.data.financialContent && (e.data.reviewStatus !== 'reviewed' || !e.data.reviewedAt)) {
        issues.push(
          issue(
            'error',
            e,
            'financial content must be reviewed (reviewStatus + reviewedAt) before publishing',
          ),
        );
      }
    }
    if (e.collection === 'caseStudies' && e.data.type !== 'illustrative' && !e.data.approved) {
      issues.push(issue('error', e, `${e.data.type} case studies require approved: true`));
    }
  }

  // 4. Location pages must not be near-duplicates of each other.
  const locs = published.filter((e) => e.collection === 'locations');
  for (let i = 0; i < locs.length; i++) {
    for (let j = i + 1; j < locs.length; j++) {
      const score = similarity(locs[i].body, locs[j].body);
      if (score > LOCATION_SIMILARITY_LIMIT) {
        issues.push(
          issue(
            'error',
            locs[j],
            `body is ${(score * 100).toFixed(0)}% similar to ${locs[i].file} — write genuinely local content`,
          ),
        );
      }
    }
  }

  // 5. Published entries linking to unpublished ones (links are dropped in production).
  for (const e of published) {
    const refs = [
      ...(e.data.related ?? []).map((r) => ['services', r]),
      ...(e.data.services ?? []).map((r) => ['services', r]),
      ...(e.data.relatedServices ?? []).map((r) => ['services', r]),
      ...(e.data.nearby ?? []).map((r) => ['locations', r]),
    ];
    for (const [col, ref] of refs) {
      if (!publishedIds.has(`${col}:${refId(ref)}`)) {
        issues.push(
          issue('warning', e, `links to ${col}/${refId(ref)}, which is not published (hidden in production)`),
        );
      }
    }
  }

  // 6. Testimonials and team.
  for (const e of entries.filter((x) => x.collection === 'testimonials')) {
    if (e.data.approved && !e.data.consentOnFile) {
      issues.push(issue('warning', e, 'approved but consentOnFile is false — it will not be shown'));
    }
  }
  for (const e of entries.filter((x) => x.collection === 'team')) {
    const unverified = (e.data.credentials ?? []).filter((c) => !c.verified);
    if (unverified.length) {
      issues.push(issue('warning', e, `${unverified.length} unverified credential(s) will not be shown`));
    }
    if (e.data.visibility === 'public' && !e.data.photo) {
      issues.push(issue('warning', e, 'public profile has no photo'));
    }
  }

  // 7. Launch-critical business settings.
  const business = settings.business;
  if (business) {
    const required = [
      ['email', 'contact email'],
      ['legalName', 'legal business name'],
    ];
    for (const [field, label] of required) {
      if (!business[field]) {
        issues.push({
          level: production ? 'error' : 'warning',
          file: 'src/data/settings/business.json',
          collection: 'settings',
          message: `${label} (${field}) is not set — required before launch`,
        });
      }
    }
    if (business.googleBusinessProfileEligible && business.serviceArea?.inPersonMeetings !== 'yes') {
      issues.push({
        level: 'error',
        file: 'src/data/settings/business.json',
        collection: 'settings',
        message:
          'googleBusinessProfileEligible requires in-person customer contact (serviceArea.inPersonMeetings: "yes")',
      });
    }
  }

  const drafts = entries.filter((e) => collectionUsesStatus(e.collection) && !isPublished(e));
  return { issues, publishedCount: published.length, draftCount: drafts.length };
}
