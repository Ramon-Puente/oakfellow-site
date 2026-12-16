# MailerLite integration

People who ask for the newsletter are added to MailerLite with double opt-in and placed in interest
groups based on the service they asked about. Nobody is added without ticking the consent box, and
cold outreach prospects are never imported.

**Status:**

| Part                                                         | Status                                                                                                                           |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Consent checkbox on the inquiry form, adapter, group routing | Implemented and tested against recorded API responses                                                                            |
| Live connection                                              | **Awaiting credentials** (API key, group IDs, settings below)                                                                    |
| Standalone newsletter signup and resource download forms     | Proposed for Phase 6 (resources). The analytics events `newsletter_signup` and `resource_download` are already defined for them. |
| Email automations                                            | Drafts only, in [docs/mailerlite/](mailerlite/README.md). **Not activated.**                                                     |

## What it does

When an inquiry has newsletter consent _and_ passed the Turnstile spam check
(`src/lead/adapters/mailerlite.ts`):

1. Looks up the email in MailerLite.
2. If the person is **unsubscribed, bounced or marked junk**, it stops. Their choice is never
   overridden.
3. If they are **already a subscriber**, it only adds the relevant groups. They aren't asked to confirm
   again and their fields aren't changed.
4. If they are **new**, it creates them as `unconfirmed` with their name and company, in the right
   groups. MailerLite sends its confirmation email, and the person receives nothing else until they
   confirm.

Only name, email, company and group membership are sent. The inquiry message, budget and other answers
never go to MailerLite.

Inquiries that did not pass the spam check are not sent to MailerLite even with consent, because the
confirmation email could otherwise be aimed at someone else's address. Their consent is still recorded
in Notion, so Oakfellow can add them by hand after a genuine conversation.

## Groups

| Group (suggested name in MailerLite) | Configured in                  | Added when                                           |
| ------------------------------------ | ------------------------------ | ---------------------------------------------------- |
| General newsletter                   | `MAILERLITE_GROUP_ID` variable | Every consenting subscriber                          |
| Excel and spreadsheet resources      | `interestGroups.spreadsheets`  | Service: Excel spreadsheet solutions                 |
| Bookkeeping resources                | `interestGroups.bookkeeping`   | Service: QuickBooks cleanup, Data reconciliation     |
| Reporting and automation             | `interestGroups.reporting`     | Service: Reporting automation, Dashboard development |
| Cash flow resources                  | `interestGroups.cashFlow`      | Service: Cash flow forecasting                       |
| Business operations insights         | `interestGroups.operations`    | Service: Other / not sure                            |

Interest group IDs live in `src/lead/mailerlite-config.ts` (they are not secret). A group left as `null`
is simply not used. `serviceInterests` in the same file controls which service maps to which group.

## Setup

1. **Account settings → Subscribe settings:** turn on **Double opt-in for API and integrations**. Without
   it, MailerLite will not send a confirmation email to subscribers added by the website. Customise the
   confirmation email and confirmation page there, in Oakfellow's voice.
2. **Sender and domain:** add hello@oakfellowco.com as a sender and authenticate the domain (DKIM and
   SPF). This is a DNS change and needs approval.
3. **Fields:** the built-in `name` and `company` fields are used. Nothing else is needed.
4. **Groups:** create the six groups above under _Subscribers → Groups_. Copy each group's ID (it's in
   the group's URL). Put the general newsletter ID in `MAILERLITE_GROUP_ID` and the others in
   `src/lead/mailerlite-config.ts`.
5. **API key:** _Integrations → MailerLite API → Generate new token_, named "Oakfellow website". Set it
   as the `MAILERLITE_API_KEY` secret on the Pages project and the retry Worker.
6. **Footer:** add Oakfellow's mailing address to the email footer. US law (CAN-SPAM) requires a valid
   postal address in commercial email.
7. **Test** from a preview deployment with your own address and newsletter consent ticked. Confirm that
   the confirmation email arrives, that you appear as _unconfirmed_ and then _active_ after confirming,
   and that the groups are right.

## Automations

Draft content for the welcome sequence, resource delivery, educational follow-ups and service
introductions is in [docs/mailerlite/](mailerlite/README.md). Building them in MailerLite and activating
them needs the founder's approval. No campaign or automation has been created or sent.

## Troubleshooting

| `last_error` / skip reason in `deliveries`              | Meaning                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------- |
| skipped: `no consent`                                   | Consent box not ticked (normally no delivery row is created at all). |
| skipped: `unverified`                                   | Inquiry did not pass the spam check. Add by hand if appropriate.     |
| skipped: `subscriber unsubscribed` / `bounced` / `junk` | Person opted out or can't receive mail. Respected.                   |
| skipped: `MailerLite not configured`                    | No API key in that environment.                                      |
| `401`                                                   | API key wrong or revoked.                                            |
| `422`                                                   | MailerLite rejected the data, for example an invalid group ID.       |

## Not done on purpose

- Inquiries without consent are never added, and nothing is imported from outreach lists.
- Existing subscribers' fields are never overwritten, and unsubscribes are never reversed.
- No campaign, automation or broadcast has been activated.
