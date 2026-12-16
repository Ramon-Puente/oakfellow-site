/** Crockford base32: no I, L, O or U, so references are easy to read aloud. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export const INQUIRY_ID_PATTERN = /^OAK-[0-9A-HJKMNP-TV-Z]{6}$/;

export function newInquiryId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `OAK-${Array.from(bytes, (b) => ALPHABET[b % 32]).join('')}`;
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string | undefined): value is string => !!value && UUID.test(value);
