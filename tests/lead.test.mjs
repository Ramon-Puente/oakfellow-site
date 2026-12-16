import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createD1 } from './helpers/d1.mjs';
import { handleInquiry } from '../src/lead/handler.ts';
import { containsSensitiveData, readAttribution, validateInquiry } from '../src/lead/schema.ts';
import { processDeliveries } from '../src/lead/deliveries.ts';
import { DeliveryError } from '../src/lead/http.ts';
import { purgeExpired } from '../src/lead/store.ts';
import { INQUIRY_ID_PATTERN } from '../src/lead/ids.ts';
import { acknowledgmentEmail, greetingName, notificationEmail } from '../src/lead/emails.ts';
import {
  buildProperties,
  createNotionAdapter,
  leadValues,
  addBusinessDays,
} from '../src/lead/adapters/notion.ts';
import { createMailerliteAdapter } from '../src/lead/adapters/mailerlite.ts';
import { notionMapping } from '../src/lead/notion-mapping.ts';
import { runMaintenance } from '../workers/lead-retry/index.ts';

const SITE = 'https://oakfellowco.com';
const NOW = new Date('2026-12-15T18:00:00.000Z');

const valid = {
  name: 'Jordan Lee',
  businessName: 'Lee Landscaping',
  email: 'Jordan@LeeLandscaping.com',
  service: 'quickbooks-cleanup',
  description: 'Our QuickBooks file is six months behind and the bank accounts do not reconcile.',
  timeframe: '1-month',
  contactMethod: 'email',
  startedAt: String(NOW.getTime() - 60_000),
  landingPage: '/services/quickbooks-cleanup/?utm_source=google',
  referrer: 'https://www.google.com/search?q=quickbooks+cleanup+sacramento',
  utm_source: 'google',
};

function request(fields, { json = true, headers = {} } = {}) {
  return new Request(`${SITE}/api/inquiry`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      origin: SITE,
      'cf-connecting-ip': '203.0.113.5',
      ...(json ? { accept: 'application/json' } : {}),
      ...headers,
    },
    body: new URLSearchParams(fields),
  });
}

function spyAdapters(overrides = {}) {
  const calls = [];
  const make = (channel) => async (inquiry) => {
    calls.push({ channel, id: inquiry.id });
    if (overrides[channel]) return overrides[channel](inquiry);
    return { status: 'done', ref: `ref-${channel}` };
  };
  return {
    calls,
    adapters: {
      notion: make('notion'),
      notify: make('notify'),
      acknowledge: make('acknowledge'),
      mailerlite: make('mailerlite'),
    },
  };
}

function setup({ env = {}, adapters, fetch, db = createD1() } = {}) {
  const pending = [];
  const spy = spyAdapters();
  const deps = {
    env: { INTEGRATIONS_MODE: 'mock', ...env },
    db,
    waitUntil: (p) => pending.push(p),
    adapters: adapters ?? spy.adapters,
    fetch,
    now: () => NOW,
  };
  return {
    db,
    calls: spy.calls,
    submit: async (fields, options) => {
      const response = await handleInquiry(request(fields, options), deps);
      await Promise.all(pending.splice(0));
      return response;
    },
  };
}

const rows = (db, sql, ...params) => db.sqlite.prepare(sql).all(...params);
const quiet = async (fn) => {
  const log = console.log;
  console.log = () => {};
  try {
    return await fn();
  } finally {
    console.log = log;
  }
};

// --- Validation ---------------------------------------------------------

test('lead schema: normalises and accepts a valid inquiry', () => {
  const result = validateInquiry({ ...valid, website: 'leelandscaping.com', name: 'Jordan\nLee' });
  assert.equal(result.ok, true);
  assert.equal(result.data.email, 'jordan@leelandscaping.com');
  assert.equal(result.data.website, 'https://leelandscaping.com');
  assert.equal(result.data.name, 'Jordan Lee');
  assert.equal(result.data.marketingConsent, false);
});

test('lead schema: friendly field errors', () => {
  const result = validateInquiry({ contactMethod: 'phone' });
  assert.equal(result.ok, false);
  assert.equal(result.errors.name, 'Please enter your name.');
  assert.equal(result.errors.email, 'Please enter a valid email address.');
  assert.equal(result.errors.service, 'Please choose the closest service.');
  assert.equal(result.errors.timeframe, 'Please choose a timeframe.');
});

test('lead schema: phone is required when phone contact is chosen', () => {
  const result = validateInquiry({ ...valid, contactMethod: 'phone' });
  assert.equal(result.ok, false);
  assert.match(result.errors.phone, /phone number/);
});

test('lead schema: card numbers, SSNs and passwords are refused', () => {
  assert.ok(containsSensitiveData('card 4111 1111 1111 1111'));
  assert.ok(containsSensitiveData('ssn 123-45-6789'));
  assert.ok(containsSensitiveData('password: hunter2'));
  assert.ok(!containsSensitiveData('We have 1200 invoices and 3 bank accounts. Call 916-555-0100.'));
  assert.equal(
    validateInquiry({ ...valid, description: 'Login password: hunter2 for QuickBooks' }).ok,
    false,
  );
});

test('attribution keeps paths and referrer origins only', () => {
  const a = readAttribution(valid);
  assert.equal(a.landingPage, '/services/quickbooks-cleanup/');
  assert.equal(a.referrer, 'https://www.google.com/search');
  assert.equal(a.utmSource, 'google');
  assert.equal(
    readAttribution({ landingPage: 'https://evil.example/', referrer: 'javascript:alert(1)' }).landingPage,
    undefined,
  );
});

// --- Endpoint ------------------------------------------------------------

test('inquiry: stored durably, then delivered; unverified inquiries get no acknowledgment', async () => {
  const { db, submit, calls } = setup();
  const response = await quiet(() => submit(valid));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.match(body.reference, INQUIRY_ID_PATTERN);

  const [stored] = rows(db, 'SELECT * FROM inquiries');
  assert.equal(stored.id, body.reference);
  assert.equal(stored.verified, 0);
  assert.equal(stored.status, 'delivered');
  assert.equal(JSON.parse(stored.payload).email, 'jordan@leelandscaping.com');
  assert.deepEqual(JSON.parse(stored.attribution).landingPage, '/services/quickbooks-cleanup/');

  assert.deepEqual(
    calls.map((c) => c.channel),
    ['notion', 'notify'],
  );
  const deliveries = Object.fromEntries(
    rows(db, 'SELECT channel, status, last_error FROM deliveries').map((d) => [d.channel, d]),
  );
  assert.equal(deliveries.acknowledge.status, 'skipped');
  assert.equal(deliveries.acknowledge.last_error, 'unverified');
  assert.equal(deliveries.mailerlite, undefined, 'no MailerLite delivery without consent');
});

test('inquiry: unverified submitters are not sent a MailerLite opt-in, even with consent', async () => {
  const { db, submit, calls } = setup();
  const response = await quiet(() => submit({ ...valid, marketingConsent: 'yes' }));
  assert.equal(response.status, 200);
  assert.ok(!calls.some((c) => c.channel === 'mailerlite'));
  const [mailerlite] = rows(db, "SELECT status, last_error FROM deliveries WHERE channel = 'mailerlite'");
  assert.deepEqual({ ...mailerlite }, { status: 'skipped', last_error: 'unverified' });
  assert.equal(rows(db, 'SELECT marketing_consent FROM inquiries')[0].marketing_consent, 1);
});

test('inquiry: a plain HTML form post redirects to the thank-you page', async () => {
  const { submit } = setup();
  const response = await quiet(() => submit(valid, { json: false }));
  assert.equal(response.status, 303);
  assert.match(
    response.headers.get('location'),
    /^https:\/\/oakfellowco\.com\/contact\/thank-you\/\?ref=OAK-/,
  );
});

test('inquiry: Turnstile pass marks the inquiry verified and sends the acknowledgment', async () => {
  const fetch = async (url, init) => {
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const sent = JSON.parse(init.body);
    assert.equal(sent.response, 'token-123');
    assert.equal(sent.remoteip, '203.0.113.5');
    return Response.json({ success: true, hostname: 'oakfellowco.com', action: 'inquiry' });
  };
  const { db, submit, calls } = setup({ env: { TURNSTILE_SECRET_KEY: 'live-secret' }, fetch });
  await quiet(() => submit({ ...valid, 'cf-turnstile-response': 'token-123', marketingConsent: 'yes' }));
  assert.equal(rows(db, 'SELECT verified FROM inquiries')[0].verified, 1);
  assert.deepEqual(
    calls.map((c) => c.channel),
    ['notion', 'notify', 'acknowledge', 'mailerlite'],
  );
});

test('inquiry: Turnstile failures are rejected, and a token for another site does not count', async () => {
  const foreign = async () => Response.json({ success: true, hostname: 'evil.example', action: 'inquiry' });
  const { db, submit } = setup({ env: { TURNSTILE_SECRET_KEY: 'live-secret' }, fetch: foreign });
  const response = await quiet(() => submit({ ...valid, 'cf-turnstile-response': 'token' }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'verification_failed');
  assert.equal(rows(db, 'SELECT id FROM inquiries').length, 0);
});

test('inquiry: if Turnstile is unreachable the lead is kept as unverified', async () => {
  const down = async () => {
    throw new TypeError('fetch failed');
  };
  const { db, submit } = setup({ env: { TURNSTILE_SECRET_KEY: 'live-secret' }, fetch: down });
  const response = await quiet(() => submit({ ...valid, 'cf-turnstile-response': 'token' }));
  assert.equal(response.status, 200);
  assert.equal(rows(db, 'SELECT verified FROM inquiries')[0].verified, 0);
});

test('inquiry: honeypot and instant submissions look accepted but store nothing', async () => {
  const { db, submit, calls } = setup();
  const trapped = await quiet(() => submit({ ...valid, companyUrl: 'http://spam.example' }));
  assert.equal((await trapped.json()).ok, true);
  const fast = await quiet(() => submit({ ...valid, startedAt: String(NOW.getTime() - 500) }));
  assert.equal((await fast.json()).ok, true);
  assert.equal(rows(db, 'SELECT id FROM inquiries').length, 0);
  assert.equal(calls.length, 0);
});

test('inquiry: validation errors return field messages and store nothing', async () => {
  const { db, submit } = setup();
  const response = await quiet(() => submit({ ...valid, email: 'not-an-email' }));
  assert.equal(response.status, 422);
  assert.equal((await response.json()).fields.email, 'Please enter a valid email address.');
  assert.equal(rows(db, 'SELECT id FROM inquiries').length, 0);
});

test('inquiry: cross-site posts are refused', async () => {
  const { submit } = setup();
  const response = await quiet(() => submit(valid, { headers: { origin: 'https://evil.example' } }));
  assert.equal(response.status, 403);
});

test('inquiry: a double submit returns the same reference and stores one inquiry', async () => {
  const { db, submit } = setup();
  const key = crypto.randomUUID();
  const first = await (await quiet(() => submit({ ...valid, submissionKey: key }))).json();
  const second = await (await quiet(() => submit({ ...valid, submissionKey: key }))).json();
  assert.equal(first.reference, second.reference);
  const resent = await (await quiet(() => submit({ ...valid, submissionKey: crypto.randomUUID() }))).json();
  assert.equal(resent.reference, first.reference, 'same email and message within 24 hours');
  assert.equal(rows(db, 'SELECT id FROM inquiries').length, 1);
});

test('inquiry: success is never shown when the inquiry could not be stored', async () => {
  const noDb = setup({ db: null });
  const response = await quiet(() => noDb.submit(valid));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'unavailable');

  const broken = {
    prepare: () => {
      throw new Error('D1_ERROR: database unavailable');
    },
    batch: async () => {
      throw new Error('D1_ERROR');
    },
  };
  const failing = setup({ db: broken });
  const html = await quiet(() => failing.submit(valid, { json: false }));
  assert.equal(html.status, 303);
  assert.match(html.headers.get('location'), /\/contact\/not-sent\/\?reason=unavailable$/);
});

test('inquiry: unverified submissions are rate limited per visitor', async () => {
  const { submit } = setup();
  const statuses = [];
  for (let i = 0; i < 4; i++) {
    const r = await quiet(() => submit({ ...valid, description: `${valid.description} Variation ${i}.` }));
    statuses.push(r.status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 429]);
});

test('inquiry: logs never contain personal data', async () => {
  const lines = [];
  const log = console.log;
  console.log = (line) => lines.push(String(line));
  try {
    const { submit } = setup({
      adapters: spyAdapters({
        notion: () => Promise.reject(new DeliveryError('Notion create: HTTP 400 validation_error', false)),
      }).adapters,
    });
    await submit(valid);
    await submit({ ...valid, email: 'bad' });
  } finally {
    console.log = log;
  }
  const output = lines.join('\n');
  assert.ok(output.includes('inquiry_received'));
  for (const secret of ['Jordan', 'leelandscaping', 'QuickBooks file', '203.0.113.5']) {
    assert.ok(!output.includes(secret), `log contains ${secret}`);
  }
});

// --- Deliveries ----------------------------------------------------------

test('deliveries: retryable failures back off, then succeed; permanent ones need attention', async () => {
  const db = createD1();
  let notionAttempts = 0;
  const flaky = spyAdapters({
    notion: async () => {
      notionAttempts++;
      if (notionAttempts === 1) throw new DeliveryError('Notion create: HTTP 503');
      return { status: 'done', ref: 'https://notion.so/page' };
    },
    notify: async () => {
      throw new DeliveryError('Resend: HTTP 422 validation_error', false);
    },
  });
  const { submit } = setup({ db, adapters: flaky.adapters });
  const { reference } = await (await quiet(() => submit(valid))).json();

  let notion = rows(db, "SELECT * FROM deliveries WHERE channel = 'notion'")[0];
  assert.equal(notion.status, 'pending');
  assert.equal(notion.next_attempt_at, new Date(NOW.getTime() + 60_000).toISOString());
  assert.equal(notion.last_error, 'Notion create: HTTP 503');
  assert.equal(rows(db, "SELECT status FROM deliveries WHERE channel = 'notify'")[0].status, 'failed');

  const early = await quiet(() =>
    processDeliveries(db, flaky.adapters, { now: new Date(NOW.getTime() + 30_000) }),
  );
  assert.equal(early.done + early.retrying + early.failed, 0, 'not due yet');

  await quiet(() => processDeliveries(db, flaky.adapters, { now: new Date(NOW.getTime() + 61_000) }));
  notion = rows(db, "SELECT * FROM deliveries WHERE channel = 'notion'")[0];
  assert.equal(notion.status, 'done');
  assert.equal(notion.attempts, 2);
  assert.equal(notion.external_ref, 'https://notion.so/page');
  assert.equal(rows(db, 'SELECT status FROM inquiries WHERE id = ?', reference)[0].status, 'attention');
});

test('deliveries: concurrent runs never deliver the same step twice', async () => {
  const db = createD1();
  let sends = 0;
  const slow = spyAdapters({
    notify: async () => {
      sends++;
      await new Promise((r) => setTimeout(r, 20));
      return { status: 'done' };
    },
  });
  const pending = [];
  await quiet(() =>
    handleInquiry(request(valid), {
      env: { INTEGRATIONS_MODE: 'mock' },
      db,
      waitUntil: (p) => pending.push(p),
      adapters: slow.adapters,
      now: () => NOW,
    }),
  );
  await quiet(() => Promise.all([...pending, processDeliveries(db, slow.adapters, { now: NOW })]));
  assert.equal(sends, 1);
});

test('retention: contact details are cleared only once every delivery has finished', async () => {
  const db = createD1();
  const { submit } = setup({ db });
  await quiet(() => submit(valid));
  const stuck = setup({
    db,
    adapters: spyAdapters({ notion: () => Promise.reject(new DeliveryError('Notion: HTTP 400', false)) })
      .adapters,
  });
  await quiet(() => stuck.submit({ ...valid, email: 'other@example.com' }));

  const later = new Date(NOW.getTime() + 91 * 86_400_000);
  assert.equal(await purgeExpired(db, later, 90), 1);
  const remaining = rows(db, 'SELECT payload IS NULL AS purged, status FROM inquiries ORDER BY status');
  assert.deepEqual(
    remaining.map((r) => [r.status, r.purged]),
    [
      ['attention', 0],
      ['delivered', 1],
    ],
  );
});

test('retry worker: delivers due work in mock mode and purges expired data', async () => {
  const db = createD1();
  const { submit } = setup({
    db,
    adapters: spyAdapters({ notion: () => Promise.reject(new DeliveryError('Notion: HTTP 500')) }).adapters,
  });
  await quiet(() => submit(valid));
  const result = await quiet(() =>
    runMaintenance({ LEADS_DB: db, INTEGRATIONS_MODE: 'mock' }, new Date(NOW.getTime() + 120_000)),
  );
  assert.equal(result.done, 1);
  assert.equal(rows(db, "SELECT status FROM deliveries WHERE channel = 'notion'")[0].status, 'done');
});

// --- Adapters ------------------------------------------------------------

const inquiry = {
  id: 'OAK-7K3QF2',
  createdAt: NOW.toISOString(),
  verified: true,
  marketingConsent: true,
  data: validateInquiry({ ...valid, website: 'leelandscaping.com' }).data,
  attribution: readAttribution(valid),
};

const schema = {
  Name: { id: 'title', name: 'Name', type: 'title' },
  Email: { id: 'e', name: 'Email', type: 'email' },
  'Lead ID': { id: 'l', name: 'Lead ID', type: 'rich_text' },
  'Service interest': {
    id: 's',
    name: 'Service interest',
    type: 'select',
    select: { options: [{ name: 'QuickBooks cleanup' }] },
  },
  Budget: { id: 'b', name: 'Budget', type: 'select', select: { options: [] } },
  'Lead status': { id: 'st', name: 'Lead status', type: 'status', status: { options: [{ name: 'New' }] } },
  'Submission timestamp': { id: 'd', name: 'Submission timestamp', type: 'date' },
  'Marketing consent': { id: 'c', name: 'Marketing consent', type: 'checkbox' },
  Phone: { id: 'p', name: 'Phone', type: 'number' },
};

test('notion: writes only properties that exist with a compatible type and existing options', () => {
  const mapping = { ...notionMapping, allowNewSelectOptions: false };
  const props = buildProperties(
    schema,
    mapping,
    leadValues({ ...inquiry, data: { ...inquiry.data, budget: '500-1000' } }, mapping),
  );
  assert.deepEqual(props.Name, { title: [{ type: 'text', text: { content: 'Jordan Lee' } }] });
  assert.deepEqual(props.Email, { email: 'jordan@leelandscaping.com' });
  assert.deepEqual(props['Service interest'], { select: { name: 'QuickBooks cleanup' } });
  assert.deepEqual(props['Lead status'], { status: { name: 'New' } });
  assert.deepEqual(props['Submission timestamp'], { date: { start: NOW.toISOString() } });
  assert.deepEqual(props['Marketing consent'], { checkbox: true });
  assert.equal(props.Budget, undefined, 'no new select options');
  assert.equal(props.Phone, undefined, 'incompatible type');
  assert.equal(Object.keys(props).length, 7);
});

test('notion: can add select options and writes the landing page as a full URL', () => {
  const mapping = { ...notionMapping, allowNewSelectOptions: true };
  const values = leadValues(
    { ...inquiry, data: { ...inquiry.data, budget: '500-1000' }, attribution: { landingPage: '/contact/' } },
    mapping,
    'https://oakfellowco.com',
  );
  assert.equal(values.landingPage, 'https://oakfellowco.com/contact/');
  const props = buildProperties(schema, mapping, values);
  assert.ok(props.Budget?.select?.name, 'new select option');
  assert.equal(props['Lead status'].status.name, 'New');
});

test('notion: follow-up date skips weekends', () => {
  assert.equal(addBusinessDays(new Date('2026-12-18T20:00:00Z'), 1), '2026-12-21');
});

function notionFetch({ leadExists = false, emailExists = false } = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, method: init.method ?? 'GET', body, version: init.headers['Notion-Version'] });
    if (url.endsWith('/data_sources/ds-1')) return Response.json({ properties: schema });
    if (url.includes('/query')) {
      const byLead = body.filter.property === 'Lead ID';
      const hit = byLead ? leadExists : emailExists;
      return Response.json({ results: hit ? [{ id: 'page-1', url: 'https://notion.so/page-1' }] : [] });
    }
    if (url.endsWith('/pages')) return Response.json({ id: 'page-2', url: 'https://notion.so/page-2' });
    if (url.includes('/blocks/page-1/children')) return Response.json({ results: [] });
    return new Response('{}', { status: 404 });
  };
  return { fetch, calls };
}

test('notion: creates a page in the data source with the current API version', async () => {
  const { fetch, calls } = notionFetch();
  const adapter = createNotionAdapter({ apiKey: 'k', dataSourceId: 'ds-1' }, notionMapping, fetch);
  const result = await adapter(inquiry, { now: NOW, refs: {} });
  assert.deepEqual(result, { status: 'done', ref: 'https://notion.so/page-2' });
  const create = calls.find((c) => c.url.endsWith('/pages'));
  assert.deepEqual(create.body.parent, { data_source_id: 'ds-1' });
  assert.ok(calls.every((c) => c.version === '2026-12-01'));
  assert.ok(calls.find((c) => c.url.includes('/query')).url.includes('filter_properties=title'));
  assert.ok(JSON.stringify(create.body.children).includes('six months behind'));
});

test('notion: a retry finds the page it already created; repeat inquiries join the existing lead', async () => {
  const retry = notionFetch({ leadExists: true });
  await createNotionAdapter(
    { apiKey: 'k', dataSourceId: 'ds-1' },
    notionMapping,
    retry.fetch,
  )(inquiry, { now: NOW, refs: {} });
  assert.ok(!retry.calls.some((c) => c.url.endsWith('/pages')), 'no duplicate page');

  const repeat = notionFetch({ emailExists: true });
  const result = await createNotionAdapter(
    { apiKey: 'k', dataSourceId: 'ds-1' },
    notionMapping,
    repeat.fetch,
  )(inquiry, {
    now: NOW,
    refs: {},
  });
  assert.equal(result.ref, 'https://notion.so/page-1');
  assert.ok(repeat.calls.some((c) => c.method === 'PATCH' && c.url.includes('/blocks/page-1/children')));
  assert.ok(!repeat.calls.some((c) => c.url.endsWith('/pages')));
});

function mailerliteFetch(existingStatus) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined });
    if ((init.method ?? 'GET') === 'GET') {
      return existingStatus
        ? Response.json({ data: { status: existingStatus } })
        : Response.json({}, { status: 404 });
    }
    return Response.json({ data: { id: 42 } });
  };
  return { fetch, calls };
}

const mlConfig = {
  doubleOptIn: true,
  interestGroups: {
    spreadsheets: null,
    bookkeeping: 'g-books',
    reporting: null,
    cashFlow: null,
    operations: null,
  },
  serviceInterests: { 'quickbooks-cleanup': ['bookkeeping'] },
};

test('mailerlite: new subscribers start unconfirmed; existing ones only gain groups; opt-outs are respected', async () => {
  const fresh = mailerliteFetch(null);
  await createMailerliteAdapter(
    { apiKey: 'k', groupId: 'g-news' },
    mlConfig,
    fresh.fetch,
  )(inquiry, { now: NOW, refs: {} });
  const created = fresh.calls.at(-1).body;
  assert.equal(created.status, 'unconfirmed');
  assert.deepEqual(created.groups, ['g-news', 'g-books']);

  const active = mailerliteFetch('active');
  await createMailerliteAdapter(
    { apiKey: 'k', groupId: 'g-news' },
    mlConfig,
    active.fetch,
  )(inquiry, { now: NOW, refs: {} });
  assert.equal(active.calls.at(-1).body.status, undefined);

  const gone = mailerliteFetch('unsubscribed');
  const result = await createMailerliteAdapter(
    { apiKey: 'k', groupId: 'g-news' },
    mlConfig,
    gone.fetch,
  )(inquiry, {
    now: NOW,
    refs: {},
  });
  assert.equal(result.status, 'skipped');
  assert.equal(gone.calls.length, 1, 'lookup only, no write');
});

// --- Emails ----------------------------------------------------------------

test('emails: notification escapes HTML; acknowledgment never echoes free text', () => {
  const hostile = {
    ...inquiry,
    data: {
      ...inquiry.data,
      businessName: '<script>x</script>',
      description: 'Visit http://spam.example now',
    },
  };
  const note = notificationEmail(hostile, 'https://notion.so/page');
  assert.ok(note.html.includes('&lt;script&gt;'));
  assert.ok(!note.html.includes('<script>'));
  assert.ok(note.text.includes('https://notion.so/page'));

  const ack = acknowledgmentEmail({ ...hostile, data: { ...hostile.data, name: 'www.spam.example' } }, SITE);
  assert.ok(ack.text.startsWith('Hello,'));
  assert.ok(!ack.text.includes('spam.example'));
  assert.ok(ack.text.includes('OAK-7K3QF2'));
  assert.equal(greetingName('Jordan Lee'), 'Jordan');
  assert.equal(greetingName('http://x.y'), null);
});
