import { describe, expect, it } from 'vitest';
import { portalCrumbs, portalSections } from './PortalShell';

const sites = [
  { id: 'a1', name: 'House in Kandy' },
  { id: 'b2', name: 'Shop in Galle' },
];

describe('portal menu', () => {
  it('links only to portal pages: home, then one item per project', () => {
    const items = portalSections(sites).flatMap((s) => s.items);
    expect(items.map((i) => i.href)).toEqual(['/portal', '/portal/sites/a1', '/portal/sites/b2']);
    expect(items.every((i) => i.href.startsWith('/portal'))).toBe(true);
    expect(items[0]?.exact).toBe(true);
  });

  it('has only the home item when the client has no projects', () => {
    expect(portalSections([]).flatMap((s) => s.items)).toHaveLength(1);
  });

  it('names the project in the breadcrumb, and never a site the client does not have', () => {
    expect(portalCrumbs('/portal', sites)).toEqual([{ label: 'My projects' }]);
    expect(portalCrumbs('/portal/sites/b2', sites)[1]).toEqual({ label: 'Shop in Galle' });
    expect(portalCrumbs('/portal/sites/zz', sites)[1]).toEqual({ label: 'Project not found' });
    expect(portalCrumbs('/portal/account/password', sites)[1]).toEqual({
      label: 'Change password',
    });
  });
});
