import { z } from 'zod';
import {
  budgetOptions,
  contactMethodOptions,
  otherServiceOptions,
  timeframeOptions,
} from '../data/inquiry.ts';
import services from './generated/services.json' with { type: 'json' };

interface Option {
  value: string;
  label: string;
}

export const serviceOptions: Option[] = [
  ...services.map((s) => ({ value: s.id, label: s.label })),
  ...otherServiceOptions,
];

export function optionLabel(options: Option[], value: string | undefined): string | undefined {
  return options.find((o) => o.value === value)?.label;
}

const values = (options: Option[]) => options.map((o) => o.value) as [string, ...string[]];

/** Single-line text: newlines and tabs collapse to spaces so values are safe in headers and subjects. */
const line = (max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ?? '').replace(/[\r\n\t]+/g, ' ').trim())
    .pipe(z.string().max(max, `Please keep this under ${max} characters.`));

const optionalLine = (max: number) => line(max).transform((v) => v || undefined);

const choice = (options: Option[], message: string) =>
  z.enum(values(options), { error: () => ({ message }) });

/** Accepts "example.com" as well as full URLs; stores an absolute http(s) URL. */
const website = optionalLine(200).pipe(
  z
    .string()
    .optional()
    .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
    .refine((v) => {
      if (!v) return true;
      try {
        const url = new URL(v);
        return /^https?:$/.test(url.protocol) && url.hostname.includes('.');
      } catch {
        return false;
      }
    }, 'Please enter a valid website address, or leave it blank.'),
);

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** Card numbers, Social Security numbers and passwords that should never arrive through the form. */
export function containsSensitiveData(text: string): boolean {
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(text)) return true;
  if (/\b(pass(word|code)|pwd)\s*[:=]\s*\S+/i.test(text)) return true;
  for (const match of text.matchAll(/\b(?:\d[ -]?){13,19}\b/g)) {
    const digits = match[0].replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) return true;
  }
  return false;
}

const SENSITIVE_MESSAGE =
  'Please remove card numbers, Social Security numbers or passwords. We will never ask for them here.';

export const inquirySchema = z
  .object({
    name: line(120).pipe(z.string().min(2, 'Please enter your name.')),
    businessName: line(160).pipe(z.string().min(1, 'Please enter your business name.')),
    email: line(254)
      .transform((v) => v.toLowerCase())
      .pipe(z.email('Please enter a valid email address.')),
    phone: optionalLine(40).refine(
      (v) => !v || /^[0-9+().\-\s]{7,40}$/.test(v),
      'Please enter a valid phone number, or leave it blank.',
    ),
    website,
    service: choice(serviceOptions, 'Please choose the closest service.'),
    description: z
      .string()
      .optional()
      .transform((v) => (v ?? '').trim())
      .pipe(
        z
          .string()
          .min(10, 'Please describe the problem in a sentence or two.')
          .max(3000, 'Please keep this under 3,000 characters.')
          .refine((v) => !containsSensitiveData(v), SENSITIVE_MESSAGE),
      ),
    timeframe: choice(timeframeOptions, 'Please choose a timeframe.'),
    budget: z
      .union([z.literal(''), choice(budgetOptions, 'Please choose a budget range.')])
      .optional()
      .transform((v) => v || undefined),
    contactMethod: choice(contactMethodOptions, 'Please choose how we should contact you.').default('email'),
    marketingConsent: z
      .union([z.boolean(), z.string()])
      .optional()
      .transform((v) => v === true || v === 'yes' || v === 'on'),
  })
  .superRefine((data, ctx) => {
    if (data.contactMethod === 'phone' && !data.phone) {
      ctx.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'Please add a phone number so we can call you.',
      });
    }
    for (const field of ['name', 'businessName'] as const) {
      if (containsSensitiveData(data[field])) {
        ctx.addIssue({ code: 'custom', path: [field], message: SENSITIVE_MESSAGE });
      }
    }
  });

export type InquiryData = z.output<typeof inquirySchema>;
export type FieldErrors = Partial<Record<keyof InquiryData, string>>;

export function validateInquiry(
  fields: Record<string, unknown>,
): { ok: true; data: InquiryData } | { ok: false; errors: FieldErrors } {
  const result = inquirySchema.safeParse(fields);
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof InquiryData | undefined;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

/** Where the visitor came from. Never contains personal data; invalid values are dropped. */
export interface Attribution {
  landingPage?: string;
  formPage?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
}

const clip = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim()
    ? v
        .trim()
        .replace(/[\r\n\t]+/g, ' ')
        .slice(0, max)
    : undefined;

/** Path only: query strings can carry personal data. */
function cleanPath(v: unknown): string | undefined {
  const s = clip(v, 300);
  if (!s || !s.startsWith('/') || s.startsWith('//')) return undefined;
  return s.split(/[?#]/)[0];
}

function cleanReferrer(v: unknown): string | undefined {
  const s = clip(v, 500);
  if (!s) return undefined;
  try {
    const url = new URL(s);
    return /^https?:$/.test(url.protocol) ? `${url.origin}${url.pathname}`.slice(0, 300) : undefined;
  } catch {
    return undefined;
  }
}

export function readAttribution(fields: Record<string, unknown>): Attribution {
  const attribution: Attribution = {
    landingPage: cleanPath(fields.landingPage),
    formPage: cleanPath(fields.formPage),
    referrer: cleanReferrer(fields.referrer),
    utmSource: clip(fields.utm_source, 100),
    utmMedium: clip(fields.utm_medium, 100),
    utmCampaign: clip(fields.utm_campaign, 100),
    utmTerm: clip(fields.utm_term, 100),
    utmContent: clip(fields.utm_content, 100),
  };
  return Object.fromEntries(Object.entries(attribution).filter(([, v]) => v)) as Attribution;
}
