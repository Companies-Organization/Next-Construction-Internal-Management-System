'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Grid from '@mui/material/Grid';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormDialog } from '@/components/form/FormDialog';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormPasswordField, FormSelectField, FormTextField } from '@/components/form/fields';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { ROLE_LABELS, ROLES } from '@/lib/auth/roles';
import { t } from '@/lib/strings/en';
import {
  createUserSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
} from '@/lib/validation/user';
import type { UserRow } from '@/server/services/user.service';
import { createUserAction, updateUserAction } from './actions';

const roleOptions = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

/** Mounted only while open, so each opening starts from fresh values. */
interface Props {
  /** null = create */
  user: UserRow | null;
  onClose: () => void;
  onSaved: () => void;
}

export function UserFormDialog(props: Props) {
  return props.user ? <EditUser {...props} user={props.user} /> : <CreateUser {...props} />;
}

function CreateUser({ onClose, onSaved }: Props) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      username: '',
      email: '',
      fullName: '',
      phone: '',
      role: 'SITE_SUPERVISOR',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await createUserAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(t.users.created_ok);
    onSaved();
  });

  const { control } = form;
  return (
    <FormDialog
      open
      title={t.users.createTitle}
      subtitle={t.users.createSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={t.common.create}
      error={error}
    >
      <FormTextField
        control={control}
        name="fullName"
        label={t.users.fullName}
        required
        placeholder={t.users.fullNamePh}
        autoFocus
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            control={control}
            name="username"
            label={t.users.username}
            required
            placeholder={t.users.usernamePh}
            helperText={t.users.usernameHelp}
            autoCapitalize="none"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormSelectField
            control={control}
            name="role"
            label={t.users.role}
            required
            options={roleOptions}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            control={control}
            name="email"
            label={t.users.emailOptional}
            placeholder={t.users.emailPh}
            type="email"
            autoCapitalize="none"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            control={control}
            name="phone"
            label={t.users.phoneOptional}
            placeholder={t.users.phonePh}
            type="tel"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormPasswordField
            control={control}
            name="password"
            label={t.users.password}
            required
            autoComplete="new-password"
            helperText={t.users.tempPasswordHelp}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormPasswordField
            control={control}
            name="confirmPassword"
            label={t.users.confirmPassword}
            required
            autoComplete="new-password"
          />
        </Grid>
      </Grid>
    </FormDialog>
  );
}

function EditUser({ user, onClose, onSaved }: Props & { user: UserRow }) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      id: user.id,
      username: user.username,
      email: user.email ?? '',
      fullName: user.fullName,
      phone: user.phone ?? '',
      role: user.role,
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await updateUserAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(t.users.updated_ok);
    onSaved();
  });

  const { control } = form;
  return (
    <FormDialog
      open
      title={t.users.editTitle}
      subtitle={t.users.editSubtitle}
      submitDisabled={!form.formState.isDirty}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      error={error}
    >
      <FormTextField
        control={control}
        name="fullName"
        label={t.users.fullName}
        required
        placeholder={t.users.fullNamePh}
        autoFocus
      />
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            control={control}
            name="username"
            label={t.users.username}
            required
            placeholder={t.users.usernamePh}
            helperText={t.users.usernameHelp}
            autoCapitalize="none"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormSelectField
            control={control}
            name="role"
            label={t.users.role}
            required
            options={roleOptions}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            control={control}
            name="email"
            label={t.users.emailOptional}
            placeholder={t.users.emailPh}
            type="email"
            autoCapitalize="none"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <FormTextField
            control={control}
            name="phone"
            label={t.users.phoneOptional}
            placeholder={t.users.phonePh}
            type="tel"
          />
        </Grid>
      </Grid>
    </FormDialog>
  );
}
