'use client';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import { useId } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { FieldShell } from './FieldShell';

/** A short set of choices shown side by side as radio buttons. */
export function FormRadioField<T extends FieldValues>({
  control,
  name,
  label,
  required,
  helperText,
  options,
  onValueChange,
}: {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  required?: boolean;
  helperText?: string;
  options: { value: string; label: string }[];
  onValueChange?: (value: string) => void;
}) {
  const labelId = `r-${useId()}`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FieldShell
          label={label}
          labelId={labelId}
          required={required}
          error={fieldState.error?.message}
          helperText={helperText}
        >
          <RadioGroup
            row
            aria-labelledby={labelId}
            name={field.name}
            value={field.value ?? ''}
            onChange={(e) => {
              field.onChange(e.target.value);
              onValueChange?.(e.target.value);
            }}
            sx={{ gap: 1 }}
          >
            {options.map((o) => (
              <FormControlLabel
                key={o.value}
                value={o.value}
                control={
                  <Radio
                    size="small"
                    inputRef={o.value === options[0]?.value ? field.ref : undefined}
                  />
                }
                label={o.label}
                sx={{ mr: 2, '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
              />
            ))}
          </RadioGroup>
        </FieldShell>
      )}
    />
  );
}
