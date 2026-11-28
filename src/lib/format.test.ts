import { describe, expect, it } from 'vitest';
import { formatDateValue } from './format';

describe('formatDateValue', () => {
  it('shows a stored date as DD/MM/YYYY', () => {
    expect(formatDateValue('2026-11-16')).toBe('16/11/2026');
    expect(formatDateValue('2026-01-01')).toBe('01/01/2026');
  });

  it('leaves any other text as it is', () => {
    for (const v of ['', 'SITE-0013', '2026-11', 'DEL-00001 on 2026-11-16', '2026-11-16T10:00Z'])
      expect(formatDateValue(v)).toBe(v);
  });
});
