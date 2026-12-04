import { steamExchanges } from '@/lib/plugins/steam/exchanges';
import { Item, Property, Collection } from './types';
import { normalizeRelationIds } from '@/lib/utils/relationUtils';
import { MONTH_NAMES } from '@/lib/utils/dateUtils';

/**
 * Structure de données pour les items groupés
 */
export interface GroupedItems {
  [groupPath: string]: {
    itemIds: string[];
    subGroups: string[];
  };
}

export interface GroupStructure {
  structure: GroupedItems;
  rootGroups: string[];
}

/**
 * Construire la structure de groupage à partir des items
 */
export function buildGroupStructure(
  items: Item[],
  groups: string[],
  properties: Property[],
  collections: Collection[] = []
): GroupStructure | null {
  if (!groups || groups.length === 0) return null;

  const structure: GroupedItems = {};
  const rootGroups = new Set<string>();

  const games = collections.find((collection) => collection.plugins?.steam?.role === 'games');
  const exchanges = steamExchanges(games);
  type GroupPathState = { path: string; relationSelections: Record<string, string> };

  // Pour chaque item, construire son chemin de groupe
  items.forEach(item => {
    let currentPaths: GroupPathState[] = [{ path: '', relationSelections: {} }];
    const groupItem = exchanges.root(item);

    for (let depth = 0; depth < groups.length; depth++) {
      const groupId = groups[depth];
      const prop = properties.find((p: any) => p.id === groupId);
      if (!prop) continue;

      const linkedProp: any = prop as any;
      const isRelationLinkedColumn = linkedProp?.isRelationLinkedColumn
        && linkedProp?.sourceRelationPropertyId
        && linkedProp?.sourceDisplayFieldId;

      const nextPaths: GroupPathState[] = [];
      const nextPathKeys = new Set<string>();

      for (const parentPath of currentPaths) {
        const relationPropertyId = isRelationLinkedColumn ? linkedProp.sourceRelationPropertyId : null;
        const selectedRelationId = relationPropertyId
          ? parentPath.relationSelections[relationPropertyId]
          : undefined;
        let valueOptions: Array<{ value: any; relationId?: string }>;

        if (!isRelationLinkedColumn) {
          valueOptions = [{ value: groupItem[groupId] }];
        } else {
          const relatedIds = normalizeRelationIds(groupItem[relationPropertyId!]);
          const sourceRelationProp: any = properties.find((p: any) => p.id === relationPropertyId);
          const targetCollection = collections.find((c: any) => c.id === linkedProp.sourceTargetCollectionId)
            || collections.find((c: any) => c.id === sourceRelationProp?.relation?.targetCollectionId);
          const targetItems = targetCollection?.items || [];
          const candidateIds = selectedRelationId ? [selectedRelationId] : relatedIds;
          const relatedItems = candidateIds
            .map((id: string) => ({ id, item: (targetItems as any[]).find((targetItem: any) => targetItem.id === id) }))
            .filter(({ item }) => Boolean(item));

          if (linkedProp.type === 'checkbox') {
            const values = relatedItems
              .map(({ item }) => item[linkedProp.sourceDisplayFieldId])
              .filter((value: any) => value !== undefined && value !== null && value !== '');
            valueOptions = [{ value: values.some(Boolean) }];
          } else if (linkedProp.type === 'multiselect' || linkedProp.type === 'multi_select') {
            valueOptions = relatedItems.flatMap(({ id, item }) => {
              const value = item[linkedProp.sourceDisplayFieldId];
              const values = Array.isArray(value) ? value : value == null ? [] : [value];
              return values.length
                ? values.map((entry: any) => ({ value: entry, relationId: id }))
                : [{ value: null, relationId: id }];
            });
          } else {
            valueOptions = relatedItems
              .map(({ id, item }) => ({ value: item[linkedProp.sourceDisplayFieldId], relationId: id }))
              .filter(({ value }) => value !== undefined && value !== null && value !== '');
          }

          if (!valueOptions.length) {
            valueOptions = [{ value: null, relationId: selectedRelationId }];
          }
        }

        for (const valueOption of valueOptions) {
          let groupValues: string[];
          const isMultiValue = (prop.type === 'multiselect' || (prop.type as string) === 'multi_select')
            || (isRelationLinkedColumn && (linkedProp.type === 'multiselect' || linkedProp.type === 'multi_select'));
          const rawValues = isMultiValue && Array.isArray(valueOption.value)
            ? valueOption.value
            : [valueOption.value];

          if (prop.type === 'date' || (prop as any).dateGranularity) {
            groupValues = Array.from(new Set(rawValues.map((value) => formatDateByGranularity(value, (prop as any).dateGranularity))));
          } else if (rawValues.every((value) => value === null || value === undefined || value === '')) {
            groupValues = ['(vide)'];
          } else if (isMultiValue) {
            groupValues = Array.from(new Set(rawValues.map((value: any) => String(value))));
          } else {
            groupValues = [String(rawValues[0])];
          }

          for (const groupValue of groupValues) {
            const currentPath = parentPath.path ? `${parentPath.path}/${groupValue}` : groupValue;

            if (!structure[currentPath]) {
              structure[currentPath] = { itemIds: [], subGroups: [] };
            }

            if (depth === groups.length - 1 && !structure[currentPath].itemIds.includes(item.id)) {
              structure[currentPath].itemIds.push(item.id);
            }

            if (parentPath.path && !structure[parentPath.path].subGroups.includes(currentPath)) {
              structure[parentPath.path].subGroups.push(currentPath);
            } else if (!parentPath.path) {
              rootGroups.add(currentPath.split('/')[0]);
            }

            const relationSelections = { ...parentPath.relationSelections };
            if (relationPropertyId && valueOption.relationId) {
              relationSelections[relationPropertyId] = valueOption.relationId;
            }
            const nextPath: GroupPathState = { path: currentPath, relationSelections };
            const nextPathKey = JSON.stringify(nextPath);
            if (!nextPathKeys.has(nextPathKey)) {
              nextPathKeys.add(nextPathKey);
              nextPaths.push(nextPath);
            }
          }
        }
      }

      currentPaths = nextPaths;
    }
  });

  const extractGroupValueFromPath = (path: string) => path.split('/').pop() || path;

  const sortGroupPathsForProperty = (paths: string[], property?: Property) => {
    const granularity = (property as any)?.dateGranularity;

    if (property?.type === 'date' && granularity === 'month') {
      return [...paths].sort((a, b) => {
        const aVal = extractGroupValueFromPath(a);
        const bVal = extractGroupValueFromPath(b);
        if (aVal === '(vide)') return -1;
        if (bVal === '(vide)') return 1;
        return MONTH_NAMES.indexOf(aVal) - MONTH_NAMES.indexOf(bVal);
      });
    }

    if (property?.type === 'date' && granularity === 'month-year') {
      return [...paths].sort((a, b) => {
        const aVal = extractGroupValueFromPath(a);
        const bVal = extractGroupValueFromPath(b);
        if (aVal === '(vide)') return -1;
        if (bVal === '(vide)') return 1;
        const parseMonthYear = (s: string) => {
          const parts = s.split(' ');
          return (parseInt(parts[1] || '0') * 12) + MONTH_NAMES.indexOf(parts[0]);
        };
        return parseMonthYear(aVal) - parseMonthYear(bVal);
      });
    }

    if (!property || (property.type !== 'select' && property.type !== 'multiselect' && (property.type as string) !== 'multi_select')) {
      return [...paths].sort((a, b) => String(extractGroupValueFromPath(a)).localeCompare(String(extractGroupValueFromPath(b)), 'fr', { numeric: true }));
    }

    const options = Array.isArray((property as any).options) ? (property as any).options : [];
    const optionOrder = new Map<string, number>();
    options.forEach((opt: any, idx: number) => {
      const val = typeof opt === 'string' ? opt : opt?.value;
      if (val !== undefined && val !== null) optionOrder.set(String(val), idx);
    });

    return [...paths].sort((a, b) => {
      const aValue = String(extractGroupValueFromPath(a));
      const bValue = String(extractGroupValueFromPath(b));

      const aIsEmpty = aValue === '(vide)';
      const bIsEmpty = bValue === '(vide)';
      if (aIsEmpty && !bIsEmpty) return -1;
      if (!aIsEmpty && bIsEmpty) return 1;

      const aIndex = optionOrder.get(aValue);
      const bIndex = optionOrder.get(bValue);
      const aKnown = typeof aIndex === 'number';
      const bKnown = typeof bIndex === 'number';

      if (aKnown && bKnown) return (aIndex as number) - (bIndex as number);
      if (aKnown) return -1;
      if (bKnown) return 1;

      return aValue.localeCompare(bValue, 'fr', { numeric: true });
    });
  };

  const sortedRootGroups = sortGroupPathsForProperty(
    Array.from(rootGroups),
    properties.find((p: any) => p.id === groups[0])
  );

  Object.keys(structure).forEach((path) => {
    const depth = path.split('/').length - 1;
    const nextGroupId = groups[depth + 1];
    if (!nextGroupId) return;
    const nextProp = properties.find((p: any) => p.id === nextGroupId);
    structure[path].subGroups = sortGroupPathsForProperty(structure[path].subGroups || [], nextProp);
  });

  return { structure, rootGroups: sortedRootGroups };
}

/**
 * Formater une valeur de date selon la granularité
 */
export function formatDateByGranularity(dateString: string, granularity?: string): string {
  if (!dateString) return '(vide)';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return String(dateString);

    if (granularity === 'year') {
      return date.getFullYear().toString();
    } else if (granularity === 'month') {
      return MONTH_NAMES[date.getMonth()];
    } else if (granularity === 'month-year') {
      return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
    } else {
      return date.toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });
    }
  } catch (e) {
    return String(dateString);
  }
}

/**
 * Obtenir le libellé d'une valeur pour affichage
 */
export function getGroupLabel(
  property: Property,
  value: any,
  collections: Collection[]
): string {
  if (!value && value !== 0 && value !== false) return '(vide)';

  if (property.type === 'select' || property.type === 'multiselect' || (property.type as string) === 'multi_select') {
    const options = Array.isArray((property as any).options) ? (property as any).options : [];
    const values = Array.isArray(value) ? value : [value];

    const labels = values.map((rawVal) => {
      const strVal = String(rawVal);
      const matched = options.find((opt: any) => {
        if (typeof opt === 'string') return opt === strVal;
        return String(opt?.value) === strVal;
      });

      if (!matched) return strVal;
      if (typeof matched === 'string') return matched;
      return matched.label || matched.value || strVal;
    });

    return labels.join(', ');
  }
  
  if (property.type === 'date' || (property as any).dateGranularity) {
    return formatDateByGranularity(value, (property as any).dateGranularity);
  }
  
  if (property.type === 'relation') {
    const targetCollection = collections.find(
      (c: any) => c.id === property.relation?.targetCollectionId
    );
    if (!targetCollection) return String(value);
    
    const nameField = targetCollection.properties.find(
      (p: any) => p.id === 'name' || p.name === 'Nom'
    );
    
    if (Array.isArray(value)) {
      return value.map(id => {
        const item = targetCollection.items.find((i: any) => i.id === id);
        return item ? (item[nameField?.id || 'name'] || item.name || id) : id;
      }).join(', ');
    } else {
      const item = targetCollection.items.find((i: any) => i.id === value);
      return item ? (item[nameField?.id || 'name'] || item.name || value) : String(value);
    }
  }
  
  return String(value);
}

export function resolveGroupVisualStyle(
  property: Property,
  value: any,
  collections: Collection[],
  overrideStyleFieldId?: string
): { color?: string; icon?: string } | null {
  if (!property) return null;
  if (value === null || value === undefined || value === '' || value === '(vide)') return null;

  // IMPORTANT: aucun style n'est appliqué si aucun champ modèle n'est explicitement configuré
  if (!overrideStyleFieldId) return null;

  const resolveSelectOptionStyle = (
    prop: any,
    raw: any
  ): { color?: string; icon?: string } | null => {
    if (!prop || (prop.type !== 'select' && prop.type !== 'multiselect' && (prop.type as string) !== 'multi_select')) return null;
    const options = Array.isArray(prop.options) ? prop.options : [];
    const rawValues = Array.isArray(raw) ? raw : [raw];
    const firstValue = rawValues.find((v: any) => v !== null && v !== undefined && v !== '');
    if (firstValue === undefined) return null;

    const strVal = String(firstValue);
    const matched = options.find((opt: any) => {
      if (typeof opt === 'string') return opt === strVal;
      return String(opt?.value) === strVal;
    });

    if (!matched || typeof matched === 'string') return null;
    return {
      color: matched.color || undefined,
      icon: matched.icon || undefined,
    };
  };

  if (property.type === 'select' || property.type === 'multiselect' || (property.type as string) === 'multi_select') {
    return resolveSelectOptionStyle(property as any, value);
  }

  if (property.type !== 'relation') return null;

  const relation: any = (property as any).relation || {};
  const targetCollection = collections.find(
    (c: any) => c.id === relation.targetCollectionId
  );
  if (!targetCollection) return null;

  const relationIds = Array.isArray(value) ? value : [value];
  const firstRelationId = relationIds.find((id: any) => id !== null && id !== undefined && id !== '' && id !== '(vide)');
  if (!firstRelationId) return null;

  const targetItem = (targetCollection.items || []).find((it: any) => String(it.id) === String(firstRelationId));
  if (!targetItem) return null;

  const styleFieldId = overrideStyleFieldId;
  if (!styleFieldId) return null;

  const styleProp = (targetCollection.properties || []).find((p: any) => p.id === styleFieldId);
  if (!styleProp) return null;

  return resolveSelectOptionStyle(styleProp, targetItem[styleFieldId]);
}

/**
 * Compter récursivement tous les items dans un groupe et ses sous-groupes
 */
export function countItemsInGroup(
  groupPath: string,
  structure: GroupedItems
): number {
  const data = structure[groupPath];
  if (!data) return 0;
  
  return data.itemIds.length + 
    data.subGroups.reduce((sum, subPath) => sum + countItemsInGroup(subPath, structure), 0);
}
