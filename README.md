# Oakfellow website

Marketing website for Oakfellow — Finance · Data · Operations. Static [Astro](https://astro.build) site, hosted on Cloudflare Pages, content edited as Markdown files directly or through [Pages CMS](https://pagescms.org).

Everything runs on free tiers. Nothing in this repository contains secrets.

## Requirements

- Node 26 (pinned in `.nvmrc`). With nvm: `nvm install && nvm use`.

```sh
npm ci
npm run dev        # http://localhost:4321
```

## Scripts

| Command                    | What it does                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`              | Local dev server with drafts visible                                                        |
| `npm run build`            | Content audit → static build into `dist/` → link check → SEO check. Fails on errors         |
| `npm run preview`          | Serves the last build locally                                                               |
| `npm test`                 | Content audit, SEO and robots rules, CMS config coverage, colour contrast, lead system      |
| `npm run check`            | TypeScript and Astro type check                                                             |
| `npm run dev:api`          | Serves the last build plus the inquiry API on http://localhost:8788 (Cloudflare runtime)    |
| `npm run db:migrate:local` | Creates or updates the local lead database                                                  |
| `npm run notion:schema`    | Read-only comparison of the Notion lead database with the field mapping                     |
| `npm run audit`            | Content audit only                                                                          |
| `npm run brand`            | Regenerates logos, favicons and the default social image from the source SVG                |
| `npm run indexnow`         | After a production deploy, tells IndexNow search engines (Bing and others) about live pages |
| `npm run format`           | Prettier                                                                                    |

CI (`.github/workflows/ci.yml`) runs formatting, tests, type check, build and `npm audit` on every push and pull request.

## Environments

`SITE_ENV` controls what a build shows and whether search engines may index it.

| `SITE_ENV`    | Drafts             | Search engines            | Unfinished launch settings |
| ------------- | ------------------ | ------------------------- | -------------------------- |
| `development` | Shown with banners | `noindex`                 | Warning                    |
| `preview`     | Shown with banners | `noindex`                 | Warning                    |
| `production`  | Hidden             | Indexable (custom domain) | Build fails                |

`SITE_URL` is the canonical origin. Local development defaults to `http://localhost:4321`; preview and production builds default to `https://oakfellowco.com` (set in `src/config/indexing.mjs`). See `.env.example` for every variable.

## Where things live

```
brand/source/oakfellow-logo.svg  Source logo; every other logo file is generated from it
src/content/                     Pages written as Markdown (services, team, locations, …)
src/data/settings/               Business details, page titles/descriptions, pricing display, crawler policy (JSON)
src/config/                      Navigation, page registry, site constants
src/content.config.ts            Schemas: what each content type must contain
scripts/lib/content-audit.mjs    Publishing rules checked before every build
scripts/lib/seo-check.mjs        SEO rules checked on the built HTML after every build
src/lib/seo.ts                   Page titles, canonicals and structured data (JSON-LD)
src/lib/indexing.ts              The list of indexable pages behind sitemap.xml and llms.txt
docs/seo/keyword-map.md          Which page targets which search intent
docs/seo/measurement.md          Analytics events and how results are measured
src/legal/, src/config/legal.ts  Privacy policy and terms templates, and their review switch
functions/api/inquiry.ts         Inquiry endpoint (Cloudflare Pages Function)
src/lead/                        Lead system: validation, storage, Notion, email, MailerLite
workers/lead-retry/              Scheduled Worker that retries deliveries and applies retention
migrations/                      Lead database schema (Cloudflare D1)
src/styles/global.css            Design tokens (colours, type scale)
.pages.yml                       Pages CMS forms
public/_headers                  Security and caching headers on Cloudflare
public/_redirects                Path redirects on Cloudflare
```

Each `src/content/*` folder has a `_README.md` explaining its rules.

## Editing content

Every entry has a `status`: `draft`, `review` or `published`. Only `published` entries appear on the live site, and only if they pass the content audit. The audit blocks a build when, for example, placeholder text such as `[[TODO]]` remains, required sections are missing, two pages target the same primary keyword, a city page is too similar to another, a case study lacks approval, or a testimonial lacks recorded consent.

**Through Pages CMS (recommended).** Sign in at [app.pagescms.org](https://app.pagescms.org) with GitHub, open this repository, and edit through forms. Each save is a commit; Cloudflare rebuilds the site from it. If a save fails the audit, the previous version stays live. Editors can be invited by email without a GitHub account.

**Directly.** Edit the Markdown or JSON files and push. Run `npm run build` first to see audit results locally.

Common tasks:

- **New service.** Add a file in `src/content/services/` (the filename becomes the URL). It appears automatically in the navigation, footer, services hub and sitemap once published.
- **New industry.** Add a file in `src/content/industries/` with at least three industry-specific problems and one linked service. Service pages link to every industry that lists them.
- **New city.** Add a file in `src/content/locations/` with at least two official sources backing its local details, and remove the city from Settings → Business details → Other communities served. Until a city is researched, keep it in that list: it is named on `/locations/` without a thin page of its own.
- **City + service page** (`/locations/<city>/<service>/`). Add a file in `src/content/local-services/` only with evidence of distinct local demand (recorded in `demandEvidence`). It goes live only when both the city and the service are published.
- **Team member.** Add a file in `src/content/team/`. `visibility` is `public` (name, photo, bio), `role-only` (role and anonymous bio) or `hidden`. Credentials display only once marked `verified`.
- **Business details, page titles and descriptions, pricing display, AI crawlers.** Edit the files in `src/data/settings/`, or use the Settings section in Pages CMS.

## Inquiries and leads

The contact form posts to a Cloudflare Pages Function. Each inquiry is checked (spam protection, rate
limits, validation), stored in a Cloudflare D1 database and only then confirmed to the visitor. It is
then delivered to the Notion lead database, emailed to Oakfellow, acknowledged to the visitor, and added
to MailerLite only with newsletter consent. Failed deliveries are retried by a scheduled Worker.
`INTEGRATIONS_MODE=mock` (the default) logs deliveries instead of calling the real services.

- [docs/LEAD_SYSTEM.md](docs/LEAD_SYSTEM.md): how it works, local development, deployment, operations
- [docs/NOTION_INTEGRATION.md](docs/NOTION_INTEGRATION.md): connecting the Notion lead database
- [docs/MAILERLITE_INTEGRATION.md](docs/MAILERLITE_INTEGRATION.md): newsletter groups and double opt-in
- [docs/mailerlite/](docs/mailerlite/README.md): draft email automations (not active)

## Privacy policy and terms

`/privacy/` and `/terms/` are templates in `src/legal/` for founder and legal review. Until a document is
marked `reviewed` in `src/config/legal.ts`, it is left out of production builds and navigation, and
previews show it with a review banner and highlighted `[PLACEHOLDERS]`. The build fails if a reviewed
document still has placeholders or no effective date. A commercial site that collects personal
information from California residents needs a privacy policy (CalOPPA), so review it before launch.

## Search engines

Generated on every build, from the same settings and content as the pages:

- **`/sitemap.xml`** lists only pages that are built, published and not marked "hide from search engines". Drafts never appear, even on previews. `lastmod` comes from each entry's `updatedAt`.
- **`/robots.txt`** comes from `src/data/settings/crawlers.json`. Preview builds block all crawlers. Production allows search engines and AI answer engines (Googlebot, Bingbot, OAI-SearchBot, Claude-SearchBot, PerplexityBot and others). AI training crawlers are allowed or blocked separately with one switch.
- **`/llms.txt`** is a plain-text summary for AI tools. It is supplementary and not a ranking factor.
- **Structured data** (JSON-LD) on every page: Organization, WebSite and WebPage everywhere; Service and FAQPage on service pages; FAQPage wherever FAQs are shown; BreadcrumbList with the breadcrumbs. Built only from settings and visible content. The SEO check fails the build if FAQ or price markup does not match the page, or if ratings or reviews ever appear.
- **Titles and descriptions.** Content pages set theirs in the "Search engines" fields. Fixed pages (home, about, pricing, …) use `src/data/settings/seo.json`. The audit blocks duplicate titles, descriptions and primary keywords across all of them.

## Deployment (Cloudflare Pages)

Connect the GitHub repository in the Cloudflare dashboard (Workers & Pages → Create → Pages → Connect to Git):

- Build command: `npm run build`
- Build output directory: `dist`
- Environment variables, **Production**: `SITE_ENV=preview` until launch, then `SITE_ENV=production`. `SITE_URL` defaults to `https://oakfellowco.com`.
- Environment variables, **Preview**: `SITE_ENV=preview`.

Cloudflare reads the Node version from `.nvmrc`. Secrets for the lead system (Notion, MailerLite, Resend, Turnstile) are added in Cloudflare only, never in this repository. The lead database binding, secrets and retry Worker are set up as described in [docs/LEAD_SYSTEM.md](docs/LEAD_SYSTEM.md#deployment).

Connecting the custom domain changes DNS and is done only at launch.

### Launch checklist (search)

Do these in order, at launch:

1. **Custom domain.** In the Pages project → Custom domains, add `oakfellowco.com` (Cloudflare creates the DNS record). Add `www.oakfellowco.com` too, then add a redirect rule on the zone (Rules → Redirect Rules → "Redirect from WWW to root") so `www` permanently redirects to the root domain.
2. **Go live.** Set `SITE_ENV=production` for the Production environment and redeploy. Check that `https://oakfellowco.com/robots.txt` shows `Allow: /` and a `Sitemap:` line.
3. **AI crawler settings on Cloudflare.** Security → Settings → AI Crawler and Agent access policies: keep Search, Agent and Training on **Allow** (the default for new domains). Do not choose **Block** for Training: since September 2026 it also blocks Googlebot and Bingbot. To opt out of AI training later, use **Disallow AI Training** there and turn off "Allow AI training crawlers" in Pages CMS.
4. **Google Search Console.** Add a **Domain** property for `oakfellowco.com` and verify through DNS (Search Console offers a one-click Cloudflare option). This covers `www`, the root domain and both protocols. Then submit `https://oakfellowco.com/sitemap.xml`. Alternative without DNS: a URL-prefix property verified with the `GOOGLE_SITE_VERIFICATION` meta tag variable.
5. **Bing Webmaster Tools.** Sign in and choose "Import from Google Search Console". Alternatively verify with `BING_SITE_VERIFICATION`.
6. **IndexNow (optional).** Either turn on Cloudflare **Crawler Hints** (Caching → Configuration), which sends IndexNow signals automatically, or generate a key (`openssl rand -hex 16`), set `INDEXNOW_KEY` in Cloudflare and in your local `.env`, redeploy, and run `npm run indexnow` after publishing changes.
7. **Validate.** Run the home page and one service page through [Google's Rich Results Test](https://search.google.com/test/rich-results) and the [Schema Markup Validator](https://validator.schema.org).
