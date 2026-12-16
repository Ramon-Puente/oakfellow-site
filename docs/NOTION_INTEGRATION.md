# Notion integration

Website inquiries become leads in the existing Notion Business OS lead database. The integration adds
pages and appends notes. It never changes the database's properties, options, views or automations.

**Status:** implemented and tested against recorded Notion API responses. **Awaiting credentials:** no
Notion token or data source ID has been provided, so it has not yet run against the real database.

## What it does

For each inquiry (`src/lead/adapters/notion.ts`, Notion API version `2026-12-01`):

1. Reads the database schema, so it knows which properties exist and their types.
2. Looks for a page whose **Lead ID** equals the inquiry reference. If one exists (a previous attempt
   created it), it stops there, so retries never duplicate a lead.
3. Looks for an existing lead with the same **Email**. If found, it appends a "New inquiry OAK-…" section
   to that page instead of creating a second lead. The existing page's properties, including its status,
   are left unchanged. The notification email still tells Oakfellow about the new inquiry.
4. Otherwise it creates a page in the data source with the mapped properties, plus a page body
   containing every detail of the inquiry.

Properties that don't exist, or whose type doesn't match, are skipped and their values stay in the page
body. A select or status value is written only if that option already exists. Renaming a column or
deleting an option therefore never loses a lead, and never makes the integration change the schema.

## Property mapping

Edit `src/lead/notion-mapping.ts` to match the database. Set a property to `null` to leave it out.

| Inquiry field                  | Notion property (default)                  | Compatible types                | Value                                                                                             |
| ------------------------------ | ------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Name                           | `Contact name`                             | title, rich text                | Visitor's name                                                                                    |
| Reference                      | `Lead ID`                                  | rich text, title                | `OAK-XXXXXX`, used for retries                                                                    |
| Business name                  | `Company name`                             | rich text, title                |                                                                                                   |
| Email                          | `Email`                                    | email, rich text                | Used to find repeat inquiries                                                                     |
| Phone                          | `Phone`                                    | phone, rich text                | Optional                                                                                          |
| Website                        | `Website`                                  | URL, rich text                  | Optional                                                                                          |
| Service                        | `Service interest`                         | select, multi-select, rich text | Service name, e.g. "QuickBooks cleanup"                                                           |
| Description                    | `Project description`                      | rich text                       | Visitor's message                                                                                 |
| Source                         | `Lead source`                              | select, rich text               | `Website`                                                                                         |
| Landing page                   | `Landing page`                             | URL, rich text                  | First page of the visit                                                                           |
| UTM source / medium / campaign | `UTM source`, `UTM medium`, `UTM campaign` | rich text, select               |                                                                                                   |
| Referrer                       | `Referral source`                          | URL, rich text                  | Referring site, without query string                                                              |
| Budget                         | `Budget`                                   | select, rich text               | Optional range chosen on the form                                                                 |
| Timeframe                      | `Timeline`                                 | select, rich text               |                                                                                                   |
| Contact method                 | `Preferred contact method`                 | select, rich text               | Email or Phone                                                                                    |
| Status                         | `Lead status`                              | status, select                  | `New`                                                                                             |
| Priority                       | `Priority`                                 | select                          | Not set by default                                                                                |
| Submitted                      | `Submission timestamp`                     | date                            | Date and time                                                                                     |
| Newsletter consent             | `Marketing consent`                        | checkbox, select, rich text     | Ticked (or "Yes") only if the visitor opted in                                                    |
| Follow-up                      | `Next follow-up date`                      | date                            | Next business day                                                                                 |
| Notes                          | `Notes`                                    | rich text                       | Unverified inquiries only: "Submitted without completing the spam check. Review before replying." |

Other settings in the same file:

- `values.status` / `values.priority` / `values.unverifiedPriority`: option names to set. Each must
  already exist in the database.
- `followUpBusinessDays`: default 1 (weekends skipped).
- `allowNewSelectOptions`: default `false`. Set `true` only if you want unknown select values (for
  example a new service) to create options. Status options are never created.
- `matchExistingByEmail`: default `true`.

## Setup

1. **Create an internal integration** at <https://www.notion.so/profile/integrations>: type _Internal_,
   workspace Business OS. Capabilities: _Read content_, _Insert content_, _Update content_. No user
   information is needed. Copy the token: it is `NOTION_API_KEY`.
2. **Give it access to the lead database only**: open the database, choose ••• → _Connections_, and add
   the integration. Don't connect it at workspace level.
3. **Find the data source ID.** Since API version 2025-09-03, pages are created in a _data source_
   inside the database. Either copy it from the database menu (_Manage data sources_ → copy ID), or
   copy the database ID from its URL and run:
   ```bash
   NOTION_API_KEY=… npm run notion:schema -- --database <database-id>
   ```
   Set the result as `NOTION_DATA_SOURCE_ID`.
4. **Compare the schema with the mapping** (read-only, makes GET requests only):
   ```bash
   npm run notion:schema
   ```
   It reads `NOTION_API_KEY` and `NOTION_DATA_SOURCE_ID` from `.env` or the environment, lists every
   property with its type and options, and shows which mapped properties match, which are missing and
   which values would be dropped for a sample inquiry. Adjust `src/lead/notion-mapping.ts` until it
   reports no problems. Don't rename or add database properties to suit the website without the
   founder's approval.
5. **Add the secrets** to the Pages project and the retry Worker (see
   [LEAD_SYSTEM.md](LEAD_SYSTEM.md#deployment)) and set `INTEGRATIONS_MODE=live`.
6. **Test** with one inquiry from a preview deployment, then archive the test page.

## Troubleshooting

| `last_error` in `deliveries` | Meaning                                                                   |
| ---------------------------- | ------------------------------------------------------------------------- |
| `Notion not configured`      | Token or data source ID missing in that environment. Retries until set.   |
| `401` / `unauthorized`       | Token wrong or revoked. Retried, then fails.                              |
| `404` / `object_not_found`   | Wrong data source ID, or the database isn't connected to the integration. |
| `400` / `validation_error`   | Notion rejected a value. Fails immediately; run `npm run notion:schema`.  |
| `429` / `rate_limited`       | Notion asked us to slow down. Retried automatically.                      |

After fixing the cause, retry with the SQL in [LEAD_SYSTEM.md](LEAD_SYSTEM.md#operations).

## Known limitations

- If a repeat inquiry's note is appended but recording that success fails (a crash at exactly that
  moment), the retry appends the note a second time. New leads are not affected, because they are
  matched by Lead ID.
- A repeat inquiry doesn't reopen a closed lead. Oakfellow still receives the notification email.
