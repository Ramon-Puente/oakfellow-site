import { callApi, type Fetch } from '../http.ts';
import type { EmailContent } from '../emails.ts';

export interface ResendConfig {
  apiKey: string;
  from: string;
}

/**
 * Sends one email. The idempotency key makes a retry within 24 hours return
 * the original result instead of sending again.
 */
export async function sendEmail(
  fetchFn: Fetch,
  cfg: ResendConfig,
  message: EmailContent & { to: string[]; replyTo?: string; idempotencyKey: string },
): Promise<string | undefined> {
  const { body } = await callApi(fetchFn, 'Resend', 'https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': message.idempotencyKey,
    },
    body: JSON.stringify({
      from: cfg.from,
      to: message.to,
      reply_to: message.replyTo,
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });
  return typeof body?.id === 'string' ? body.id : undefined;
}
