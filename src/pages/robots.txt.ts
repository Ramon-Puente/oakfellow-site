import type { APIRoute } from 'astro';
import { absoluteUrl, env } from '@/config/site';
import { crawlerSettings } from '@/config/settings';
import { DISALLOW_PATHS } from '@/config/indexing.mjs';
import { buildRobotsTxt } from '@/lib/robots.mjs';

export const GET: APIRoute = ({ site }) =>
  new Response(
    buildRobotsTxt({
      indexable: env.indexable,
      allowSearch: crawlerSettings.allowSearchCrawlers,
      allowTraining: crawlerSettings.allowAiTrainingCrawlers,
      sitemapUrl: absoluteUrl('/sitemap.xml', site),
      disallow: DISALLOW_PATHS,
    }),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
