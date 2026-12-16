import business from '../../data/settings/business.json' with { type: 'json' };
import type { LeadConfig } from '../config.ts';
import type { Adapter, Adapters } from '../deliveries.ts';
import { acknowledgmentEmail, notificationEmail } from '../emails.ts';
import { DeliveryError, type Fetch } from '../http.ts';
import { logEvent } from '../log.ts';
import { mailerliteConfig } from '../mailerlite-config.ts';
import { notionMapping } from '../notion-mapping.ts';
import type { Channel } from '../store.ts';
import { createMailerliteAdapter } from './mailerlite.ts';
import { createNotionAdapter } from './notion.ts';
import { sendEmail } from './resend.ts';

/** Succeeds without calling anything; used locally and in previews (INTEGRATIONS_MODE=mock). */
export function mockAdapters(): Adapters {
  const mock =
    (channel: Channel): Adapter =>
    async (inquiry) => {
      logEvent('mock_delivery', { id: inquiry.id, channel });
      return { status: 'done', ref: `mock:${channel}:${inquiry.id}` };
    };
  return {
    notion: mock('notion'),
    notify: mock('notify'),
    acknowledge: mock('acknowledge'),
    mailerlite: mock('mailerlite'),
  };
}

/** Missing credentials are retried, so a lead is delivered once the secret is added. */
const notConfigured =
  (what: string): Adapter =>
  async () => {
    throw new DeliveryError(`${what} not configured`);
  };

export function createAdapters(config: LeadConfig, fetchFn: Fetch = fetch): Adapters {
  if (config.mode !== 'live') return mockAdapters();
  const { email } = config;
  return {
    notion: config.notion
      ? createNotionAdapter(config.notion, notionMapping, fetchFn, config.siteUrl)
      : notConfigured('Notion'),
    notify:
      email && config.notifyTo.length
        ? async (inquiry, ctx) => {
            const ref = await sendEmail(fetchFn, email, {
              ...notificationEmail(inquiry, ctx.refs.notion),
              to: config.notifyTo,
              replyTo: inquiry.data.email,
              idempotencyKey: `notify/${inquiry.id}`,
            });
            return { status: 'done', ref };
          }
        : notConfigured('Notification email'),
    acknowledge: email
      ? async (inquiry) => {
          const ref = await sendEmail(fetchFn, email, {
            ...acknowledgmentEmail(inquiry, config.siteUrl),
            to: [inquiry.data.email],
            replyTo: email.replyTo ?? (business.email || undefined),
            idempotencyKey: `acknowledge/${inquiry.id}`,
          });
          return { status: 'done', ref };
        }
      : notConfigured('Acknowledgment email'),
    mailerlite: config.mailerlite
      ? createMailerliteAdapter(config.mailerlite, mailerliteConfig, fetchFn)
      : async () => ({ status: 'skipped', reason: 'MailerLite not configured' }),
  };
}
