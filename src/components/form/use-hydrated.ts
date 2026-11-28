import { useSyncExternalStore } from 'react';

const noChange = () => () => {};

/**
 * False in the server-rendered page and until the page's script has taken over; true after.
 * Forms with passwords keep their submit button disabled until then, so the browser can
 * never send them by itself.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );
}

/**
 * Whether a record form's Save button is off: until the page is ready, and when editing,
 * until something has changed.
 *
 * `isDirty` is read before anything else on purpose: react-hook-form only keeps it up to date
 * once a render has read it. Skipping it on the first render leaves Save off after a change
 * made while the page was still loading.
 */
export function useSubmitBlocked(formState: { isDirty: boolean }, isEdit: boolean): boolean {
  const unchanged = isEdit && !formState.isDirty;
  const ready = useHydrated();
  return unchanged || !ready;
}
