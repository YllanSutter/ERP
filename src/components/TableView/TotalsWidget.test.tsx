import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import TotalsWidget from './TotalsWidget';
import type { Property } from '@/lib/types';

it('renders saved collapsed total groups as collapsed on the first render', () => {
  const properties: Property[] = [{ id: 'price', name: 'Prix', type: 'number' }];
  const items = [{ id: 'game', price: 10 }];
  const html = renderToStaticMarkup(
    <TotalsWidget
      displayProperties={properties}
      items={items}
      totalFields={{ price: 'sum' }}
      calculateTotal={(_fieldId, rows) => rows.length}
      formatTotal={(_fieldId, total) => String(total)}
      groupedSections={[
        { path: 'bundle-a', label: 'Bundle A', items, depth: 0, propertyName: 'Bundle' },
        { path: 'bundle-a/october', label: 'Octobre', items, depth: 1, propertyName: 'Mois' },
        { path: 'bundle-b', label: 'Bundle B', items, depth: 0, propertyName: 'Bundle' },
        { path: 'bundle-b/september', label: 'Septembre', items, depth: 1, propertyName: 'Mois' },
      ]}
      preferences={{
        widgetExpanded: true,
        widgetModules: { stats: false, bar: false, donut: false, table: true },
        collapsedGroupIds: ['bundle-a'],
      }}
    />,
  );

  expect(html).toContain('Bundle A');
  expect(html).toContain('Bundle B');
  expect(html).not.toContain('Octobre');
  expect(html).toContain('Septembre');
});
