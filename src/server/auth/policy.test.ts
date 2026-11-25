import { describe, expect, it } from 'vitest';
import { isRoleAllowed } from './policy';

describe('isRoleAllowed', () => {
  it('always allows ADMIN', () => {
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
