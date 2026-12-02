import { describe, expect, it } from 'vitest';
import type { DashboardModuleConfig } from '@/lib/dashboardTypes';
import { duplicateDashboardModule } from './dashboardUtils';

describe('duplicateDashboardModule', () => {
  it('copies module settings independently with a new id and order', () => {
    const module: DashboardModuleConfig = {
      id: 'source',
      type: 'chart',
      collectionId: 'collection',
      filters: [{ id: 'filter', fieldId: 'status', operator: 'equals', value: 'open' }],
      chartColors: ['#123456'],
      viewSettings: { groups: ['status'] },
      layout: { w: 6, h: 400, order: 2 },
    };

    const duplicate = duplicateDashboardModule(module, 'copy', 3);

    expect(duplicate).toEqual({
      ...module,
      id: 'copy',
      layout: { ...module.layout, order: 3 },
    });
    expect(duplicate.filters).not.toBe(module.filters);
    expect(duplicate.viewSettings).not.toBe(module.viewSettings);
    expect(duplicate.layout).not.toBe(module.layout);
    expect(duplicate.filters?.[0]).not.toBe(module.filters?.[0]);
  });
});
