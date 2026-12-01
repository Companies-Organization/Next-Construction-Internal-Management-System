import Decimal from 'decimal.js';
import { z } from 'zod';
import { PAYMENT_METHODS } from '@/lib/sites';
import { colomboToday } from '@/lib/site-plan';
import { dateString, moneyString, optionalText, requiredText, uuidOrNull } from './common';

const fields = {
  typeId: z.uuid('Choose the type'),
  date: dateString,
  amount: moneyString.refine((v) => new Decimal(v).gt(0), 'Must be more than 0'),
  method: z.enum(PAYMENT_METHODS, 'Choose how it was paid'),
  /** Bank reference or cheque number. */
  referenceNo: optionalText(60),
  notes: optionalText(300),
  billFileId: uuidOrNull,
};

function notFuture(v: { date: string }, ctx: z.RefinementCtx) {
  if (v.date > colomboToday())
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'Cannot be a future date' });
}

/** A new expense: paid out at once, so never dated in the future. */
export const expenseSchema = z
  .object({ siteId: z.uuid('Choose the site'), ...fields })
  .superRefine(notFuture);
export type ExpenseInput = z.input<typeof expenseSchema>;
export type ExpenseData = z.output<typeof expenseSchema>;

/** The site cannot change: void the expense and record it again. */
export const updateExpenseSchema = z.object({ id: z.uuid(), ...fields }).superRefine(notFuture);
export type UpdateExpenseInput = z.input<typeof updateExpenseSchema>;
export type UpdateExpenseData = z.output<typeof updateExpenseSchema>;

export const voidExpenseSchema = z.object({
  id: z.uuid(),
  reason: requiredText(300, 'Give a reason').min(5, 'Give a short reason (at least 5 characters)'),
});
export type VoidExpenseInput = z.input<typeof voidExpenseSchema>;
