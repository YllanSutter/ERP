import { buildGroupStructure, formatDateByGranularity } from '@/lib/groupingUtils';
import { normalizeRelationIds } from '@/lib/utils/relationUtils';
import type { Collection, Item, Property } from '@/lib/types';

/**
 * Calcule les valeurs à pré-remplir lors de la création d'un item dans un groupe.
 *
 * - Relation directe (type 'relation') → pré-remplit avec l'ID de l'item lié
 * - Colonne liée → préfère la relation portée par les éléments du groupe actif
 * - Sans éléments du groupe → ne résout une relation liée que si ses valeurs désignent une cible unique
 * - Select / multi_select → pré-remplit avec la valeur de l'option
 * - Autres types → pré-remplit avec la valeur brute
 * - Déduplique : si le même champ apparaît à plusieurs niveaux, ne le définit qu'une fois
 */
export function buildGroupPrefill(
  groupPath: string,
  groups: string[],
  collectionProperties: Property[],
  collections: Collection[] = [],
  sourceItems?: Item[]
): Record<string, any> {
  const parts = groupPath.split('/');
  const result: Record<string, any> = {};
  const seenPropIds = new Set<string>();
  const linkedGroupConstraints = new Map<string, Array<{ property: Property; value: string }>>();
  const groupedStructure = sourceItems
    ? buildGroupStructure(sourceItems, groups, collectionProperties, collections)?.structure
    : undefined;
  const groupedPath = groupedStructure?.[groupPath];
  const groupItemIds = new Set<string>();
  const visitedGroupPaths = new Set<string>();
  const collectGroupItemIds = (path: string) => {
    const group = groupedStructure?.[path];
    if (!group || visitedGroupPaths.has(path)) return;
    visitedGroupPaths.add(path);
    group.itemIds.forEach((id) => groupItemIds.add(id));
    group.subGroups.forEach(collectGroupItemIds);
  };
  if (groupedPath) collectGroupItemIds(groupPath);
  const groupItems = sourceItems?.filter((item) => groupItemIds.has(item.id)) || [];

  for (let i = 0; i < groups.length && i < parts.length; i++) {
    const propId = groups[i];
    const rawValue = parts[i];
    if (!propId || !rawValue || rawValue === '(vide)') continue;
    if (seenPropIds.has(propId)) continue;

    const prop = collectionProperties.find((p: any) => p.id === propId);
    if (!prop) continue;

    // Les colonnes liées (ex: "bundle - mois") ne peuvent pas être définies directement
    // On les utilise pour retrouver la relation source si le groupe identifie un seul item lié.
    if (prop.isRelationLinkedColumn) {
      const relationId = prop.sourceRelationPropertyId;
      const relation = collectionProperties.find((field) => field.id === relationId);
      if (relationId && relation?.type === 'relation' && relation.relation?.targetCollectionId) {
        const constraints = linkedGroupConstraints.get(relationId) || [];
        constraints.push({ property: prop, value: rawValue });
        linkedGroupConstraints.set(relationId, constraints);
      }
      continue;
    }

    seenPropIds.add(propId);

    if (prop.type === 'relation') {
      const relationType = prop.relation?.type || 'many_to_many';
      const isMany = relationType === 'one_to_many' || relationType === 'many_to_many';
      result[propId] = isMany ? [rawValue] : rawValue;
    } else if ((prop.type as string) === 'multi_select' || prop.type === 'multiselect') {
      result[propId] = [rawValue];
    } else {
      result[propId] = rawValue;
    }
  }

  for (const [relationId, constraints] of linkedGroupConstraints) {
    if (result[relationId] !== undefined) continue;
    if (sourceItems && !groupedPath) continue;
    const relation = collectionProperties.find((property) => property.id === relationId);
    const target = collections.find(
      (collection) => collection.id === relation?.relation?.targetCollectionId,
    );
    if (!relation || !target) continue;

    const linkedValueMatches = (item: Item) =>
      constraints.every(({ property, value }) => {
        const linkedValue = item[property.sourceDisplayFieldId];
        if (linkedValue === null || linkedValue === undefined || linkedValue === '') return false;
        if (property.type === 'date' || property.dateGranularity) {
          return formatDateByGranularity(linkedValue, property.dateGranularity) === value;
        }
        if (property.type === 'multiselect' || (property.type as string) === 'multi_select') {
          return (Array.isArray(linkedValue) ? linkedValue : [linkedValue])
            .some((entry) => String(entry) === value);
        }
        return String(property.type === 'checkbox' ? Boolean(linkedValue) : linkedValue) === value;
      });
    const activeRelationIds = new Set(
      groupItems.flatMap((item) =>
        normalizeRelationIds(item[relationId]).map((value: any) =>
          typeof value === 'object' && value !== null ? value.id : value,
        ).filter((value): value is string => typeof value === 'string'),
      ),
    );
    const matches = target.items.filter((item) =>
      (groupedPath ? activeRelationIds.has(item.id) : true) && linkedValueMatches(item),
    );
    if (matches.length !== 1) continue;

    const relationType = relation.relation?.type || 'many_to_many';
    const isMany = relationType === 'one_to_many' || relationType === 'many_to_many';
    result[relationId] = isMany ? [matches[0].id] : matches[0].id;
  }

  return result;
}
