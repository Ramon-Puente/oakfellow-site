import type { APIRoute } from 'astro';
import { absoluteUrl } from '@/config/site';
import { getIndexablePages } from '@/lib/indexing';
import { isoDate } from '@/lib/format';

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// lastmod is only emitted when an entry records a real update date.
export const GET: APIRoute = async ({ site }) => {
  const pages = await getIndexablePages();
  const urls = pages.map((page) =>
    [
      '  <url>',
      `    <loc>${escapeXml(absoluteUrl(page.path, site))}</loc>`,
      ...(page.lastmod ? [`    <lastmod>${isoDate(page.lastmod)}</lastmod>`] : []),
      '  </url>',
    ].join('\n'),
  );
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
