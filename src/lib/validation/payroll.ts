import { z } from 'zod';
import { MAX_PAY_RUN_DAYS, periodDays } from '@/lib/payroll';
import { PAYMENT_METHODS } from '@/lib/sites';
import { dateString, moneyString, optionalText, requiredText } from './common';

const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

const notFuture =
  (path: string, message: string) => (v: Record<string, unknown>, ctx: z.RefinementCtx) => {
    const d = v[path];
    if (typeof d === 'string' && d > todayIso())
      ctx.addIssue({ code: 'custom', path: [path], message });
  };

const periodFields = { periodFrom: dateString, periodTo: dateString };

function checkPeriod(v: { periodFrom: string; periodTo: string }, ctx: z.RefinementCtx) {
  if (v.periodTo < v.periodFrom) {
    ctx.addIssue({
      code: 'custom',
      path: ['periodTo'],
      message: 'Cannot be before the start date',
    });
    return;
  }
  if (v.periodTo > todayIso())
    ctx.addIssue({
      code: 'custom',
      path: ['periodTo'],
      message: 'Wages can only be worked out up to today',
    });
  if (periodDays(v.periodFrom, v.periodTo) > MAX_PAY_RUN_DAYS)
    ctx.addIssue({
      code: 'custom',
      path: ['periodTo'],
      message: `A pay run can cover at most ${MAX_PAY_RUN_DAYS} days`,
    });
}

export const payPeriodSchema = z.object(periodFields).superRefine(checkPeriod);
export type PayPeriodInput = z.input<typeof payPeriodSchema>;

export const createPayRunSchema = z
  .object({
    ...periodFields,
    employeeIds: z.array(z.uuid()).min(1, 'Choose at least one employee').max(500),
    notes: optionalText(300),
  })
  .superRefine(checkPeriod);
export type CreatePayRunInput = z.input<typeof createPayRunSchema>;
export type CreatePayRunData = z.output<typeof createPayRunSchema>;

const moneyFields = {
  amount: moneyString.refine((v) => v !== '0.00', 'Enter an amount'),
  method: z.enum(PAYMENT_METHODS, 'Choose how it was paid'),
  referenceNo: optionalText(60),
  notes: optionalText(300),
};

/** Bank transfers and cheques need a reference; cash never keeps one. */
function checkReference(
  v: { method: (typeof PAYMENT_METHODS)[number]; referenceNo: string | null },
  ctx: z.RefinementCtx,
) {
  if (v.method !== 'CASH' && !v.referenceNo)
    ctx.addIssue({
      code: 'custom',
      path: ['referenceNo'],
      message: v.method === 'CHEQUE' ? 'Enter the cheque number' : 'Enter the bank reference',
    });
}
const dropCashReference = <T extends { method: string; referenceNo: string | null }>(v: T): T => ({
  ...v,
  referenceNo: v.method === 'CASH' ? null : v.referenceNo,
});

export const wagePaymentSchema = z
  .object({ lineId: z.uuid(), paymentDate: dateString, ...moneyFields })
  .superRefine(notFuture('paymentDate', 'Cannot be a future date'))
  .superRefine(checkReference)
  .transform(dropCashReference);
export type WagePaymentInput = z.input<typeof wagePaymentSchema>;
export type WagePaymentData = z.output<typeof wagePaymentSchema>;

export const payAllSchema = z
  .object({
    payRunId: z.uuid(),
    paymentDate: dateString,
    method: moneyFields.method,
    referenceNo: optionalText(60),
  })
  .superRefine(notFuture('paymentDate', 'Cannot be a future date'))
  .superRefine(checkReference)
  .transform(dropCashReference);
export type PayAllInput = z.input<typeof payAllSchema>;
export type PayAllData = z.output<typeof payAllSchema>;

export const advanceSchema = z
  .object({ employeeId: z.uuid('Choose an employee'), date: dateString, ...moneyFields })
  .superRefine(notFuture('date', 'Cannot be a future date'))
  .superRefine(checkReference)
  .transform(dropCashReference);
export type AdvanceInput = z.input<typeof advanceSchema>;
export type AdvanceData = z.output<typeof advanceSchema>;

/** Voiding a payment / advance, or cancelling a pay run. */
export const reasonSchema = z.object({
  id: z.uuid(),
  reason: requiredText(300, 'Give a reason').min(5, 'Give a short reason (at least 5 characters)'),
});
export type ReasonInput = z.input<typeof reasonSchema>;
