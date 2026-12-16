import { ATTRIBUTION_KEY, track, type EventName } from './analytics';
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

/**
 * Remembers how this session started (landing page, external referrer, UTM
 * tags) in sessionStorage so the inquiry form can include it. A new campaign
 * link replaces the stored values.
 */
function captureAttribution(): void {
  try {
    const params = new URLSearchParams(location.search);
    const utm = Object.fromEntries(
      UTM_KEYS.flatMap((key) => {
        const value = params.get(key)?.trim();
        return value ? [[key, value.slice(0, 100)]] : [];
      }),
    );
    if (sessionStorage.getItem(ATTRIBUTION_KEY) && !Object.keys(utm).length) return;
    const ref = document.referrer ? new URL(document.referrer) : null;
    const referrer = ref && ref.origin !== location.origin ? `${ref.origin}${ref.pathname}` : '';
    sessionStorage.setItem(
      ATTRIBUTION_KEY,
      JSON.stringify({ landingPage: location.pathname, referrer, ...utm }),
    );
  } catch {
    // Storage disabled: attribution is optional.
  }
}

/** GA4, only when configured, and never when the visitor signals an opt-out. */
function loadGa4(id: string): void {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || nav.doNotTrack === '1') return;
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function gtag() {
    // gtag.js only accepts the Arguments object itself, not an array.
    window.dataLayer!.push(arguments);
  };
  const params = new URLSearchParams(location.search);
  const kept = new URLSearchParams(UTM_KEYS.flatMap((k) => (params.get(k) ? [[k, params.get(k)!]] : [])));
  window.gtag('js', new Date());
  window.gtag('config', id, {
    // Report the path and campaign tags only; other query values stay out of analytics.
    page_location: `${location.origin}${location.pathname}${kept.size ? `?${kept}` : ''}`,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

function trackClicks(): void {
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('a, button') : null;
    if (!target) return;
    const named = target.getAttribute('data-track') as EventName | null;
    const href = target.getAttribute('href') ?? '';
    const location = target.getAttribute('data-track-location') ?? undefined;
    if (named) track(named, { cta_location: location });
    else if (href.startsWith('mailto:')) track('email_click', { cta_location: location });
    else if (href.startsWith('tel:')) track('phone_click', { cta_location: location });
  });
}

function trackViews(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-track-view]')) {
    track(el.dataset.trackView as EventName, { service: el.dataset.trackService });
  }
}

captureAttribution();
const ga4 = document.documentElement.dataset.ga4;
if (ga4) loadGa4(ga4);
trackClicks();
trackViews();
