import { z } from 'zod';
import { PAYMENT_METHODS } from '@/lib/sites';
import { APP_TZ } from '@/lib/format';
import { dateString, moneyString, optionalDate, optionalText, requiredText } from './common';

/** '' = not linked; 'stage:<id>' or 'variation:<id>'. */
const target = z
  .union([z.literal(''), z.string().regex(/^(stage|variation):[0-9a-f-]{36}$/)])
  .default('');

function splitTarget(v: string): { stageId: string | null; variationId: string | null } {
  const [kind, id] = v ? (v.split(':') as ['stage' | 'variation', string]) : [null, null];
  return {
    stageId: kind === 'stage' ? id : null,
    variationId: kind === 'variation' ? id : null,
  };
}

/** Today's date in Colombo, as YYYY-MM-DD. */
export const todayInColombo = (now: Date = new Date()): string =>
  now.toLocaleDateString('en-CA', { timeZone: APP_TZ });

// ---------- Client sends a request ----------

export const submitPaymentRequestSchema = z
  .object({
    siteId: z.uuid(),
    target,
    paymentDate: dateString,
    amount: moneyString.refine((v) => v !== '0.00', 'Enter the amount you paid'),
    method: z.enum(PAYMENT_METHODS, 'Choose how you paid'),
    referenceNo: optionalText(60),
    chequeNo: optionalText(30),
    chequeBank: optionalText(80),
    chequeDate: optionalDate,
    note: optionalText(500),
    slipFileId: z.uuid('Upload the payment slip'),
  })
  .superRefine((v, ctx) => {
    if (v.paymentDate > todayInColombo())
      ctx.addIssue({ code: 'custom', path: ['paymentDate'], message: 'Cannot be in the future' });
    if (v.method === 'CHEQUE') {
      const add = (path: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message });
      if (!v.chequeNo) add('chequeNo', 'Enter the cheque number');
      if (!v.chequeBank) add('chequeBank', 'Enter the bank');
      if (!v.chequeDate) add('chequeDate', 'Enter the cheque date');
    }
  })
  .transform((v) => ({
    ...v,
    ...splitTarget(v.target),
    // Only keep what belongs to the chosen method.
    chequeNo: v.method === 'CHEQUE' ? v.chequeNo : null,
    chequeBank: v.method === 'CHEQUE' ? v.chequeBank : null,
    chequeDate: v.method === 'CHEQUE' ? v.chequeDate : null,
  }));
export type SubmitPaymentRequestInput = z.input<typeof submitPaymentRequestSchema>;
export type SubmitPaymentRequestData = z.output<typeof submitPaymentRequestSchema>;

// ---------- Admin approves or rejects ----------

export const approvePaymentRequestSchema = z
  .object({ id: z.uuid(), target })
  .transform((v) => ({ id: v.id, target: v.target, ...splitTarget(v.target) }));
export type ApprovePaymentRequestInput = z.input<typeof approvePaymentRequestSchema>;

export const rejectPaymentRequestSchema = z.object({
  id: z.uuid(),
  reason: requiredText(300, 'Give a reason the client can read').min(
    3,
    'Give a short reason (at least 3 characters)',
  ),
});
export type RejectPaymentRequestInput = z.input<typeof rejectPaymentRequestSchema>;
