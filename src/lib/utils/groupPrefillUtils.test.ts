import { describe, expect, it } from 'vitest';
import type { Collection, Property } from '@/lib/types';
import { buildGroupPrefill } from './groupPrefillUtils';

const relation: Property = {
  id: 'bundle',
  name: 'Bundle',
  type: 'relation',
  relation: { targetCollectionId: 'bundles' },
};

const groupedProperties: Property[] = [
  relation,
  {
    id: 'bundle__relcol__year',
    name: 'Année',
    type: 'date',
    dateGranularity: 'year',
    isRelationLinkedColumn: true,
    sourceRelationPropertyId: 'bundle',
    sourceDisplayFieldId: 'year',
  },
  {
    id: 'bundle__relcol__month',
    name: 'Mois',
    type: 'date',
    dateGranularity: 'month',
    isRelationLinkedColumn: true,
    sourceRelationPropertyId: 'bundle',
    sourceDisplayFieldId: 'month',
  },
];

const collections: Collection[] = [
  { id: 'games', name: 'Jeux', properties: groupedProperties, items: [] },
  {
    id: 'bundles',
    name: 'Bundles',
    properties: [
      { id: 'year', name: 'Année', type: 'date', dateGranularity: 'year' },
      { id: 'month', name: 'Mois', type: 'date', dateGranularity: 'month' },
    ],
    items: [
      { id: 'october', year: '2026-01-01', month: '2026-10-01' },
      { id: 'november', year: '2026-01-01', month: '2026-11-01' },
    ],
  },
];

describe('buildGroupPrefill', () => {
  it('resolves the selected linked-field group to its unique source relation', () => {
    expect(
      buildGroupPrefill('2026/Octobre', ['bundle__relcol__year', 'bundle__relcol__month'], groupedProperties, collections),
    ).toEqual({ bundle: ['october'] });
  });

  it('does not choose an arbitrary relation when several linked items match', () => {
    const duplicateBundle = {
      ...collections[1],
      items: [...collections[1].items, { id: 'another-october', year: '2026-01-01', month: '2026-10-15' }],
    };

    expect(
      buildGroupPrefill('2026/Octobre', ['bundle__relcol__year', 'bundle__relcol__month'], groupedProperties, [
        collections[0],
        duplicateBundle,
      ]),
    ).toEqual({});
  });

  it('uses the relation on items in the active group when bundles share the same dates', () => {
    const decemberBundles = {
      ...collections[1],
      items: [
        { id: 'humble-choice', year: '2026-01-01', month: '2026-12-01' },
        { id: 'better-friends', year: '2026-01-01', month: '2026-12-01' },
      ],
    };
    const groupItems = [
      { id: 'game-a', bundle: ['humble-choice'] },
      { id: 'game-b', bundle: ['humble-choice'] },
    ];

    expect(
      buildGroupPrefill(
        '2026/Décembre',
        ['bundle__relcol__year', 'bundle__relcol__month'],
        groupedProperties,
        [collections[0], decemberBundles],
        groupItems,
      ),
    ).toEqual({ bundle: ['humble-choice'] });
  });
});
