# Draft MailerLite automations

**Status: drafts for founder review. Nothing here has been created in MailerLite, and nothing has been
sent.** Activating any automation needs the founder's approval.

| File                                                   | Automation             | Trigger (proposed)                                         |
| ------------------------------------------------------ | ---------------------- | ---------------------------------------------------------- |
| [welcome-sequence.md](welcome-sequence.md)             | Welcome sequence       | Joins _General newsletter_ (after confirming)              |
| [resource-delivery.md](resource-delivery.md)           | Resource delivery      | Downloads a resource (Phase 6 forms)                       |
| [educational-follow-ups.md](educational-follow-ups.md) | Educational follow-ups | Joins an interest group, starts after the welcome sequence |
| [service-introductions.md](service-introductions.md)   | Service introductions  | Two weeks after the educational follow-ups finish          |

## Rules for every email

- Send only to confirmed subscribers. MailerLite's double opt-in handles this.
- Plain, practical and specific. No hype, urgency tricks, discounts or price-led wording ("affordable",
  "cheap" and similar).
- No testimonials, results, credentials or client names unless they are real and approved.
- No prices. Point to the pricing page and the fixed-fee proposal process instead.
- Never ask for passwords, bank details or financial files by email.
- Every email has the unsubscribe link and the mailing address in the footer (CAN-SPAM).
- Links carry UTM tags so results show up in analytics: `utm_source=mailerlite&utm_medium=email&utm_campaign=<automation>`.

## Merge tags

MailerLite syntax: `{$name}` for the first name, with a fallback set in the editor (for example
"there"). `{$unsubscribe}` and `{$company_address}`-style footer blocks are added by the MailerLite
template.

## Placeholders to resolve

- `[MAILING ADDRESS]` in footers.
- `[RESOURCE NAME]`, `[RESOURCE LINK]` and resource-specific copy once Phase 6 resources exist.
- `[ARTICLE LINK]` placeholders where a matching article is planned but not yet published.
