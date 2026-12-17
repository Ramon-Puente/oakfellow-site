/*
 * The privacy policy and terms ship as templates for founder and legal review
 * (text in src/legal/). Until a document is marked reviewed it is left out of
 * production builds and navigation; previews show it with a review banner and
 * highlighted placeholders. A reviewed document must have an effective date
 * and no remaining [PLACEHOLDER] or [REVIEW: …] markers, or the build fails.
 */

export interface LegalDocument {
  title: string;
  description: string;
  reviewed: boolean;
  /** ISO date the reviewed text takes effect, e.g. '2027-01-15'. */
  effectiveDate: string;
}

export const legalDocuments = {
  privacy: {
    title: 'Privacy policy',
    description:
      'How Oakfellow collects, uses and protects the information you share through this website, including inquiries and the optional newsletter.',
    reviewed: true,
    effectiveDate: '2026-12-16',
  },
  terms: {
    title: 'Website terms of use',
    description:
      'The terms that apply when you use the Oakfellow website, its resources and its business tools, and how they relate to client engagements.',
    reviewed: false,
    effectiveDate: '',
  },
} satisfies Record<string, LegalDocument>;

export type LegalKey = keyof typeof legalDocuments;

/** Bracketed placeholders and review notes left in a template. */
export const LEGAL_PLACEHOLDER = /\[(?:REVIEW:[^\]]*|[A-Z0-9][A-Z0-9 ,.'’()/&-]+)\]/g;
