# MailerLite setup, step by step

What the website needs from MailerLite, in order. Everything here is done in the MailerLite dashboard.
Menu names can differ slightly from what you see; search the settings for the bold words if a menu has
moved.

The free plan (up to 500 subscribers) covers everything below, including automations. When the 14-day
trial ends, let it fall back to the free plan rather than choosing a paid one.

## 1. Company details (needed for the email footer)

**Account settings → Company** (or **Account settings → General**):

- Company name: `Oakfellow LLC`
- Address: a postal address where you can receive mail. US law (CAN-SPAM) requires one in every
  newsletter. A PO box or a registered mailbox is fine if you'd rather not show a home address.
- Website: `https://oakfellowco.com`

## 2. Sender and domain

**Account settings → Domains → Add domain** → `oakfellowco.com`.

MailerLite then shows two or three DNS records. Add each one in Cloudflare (**oakfellowco.com → DNS →
Records → Add record**), copying type, name and value exactly, then click **Verify** in MailerLite.

**Important, if it asks for an SPF record:** the domain already has one, used by Zoho. A domain may have
only one SPF record, so **edit the existing one** instead of adding a second. It currently reads:

```
v=spf1 include:_spf.porkbun.com include:zohomail.com ~all
```

Insert MailerLite's `include:` value before `~all`. For example, if MailerLite asks for
`include:_spf.mlsend.com`, the record becomes:

```
v=spf1 include:_spf.porkbun.com include:zohomail.com include:_spf.mlsend.com ~all
```

Don't change the `_dmarc` record or the MX records.

Then **Account settings → Senders** (or when creating your first email): add sender
`hello@oakfellowco.com`, name `Oakfellow`, and confirm the verification email that arrives in Zoho.

## 3. Double opt-in and its messages

**Account settings → Subscribe settings** (sometimes **Forms → Subscribe settings**):

- Turn on **Double opt-in for API and integrations**. Without it, people who tick the newsletter box on
  the website are subscribed without confirming, and the website expects them to confirm.
- Click **Edit** on the confirmation email and use this copy:

  **Sender:** Oakfellow, hello@oakfellowco.com

  **Subject:** Please confirm your Oakfellow subscription

  **Body:**

  > Hi {$name},
  >
  > You asked to receive Oakfellow's newsletter when you contacted us through oakfellowco.com. Please
  > confirm that this is the right address.
  >
  > **[Button] Yes, subscribe me**
  >
  > You'll hear from us about once a month with a short, practical guide on spreadsheets, books, reports
  > or cash flow. You can unsubscribe at any time.
  >
  > If you didn't ask for this, ignore this email and you won't be added.
  >
  > Oakfellow

  For `{$name}`, set the fallback to `there`, so it reads "Hi there" when no name is known.

- **Free plan:** the confirmation email and page can't be edited. Instead, set the page shown after
  confirming to redirect to `https://oakfellowco.com/newsletter/confirmed/`, which is on the website
  and carries the copy below. The rest of this section applies only on a paid plan.
- Edit the **confirmation (thank-you) page**:

  **Heading:** You're subscribed.

  **Text:** Thanks for confirming. You'll get Oakfellow's newsletter about once a month: one short,
  practical guide each time. Every email has an unsubscribe link.

  **Button:** Back to Oakfellow → `https://oakfellowco.com/`

## 4. Groups

**Subscribers → Groups → Create group**, six times, with these exact names:

1. General newsletter
2. Excel and spreadsheet resources
3. Bookkeeping resources
4. Reporting and automation
5. Cash flow resources
6. Business operations insights

Open each group. Its ID is the long number in the browser's address bar (`…/groups/123456789…`).

- Paste the **General newsletter** ID into `.env` after `MAILERLITE_GROUP_ID=`.
- Send the other five IDs in chat, with their names. They aren't secret.

## 5. API key

**Integrations → MailerLite API → Generate new token**. Name it `Oakfellow website`. Paste it into
`.env` after `MAILERLITE_API_KEY=`. It is shown only once. Never paste it into chat.

## 6. Welcome sequence (optional; can wait)

Build this only when you're ready to send the newsletter roughly monthly. Nobody receives anything
until they've confirmed, and only confirmed subscribers enter automations.

**Automations → Create workflow → Start from scratch**, name `Welcome sequence`:

1. **Trigger:** "When subscriber joins a group" → **General newsletter**.
2. **Email:** Email 1 from [welcome-sequence.md](welcome-sequence.md).
3. **Delay:** 3 days.
4. **Email:** Email 2.
5. **Delay:** 4 days.
6. **Email:** Email 3.

For each email, copy the subject, preview text and body from
[welcome-sequence.md](welcome-sequence.md). Use MailerLite's default footer, and set the `{$name}`
fallback to `there`. Send yourself a test of each email before you click **Activate**.

## 7. Test

After the keys are connected (the agent does this from `.env`):

1. Send an inquiry on oakfellowco.com with your own address and the newsletter box ticked.
2. The confirmation email should arrive. Click it.
3. In MailerLite you should appear as **Active** in **General newsletter**, plus the group for the
   service you picked.

**Turnstile is needed first.** The website sends a subscriber to MailerLite only if their inquiry passed
the Turnstile spam check, so this test works only once the Turnstile keys are connected.
