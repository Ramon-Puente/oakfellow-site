/*
 * Operational logging without personal data. Only allow-listed keys are
 * written, and email addresses are masked in any string value.
 */
const SAFE_KEYS = new Set(['id', 'channel', 'status', 'reason', 'attempts', 'error', 'mode', 'count']);

export const redact = (text: string) =>
  text.replace(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+/g, '[email]').slice(0, 300);

export function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  const safe: Record<string, unknown> = { event };
  for (const [key, value] of Object.entries(fields)) {
    if (!SAFE_KEYS.has(key) || value === undefined) continue;
    safe[key] = typeof value === 'string' ? redact(value) : value;
  }
  console.log(JSON.stringify(safe));
}
