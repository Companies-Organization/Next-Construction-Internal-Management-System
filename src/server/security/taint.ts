import 'server-only';
import * as React from 'react';

/**
 * React "taint" (enabled with `experimental.taint`): marks server-only secrets and objects so
 * React refuses to send them to the browser, even by mistake (e.g. passing a whole user row
 * to a Client Component). An extra safety net — services already return minimal DTOs.
 * Outside the Next.js server build (scripts, tests) the APIs don't exist; then it's a no-op.
 */
type TaintApi = {
  experimental_taintUniqueValue?: (message: string, lifetime: object, value: string) => void;
  experimental_taintObjectReference?: (message: string, value: object) => void;
};
const api = React as unknown as TaintApi;

export function taintSecret(message: string, lifetime: object, value: string | undefined): void {
  if (value && api.experimental_taintUniqueValue)
    api.experimental_taintUniqueValue(message, lifetime, value);
}

export function taintObject(message: string, value: object | null | undefined): void {
  if (value && api.experimental_taintObjectReference)
    api.experimental_taintObjectReference(message, value);
}
