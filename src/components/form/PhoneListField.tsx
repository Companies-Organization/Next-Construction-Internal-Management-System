'use client';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormHelperText from '@mui/material/FormHelperText';
import FormLabel from '@mui/material/FormLabel';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Radio from '@mui/material/Radio';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  Controller,
  useFieldArray,
  useWatch,
  type ArrayPath,
  type Control,
  type FieldArray,
  type FieldPath,
  type FieldValues,
  type UseFormSetValue,
} from 'react-hook-form';
import { PHONE_LABELS, type PhoneLabel } from '@/lib/phone';
import { t } from '@/lib/strings/en';

export interface PhoneValue {
  number: string;
  label: PhoneLabel;
  isPrimary: boolean;
}

/** Edits a list of phone numbers: number, label, and which one is the main number. */
export function PhoneListField<T extends FieldValues>({
  control,
  name,
  setValue,
  label,
  required,
}: {
  control: Control<T>;
  name: ArrayPath<T>;
  setValue: UseFormSetValue<T>;
  label: string;
  required?: boolean;
}) {
  const { fields, append, remove } = useFieldArray({ control, name });
  const values =
    (useWatch({ control, name: name as FieldPath<T> }) as PhoneValue[] | undefined) ?? [];
  const path = (i: number, f: keyof PhoneValue) => `${name}.${i}.${f}` as FieldPath<T>;

  const makePrimary = (index: number) => {
    values.forEach((_v, i) =>
      setValue(path(i, 'isPrimary'), (i === index) as never, { shouldDirty: true }),
    );
  };

  return (
    <Box>
      <FormLabel required={required} component="legend" sx={{ mb: 0.75 }}>
        {label}
      </FormLabel>
      <Box sx={{ display: 'grid', gap: 1.25 }}>
        {fields.map((f, i) => (
          <Box
            key={f.id}
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr auto', sm: '1fr 150px auto auto' },
              gap: 1,
              alignItems: 'start',
            }}
          >
            <Controller
              control={control}
              name={path(i, 'number')}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  value={field.value ?? ''}
                  inputRef={field.ref}
                  placeholder="077 123 4567"
                  inputMode="tel"
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                  slotProps={{ htmlInput: { 'aria-label': `${t.phones.number} ${i + 1}` } }}
                />
              )}
            />
            <Controller
              control={control}
              name={path(i, 'label')}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  inputRef={field.ref}
                  slotProps={{ htmlInput: { 'aria-label': `${t.phones.type} ${i + 1}` } }}
                  sx={{ gridColumn: { xs: '1 / 2', sm: 'auto' } }}
                >
                  {PHONE_LABELS.map((l) => (
                    <MenuItem key={l} value={l}>
                      {t.phones.labels[l]}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Tooltip title={t.phones.main}>
              <Radio
                checked={!!values[i]?.isPrimary}
                onChange={() => makePrimary(i)}
                slotProps={{ input: { 'aria-label': `${t.phones.main} ${i + 1}` } }}
                sx={{ mt: 0.25, gridRow: { xs: 1, sm: 'auto' }, gridColumn: { xs: 2, sm: 'auto' } }}
              />
            </Tooltip>
            <Tooltip title={t.common.remove}>
              <span>
                <IconButton
                  onClick={() => {
                    const wasPrimary = values[i]?.isPrimary;
                    remove(i);
                    if (wasPrimary && values.length > 1) setTimeout(() => makePrimary(0), 0);
                  }}
                  disabled={fields.length === 1}
                  aria-label={`${t.common.remove} ${i + 1}`}
                  sx={{ mt: 0.25 }}
                >
                  <DeleteOutline fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        ))}
      </Box>
      <FormHelperText>{t.phones.mainHint}</FormHelperText>
      {fields.length < 6 ? (
        <Button
          size="small"
          startIcon={<Add />}
          sx={{ mt: 1 }}
          onClick={() =>
            append({ number: '', label: 'MOBILE', isPrimary: fields.length === 0 } as FieldArray<
              T,
              ArrayPath<T>
            >)
          }
        >
          {t.phones.add}
        </Button>
      ) : null}
    </Box>
  );
}
