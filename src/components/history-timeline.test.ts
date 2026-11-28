import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HistoryTimeline } from './HistoryTimeline';

describe('history list', () => {
  const html = renderToStaticMarkup(
    createElement(HistoryTimeline, {
      history: [
        {
          id: '1',
          at: '2026-11-20T05:00:00.000Z',
          userName: 'Admin',
          action: 'UPDATE',
          changes: [{ field: 'joinDate', from: '2026-11-01', to: '2026-11-16' }],
        },
      ],
      fieldLabel: (f: string) => f,
    }),
  );

  it('shows changed dates as DD/MM/YYYY', () => {
    expect(html).toContain('01/11/2026');
    expect(html).toContain('16/11/2026');
    expect(html).not.toContain('2026-11-16');
  });
});
