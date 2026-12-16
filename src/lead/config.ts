import { PRODUCTION_URL } from '../config/indexing.mjs';

/**
 * Runtime variables for the inquiry endpoint and the retry Worker. Secrets are
 * set in Cloudflare (or `.dev.vars` locally) and never reach the browser.
 */
export interface LeadEnv {
  SITE_URL?: string;
  /** `live` calls Notion, Resend and MailerLite; anything else uses mocks. */
  INTEGRATIONS_MODE?: string;
  /** Extra origins allowed to post the form, comma-separated (local dev proxy). */
  ALLOWED_ORIGINS?: string;
  TURNSTILE_SECRET_KEY?: string;
  NOTION_API_KEY?: string;
  NOTION_DATA_SOURCE_ID?: string;
  MAILERLITE_API_KEY?: string;
  MAILERLITE_GROUP_ID?: string;
  RESEND_API_KEY?: string;
  /** e.g. `Oakfellow <hello@oakfellowco.com>`; the domain must be verified in Resend. */
  EMAIL_FROM?: string;
  EMAIL_REPLY_TO?: string;
  /** Who is told about new inquiries, comma-separated. */
  NOTIFICATION_RECIPIENT?: string;
  /** Salt for hashing visitor IP addresses. */
  RATE_LIMIT_SALT?: string;
  /** Days before contact details are cleared from D1. */
  RETENTION_DAYS?: string;
}

export interface LeadConfig {
  mode: 'mock' | 'live';
  siteUrl: string;
  allowedOrigins: string[];
  turnstileSecret: string | null;
  notion: { apiKey: string; dataSourceId: string } | null;
  mailerlite: { apiKey: string; groupId: string | null } | null;
  email: { apiKey: string; from: string; replyTo: string | null } | null;
  notifyTo: string[];
  salt: string;
  retentionDays: number;
}

const value = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
const list = (v: string | undefined) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export function readConfig(env: LeadEnv): LeadConfig {
  const notionKey = value(env.NOTION_API_KEY);
  const notionSource = value(env.NOTION_DATA_SOURCE_ID);
  const mailerliteKey = value(env.MAILERLITE_API_KEY);
  const resendKey = value(env.RESEND_API_KEY);
  const from = value(env.EMAIL_FROM);
  const retention = Number.parseInt(env.RETENTION_DAYS ?? '', 10);
  return {
    mode: env.INTEGRATIONS_MODE === 'live' ? 'live' : 'mock',
    siteUrl: (value(env.SITE_URL) ?? PRODUCTION_URL).replace(/\/$/, ''),
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    turnstileSecret: value(env.TURNSTILE_SECRET_KEY),
    notion: notionKey && notionSource ? { apiKey: notionKey, dataSourceId: notionSource } : null,
    mailerlite: mailerliteKey ? { apiKey: mailerliteKey, groupId: value(env.MAILERLITE_GROUP_ID) } : null,
    email: resendKey && from ? { apiKey: resendKey, from, replyTo: value(env.EMAIL_REPLY_TO) } : null,
    notifyTo: list(env.NOTIFICATION_RECIPIENT),
    salt: value(env.RATE_LIMIT_SALT) ?? 'oakfellow-default-salt',
    retentionDays: Number.isFinite(retention) && retention > 0 ? retention : 90,
  };
}

/** Abuse and reliability limits. */
export const policy = {
  maxBodyBytes: 32_768,
  /** Faster than this from page load to submit is treated as a bot. */
  minFillMs: 3_000,
  /** Valid submissions per visitor per hour. */
  hourlyLimit: { verified: 6, unverified: 3 },
  /** Submissions without a Turnstile pass, across all visitors, per hour. */
  unverifiedGlobalHourlyLimit: 30,
  /** Same email and message within this window returns the original reference. */
  duplicateWindowHours: 24,
  /** Minutes to wait before each retry; after the last one the delivery is marked failed. */
  retryDelaysMinutes: [1, 5, 15, 60, 180, 360, 720, 1440],
  leaseSeconds: 120,
  /** Acknowledgments are not sent for inquiries older than this. */
  acknowledgeMaxAgeHours: 24,
  fetchTimeoutMs: 10_000,
} as const;
