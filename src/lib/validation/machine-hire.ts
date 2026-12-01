import Decimal from 'decimal.js';
import { z } from 'zod';
import { HIRE_RATE_TYPES } from '@/lib/machine-hire';
import {
  dateString,
  moneyString,
  optionalMoney,
  optionalText,
  requiredText,
  uuidOrNull,
} from './common';

const hireFields = {
  siteId: z.uuid('Choose the site'),
  replacesMachineId: uuidOrNull,
  machineDescription: requiredText(150, 'Describe the machine'),
  fromDate: dateString,
  rateType: z.enum(HIRE_RATE_TYPES, 'Choose how it is charged'),
  rate: moneyString.refine((v) => new Decimal(v).gt(0), 'Must be more than 0'),
  /** Per month only: the actual total, instead of days ÷ 30 × rate. */
  totalOverride: optionalMoney,
  billNo: optionalText(40),
  billFileId: uuidOrNull,
  notes: optionalText(300),
};

function rules(v: { rateType: string; totalOverride: string | null }, ctx: z.RefinementCtx) {
  if (v.totalOverride === null) return;
  if (v.rateType !== 'PER_MONTH')
    ctx.addIssue({
      code: 'custom',
      path: ['totalOverride'],
      message: 'Only a monthly hire has its own total',
    });
  else if (!new Decimal(v.totalOverride).gt(0))
    ctx.addIssue({ code: 'custom', path: ['totalOverride'], message: 'Must be more than 0' });
}

export const hireSchema = z
  .object({ supplierId: z.uuid('Choose the supplier'), ...hireFields })
  .superRefine(rules);
export type HireInput = z.input<typeof hireSchema>;
export type HireData = z.output<typeof hireSchema>;

/** The supplier cannot change: void the hire and record it again. */
export const updateHireSchema = z.object({ id: z.uuid(), ...hireFields }).superRefine(rules);
export type UpdateHireInput = z.input<typeof updateHireSchema>;
export type UpdateHireData = z.output<typeof updateHireSchema>;

export const hireDaySchema = z.object({
  hireId: z.uuid(),
  date: dateString,
  worked: z.boolean(),
  hours: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null))
    .refine(
      (v) =>
        v === null ||
        (/^\d{1,2}(\.\d)?$/.test(v) && new Decimal(v).gt(0) && new Decimal(v).lte(24)),
      'Enter hours between 0 and 24, like 6 or 6.5',
    ),
  note: optionalText(200),
});
export type HireDayInput = z.input<typeof hireDaySchema>;
export type HireDayData = z.output<typeof hireDaySchema>;

export const returnedSchema = z.object({ id: z.uuid(), returnedOn: dateString });
export type ReturnedInput = z.input<typeof returnedSchema>;

/** After payments, a monthly hire's total can still be set to the final bill. */
export const finalTotalSchema = z.object({
  id: z.uuid(),
  totalOverride: moneyString.refine((v) => new Decimal(v).gt(0), 'Must be more than 0'),
});
export type FinalTotalInput = z.input<typeof finalTotalSchema>;
