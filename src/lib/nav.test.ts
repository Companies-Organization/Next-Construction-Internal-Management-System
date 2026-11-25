import { describe, expect, it } from 'vitest';
import { breadcrumbFor } from './nav';

describe('breadcrumbFor', () => {
  it('builds Home › Section › Leaf for nested pages', () => {
    expect(breadcrumbFor('/clients/abc/edit').map((c) => c.label)).toEqual([
      'Home',
      'Clients',
      'Edit',
    ]);
    expect(breadcrumbFor('/employees/abc').map((c) => c.label)).toEqual([
      'Home',
      'Employees',
      'Details',
    ]);
    expect(breadcrumbFor('/employees/new').map((c) => c.label)).toEqual([
      'Home',
      'Employees',
      'New',
    ]);
  });
  it('handles top-level and unknown pages', () => {
    expect(breadcrumbFor('/clients').map((c) => c.label)).toEqual(['Home', 'Clients']);
    expect(breadcrumbFor('/dashboard').map((c) => c.label)).toEqual(['Home']);
  });
});
