import 'server-only';
import { type z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { AppError, ForbiddenError, UnauthorizedError } from '@/server/auth/errors';
import { limiters } from '@/server/auth/rate-limit';
import { getClientIp } from '@/server/auth/session';
import { auditSecurityEvent } from '@/server/http/api';

/** Converts a Zod error to { field: [messages] } for react-hook-form. */
export function zodFieldErrors(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const k = issue.path.join('.') || '_form';
    (out[k] ??= []).push(issue.message);
  }
  return out;
}

/**
 * Wraps a server action body: validates input with the schema, runs it, and turns
 * known errors into an ActionResult. Unknown errors are logged and hidden from the user.
 * Note: authorisation (requireRole) stays inside each action so it is visible at a glance.
 */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  rawInput: unknown,
  fn: (input: z.output<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: zodFieldErrors(parsed.error),
    };
  }
  try {
    const ip = await getClientIp();
    const hit = limiters.actions.hit(ip);
    if (!hit.allowed) {
      await auditSecurityEvent('RATE_LIMITED', ip, { scope: 'server-action' });
      return { ok: false, error: 'Too many requests. Please wait a moment and try again.' };
    }
    return { ok: true, data: await fn(parsed.data) };
  } catch (err) {
    if (err instanceof AppError)
      return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    if (err instanceof ForbiddenError) {
      await auditSecurityEvent('ACCESS_DENIED', await getClientIp(), { scope: 'server-action' });
      return { ok: false, error: err.message };
    }
    // Let Next's redirect()/notFound() control-flow errors through.
    if (
      err instanceof Error &&
      'digest' in err &&
      typeof err.digest === 'string' &&
      err.digest.startsWith('NEXT_')
    ) {
      throw err;
    }
    console.error('[action] unexpected error', err);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}
