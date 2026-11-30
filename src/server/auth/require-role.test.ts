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

const { requireRole, requirePageRole, requireClient, requirePageClient } =
  await import('./require-role');
const { ForbiddenError, UnauthorizedError } = await import('./errors');

const user = (over: Partial<SessionUser> = {}): SessionUser => ({
  id: 'u1',
  username: 'kamal',
  fullName: 'Kamal Perera',
  email: null,
  role: 'MANAGER',
  mustChangePassword: false,
  sessionId: 's1',
  clientId: null,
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

const CLIENT_ID = '33333333-3333-4333-8333-333333333333';
const clientUser = (over: Partial<SessionUser> = {}) =>
  user({ role: 'CLIENT', clientId: CLIENT_ID, ...over });

describe('the CLIENT role on staff checks', () => {
  beforeEach(() => getSession.mockReset());

  it('requireRole refuses a client, with any list or none', async () => {
    getSession.mockResolvedValue(clientUser());
    await expect(requireRole([])).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requireRole()).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requireRole(['ADMIN'])).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('requirePageRole answers 403 for a client', async () => {
    getSession.mockResolvedValue(clientUser());
    await expect(requirePageRole()).rejects.toThrow('FORBIDDEN');
    await expect(requirePageRole(['ADMIN'])).rejects.toThrow('FORBIDDEN');
  });
  it('an empty list still admits every staff role', async () => {
    getSession.mockResolvedValue(user({ role: 'SITE_SUPERVISOR' }));
    await expect(requireRole([])).resolves.toMatchObject({ role: 'SITE_SUPERVISOR' });
  });
});

describe('requireClient (portal actions)', () => {
  beforeEach(() => getSession.mockReset());

  it('returns the user and its clientId', async () => {
    getSession.mockResolvedValue(clientUser());
    await expect(requireClient()).resolves.toMatchObject({ clientId: CLIENT_ID });
  });
  it('refuses ADMIN and every staff role', async () => {
    for (const role of ['ADMIN', 'MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR'] as const) {
      getSession.mockResolvedValue(user({ role }));
      await expect(requireClient()).rejects.toBeInstanceOf(ForbiddenError);
    }
  });
  it('refuses a client row without a client', async () => {
    getSession.mockResolvedValue(clientUser({ clientId: null }));
    await expect(requireClient()).rejects.toBeInstanceOf(ForbiddenError);
  });
  it('throws Unauthorized without a session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requireClient()).rejects.toBeInstanceOf(UnauthorizedError);
  });
  it('blocks a client who must change the password unless allowed', async () => {
    getSession.mockResolvedValue(clientUser({ mustChangePassword: true }));
    await expect(requireClient()).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requireClient({ allowPendingPasswordChange: true })).resolves.toMatchObject({
      clientId: CLIENT_ID,
    });
  });
});

describe('requirePageClient (portal pages)', () => {
  beforeEach(() => getSession.mockReset());

  it('redirects to the client sign-in page (/portal/login) without a session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requirePageClient()).rejects.toThrow('REDIRECT:/portal/login');
  });
  it('answers 403 for ADMIN', async () => {
    getSession.mockResolvedValue(user({ role: 'ADMIN' }));
    await expect(requirePageClient()).rejects.toThrow('FORBIDDEN');
  });
  it('sends a client who must change the password to the portal password page', async () => {
    getSession.mockResolvedValue(clientUser({ mustChangePassword: true }));
    await expect(requirePageClient()).rejects.toThrow('REDIRECT:/portal/account/password');
    await expect(requirePageClient({ allowPendingPasswordChange: true })).resolves.toMatchObject({
      clientId: CLIENT_ID,
    });
  });
});
