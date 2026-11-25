'use client';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import FormLabel from '@mui/material/FormLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField, { type TextFieldProps } from '@mui/material/TextField';
import { useId, useState } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { t } from '@/lib/strings/en';

type BaseProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  /** Shown above the input. */
  label: string;
  /** Adds the red asterisk. Validation itself comes from the Zod schema. */
  required?: boolean;
  /** Called after the form value changes (for dependent fields). */
  onValueChange?: (value: string) => void;
} & Omit<TextFieldProps, 'name' | 'value' | 'onChange' | 'onBlur' | 'error' | 'label' | 'required'>;

/**
 * Label above, outlined input below, message under it — the one way every form
 * in the app writes a field. Bound to react-hook-form.
 */
export function FormTextField<T extends FieldValues>({
  control,
  name,
  label,
  required,
  helperText,
  id,
  slotProps,
  onValueChange,
  ...rest
}: BaseProps<T>) {
  const autoId = useId();
  const inputId = id ?? `f-${autoId}`;
  const labelId = `${inputId}-label`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Stack spacing={0.75} sx={{ width: '100%' }}>
          <FormLabel id={labelId} htmlFor={inputId} required={required} error={!!fieldState.error}>
            {label}
          </FormLabel>
          <TextField
            {...rest}
            id={inputId}
            name={field.name}
            inputRef={field.ref}
            value={field.value ?? ''}
            onChange={(e) => {
              field.onChange(e);
              onValueChange?.(e.target.value);
            }}
            onBlur={field.onBlur}
            error={!!fieldState.error}
            helperText={fieldState.error?.message ?? helperText}
            slotProps={{
              ...slotProps,
              select: { labelId, ...(slotProps?.select as object) },
            }}
          />
        </Stack>
      )}
    />
  );
}

export function FormPasswordField<T extends FieldValues>(props: BaseProps<T>) {
  const [show, setShow] = useState(false);
  return (
    <FormTextField
      {...props}
      type={show ? 'text' : 'password'}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label={show ? t.auth.hidePassword : t.auth.showPassword}
                onClick={() => setShow((s) => !s)}
                edge="end"
                size="small"
              >
                {show ? (
                  <VisibilityOffOutlined fontSize="small" />
                ) : (
                  <VisibilityOutlined fontSize="small" />
                )}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

export function FormSelectField<T extends FieldValues>({
  options,
  ...props
}: BaseProps<T> & { options: { value: string; label: string }[] }) {
  return (
    <FormTextField {...props} select>
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </FormTextField>
  );
}
