import { describe, expect, it } from 'vitest';
import { diff, sanitize } from './audit.service';

describe('audit helpers', () => {
  it('diff returns only changed fields', () => {
    const before = { fullName: 'A', role: 'MANAGER', phone: null as string | null };
    expect(diff(before, { fullName: 'A', role: 'ADMIN', phone: '077' })).toEqual({
      oldValue: { role: 'MANAGER', phone: null },
      newValue: { role: 'ADMIN', phone: '077' },
    });
    expect(diff(before, { fullName: 'A' })).toBeNull();
  });
  it('sanitize strips secrets and serialises dates', () => {
    const d = new Date('2026-01-01T00:00:00Z');
    expect(sanitize({ passwordHash: 'x', password: 'y', at: d, name: 'n' })).toEqual({
      at: '2026-01-01T00:00:00.000Z',
      name: 'n',
    });
  });
});
