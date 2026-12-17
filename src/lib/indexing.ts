import { getCollection } from 'astro:content';
import { corePages } from '@/config/pages';
import { legalDocuments, type LegalKey } from '@/config/legal';
import { NOINDEX_PATHS } from '@/config/indexing.mjs';
import { pageSeo } from '@/config/settings';
import { formatRange } from '@/lib/format';
import { industryPath, localServicePath, locationPath, servicePath } from '@/lib/content';
import { publicPricing } from '@/lib/pricing';

export interface IndexablePage {
  path: string;
  title: string;
  description: string;
  group: 'Company' | 'Services' | 'Industries' | 'Service area';
  lastmod?: Date;
}

export const isNoindexPath = (path: string) => NOINDEX_PATHS.some((p) => path.startsWith(p));

/**
 * Every page that may appear in search: built, published, not noindex. The
 * sitemap, llms.txt and IndexNow all read from here. Drafts and review entries
 * are excluded in every environment, so previews show exactly what production
 * will list. New collection routes are added here when their pages are built.
 */
export async function getIndexablePages(): Promise<IndexablePage[]> {
  const pages: IndexablePage[] = [];
  const seen = new Set<string>();

  for (const [key, page] of Object.entries(corePages)) {
    if (!page.ready || seen.has(page.path) || isNoindexPath(page.path)) continue;
    seen.add(page.path);
    const seo = pageSeo[key as keyof typeof pageSeo];
    const legal = key in legalDocuments ? legalDocuments[key as LegalKey] : undefined;
    pages.push({
      path: page.path,
      title: seo?.title ?? legal?.title ?? page.label,
      description: seo?.description ?? legal?.description ?? '',
      group: 'Company',
    });
  }

  const services = await getCollection(
    'services',
    ({ data }) => data.status === 'published' && !data.seo.noindex,
  );
  services.sort((a, b) => a.data.order - b.data.order);
  for (const service of services) {
    const pricing = publicPricing(service);
    const price = pricing ? ` Typical project: ${formatRange(pricing.from, pricing.to)}.` : '';
    pages.push({
      path: servicePath(service.id),
      title: service.data.navLabel,
      description: `${service.data.summary}${price}`,
      group: 'Services',
      lastmod: service.data.updatedAt,
    });
  }

  const indexable = ({ data }: { data: { status: string; seo: { noindex: boolean } } }) =>
    data.status === 'published' && !data.seo.noindex;

  const industries = await getCollection('industries', indexable);
  industries.sort((a, b) => a.data.order - b.data.order);
  for (const industry of industries) {
    pages.push({
      path: industryPath(industry.id),
      title: industry.data.navLabel,
      description: industry.data.summary,
      group: 'Industries',
      lastmod: industry.data.updatedAt,
    });
  }

  const locations = await getCollection('locations', indexable);
  locations.sort((a, b) => a.data.order - b.data.order);
  const publishedLocations = new Set(locations.map((l) => l.id));
  for (const location of locations) {
    pages.push({
      path: locationPath(location.id),
      title: `${location.data.city}, ${location.data.state}`,
      description: location.data.summary,
      group: 'Service area',
      lastmod: location.data.updatedAt,
    });
  }

  const publishedServices = new Set(services.map((s) => s.id));
  const localServices = await getCollection(
    'localServices',
    (e) =>
      indexable(e) && publishedLocations.has(e.data.location.id) && publishedServices.has(e.data.service.id),
  );
  for (const page of localServices) {
    pages.push({
      path: localServicePath(page.data.location.id, page.data.service.id),
      title: page.data.title,
      description: page.data.summary,
      group: 'Service area',
      lastmod: page.data.updatedAt,
    });
  }

  return pages;
}
