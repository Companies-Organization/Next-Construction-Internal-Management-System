'use client';
import { useReportWebVitals } from 'next/web-vitals';

/**
 * Core Web Vitals from real users (LCP, INP, CLS, FCP, TTFB), sent to /api/vitals in
 * production and written to the server log for monitoring.
 */
export function WebVitals() {
  useReportWebVitals((metric) => {
    if (process.env.NODE_ENV !== 'production') return;
    const body = JSON.stringify({
      name: metric.name,
      value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value),
      rating: metric.rating,
      id: metric.id,
      navigationType: metric.navigationType,
      path: location.pathname,
    });
    if (!navigator.sendBeacon?.('/api/vitals', new Blob([body], { type: 'application/json' })))
      void fetch('/api/vitals', {
        method: 'POST',
        body,
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
      });
  });
  return null;
}
