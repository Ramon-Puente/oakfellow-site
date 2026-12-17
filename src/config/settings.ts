import { z } from 'astro/zod';
import businessJson from '@/data/settings/business.json';
import pricingJson from '@/data/settings/pricing.json';
import crawlersJson from '@/data/settings/crawlers.json';
import seoJson from '@/data/settings/seo.json';

/*
 * Founder-editable settings live as JSON in src/data/settings so Pages CMS
 * can edit them. They are validated here; an invalid file fails the build.
 * Empty strings mean "not provided yet" — the UI hides those fields and the
 * content audit blocks a production build for anything required at launch.
 */

/** A field cleared in the CMS may be saved as null or omitted; normalise to ''. */
const blankable = <T extends z.ZodType>(schema: T) => z.preprocess((value) => value ?? '', schema);
const optionalText = blankable(z.string().trim());

const businessSchema = z.object({
  name: z.string().min(1),
  legalName: optionalText,
  descriptor: z.string().min(1),
  tagline: z.string().min(1),
  altTagline: optionalText,
  description: z.string().min(50).max(300),
  email: blankable(z.union([z.literal(''), z.email()])),
  phone: optionalText,
  /** Completes "We reply within …". Empty hides every reply-time promise. */
  responseTime: optionalText,
  serviceArea: z.object({
    region: z.string().min(1),
    state: z.string().length(2),
    remoteDelivery: z.boolean(),
    inPersonMeetings: z.enum(['yes', 'no', 'unconfirmed']),
    /** Communities served that do not have their own page yet. */
    communities: z.array(z.string().trim().min(2)).default([]),
  }),
  googleBusinessProfileEligible: z.boolean(),
  social: z.object({
    linkedin: blankable(z.union([z.literal(''), z.url()])),
  }),
});

const pricingSchema = z.object({
  showPricing: z.boolean(),
  currency: z.literal('USD'),
  rangeLabel: z.string().min(1),
  disclaimer: z.string().min(20),
});

const crawlersSchema = z.object({
  allowSearchCrawlers: z.boolean(),
  allowAiTrainingCrawlers: z.boolean(),
});

/** Title excludes the " | Oakfellow" suffix, which is added automatically. */
const pageSeoSchema = z.object({
  title: z.string().trim().min(2).max(60),
  description: z.string().trim().min(50).max(165),
  primaryKeyword: optionalText,
});

const seoSchema = z.object({
  pages: z.object({
    home: pageSeoSchema,
    services: pageSeoSchema,
    industries: pageSeoSchema,
    locations: pageSeoSchema,
    about: pageSeoSchema,
    team: pageSeoSchema,
    process: pageSeoSchema,
    pricing: pageSeoSchema,
    contact: pageSeoSchema,
  }),
});

export const business = businessSchema.parse(businessJson);
export const pricingSettings = pricingSchema.parse(pricingJson);
export const crawlerSettings = crawlersSchema.parse(crawlersJson);
export const pageSeo = seoSchema.parse(seoJson).pages;

export type Business = z.infer<typeof businessSchema>;
