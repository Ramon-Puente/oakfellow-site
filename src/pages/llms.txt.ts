import type { APIRoute } from 'astro';
import { absoluteUrl } from '@/config/site';
import { business } from '@/config/settings';
import { corePages } from '@/config/pages';
import { notOffered } from '@/data/company';
import { serviceAreaLine } from '@/lib/business';
import { getIndexablePages, type IndexablePage } from '@/lib/indexing';

/*
 * Supplementary plain-text directory for AI tools (llmstxt.org). It is not a
 * ranking factor and never replaces the sitemap; it lists the same indexable
 * pages with the facts an assistant most often needs to describe the firm.
 */
export const GET: APIRoute = async ({ site }) => {
  const pages = await getIndexablePages();
  const link = (page: IndexablePage) =>
    `- [${page.title}](${absoluteUrl(page.path, site)})${page.description ? `: ${page.description}` : ''}`;
  const section = (group: IndexablePage['group']) => {
    const items = pages.filter((p) => p.group === group);
    return items.length ? [`## ${group}`, '', ...items.map(link), ''] : [];
  };

  const facts = [
    serviceAreaLine(),
    'Work is delivered as clearly scoped projects with a fixed price agreed in writing before work begins.',
    `${business.name} is not a CPA firm and does not provide ${notOffered.map((s) => s.toLowerCase()).join('; ')}.`,
    `To request a quote: ${absoluteUrl(corePages.quote.path, site)}`,
    ...(business.email ? [`Email: ${business.email}`] : []),
  ];

  const body = [
    `# ${business.name}`,
    '',
    `> ${business.description}`,
    '',
    ...facts.map((fact) => `- ${fact}`),
    '',
    ...section('Services'),
    ...section('Industries'),
    ...section('Service area'),
    ...section('Company'),
  ].join('\n');

  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
