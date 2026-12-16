/*
 * Scheduled Worker: retries deliveries that failed (Notion, email,
 * MailerLite) and clears contact details after the retention period.
 * Pages Functions cannot run on a schedule, so this is deployed separately
 * with the same D1 database bound. See docs/LEAD_SYSTEM.md.
 */
import { createAdapters } from '../../src/lead/adapters/index.ts';
import { readConfig, type LeadEnv } from '../../src/lead/config.ts';
import type { D1Database } from '../../src/lead/d1.ts';
import { processDeliveries } from '../../src/lead/deliveries.ts';
import { logEvent } from '../../src/lead/log.ts';
import { pruneRateLimits, purgeExpired } from '../../src/lead/store.ts';

type Env = LeadEnv & { LEADS_DB: D1Database };

export async function runMaintenance(env: Env, now = new Date()) {
  const config = readConfig(env);
  const summary = await processDeliveries(env.LEADS_DB, createAdapters(config), { now, limit: 50 });
  const purged = await purgeExpired(env.LEADS_DB, now, config.retentionDays);
  await pruneRateLimits(env.LEADS_DB, now);
  logEvent('maintenance', { mode: config.mode, count: purged, status: JSON.stringify(summary) });
  return { ...summary, purged };
}

export default {
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    ctx.waitUntil(runMaintenance(env));
  },
  async fetch() {
    return new Response('Not found', { status: 404 });
  },
};
