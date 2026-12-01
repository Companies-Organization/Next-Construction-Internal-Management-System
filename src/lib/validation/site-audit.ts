import { z } from 'zod';
import { colomboToday } from '../site-plan';

const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date')]);

const isRealDate = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/**
 * The audit period: both dates empty = the whole project; otherwise both are needed,
 * `from` is not after `to`, and `to` is not in the future.
 */
export const auditPeriodSchema = z
  .object({ from: day.nullish(), to: day.nullish() })
  .transform((v) => ({ from: v.from || null, to: v.to || null }))
  .superRefine((v, ctx) => {
    if (!v.from && !v.to) return;
    if (!v.from) return ctx.addIssue({ code: 'custom', path: ['from'], message: 'Choose a date' });
    if (!v.to) return ctx.addIssue({ code: 'custom', path: ['to'], message: 'Choose a date' });
    if (!isRealDate(v.from))
      return ctx.addIssue({ code: 'custom', path: ['from'], message: 'Choose a date' });
    if (!isRealDate(v.to))
      return ctx.addIssue({ code: 'custom', path: ['to'], message: 'Choose a date' });
    if (v.to < v.from)
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'Must not be before the first date' });
    else if (v.to > colomboToday())
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'Cannot be a future date' });
  });
export type AuditPeriodInput = z.input<typeof auditPeriodSchema>;
export type AuditPeriodData = z.output<typeof auditPeriodSchema>;
