import { policy } from './config.ts';
import type { D1Database } from './d1.ts';
import { DeliveryError } from './http.ts';
import { logEvent, redact } from './log.ts';
import {
  CHANNEL_ORDER,
  claimDueDeliveries,
  finishDelivery,
  loadDeliveries,
  loadInquiry,
  refreshInquiryStatus,
  type Channel,
  type Inquiry,
} from './store.ts';

export type DeliveryResult = { status: 'done'; ref?: string } | { status: 'skipped'; reason: string };

export interface DeliveryContext {
  now: Date;
  /** External references from deliveries already completed for this inquiry. */
  refs: Partial<Record<Channel, string>>;
}

export type Adapter = (inquiry: Inquiry, ctx: DeliveryContext) => Promise<DeliveryResult>;
export type Adapters = Record<Channel, Adapter>;

/** Rules that apply whichever adapter is in use. */
export function skipReason(channel: Channel, inquiry: Inquiry, now: Date): string | null {
  if (channel === 'acknowledge') {
    if (!inquiry.verified) return 'unverified';
    const ageHours = (now.getTime() - new Date(inquiry.createdAt).getTime()) / 3_600_000;
    if (ageHours > policy.acknowledgeMaxAgeHours) return 'stale';
  }
  if (channel === 'mailerlite') {
    if (!inquiry.marketingConsent) return 'no consent';
    // Double opt-in emails the address, so an unproven submitter could aim it at anyone.
    if (!inquiry.verified) return 'unverified';
  }
  return null;
}

export interface DeliverySummary {
  done: number;
  skipped: number;
  retrying: number;
  failed: number;
}

/**
 * Delivers everything that is due: one inquiry right after it is submitted,
 * or every due delivery when called from the scheduled retry Worker.
 */
export async function processDeliveries(
  db: D1Database,
  adapters: Adapters,
  options: { now?: Date; inquiryId?: string; limit?: number } = {},
): Promise<DeliverySummary> {
  const now = options.now ?? new Date();
  const summary: DeliverySummary = { done: 0, skipped: 0, retrying: 0, failed: 0 };
  const claimed = await claimDueDeliveries(db, now, {
    leaseSeconds: policy.leaseSeconds,
    limit: options.limit ?? 25,
    inquiryId: options.inquiryId,
  });

  const byInquiry = new Map<string, typeof claimed>();
  for (const item of claimed) byInquiry.set(item.inquiryId, [...(byInquiry.get(item.inquiryId) ?? []), item]);

  for (const [inquiryId, items] of byInquiry) {
    const inquiry = await loadInquiry(db, inquiryId);
    const refs: DeliveryContext['refs'] = {};
    for (const d of await loadDeliveries(db, inquiryId)) {
      if (d.status === 'done' && d.externalRef) refs[d.channel] = d.externalRef;
    }
    items.sort((a, b) => CHANNEL_ORDER.indexOf(a.channel) - CHANNEL_ORDER.indexOf(b.channel));

    for (const { channel, attempts } of items) {
      const reason = inquiry ? skipReason(channel, inquiry, now) : 'purged';
      if (!inquiry || reason) {
        await finishDelivery(db, inquiryId, channel, { status: 'skipped', reason: reason ?? 'purged' }, now);
        summary.skipped++;
        logEvent('delivery_skipped', { id: inquiryId, channel, reason });
        continue;
      }
      try {
        const result = await adapters[channel](inquiry, { now, refs });
        if (result.status === 'done' && result.ref) refs[channel] = result.ref;
        await finishDelivery(db, inquiryId, channel, result, now);
        summary[result.status === 'done' ? 'done' : 'skipped']++;
        logEvent(`delivery_${result.status}`, {
          id: inquiryId,
          channel,
          attempts,
          reason: result.status === 'skipped' ? result.reason : undefined,
        });
      } catch (error) {
        const failure = error instanceof DeliveryError ? error : new DeliveryError(redact(String(error)));
        const delays = policy.retryDelaysMinutes;
        if (failure.retryable && attempts <= delays.length) {
          const retryAt = new Date(now.getTime() + delays[attempts - 1]! * 60_000);
          await finishDelivery(
            db,
            inquiryId,
            channel,
            { status: 'pending', error: failure.message, retryAt },
            now,
          );
          summary.retrying++;
          logEvent('delivery_retry', { id: inquiryId, channel, attempts, error: failure.message });
        } else {
          await finishDelivery(db, inquiryId, channel, { status: 'failed', error: failure.message }, now);
          summary.failed++;
          logEvent('delivery_failed', { id: inquiryId, channel, attempts, error: failure.message });
        }
      }
    }
    await refreshInquiryStatus(db, inquiryId);
  }
  return summary;
}
