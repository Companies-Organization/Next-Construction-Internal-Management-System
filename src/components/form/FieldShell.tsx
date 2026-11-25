'use client';
import FormHelperText from '@mui/material/FormHelperText';
import FormLabel from '@mui/material/FormLabel';
import Stack from '@mui/material/Stack';
import type { ReactNode } from 'react';

/** Label above + control + message below. Used by fields that are not a plain TextField. */
export function FieldShell({
  label,
  htmlFor,
  labelId,
  required,
  error,
  helperText,
  children,
}: {
  label: string;
  htmlFor?: string;
  labelId?: string;
  required?: boolean;
  error?: string;
  helperText?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Stack spacing={0.75} sx={{ width: '100%' }}>
      <FormLabel id={labelId} htmlFor={htmlFor} required={required} error={!!error}>
        {label}
      </FormLabel>
      {children}
      {error || helperText ? (
        <FormHelperText error={!!error}>{error ?? helperText}</FormHelperText>
      ) : null}
    </Stack>
  );
}
