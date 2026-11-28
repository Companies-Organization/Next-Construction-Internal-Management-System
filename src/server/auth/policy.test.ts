import { describe, expect, it } from 'vitest';
import { ANY_ROLE, STAFF_ROLES } from '@/lib/auth/roles';
import { isRoleAllowed } from './policy';

describe('isRoleAllowed', () => {
  it('always allows ADMIN on staff checks', () => {
    expect(isRoleAllowed('ADMIN', ['ACCOUNTANT'])).toBe(true);
  });
  it('allows a listed role', () => {
    expect(isRoleAllowed('MANAGER', ['MANAGER', 'ACCOUNTANT'])).toBe(true);
  });
  it('denies an unlisted role', () => {
    expect(isRoleAllowed('SITE_SUPERVISOR', ['MANAGER', 'ACCOUNTANT'])).toBe(false);
    expect(isRoleAllowed('ACCOUNTANT', ['ADMIN'])).toBe(false);
  });
});

describe('isRoleAllowed and the CLIENT role', () => {
  it('an empty list means any staff role, never CLIENT', () => {
    for (const r of STAFF_ROLES) expect(isRoleAllowed(r, [])).toBe(true);
    expect(isRoleAllowed('CLIENT', [])).toBe(false);
  });
  it('CLIENT passes only a list that names CLIENT', () => {
    expect(isRoleAllowed('CLIENT', ['CLIENT'])).toBe(true);
    expect(isRoleAllowed('CLIENT', ['ADMIN'])).toBe(false);
    expect(isRoleAllowed('CLIENT', ['ADMIN', 'MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR'])).toBe(
      false,
    );
  });
  it('ADMIN does not pass a portal-only check', () => {
    expect(isRoleAllowed('ADMIN', ['CLIENT'])).toBe(false);
    expect(isRoleAllowed('MANAGER', ['CLIENT'])).toBe(false);
  });
  it('ANY_ROLE admits staff and clients', () => {
    for (const r of ['ADMIN', 'MANAGER', 'CLIENT'] as const)
      expect(isRoleAllowed(r, ANY_ROLE)).toBe(true);
  });
});
