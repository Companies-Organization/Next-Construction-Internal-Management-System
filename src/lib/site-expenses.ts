/** Site expenses: small costs paid out at once (fuel, food, permits...), by type. No I/O. */

export const EXPENSE_NO_PREFIX = 'EXP';
export const formatExpenseNo = (n: number): string =>
  `${EXPENSE_NO_PREFIX}-${String(n).padStart(5, '0')}`;

/** The starting list of "Expense types" (the owner can edit it in Master data). */
export const DEFAULT_EXPENSE_TYPES = [
  'Fuel',
  'Electricity & water',
  'Food & tea',
  'Permits & fees',
  'Transport (other)',
  'Tools & small items',
  'Other',
] as const;
