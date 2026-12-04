vi.mock('@/lib/databaseStorage', () => ({ databaseStorage: { getItem: (key: string) => window.localStorage.getItem(key), setItem: (key: string, value: string) => window.localStorage.setItem(key, value), removeItem: (key: string) => window.localStorage.removeItem(key) } }));
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  activeBundleGroupPath,
  bundleGroupScheme,
  publicBundleGroupValues,
} from './bundleGrouping';
import { bundleGroupPrefill } from './bundles';
import { buildGroupStructure } from '@/lib/groupingUtils';
import type { Collection, Property } from '@/lib/types';

const games: Collection = {
  id: 'games',
  name: 'Jeux',
  properties: [
    { id: 'parent', name: 'Bundle', type: 'relation', relation: { targetCollectionId: 'bundles' } },
  ],
  items: [],
};
const bundles: Collection = {
  id: 'bundles',
  name: 'Bundles',
  properties: [
    { id: 'name', name: 'Nom', type: 'text' },
    { id: 'year', name: 'Année', type: 'date', dateGranularity: 'year' },
    { id: 'month', name: 'Mois', type: 'date', dateGranularity: 'month' },
    {
      id: 'price',
      name: 'Price',
      type: 'number',
      defaultTemplates: [
        { id: 'price-default', when: { fieldId: '', value: '' }, value: 9.99 },
      ],
    },
    {
      id: 'quantity',
      name: 'Quantité',
      type: 'number',
      defaultTemplates: [
        { id: 'quantity-by-year', when: { fieldId: 'year', value: '2026-01-01' }, value: 1 },
      ],
    },
    {
      id: 'platform',
      name: 'Platform',
      type: 'select',
      defaultTemplates: [
        { id: 'platform-by-year', when: { fieldId: 'year', value: '2026-01-01' }, value: 'Steam' },
      ],
    },
    { id: 'notes', name: 'Notes', type: 'text' },
  ],
  items: [
    {
      id: 'existing',
      name: 'Pack',
      year: '2026-01-01',
      month: '2026-10-01',
      price: 18.23,
      quantity: 18,
      platform: 'Humble',
      notes: 'Existing metadata',
    },
  ],
};
const groups = ['parent__relcol__year', 'parent__relcol__month'];

afterEach(() => vi.unstubAllGlobals());
describe('bundle parent relation and grouping', () => {
  it('resolves linked groups automatically through the parent when generated columns are absent', () => {
    expect(bundleGroupPrefill('2026/Octobre', groups, games.properties, games, bundles)).toEqual({
      year: '2026-01-01',
      month: '2026-10-01',
      price: 9.99,
      quantity: 1,
      platform: 'Steam',
    });
  });
  it('keeps only grouped dates and applies defaults when grouped directly by an existing bundle', () => {
    expect(bundleGroupPrefill('existing', ['parent'], games.properties, games, bundles)).toEqual({
      year: '2026-01-01',
      month: '2026-10-01',
      price: 9.99,
      quantity: 1,
      platform: 'Steam',
    });
  });
  it('does not prefill non-date grouping fields', () => {
    expect(bundleGroupPrefill('Humble', ['platform'], bundles.properties, bundles, bundles)).not.toHaveProperty(
      'platform',
    );
  });
  it('keeps group order and display modes when mapping game groups to bundle properties', () => {
    expect(
      bundleGroupScheme(groups, games.properties, games, bundles, {
        groupDisplayMode: 'select',
        groupDisplayModes: { [groups[1]]: 'tabs' },
      }),
    ).toEqual({
      groups: ['year', 'month'],
      groupDisplayMode: 'select',
      groupDisplayModes: { year: 'select', month: 'tabs' },
    });
    expect(bundleGroupScheme(['month'], bundles.properties, bundles, bundles, null).groups).toEqual(
      ['month'],
    );
  });
  it('uses the latest valid parent and month saved by the table, instead of a stale callback', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => JSON.stringify({ [groups[0]]: '2026', [groups[1]]: '2026/Octobre' }),
      },
    });
    expect(activeBundleGroupPath('games', groups, '')).toBe('2026/Octobre');
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => JSON.stringify({ [groups[0]]: '2027', [groups[1]]: '2026/Octobre' }),
      },
    });
    expect(activeBundleGroupPath('games', groups, '2026/Octobre')).toBe('2027');
  });
  it('groups public metadata by the destination properties, despite different organization field IDs', () => {
    const publicEntry = {
      id: 'publication',
      bundleProperties: [
        { id: 'remoteYear', name: 'Année', type: 'date' },
        { id: 'remoteMonth', name: 'Mois', type: 'date' },
      ],
      bundle: { remoteYear: '2026-01-01', remoteMonth: '2026-10-01' },
    };
    const item = publicBundleGroupValues(publicEntry, bundles);
    const structure = buildGroupStructure([item], ['year', 'month'], bundles.properties);
    expect(structure?.structure['2026/Octobre'].itemIds).toEqual(['publication']);
    expect(item.publication).toBe(publicEntry);
  });
  it('places a game in every linked bundle date group after reimport', () => {
    const linkedGroups: Property[] = [
      {
        id: 'parent__relcol__year',
        name: 'Année liée',
        type: 'date',
        dateGranularity: 'year',
        isRelationLinkedColumn: true,
        sourceRelationPropertyId: 'parent',
        sourceTargetCollectionId: 'bundles',
        sourceDisplayFieldId: 'year',
      },
      {
        id: 'parent__relcol__month',
        name: 'Mois lié',
        type: 'date',
        dateGranularity: 'month',
        isRelationLinkedColumn: true,
        sourceRelationPropertyId: 'parent',
        sourceTargetCollectionId: 'bundles',
        sourceDisplayFieldId: 'month',
      },
    ];
    const game = { id: 'game', parent: ['previous', 'reimported'] };
    const bundleCollection = {
      ...bundles,
      items: [
        { id: 'previous', year: '2025-01-01', month: '2026-06-01' },
        { id: 'reimported', year: '2026-01-01', month: '2026-10-01' },
      ],
    };

    const structure = buildGroupStructure(
      [game],
      linkedGroups.map((property) => property.id),
      [games.properties[0], ...linkedGroups],
      [games, bundleCollection],
    );

    expect(structure?.structure).toMatchObject({
      '2025/Juin': { itemIds: ['game'] },
      '2026/Octobre': { itemIds: ['game'] },
    });
    expect(structure?.structure).not.toHaveProperty('2025/Octobre');
    expect(structure?.structure).not.toHaveProperty('2026/Juin');
  });
});

it('keeps the active year/month when mapping the opening selection to bundle groups', () => {
  const scheme = bundleGroupScheme(
    groups,
    games.properties,
    games,
    bundles,
    { groupDisplayMode: 'select' },
    '2026/Octobre',
  );
  expect(scheme.initialGroupPath).toBe('2026/Octobre');
});

it('maps a previously published field by its stable ID after a rename', () => {
  const entry = {
    id: 'published',
    bundleProperties: [
      { id: 'year', name: 'Ancienne année', type: 'date' },
      { id: 'month', name: 'Ancien mois', type: 'date' },
    ],
    bundle: { year: '2026-01-01', month: '2026-10-01' },
  };
  const mapped = publicBundleGroupValues(entry, bundles);
  expect(
    buildGroupStructure([mapped], ['year', 'month'], bundles.properties)?.structure['2026/Octobre']
      .itemIds,
  ).toEqual(['published']);
});
