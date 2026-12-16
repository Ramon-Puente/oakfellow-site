# Services

One file per service page. The file name becomes the URL: `quickbooks-cleanup.md` → `/services/quickbooks-cleanup/`.

- Start every new service with `status: draft`. Drafts appear (with a banner) in local and preview builds, never in production.
- Set `status: published` only when the page is complete. The build audit blocks publishing if symptoms, deliverables, process steps or FAQs are missing, if placeholder text such as `[[TODO]]` remains, or if `seo.primaryKeyword` duplicates another published page.
- `category` places the service in the Finance, Data or Operations column of the navigation.
- `pricing` is shown only when pricing display is switched on in `src/data/settings/pricing.json`.

The schema is defined in `src/content.config.ts`.
