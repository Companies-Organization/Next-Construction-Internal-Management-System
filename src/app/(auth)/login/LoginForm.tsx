'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormPasswordField, FormTextField } from '@/components/form/fields';
import { useHydrated } from '@/components/form/use-hydrated';
import { t } from '@/lib/strings/en';
import { loginSchema, type LoginInput } from '@/lib/validation/auth';
import { loginAction, portalLoginAction } from '../actions';

/** The sign-in form; `client` is the portal's page (clients only), `staff` the app's. */
export function LoginForm({
  next,
  audience = 'staff',
}: {
  next?: string;
  audience?: 'staff' | 'client';
}) {
  const router = useRouter();
  const ready = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const { control, handleSubmit, formState } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '', next },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const res = await (audience === 'client' ? portalLoginAction : loginAction)(values);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setRedirecting(true);
    router.replace(res.data.redirectTo);
    router.refresh();
  });

  // POST and a disabled button: a press before the script loads must never put the
  // password in the address.
  return (
    <form method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.25}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <FormTextField
          control={control}
          name="identifier"
          label={t.auth.identifier}
          placeholder={t.auth.identifierPh}
          autoComplete="username"
          autoCapitalize="none"
          autoFocus
        />
        <FormPasswordField
          control={control}
          name="password"
          label={t.auth.password}
          placeholder={t.auth.passwordPh}
          autoComplete="current-password"
        />
        <Typography variant="body2" color="text.secondary">
          {audience === 'client' ? t.auth.portal.forgotHint : t.auth.forgotHint}
        </Typography>
        <Button
          type="submit"
          variant="contained"
          size="large"
          fullWidth
          disabled={!ready}
          loading={formState.isSubmitting || redirecting}
        >
          {t.auth.signIn}
        </Button>
      </Stack>
    </form>
  );
}
