import { describe, expect, it } from 'vitest';
import { createUserSchema, updateUserSchema } from './user';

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

describe('employee link', () => {
  const emp = '33333333-3333-4333-8333-333333333333';

  it('is allowed for a Site Supervisor, and empty means none', () => {
    expect(createUserSchema.parse({ ...valid, employeeId: emp }).employeeId).toBe(emp);
    expect(createUserSchema.parse({ ...valid, employeeId: '' }).employeeId).toBeNull();
    expect(createUserSchema.parse(valid).employeeId).toBeNull();
  });

  it('is refused for every other role', () => {
    for (const role of ['ADMIN', 'MANAGER', 'ACCOUNTANT']) {
      const r = createUserSchema.safeParse({ ...valid, role, employeeId: emp });
      expect(r.success, role).toBe(false);
      if (!r.success) expect(r.error.issues.map((i) => i.path.join('.'))).toContain('employeeId');
      expect(createUserSchema.safeParse({ ...valid, role, employeeId: '' }).success).toBe(true);
    }
  });

  it('works the same on update', () => {
    const base = {
      id: emp,
      username: 'kamal',
      email: '',
      fullName: 'Kamal Perera',
      role: 'MANAGER',
    };
    expect(updateUserSchema.safeParse({ ...base, employeeId: emp }).success).toBe(false);
    expect(updateUserSchema.safeParse({ ...base, employeeId: null }).success).toBe(true);
    expect(
      updateUserSchema.safeParse({ ...base, role: 'SITE_SUPERVISOR', employeeId: emp }).success,
    ).toBe(true);
  });
});
