import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/*
 * Content schemas. Zod validates every entry at build time; cross-entry and
 * publish-readiness rules (completeness, duplicates, placeholders, sources)
 * live in scripts/audit-content.mjs because they need to see all entries.
 *
 * Files whose name starts with "_" are ignored (used for folder READMEs).
 */

const entries = (collection: string) =>
  glob({ base: `./src/content/${collection}`, pattern: '**/[^_]*.{md,mdx}' });

/**
 * Pages CMS stores references as repo paths ("src/content/services/x.md");
 * Astro expects the entry id ("x"). Both forms are accepted.
 */
const toEntryId = (value: unknown) =>
  typeof value === 'string' ? value.replace(/^.*\//, '').replace(/\.mdx?$/, '') : value;
const ref = <C extends Parameters<typeof reference>[0]>(collection: C) =>
  z.preprocess(toEntryId, reference(collection));

/** Form editors can save a cleared optional field as '' or null; both mean "not set". */
const isBlank = (value: unknown) => value === '' || value === null;
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (isBlank(value) ? undefined : value), schema.optional());

const status = z.enum(['draft', 'review', 'published']).default('draft');

const seo = z.object({
  /** Overrides the <title>; defaults to the entry title. Brand suffix is added automatically. */
  title: optional(z.string().max(65)),
  description: z.string().min(50).max(170),
  /** One search-intent theme per page; duplicates across published pages fail the audit. */
  primaryKeyword: z.string().min(3),
  secondaryKeywords: z.array(z.string()).default([]),
  noindex: z.boolean().default(false),
});

const titledText = z.object({ title: z.string().min(2), description: z.string().min(10) });
const faq = z.object({ question: z.string().min(8), answer: z.string().min(20) });
const source = z.object({
  title: z.string().min(3),
  publisher: z.string().min(2),
  url: z.url(),
  accessed: z.coerce.date(),
});

const imageField = <T extends z.ZodType>(image: () => T) =>
  z.object({ src: image(), alt: z.string().min(5), credit: optional(z.string()) });
/** An image object whose src was cleared in the CMS counts as no image. */
const optionalImage = <T extends z.ZodType>(image: () => T) =>
  z.preprocess(
    (value) => (isBlank(value) || isBlank((value as { src?: unknown } | undefined)?.src) ? undefined : value),
    imageField(image).optional(),
  );

const services = defineCollection({
  loader: entries('services'),
  schema: ({ image }) =>
    z.object({
      status,
      title: z.string().min(5),
      navLabel: z.string().min(3).max(32),
      summary: z.string().min(30).max(220),
      category: z.enum(['finance', 'data', 'operations']),
      order: z.number().int().default(100),
      seo,
      headline: optional(z.string().min(10)),
      problem: optional(z.string()),
      symptoms: z.array(z.string()).default([]),
      useCases: z.array(titledText).default([]),
      deliverables: z.array(titledText).default([]),
      process: z.array(titledText).default([]),
      clientResponsibilities: z.array(z.string()).default([]),
      pricing: z.preprocess(
        (value) => {
          const p = value as { from?: unknown; to?: unknown } | null | undefined;
          return isBlank(p) || (isBlank(p?.from) && isBlank(p?.to)) ? undefined : value;
        },
        z
          .object({
            from: z.number().int().positive(),
            to: z.number().int().positive(),
            unit: optional(z.string()).transform((unit) => unit ?? 'per project'),
            note: optional(z.string()),
            /** Shown publicly only when this and the global showPricing setting are both on. */
            public: z.boolean().default(false),
          })
          .refine((p) => p.from <= p.to, 'pricing.from must be ≤ pricing.to')
          .optional(),
      ),
      sampleDeliverables: z.array(titledText.extend({ image: optionalImage(image) })).default([]),
      capabilities: z.array(z.string()).default([]),
      faqs: z.array(faq).default([]),
      related: z.array(ref('services')).default([]),
      image: optionalImage(image),
      updatedAt: optional(z.coerce.date()),
    }),
});

const industries = defineCollection({
  loader: entries('industries'),
  schema: ({ image }) =>
    z.object({
      status,
      title: z.string().min(5),
      navLabel: z.string().min(3).max(40),
      summary: z.string().min(30).max(220),
      order: z.number().int().default(100),
      seo,
      problems: z.array(titledText).default([]),
      workflows: z.array(titledText).default([]),
      examples: z
        .array(titledText.extend({ kind: z.enum(['illustrative', 'client']).default('illustrative') }))
        .default([]),
      services: z.array(ref('services')).default([]),
      faqs: z.array(faq).default([]),
      image: optionalImage(image),
      updatedAt: optional(z.coerce.date()),
    }),
});

const locations = defineCollection({
  loader: entries('locations'),
  schema: ({ image }) =>
    z.object({
      status,
      city: z.string().min(2),
      state: z.string().length(2).default('CA'),
      tier: z.enum(['primary', 'secondary']),
      summary: z.string().min(30).max(220),
      order: z.number().int().default(100),
      seo,
      localIndustries: z.array(titledText).default([]),
      businessProblems: z.array(titledText).default([]),
      serviceDelivery: optional(z.string()),
      services: z.array(ref('services')).default([]),
      sources: z.array(source).default([]),
      faqs: z.array(faq).default([]),
      nearby: z.array(ref('locations')).default([]),
      image: optionalImage(image),
      updatedAt: optional(z.coerce.date()),
    }),
});

/** City + service pages. Written individually and only with evidence of distinct demand. */
const localServices = defineCollection({
  loader: entries('local-services'),
  schema: z.object({
    status,
    location: ref('locations'),
    service: ref('services'),
    title: z.string().min(10),
    summary: z.string().min(30).max(220),
    seo,
    demandEvidence: optional(z.string()),
    sources: z.array(source).default([]),
    faqs: z.array(faq).default([]),
    updatedAt: optional(z.coerce.date()),
  }),
});

const articles = defineCollection({
  loader: entries('articles'),
  schema: ({ image }) =>
    z.object({
      status,
      title: z.string().min(10),
      summary: z.string().min(30).max(240),
      category: z.enum(['bookkeeping', 'spreadsheets', 'reporting', 'cash-flow', 'data', 'operations']),
      seo,
      author: optional(ref('team')),
      publishedAt: optional(z.coerce.date()),
      updatedAt: optional(z.coerce.date()),
      /** Financial/bookkeeping content must be reviewed before it can publish. */
      financialContent: z.boolean().default(false),
      reviewStatus: z.enum(['unreviewed', 'reviewed']).default('unreviewed'),
      reviewedAt: optional(z.coerce.date()),
      relatedServices: z.array(ref('services')).default([]),
      sources: z.array(source).default([]),
      image: optionalImage(image),
    }),
});

const resources = defineCollection({
  loader: entries('resources'),
  schema: ({ image }) =>
    z.object({
      status,
      title: z.string().min(5),
      summary: z.string().min(30).max(220),
      seo,
      file: z.string().regex(/^\/downloads\//, 'Files live under /public/downloads/'),
      format: z.enum(['xlsx', 'pdf', 'docx', 'csv']),
      gating: z.enum(['none', 'optional', 'required']).default('optional'),
      mailerliteGroup: optional(z.string()),
      relatedServices: z.array(ref('services')).default([]),
      relatedArticles: z.array(ref('articles')).default([]),
      image: optionalImage(image),
      updatedAt: optional(z.coerce.date()),
    }),
});

const tools = defineCollection({
  loader: entries('tools'),
  schema: z.object({
    status,
    title: z.string().min(5),
    summary: z.string().min(30).max(220),
    seo,
    /** Key into the calculator registry (Phase 6). */
    calculator: z.string().min(2),
    assumptions: z.array(z.string()).default([]),
    limitations: z.array(z.string()).default([]),
    faqs: z.array(faq).default([]),
    relatedServices: z.array(ref('services')).default([]),
    relatedArticles: z.array(ref('articles')).default([]),
    updatedAt: optional(z.coerce.date()),
  }),
});

const caseStudies = defineCollection({
  loader: entries('case-studies'),
  schema: ({ image }) =>
    z.object({
      status,
      title: z.string().min(10),
      summary: z.string().min(30).max(240),
      seo,
      /**
       * illustrative: a demonstration, always labelled as such.
       * prior-experience: anonymised work from before Oakfellow; needs founder approval.
       * client: an actual Oakfellow engagement; needs client approval.
       */
      type: z.enum(['illustrative', 'prior-experience', 'client']),
      approved: z.boolean().default(false),
      industry: optional(ref('industries')),
      services: z.array(ref('services')).default([]),
      challenge: optional(z.string()),
      approach: optional(z.string()),
      outcome: optional(z.string()),
      image: optionalImage(image),
      publishedAt: optional(z.coerce.date()),
    }),
});

const team = defineCollection({
  loader: entries('team'),
  schema: ({ image }) =>
    z.object({
      name: z.string().min(2),
      role: z.string().min(2),
      /**
       * public: name, photo and full bio.
       * role-only: role and anonymousBio only — no name, photo or links.
       * hidden: not shown anywhere.
       */
      visibility: z.enum(['public', 'role-only', 'hidden']).default('role-only'),
      anonymousBio: z.string().min(30),
      photo: optionalImage(image),
      expertise: z.array(z.string()).default([]),
      credentials: z
        .array(
          z.object({
            name: z.string().min(2),
            issuer: z.string().min(2),
            year: optional(z.number().int()),
            /** Unverified credentials are never rendered. */
            verified: z.boolean().default(false),
          }),
        )
        .default([]),
      linkedin: optional(z.url()),
      isAuthor: z.boolean().default(false),
      order: z.number().int().default(100),
    }),
});

const testimonials = defineCollection({
  loader: entries('testimonials'),
  schema: z.object({
    quote: z.string().min(20),
    name: z.string().min(2),
    role: optional(z.string()),
    company: optional(z.string()),
    /** Both must be true before a testimonial can appear anywhere. */
    approved: z.boolean().default(false),
    consentOnFile: z.boolean().default(false),
    /** How and when the testimonial was obtained, for the record. */
    source: z.string().min(5),
    date: z.coerce.date(),
    services: z.array(ref('services')).default([]),
  }),
});

export const collections = {
  services,
  industries,
  locations,
  localServices,
  articles,
  resources,
  tools,
  caseStudies,
  team,
  testimonials,
};
