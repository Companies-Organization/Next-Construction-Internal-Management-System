import { z } from 'zod';
import { normalizePhone, PHONE_LABELS } from '@/lib/phone';

/** Trims; turns '' into null. For optional text inputs. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const requiredText = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max);

export const PASSWORD_MIN = 10;
export const passwordField = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`)
  .max(128, 'Too long');

/** "2500" → "2500.00", "2500.5" → "2500.50" (string maths only). */
export function normalizeMoney(v: string): string {
  const [whole = '0', frac = ''] = v.split('.');
  return `${whole.replace(/^0+(?=\d)/, '')}.${(frac + '00').slice(0, 2)}`;
}

/** Money as a decimal string with exactly 2 places (never a JS float). */
export const moneyString = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter an amount like 2500 or 2500.50')
  .transform(normalizeMoney);

/** Optional amount: '' or null means none. One clear message when the text is not an amount. */
export const optionalMoney = z
  .string()
  .trim()
  .regex(/^(\d{1,10}(\.\d{1,2})?)?$/, 'Enter an amount like 2500 or 2500.50')
  .nullable()
  .optional()
  .transform((v) => (v ? normalizeMoney(v) : null));

/** YYYY-MM-DD */
export const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date');
export const optionalDate = z
  .union([z.literal(''), dateString])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

export const phoneEntrySchema = z.object({
  number: z
    .string()
    .trim()
    .min(1, 'Enter a phone number')
    .refine(
      (v) => normalizePhone(v) !== null,
      'Enter a valid number, e.g. 077 123 4567 or +44 20 7946 0958',
    )
    .transform((v) => normalizePhone(v) as string),
  label: z.enum(PHONE_LABELS),
  isPrimary: z.boolean(),
});

export const phoneListSchema = z
  .array(phoneEntrySchema)
  .min(1, 'Add at least one phone number')
  .max(6, 'Up to 6 numbers')
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    list.forEach((p, i) => {
      if (seen.has(p.number))
        ctx.addIssue({
          code: 'custom',
          path: [i, 'number'],
          message: 'This number is listed twice',
        });
      seen.add(p.number);
    });
  })
  // Exactly one primary: the first one marked, or the first entry.
  .transform((list) => {
    const primary = Math.max(
      0,
      list.findIndex((p) => p.isPrimary),
    );
    return list.map((p, i) => ({ ...p, isPrimary: i === primary }));
  });

export const uuidOrNull = z
  .union([z.literal(''), z.uuid()])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

/** Letters in any script (Sinhala/Tamil too), spaces, dot, apostrophe, hyphen. */
export const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
export const nameField = (max: number, message: string) =>
  requiredText(max, message).regex(NAME_RE, 'Use letters only');

export const optionalPhone = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine((v) => !v || normalizePhone(v) !== null, 'Enter a valid phone number')
  .transform((v) => (v ? normalizePhone(v) : null));

/** Up to 5 distinct email addresses, stored lower-case. Empty rows are dropped. */
export const emailListSchema = z
  .array(z.object({ value: z.string().trim().toLowerCase() }))
  .max(5, 'Up to 5 email addresses')
  .superRefine((list, ctx) => {
    const seen = new Set<string>();
    list.forEach((e, i) => {
      if (!e.value) return;
      if (!z.email().safeParse(e.value).success) {
        ctx.addIssue({ code: 'custom', path: [i, 'value'], message: 'Enter a valid email' });
      } else if (seen.has(e.value)) {
        ctx.addIssue({ code: 'custom', path: [i, 'value'], message: 'This email is listed twice' });
      }
      seen.add(e.value);
    });
  })
  .transform((list) => list.map((e) => e.value).filter(Boolean));
