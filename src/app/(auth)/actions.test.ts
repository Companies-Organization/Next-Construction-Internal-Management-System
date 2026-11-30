import { beforeEach, describe, expect, it, vi } from 'vitest';

const signIn = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() =>
  vi.fn((to: string) => {
    throw new Error(`REDIRECT:${to}`);
  }),
);

vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/server/db/data-source', () => ({ getDataSource: async () => ({}) }));
vi.mock('@/server/http/api', () => ({ auditSecurityEvent: vi.fn() }));
vi.mock('@/server/auth/session', () => ({
  getClientInfo: async () => ({ ip: '127.0.0.1', userAgent: 'test' }),
  getClientIp: async () => '127.0.0.1',
  getSession: async () => null,
  refreshCookie: async () => null,
  setAuthCookies: vi.fn(),
  clearAuthCookies: vi.fn(),
  tokenSettings: () => ({}),
}));
vi.mock('@/server/services/auth.service', () => ({
  signIn,
  signInError: () => ({ message: 'refused', status: 401 }),
  signOutSession: vi.fn(),
}));

const { loginAction, portalLoginAction, portalLogoutAction } = await import('./actions');

const form = { identifier: 'someone', password: 'secret' };

beforeEach(() => {
  signIn.mockReset();
  signIn.mockResolvedValue({ ok: false, reason: 'invalid' });
});

describe('sign-in actions', () => {
  it('the staff form signs in staff only', async () => {
    await loginAction(form);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(signIn.mock.calls[0]?.at(-1)).toBe('staff');
  });

  it('the client form signs in clients only', async () => {
    await portalLoginAction(form);
    expect(signIn.mock.calls[0]?.at(-1)).toBe('client');
  });

  it('signing out of the portal always lands on the client sign-in page', async () => {
    await expect(portalLogoutAction()).rejects.toThrow('REDIRECT:/portal/login');
  });
});
