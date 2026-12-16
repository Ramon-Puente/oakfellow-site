import business from '../data/settings/business.json' with { type: 'json' };
import type { Inquiry } from './store.ts';
import { contactRows, projectRows, serviceLabel, sourceRows, type Row } from './summary.ts';

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

/** A section is a heading plus labelled rows or plain paragraphs. */
interface Section {
  heading?: string;
  rows?: Row[];
  paragraphs?: string[];
  list?: string[];
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function renderText(sections: Section[]): string {
  return sections
    .map((s) =>
      [
        s.heading,
        ...(s.rows ?? []).map(([label, value]) => `${label}: ${value}`),
        ...(s.paragraphs ?? []),
        ...(s.list ?? []).map((item, i) => `${i + 1}. ${item}`),
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n');
}

function renderHtml(sections: Section[]): string {
  const body = sections
    .map((s) => {
      const parts: string[] = [];
      if (s.heading) {
        parts.push(
          `<h2 style="margin:28px 0 8px;font:600 16px Georgia,serif;color:#252925">${escapeHtml(s.heading)}</h2>`,
        );
      }
      if (s.rows?.length) {
        const rows = s.rows
          .map(
            ([label, value]) =>
              `<tr><td style="padding:3px 16px 3px 0;color:#4a4f49;vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:3px 0;color:#252925">${escapeHtml(value)}</td></tr>`,
          )
          .join('');
        parts.push(
          `<table role="presentation" style="border-collapse:collapse;font-size:14px">${rows}</table>`,
        );
      }
      for (const p of s.paragraphs ?? []) {
        parts.push(`<p style="margin:0 0 12px;white-space:pre-wrap">${escapeHtml(p)}</p>`);
      }
      if (s.list?.length) {
        parts.push(
          `<ol style="margin:0 0 12px;padding-left:20px">${s.list.map((i) => `<li style="margin-bottom:6px">${escapeHtml(i)}</li>`).join('')}</ol>`,
        );
      }
      return parts.join('');
    })
    .join('');
  return `<!doctype html><html lang="en"><body style="margin:0;background:#f7f5ee"><div style="max-width:600px;margin:0 auto;padding:32px 24px;font:15px/1.6 -apple-system,'Segoe UI',Arial,sans-serif;color:#252925">${body}</div></body></html>`;
}

const render = (subject: string, sections: Section[]): EmailContent => ({
  subject,
  text: renderText(sections),
  html: renderHtml(sections),
});

/** Internal alert with everything needed to reply. */
export function notificationEmail(inquiry: Inquiry, notionUrl?: string): EmailContent {
  const sections: Section[] = [
    {
      paragraphs: [
        `New website inquiry ${inquiry.id}. Reply to this email to answer ${inquiry.data.name} directly.`,
      ],
    },
    { heading: 'Contact', rows: contactRows(inquiry) },
    { heading: 'Project', rows: projectRows(inquiry) },
    { heading: 'What is not working', paragraphs: [inquiry.data.description] },
    { heading: 'Source', rows: sourceRows(inquiry) },
  ];
  if (notionUrl) sections.push({ paragraphs: [`Notion: ${notionUrl}`] });
  return render(
    `New inquiry ${inquiry.id}: ${serviceLabel(inquiry)} – ${inquiry.data.businessName}`,
    sections,
  );
}

/**
 * Greeting name, only when it looks like a name. The acknowledgment goes to
 * whatever address was entered, so it never repeats free text that could be
 * used to send spam through the form.
 */
export function greetingName(name: string): string | null {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return /^[\p{L}][\p{L}'’-]{0,29}\.?$/u.test(first) ? first : null;
}

/** Confirmation to the visitor. */
export function acknowledgmentEmail(inquiry: Inquiry, siteUrl: string): EmailContent {
  const name = greetingName(inquiry.data.name);
  const service =
    inquiry.data.service === 'not-sure' || inquiry.data.service === 'other' ? null : serviceLabel(inquiry);
  const reply = business.responseTime
    ? `We will reply within ${business.responseTime}.`
    : 'We will be in touch shortly.';
  const signature = [business.name, business.descriptor, business.email, siteUrl].filter(Boolean).join('\n');
  return render(`We received your inquiry (${inquiry.id})`, [
    {
      paragraphs: [
        name ? `Hello ${name},` : 'Hello,',
        `Thank you for contacting ${business.name}. We have received your inquiry${service ? ` about ${service.toLowerCase()}` : ''}. ${reply}`,
        `Your reference is ${inquiry.id}. If you would like to add anything, reply to this email and include the reference.`,
      ],
    },
    {
      heading: 'What happens next',
      list: [
        'We review what you sent and reply, often with a few questions.',
        'If it helps, we arrange a short call or look at a sample with sensitive details removed.',
        'You receive a written proposal setting out the scope, deliverables, timeline and fixed fee.',
      ],
    },
    {
      paragraphs: [
        'Please do not send passwords, bank details or confidential financial files by email.',
        signature,
      ],
    },
  ]);
}
