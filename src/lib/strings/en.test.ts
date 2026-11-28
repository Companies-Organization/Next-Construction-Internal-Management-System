import { describe, expect, it } from 'vitest';
import { t } from './en';

describe('delivery count message', () => {
  const rest = 'for this site, so it must stay on a contract where we supply materials.';

  it('is singular for one delivery', () => {
    expect(t.siteMaterials.hasDeliveries(1)).toBe(`1 material delivery is recorded ${rest}`);
  });

  it('is plural for more', () => {
    expect(t.siteMaterials.hasDeliveries(2)).toBe(`2 material deliveries are recorded ${rest}`);
  });
});
