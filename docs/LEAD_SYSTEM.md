# Lead system

How an inquiry travels from the website form to Oakfellow, and how to run, test, deploy and look after
that pipeline.

## Status

| Part                                                            | Status                                                                                         |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Inquiry form, validation, spam protection, durable storage      | Implemented and tested (automated tests and a local end-to-end run)                            |
| Delivery pipeline: retries, leases, failure tracking, retention | Implemented and tested                                                                         |
| Notion, Resend and MailerLite adapters                          | Implemented and tested against recorded API behaviour; **awaiting credentials** for a live run |
| Cloudflare Turnstile                                            | Implemented; tested with Cloudflare's public test keys; **awaiting real keys**                 |
| D1 database, Pages binding, retry Worker in Cloudflare          | **Not created yet** (deployment needs approval; see [Deployment](#deployment))                 |
| Alerts when a delivery fails permanently                        | Proposed (see [Known limitations](#known-limitations))                                         |

## How it works

```mermaid
flowchart LR
  F[Inquiry form] -->|POST /api/inquiry/| H[Pages Function]
  H -->|1. checks| H
  H -->|2. store| D[(D1: oakfellow-leads)]
  H -->|3. success shown| F
  D -->|4. deliveries| N[Notion lead]
  D --> E1[Notification email to Oakfellow]
  D --> E2[Acknowledgment email to visitor]
  D -->|consent only| M[MailerLite]
  W[Retry Worker, every 10 min] --> D
```

1. **Form** (`src/pages/contact.astro`, `src/scripts/inquiry-form.ts`). Works without JavaScript (plain
   POST, server redirects). With JavaScript, errors appear inline, the button shows a busy state and a
   double click cannot send twice. Each page load gets a `submissionKey`, and the form carries the
   landing page, referrer and UTM tags captured earlier in the visit (session storage only).
2. **Checks** (`src/lead/handler.ts`), in order:
   - Same-origin check (`Origin` / `Sec-Fetch-Site`). Cross-site posts get `403`.
   - Body size limit (32 KB).
   - Honeypot field and a minimum fill time of 3 seconds. Bots get a fake success and nothing is stored.
   - Cloudflare Turnstile, checking the token's hostname and action. A failed check is rejected. If
     there is no token (no JavaScript) or Turnstile is unreachable, the inquiry is kept but marked
     **unverified**.
   - Validation (`src/lead/schema.ts`): friendly field errors, and messages that look like card numbers,
     Social Security numbers or passwords are refused.
   - Rate limits per hashed IP address: 6 per hour verified, 3 per hour unverified, and at most 30
     unverified inquiries per hour site-wide.
   - Idempotency and duplicates: the same `submissionKey`, or the same email and message within 24
     hours, returns the original reference instead of creating a second lead.
3. **Durable write.** The inquiry and its delivery rows are written to D1 in one batch. Only after that
   does the visitor see success, with a reference like `OAK-7K2M9Q`. If the write fails, the visitor is
   told nothing was saved and given the email address (`503`).
4. **Deliveries** (`src/lead/deliveries.ts`) start straight away in the background (`waitUntil`) and are
   retried by the Worker if they fail:

   | Channel       | What it does                                                   | Skipped when                                    |
   | ------------- | -------------------------------------------------------------- | ----------------------------------------------- |
   | `notion`      | Creates or updates the lead in Notion                          | never                                           |
   | `notify`      | Emails Oakfellow the details, with reply-to set to the visitor | never                                           |
   | `acknowledge` | Emails the visitor a confirmation with their reference         | unverified, or the inquiry is over 24 hours old |
   | `mailerlite`  | Adds the visitor to the newsletter (double opt-in)             | no consent (no row is created), or unverified   |

   The acknowledgment never repeats what the visitor wrote, so the form cannot be used to send arbitrary
   text to someone else's inbox. Unverified submitters get neither the acknowledgment nor a MailerLite
   confirmation for the same reason. Their consent is still recorded in Notion.

### Reliability

- **Retries:** retryable failures (network errors, timeouts, `5xx`, `401`, `403`, `408`, `409`, `429`,
  missing credentials) wait 1, 5, 15, 60, 180, 360, 720 and 1440 minutes, about 46 hours in total. After
  that the delivery is `failed` and the inquiry status becomes `attention`. Other errors, such as a
  `400` validation error, fail immediately.
- **No double sends:** a delivery is claimed with a 2-minute lease before it runs, so the background
  task and the Worker never process the same step at once. Emails also carry Resend idempotency keys
  (`notify/<id>`, `acknowledge/<id>`), and the Notion adapter looks up the Lead ID before creating a
  page.
- **Independent channels:** a Notion outage does not block the notification email, and the reverse.

### Privacy and logging

- Logs (`src/lead/log.ts`) contain only allow-listed fields such as the reference, channel, status and
  error code. Names, emails and messages are never logged, and email-like strings in errors are
  redacted.
- IP addresses are stored only as a salted hash (`RATE_LIMIT_SALT`).
- **Retention:** after `RETENTION_DAYS` (default 90), the contact details, message and IP hash are
  cleared from D1, but only once every delivery has finished. A minimal row (reference, date, service,
  consent flag, attribution) stays for reporting. Notion is the long-term record.
- Analytics never receive form contents (see [measurement](seo/measurement.md)).

## Configuration

Secrets live in Cloudflare (Pages project and retry Worker) and in `.dev.vars` locally. They are never
in the repository or the browser bundle. Public values (`PUBLIC_*`) are embedded at build time.

| Variable                    | Where                  | Required for live | Purpose                                                             |
| --------------------------- | ---------------------- | ----------------- | ------------------------------------------------------------------- |
| `INTEGRATIONS_MODE`         | Pages, Worker          | yes               | `live` calls the real services; anything else uses mocks            |
| `SITE_URL`                  | Pages, Worker          | yes               | Canonical origin for the origin check and email links               |
| `TURNSTILE_SECRET_KEY`      | Pages (secret)         | yes               | Server-side Turnstile check                                         |
| `PUBLIC_TURNSTILE_SITE_KEY` | Pages build variable   | yes               | Shows the Turnstile widget                                          |
| `NOTION_API_KEY`            | Pages, Worker (secret) | yes               | Notion internal integration token                                   |
| `NOTION_DATA_SOURCE_ID`     | Pages, Worker          | yes               | The lead database's data source                                     |
| `RESEND_API_KEY`            | Pages, Worker (secret) | yes               | Sends both emails                                                   |
| `EMAIL_FROM`                | Pages, Worker          | yes               | e.g. `Oakfellow <hello@oakfellowco.com>`; domain verified in Resend |
| `EMAIL_REPLY_TO`            | Pages, Worker          | no                | Reply-to on the acknowledgment                                      |
| `NOTIFICATION_RECIPIENT`    | Pages, Worker          | yes               | Who receives new-inquiry emails (comma-separated)                   |
| `MAILERLITE_API_KEY`        | Pages, Worker (secret) | no                | Without it, newsletter deliveries are skipped                       |
| `MAILERLITE_GROUP_ID`       | Pages, Worker          | no                | General newsletter group                                            |
| `RATE_LIMIT_SALT`           | Pages (secret)         | yes               | Long random string; a built-in default is used if missing           |
| `RETENTION_DAYS`            | Pages, Worker          | no                | Default 90                                                          |
| `ALLOWED_ORIGINS`           | local only             | no                | Lets `astro dev` on port 4321 post through its proxy                |

In `live` mode, a missing Notion, Resend or recipient setting does not lose leads: those deliveries retry
as "not configured" until the setting is added or the retries run out.

## Local development

```bash
cp .dev.vars.example .dev.vars        # mock mode and Turnstile test keys
npm run db:migrate:local              # creates the local D1 database in .wrangler/
PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run build
npm run dev:api                       # serves dist/ and /api on http://localhost:8788
```

Open <http://localhost:8788/contact/> and send an inquiry. To work on pages with hot reload, run
`npm run dev` as well: `astro dev` on port 4321 forwards `/api` to port 8788.

Cloudflare's [Turnstile test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/):
site key `1x00000000000000000000AA` with secret `1x0000000000000000000000000000000AA` always pass;
secret `2x0000000000000000000000000000000AA` always fails.

Inspect what was stored:

```bash
npx wrangler d1 execute oakfellow-leads --local --command "SELECT id, status, verified, service FROM inquiries"
npx wrangler d1 execute oakfellow-leads --local --command "SELECT inquiry_id, channel, status, attempts, last_error FROM deliveries"
```

Delete `.wrangler/state` to start again with an empty database.

### Tests

`npm test` runs the lead tests (`tests/lead.test.mjs`) against an in-memory SQLite copy of the D1 schema.
They cover the endpoint flows, spam checks, rate limits, idempotency, retries and leases, retention, the
retry Worker, the Notion, MailerLite and email adapters (with recorded API responses), and that logs
never contain personal data.

## Deployment

These steps create Cloudflare resources and need approval before they are run.

1. **Create the database** and note its ID:
   ```bash
   npx wrangler d1 create oakfellow-leads
   npx wrangler d1 migrations apply oakfellow-leads --remote
   ```
2. **Pages project** (Settings):
   - Bindings: add D1 database `LEADS_DB` pointing to `oakfellow-leads`, for Production and Preview.
     Consider a separate database for Preview so test inquiries stay out of production.
   - Variables and secrets: the table above. Set `INTEGRATIONS_MODE=live` in Production only.
   - The `functions/` folder is deployed automatically with the site. The root `wrangler.toml` is for
     local development only and deliberately has no `pages_build_output_dir`, so dashboard settings stay
     in charge.
3. **Retry Worker**: put the database ID in `workers/lead-retry/wrangler.toml`, then:
   ```bash
   npx wrangler deploy --config workers/lead-retry/wrangler.toml
   npx wrangler secret put NOTION_API_KEY --config workers/lead-retry/wrangler.toml
   # repeat for NOTION_DATA_SOURCE_ID, RESEND_API_KEY, MAILERLITE_API_KEY, MAILERLITE_GROUP_ID
   ```
   It runs every 10 minutes, has no public URL, retries due deliveries and applies retention.
4. **Integrations**: follow [NOTION_INTEGRATION.md](NOTION_INTEGRATION.md) and
   [MAILERLITE_INTEGRATION.md](MAILERLITE_INTEGRATION.md). Resend needs the sending domain verified with
   DNS records, which is a DNS change and needs approval.
5. **Smoke test** in production: send one inquiry, confirm the Notion page, both emails, and that
   `SELECT status FROM inquiries` shows `delivered`. Then archive the test lead in Notion.

## Operations

Run these with `--remote` against production (or `--local` for development).

**Find inquiries that need attention:**

```sql
SELECT i.id, i.created_at, d.channel, d.attempts, d.last_error
FROM deliveries d JOIN inquiries i ON i.id = d.inquiry_id
WHERE d.status = 'failed' ORDER BY i.created_at;
```

**Retry failed deliveries** after fixing the cause (the Worker picks them up within 10 minutes):

```sql
UPDATE deliveries
SET status = 'pending', attempts = 0, lease_until = NULL,
    next_attempt_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE status = 'failed';
```

**Give up on a delivery** (for example, the lead was entered into Notion by hand): set its `status` to
`'skipped'`. Retention only clears an inquiry once nothing is pending, running or failed.

**Read a stuck inquiry's details** while they are still stored: `SELECT payload FROM inquiries WHERE id = 'OAK-…'`.

## Known limitations

- **No automatic alert for permanent failures.** If Notion and email both fail for about two days, the
  lead is safe in D1 but nobody is told. Until alerting is added, run the "attention" query weekly, or
  add a Cloudflare notification on Worker errors. A daily digest email from the Worker is a proposed
  improvement.
- **No-JavaScript visitors** are accepted as unverified when Turnstile is enabled, so they receive no
  acknowledgment email.
- **Preview deployments** share the production database unless a separate Preview binding is set up.
