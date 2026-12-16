// Plain JS so astro.config.mjs, Astro components, scripts and tests can import it.

/** Canonical origin used for preview and production builds when SITE_URL is not set. */
export const PRODUCTION_URL = 'https://oakfellowco.com';

/** Paths that must never be indexed or listed in the sitemap. Prefix match. */
export const NOINDEX_PATHS = ['/brand/', '/contact/thank-you/', '/contact/not-sent/', '/404/'];

/** Paths crawlers have no reason to request (server functions). */
export const DISALLOW_PATHS = ['/api/'];
