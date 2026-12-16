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
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "form-action 'self'",
        "base-uri 'self'",
        "object-src 'none'",
      ],
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
