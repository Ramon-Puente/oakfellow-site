# Handoff

Last updated: 16 December 2026, end of the Phase 5 session. Read this first in a new agent session.

## Project in one paragraph

Oakfellow's marketing site: Astro 7 static site, Tailwind v4, Cloudflare Pages, Pages CMS. Built phase by
phase from the brief at `.tmp/brief.md` (local only, git-ignored), stopping after each phase for the
owner's review. Phases 1–4 are done and approved (the owner confirmed the lead system works). **Phase 5
(local and industry expansion) is done and awaiting review; not committed yet.** Next: Phase 6
(resources, articles, tools), then 7 (QA) and 8 (deployment readiness). The owner wants the site
finished and indexed; they are creating Resend, MailerLite, Turnstile and GA4 accounts and will paste
keys into the blank entries already in `.env`.

## Launch (16 December 2026)

- Owner approved going live. All services, industries and cities are `published`. Final privacy policy
  (owner's text, effective 2026-12-16) is live; terms stay hidden until final text exists.
  `legalName: Oakfellow LLC`.
- Cloudflare Pages production: `SITE_ENV=production`, `PUBLIC_GA4_MEASUREMENT_ID=G-DWPKSEDLK6`.
  `NOTION_API_KEY` and `RATE_LIMIT_SALT` converted to encrypted secrets.
- GA4 is opt-in via the cookie banner (`ConsentBanner.astro`); owner set up the key event, custom
  dimensions, 14-month retention and Google signals off.
- Custom domains `oakfellowco.com` and `www.oakfellowco.com` are added to the Pages project but pending:
  the owner must replace the old proxied A records (placeholder redirect to `oakfellowco-com.l.ink`)
  with CNAMEs to `oakfellow-site.pages.dev`. The wrangler OAuth token cannot edit DNS. Zoho MX stays.
- Still to do: Search Console and Bing (submit `https://oakfellowco.com/sitemap.xml`), Turnstile and
  Resend keys, MailerLite, terms of use, then Phase 6.

## Phase 5 summary

- Templates: `/industries/`, `/industries/[slug]/`, `/locations/`, `/locations/[city]/`,
  `/locations/[city]/[service]/` (city + service pages: template only, no entries). New components
  `LinkCard`, `SourceList`. City pages emit a `Service` node with `areaServed: City` (no address).
- Content (all `status: review`, like the services): five industries; four primary cities (Sacramento,
  Roseville, Rocklin, Folsom), each with 9–10 official sources. Secondary cities are plain text on
  `/locations/` from `business.json` → `serviceArea.communities` (editable in Pages CMS).
- Research notes with exact quotes and per-city "avoid" lists: `.tmp/research/*.md` (local only).
- Verified: with everything temporarily set to `published`, the audit passes (completeness, unique
  keywords, city similarity ≤ 2% vs the 45% limit) and the production build lists 24 sitemap URLs.
- Wiring: navigation and footer links are live (`ready: true`), sitemap/llms.txt/IndexNow include
  published industries, cities and city + service pages; service pages link to industries that list them.
- Publishing at launch: switch services, industries and cities to `published` together (industries and
  cities link to services).

## Immediate goal (owner's request)

> Get the site running on Cloudflare with the Notion form connection live. Everything else (Resend
> emails, Turnstile, MailerLite, analytics) is set up later.

### What the owner does

1. Paste `NOTION_API_KEY` and `NOTION_DATABASE_ID` into `.env` at the repo root. It's git-ignored.
   Never ask for keys in chat, and never write them anywhere tracked by git.
2. In Notion, open the lead database → ••• → **Connections** → add the integration. Without this, every
   call returns 404.
3. Run `nvm use` then `npx wrangler login` in a terminal (opens a browser) so wrangler can reach the
   Cloudflare account. Without `nvm use`, the shell's default Node 22.17 is too old for wrangler.
4. Approve committing and pushing to GitHub (`origin` = github.com/Ramon-Puente/oakfellow-site). Earlier
   sessions were told **not** to commit or push, so ask before doing it.

### Progress (15 December 2026, evening)

- Done: owner steps 1–4. Notion mapping matches the "Website Contact Form" data source (only UTM medium
  and campaign have no column; they stay in the page body). The owner approved
  `allowNewSelectOptions: true` because the database's dropdowns started empty.
- Done: D1 `oakfellow-leads` created (ID `4c4815c5-9f57-4fd7-96f7-d13156eb964d`), migrations applied
  remotely. Retry Worker `oakfellow-lead-retry` deployed with Notion secrets.
- Done: Pages project `oakfellow-site` (Git-connected), live at https://oakfellow-site.pages.dev
  (noindex). Variables set; D1 binding `LEADS_DB` added via the API. Smoke test `OAK-RZ5T7K` reached
  Notion with all mapped properties; the owner archives it.
- Cloudflare's Pages build bundles Functions with Wrangler 3.114, which cannot parse JSON import
  attributes. Lead data is therefore generated as `.ts` modules (`scripts/generate-lead-data.mjs`).
  Keep `with { type: 'json' }` out of anything `functions/` imports.
- Notion select options cannot contain commas, so budgets read "$1 000–$2 500".
- Next: owner's remaining setup (Resend, Turnstile, MailerLite, analytics, legal review).

### What the agent does, in order

1. `npm run notion:schema`. With only `NOTION_DATABASE_ID` set, it prints the data source ID. Put it in
   `.env` as `NOTION_DATA_SOURCE_ID`, then run it again. It's read-only. Adjust
   `src/lead/notion-mapping.ts` until property names and option values match. **Don't change the Notion
   database itself** without the owner's approval.
2. `npm test && npm run check && npm run build`. All must pass.
3. Commit and push (after approval).
4. Create the database:
   ```bash
   npx wrangler d1 create oakfellow-leads
   npx wrangler d1 migrations apply oakfellow-leads --remote
   ```
   Put the printed `database_id` in `workers/lead-retry/wrangler.toml` (and in the root `wrangler.toml`,
   which is for local dev only).
5. Cloudflare dashboard → Workers & Pages → Create → Pages → **Connect to Git** → the repo.
   - Build command `npm run build`, output directory `dist`.
   - **Production** variables:
     - `SITE_ENV=preview` (keeps the site noindex until launch)
     - `INTEGRATIONS_MODE=live`
     - `NOTION_API_KEY` (encrypt)
     - `NOTION_DATA_SOURCE_ID`
     - `RATE_LIMIT_SALT` (encrypt; `openssl rand -hex 32`)
     - `NOTIFICATION_RECIPIENT=hello@oakfellowco.com`
   - Settings → Bindings → D1 database: variable `LEADS_DB` → `oakfellow-leads`, then **redeploy**
     (bindings apply to new deployments only).
6. Deploy the retry Worker, which is needed or failed deliveries are never retried:
   ```bash
   npx wrangler deploy --config workers/lead-retry/wrangler.toml
   npx wrangler secret put NOTION_API_KEY --config workers/lead-retry/wrangler.toml
   npx wrangler secret put NOTION_DATA_SOURCE_ID --config workers/lead-retry/wrangler.toml
   ```
7. Smoke test on the `*.pages.dev` URL: send one inquiry, check that a Notion page appears, and
   `npx wrangler d1 execute oakfellow-leads --remote --command "SELECT id, status FROM inquiries"`.
   Archive the test lead in Notion.

### What to expect with only Notion connected

- No Turnstile keys, so every inquiry is **unverified**. It's still stored and sent to Notion, with a
  note saying the spam check wasn't completed. Limits: 3 per hour per visitor, 30 per hour site-wide. No
  acknowledgment email, no MailerLite.
- No Resend yet, so the "notify" email delivery retries as "not configured" for about 46 hours. If Resend
  is set up within that window, the queued notifications go out. Until then, **check Notion for new
  leads**.
- Inquiry status shows `received`, not `delivered`, until email is configured.

### Do not, without explicit approval

- Add a custom domain or touch DNS, including Resend and MailerLite domain verification.
- Set `SITE_ENV=production`. The privacy policy and terms are unreviewed templates and would be hidden;
  California's CalOPPA requires a privacy policy before launch.
- Activate MailerLite automations or send campaigns, or change Notion's schema or automations.

## Remaining setup (owner said "tomorrow")

Details in `docs/LEAD_SYSTEM.md` (configuration table and deployment), plus:

- **Resend:** API key, then `RESEND_API_KEY` and `EMAIL_FROM` on Pages and the Worker. Domain DNS
  verification needs approval.
- **Turnstile:** `PUBLIC_TURNSTILE_SITE_KEY` (build variable) and `TURNSTILE_SECRET_KEY`.
- **MailerLite:** see `docs/MAILERLITE_INTEGRATION.md`.
- **GA4 / Cloudflare Web Analytics:** see `docs/seo/measurement.md`.
- **Legal review** of `src/legal/privacy.md` and `src/legal/terms.md`, then the switch in
  `src/config/legal.ts`.
- Owner review of Phase 4, then start Phase 5.

## Standing rules (carried from earlier sessions)

- No invented testimonials, credentials, prices, locations or legal-compliance claims. Unknown facts
  stay as clearly flagged placeholders.
- Founder appears role-only. Verified email: hello@oakfellowco.com.
- No price-led wording ("affordable", "cheap", "budget-friendly", "low-cost"). Numeric prices are hidden
  site-wide unless enabled in settings.
- Secrets stay server-side. Nothing personal or financial goes to analytics or marketing tools.
  Nobody joins a mailing list without consent.
- Stop after each phase for review. Lead reports with the outcome.

## Environment

```bash
source ~/.nvm/nvm.sh && nvm use && export ASTRO_TELEMETRY_DISABLED=1   # Node 26
npm run dev            # site at :4321
npm run dev:api        # built site + inquiry API at :8788 (needs .dev.vars and npm run db:migrate:local)
```

Node runs `.ts` files natively (type stripping), so only erasable TypeScript syntax is allowed, and
imports need `.ts` extensions. Pages use the meta CSP from `astro.config.mjs`, so avoid inline `style=`
and `define:vars`.

## Where to look

- `README.md`: scripts, folders, editing, search setup
- `docs/LEAD_SYSTEM.md`: inquiry pipeline, local dev, deployment, operations SQL
- `docs/NOTION_INTEGRATION.md`, `docs/MAILERLITE_INTEGRATION.md`, `docs/mailerlite/` (draft emails)
- `docs/seo/keyword-map.md`, `docs/seo/measurement.md`
- Full history of earlier sessions: the agent transcript for this project
