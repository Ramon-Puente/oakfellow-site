import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditContent, refId, similarity } from '../scripts/lib/content-audit.mjs';

const seo = (keyword, extra = {}) => ({
  description: `A description about ${keyword} that is long enough to pass.`,
  primaryKeyword: keyword,
  ...extra,
});

const completeService = (id, keyword, extra = {}) => ({
  collection: 'services',
  id,
  file: `src/content/services/${id}.md`,
  body: 'Complete body copy.',
  data: {
    status: 'published',
    title: `Title for ${id}`,
    headline: 'A real headline',
    problem: 'A real problem statement.',
    seo: seo(keyword),
    symptoms: ['a', 'b', 'c'],
    deliverables: [{}, {}, {}],
    process: [{}, {}, {}],
    faqs: [{}, {}, {}],
    ...extra,
  },
});

const messages = (result, level = 'error') =>
  result.issues.filter((i) => i.level === level).map((i) => i.message);

test('complete published service passes', () => {
  const result = auditContent([completeService('a', 'excel repair')]);
  assert.deepEqual(messages(result), []);
});

test('drafts may contain placeholders and be incomplete', () => {
  const draft = {
    collection: 'services',
    id: 'd',
    file: 'd.md',
    body: '[[TODO]]',
    data: { status: 'draft', seo: seo('x') },
  };
  assert.deepEqual(messages(auditContent([draft])), []);
});

test('published placeholder text is an error', () => {
  const s = completeService('a', 'excel repair');
  s.body = 'Intro. [[VERIFY: price]]';
  assert.match(messages(auditContent([s])).join(), /placeholder text in body/);
});

test('duplicate primary keyword across published pages is an error', () => {
  const result = auditContent([
    completeService('a', 'QuickBooks cleanup'),
    completeService('b', 'quickbooks  cleanup'),
  ]);
  assert.match(messages(result).join(), /primary keyword theme/);
});

test('incomplete published service is an error', () => {
  const s = completeService('a', 'k', { faqs: [] });
  assert.match(messages(auditContent([s])).join(), /at least 3 faqs/);
});

test('location pages need sources and must not be near-duplicates', () => {
  const text =
    'Roseville has a strong base of healthcare retail and construction businesses that rely on accurate books. '.repeat(
      5,
    );
  const loc = (id, body) => ({
    collection: 'locations',
    id,
    file: `${id}.md`,
    body,
    data: {
      status: 'published',
      city: id,
      seo: seo(`help in ${id}`),
      sources: [{}, {}],
      localIndustries: [{}, {}],
      services: ['a'],
      serviceDelivery: 'Remote and on site.',
    },
  });
  const result = auditContent([completeService('a', 'k'), loc('roseville', text), loc('rocklin', text)]);
  assert.match(messages(result).join(), /similar to/);

  const noSources = loc('folsom', 'Unique text about Folsom.');
  noSources.data.sources = [];
  assert.match(messages(auditContent([completeService('a', 'k'), noSources])).join(), /at least 2 sources/);
});

test('financial articles require review before publishing', () => {
  const article = {
    collection: 'articles',
    id: 'cost',
    file: 'cost.md',
    body: 'Body',
    data: {
      status: 'published',
      title: 'Cost',
      seo: seo('cost'),
      publishedAt: '2027-01-01',
      financialContent: true,
      reviewStatus: 'unreviewed',
    },
  };
  assert.match(messages(auditContent([article])).join(), /must be reviewed/);
});

test('non-illustrative case studies require approval', () => {
  const cs = {
    collection: 'caseStudies',
    id: 'x',
    file: 'x.md',
    body: '',
    data: { status: 'published', title: 'X', type: 'prior-experience', approved: false, seo: seo('x') },
  };
  assert.match(messages(auditContent([cs])).join(), /require approved/);
});

test('missing launch settings warn outside production and fail in production', () => {
  const settings = { business: { email: '', legalName: '', serviceArea: {} } };
  assert.equal(messages(auditContent([], { settings }), 'warning').length, 2);
  assert.equal(messages(auditContent([], { settings, production: true })).length, 2);
});

test('references written by Pages CMS as repo paths resolve to entry ids', () => {
  assert.equal(refId('src/content/services/quickbooks-cleanup.md'), 'quickbooks-cleanup');
  assert.equal(refId('quickbooks-cleanup'), 'quickbooks-cleanup');
  assert.equal(refId({ id: 'quickbooks-cleanup', collection: 'services' }), 'quickbooks-cleanup');

  const a = completeService('a', 'keyword a', { related: ['src/content/services/b.md'] });
  const b = completeService('b', 'keyword b');
  assert.deepEqual(
    messages(auditContent([a, b]), 'warning').filter((m) => m.includes('services/b')),
    [],
  );
});

test('similarity scores identical text as 1 and unrelated text as 0', () => {
  const t = 'one two three four five six seven eight';
  assert.equal(similarity(t, t), 1);
  assert.equal(similarity(t, 'alpha beta gamma delta epsilon zeta eta theta'), 0);
});
