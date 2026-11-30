import type { NextRequest } from 'next/server';
import { loginSchema } from '@/lib/validation/auth';
import { getClientInfo, setAuthCookies, tokenSettings } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { api, json, preflight } from '@/server/http/api';
import { signIn, signInError } from '@/server/services/auth.service';

export const dynamic = 'force-dynamic';
export const OPTIONS = preflight;

/**
 * POST /api/auth/login  { identifier, password }
 * → 200 { accessToken, tokenType, expiresIn, user } and sets the access, refresh and CSRF
 *   cookies. Browsers use the cookies; other clients can send the access token as Bearer.
 */
export const POST = api(
  async (req: NextRequest) => {
    const parsed = loginSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: 'Enter your username/email and password.' }, { status: 400 });
    const s = tokenSettings();
    const outcome = await signIn(
      await getDataSource(),
      parsed.data.identifier,
      parsed.data.password,
      await getClientInfo(),
      s,
    );
    if (!outcome.ok) {
      const e = signInError(outcome);
      return json(
        { error: e.message },
        {
          status: e.status,
          headers:
            'retryAfterMinutes' in outcome && outcome.retryAfterMinutes
              ? { 'Retry-After': String(outcome.retryAfterMinutes * 60) }
              : undefined,
        },
      );
    }
    await setAuthCookies(outcome.pair);
    const u = outcome.user;
    return json({
      accessToken: outcome.pair.accessToken,
      tokenType: 'Bearer',
      expiresIn: s.accessMinutes * 60,
      user: {
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        role: u.role,
        mustChangePassword: u.mustChangePassword,
      },
    });
  },
  // No session exists yet, so only the origin is checked (stops login-CSRF from other sites).
  { csrf: 'origin', noRateLimit: true },
);
