'use client';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormHelperText from '@mui/material/FormHelperText';
import FormLabel from '@mui/material/FormLabel';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import {
  Controller,
  useFieldArray,
  type ArrayPath,
  type Control,
  type FieldArray,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { t } from '@/lib/strings/en';

/** A list of email addresses ({ value } rows). Empty rows are ignored on save. */
export function EmailListField<T extends FieldValues>({
  control,
  name,
  label,
  max = 5,
}: {
  control: Control<T>;
  name: ArrayPath<T>;
  label: string;
  max?: number;
}) {
  const { fields, append, remove } = useFieldArray({ control, name });
  return (
    <Box>
      <FormLabel component="legend" sx={{ mb: 0.75 }}>
        {label}
      </FormLabel>
      <Box sx={{ display: 'grid', gap: 1.25 }}>
        {fields.map((f, i) => (
          <Box
            key={f.id}
            sx={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 1, alignItems: 'start' }}
          >
            <Controller
              control={control}
              name={`${name}.${i}.value` as FieldPath<T>}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  value={field.value ?? ''}
                  inputRef={field.ref}
                  type="email"
                  autoCapitalize="none"
                  placeholder="name@example.com"
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message}
                  slotProps={{ htmlInput: { 'aria-label': `${t.emails.email} ${i + 1}` } }}
                />
              )}
            />
            <Tooltip title={t.common.remove}>
              <IconButton
                onClick={() => remove(i)}
                aria-label={`${t.common.remove} ${t.emails.email} ${i + 1}`}
                sx={{ mt: 0.25 }}
              >
                <DeleteOutline fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        ))}
      </Box>
      {fields.length === 0 ? <FormHelperText>{t.emails.none}</FormHelperText> : null}
      {fields.length < max ? (
        <Button
          size="small"
          startIcon={<Add />}
          sx={{ mt: 1 }}
          onClick={() => append({ value: '' } as FieldArray<T, ArrayPath<T>>)}
        >
          {fields.length ? t.emails.addAnother : t.emails.add}
        </Button>
      ) : null}
    </Box>
  );
}
