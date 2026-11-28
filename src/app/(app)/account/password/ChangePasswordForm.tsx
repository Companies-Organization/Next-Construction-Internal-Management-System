'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormPasswordField } from '@/components/form/fields';
import { useHydrated } from '@/components/form/use-hydrated';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { t } from '@/lib/strings/en';
import { changePasswordSchema, type ChangePasswordInput } from '@/lib/validation/auth';
import { changePasswordAction } from './actions';

/** `redirectTo`: where to go after saving (the portal sends its clients to /portal). */
export function ChangePasswordForm({ redirectTo = '/dashboard' }: { redirectTo?: string }) {
  const router = useRouter();
  const ready = useHydrated();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState,
    setError: setFieldError,
    reset,
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const res = await changePasswordAction(values);
    if (!res.ok) {
      const general = applyActionErrors(res, setFieldError);
      if (!res.fieldErrors) setError(general);
      return;
    }
    reset();
    notify.success(t.account.passwordChanged);
    router.push(redirectTo);
    router.refresh();
  });

  // POST and a disabled button: a press before the script loads must never put the
  // passwords in the address.
  return (
    <form method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <FormPasswordField
          control={control}
          name="currentPassword"
          label={t.account.currentPassword}
          autoComplete="current-password"
        />
        <FormPasswordField
          control={control}
          name="newPassword"
          label={t.account.newPassword}
          autoComplete="new-password"
          helperText={t.account.passwordHint}
        />
        <FormPasswordField
          control={control}
          name="confirmPassword"
          label={t.account.confirmPassword}
          autoComplete="new-password"
        />
        <Button
          type="submit"
          variant="contained"
          disabled={!ready}
          loading={formState.isSubmitting}
          sx={{ alignSelf: 'flex-start' }}
        >
          {t.account.changePassword}
        </Button>
      </Stack>
    </form>
  );
}
