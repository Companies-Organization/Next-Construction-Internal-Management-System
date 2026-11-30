'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { refreshSession } from '@/lib/http/api-fetch';
import { signInPathFor } from '@/lib/auth/sign-in-paths';

/** Refresh a little before the 15-minute access token runs out. */
const EVERY_MS = 12 * 60_000;
const KEY = 'nc-last-refresh';

const lastRefresh = (): number => {
  try {
    return Number(localStorage.getItem(KEY) ?? 0);
  } catch {
    return 0;
  }
};

/**
 * Keeps the session alive while the app is open: refreshes the access token in the
 * background (one tab at a time), on page load and when you come back to a sleeping tab,
 * whenever the last refresh is old.
 * If the sign-in has ended (signed out elsewhere, expired), goes to the sign-in page.
 */
export function SessionKeeper() {
  const router = useRouter();
  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRefresh() < EVERY_MS) return;
      const ok = await refreshSession();
      if (ok) {
        try {
          localStorage.setItem(KEY, String(Date.now()));
        } catch {
          /* private mode: fine */
        }
      } else {
        const next = `${location.pathname}${location.search}`;
        router.replace(`${signInPathFor(location.pathname)}?next=${encodeURIComponent(next)}`);
      }
    };
    // A page load does not renew the token, so check straight away. Only real
    // refreshes are recorded above.
    void tick();
    const timer = setInterval(() => void tick(), 60_000);
    const onVisible = () => void tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router]);
  return null;
}
