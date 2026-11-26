import type { Instrumentation } from 'next';

/**
 * Runs once when the server starts (Next.js instrumentation).
 * - Checks the configuration now, so a missing key fails the start, not a user's request.
 * (Graceful shutdown on SIGTERM is handled by Next.js itself: it drains in-flight requests.)
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { env } = await import('@/server/config/env');
  const e = env(); // throws a readable error listing every bad setting
  console.info(
    JSON.stringify({
      level: 'info',
      msg: 'server started',
      env: e.NODE_ENV,
      deploymentId: process.env.DEPLOYMENT_ID ?? null,
      keyId: e.JWT_KEY_ID,
    }),
  );
}

/**
 * Every unhandled server error (pages, actions, route handlers) in one structured log line,
 * with the digest users see as "Reference" on the error page.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const err = error as Error & { digest?: string };
  console.error(
    JSON.stringify({
      level: 'error',
      msg: 'request failed',
      digest: err.digest ?? null,
      error: err.message,
      stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
      method: request.method,
      path: request.path,
      routePath: context.routePath,
      routeType: context.routeType,
    }),
  );
};
