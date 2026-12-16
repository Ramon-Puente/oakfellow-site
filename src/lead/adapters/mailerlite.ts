import { callApi, type Fetch } from '../http.ts';
import type { MailerliteConfig } from '../mailerlite-config.ts';
import type { Inquiry } from '../store.ts';
import type { Adapter } from '../deliveries.ts';

const API = 'https://connect.mailerlite.com/api';
/** Statuses that mean the person opted out or cannot receive mail. Never override them. */
const SUPPRESSED = new Set(['unsubscribed', 'bounced', 'junk']);

export interface MailerliteCredentials {
  apiKey: string;
  groupId: string | null;
}

export function groupsFor(
  inquiry: Inquiry,
  credentials: MailerliteCredentials,
  config: MailerliteConfig,
): string[] {
  const interests = config.serviceInterests[inquiry.data.service] ?? [];
  const ids = [credentials.groupId, ...interests.map((i) => config.interestGroups[i])];
  return [...new Set(ids.filter((id): id is string => !!id))];
}

/**
 * Adds a consenting visitor. New people start unconfirmed (double opt-in);
 * existing subscribers only gain groups, so they are never asked to confirm
 * twice; anyone who unsubscribed is left alone.
 */
export function createMailerliteAdapter(
  credentials: MailerliteCredentials,
  config: MailerliteConfig,
  fetchFn: Fetch,
): Adapter {
  const headers = {
    Authorization: `Bearer ${credentials.apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  return async (inquiry) => {
    const { email, name, businessName } = inquiry.data;
    const groups = groupsFor(inquiry, credentials, config);
    const lookup = await callApi(
      fetchFn,
      'MailerLite lookup',
      `${API}/subscribers/${encodeURIComponent(email)}`,
      { headers },
      { allowNotFound: true },
    );
    const status: string | undefined = lookup.status === 404 ? undefined : lookup.body?.data?.status;
    if (status && SUPPRESSED.has(status)) return { status: 'skipped', reason: `subscriber ${status}` };

    const body = status
      ? { email, groups }
      : {
          email,
          groups,
          fields: { name, company: businessName },
          ...(config.doubleOptIn ? { status: 'unconfirmed' } : {}),
        };
    const { body: result } = await callApi(fetchFn, 'MailerLite upsert', `${API}/subscribers`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    return { status: 'done', ref: result?.data?.id ? String(result.data.id) : undefined };
  };
}
