import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { Item, Property } from '@/lib/types';
import { useGrouping } from './useGrouping';

it('does not briefly expand groups when the saved expanded-group list is empty', () => {
  const items: Item[] = [{ id: 'item', status: 'A' }];
  const properties: Property[] = [{ id: 'status', name: 'Statut', type: 'select' }];

  function GroupState() {
    const { expandedGroups } = useGrouping(items, ['status'], properties, [], []);
    return <output>{Array.from(expandedGroups).join(',')}</output>;
  }

  expect(renderToStaticMarkup(<GroupState />)).toBe('<output></output>');
});
