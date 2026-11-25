import { z } from 'zod';
import { passwordField } from './common';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your username or email').max(255),
  password: z.string().min(1, 'Enter your password').max(128),
  next: z.string().max(500).optional(),
});
export type LoginInput = z.input<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(128),
    newPassword: passwordField,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from the current one',
  });
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
