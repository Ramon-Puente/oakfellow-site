import { optionLabel } from '../schema.ts';
import { budgetOptions, contactMethodOptions, timeframeOptions } from '../../data/inquiry.ts';
import { callApi, DeliveryError, type Fetch } from '../http.ts';
import type { LeadField, NotionMapping } from '../notion-mapping.ts';
import type { Inquiry } from '../store.ts';
import { contactRows, projectRows, serviceLabel, sourceRows, type Row } from '../summary.ts';
import type { Adapter } from '../deliveries.ts';

export const NOTION_API = 'https://api.notion.com/v1';
export const NOTION_VERSION = '2026-12-01';

export interface NotionConfig {
  apiKey: string;
  dataSourceId: string;
}

interface Option {
  name: string;
}

export interface SchemaProperty {
  id: string;
  name: string;
  type: string;
  select?: { options: Option[] };
  status?: { options: Option[] };
  multi_select?: { options: Option[] };
}

export type Schema = Record<string, SchemaProperty>;

const headers = (cfg: NotionConfig) => ({
  Authorization: `Bearer ${cfg.apiKey}`,
  'Notion-Version': NOTION_VERSION,
  'Content-Type': 'application/json',
});

export async function retrieveSchema(fetchFn: Fetch, cfg: NotionConfig): Promise<Schema> {
  const { body } = await callApi(fetchFn, 'Notion schema', `${NOTION_API}/data_sources/${cfg.dataSourceId}`, {
    headers: headers(cfg),
  });
  if (!body?.properties) throw new DeliveryError('Notion schema: no properties returned');
  return body.properties as Schema;
}

/** Adds business days (Mon–Fri) to a date and returns YYYY-MM-DD. */
export function addBusinessDays(from: Date, days: number): string {
  const date = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  let added = 0;
  while (added < days) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) added++;
  }
  return date.toISOString().slice(0, 10);
}

type LeadValue = string | boolean | undefined;

export function leadValues(
  inquiry: Inquiry,
  mapping: NotionMapping,
  siteUrl = '',
): Record<LeadField, LeadValue> {
  const { data, attribution: a } = inquiry;
  return {
    name: data.name,
    leadId: inquiry.id,
    company: data.businessName,
    email: data.email,
    phone: data.phone,
    website: data.website,
    service: serviceLabel(inquiry),
    description: data.description,
    leadSource: mapping.values.leadSource,
    landingPage: a.landingPage && `${siteUrl}${a.landingPage}`,
    utmSource: a.utmSource,
    utmMedium: a.utmMedium,
    utmCampaign: a.utmCampaign,
    referralSource: a.referrer,
    budget: optionLabel(budgetOptions, data.budget),
    timeline: optionLabel(timeframeOptions, data.timeframe),
    contactMethod: optionLabel(contactMethodOptions, data.contactMethod),
    status: mapping.values.status ?? undefined,
    priority: (inquiry.verified ? mapping.values.priority : mapping.values.unverifiedPriority) ?? undefined,
    submittedAt: inquiry.createdAt,
    marketingConsent: inquiry.marketingConsent,
    nextFollowUp: addBusinessDays(new Date(inquiry.createdAt), mapping.followUpBusinessDays),
    notes: inquiry.verified
      ? undefined
      : 'Submitted without completing the spam check. Review before replying.',
  };
}

function richText(text: string) {
  const chunks: { type: 'text'; text: { content: string } }[] = [];
  for (let i = 0; i < text.length && chunks.length < 100; i += 2000) {
    chunks.push({ type: 'text', text: { content: text.slice(i, i + 2000) } });
  }
  return chunks;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/;

function existingOption(prop: SchemaProperty, name: string): string | undefined {
  const options = prop.select?.options ?? prop.status?.options ?? prop.multi_select?.options ?? [];
  return options.find((o) => o.name.toLowerCase() === name.toLowerCase())?.name;
}

/** The Notion write value for a property, or undefined when the value does not fit its type. */
export function propertyValue(prop: SchemaProperty, value: LeadValue, allowNewOptions: boolean): unknown {
  if (value === undefined || value === '') return undefined;
  const text = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;
  switch (prop.type) {
    case 'title':
      return { title: richText(text) };
    case 'rich_text':
      return { rich_text: richText(text) };
    case 'email':
      return typeof value === 'string' && value.includes('@') ? { email: value } : undefined;
    case 'phone_number':
      return typeof value === 'string' ? { phone_number: value } : undefined;
    case 'url':
      return typeof value === 'string' && /^https?:\/\//.test(value) ? { url: value } : undefined;
    case 'date':
      return typeof value === 'string' && ISO_DATE.test(value) ? { date: { start: value } } : undefined;
    case 'checkbox':
      return typeof value === 'boolean' ? { checkbox: value } : undefined;
    case 'select':
    case 'status':
    case 'multi_select': {
      const match = existingOption(prop, text);
      // Status options cannot be created through the API.
      if (!match && (prop.type === 'status' || !allowNewOptions)) return undefined;
      const option = { name: match ?? text.replace(/,/g, ' ').slice(0, 100) };
      return prop.type === 'multi_select' ? { multi_select: [option] } : { [prop.type]: option };
    }
    default:
      return undefined;
  }
}

export function buildProperties(
  schema: Schema,
  mapping: NotionMapping,
  values: Record<LeadField, LeadValue>,
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const [field, name] of Object.entries(mapping.properties) as [LeadField, string | null][]) {
    const prop = name ? schema[name] : undefined;
    if (!prop) continue;
    const written = propertyValue(prop, values[field], mapping.allowNewSelectOptions);
    if (written !== undefined) properties[prop.name] = written;
  }
  // Every page needs a title; use the contact name when the title column is mapped to something else.
  const title = Object.values(schema).find((p) => p.type === 'title');
  if (title && !properties[title.name]) properties[title.name] = { title: richText(values.name as string) };
  return properties;
}

const block = (type: string, rich: unknown[]) => ({ object: 'block', type, [type]: { rich_text: rich } });

function rowBlock([label, value]: Row) {
  return block('paragraph', [
    { type: 'text', text: { content: `${label}: ` }, annotations: { bold: true } },
    ...richText(value),
  ]);
}

/** Page content: every detail of the inquiry, whatever the property mapping. */
export function inquiryBlocks(inquiry: Inquiry, heading: string): unknown[] {
  const paragraphs = inquiry.data.description
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return [
    block('heading_2', richText(heading)),
    ...contactRows(inquiry).map(rowBlock),
    ...projectRows(inquiry).map(rowBlock),
    block('heading_3', richText('What is not working')),
    ...paragraphs.map((p) => block('paragraph', richText(p))),
    block('heading_3', richText('Source')),
    ...sourceRows(inquiry).map(rowBlock),
  ].slice(0, 100);
}

async function findPage(
  fetchFn: Fetch,
  cfg: NotionConfig,
  schema: Schema,
  name: string | null,
  value: string,
): Promise<{ id: string; url: string } | null> {
  const prop = name ? schema[name] : undefined;
  if (!prop || !['email', 'rich_text', 'title'].includes(prop.type)) return null;
  const { body } = await callApi(
    fetchFn,
    'Notion query',
    `${NOTION_API}/data_sources/${cfg.dataSourceId}/query?filter_properties=title`,
    {
      method: 'POST',
      headers: headers(cfg),
      body: JSON.stringify({ filter: { property: prop.name, [prop.type]: { equals: value } }, page_size: 1 }),
    },
  );
  const page = body?.results?.[0];
  return page ? { id: page.id, url: page.url } : null;
}

export function createNotionAdapter(
  cfg: NotionConfig,
  mapping: NotionMapping,
  fetchFn: Fetch,
  siteUrl = '',
): Adapter {
  return async (inquiry) => {
    const schema = await retrieveSchema(fetchFn, cfg);

    // A previous attempt may have created the page before failing to record it.
    const existing = await findPage(fetchFn, cfg, schema, mapping.properties.leadId, inquiry.id);
    if (existing) return { status: 'done', ref: existing.url };

    if (mapping.matchExistingByEmail) {
      const lead = await findPage(fetchFn, cfg, schema, mapping.properties.email, inquiry.data.email);
      if (lead) {
        await callApi(fetchFn, 'Notion append', `${NOTION_API}/blocks/${lead.id}/children`, {
          method: 'PATCH',
          headers: headers(cfg),
          body: JSON.stringify({ children: inquiryBlocks(inquiry, `New inquiry ${inquiry.id}`) }),
        });
        return { status: 'done', ref: lead.url };
      }
    }

    const { body } = await callApi(fetchFn, 'Notion create', `${NOTION_API}/pages`, {
      method: 'POST',
      headers: headers(cfg),
      body: JSON.stringify({
        parent: { data_source_id: cfg.dataSourceId },
        properties: buildProperties(schema, mapping, leadValues(inquiry, mapping, siteUrl)),
        children: inquiryBlocks(inquiry, `Website inquiry ${inquiry.id}`),
      }),
    });
    return { status: 'done', ref: body?.url };
  };
}
