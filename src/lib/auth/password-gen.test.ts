import { describe, expect, it } from 'vitest';
import { generatePassword } from './password-gen';

describe('generatePassword', () => {
  it('is at least 12 characters, 14 by default', () => {
    expect(generatePassword()).toHaveLength(14);
    expect(generatePassword(4)).toHaveLength(12);
    expect(generatePassword(20)).toHaveLength(20);
  });

  it('always has letters and digits', () => {
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(p).toMatch(/[A-Za-z].*[A-Za-z]/);
      expect(p).toMatch(/\d.*\d/);
    }
  });

  it('never uses look-alike characters (0 O 1 l I)', () => {
    for (let i = 0; i < 500; i++) expect(generatePassword()).not.toMatch(/[0O1lI]/);
  });

  it('differs every time', () => {
    expect(new Set(Array.from({ length: 100 }, () => generatePassword())).size).toBe(100);
  });
});
