import { z } from 'zod';
import { STAFF_ROLES } from '@/lib/auth/roles';
import { optionalText, passwordField, uuidOrNull } from './common';

const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'At least 3 characters')
  .max(50)
  .regex(/^[a-z0-9._-]+$/, 'Letters, numbers, dot, dash and underscore only');

const email = z
  .union([z.literal(''), z.email('Enter a valid email').max(255)])
  .nullable()
  .optional()
  .transform((v) => (v ? v.trim().toLowerCase() : null));

const base = {
  username,
  email,
  fullName: z.string().trim().min(2, 'Enter the full name').max(150),
  phone: optionalText(30),
  role: z.enum(STAFF_ROLES, 'Choose a role'),
  /** The employee a Site Supervisor is, so My sites shows the sites they supervise. */
  employeeId: uuidOrNull,
};

/** An employee can be linked only to a Site Supervisor account. */
function onlySupervisorHasEmployee(
  v: { role: string; employeeId: string | null },
  ctx: z.RefinementCtx,
) {
  if (v.employeeId && v.role !== 'SITE_SUPERVISOR')
    ctx.addIssue({
      code: 'custom',
      path: ['employeeId'],
      message: 'Only a Site Supervisor can be linked to an employee',
    });
}

export const createUserSchema = z
  .object({ ...base, password: passwordField, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })
  .superRefine(onlySupervisorHasEmployee);
export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = z
  .object({ id: z.uuid(), ...base })
  .superRefine(onlySupervisorHasEmployee);
export type UpdateUserInput = z.input<typeof updateUserSchema>;

export const resetPasswordSchema = z
  .object({ id: z.uuid(), password: passwordField, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const setUserActiveSchema = z.object({ id: z.uuid(), isActive: z.boolean() });
