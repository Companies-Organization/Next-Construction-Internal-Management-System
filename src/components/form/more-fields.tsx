'use client';
import Autocomplete from '@mui/material/Autocomplete';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputAdornment from '@mui/material/InputAdornment';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useId } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { DATE_FORMAT } from '@/lib/format';
import { FieldShell } from './FieldShell';
import { FormTextField } from './fields';

interface Base<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  required?: boolean;
  helperText?: string;
  disabled?: boolean;
}

/** Date stored as 'YYYY-MM-DD', shown as DD/MM/YYYY. */
export function FormDateField<T extends FieldValues>({
  control,
  name,
  label,
  required,
  helperText,
  disabled,
  minDate,
  maxDate,
}: Base<T> & { minDate?: string; maxDate?: string }) {
  const id = `d-${useId()}`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <FieldShell
          label={label}
          htmlFor={id}
          required={required}
          error={fieldState.error?.message}
          helperText={helperText}
        >
          <DatePicker
            value={field.value ? dayjs(field.value as string) : null}
            onChange={(v) => field.onChange(v && v.isValid() ? v.format('YYYY-MM-DD') : '')}
            format={DATE_FORMAT}
            disabled={disabled}
            minDate={minDate ? dayjs(minDate) : undefined}
            maxDate={maxDate ? dayjs(maxDate) : undefined}
            inputRef={field.ref}
            slotProps={{
              textField: {
                id,
                fullWidth: true,
                error: !!fieldState.error,
                onBlur: field.onBlur,
                placeholder: 'DD/MM/YYYY',
              },
              field: { clearable: !required },
            }}
          />
        </FieldShell>
      )}
    />
  );
}

/** Amount in LKR, kept as a string ("2500.00"). */
export function FormMoneyField<T extends FieldValues>(
  props: Base<T> & { placeholder?: string; onValueChange?: (value: string) => void },
) {
  return (
    <FormTextField
      {...props}
      inputMode="decimal"
      slotProps={{
        input: { startAdornment: <InputAdornment position="start">Rs</InputAdornment> },
      }}
    />
  );
}

/** Single choice from a searchable list; with `freeSolo` the user may type a new value. */
export function FormAutocompleteField<T extends FieldValues>({
  control,
  name,
  label,
  required,
  helperText,
  options,
  freeSolo,
  placeholder,
  onValueChange,
}: Base<T> & {
  options: { value: string; label: string }[];
  freeSolo?: boolean;
  placeholder?: string;
  onValueChange?: (value: string) => void;
}) {
  const id = `a-${useId()}`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const selected = options.find((o) => o.value === field.value) ?? null;
        return (
          <FieldShell
            label={label}
            htmlFor={id}
            required={required}
            error={fieldState.error?.message}
            helperText={helperText}
          >
            <Autocomplete
              id={id}
              freeSolo={freeSolo}
              autoSelect={freeSolo}
              options={options}
              value={freeSolo ? ((field.value as string) ?? '') : selected}
              getOptionLabel={(o) => (typeof o === 'string' ? o : o.label)}
              isOptionEqualToValue={(o, v) =>
                typeof v === 'string' ? o.value === v : o.value === v.value
              }
              onChange={(_e, v) => {
                const next = v == null ? '' : typeof v === 'string' ? v : v.value;
                field.onChange(next);
                onValueChange?.(next);
              }}
              onInputChange={
                freeSolo ? (_e, v, reason) => reason === 'input' && field.onChange(v) : undefined
              }
              onBlur={field.onBlur}
              renderInput={(params) => (
                <TextField
                  {...params}
                  inputRef={field.ref}
                  placeholder={placeholder}
                  error={!!fieldState.error}
                />
              )}
            />
          </FieldShell>
        );
      }}
    />
  );
}

/** Several choices from a list, shown as chips. Value: string[] of ids. */
export function FormMultiSelectField<T extends FieldValues>({
  control,
  name,
  label,
  required,
  helperText,
  options,
  placeholder,
}: Base<T> & { options: { value: string; label: string }[]; placeholder?: string }) {
  const id = `m-${useId()}`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const values = (field.value as string[] | undefined) ?? [];
        return (
          <FieldShell
            label={label}
            htmlFor={id}
            required={required}
            error={fieldState.error?.message}
            helperText={helperText}
          >
            <Autocomplete
              id={id}
              multiple
              disableCloseOnSelect
              options={options}
              value={options.filter((o) => values.includes(o.value))}
              getOptionLabel={(o) => o.label}
              isOptionEqualToValue={(o, v) => o.value === v.value}
              onChange={(_e, v) => field.onChange(v.map((o) => o.value))}
              onBlur={field.onBlur}
              renderOption={({ key, ...props }, option, { selected }) => (
                <li key={key} {...props}>
                  <Checkbox checked={selected} sx={{ mr: 1, p: 0.5 }} />
                  {option.label}
                </li>
              )}
              renderValue={(value, getItemProps) =>
                value.map((o, index) => {
                  const { key, ...itemProps } = getItemProps({ index });
                  return <Chip key={key} size="small" label={o.label} {...itemProps} />;
                })
              }
              renderInput={(params) => (
                <TextField
                  {...params}
                  inputRef={field.ref}
                  placeholder={values.length ? '' : placeholder}
                  error={!!fieldState.error}
                />
              )}
            />
          </FieldShell>
        );
      }}
    />
  );
}

export function FormSwitchField<T extends FieldValues>({
  control,
  name,
  label,
  helperText,
}: Base<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <FieldShell label="" helperText={helperText}>
          <FormControlLabel
            control={
              <Switch
                checked={!!field.value}
                onChange={(e) => field.onChange(e.target.checked)}
                inputRef={field.ref}
              />
            }
            label={label}
            sx={{ mt: -1.5 }}
          />
        </FieldShell>
      )}
    />
  );
}
