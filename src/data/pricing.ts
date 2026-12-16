/*
 * How Oakfellow scopes and prices engagements. Used by the pricing page and
 * the fixed-fee panel on service pages.
 */

export const engagementPoints = [
  'Individually scoped to your systems and goals',
  'A transparent written proposal',
  'One fee, agreed before work begins',
  'Clearly defined deliverables and handover',
];

export const engagementModels = [
  {
    title: 'Fixed-fee project',
    description:
      'The way most engagements run. One defined problem, one written scope and one agreed fee, from the first review to a documented handover.',
  },
  {
    title: 'Phased engagement',
    description:
      'For larger or less certain work. A first phase, often a review of your files and systems, has its own deliverable and fee. The next phase is scoped from what it finds, and you decide whether to continue.',
  },
  {
    title: 'Follow-on work',
    description:
      'Extensions, new reports or a periodic refresh after handover are scoped and quoted the same way, as a separate fixed fee. There is no retainer and no minimum commitment.',
  },
];

export const feeFactors = [
  {
    title: 'Scope and complexity',
    description:
      'How many workbooks, accounts, reports or measures are involved, and how intricate the logic is.',
  },
  {
    title: 'Condition of what exists',
    description:
      'A sound file needs refinement; a fragile one may need to be rebuilt before it can be trusted.',
  },
  {
    title: 'Systems and data sources',
    description: 'Each additional system, export or connection adds matching, validation and testing work.',
  },
  {
    title: 'Period and volume',
    description:
      'For cleanup and reconciliation, the number of months covered and the volume of transactions.',
  },
  {
    title: 'Documentation and training',
    description:
      'Every engagement includes a handover. Detailed procedures or training for a wider team are scoped in.',
  },
  {
    title: 'Timeline',
    description:
      'Most engagements follow a standard schedule. Work on a compressed timeline is planned and scoped accordingly.',
  },
];

export const quoteSteps = [
  {
    title: 'Describe the problem',
    description:
      'A few sentences through the quote form or by email. No documents, passwords or financial files are needed at this stage.',
  },
  {
    title: 'Scoping conversation',
    description:
      'We ask focused questions, arrange a short call or review a sample with sensitive details removed, so the scope reflects how your business actually works.',
  },
  {
    title: 'Written proposal',
    description:
      'Scope and exclusions, deliverables, what we need from you, timeline, the fixed fee and payment terms, in plain language.',
  },
  {
    title: 'Agree and begin',
    description:
      'Work starts once you accept the proposal. Any change to the scope or the fee is agreed with you in writing first.',
  },
];

export const alwaysIncluded = [
  'A written scope stating what is and is not included',
  'One fixed fee, agreed before work begins',
  'Deliverables tested against your own numbers',
  'A walkthrough at handover, live or recorded',
  'Plain-language documentation your team can maintain',
];
