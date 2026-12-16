// @ts-check
import { defineConfig, envField, fontProviders } from 'astro/config';
import { loadEnv } from 'vite';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import { PRODUCTION_URL } from './src/config/indexing.mjs';

const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
const SITE_ENV = env.SITE_ENV ?? 'development';
const SITE_URL = env.SITE_URL || (SITE_ENV === 'development' ? 'http://localhost:4321' : PRODUCTION_URL);

const localFonts = fontProviders.npm({ remote: false });

// Third-party hosts are allowed by the CSP only when their integration is configured.
// Analytics load on production builds only (see BaseLayout).
const turnstile = Boolean(env.PUBLIC_TURNSTILE_SITE_KEY);
const ga4 = SITE_ENV === 'production' && Boolean(env.PUBLIC_GA4_MEASUREMENT_ID);
const cfBeacon = SITE_ENV === 'production' && Boolean(env.PUBLIC_CF_WEB_ANALYTICS_TOKEN);
/** @param {(string | false)[]} entries */
const hosts = (...entries) => entries.filter(Boolean).join(' ');
const scriptHosts = [
  turnstile && 'https://challenges.cloudflare.com',
  ga4 && 'https://www.googletagmanager.com',
  cfBeacon && 'https://static.cloudflareinsights.com',
].filter((h) => typeof h === 'string');
const googleAnalytics =
  'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com';

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  // Shiki's inline styles are incompatible with the CSP; the site has no code samples.
  markdown: {
    syntaxHighlight: false,
  },
  integrations: [mdx()],
  fonts: [
    {
      provider: localFonts,
      name: 'Inter Variable',
      cssVariable: '--font-inter',
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['system-ui', 'sans-serif'],
      options: { package: '@fontsource-variable/inter' },
    },
    {
      provider: localFonts,
      name: 'Source Serif 4 Variable',
      cssVariable: '--font-source-serif',
      weights: ['200 900'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['Georgia', 'serif'],
      options: { package: '@fontsource-variable/source-serif-4' },
    },
    {
      provider: localFonts,
      name: 'Libre Baskerville',
      cssVariable: '--font-libre-baskerville',
      weights: [400, 700],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['Georgia', 'serif'],
      options: { package: '@fontsource/libre-baskerville' },
    },
  ],
  env: {
    schema: {
      SITE_ENV: envField.enum({
        context: 'client',
        access: 'public',
        values: ['development', 'preview', 'production'],
        default: 'development',
      }),
      PUBLIC_GA4_MEASUREMENT_ID: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_CF_WEB_ANALYTICS_TOKEN: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_TURNSTILE_SITE_KEY: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_SCHEDULING_URL: envField.string({ context: 'client', access: 'public', optional: true }),
      GOOGLE_SITE_VERIFICATION: envField.string({ context: 'server', access: 'public', optional: true }),
      BING_SITE_VERIFICATION: envField.string({ context: 'server', access: 'public', optional: true }),
      INDEXNOW_KEY: envField.string({ context: 'server', access: 'public', optional: true }),
    },
  },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        `img-src ${hosts("'self' data:", ga4 && googleAnalytics)}`,
        "font-src 'self'",
        `connect-src ${hosts("'self'", ga4 && googleAnalytics, cfBeacon && 'https://cloudflareinsights.com')}`,
        `frame-src ${turnstile ? 'https://challenges.cloudflare.com' : "'none'"}`,
        "form-action 'self'",
        "base-uri 'self'",
        "object-src 'none'",
      ],
      scriptDirective: {
        resources: ["'self'", ...scriptHosts],
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
    // `astro dev` cannot run Pages Functions; forward the form to `npm run dev:api`.
    server: {
      proxy: { '/api': 'http://127.0.0.1:8788' },
    },
  },
});
