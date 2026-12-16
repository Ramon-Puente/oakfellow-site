/*
 * Conversion events. Parameters are allow-listed and never carry names,
 * emails, messages or financial inputs. Events go to GA4 when it is loaded and
 * are always dispatched as an `oakfellow:track` DOM event for debugging.
 */

export type EventName =
  | 'view_service'
  | 'quote_cta_click'
  | 'consultation_cta_click'
  | 'inquiry_submit'
  | 'inquiry_error'
  | 'generate_lead'
  | 'email_click'
  | 'phone_click'
  // Defined for the resource centre and tools (later phases).
  | 'resource_download'
  | 'newsletter_signup'
  | 'calculator_use';

/** sessionStorage key for how the visit started; read by the inquiry form. */
export const ATTRIBUTION_KEY = 'oakfellow:attribution';

const ALLOWED_PARAMS = new Set(['service', 'cta_location', 'error_type', 'resource', 'tool']);

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(name: EventName, params: Record<string, string | undefined> = {}): void {
  const safe: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (ALLOWED_PARAMS.has(key) && value && value.length <= 100 && !value.includes('@')) safe[key] = value;
  }
  window.dispatchEvent(new CustomEvent('oakfellow:track', { detail: { name, params: safe } }));
  window.gtag?.('event', name, safe);
  if (document.documentElement.dataset.env === 'development') console.debug('[track]', name, safe);
}
