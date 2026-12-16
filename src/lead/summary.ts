import { budgetOptions, contactMethodOptions, timeframeOptions } from '../data/inquiry.ts';
import { optionLabel, serviceOptions } from './schema.ts';
import type { Inquiry } from './store.ts';

export type Row = [label: string, value: string];

export const serviceLabel = (inquiry: Inquiry) =>
  optionLabel(serviceOptions, inquiry.data.service) ?? inquiry.data.service;

/** Labelled inquiry details shared by the notification email and the Notion page. */
export function contactRows({ data }: Inquiry): Row[] {
  return [
    ['Name', data.name],
    ['Business', data.businessName],
    ['Email', data.email],
    ['Phone', data.phone ?? 'Not given'],
    ['Website', data.website ?? 'Not given'],
    ['Preferred contact', optionLabel(contactMethodOptions, data.contactMethod) ?? data.contactMethod],
  ];
}

export function projectRows(inquiry: Inquiry): Row[] {
  const { data } = inquiry;
  return [
    ['Service', serviceLabel(inquiry)],
    ['Timeframe', optionLabel(timeframeOptions, data.timeframe) ?? data.timeframe],
    ['Budget', optionLabel(budgetOptions, data.budget) ?? 'Not stated'],
    ['Marketing consent', inquiry.marketingConsent ? 'Yes' : 'No'],
  ];
}

export function sourceRows(inquiry: Inquiry): Row[] {
  const a = inquiry.attribution;
  const rows: Row[] = [
    ['Reference', inquiry.id],
    ['Submitted', inquiry.createdAt],
    ['Spam check', inquiry.verified ? 'Passed' : 'Not completed (no acknowledgment email sent)'],
  ];
  const optional: [string, string | undefined][] = [
    ['Landing page', a.landingPage],
    ['Form page', a.formPage],
    ['Referrer', a.referrer],
    ['UTM source', a.utmSource],
    ['UTM medium', a.utmMedium],
    ['UTM campaign', a.utmCampaign],
    ['UTM term', a.utmTerm],
    ['UTM content', a.utmContent],
  ];
  for (const [label, value] of optional) if (value) rows.push([label, value]);
  return rows;
}
