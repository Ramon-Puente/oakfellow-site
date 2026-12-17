# Keyword-to-page map

Which page owns which search intent, so pages do not compete with each other. The primary keyword for each page is also stored on the page itself (`seo.primaryKeyword` in content, `src/data/settings/seo.json` for fixed pages). The content audit fails the build if two published pages share one.

**Every keyword here is a hypothesis.** No keyword tool data (volumes, difficulty, traffic) was available, and none is invented. The themes come from the brief's example keywords, the language customers use on competitor pages, and the services themselves. Replace hypotheses with evidence once Search Console has a few months of impressions: Performance → Queries shows the searches that actually lead to each page.

Last reviewed: 2026-12-16.

## Rules

- **One intent, one page.** If a new page would target an intent already owned below, improve the existing page instead, or pick a clearly different intent.
- **Local pages need local substance.** "Service in City" pages (Phase 5) are published only when there is evidence of demand and genuinely local content. They target the city-qualified version of a service intent; the service page keeps the unqualified version.
- **Questions belong to articles.** Informational searches ("how to reconcile two spreadsheets") go to resource articles that link to the matching service. Service pages answer only the questions a buyer asks.

## Live and ready pages

| URL                                       | Primary keyword theme                                 | Intent        | Stage      | Priority |
| ----------------------------------------- | ----------------------------------------------------- | ------------- | ---------- | -------- |
| `/`                                       | small business finance and data consultant sacramento | Commercial    | Awareness  | High     |
| `/services/`                              | small business finance and data services              | Commercial    | Awareness  | Medium   |
| `/services/excel-spreadsheet-solutions/`  | excel spreadsheet repair service                      | Transactional | Decision   | High     |
| `/services/quickbooks-cleanup/`           | quickbooks cleanup service                            | Transactional | Decision   | High     |
| `/services/reporting-automation/`         | reporting automation consultant                       | Transactional | Decision   | High     |
| `/services/data-reconciliation/`          | financial data reconciliation services                | Transactional | Decision   | Medium   |
| `/services/dashboard-development/`        | power bi dashboard development                        | Transactional | Decision   | High     |
| `/services/cash-flow-forecasting/`        | cash flow forecasting services                        | Transactional | Decision   | High     |
| `/pricing/`                               | fixed-fee finance and data consulting                 | Commercial    | Evaluation | Medium   |
| `/our-process/`                           | fixed-price consulting project process                | Commercial    | Evaluation | Low      |
| `/about/`                                 | about oakfellow                                       | Navigational  | Evaluation | Low      |
| `/team/`                                  | oakfellow team                                        | Navigational  | Evaluation | Low      |
| `/contact/`                               | request a quote                                       | Transactional | Decision   | —        |
| `/industries/`                            | small business finance help by industry               | Commercial    | Awareness  | Medium   |
| `/industries/construction/`               | job costing and reporting for contractors             | Commercial    | Evaluation | High     |
| `/industries/home-services/`              | home service business bookkeeping and reporting       | Commercial    | Evaluation | Medium   |
| `/industries/professional-services/`      | professional services firm financial reporting        | Commercial    | Evaluation | Medium   |
| `/industries/ecommerce/`                  | ecommerce payout reconciliation                       | Commercial    | Evaluation | Medium   |
| `/industries/manufacturing-distribution/` | inventory and margin reporting for manufacturers      | Commercial    | Evaluation | Medium   |
| `/locations/`                             | greater sacramento service area                       | Navigational  | Awareness  | Low      |
| `/locations/sacramento/`                  | excel and quickbooks help sacramento                  | Transactional | Decision   | High     |
| `/locations/roseville/`                   | quickbooks and excel help roseville                   | Transactional | Decision   | High     |
| `/locations/rocklin/`                     | business reporting and excel help rocklin             | Transactional | Decision   | Medium   |
| `/locations/folsom/`                      | excel and quickbooks help folsom                      | Transactional | Decision   | Medium   |

Service, industry and city pages are in `review` status and will enter the sitemap when published.

### Local pages (Phase 5)

Each city page leads with a different service mix, based on what its official sources say about the local economy, so the four do not compete with each other or with the service pages:

- **Sacramento:** Excel and reporting first (professional firms around government), plus cash flow forecasting for businesses with long institutional payment cycles. Local hook: no general business license, but an annual Business Operations Tax on gross receipts.
- **Roseville:** QuickBooks cleanup and reconciliation first (health care, retail and automotive, food service). Local hook: license fee banded by gross receipts, with first-year estimates trued up.
- **Rocklin:** reporting, dashboards and spreadsheets first (Stage 2 firms of 10–99 employees, professional and technical services). Local hook: license tax on prior-year gross receipts, due each July.
- **Folsom:** reconciliation of point-of-sale and processor data (Historic District retail and dining), practice reporting and forecasting for technology firms.

Every city page cites official sources (city sites, municipal codes, the Greater Sacramento Economic Council, BLS) with access dates. Research notes with exact quotes and an "avoid" list per city were kept locally in `.tmp/research/` (not committed); re-check facts such as fee rules before each annual review.

**Secondary markets** (Lincoln, Granite Bay, Citrus Heights, Rancho Cordova, Auburn, Loomis, Elk Grove, Fair Oaks, Orangevale, Carmichael, El Dorado Hills, West Sacramento) are named on `/locations/` from Settings → Business details, without pages of their own. Give a city its own page only after the same level of research.

**City + service pages** (`/locations/<city>/<service>/`): the template exists, but none are written. Add one only when Search Console shows distinct local demand (for example impressions for "quickbooks cleanup roseville" landing on the general service page) and record that in `demandEvidence`.

## Page detail

### Home — `/`

- **Secondary themes:** Excel and QuickBooks help Sacramento; business reporting consultant Sacramento; small business systems consultant.
- **Customer problem:** "Our numbers, books or spreadsheets are a mess and we do not know who fixes this."
- **Conversion objective:** Route to the right service page, or request a quote.
- **Related pages:** all six services, `/our-process/`, `/pricing/`.

### Excel spreadsheet solutions — `/services/excel-spreadsheet-solutions/`

- **Secondary themes:** excel consultant for small business; excel spreadsheet help; excel automation consultant; Excel help Sacramento (local variant, see Phase 5).
- **Customer problem:** A business-critical workbook is broken, slow, fragile or understood by one person.
- **Conversion objective:** Quote request with the service preselected.
- **Related pages:** reporting automation, data reconciliation, dashboard development.
- **Boundary:** Dashboards built in Excel belong to dashboard development; recurring report refreshes belong to reporting automation.

### QuickBooks cleanup — `/services/quickbooks-cleanup/`

- **Secondary themes:** catch-up bookkeeping; QuickBooks reconciliation help; bookkeeping cleanup; catch-up bookkeeping Roseville (local variant).
- **Customer problem:** Books are months behind or unreliable, usually before tax season or a lender request.
- **Conversion objective:** Quote request.
- **Related pages:** data reconciliation, cash flow forecasting, reporting automation.
- **Boundary:** Reconciliation inside QuickBooks (bank and card accounts against statements) belongs here. Matching records across different systems belongs to data reconciliation.

### Reporting automation — `/services/reporting-automation/`

- **Secondary themes:** automate weekly reports; business reporting consultant; management reporting; business reporting consultant Sacramento (local variant).
- **Customer problem:** Someone rebuilds the same report by hand every week or month.
- **Conversion objective:** Quote request.
- **Related pages:** dashboard development, Excel spreadsheet solutions, data reconciliation.
- **Boundary:** Interactive visual dashboards belong to dashboard development; this page owns the recurring, refreshable report.

### Data reconciliation — `/services/data-reconciliation/`

- **Secondary themes:** reconcile two spreadsheets (also an article topic); bank reconciliation help; sales-to-deposit reconciliation.
- **Customer problem:** The bank, accounting system and sales platform never agree.
- **Conversion objective:** Quote request.
- **Related pages:** QuickBooks cleanup, Excel spreadsheet solutions, reporting automation.

### Dashboard development — `/services/dashboard-development/`

- **Secondary themes:** small business dashboard; KPI dashboard consultant; Excel dashboard development.
- **Customer problem:** Owners cannot see the numbers that matter without asking several people.
- **Conversion objective:** Quote request.
- **Related pages:** reporting automation, data reconciliation, cash flow forecasting.

### Cash flow forecasting — `/services/cash-flow-forecasting/`

- **Secondary themes:** 13-week cash flow forecast; small business cash flow planning; cash flow scenario planning; small business financial modeling.
- **Customer problem:** Profitable on paper, but cash is tight and payroll weeks are stressful.
- **Conversion objective:** Quote request.
- **Related pages:** QuickBooks cleanup, dashboard development, reporting automation.

### Pricing — `/pricing/`

- **Secondary themes:** how consulting projects are priced; fixed-fee consulting; QuickBooks cleanup cost; Excel consultant pricing.
- **Customer problem:** "What will this involve, and will the fee change once work starts?"
- **Conversion objective:** Quote request; build confidence in the scoping process and the agreed fee.
- **Boundary:** Each service page answers its own pricing question briefly and links here.
- **Note:** Price ranges are not published while prices are being validated (Settings → Pricing display). Cost-related searches are answered with how fees are set, not with numbers.

## Planned pages (later phases)

| URL pattern                    | Theme                                                         | Phase | Notes                                                                 |
| ------------------------------ | ------------------------------------------------------------- | ----- | --------------------------------------------------------------------- |
| `/locations/<city>/`           | secondary markets (see above)                                 | later | Only with verified local detail and at least two sources              |
| `/locations/<city>/<service>/` | QuickBooks cleanup Sacramento, catch-up bookkeeping Roseville | later | Only with evidence of demand; the audit requires `demandEvidence`     |
| `/resources/<article>/`        | how to reconcile two spreadsheets; what is a 13-week forecast | 6     | Informational; each links to one service                              |
| `/tools/<calculator>/`         | cash flow runway calculator; cleanup cost estimator           | 6     | Original tools; inputs never sent to analytics or marketing platforms |

## Competitive landscape (observed 2026-12-15)

Notes from public search results, not ranking data:

- **QuickBooks cleanup** is crowded locally. Several Roseville, Sacramento and Citrus Heights bookkeeping firms publish cleanup and catch-up pages, usually as a gateway to monthly bookkeeping plans. Their pages are similar checklists (reconcile, recategorize, chart of accounts) with local addresses and phone numbers. Oakfellow's angle: a one-time project with a fixed price, no monthly plan required, plus the reporting and forecasting work that follows a cleanup.
- **Excel repair, reporting automation and dashboards** have fewer local specialists. Results mix regional BI consultancies, a Davis-based automation consultancy, and national freelancers. Few pages publish prices or explain deliverables concretely, which is a gap Oakfellow's service pages address.
- **Cash flow forecasting** results for fixed-price 13-week forecasts are dominated by UK accountancy firms, with few US small-business equivalents. This is a plausible content and service gap for US searches; validate with Search Console data.
- **Data reconciliation** as a standalone small-business service is rarely marketed locally; most results are enterprise software. Treat it as a lower-volume, high-intent page and support it with articles.
