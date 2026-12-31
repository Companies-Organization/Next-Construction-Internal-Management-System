import { describe, expect, it } from 'vitest';
import { nextSorting } from './list-sort';

describe('nextSorting (phone sort menu)', () => {
  it('goes ascending, then descending, then off for the same column', () => {
    const asc = nextSorting([], 'name');
    expect(asc).toEqual([{ id: 'name', desc: false }]);
    const desc = nextSorting(asc, 'name');
    expect(desc).toEqual([{ id: 'name', desc: true }]);
    expect(nextSorting(desc, 'name')).toEqual([]);
  });
  it('starts ascending when another column is picked', () => {
    expect(nextSorting([{ id: 'name', desc: true }], 'city')).toEqual([
      { id: 'city', desc: false },
    ]);
  });
});
