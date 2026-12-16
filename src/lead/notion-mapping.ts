/*
 * How inquiry fields map onto the Notion Business OS lead database.
 *
 * Property names must match the database exactly. Run `npm run notion:schema`
 * to compare this file with the live database before going live. At delivery
 * time, properties that do not exist (or have an incompatible type) are
 * skipped and their values are kept in the page body instead, so a renamed
 * column never loses a lead. Set a property to null to leave it out.
 */

export type LeadField =
  | 'name'
  | 'leadId'
  | 'company'
  | 'email'
  | 'phone'
  | 'website'
  | 'service'
  | 'description'
  | 'leadSource'
  | 'landingPage'
  | 'utmSource'
  | 'utmMedium'
  | 'utmCampaign'
  | 'referralSource'
  | 'budget'
  | 'timeline'
  | 'contactMethod'
  | 'status'
  | 'priority'
  | 'submittedAt'
  | 'marketingConsent'
  | 'nextFollowUp'
  | 'notes';

export interface NotionMapping {
  properties: Record<LeadField, string | null>;
  values: {
    leadSource: string;
    /** Must be an existing option of the status/select property. */
    status: string | null;
    priority: string | null;
    /** Priority for submissions that did not pass the spam check. */
    unverifiedPriority: string | null;
  };
  /** Business days after submission for the next follow-up date. */
  followUpBusinessDays: number;
  /**
   * When false, select values are only written if the option already exists,
   * so the integration never changes the database schema.
   */
  allowNewSelectOptions: boolean;
  /** Add repeat inquiries to the existing lead with the same email instead of creating a new one. */
  matchExistingByEmail: boolean;
}

export const notionMapping: NotionMapping = {
  properties: {
    name: 'Contact name',
    leadId: 'Lead ID',
    company: 'Company name',
    email: 'Email',
    phone: 'Phone',
    website: 'Website',
    service: 'Service interest',
    description: 'Project description',
    leadSource: 'Lead source',
    landingPage: 'Landing page',
    utmSource: 'UTM source',
    utmMedium: 'UTM medium',
    utmCampaign: 'UTM campaign',
    referralSource: 'Referral source',
    budget: 'Budget',
    timeline: 'Timeline',
    contactMethod: 'Preferred contact method',
    status: 'Lead status',
    priority: 'Priority',
    submittedAt: 'Submission timestamp',
    marketingConsent: 'Marketing consent',
    nextFollowUp: 'Next follow-up date',
    notes: 'Notes',
  },
  values: {
    leadSource: 'Website',
    status: 'New',
    priority: null,
    unverifiedPriority: null,
  },
  followUpBusinessDays: 1,
  allowNewSelectOptions: false,
  matchExistingByEmail: true,
};
