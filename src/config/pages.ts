/*
 * Registry of fixed (non-collection) routes. `ready` flips to true when the
 * page is built. Navigation omits pages that are not ready in production and
 * shows them as "planned" links elsewhere so the full structure can be
 * reviewed. Collection routes (services, locations, …) are derived from content.
 */

import { legalDocuments } from './legal';

export interface CorePage {
  path: string;
  label: string;
  ready: boolean;
}

export const corePages = {
  home: { path: '/', label: 'Home', ready: true },
  services: { path: '/services/', label: 'Services', ready: true },
  about: { path: '/about/', label: 'About', ready: true },
  team: { path: '/team/', label: 'Team', ready: true },
  process: { path: '/our-process/', label: 'Our process', ready: true },
  pricing: { path: '/pricing/', label: 'Pricing', ready: true },
  industries: { path: '/industries/', label: 'Industries', ready: false },
  locations: { path: '/locations/', label: 'Service area', ready: false },
  resources: { path: '/resources/', label: 'Resources', ready: false },
  tools: { path: '/tools/', label: 'Business tools', ready: false },
  caseStudies: { path: '/case-studies/', label: 'Case studies', ready: false },
  contact: { path: '/contact/', label: 'Contact', ready: true },
  quote: { path: '/contact/', label: 'Request a quote', ready: true },
  privacy: { path: '/privacy/', label: 'Privacy', ready: legalDocuments.privacy.reviewed },
  terms: { path: '/terms/', label: 'Terms', ready: legalDocuments.terms.reviewed },
} as const satisfies Record<string, CorePage>;

export type CorePageKey = keyof typeof corePages;
