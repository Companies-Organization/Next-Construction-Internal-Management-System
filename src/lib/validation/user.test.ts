import { describe, expect, it } from 'vitest';
import { createUserSchema } from './user';

const valid = {
  username: '  Kamal.P ',
  email: '',
  fullName: 'Kamal Perera',
  phone: '',
  role: 'SITE_SUPERVISOR',
  password: 'longenough1',
  confirmPassword: 'longenough1',
};

describe('createUserSchema', () => {
  it('normalises username/email and empty optionals to null', () => {
    const out = createUserSchema.parse(valid);
    expect(out.username).toBe('kamal.p');
    expect(out.email).toBeNull();
    expect(out.phone).toBeNull();
  });
  it('rejects mismatched passwords and short passwords', () => {
    expect(createUserSchema.safeParse({ ...valid, confirmPassword: 'other' }).success).toBe(false);
    expect(
      createUserSchema.safeParse({ ...valid, password: 'short', confirmPassword: 'short' }).success,
    ).toBe(false);
  });
  it('rejects bad usernames and unknown roles', () => {
    expect(createUserSchema.safeParse({ ...valid, username: 'has space' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, role: 'OWNER' }).success).toBe(false);
  });
});
