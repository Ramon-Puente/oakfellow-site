import { corePages, type CorePageKey } from './pages';
import { env } from './site';

export interface NavLink {
  label: string;
  href: string;
  /** Page not built yet: rendered outside production as a review aid. */
  planned?: boolean;
}

export const serviceCategories = {
  finance: {
    label: 'Finance',
    description: 'Clean books and a clear view of cash.',
  },
  data: {
    label: 'Data',
    description: 'Numbers that agree and dashboards you trust.',
  },
  operations: {
    label: 'Operations',
    description: 'Spreadsheets and reports that run themselves.',
  },
} as const;

export type ServiceCategory = keyof typeof serviceCategories;

/** A link to a core page, or null when the page is not ready in production. */
export function link(key: CorePageKey, label?: string): NavLink | null {
  const page = corePages[key];
  if (page.ready) return { label: label ?? page.label, href: page.path };
  if (env.isProduction) return null;
  return { label: label ?? page.label, href: page.path, planned: true };
}

const compact = (links: (NavLink | null)[]) => links.filter((l): l is NavLink => l !== null);

/** Header links after the Services dropdown. */
export const primaryNav = compact([
  link('industries'),
  link('process'),
  link('pricing'),
  link('resources'),
  link('about'),
]);

export const headerCta = link('quote');

export const footerNav = {
  company: compact([
    link('about'),
    link('team'),
    link('process'),
    link('pricing'),
    link('caseStudies'),
    link('contact'),
  ]),
  explore: compact([link('industries'), link('locations'), link('resources'), link('tools')]),
  legal: compact([link('privacy'), link('terms')]),
};
