/*
 * MailerLite segmentation. Group IDs are not secret: copy them from
 * MailerLite → Subscribers → Groups. The general newsletter group comes from
 * the MAILERLITE_GROUP_ID variable. A null ID means the group is not set up yet.
 */

export type Interest = 'spreadsheets' | 'bookkeeping' | 'reporting' | 'cashFlow' | 'operations';

export interface MailerliteConfig {
  /**
   * Send new subscribers MailerLite's confirmation email before they receive
   * anything. Requires "Double opt-in for API and integrations" to be on in
   * MailerLite → Account settings → Subscribe settings.
   */
  doubleOptIn: boolean;
  interestGroups: Record<Interest, string | null>;
  /** Interests implied by the service a visitor asked about. */
  serviceInterests: Record<string, Interest[]>;
}

export const mailerliteConfig: MailerliteConfig = {
  doubleOptIn: true,
  interestGroups: {
    spreadsheets: null,
    bookkeeping: null,
    reporting: null,
    cashFlow: null,
    operations: null,
  },
  serviceInterests: {
    'excel-spreadsheet-solutions': ['spreadsheets'],
    'quickbooks-cleanup': ['bookkeeping'],
    'data-reconciliation': ['bookkeeping'],
    'reporting-automation': ['reporting'],
    'dashboard-development': ['reporting'],
    'cash-flow-forecasting': ['cashFlow'],
    other: ['operations'],
  },
};
