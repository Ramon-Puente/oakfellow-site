import { policy } from './config.ts';

export type Fetch = typeof fetch;

/** A delivery failure. `retryable` is false when repeating the request cannot succeed. */
export class DeliveryError extends Error {
  retryable: boolean;
  constructor(message: string, retryable = true) {
    super(message);
    this.name = 'DeliveryError';
    this.retryable = retryable;
  }
}

/**
 * Calls a JSON API. Failures become DeliveryErrors whose message holds only
 * the status and the provider's error code, never request data.
 */
export async function callApi(
  fetchFn: Fetch,
  label: string,
  url: string,
  init: RequestInit,
  options: { allowNotFound?: boolean } = {},
): Promise<{ status: number; body: any }> {
  let response: Response;
  try {
    response = await fetchFn(url, { ...init, signal: AbortSignal.timeout(policy.fetchTimeoutMs) });
  } catch {
    throw new DeliveryError(`${label}: network error or timeout`);
  }
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (response.ok || (options.allowNotFound && response.status === 404))
    return { status: response.status, body };

  const code = typeof body?.code === 'string' ? body.code : typeof body?.name === 'string' ? body.name : '';
  // Auth and permission errors are usually configuration that gets fixed, so keep retrying.
  const retryable = response.status >= 500 || [401, 403, 408, 409, 429].includes(response.status);
  throw new DeliveryError(
    `${label}: HTTP ${response.status}${code ? ` ${code.slice(0, 60)}` : ''}`,
    retryable,
  );
}
