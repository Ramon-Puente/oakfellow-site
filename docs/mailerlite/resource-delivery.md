# Resource delivery (draft, not active)

**Status:** depends on the Phase 6 resource download forms, which don't exist yet.
**Trigger:** subscriber requests a resource and confirms their subscription. Proposed: a MailerLite
group or field per resource, set by the download form.
**Emails:** 1 delivery email, plus 1 optional check-in 4 days later.
**Campaign tag:** `utm_campaign=resource-[RESOURCE SLUG]`

---

## Delivery email — immediately

**Subject:** Your copy of [RESOURCE NAME]
**Preview text:** Download link inside, plus how to get the most from it.

Hi {$name},

Here's the [RESOURCE NAME] you asked for:

**[Download [RESOURCE NAME]]([RESOURCE LINK])**

[ONE OR TWO SENTENCES: what the resource helps with and how to start using it.]

A few tips:

- Make a copy before you change anything, so you can always go back to the original.
- [RESOURCE-SPECIFIC TIP]
- If something doesn't fit how your business works, reply and tell us. We improve these based on what
  people actually need.

Please don't send us your completed version if it contains financial details. If you'd like help
setting it up, we can agree a safe way to share what's needed.

Oakfellow

---

## Check-in — day 4 (optional)

**Subject:** Did [RESOURCE NAME] work for you?
**Preview text:** One question, and a related guide.

Hi {$name},

A few days ago you downloaded [RESOURCE NAME]. Did it do what you needed?

If you got stuck, the most common snag is [COMMON ISSUE AND FIX].

If you'd like to go further, this guide covers the next step: [ARTICLE LINK]

Oakfellow

---

_Footer:_ You're receiving this because you requested a resource at oakfellowco.com.
[MAILING ADDRESS] · {$unsubscribe}
