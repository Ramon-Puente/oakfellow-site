/*
 * Progressive enhancement for the inquiry form. Without JavaScript the form
 * posts normally and the server redirects; with it, errors appear inline and
 * the visitor stays on the page until the inquiry is stored.
 */
import { ATTRIBUTION_KEY, track } from './analytics';

type Errors = Record<string, string>;

const REQUIRED: Record<string, string> = {
  name: 'Please enter your name.',
  businessName: 'Please enter your business name.',
  email: 'Please enter your email address.',
  service: 'Please choose the closest service.',
  description: 'Please describe the problem in a sentence or two.',
  timeframe: 'Please choose a timeframe.',
};

declare global {
  interface Window {
    turnstile?: { reset(widget?: string | HTMLElement): void };
  }
}

const form = document.querySelector<HTMLFormElement>('[data-inquiry-form]');
if (form) enhance(form);

function enhance(form: HTMLFormElement): void {
  form.noValidate = true;
  const status = form.querySelector<HTMLElement>('[data-form-status]')!;
  const submit = form.querySelector<HTMLButtonElement>('[data-submit]')!;
  const submitLabel = submit.textContent?.trim() ?? 'Send inquiry';
  const fallbackEmail = form.dataset.fallbackEmail;
  const field = (name: string) =>
    form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
  const set = (name: string, value: string | undefined) => {
    const input = field(name);
    if (input && value) input.value = value;
  };

  set('submissionKey', typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined);
  set('startedAt', String(Date.now()));
  set('formPage', location.pathname);
  try {
    const stored = JSON.parse(sessionStorage.getItem(ATTRIBUTION_KEY) ?? '{}') as Record<string, string>;
    for (const [key, value] of Object.entries(stored)) set(key, value);
  } catch {
    // No attribution available.
  }

  const service = field('service');
  const requested = new URLSearchParams(location.search).get('service');
  if (
    service instanceof HTMLSelectElement &&
    requested &&
    [...service.options].some((o) => o.value === requested)
  ) {
    service.value = requested;
  }

  function validate(): Errors {
    const errors: Errors = {};
    for (const [name, message] of Object.entries(REQUIRED)) {
      if (!field(name)?.value.trim()) errors[name] = message;
    }
    const email = field('email');
    if (email?.value.trim() && !email.validity.valid) errors.email = 'Please enter a valid email address.';
    const website = field('website')?.value.trim();
    if (website && !/^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i.test(website)) {
      errors.website = 'Please enter a valid website address, or leave it blank.';
    }
    const method = form.querySelector<HTMLInputElement>('input[name="contactMethod"]:checked')?.value;
    if (method === 'phone' && !field('phone')?.value.trim())
      errors.phone = 'Please add a phone number so we can call you.';
    const description = field('description')?.value.trim() ?? '';
    if (description && description.length < 10) errors.description = REQUIRED.description!;
    return errors;
  }

  function clearFieldError(el: HTMLElement): void {
    el.classList.add('hidden');
    el.textContent = '';
    const input = field(el.dataset.errorFor!);
    input?.removeAttribute('aria-invalid');
    const describedBy = (input?.getAttribute('aria-describedby') ?? '').replace(el.id, '').trim();
    if (describedBy) input?.setAttribute('aria-describedby', describedBy);
    else input?.removeAttribute('aria-describedby');
  }

  function clearErrors(): void {
    status.classList.add('hidden');
    status.replaceChildren();
    for (const el of form.querySelectorAll<HTMLElement>('[data-error-for]')) clearFieldError(el);
  }

  const onEdit = (event: Event) => {
    const name = (event.target as HTMLInputElement).name;
    const target = name === 'contactMethod' ? 'phone' : name;
    const el = form.querySelector<HTMLElement>(`[data-error-for="${target}"]:not(.hidden)`);
    if (el) clearFieldError(el);
  };
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);

  function showStatus(heading: string, body?: Node[]): void {
    const title = document.createElement('p');
    title.className = 'font-serif text-lg text-charcoal';
    title.textContent = heading;
    status.replaceChildren(title, ...(body ?? []));
    status.classList.remove('hidden');
    status.focus();
  }

  function showErrors(errors: Errors): void {
    const items: HTMLLIElement[] = [];
    for (const [name, message] of Object.entries(errors)) {
      const el = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
      const input = field(name);
      if (el && input) {
        el.textContent = message;
        el.classList.remove('hidden');
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute(
          'aria-describedby',
          `${input.getAttribute('aria-describedby') ?? ''} ${el.id}`.trim(),
        );
      }
      const li = document.createElement('li');
      if (input?.id) {
        const a = document.createElement('a');
        a.href = `#${input.id}`;
        a.className = 'text-error underline';
        a.textContent = message;
        li.append(a);
      } else {
        li.textContent = message;
      }
      items.push(li);
    }
    const list = document.createElement('ul');
    list.className = 'mt-3 list-disc space-y-1 pl-5 text-sm';
    list.append(...items);
    showStatus('Please check the following:', [list]);
  }

  function emailFallback(sentence: string): Node[] {
    const p = document.createElement('p');
    p.className = 'mt-2 text-graphite';
    p.append(sentence);
    if (fallbackEmail) {
      const a = document.createElement('a');
      a.href = `mailto:${fallbackEmail}`;
      a.className = 'text-forest underline';
      a.textContent = fallbackEmail;
      p.append(' You can also email us at ', a, '.');
    }
    return [p];
  }

  function showFailure(error: string | undefined): void {
    if (error === 'rate_limited') {
      showStatus(
        'Too many inquiries in a short time',
        emailFallback('Please wait a while before trying again.'),
      );
    } else if (error === 'verification_failed') {
      showStatus('The automated spam check did not complete', emailFallback('Please send the form again.'));
    } else if (error === 'invalid') {
      showStatus('Some answers could not be read', emailFallback('Please check the form and try again.'));
    } else {
      showStatus(
        'Your inquiry could not be sent just now',
        emailFallback('Nothing was saved. Please try again in a few minutes.'),
      );
    }
  }

  function setBusy(busy: boolean): void {
    submit.disabled = busy;
    submit.textContent = busy ? 'Sending…' : submitLabel;
    form.setAttribute('aria-busy', String(busy));
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    clearErrors();
    const errors = validate();
    if (Object.keys(errors).length) {
      showErrors(errors);
      track('inquiry_error', { error_type: 'validation' });
      return;
    }
    const chosen = field('service')?.value;
    track('inquiry_submit', { service: chosen });
    setBusy(true);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reference?: string;
        error?: string;
        fields?: Errors;
      } | null;
      if (response.ok && result?.ok && result.reference) {
        track('generate_lead', { service: chosen });
        location.assign(`/contact/thank-you/?ref=${encodeURIComponent(result.reference)}`);
        return;
      }
      if (result?.fields && Object.keys(result.fields).length) showErrors(result.fields);
      else showFailure(result?.error);
      track('inquiry_error', { error_type: result?.error ?? `http_${response.status}` });
    } catch {
      showFailure('unavailable');
      track('inquiry_error', { error_type: 'network' });
    }
    window.turnstile?.reset();
    setBusy(false);
  });
}
