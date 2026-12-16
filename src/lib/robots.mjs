// Plain JS so the unit tests can import it without the Astro toolchain.

/**
 * Crawlers whose purpose is collecting content to train AI models. Search
 * engines and AI answer crawlers (Googlebot, Bingbot, OAI-SearchBot,
 * Claude-SearchBot, PerplexityBot, Applebot) are deliberately not listed:
 * blocking them removes the site from search and AI answers.
 * Sources (checked 2026-12-15): OpenAI, Anthropic, Google, Apple, Meta and
 * Common Crawl crawler documentation.
 */
export const AI_TRAINING_AGENTS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'meta-externalagent',
  'CCBot',
];

/** Shared training-preference token (IETF draft-kelley-aipref-training-preference-signal). */
export const TRAINING_PREFERENCE_TOKEN = '__usage_ai-training';

/**
 * @param {{
 *   indexable: boolean,
 *   allowSearch: boolean,
 *   allowTraining: boolean,
 *   sitemapUrl: string,
 *   disallow?: string[],
 * }} options
 */
export function buildRobotsTxt({ indexable, allowSearch, allowTraining, sitemapUrl, disallow = [] }) {
  const lines = ['# Generated at build time from src/data/settings/crawlers.json.', ''];

  if (!indexable || !allowSearch) {
    lines.push(
      indexable ? '# Search crawling is turned off in settings.' : '# Preview build: not for indexing.',
      'User-agent: *',
      'Disallow: /',
    );
    return `${lines.join('\n')}\n`;
  }

  lines.push(
    'User-agent: *',
    `Content-Signal: search=yes, ai-input=yes, ai-train=${allowTraining ? 'yes' : 'no'}`,
    'Allow: /',
    ...disallow.map((path) => `Disallow: ${path}`),
    '',
  );

  if (!allowTraining) {
    lines.push(
      '# AI training crawlers. Search engines and AI answer crawlers remain allowed above.',
      ...AI_TRAINING_AGENTS.map((agent) => `User-agent: ${agent}`),
      'Disallow: /',
      '',
    );
  }

  lines.push(`User-agent: ${TRAINING_PREFERENCE_TOKEN}`, allowTraining ? 'Allow: /' : 'Disallow: /', '');
  lines.push(`Sitemap: ${sitemapUrl}`);
  return `${lines.join('\n')}\n`;
}

/** IndexNow keys: 8–128 characters of a-z, A-Z, 0-9 and dashes. */
export const isValidIndexNowKey = (key) => typeof key === 'string' && /^[a-zA-Z0-9-]{8,128}$/.test(key);
