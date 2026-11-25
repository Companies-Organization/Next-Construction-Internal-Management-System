'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormDialog } from '@/components/form/FormDialog';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormPasswordField } from '@/components/form/fields';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { t } from '@/lib/strings/en';
import { resetPasswordSchema, type ResetPasswordInput } from '@/lib/validation/user';
import type { UserRow } from '@/server/services/user.service';
import { resetUserPasswordAction } from './actions';

export function ResetPasswordDialog({
  user,
  onClose,
  onSaved,
}: {
  user: UserRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { id: user.id, password: '', confirmPassword: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await resetUserPasswordAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(t.users.resetDone);
    onSaved();
  });

  return (
    <FormDialog
      open
      title={t.users.resetTitle(user.fullName)}
      subtitle={t.users.resetSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={t.users.resetPassword}
      error={error}
    >
      <FormPasswordField
        control={form.control}
        name="password"
        label={t.users.password}
        required
        autoComplete="new-password"
        helperText={t.users.tempPasswordHelp}
        autoFocus
      />
      <FormPasswordField
        control={form.control}
        name="confirmPassword"
        label={t.users.confirmPassword}
        required
        autoComplete="new-password"
      />
    </FormDialog>
  );
}
