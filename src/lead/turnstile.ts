import type { Fetch } from './http.ts';

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_ACTION = 'inquiry';

/** Cloudflare's published test secrets (1x…, 2x…, 3x…) do not report the real hostname or action. */
const isTestSecret = (secret: string) => /^[1-3]x0{10,}/.test(secret);

/**
 * `pass` and `fail` are verdicts; `error` means Turnstile could not be reached,
 * in which case the submission is accepted as unverified rather than lost.
 */
export async function verifyTurnstile(
  fetchFn: Fetch,
  input: { secret: string; token: string; ip: string | null; hostname: string },
): Promise<'pass' | 'fail' | 'error'> {
  let result: { success?: boolean; hostname?: string; action?: string };
  try {
    const response = await fetchFn(SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: input.secret,
        response: input.token,
        remoteip: input.ip ?? undefined,
        idempotency_key: crypto.randomUUID(),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return 'error';
    result = await response.json();
  } catch {
    return 'error';
  }
  if (!result.success) return 'fail';
  if (isTestSecret(input.secret)) return 'pass';
  // A token minted on another site with our public site key also reports success.
  return result.hostname === input.hostname && result.action === TURNSTILE_ACTION ? 'pass' : 'fail';
}
