/**
 * Phone numbers are stored in E.164 (+94771234567). Sri Lankan numbers may be typed
 * as 0771234567, 771234567, +94 77 123 4567 or 0094...; foreign numbers need a + and
 * country code.
 */
export const PHONE_LABELS = ['MOBILE', 'HOME', 'WHATSAPP', 'OFFICE', 'OTHER'] as const;
export type PhoneLabel = (typeof PHONE_LABELS)[number];

export function normalizePhone(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  let digits = raw.replace(/[\s\-().]/g, '');
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`;

  if (digits.startsWith('+')) {
    const rest = digits.slice(1);
    if (!/^\d{8,15}$/.test(rest)) return null;
    if (rest.startsWith('94')) return /^94\d{9}$/.test(rest) ? `+${rest}` : null;
    return `+${rest}`;
  }
  if (/^0\d{9}$/.test(digits)) return `+94${digits.slice(1)}`;
  if (/^[1-9]\d{8}$/.test(digits)) return `+94${digits}`;
  return null;
}

/** +94771234567 → 077 123 4567; foreign numbers are shown as stored. */
export function formatPhone(e164: string): string {
  const m = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : e164;
}
