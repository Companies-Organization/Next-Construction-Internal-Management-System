import { z } from 'zod';
import { ATTENDANCE_STATUSES, checkDay } from '@/lib/attendance';
import { dateString, optionalDate, optionalText, uuidOrNull } from './common';

const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

export const assignSchema = z
  .object({
    siteId: z.uuid(),
    employeeIds: z.array(z.uuid()).min(1, 'Choose at least one employee').max(100),
    startDate: dateString,
    endDate: optionalDate,
    roleOnSite: optionalText(60),
    notes: optionalText(300),
  })
  .superRefine((v, ctx) => {
    if (v.endDate && v.endDate < v.startDate)
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Cannot be before the start date',
      });
  });
export type AssignInput = z.input<typeof assignSchema>;
export type AssignData = z.output<typeof assignSchema>;

export const updateAssignmentSchema = z
  .object({
    id: z.uuid(),
    startDate: dateString,
    endDate: optionalDate,
    roleOnSite: optionalText(60),
    notes: optionalText(300),
  })
  .superRefine((v, ctx) => {
    if (v.endDate && v.endDate < v.startDate)
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Cannot be before the start date',
      });
  });
export type UpdateAssignmentInput = z.input<typeof updateAssignmentSchema>;
export type UpdateAssignmentData = z.output<typeof updateAssignmentSchema>;

const time = z
  .union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, 'Use HH:MM')])
  .nullable()
  .optional()
  .transform((v) => (v ? v.slice(0, 5) : null));

export const attendanceRowSchema = z.object({
  employeeId: z.uuid(),
  /** null = not marked (an existing mark is removed). */
  status: z.enum(ATTENDANCE_STATUSES).nullable(),
  checkIn: time,
  checkOut: time,
  breakMinutes: z.coerce.number().int().min(0).max(240).default(60),
  notes: optionalText(300),
});

export const attendanceSheetSchema = z
  .object({
    siteId: z.uuid(),
    date: dateString,
    rows: z.array(attendanceRowSchema).max(300),
  })
  .superRefine((v, ctx) => {
    const today = todayIso();
    if (v.date > today)
      ctx.addIssue({
        code: 'custom',
        path: ['date'],
        message: 'Attendance cannot be marked for a future date',
      });
    const seen = new Set<string>();
    v.rows.forEach((r, i) => {
      if (seen.has(r.employeeId))
        ctx.addIssue({ code: 'custom', path: ['rows', i, 'employeeId'], message: 'Listed twice' });
      seen.add(r.employeeId);
      if (!r.status) return;
      const errs = checkDay(
        {
          status: r.status,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          breakMinutes: r.breakMinutes,
        },
        v.date < today,
      );
      for (const [field, message] of Object.entries(errs))
        ctx.addIssue({ code: 'custom', path: ['rows', i, field], message });
    });
  })
  // Absent / leave never keep times.
  .transform((v) => ({
    ...v,
    rows: v.rows.map((r) =>
      r.status === 'ABSENT' || r.status === 'LEAVE' || r.status === null
        ? { ...r, checkIn: null, checkOut: null, breakMinutes: 0 }
        : r,
    ),
  }));
export type AttendanceSheetInput = z.input<typeof attendanceSheetSchema>;
export type AttendanceSheetData = z.output<typeof attendanceSheetSchema>;

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Choose a month');
export const endAssignmentSchema = z.object({
  id: z.uuid(),
  endDate: dateString,
  notes: optionalText(300),
});
export const sheetQuerySchema = z.object({ siteId: z.uuid(), date: dateString });
export const monthQuerySchema = z.object({
  siteId: uuidOrNull,
  employeeId: uuidOrNull,
  month: monthSchema,
});
