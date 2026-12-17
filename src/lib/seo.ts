import { site, absoluteUrl } from '@/config/site';
import { business, pricingSettings } from '@/config/settings';

export interface Crumb {
  label: string;
  href: string;
}

export interface Faq {
  question: string;
  answer: string;
}

export type PageType = 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage';

type Origin = URL | undefined;

export function pageTitle(title: string | undefined, { isHome = false } = {}) {
  if (isHome && !title) return `${site.name}${site.titleSeparator}${business.tagline}`;
  if (!title) return site.name;
  return title.includes(site.name) ? title : `${title}${site.titleSeparator}${site.name}`;
}

export function canonicalUrl(pathname: string, origin: Origin) {
  const withSlash = pathname.endsWith('/') || /\.[a-z0-9]+$/i.test(pathname) ? pathname : `${pathname}/`;
  return absoluteUrl(withSlash, origin);
}

/*
 * JSON-LD builders. Only facts present in configuration or visible on the page
 * are emitted — no ratings, reviews, addresses or credentials are synthesised.
 */

const organizationId = (origin: Origin) => absoluteUrl('/#organization', origin);
const websiteId = (origin: Origin) => absoluteUrl('/#website', origin);

function areaServed() {
  const { region, state } = business.serviceArea;
  return { '@type': 'Place', name: `${region}, ${state}` };
}

export function organizationJsonLd(origin: Origin) {
  const sameAs = [business.social.linkedin].filter(Boolean);
  const contact = business.email || business.phone;
  return {
    // A LocalBusiness subtype only once Google Business Profile eligibility is confirmed.
    '@type': business.googleBusinessProfileEligible
      ? ['Organization', 'ProfessionalService']
      : 'Organization',
    '@id': organizationId(origin),
    name: business.name,
    ...(business.legalName ? { legalName: business.legalName } : {}),
    url: absoluteUrl('/', origin),
    logo: absoluteUrl('/brand/oakfellow-icon-on-light.png', origin),
    description: business.description,
    slogan: business.tagline,
    areaServed: areaServed(),
    ...(business.email ? { email: business.email } : {}),
    ...(business.phone ? { telephone: business.phone } : {}),
    ...(contact
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'sales',
            ...(business.email ? { email: business.email } : {}),
            ...(business.phone ? { telephone: business.phone } : {}),
            areaServed: areaServed(),
            availableLanguage: 'en',
          },
        }
      : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export function websiteJsonLd(origin: Origin) {
  return {
    '@type': 'WebSite',
    '@id': websiteId(origin),
    name: business.name,
    url: absoluteUrl('/', origin),
    publisher: { '@id': organizationId(origin) },
    inLanguage: site.locale,
  };
}

export function breadcrumbJsonLd(crumbs: Crumb[], origin: Origin) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.label,
      item: absoluteUrl(c.href, origin),
    })),
  };
}

export function webPageJsonLd(
  {
    type = 'WebPage',
    title,
    description,
    url,
    dateModified,
    mainEntityId,
    aboutOrganization = false,
  }: {
    type?: PageType;
    title: string;
    description: string;
    url: string;
    dateModified?: Date;
    mainEntityId?: string;
    aboutOrganization?: boolean;
  },
  origin: Origin,
) {
  return {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name: title,
    description,
    isPartOf: { '@id': websiteId(origin) },
    inLanguage: site.locale,
    ...(dateModified ? { dateModified: dateModified.toISOString().slice(0, 10) } : {}),
    ...(mainEntityId ? { mainEntity: { '@id': mainEntityId } } : {}),
    ...(aboutOrganization ? { about: { '@id': organizationId(origin) } } : {}),
  };
}

export function serviceJsonLd(
  {
    url,
    name,
    serviceType,
    description,
    category,
    pricing,
  }: {
    url: string;
    name: string;
    serviceType: string;
    description: string;
    category: string;
    /** Only public pricing (see lib/pricing). */
    pricing?: { from: number; to: number; unit: string };
  },
  origin: Origin,
) {
  const currency = pricingSettings.currency;
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    url,
    name,
    serviceType,
    category,
    description,
    provider: { '@id': organizationId(origin) },
    areaServed: areaServed(),
    ...(pricing
      ? {
          offers: {
            '@type': 'Offer',
            url,
            priceCurrency: currency,
            description: `Typical project range, ${pricing.unit}. Fixed price confirmed in writing after scoping.`,
            priceSpecification: {
              '@type': 'PriceSpecification',
              priceCurrency: currency,
              minPrice: pricing.from,
              maxPrice: pricing.to,
            },
          },
        }
      : {}),
  };
}

/** The firm's services as offered in one city; no address or local office is implied. */
export function localAreaJsonLd(
  { url, city, state, description }: { url: string; city: string; state: string; description: string },
  origin: Origin,
) {
  return {
    '@type': 'Service',
    '@id': `${url}#service`,
    url,
    name: `Finance, data and operations services in ${city}, ${state}`,
    description,
    provider: { '@id': organizationId(origin) },
    areaServed: {
      '@type': 'City',
      name: city,
      containedInPlace: { '@type': 'State', name: state },
    },
  };
}

/** Must be built from the same array the page renders, so markup always matches visible text. */
export function faqJsonLd(faqs: Faq[], url: string) {
  return {
    '@type': 'FAQPage',
    '@id': `${url}#faq`,
    url,
    isPartOf: { '@id': `${url}#webpage` },
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}

export function graph(...nodes: object[]) {
  return { '@context': 'https://schema.org', '@graph': nodes };
}
