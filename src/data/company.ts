import { business } from '@/config/settings';
import { serviceAreaLine } from '@/lib/business';

/** Who Oakfellow works with. Targeting assumptions, not eligibility rules. */
export const audiences = [
  {
    title: 'Owners and founders',
    description:
      'Of small and mid-sized businesses, typically with around 5 to 50 employees, who need a specific problem fixed properly.',
  },
  {
    title: 'Finance and operations leads',
    description:
      'Controllers, office managers and operations managers who need specialist help with a defined project.',
  },
  {
    title: 'Accounting and CPA firms',
    description:
      'Firms that need subcontracted support with cleanup, reconciliation, spreadsheet or reporting work for their clients.',
  },
  {
    title: 'Consulting firms',
    description:
      'Consultancies that need hands-on finance, data or spreadsheet work delivered within their projects.',
  },
];

/** Services Oakfellow does not provide. Stated plainly to set expectations. */
export const notOffered = [
  'Tax preparation or tax advice',
  'Audits, reviews or other attest services',
  'Legal advice',
  'Investment or financial planning advice',
];

const inPerson = business.serviceArea.inPersonMeetings === 'yes';

/** Answers to common questions about Oakfellow as a firm (not a specific service). */
export const generalFaqs = [
  {
    question: 'What kind of businesses do you work with?',
    answer:
      'Mostly small and mid-sized businesses, typically with around 5 to 50 employees, along with accounting and consulting firms that need specialist support on a project. If you are unsure whether we are a fit, ask.',
  },
  {
    question: 'How does pricing work?',
    answer:
      'Every engagement is individually scoped and priced as one fixed fee. You receive a written proposal setting out the scope, deliverables, timeline and fee before any work begins. Quotes are free and carry no obligation.',
  },
  {
    question: inPerson ? 'Do you meet in person or work remotely?' : 'Do you work remotely?',
    answer: inPerson
      ? `Both. ${serviceAreaLine()} Most of the work itself can be done remotely, so we meet in person when it helps the project.`
      : `${serviceAreaLine()} Projects are delivered remotely, with calls and screen sharing whenever they help.`,
  },
  {
    question: 'Are you an accounting firm?',
    answer:
      'No. Oakfellow is not a CPA firm and does not provide tax, audit or legal services. We fix the spreadsheets, books, reports and forecasts behind your numbers and work alongside your CPA or advisors.',
  },
];
