import { getCollection, type CollectionEntry } from 'astro:content';
import { env } from '@/config/site';
import { serviceCategories, type ServiceCategory } from '@/config/navigation';

type StatusCollection =
  | 'services'
  | 'industries'
  | 'locations'
  | 'localServices'
  | 'articles'
  | 'resources'
  | 'tools'
  | 'caseStudies';

/** Published entries; drafts and review entries are included outside production. */
export async function getVisible<C extends StatusCollection>(collection: C): Promise<CollectionEntry<C>[]> {
  const all = (await getCollection(collection)) as CollectionEntry<C>[];
  return all.filter((entry) => {
    const status = (entry.data as { status: string }).status;
    return status === 'published' || env.showDrafts;
  });
}

export const isDraft = (entry: { data: { status?: string } }) => entry.data.status !== 'published';

const byOrder = <T extends { data: { order?: number } }>(a: T, b: T) =>
  (a.data.order ?? 100) - (b.data.order ?? 100);

export async function getServices() {
  return (await getVisible('services')).sort(byOrder);
}

export async function getServicesByCategory() {
  const services = await getServices();
  return (Object.keys(serviceCategories) as ServiceCategory[])
    .map((key) => ({
      key,
      ...serviceCategories[key],
      services: services.filter((s) => s.data.category === key),
    }))
    .filter((group) => group.services.length > 0);
}

/** Resolve references, dropping any that are not visible in this build. */
export async function resolveServices(refs: { id: string }[]) {
  const visible = new Map((await getServices()).map((s) => [s.id, s]));
  return refs.map((r) => visible.get(r.id)).filter((s): s is CollectionEntry<'services'> => Boolean(s));
}

export const servicePath = (id: string) => `/services/${id}/`;
export const industryPath = (id: string) => `/industries/${id}/`;
export const locationPath = (id: string) => `/locations/${id}/`;
export const localServicePath = (location: string, service: string) => `/locations/${location}/${service}/`;

export async function getIndustries() {
  return (await getVisible('industries')).sort(byOrder);
}

/** Primary markets first, then by order. */
export async function getLocations() {
  const tier = { primary: 0, secondary: 1 };
  return (await getVisible('locations')).sort(
    (a, b) => tier[a.data.tier] - tier[b.data.tier] || byOrder(a, b),
  );
}

export async function resolveLocations(refs: { id: string }[]) {
  const visible = new Map((await getLocations()).map((l) => [l.id, l]));
  return refs.map((r) => visible.get(r.id)).filter((l): l is CollectionEntry<'locations'> => Boolean(l));
}

/** Industries that list this service, for cross-links from service pages. */
export async function industriesForService(serviceId: string) {
  return (await getIndustries()).filter((i) => i.data.services.some((s) => s.id === serviceId));
}

/**
 * City + service pages whose location and service are both visible in this
 * build, so a page never outlives the pages it links to.
 */
export async function getLocalServices() {
  const [entries, locations, services] = await Promise.all([
    getVisible('localServices'),
    getLocations(),
    getServices(),
  ]);
  const locationIds = new Set(locations.map((l) => l.id));
  const serviceIds = new Set(services.map((s) => s.id));
  return entries.filter((e) => locationIds.has(e.data.location.id) && serviceIds.has(e.data.service.id));
}

/** Team members that may appear publicly, in display order. */
export async function getTeam() {
  return (await getCollection('team', ({ data }) => data.visibility !== 'hidden')).sort(byOrder);
}

/** Testimonials are only ever shown when approved and consent is on file. */
export async function getTestimonials() {
  return getCollection('testimonials', ({ data }) => data.approved && data.consentOnFile);
}
