#!/usr/bin/env node
/**
 * Read-only check of the Notion lead database against src/lead/notion-mapping.ts.
 * Makes GET requests only; it never changes the database.
 *
 *   npm run notion:schema                      # uses NOTION_DATA_SOURCE_ID
 *   npm run notion:schema -- --database <id>   # lists a database's data sources
 *
 * Needs NOTION_API_KEY in the environment or .env, plus NOTION_DATA_SOURCE_ID
 * (or NOTION_DATABASE_ID, which lists its data sources instead).
 */
import { NOTION_API, NOTION_VERSION, leadValues, propertyValue } from '../src/lead/adapters/notion.ts';
import { notionMapping } from '../src/lead/notion-mapping.ts';

const apiKey = process.env.NOTION_API_KEY;
const args = process.argv.slice(2);
const dataSourceId = process.env.NOTION_DATA_SOURCE_ID;
const databaseId = args.includes('--database')
  ? args[args.indexOf('--database') + 1]
  : dataSourceId
    ? null
    : process.env.NOTION_DATABASE_ID;

if (!apiKey) {
  console.error('NOTION_API_KEY is not set. Add it to .env (never commit it).');
  process.exit(1);
}

async function get(path) {
  const response = await fetch(`${NOTION_API}${path}`, {
    headers: { Authorization: `Bearer ${apiKey}`, 'Notion-Version': NOTION_VERSION },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error(`Notion ${response.status} ${body.code ?? ''}: ${body.message ?? ''}`);
    if (response.status === 404)
      console.error('Share the database with the integration (••• → Connections).');
    process.exit(1);
  }
  return body;
}

if (databaseId) {
  const database = await get(`/databases/${databaseId}`);
  console.log(`Data sources in "${database.title?.map((t) => t.plain_text).join('') ?? databaseId}":`);
  for (const source of database.data_sources ?? []) console.log(`  ${source.id}  ${source.name}`);
  console.log('\nSet NOTION_DATA_SOURCE_ID to the lead data source, then run this again without --database.');
  process.exit(0);
}
if (!dataSourceId) {
  console.error('NOTION_DATA_SOURCE_ID is not set. Run with --database <database id> to find it.');
  process.exit(1);
}

const source = await get(`/data_sources/${dataSourceId}`);
const schema = source.properties ?? {};
const props = Object.values(schema);

console.log(`Data source: ${source.title?.map((t) => t.plain_text).join('') || dataSourceId}\n`);
console.log('Properties:');
for (const p of props.sort((a, b) => a.name.localeCompare(b.name))) {
  const options = (p.select ?? p.status ?? p.multi_select)?.options?.map((o) => o.name);
  console.log(`  ${p.name.padEnd(28)} ${p.type.padEnd(14)} ${options?.length ? options.join(', ') : ''}`);
}

const sample = {
  id: 'OAK-SAMPLE',
  createdAt: new Date().toISOString(),
  verified: true,
  marketingConsent: true,
  data: {
    name: 'Sample Contact',
    businessName: 'Sample Business',
    email: 'sample@example.com',
    phone: '916-555-0100',
    website: 'https://example.com',
    service: 'quickbooks-cleanup',
    description: 'Sample description',
    timeframe: '1-month',
    budget: '1000-2500',
    contactMethod: 'email',
    marketingConsent: true,
  },
  attribution: {
    landingPage: '/',
    referrer: 'https://www.google.com/',
    utmSource: 'google',
    utmMedium: 'organic',
    utmCampaign: 'sample',
  },
};
const values = leadValues(sample, notionMapping, 'https://oakfellowco.com');
const near = (name) =>
  props.find((p) => p.name.toLowerCase().replace(/\W/g, '') === name.toLowerCase().replace(/\W/g, ''));

console.log('\nMapping check (sample inquiry):');
let problems = 0;
for (const [field, name] of Object.entries(notionMapping.properties)) {
  if (!name) {
    console.log(`  –  ${field.padEnd(17)} not mapped`);
    continue;
  }
  const prop = schema[name];
  if (!prop) {
    const guess = near(name);
    console.log(
      `  ✖  ${field.padEnd(17)} "${name}" does not exist${guess ? ` (did you mean "${guess.name}"?)` : ''}`,
    );
    problems++;
    continue;
  }
  const written = propertyValue(prop, values[field], notionMapping.allowNewSelectOptions);
  if (written === undefined && values[field] !== undefined) {
    const isChoice = ['select', 'status', 'multi_select'].includes(prop.type);
    console.log(
      `  ✖  ${field.padEnd(17)} "${name}" (${prop.type}) ${isChoice ? `has no option "${values[field]}"` : 'cannot hold this value'}`,
    );
    problems++;
  } else {
    console.log(`  ✔  ${field.padEnd(17)} "${name}" (${prop.type})`);
  }
}
if (!props.some((p) => p.type === 'title')) problems++;

console.log(
  problems
    ? `\n${problems} field(s) will be skipped and kept in the page body only. Adjust src/lead/notion-mapping.ts or the database.`
    : '\nEvery mapped field will be written.',
);
process.exit(problems ? 1 : 0);
