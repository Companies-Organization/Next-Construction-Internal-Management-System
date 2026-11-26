'use client';
import { useEffect } from 'react';

/**
 * Last-resort error page (the root layout itself failed), so it brings its own <html>/<body>
 * and plain styles — the theme may not be available here.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error('[global-error]', error);
  }, [error]);
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'system-ui, sans-serif',
          color: '#1d2a33',
          background: '#f6f8fa',
        }}
      >
        <main style={{ textAlign: 'center', padding: 24, maxWidth: 460 }}>
          <h1 style={{ fontSize: 24, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ color: '#5b6b75', margin: '0 0 20px' }}>
            The app could not load. Please try again in a moment.
          </p>
          {error.digest ? (
            <p style={{ color: '#5b6b75', fontSize: 13 }}>Reference: {error.digest}</p>
          ) : null}
          <button
            type="button"
            onClick={() => retry()}
            style={{
              background: '#427A9B',
              color: '#fff',
              border: 0,
              borderRadius: 8,
              padding: '10px 18px',
              fontSize: 15,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
