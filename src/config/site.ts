import { SITE_ENV } from 'astro:env/client';
import { business } from './settings';

export const site = {
  name: business.name,
  locale: 'en-US',
  language: 'en',
  titleSeparator: ' | ',
  defaultDescription: business.description,
  defaultOgImage: '/og/default.png',
  ogImageAlt: `${business.name} — ${business.tagline}`,
  themeColor: '#263E33',
} as const;

export const env = {
  name: SITE_ENV,
  isProduction: SITE_ENV === 'production',
  /** Drafts render (with a banner) everywhere except production. */
  showDrafts: SITE_ENV !== 'production',
  /** Only production is indexable; previews and local builds are noindex. */
  indexable: SITE_ENV === 'production',
} as const;

/** Build an absolute URL on the canonical origin (Astro `site`). */
export function absoluteUrl(pathOrUrl: string, origin: URL | string | undefined): string {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
  if (!origin) throw new Error('astro.config `site` must be set to build absolute URLs.');
  return new URL(pathOrUrl, origin).toString();
}
