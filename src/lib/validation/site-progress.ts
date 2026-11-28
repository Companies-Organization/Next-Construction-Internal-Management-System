import { z } from 'zod';
import { colomboToday } from '@/lib/site-plan';
import { dateString } from './common';
import { wholeNumber } from './site-plan';

export const MAX_PROGRESS_PHOTOS = 10;
export const MAX_LABOURERS = 999;

const fields = {
  description: z
    .string()
    .trim()
    .min(3, 'Write a short description of the work done')
    .max(1000, 'At most 1000 characters'),
  labourerCount: wholeNumber(0, MAX_LABOURERS, `Enter a whole number from 0 to ${MAX_LABOURERS}`),
  photoFileIds: z
    .array(z.uuid())
    .max(MAX_PROGRESS_PHOTOS, `Up to ${MAX_PROGRESS_PHOTOS} photos`)
    .refine((ids) => new Set(ids).size === ids.length, 'The same photo is listed twice'),
};

export const createProgressSchema = z
  .object({ siteId: z.uuid(), workDate: dateString, ...fields })
  .superRefine((v, ctx) => {
    if (v.workDate > colomboToday())
      ctx.addIssue({ code: 'custom', path: ['workDate'], message: 'Cannot be in the future' });
  });
export type CreateProgressInput = z.input<typeof createProgressSchema>;
export type CreateProgressData = z.output<typeof createProgressSchema>;

/** The date and the site stay as they were; only the content changes. */
export const updateProgressSchema = z.object({ id: z.uuid(), ...fields });
export type UpdateProgressInput = z.input<typeof updateProgressSchema>;
export type UpdateProgressData = z.output<typeof updateProgressSchema>;

export const deleteProgressSchema = z.object({ id: z.uuid() });
export const labourCountQuerySchema = z.object({ siteId: z.uuid(), workDate: dateString });
