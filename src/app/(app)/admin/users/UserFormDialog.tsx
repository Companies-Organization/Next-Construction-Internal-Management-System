'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Grid from '@mui/material/Grid';
import { useEffect, useState } from 'react';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { FormDialog } from '@/components/form/FormDialog';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormPasswordField, FormSelectField, FormTextField } from '@/components/form/fields';
import { FormAutocompleteField } from '@/components/form/more-fields';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { ROLE_LABELS, STAFF_ROLES } from '@/lib/auth/roles';
import { t } from '@/lib/strings/en';
import {
  createUserSchema,
  updateUserSchema,
  type CreateUserInput,
  type UpdateUserInput,
} from '@/lib/validation/user';
import type { UserRow } from '@/server/services/user.service';
import { createUserAction, linkableEmployeesAction, updateUserAction } from './actions';

const roleOptions = STAFF_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }));

/** Mounted only while open, so each opening starts from fresh values. */
interface Props {
  /** null = create */
  user: UserRow | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * For a Site Supervisor: which employee they are, so My sites lists the sites that employee
 * supervises. Hidden for every other role.
 */
function EmployeeLinkField({
  control,
  userId,
}: {
  control: Control<CreateUserInput> | Control<UpdateUserInput>;
  userId: string | null;
}) {
  const role = useWatch({ control: control as Control<CreateUserInput>, name: 'role' });
  const [options, setOptions] = useState<{ value: string; label: string }[] | null>(null);
  useEffect(() => {
    if (role !== 'SITE_SUPERVISOR') return;
    let alive = true;
    void linkableEmployeesAction({ userId }).then((res) => {
      if (alive) setOptions(res.ok ? res.data : []);
    });
    return () => {
      alive = false;
    };
  }, [role, userId]);
  if (role !== 'SITE_SUPERVISOR') return null;
  return (
    <Grid size={{ xs: 12 }}>
      <FormAutocompleteField
        control={control as Control<CreateUserInput>}
        name="employeeId"
        label={t.users.employee}
        helperText={options === null ? t.users.employeeLoading : t.users.employeeHelp}
        placeholder={t.users.employeeNone}
        options={options ?? []}
      />
    </Grid>
  );
}

export function UserFormDialog(props: Props) {
  return props.user ? <EditUser {...props} user={props.user} /> : <CreateUser {...props} />;
}

/** The link belongs to Site Supervisors only: another role never sends one. */
const withLink = <T extends { role: string; employeeId?: string | null }>(values: T): T => ({
  ...values,
  employeeId: values.role === 'SITE_SUPERVISOR' ? (values.employeeId ?? '') : '',
});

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
      employeeId: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await createUserAction(withLink(values));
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
        <EmployeeLinkField control={control} userId={null} />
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
      employeeId: user.employeeId ?? '',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await updateUserAction(withLink(values));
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
        <EmployeeLinkField control={control} userId={user.id} />
      </Grid>
    </FormDialog>
  );
}
