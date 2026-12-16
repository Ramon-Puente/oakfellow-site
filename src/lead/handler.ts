import { policy, readConfig, type LeadEnv } from './config.ts';
import type { D1Database } from './d1.ts';
import { processDeliveries, type Adapters } from './deliveries.ts';
import { createAdapters } from './adapters/index.ts';
import type { Fetch } from './http.ts';
import { isUuid, newInquiryId, sha256 } from './ids.ts';
import { logEvent } from './log.ts';
import { readAttribution, validateInquiry, type FieldErrors } from './schema.ts';
import {
  findByIdempotencyKey,
  findRecentDuplicate,
  hitRateLimit,
  insertInquiry,
  type Channel,
} from './store.ts';
import { verifyTurnstile } from './turnstile.ts';

export const THANK_YOU_PATH = '/contact/thank-you/';
export const NOT_SENT_PATH = '/contact/not-sent/';

export type ErrorCode = 'invalid' | 'verification_failed' | 'rate_limited' | 'unavailable' | 'forbidden';

export interface HandlerDeps {
  env: LeadEnv;
  db: D1Database | undefined;
  waitUntil: (promise: Promise<unknown>) => void;
  adapters?: Adapters;
  fetch?: Fetch;
  now?: () => Date;
}

const baseHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

class TooLarge extends Error {}

/** Reads urlencoded, multipart or JSON bodies into plain string/boolean fields. */
async function readFields(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > policy.maxBodyBytes) throw new TooLarge();
  const raw = await request.arrayBuffer();
  if (raw.byteLength > policy.maxBodyBytes) throw new TooLarge();
  const type = request.headers.get('content-type') ?? '';
  if (type.includes('application/json')) {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(raw));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected an object');
    return Object.fromEntries(
      Object.entries(parsed).filter(([, v]) => typeof v === 'string' || typeof v === 'boolean'),
    );
  }
  let entries: Iterable<[string, FormDataEntryValue]>;
  if (type.includes('application/x-www-form-urlencoded')) {
    entries = new URLSearchParams(new TextDecoder().decode(raw));
  } else if (type.includes('multipart/form-data')) {
    entries = await new Response(raw, { headers: { 'content-type': type } }).formData();
  } else {
    throw new Error('Unsupported content type');
  }
  const fields: Record<string, unknown> = {};
  for (const [key, value] of entries) if (typeof value === 'string' && !(key in fields)) fields[key] = value;
  return fields;
}

function responder(request: Request) {
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json');
  const origin = new URL(request.url).origin;
  return {
    success(reference: string): Response {
      if (wantsJson) return Response.json({ ok: true, reference }, { headers: baseHeaders });
      return new Response(null, {
        status: 303,
        headers: { ...baseHeaders, Location: `${origin}${THANK_YOU_PATH}?ref=${reference}` },
      });
    },
    error(status: number, error: ErrorCode, fields?: FieldErrors): Response {
      if (wantsJson) return Response.json({ ok: false, error, fields }, { status, headers: baseHeaders });
      return new Response(null, {
        status: 303,
        headers: { ...baseHeaders, Location: `${origin}${NOT_SENT_PATH}?reason=${error}` },
      });
    },
  };
}

function originAllowed(request: Request, allowed: string[]): boolean {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  return origin === new URL(request.url).origin || allowed.includes(origin);
}

/** Handles POST /api/inquiry. */
export async function handleInquiry(request: Request, deps: HandlerDeps): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: { ...baseHeaders, Allow: 'POST' } });
  }
  const now = deps.now?.() ?? new Date();
  const config = readConfig(deps.env);
  const fetchFn = deps.fetch ?? fetch;
  const respond = responder(request);

  if (!originAllowed(request, config.allowedOrigins)) {
    logEvent('inquiry_rejected', { reason: 'origin' });
    return respond.error(403, 'forbidden');
  }

  let fields: Record<string, unknown>;
  try {
    fields = await readFields(request);
  } catch (error) {
    logEvent('inquiry_rejected', { reason: error instanceof TooLarge ? 'too_large' : 'unreadable' });
    return respond.error(error instanceof TooLarge ? 413 : 400, 'invalid');
  }

  // Bots: answer as if accepted so they learn nothing, but store nothing.
  const started = Number(fields.startedAt);
  if (fields.companyUrl || (started > 0 && now.getTime() - started < policy.minFillMs)) {
    logEvent('inquiry_spam', { reason: fields.companyUrl ? 'honeypot' : 'too_fast' });
    return respond.success(newInquiryId());
  }

  const validation = validateInquiry(fields);
  if (!validation.ok) return respond.error(422, 'invalid', validation.errors);
  const data = validation.data;

  const db = deps.db;
  if (!db) {
    logEvent('inquiry_unavailable', { reason: 'no database binding' });
    return respond.error(503, 'unavailable');
  }

  const ip = request.headers.get('cf-connecting-ip');
  let verified = false;
  const token = typeof fields['cf-turnstile-response'] === 'string' ? fields['cf-turnstile-response'] : '';
  if (config.turnstileSecret && token) {
    const verdict = await verifyTurnstile(fetchFn, {
      secret: config.turnstileSecret,
      token,
      ip,
      hostname: new URL(request.url).hostname,
    });
    if (verdict === 'fail') {
      logEvent('inquiry_rejected', { reason: 'turnstile' });
      return respond.error(400, 'verification_failed');
    }
    verified = verdict === 'pass';
  }

  let id: string;
  try {
    const ipHash = (await sha256(`${config.salt}:${ip ?? 'unknown'}`)).slice(0, 32);
    const tier = verified ? 'verified' : 'unverified';
    if ((await hitRateLimit(db, `${tier}:${ipHash}`, now)) > policy.hourlyLimit[tier]) {
      logEvent('inquiry_rejected', { reason: 'rate_limit' });
      return respond.error(429, 'rate_limited');
    }
    if (!verified && (await hitRateLimit(db, 'unverified:all', now)) > policy.unverifiedGlobalHourlyLimit) {
      logEvent('inquiry_rejected', { reason: 'global_rate_limit' });
      return respond.error(429, 'rate_limited');
    }

    const fingerprint = await sha256(`${data.email}\n${data.description.replace(/\s+/g, ' ').toLowerCase()}`);
    const submissionKey = typeof fields.submissionKey === 'string' ? fields.submissionKey : undefined;
    const idempotencyKey = isUuid(submissionKey)
      ? submissionKey
      : `derived:${fingerprint}:${now.toISOString().slice(0, 10)}`;

    const repeat =
      (await findByIdempotencyKey(db, idempotencyKey)) ??
      (await findRecentDuplicate(
        db,
        fingerprint,
        new Date(now.getTime() - policy.duplicateWindowHours * 3_600_000).toISOString(),
      ));
    if (repeat) {
      logEvent('inquiry_duplicate', { id: repeat.id });
      return respond.success(repeat.id);
    }

    const channels: Channel[] = ['notion', 'notify', 'acknowledge'];
    if (data.marketingConsent) channels.push('mailerlite');
    id = newInquiryId();
    const record = {
      id,
      idempotencyKey,
      fingerprint,
      ipHash,
      createdAt: now.toISOString(),
      verified,
      marketingConsent: data.marketingConsent,
      data,
      attribution: readAttribution(fields),
    };
    try {
      await insertInquiry(db, record, channels);
    } catch (error) {
      // A concurrent double submit with the same key, or (very rarely) an ID collision.
      const existing = await findByIdempotencyKey(db, idempotencyKey);
      if (existing) return respond.success(existing.id);
      id = newInquiryId();
      await insertInquiry(db, { ...record, id }, channels);
    }
  } catch (error) {
    logEvent('inquiry_store_failed', { error: error instanceof Error ? error.message : 'unknown' });
    return respond.error(503, 'unavailable');
  }

  logEvent('inquiry_received', { id, status: verified ? 'verified' : 'unverified', mode: config.mode });
  const adapters = deps.adapters ?? createAdapters(config, fetchFn);
  deps.waitUntil(
    processDeliveries(db, adapters, { now, inquiryId: id }).catch((error) =>
      logEvent('delivery_run_failed', { id, error: error instanceof Error ? error.message : 'unknown' }),
    ),
  );
  return respond.success(id);
}
