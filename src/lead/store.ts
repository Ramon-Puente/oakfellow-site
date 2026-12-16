import type { D1Database } from './d1.ts';
import type { Attribution, InquiryData } from './schema.ts';

export type Channel = 'notion' | 'notify' | 'acknowledge' | 'mailerlite';
export type DeliveryStatus = 'pending' | 'running' | 'done' | 'skipped' | 'failed';

/** Delivery order matters: the notification links to the Notion page when it exists. */
export const CHANNEL_ORDER: Channel[] = ['notion', 'notify', 'acknowledge', 'mailerlite'];

export interface Inquiry {
  id: string;
  createdAt: string;
  verified: boolean;
  marketingConsent: boolean;
  data: InquiryData;
  attribution: Attribution;
}

export interface NewInquiry extends Inquiry {
  idempotencyKey: string;
  fingerprint: string;
  ipHash: string | null;
}

export interface Delivery {
  channel: Channel;
  status: DeliveryStatus;
  attempts: number;
  externalRef: string | null;
}

export async function findByIdempotencyKey(db: D1Database, key: string) {
  return db.prepare('SELECT id FROM inquiries WHERE idempotency_key = ?').bind(key).first<{ id: string }>();
}

export async function findRecentDuplicate(db: D1Database, fingerprint: string, sinceIso: string) {
  return db
    .prepare(
      'SELECT id FROM inquiries WHERE fingerprint = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 1',
    )
    .bind(fingerprint, sinceIso)
    .first<{ id: string }>();
}

/** Writes the inquiry and its pending deliveries in one transaction. */
export async function insertInquiry(db: D1Database, inquiry: NewInquiry, channels: Channel[]): Promise<void> {
  const { data, ...meta } = inquiry;
  await db.batch([
    db
      .prepare(
        `INSERT INTO inquiries (id, idempotency_key, fingerprint, created_at, verified, service,
           marketing_consent, payload, attribution, ip_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        meta.id,
        meta.idempotencyKey,
        meta.fingerprint,
        meta.createdAt,
        meta.verified ? 1 : 0,
        data.service,
        meta.marketingConsent ? 1 : 0,
        JSON.stringify(data),
        JSON.stringify(meta.attribution),
        meta.ipHash,
      ),
    ...channels.map((channel) =>
      db
        .prepare(
          'INSERT INTO deliveries (inquiry_id, channel, next_attempt_at, updated_at) VALUES (?, ?, ?, ?)',
        )
        .bind(meta.id, channel, meta.createdAt, meta.createdAt),
    ),
  ]);
}

/** Increments the counter for this key and hour, returning the new count. */
export async function hitRateLimit(db: D1Database, key: string, now: Date): Promise<number> {
  const hour = Math.floor(now.getTime() / 3_600_000);
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1
       RETURNING count`,
    )
    .bind(key, hour)
    .first<{ count: number }>();
  return row?.count ?? 1;
}

export async function pruneRateLimits(db: D1Database, now: Date): Promise<void> {
  const hour = Math.floor(now.getTime() / 3_600_000);
  await db
    .prepare('DELETE FROM rate_limits WHERE window_start < ?')
    .bind(hour - 48)
    .run();
}

interface InquiryRow {
  id: string;
  created_at: string;
  verified: number;
  marketing_consent: number;
  payload: string | null;
  attribution: string;
}

export async function loadInquiry(db: D1Database, id: string): Promise<Inquiry | null> {
  const row = await db
    .prepare(
      'SELECT id, created_at, verified, marketing_consent, payload, attribution FROM inquiries WHERE id = ?',
    )
    .bind(id)
    .first<InquiryRow>();
  if (!row?.payload) return null;
  return {
    id: row.id,
    createdAt: row.created_at,
    verified: row.verified === 1,
    marketingConsent: row.marketing_consent === 1,
    data: JSON.parse(row.payload) as InquiryData,
    attribution: JSON.parse(row.attribution) as Attribution,
  };
}

export async function loadDeliveries(db: D1Database, inquiryId: string): Promise<Delivery[]> {
  const { results } = await db
    .prepare('SELECT channel, status, attempts, external_ref FROM deliveries WHERE inquiry_id = ?')
    .bind(inquiryId)
    .all<{ channel: Channel; status: DeliveryStatus; attempts: number; external_ref: string | null }>();
  return results.map((r) => ({
    channel: r.channel,
    status: r.status,
    attempts: r.attempts,
    externalRef: r.external_ref,
  }));
}

/**
 * Atomically leases due deliveries so the endpoint and the retry Worker never
 * work on the same one at once. Expired leases (a crashed run) are reclaimed.
 */
export async function claimDueDeliveries(
  db: D1Database,
  now: Date,
  options: { leaseSeconds: number; limit: number; inquiryId?: string },
): Promise<{ inquiryId: string; channel: Channel; attempts: number }[]> {
  const nowIso = now.toISOString();
  const leaseUntil = new Date(now.getTime() + options.leaseSeconds * 1000).toISOString();
  const scope = options.inquiryId ? 'AND inquiry_id = ?' : '';
  const params = options.inquiryId ? [nowIso, nowIso, options.inquiryId] : [nowIso, nowIso];
  const { results } = await db
    .prepare(
      `UPDATE deliveries
         SET status = 'running', lease_until = ?, attempts = attempts + 1, updated_at = ?
       WHERE rowid IN (
         SELECT rowid FROM deliveries
          WHERE ((status = 'pending' AND next_attempt_at <= ?) OR (status = 'running' AND lease_until < ?))
          ${scope}
          ORDER BY next_attempt_at
          LIMIT ?)
       RETURNING inquiry_id, channel, attempts`,
    )
    .bind(leaseUntil, nowIso, ...params, options.limit)
    .all<{ inquiry_id: string; channel: Channel; attempts: number }>();
  return results.map((r) => ({ inquiryId: r.inquiry_id, channel: r.channel, attempts: r.attempts }));
}

export async function finishDelivery(
  db: D1Database,
  inquiryId: string,
  channel: Channel,
  outcome:
    | { status: 'done'; ref?: string }
    | { status: 'skipped'; reason: string }
    | { status: 'pending'; error: string; retryAt: Date }
    | { status: 'failed'; error: string },
  now: Date,
): Promise<void> {
  const ref = outcome.status === 'done' ? (outcome.ref ?? null) : null;
  const error =
    outcome.status === 'skipped' ? outcome.reason : 'error' in outcome ? outcome.error.slice(0, 300) : null;
  const next = outcome.status === 'pending' ? outcome.retryAt.toISOString() : now.toISOString();
  await db
    .prepare(
      `UPDATE deliveries
          SET status = ?, external_ref = COALESCE(?, external_ref), last_error = ?, next_attempt_at = ?,
              lease_until = NULL, updated_at = ?
        WHERE inquiry_id = ? AND channel = ?`,
    )
    .bind(outcome.status, ref, error, next, now.toISOString(), inquiryId, channel)
    .run();
}

/** delivered when every delivery finished, attention when any failed, otherwise received. */
export async function refreshInquiryStatus(db: D1Database, inquiryId: string): Promise<string> {
  const deliveries = await loadDeliveries(db, inquiryId);
  const status = deliveries.some((d) => d.status === 'failed')
    ? 'attention'
    : deliveries.every((d) => d.status === 'done' || d.status === 'skipped')
      ? 'delivered'
      : 'received';
  await db.prepare('UPDATE inquiries SET status = ? WHERE id = ?').bind(status, inquiryId).run();
  return status;
}

/**
 * Clears contact details older than the retention period. Inquiries with a
 * pending or failed delivery are kept until they are resolved, so a lead is
 * never lost before it reaches Notion.
 */
export async function purgeExpired(db: D1Database, now: Date, retentionDays: number): Promise<number> {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000).toISOString();
  const result = await db
    .prepare(
      `UPDATE inquiries
          SET payload = NULL, ip_hash = NULL, fingerprint = '', purged_at = ?
        WHERE created_at < ? AND purged_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM deliveries d
             WHERE d.inquiry_id = inquiries.id AND d.status IN ('pending', 'running', 'failed'))`,
    )
    .bind(now.toISOString(), cutoff)
    .run();
  return result.meta.changes ?? 0;
}
