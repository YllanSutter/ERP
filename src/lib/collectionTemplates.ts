interface CollectionTemplateFields {
  displayFieldIds?: string[];
  prefillFieldIds?: string[];
  fieldIds?: string[];
}

interface TemplateProperty {
  id: string;
}

export function getTemplateDisplayFieldIds(
  template: CollectionTemplateFields | null | undefined,
  properties: TemplateProperty[]
): string[] {
  if (Array.isArray(template?.displayFieldIds)) return template.displayFieldIds;
  if (Array.isArray(template?.fieldIds) && template.fieldIds.length > 0) return template.fieldIds;
  return properties.map(property => property.id);
}

export function getTemplatePrefillFieldIds(template: CollectionTemplateFields | null | undefined): string[] {
  if (Array.isArray(template?.prefillFieldIds)) return template.prefillFieldIds;
  return Array.isArray(template?.fieldIds) ? template.fieldIds : [];
}
