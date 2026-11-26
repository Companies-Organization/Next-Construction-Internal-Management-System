import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from './session';

const getSession = vi.fn<() => Promise<SessionUser | null>>();
vi.mock('./session', () => ({ getSession: () => getSession() }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  forbidden: () => {
    throw new Error('FORBIDDEN');
  },
}));

const { requireRole, requirePageRole } = await import('./require-role');
const { ForbiddenError, UnauthorizedError } = await import('./errors');

const user = (over: Partial<SessionUser> = {}): SessionUser => ({
  id: 'u1',
  username: 'kamal',
  fullName: 'Kamal Perera',
  email: null,
  role: 'MANAGER',
  mustChangePassword: false,
  sessionId: 's1',
  ...over,
});

describe('requireRole (actions/route handlers)', () => {
  beforeEach(() => getSession.mockReset());

  it('throws Unauthorized without a session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requireRole(['MANAGER'])).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('throws Forbidden for a role not listed', async () => {
    getSession.mockResolvedValue(user({ role: 'SITE_SUPERVISOR' }));
    await expect(requireRole(['MANAGER', 'ACCOUNTANT'])).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('returns the user for an allowed role, and for ADMIN always', async () => {
    getSession.mockResolvedValue(user());
    await expect(requireRole(['MANAGER'])).resolves.toMatchObject({ id: 'u1' });
    getSession.mockResolvedValue(user({ role: 'ADMIN' }));
    await expect(requireRole(['ACCOUNTANT'])).resolves.toMatchObject({ role: 'ADMIN' });
  });

  it('blocks users who must change their password unless allowed', async () => {
    getSession.mockResolvedValue(user({ mustChangePassword: true }));
    await expect(requireRole([])).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requireRole([], { allowPendingPasswordChange: true })).resolves.toMatchObject({
      id: 'u1',
    });
  });
});

describe('requirePageRole (pages)', () => {
  beforeEach(() => getSession.mockReset());

  it('redirects to /login without a session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requirePageRole()).rejects.toThrow('REDIRECT:/login');
  });
  it('answers 403 (forbidden) for a disallowed role', async () => {
    getSession.mockResolvedValue(user({ role: 'ACCOUNTANT' }));
    await expect(requirePageRole(['ADMIN'])).rejects.toThrow('FORBIDDEN');
  });
  it('redirects to change password when pending', async () => {
    getSession.mockResolvedValue(user({ mustChangePassword: true }));
    await expect(requirePageRole()).rejects.toThrow('REDIRECT:/account/password');
  });
});
