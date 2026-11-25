/** Formats a decimal string like "3500.00" as "Rs 3,500.00" without float maths. */
export function formatLkr(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const [whole = '0', frac = ''] = value.split('.');
  const neg = whole.startsWith('-');
  const digits = neg ? whole.slice(1) : whole;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}Rs ${grouped}.${(frac + '00').slice(0, 2)}`;
}
