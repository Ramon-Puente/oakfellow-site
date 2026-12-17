# Measurement

How to tell whether the website is working, keeping **traffic** (are people finding and reading the
site?) separate from **commercial results** (is it producing inquiries and clients?). Traffic is a
leading indicator. Inquiries and won work are what count.

## Status

| Part                                                              | Status                                                                          |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Event tracking code, attribution capture, privacy safeguards      | Implemented                                                                     |
| Lead attribution stored with every inquiry (D1 and Notion)        | Implemented and tested                                                          |
| GA4 / Cloudflare Web Analytics                                    | **Awaiting IDs** (`PUBLIC_GA4_MEASUREMENT_ID`, `PUBLIC_CF_WEB_ANALYTICS_TOKEN`) |
| Google Search Console and Bing Webmaster Tools                    | Set up at launch (see README, "Search engines")                                 |
| `resource_download`, `newsletter_signup`, `calculator_use` events | Defined; wired up when the Phase 6 resources and tools are built                |

## Privacy rules

- Analytics load **only on production builds** and only when an ID is configured.
- GA4 is **opt-in**: a cookie banner (`src/components/layout/ConsentBanner.astro`) asks first, and GA4
  loads only after "Accept". The choice is stored in `localStorage` (`oakfellow:analytics-consent`); the
  footer's "Cookie settings" link reopens the banner, and declining removes the `_ga` cookies. Expect
  GA4 to undercount, since many visitors decline.
- Visitors with **Global Privacy Control** or **Do Not Track** turned on never see the banner and are
  not tracked by GA4.
- **No personal or financial data** goes to analytics: no names, emails, phone numbers, form answers,
  calculator inputs or amounts. Events carry only an allow-listed set of parameters (below), enforced in
  `src/scripts/analytics.ts`.
- Page addresses sent to GA4 keep only the path and UTM tags. Google signals and ad personalisation are
  off.
- The privacy policy describes this setup. Keep them in sync.

## The three layers

### 1. Search visibility (traffic) — Google Search Console, Bing Webmaster Tools

| Metric                              | Question it answers                                    | Cadence |
| ----------------------------------- | ------------------------------------------------------ | ------- |
| Indexed pages vs sitemap            | Can search engines see every page we want found?       | Monthly |
| Impressions by page and query       | Are we appearing for the searches in the keyword map?  | Monthly |
| Clicks and click-through rate       | Do titles and descriptions earn the click?             | Monthly |
| Average position for target queries | Are service pages moving up for their primary keyword? | Monthly |

Compare queries against [keyword-map.md](keyword-map.md). A page getting impressions for the wrong
queries needs its content or title adjusting, not more links.

### 2. Engagement (traffic quality) — GA4 or Cloudflare Web Analytics

| Metric                                            | Source event                                        |
| ------------------------------------------------- | --------------------------------------------------- |
| Service page visits, by service                   | `view_service`                                      |
| Quote and consultation call-to-action clicks      | `quote_cta_click`, `consultation_cta_click`         |
| Email and phone link clicks                       | `email_click`, `phone_click`                        |
| Form starts that failed, and why                  | `inquiry_error` (`error_type`)                      |
| Landing pages and channels that lead to inquiries | GA4 acquisition reports filtered on `generate_lead` |

Cloudflare Web Analytics, if used instead, gives page views, referrers and countries without cookies,
but no custom events.

### 3. Commercial results — the lead database and Notion

These come from the lead system, not analytics, so ad blockers and opt-outs don't affect them.

| Metric                                | Source                                                                  | Cadence   |
| ------------------------------------- | ----------------------------------------------------------------------- | --------- |
| Inquiries received, by service        | D1 `inquiries` (query below) or Notion                                  | Monthly   |
| Inquiries by channel and landing page | Attribution stored with each inquiry (UTM tags, referrer, landing page) | Monthly   |
| Qualified leads                       | Notion lead status                                                      | Monthly   |
| Proposals sent, proposals accepted    | Notion                                                                  | Monthly   |
| Revenue from website-sourced clients  | Notion / accounting, `Lead source = Website`                            | Quarterly |
| Time to first reply                   | Notion (submission timestamp vs first contact)                          | Monthly   |

```sql
-- Inquiries per month and service (run with wrangler d1 execute … --remote)
SELECT substr(created_at, 1, 7) AS month, service, count(*) AS inquiries
FROM inquiries GROUP BY month, service ORDER BY month DESC, inquiries DESC;

-- Inquiries by first-touch source
SELECT coalesce(json_extract(attribution, '$.utmSource'),
                json_extract(attribution, '$.referrer'), 'direct') AS source,
       count(*) AS inquiries
FROM inquiries WHERE created_at >= date('now', '-90 days')
GROUP BY source ORDER BY inquiries DESC;
```

D1 keeps the attribution after contact details are cleared, so these queries work for the full history.

## Events

All events are sent through `track()` in `src/scripts/analytics.ts`, which also fires a browser event
(`oakfellow:track`) for debugging and future tools.

| Event                    | Fires when                                                            | Parameters     | Wired   |
| ------------------------ | --------------------------------------------------------------------- | -------------- | ------- |
| `view_service`           | A service page is viewed                                              | `service`      | yes     |
| `quote_cta_click`        | A "Request a quote" button is clicked (home, service pages, CTA band) | `cta_location` | yes     |
| `consultation_cta_click` | A consultation/scheduling link is clicked                             | `cta_location` | yes     |
| `inquiry_submit`         | The form passes browser validation and is sent                        | `service`      | yes     |
| `generate_lead`          | **The server confirms the inquiry is stored**                         | `service`      | yes     |
| `inquiry_error`          | Validation, rate limit, spam check or network failure                 | `error_type`   | yes     |
| `email_click`            | Any `mailto:` link is clicked                                         | `cta_location` | yes     |
| `phone_click`            | Any `tel:` link is clicked                                            | `cta_location` | yes     |
| `resource_download`      | A resource is downloaded                                              | `resource`     | Phase 6 |
| `newsletter_signup`      | The standalone newsletter form succeeds                               | none           | Phase 6 |
| `calculator_use`         | A business tool produces a result                                     | `tool`         | Phase 6 |

`generate_lead` is the conversion. It fires only after the server has durably stored the inquiry,
never on a button click. Visitors without JavaScript, or who block analytics, don't trigger it, so GA4
will always show fewer leads than D1. Use D1/Notion for the true count and GA4 for the relative
performance of pages and channels.

## GA4 setup (when approved)

1. Create a GA4 property and a web data stream for `https://oakfellowco.com`. Set
   `PUBLIC_GA4_MEASUREMENT_ID` (format `G-XXXXXXX`) as a **production** build variable in Cloudflare
   Pages.
2. _Admin → Data collection_: leave Google signals **off**. _Admin → Data retention_: choose the period
   stated in the privacy policy.
3. _Admin → Events_: mark `generate_lead` as a **key event**.
4. _Admin → Custom definitions_: add event-scoped custom dimensions for `service`, `cta_location`,
   `error_type`, `resource` and `tool`.
5. Don't link Google Ads or enable advertising features without updating the privacy policy first.
6. Verify with GA4 _DebugView_ on a production preview, then send one test inquiry and confirm a single
   `generate_lead`.

## Campaign links

Tag every link you control outside the website, so inquiries can be traced to their source:

| Where                     | `utm_source` | `utm_medium` | `utm_campaign`              |
| ------------------------- | ------------ | ------------ | --------------------------- |
| MailerLite emails         | `mailerlite` | `email`      | automation or campaign name |
| LinkedIn posts / profile  | `linkedin`   | `social`     | e.g. `profile`, post topic  |
| Google Business Profile   | `google`     | `organic`    | `gbp`                       |
| Email signature           | `signature`  | `email`      | `signature`                 |
| Partner or referral sites | partner name | `referral`   | partner name                |

Use lowercase and hyphens. UTM values are visible in the URL and must never contain personal
information.

## Monthly review (30 minutes)

1. **Commercial first:** inquiries this month vs last, by service and source. How many were qualified?
   Any proposals accepted?
2. **Search:** Search Console clicks and impressions for service pages. Any target queries gained or
   lost?
3. **Engagement:** service page visits and quote clicks. A page with visits but no quote clicks needs a
   clearer next step. A page with quote clicks but few `generate_lead` events may have a form problem:
   check `inquiry_error` reasons.
4. **Lead system health:** any inquiries in `attention` status (see [LEAD_SYSTEM.md](../LEAD_SYSTEM.md#operations)).
5. Note one change to make, and check last month's change.
