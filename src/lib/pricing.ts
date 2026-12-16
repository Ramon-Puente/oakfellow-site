import type { CollectionEntry } from 'astro:content';
import { pricingSettings } from '@/config/settings';

export type PublicPricing = NonNullable<CollectionEntry<'services'>['data']['pricing']>;

/**
 * The only place that decides whether a price may be shown. A range is public
 * when the global "Publish price ranges" setting and the service's own
 * "Publish this range" flag are both on. Pages, cards, structured data and
 * llms.txt all go through here, so internal prices never leak.
 */
export function publicPricing(service: CollectionEntry<'services'>): PublicPricing | undefined {
  const pricing = service.data.pricing;
  return pricingSettings.showPricing && pricing?.public ? pricing : undefined;
}
