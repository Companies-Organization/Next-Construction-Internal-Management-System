import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createProgressSchema,
  labourCountQuerySchema,
  MAX_PROGRESS_PHOTOS,
  updateProgressSchema,
} from './site-progress';

const siteId = '11111111-1111-4111-8111-111111111111';
const photo = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const valid = {
  siteId,
  workDate: '2026-11-20',
  description: 'Poured the first floor slab',
  labourerCount: '12',
  photoFileIds: [photo(1)],
};
const issues = (input: unknown) => {
  const r = createProgressSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

afterEach(() => vi.useRealTimers());

describe('createProgressSchema', () => {
  it('accepts a normal record; the count may be typed text', () => {
    const out = createProgressSchema.parse(valid);
    expect(out.labourerCount).toBe(12);
    expect(out.description).toBe('Poured the first floor slab');
  });

  it('allows today and refuses tomorrow, by the Colombo date', () => {
    vi.useFakeTimers();
    // 00:30 on 29/11 in Colombo is still 28/11 in UTC.
    vi.setSystemTime(new Date('2026-11-28T19:00:00Z'));
    expect(issues({ ...valid, workDate: '2026-11-29' })).toEqual([]);
    expect(issues({ ...valid, workDate: '2026-11-30' })).toContain('workDate');
    vi.setSystemTime(new Date('2026-11-28T10:00:00Z'));
    expect(issues({ ...valid, workDate: '2026-11-29' })).toContain('workDate');
  });

  it('keeps the labourer count a whole number from 0 to 999', () => {
    expect(createProgressSchema.parse({ ...valid, labourerCount: 0 }).labourerCount).toBe(0);
    expect(createProgressSchema.parse({ ...valid, labourerCount: '999' }).labourerCount).toBe(999);
    for (const bad of ['1000', '-1', '2.5', '', 'abc', 1000, -3])
      expect(issues({ ...valid, labourerCount: bad })).toContain('labourerCount');
  });

  it('needs a description of 3 to 1000 characters', () => {
    expect(issues({ ...valid, description: '  ' })).toContain('description');
    expect(issues({ ...valid, description: 'ab' })).toContain('description');
    expect(issues({ ...valid, description: 'x'.repeat(1000) })).toEqual([]);
    expect(issues({ ...valid, description: 'x'.repeat(1001) })).toContain('description');
  });

  it('allows up to 10 photos, each one only once', () => {
    const ten = Array.from({ length: MAX_PROGRESS_PHOTOS }, (_, i) => photo(i + 1));
    expect(MAX_PROGRESS_PHOTOS).toBe(10);
    expect(issues({ ...valid, photoFileIds: ten })).toEqual([]);
    expect(issues({ ...valid, photoFileIds: [...ten, photo(11)] })).toContain('photoFileIds');
    expect(issues({ ...valid, photoFileIds: [photo(1), photo(1)] })).toContain('photoFileIds');
    expect(issues({ ...valid, photoFileIds: ['not-an-id'] })).toContain('photoFileIds.0');
    expect(issues({ ...valid, photoFileIds: [] })).toEqual([]);
  });

  it('needs a site and a date', () => {
    expect(issues({ ...valid, siteId: 'x' })).toContain('siteId');
    expect(issues({ ...valid, workDate: '' })).toContain('workDate');
  });
});

describe('updateProgressSchema and labourCountQuerySchema', () => {
  it('an update names the record and has no date or site: both stay as they were', () => {
    const { siteId: _s, workDate: _d, ...rest } = valid;
    void _s;
    void _d;
    const out = updateProgressSchema.parse({ ...rest, id: siteId });
    expect(out.id).toBe(siteId);
    expect('workDate' in out).toBe(false);
    expect('siteId' in out).toBe(false);
  });

  it('the count lookup needs a site and a date', () => {
    expect(labourCountQuerySchema.safeParse({ siteId, workDate: '2026-11-20' }).success).toBe(true);
    expect(labourCountQuerySchema.safeParse({ siteId, workDate: '' }).success).toBe(false);
  });
});
