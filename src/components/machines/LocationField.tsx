'use client';
import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import { useId } from 'react';
import {
  useController,
  type Control,
  type FieldPath,
  type FieldValues,
  type PathValue,
} from 'react-hook-form';
import { FieldShell } from '@/components/form/FieldShell';
import {
  fromLocationChoice,
  locationChoice,
  locationOptions,
  type LocationType,
} from '@/lib/machines';
import { t } from '@/lib/strings/en';

const M = t.machines;

/**
 * One "Location" list: Main store first, then the ongoing sites. It writes the form's two
 * fields (location type and site id), so the schemas and the server stay as they are.
 */
export function LocationField<T extends FieldValues>({
  control,
  typeName,
  siteName,
  sites,
  label = M.fields.location,
  required,
  helperText,
  exclude,
}: {
  control: Control<T>;
  typeName: FieldPath<T>;
  siteName: FieldPath<T>;
  sites: { value: string; label: string }[];
  label?: string;
  required?: boolean;
  helperText?: string;
  /** A choice to leave out ('STORE' or a site id): where the machine is now (Move). */
  exclude?: string;
}) {
  const id = `loc-${useId()}`;
  const type = useController({ control, name: typeName });
  const site = useController({ control, name: siteName });
  const options = locationOptions(M.store, sites, exclude);
  const value = locationChoice(
    type.field.value as LocationType | undefined,
    site.field.value as string | null,
  );
  const selected = options.find((o) => o.value === value) ?? null;
  const error = site.fieldState.error?.message ?? type.fieldState.error?.message;

  return (
    <FieldShell
      label={label}
      htmlFor={id}
      required={required}
      error={error}
      helperText={helperText}
    >
      <Autocomplete
        id={id}
        options={options}
        groupBy={(o) => M.locationGroups[o.group]}
        value={selected}
        getOptionLabel={(o) => o.label}
        isOptionEqualToValue={(o, v) => o.value === v.value}
        noOptionsText={M.move.noSites}
        onChange={(_e, v) => {
          const next = fromLocationChoice(v?.value ?? '');
          type.field.onChange(next.type as PathValue<T, FieldPath<T>>);
          site.field.onChange(next.siteId as PathValue<T, FieldPath<T>>);
        }}
        onBlur={site.field.onBlur}
        renderInput={(params) => (
          <TextField
            {...params}
            inputRef={site.field.ref}
            placeholder={M.locationPlaceholder}
            error={!!error}
          />
        )}
      />
    </FieldShell>
  );
}
