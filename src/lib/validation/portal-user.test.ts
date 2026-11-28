import { describe, expect, it } from 'vitest';
import { createPortalUserSchema } from './portal-user';

const clientId = '11111111-1111-4111-8111-111111111111';

describe('createPortalUserSchema', () => {
  it('lower-cases the username and trims the name', () => {
    const r = createPortalUserSchema.parse({ clientId, username: 'Cli-0001', fullName: ' Ann  ' });
    expect(r.username).toBe('cli-0001');
    expect(r.fullName).toBe('Ann');
  });
  it('refuses a bad username or a missing name or client', () => {
    expect(
      createPortalUserSchema.safeParse({ clientId, username: 'a b', fullName: 'Ann' }).success,
    ).toBe(false);
    expect(
      createPortalUserSchema.safeParse({ clientId, username: 'ab', fullName: 'Ann' }).success,
    ).toBe(false);
    expect(
      createPortalUserSchema.safeParse({ clientId, username: 'cli-1', fullName: '' }).success,
    ).toBe(false);
    expect(
      createPortalUserSchema.safeParse({ clientId: 'x', username: 'cli-1', fullName: 'A B' })
        .success,
    ).toBe(false);
  });
  it('has no password field: the password is always generated', () => {
    const r = createPortalUserSchema.parse({
      clientId,
      username: 'cli-1',
      fullName: 'Ann Lee',
      password: 'abc',
    });
    expect('password' in r).toBe(false);
  });
});
