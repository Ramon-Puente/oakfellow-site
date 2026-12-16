import {
  PUBLIC_CF_WEB_ANALYTICS_TOKEN,
  PUBLIC_GA4_MEASUREMENT_ID,
  PUBLIC_SCHEDULING_URL,
  PUBLIC_TURNSTILE_SITE_KEY,
} from 'astro:env/client';

/*
 * Public integration settings (safe to embed in HTML). Secrets for Notion,
 * MailerLite and email never appear here; they live in Cloudflare and are read
 * only by server functions (Phase 4).
 */
export const integrations = {
  analytics: {
    ga4MeasurementId: PUBLIC_GA4_MEASUREMENT_ID ?? null,
    cloudflareWebAnalyticsToken: PUBLIC_CF_WEB_ANALYTICS_TOKEN ?? null,
  },
  schedulingUrl: PUBLIC_SCHEDULING_URL ?? null,
  turnstileSiteKey: PUBLIC_TURNSTILE_SITE_KEY ?? null,
} as const;
