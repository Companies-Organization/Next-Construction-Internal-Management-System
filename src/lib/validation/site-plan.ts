import { z } from 'zod';
import { MAX_SORT_ORDER, MAX_TASK_DETAILS, MAX_TASK_TITLE } from '@/lib/site-plan';
import { dateString, optionalText } from './common';

/** A whole number typed in a form (text) or sent as a number; '' is not a number. */
export const wholeNumber = (min: number, max: number, message: string) =>
  z
    .union([z.string().trim().min(1, message), z.number()])
    .transform((v) => Number(v))
    .refine((n) => Number.isInteger(n) && n >= min && n <= max, message);

const taskFields = {
  title: z
    .string()
    .trim()
    .min(2, 'Enter what has to be done')
    .max(MAX_TASK_TITLE, `At most ${MAX_TASK_TITLE} characters`),
  details: optionalText(MAX_TASK_DETAILS),
  startDate: dateString,
  endDate: dateString,
  /** Lower comes first on the same day. Empty = 0. */
  sortOrder: z
    .union([
      z.literal(''),
      wholeNumber(0, MAX_SORT_ORDER, `Use a whole number from 0 to ${MAX_SORT_ORDER}`),
    ])
    .nullable()
    .optional()
    .transform((v) => (v === '' || v == null ? 0 : v)),
};

type Range = { startDate: string; endDate: string };
const endNotBeforeStart = (v: Range, ctx: z.RefinementCtx) => {
  if (v.startDate && v.endDate && v.endDate < v.startDate)
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Cannot be before the start date' });
};

export const planTaskSchema = z
  .object({ siteId: z.uuid(), ...taskFields })
  .superRefine(endNotBeforeStart);
export type PlanTaskInput = z.input<typeof planTaskSchema>;
export type PlanTaskData = z.output<typeof planTaskSchema>;

export const updatePlanTaskSchema = z
  .object({ id: z.uuid(), ...taskFields })
  .superRefine(endNotBeforeStart);
export type UpdatePlanTaskInput = z.input<typeof updatePlanTaskSchema>;
export type UpdatePlanTaskData = z.output<typeof updatePlanTaskSchema>;

export const taskDoneSchema = z.object({ id: z.uuid(), done: z.boolean() });
export const deletePlanTaskSchema = z.object({ id: z.uuid() });
