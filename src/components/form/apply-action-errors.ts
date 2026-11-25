import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';
import type { ActionResult } from '@/lib/action-result';

/**
 * Puts server-side field errors onto the form. Returns the general message to show
 * (in a snackbar or form alert), or null when every error was attached to a field.
 */
export function applyActionErrors<T extends FieldValues>(
  result: Extract<ActionResult<unknown>, { ok: false }>,
  setError: UseFormSetError<T>,
): string {
  let first = true;
  for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
    if (field === '_form' || !messages[0]) continue;
    setError(
      field as FieldPath<T>,
      { type: 'server', message: messages[0] },
      { shouldFocus: first },
    );
    first = false;
  }
  return result.error;
}
