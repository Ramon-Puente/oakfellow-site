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

const CONSENT_KEY = 'oakfellow:analytics-consent';
type Consent = 'granted' | 'denied';

function readConsent(): Consent | null {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

function saveConsent(value: Consent): void {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Storage disabled: the banner shows again on the next page.
  }
}

/** Stops GA4 on this page and removes its cookies after a visitor withdraws consent. */
function stopGa4(id: string): void {
  (window as unknown as Record<string, boolean>)[`ga-disable-${id}`] = true;
  const domain = location.hostname.replace(/^www\./, '');
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0]?.trim() ?? '';
    if (!name.startsWith('_ga')) continue;
    document.cookie = `${name}=; Max-Age=0; path=/`;
    document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domain}`;
  }
}

/**
 * GA4 loads only after the visitor accepts in the consent banner. Visitors who
 * send Global Privacy Control or Do Not Track are never asked and never tracked.
 */
function setupAnalytics(id: string): void {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || nav.doNotTrack === '1') return;
  const banner = document.getElementById('consent-banner');
  const choice = readConsent();
  if (choice === 'granted') loadGa4(id);
  else if (!choice && banner) banner.hidden = false;

  banner?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-consent]') : null;
    if (!button) return;
    const value = button.getAttribute('data-consent') as Consent;
    saveConsent(value);
    banner.hidden = true;
    if (value === 'granted') {
      delete (window as unknown as Record<string, boolean>)[`ga-disable-${id}`];
      loadGa4(id);
    } else stopGa4(id);
  });
  for (const opener of document.querySelectorAll('[data-consent-open]')) {
    opener.addEventListener('click', () => {
      if (!banner) return;
      banner.hidden = false;
      banner.querySelector<HTMLElement>('[data-consent]')?.focus();
    });
  }
}

function loadGa4(id: string): void {
  if (window.gtag) return;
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
if (ga4) setupAnalytics(ga4);
trackClicks();
trackViews();
