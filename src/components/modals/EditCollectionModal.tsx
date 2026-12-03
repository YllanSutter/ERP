import React, { useState } from 'react';
import { FormField, FormCheckbox, FormHint, FormInput, FormNameInput, FormSelect, DeleteConfirmButton } from '@/components/ui/ModalWrapper';
import { Button } from '@/components/ui/button';
import { SettingsSheet, SettingsTabs, SettingsTabContent, SettingsFooter } from '@/components/ui/settings-panel';
import EditableProperty from '@/components/fields/EditableProperty';
import { toLocalDateInputValue, toTimeInputValue } from '@/lib/collectionTemplateDates';
import * as Icons from 'lucide-react';
import HistoryPanel from '@/components/history/HistoryPanel';
import ViewSettingsPanel from '@/components/views/ViewSettingsPanel';
import ViewTotalsSettings from '@/components/views/ViewTotalsSettings';
import GroupModal from '@/components/modals/GroupModal';
import FilterModal from '@/components/modals/FilterModal';
import FilterValueDisplay from '@/components/filters/FilterValueDisplay';
import DraggableList from '@/components/inputs/DraggableList';
import { IconButton } from '@/components/ui/icon-button';
import { COMPACT_OPERATOR_LABELS } from '@/components/modals/modalLib';
import { Filter, Layers, Sigma, Table, Eye } from 'lucide-react';
import type { ViewDefinition } from '@/lib/views';
import { getTemplateDisplayFieldIds, getTemplatePrefillFieldIds } from '@/lib/collectionTemplates';

interface EditCollectionModalProps {
  onClose: () => void;
  onSave: (collection: any) => void;
  onDelete: (collectionId: string) => void;
  collection: any;
  collections?: any[];
  views?: any[];
  activeViewId?: string | null;
  initialTab?: string;
  initialViewId?: string | null;
  initialViewSettingsSection?: string;
  onUpdateView?: (viewId: string, updates: Record<string, unknown>) => void;
  onUpdateCollectionVisibleFields?: (collectionId: string, visibleFieldIds: string[]) => void;
  onAddField?: (collectionId: string) => void;
  onEditField?: (collectionId: string, property: any) => void;
  renderPluginSettings?: (collection: any, onChange: (changes: any) => void) => React.ReactNode;
}

const EditCollectionModal: React.FC<EditCollectionModalProps> = ({ onClose, onSave, onDelete, collection, collections = [], views = [], activeViewId, initialTab = 'general', initialViewId, initialViewSettingsSection = 'display', onUpdateView, onUpdateCollectionVisibleFields, onAddField, onEditField, renderPluginSettings }) => {
  const [pluginChanges, setPluginChanges] = useState<Record<string, any>>({});
  const [name, setName] = useState(collection.name);
  const [icon, setIcon] = useState(collection.icon || 'Database');
  const [color, setColor] = useState(collection.color || '#8b5cf6');
  const [isPrimary, setIsPrimary] = useState(!!collection.isPrimary);
  const [defaultVisibleFieldIds, setDefaultVisibleFieldIds] = useState<string[]>(() => {
    const props = collection.properties || [];
    // An explicitly empty list means the collection has no default visible fields.
    // Only fall back to the first field for collections created before this setting existed.
    if (Array.isArray(collection.defaultVisibleFieldIds)) {
      return collection.defaultVisibleFieldIds;
    }
    return props[0] ? [props[0].id] : [];
  });
  const [collectionTemplates, setCollectionTemplates] = useState<any[]>(() =>
    Array.isArray(collection.collectionTemplates) ? collection.collectionTemplates : []
  );
  const [activeTemplateId, setActiveTemplateId] = useState(() => collection.collectionTemplates?.[0]?.id || '');
  const [activeTab, setActiveTab] = useState(initialTab);
  const [viewSettingsSection, setViewSettingsSection] = useState(initialViewSettingsSection);
  const [editingViewFilter, setEditingViewFilter] = useState<number | 'new' | null>(null);
  const [groupEditorOpen, setGroupEditorOpen] = useState(true);
  const [pinnedFilters, setPinnedFilters] = useState<any[]>(() => collection.pinnedFilters || []);
  const [selectedViewId, setSelectedViewId] = useState(() =>
    views.some((view) => view.id === initialViewId) ? initialViewId || '' :
      views.some((view) => view.id === activeViewId) ? activeViewId || '' : views[0]?.id || ''
  );
  const selectedView = views.find((view) => view.id === selectedViewId) as ViewDefinition | undefined;
  const viewFilters = Array.isArray(selectedView?.filters) ? selectedView.filters as any[] : [];
  const viewProperties = collection.properties || [];
  const viewFieldOrder = Array.isArray(selectedView?.fieldOrder) ? selectedView.fieldOrder : [];
  const orderedViewProperties = [
    ...viewFieldOrder.map((id: string) => viewProperties.find((property: any) => property.id === id)).filter(Boolean),
    ...viewProperties.filter((property: any) => !viewFieldOrder.includes(property.id)),
  ];
  const calendarCollectionIds = Array.isArray(selectedView?.calendarCollectionIds) ? selectedView.calendarCollectionIds : [collection.id];
  const calendarCollections = collections.filter((entry: any) => calendarCollectionIds.includes(entry.id));
  const updateCollectionVisibleFields = (collectionId: string, visibleFieldIds: string[]) => {
    onUpdateCollectionVisibleFields?.(collectionId, visibleFieldIds);
    if (collectionId === collection.id) setDefaultVisibleFieldIds(visibleFieldIds);
  };

  const handleSave = () => {
    onSave({ ...collection, ...pluginChanges, name, icon, color, isPrimary, defaultVisibleFieldIds, collectionTemplates, pinnedFilters });
  };

  const updateTemplate = (index: number, changes: Record<string, any>) => {
    setCollectionTemplates(previous => previous.map((template, templateIndex) =>
      templateIndex === index ? { ...template, ...changes } : template
    ));
  };

  const updateTemplateValue = (index: number, fieldId: string, value: any) => {
    setCollectionTemplates(previous => previous.map((template, templateIndex) => templateIndex === index
      ? { ...template, values: { ...(template.values || {}), [fieldId]: value } }
      : template
    ));
  };

  const updateTemplateDateParts = (index: number, fieldId: string, parts: Record<string, any>) => {
    setCollectionTemplates(previous => previous.map((template, templateIndex) => templateIndex === index
      ? { ...template, dateDefaults: { ...(template.dateDefaults || {}), [fieldId]: parts } }
      : template
    ));
  };

  const addTemplate = () => {
    const fieldIds = (collection.properties || []).map((property: any) => property.id);
    const template = {
      id: `collection_tpl_${Date.now()}`,
      name: '',
      fieldIds,
      displayFieldIds: fieldIds,
      prefillFieldIds: [],
      values: {},
    };
    setCollectionTemplates(previous => [...previous, template]);
    setActiveTemplateId(template.id);
  };

  const addField = () => {
    handleSave();
    onAddField?.(collection.id);
  };

  const editField = (property: any) => {
    handleSave();
    onEditField?.(collection.id, property);
  };

  return (
    <SettingsSheet open wide onOpenChange={open => { if (!open) onClose(); }}
      title="Modifier la collection" description={name || collection.name} icon={Icons.Database}>
      <SettingsTabs value={activeTab} onValueChange={setActiveTab} label="Paramètres de la collection" navigation="sidebar"
        items={[
          { id: 'general', label: 'Général', icon: Icons.Settings2 },
          { id: 'view', label: 'Vue', icon: Icons.Eye },
          { id: 'fields', label: 'Champs', icon: Icons.List },
          { id: 'templates', label: 'Templates', icon: Icons.Sparkles },
          ...(renderPluginSettings ? [{ id: 'plugins', label: 'Plugins', icon: Icons.Plug }] : []),
          { id: 'history', label: 'Historique', icon: Icons.History, bottom: true },
        ]}>
        <SettingsTabContent value="general" scrollable>
          <div className="space-y-5">
            <FormNameInput label="Nom" value={name} onChange={setName} icon={icon} onIconChange={setIcon}
              color={color} onColorChange={setColor} placeholder="Nom de la collection" />
            <div>
              <FormCheckbox label="Collection principale" checked={isPrimary} onChange={setIsPrimary} />
              <FormHint className="mt-1 ml-6">Utilisée en priorité pour les créations rapides, par exemple depuis le calendrier.</FormHint>
            </div>
          </div>
        </SettingsTabContent>
        <SettingsTabContent value="view" className="flex min-h-0 flex-col overflow-hidden">
            <div className="flex min-h-0 flex-1 flex-col space-y-4">
              {views.length > 0 ? (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
                  <div className="flex shrink-0 items-center gap-2 text-sm font-medium">
                    <Eye size={15} className="text-primary" aria-hidden="true" />
                    Vue
                  </div>
                  <FormSelect className="min-w-[14rem] flex-1" value={selectedViewId} onChange={(viewId) => {
                    setSelectedViewId(viewId);
                    setEditingViewFilter(null);
                    setGroupEditorOpen(true);
                    const nextView = views.find((view) => view.id === viewId);
                    if (!['table', 'kanban'].includes(nextView?.type)) setViewSettingsSection((section) => section === 'totals' ? 'display' : section);
                  }} options={views.map((view) => ({ value: view.id, label: view.name || 'Vue sans nom' }))} />
                </div>
              ) : (
                <div role="status" className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                  Cette collection n’a pas encore de vue enregistrée. Crée une vue depuis la barre des vues pour la régler ici.
                </div>
              )}
              {selectedView && (
                <SettingsTabs
                  value={viewSettingsSection}
                  onValueChange={(section) => {
                    setViewSettingsSection(section);
                    if (section !== 'filters') setEditingViewFilter(null);
                  }}
                  label="Paramètres de la vue"
                  items={[
                    { id: 'filters', label: 'Filtres', icon: Filter },
                    { id: 'groups', label: 'Groupage', icon: Layers },
                    ...(['table', 'kanban'].includes(selectedView.type) ? [{ id: 'totals', label: 'Totaux', icon: Sigma }] : []),
                    { id: 'display', label: 'Affichage', icon: Table },
                  ]}
                >
                  <SettingsTabContent value="filters" scrollable>
                    <div className="space-y-3">
                      <p className="text-xs text-muted-foreground">Filtres appliqués uniquement à « {selectedView.name || 'cette vue'} ».</p>
                      {viewFilters.length > 0 ? (
                        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                          {viewFilters.map((filter, index) => {
                            const sourceCollection = collections.find((entry: any) => entry.id === filter.sourceCollectionId) || collection;
                            const property = sourceCollection?.properties?.find((entry: any) => entry.id === filter.property);
                            return (
                              <div key={`${filter.property}-${index}`} className="flex min-w-0 flex-wrap items-center gap-2 px-3 py-2 text-xs">
                                <span className="min-w-0 truncate font-medium">{property?.name || 'Champ'}</span>
                                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase">{COMPACT_OPERATOR_LABELS[filter.operator] || filter.operator}</span>
                                {property && !['is_empty', 'is_not_empty'].includes(filter.operator) && (
                                  <div className="min-w-0 flex-1">
                                    <FilterValueDisplay filter={filter} property={property} collections={collections} currentCollection={collection} compact canEdit
                                      onUpdateValue={(value) => onUpdateView?.(selectedView.id, { filters: viewFilters.map((entry, i) => i === index ? { ...entry, value } : entry) })} />
                                  </div>
                                )}
                                <div className="ml-auto flex shrink-0 items-center gap-1">
                                  <IconButton label="Épingler ce filtre à la collection" className="h-7 w-7" onClick={() => {
                                    setPinnedFilters((previous) => [...previous, filter]);
                                    onUpdateView?.(selectedView.id, { filters: viewFilters.filter((_, i) => i !== index) });
                                  }}><Icons.Globe size={13} /></IconButton>
                                  <IconButton label="Modifier le filtre" className="h-7 w-7" onClick={() => setEditingViewFilter(index)}><Icons.Pencil size={13} /></IconButton>
                                  <IconButton label="Supprimer le filtre" className="h-7 w-7" onClick={() => onUpdateView?.(selectedView.id, { filters: viewFilters.filter((_, i) => i !== index) })}><Icons.X size={13} /></IconButton>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Aucun filtre pour cette vue.</div>
                      )}
                      <Button type="button" variant="outline" size="sm" onClick={() => setEditingViewFilter('new')}>
                        <Filter size={14} /> Ajouter un filtre
                      </Button>
                      {editingViewFilter !== null && (
                        <FilterModal
                          key={`${selectedView.id}:${editingViewFilter}`}
                          embedded
                          allowCollectionScope
                          properties={collection.properties || []}
                          collections={collections}
                          initialFilter={typeof editingViewFilter === 'number' ? viewFilters[editingViewFilter] : null}
                          onClose={() => setEditingViewFilter(null)}
                          onAdd={(property, operator, value, sourceCollectionId, filterMeta, collectionScope) => {
                            const updatedFilter = { property, operator, value, sourceCollectionId, ...(filterMeta || {}) };
                            if (collectionScope) {
                              setPinnedFilters((previous) => [...previous, updatedFilter]);
                              if (typeof editingViewFilter === 'number') {
                                onUpdateView?.(selectedView.id, { filters: viewFilters.filter((_, i) => i !== editingViewFilter) });
                              }
                            } else {
                              onUpdateView?.(selectedView.id, {
                                filters: typeof editingViewFilter === 'number'
                                  ? viewFilters.map((entry, i) => i === editingViewFilter ? updatedFilter : entry)
                                  : [...viewFilters, updatedFilter],
                              });
                            }
                            setEditingViewFilter(null);
                          }}
                        />
                      )}
                    </div>
                  </SettingsTabContent>
                  <SettingsTabContent value="groups" scrollable>
                    {groupEditorOpen ? (
                      <GroupModal
                        key={`${selectedView.id}:groups`}
                        embedded
                        properties={collection.properties || []}
                        collections={collections}
                        currentGroups={Array.isArray(selectedView.groups) ? selectedView.groups : []}
                        initialGroupTotalsByGroupId={selectedView.groupTotalsByGroupId || {}}
                        initialGroupDisplayModes={selectedView.groupDisplayModes || {}}
                        initialGroupDisplayColumnCounts={selectedView.groupDisplayColumnCounts || {}}
                        initialGroupTabStyleFieldIds={selectedView.groupTabStyleFieldIds || {}}
                        initialDefaultGroupDisplayMode={selectedView.groupDisplayMode || 'accordion'}
                        initialDefaultGroupDisplayColumnCount={selectedView.groupDisplayColumnCount || 3}
                        onClose={() => setGroupEditorOpen(false)}
                        onSave={(groups, groupTotalsByGroupId, groupDisplayModes, groupDisplayColumnCounts, groupTabStyleFieldIds) => {
                          onUpdateView?.(selectedView.id, {
                            groups,
                            groupTotalsByGroupId,
                            groupDisplayModes,
                            groupDisplayColumnCounts,
                            groupTabStyleFieldIds,
                            groupDisplayMode: groups[0] ? (groupDisplayModes[groups[0]] || 'accordion') : 'accordion',
                            groupDisplayColumnCount: groups[0] ? (groupDisplayColumnCounts[groups[0]] || 3) : 3,
                          });
                          setGroupEditorOpen(false);
                        }}
                      />
                    ) : (
                      <div className="space-y-3">
                        <p className="text-sm text-muted-foreground">
                          {Array.isArray(selectedView.groups) && selectedView.groups.length
                            ? `${selectedView.groups.length} niveau${selectedView.groups.length > 1 ? 'x' : ''} de groupage configuré${selectedView.groups.length > 1 ? 's' : ''}.`
                            : 'Aucun groupage configuré pour cette vue.'}
                        </p>
                        <Button type="button" variant="outline" onClick={() => setGroupEditorOpen(true)}><Layers size={14} /> Configurer le groupage</Button>
                      </div>
                    )}
                  </SettingsTabContent>
                  <SettingsTabContent value="display" scrollable>
                    <div className="space-y-5">
                      <ViewSettingsPanel view={selectedView} collection={collection} properties={viewProperties} collections={collections}
                        views={{ [collection.id]: views }} onUpdate={(updates) => onUpdateView?.(selectedView.id, updates)} />
                      {selectedView.type === 'calendar' && calendarCollections.length > 0 ? (
                        <FormField label="Champs visibles par collection" hint="Choisis les champs affichés dans les événements de chaque collection du calendrier.">
                          <div className="space-y-3">
                            {calendarCollections.map((calendarCollection: any) => {
                              const properties = calendarCollection.properties || [];
                              const visibleIds = Array.isArray(calendarCollection.defaultVisibleFieldIds)
                                ? calendarCollection.defaultVisibleFieldIds
                                : properties[0] ? [properties[0].id] : [];
                              return (
                                <section key={calendarCollection.id} className="rounded-lg border border-border p-3">
                                  <h4 className="mb-2 text-sm font-semibold">{calendarCollection.name}</h4>
                                  <div className="grid gap-1 sm:grid-cols-2">
                                    {properties.map((property: any) => {
                                      const visible = visibleIds.includes(property.id);
                                      return (
                                        <FormCheckbox key={property.id} label={property.name} checked={visible} onChange={(checked) => {
                                          const next = checked
                                            ? Array.from(new Set([...visibleIds, property.id]))
                                            : visibleIds.filter((id: string) => id !== property.id);
                                          updateCollectionVisibleFields(calendarCollection.id, next);
                                        }} />
                                      );
                                    })}
                                    {properties.length === 0 && <p className="text-xs text-muted-foreground">Aucun champ dans cette collection.</p>}
                                  </div>
                                </section>
                              );
                            })}
                          </div>
                        </FormField>
                      ) : (
                      <FormField label="Champs visibles" hint="Glisse les champs pour changer leur ordre. Décoche un champ pour le masquer dans cette vue.">
                        <DraggableList
                          items={orderedViewProperties}
                          getId={(property: any) => property.id}
                          onReorder={(next) => onUpdateView?.(selectedView.id, { fieldOrder: next.map((property: any) => property.id) })}
                          renderContainer={(children) => <div className="grid gap-1 rounded-lg border border-border p-2 sm:grid-cols-2">{children}</div>}
                          renderItem={(property: any) => {
                            const hiddenFields = Array.isArray(selectedView.hiddenFields) ? selectedView.hiddenFields : [];
                            const visible = !hiddenFields.includes(property.id);
                            return (
                              <div className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-muted/40">
                                <Icons.GripVertical size={13} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate">{property.name}</span>
                                <Button type="button" role="checkbox" aria-checked={visible} aria-label={`${visible ? 'Masquer' : 'Afficher'} ${property.name}`}
                                  variant="outline" size="sm" className={`size-4 shrink-0 rounded-[4px] border p-0 ${visible ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 text-transparent'}`}
                                  onClick={() => onUpdateView?.(selectedView.id, { hiddenFields: visible ? [...hiddenFields, property.id] : hiddenFields.filter((id: string) => id !== property.id) })}>
                                  {visible && <Icons.Check size={10} strokeWidth={3} />}
                                </Button>
                              </div>
                            );
                          }}
                        />
                      </FormField>
                      )}
                      <FormField label="Groupes de champs dans le nouvel élément" hint="Choisis si les groupes de champs s’affichent empilés ou sous forme d’onglets.">
                        <FormSelect value={String(selectedView.fieldGroupsLayout || 'stacked')} onChange={(layout) => onUpdateView?.(selectedView.id, { fieldGroupsLayout: layout })}
                          options={[{ value: 'stacked', label: 'Empilés' }, { value: 'tabs', label: 'Onglets' }]} />
                      </FormField>
                      {selectedView.type !== 'calendar' && (
                        <section className="space-y-3 rounded-lg border border-border p-3">
                          <div>
                            <h4 className="text-sm font-semibold">Groupes de champs</h4>
                            <p className="mt-1 text-xs text-muted-foreground">Organise les propriétés affichées dans le nouvel élément.</p>
                          </div>
                          {(Array.isArray(selectedView.fieldGroups) ? selectedView.fieldGroups : []).map((group: any, groupIndex: number) => {
                            const fieldGroups = Array.isArray(selectedView.fieldGroups) ? selectedView.fieldGroups : [];
                            const assignedFieldIds = new Set(fieldGroups.flatMap((entry: any) => entry.fieldIds || []));
                            const availableProperties = viewProperties.filter((property: any) =>
                              !assignedFieldIds.has(property.id) && property.type !== 'relation' && property.id !== viewProperties[0]?.id
                            );
                            const updateGroups = (nextGroups: any[]) => onUpdateView?.(selectedView.id, { fieldGroups: nextGroups });
                            return (
                              <div key={group.id} className="space-y-2 rounded-lg border border-border/70 bg-muted/15 p-2.5">
                                <div className="flex min-w-0 items-center gap-2">
                                  <FormInput aria-label={`Nom du groupe ${groupIndex + 1}`} value={group.label || ''} placeholder={`Groupe ${groupIndex + 1}`}
                                    onChange={(event) => updateGroups(fieldGroups.map((entry: any) => entry.id === group.id ? { ...entry, label: event.target.value } : entry))} />
                                  <IconButton label={`Supprimer le groupe ${group.label || groupIndex + 1}`} className="h-8 w-8 text-destructive"
                                    onClick={() => updateGroups(fieldGroups.filter((entry: any) => entry.id !== group.id))}><Icons.Trash2 size={14} /></IconButton>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {(group.fieldIds || []).map((fieldId: string) => {
                                    const property = viewProperties.find((entry: any) => entry.id === fieldId);
                                    return property ? (
                                      <span key={fieldId} className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs">
                                        <span className="truncate">{property.name}</span>
                                        <IconButton label={`Retirer ${property.name} du groupe`} className="h-5 w-5" onClick={() => updateGroups(fieldGroups.map((entry: any) => entry.id === group.id ? { ...entry, fieldIds: entry.fieldIds.filter((id: string) => id !== fieldId) } : entry))}>
                                          <Icons.X size={11} />
                                        </IconButton>
                                      </span>
                                    ) : null;
                                  })}
                                </div>
                                <FormSelect value="" onChange={(fieldId) => {
                                  if (!fieldId) return;
                                  updateGroups(fieldGroups.map((entry: any) => entry.id === group.id ? { ...entry, fieldIds: [...(entry.fieldIds || []), fieldId] } : entry));
                                }} options={[{ value: '', label: 'Ajouter un champ…' }, ...availableProperties.map((property: any) => ({ value: property.id, label: property.name }))]} />
                              </div>
                            );
                          })}
                          <Button type="button" variant="outline" size="sm" onClick={() => {
                            const fieldGroups = Array.isArray(selectedView.fieldGroups) ? selectedView.fieldGroups : [];
                            onUpdateView?.(selectedView.id, { fieldGroups: [...fieldGroups, { id: `group_${Date.now()}`, label: `Groupe ${fieldGroups.length + 1}`, fieldIds: [] }] });
                          }}><Icons.Plus size={14} /> Ajouter un groupe</Button>
                        </section>
                      )}
                    </div>
                  </SettingsTabContent>
                  {['table', 'kanban'].includes(selectedView.type) && <SettingsTabContent value="totals" scrollable>
                    <ViewTotalsSettings view={selectedView} properties={viewProperties} collections={collections} items={collection.items || []}
                      onUpdate={(updates) => onUpdateView?.(selectedView.id, updates)} />
                  </SettingsTabContent>}
                </SettingsTabs>
              )}
              {views.length > 0 && !selectedView && (
                <div role="status" className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                  Sélectionne une vue pour afficher ses paramètres.
                </div>
              )}
            </div>
        </SettingsTabContent>
        <SettingsTabContent value="fields" scrollable>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">Champs de la collection</h3>
              <p className="mt-1 text-xs text-muted-foreground">Ajoute ou configure les propriétés disponibles dans cette collection.</p>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={addField}>
              <Icons.Plus size={14} /> Ajouter un champ
            </Button>
          </div>
          <FormField label="Champs visibles par défaut" hint="Ces champs seront visibles lors de la création d'une nouvelle vue. Vous pouvez tout décocher pour n'en afficher aucun par défaut.">
            <div className="space-y-2 rounded-lg border border-border p-3">
              {(collection.properties || []).map((prop: any) => (
                <div key={prop.id} className="flex items-center gap-2">
                  <FormCheckbox className="min-w-0 flex-1"
                    label={prop.name}
                    checked={defaultVisibleFieldIds.includes(prop.id)}
                    onChange={checked => {
                      const next = checked ? Array.from(new Set([...defaultVisibleFieldIds, prop.id])) : defaultVisibleFieldIds.filter(id => id !== prop.id);
                      setDefaultVisibleFieldIds(next);
                    }} />
                  {onEditField && <IconButton label={`Modifier ${prop.name}`} onClick={() => editField(prop)}>
                    <Icons.Pencil size={14} />
                  </IconButton>}
                </div>
              ))}
              {(collection.properties || []).length === 0 && <div className="text-xs text-muted-foreground">Aucun champ.</div>}
            </div>
          </FormField>
        </SettingsTabContent>
        <SettingsTabContent value="templates" scrollable>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm text-muted-foreground">Choisis séparément les champs affichés dans la fiche et ceux que le template préremplit.</div>
              <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={addTemplate}>
                <Icons.Plus size={14} /> Ajouter
              </Button>
            </div>
            {collectionTemplates.length > 0 ? (
              <SettingsTabs value={activeTemplateId} onValueChange={setActiveTemplateId} label="Templates de collection" appearance="underline"
                items={collectionTemplates.map((template, index) => ({ id: template.id, label: template.name?.trim() || `Template ${index + 1}`, icon: Icons.Sparkles }))}>
                {collectionTemplates.map((template, index) => {
                  const displayFieldIds = getTemplateDisplayFieldIds(template, collection.properties || []);
                  const prefillFieldIds = getTemplatePrefillFieldIds(template);
                  const values = template.values && typeof template.values === 'object' ? template.values : {};
                  return <SettingsTabContent key={template.id || index} value={template.id} scrollable>
                    <section className="overflow-hidden rounded-xl border border-border">
                      <div className="flex items-center gap-2 border-b border-border p-3">
                        <FormInput aria-label={`Nom du template ${index + 1}`} value={template.name || ''} placeholder={`Template ${index + 1}`}
                          onChange={event => updateTemplate(index, { name: event.target.value })} />
                        <Button type="button" variant="ghost" size="sm" className="shrink-0 text-destructive" onClick={() => {
                          const next = collectionTemplates.filter((_, i) => i !== index);
                          setCollectionTemplates(next);
                          setActiveTemplateId(next[Math.max(0, index - 1)]?.id || '');
                        }}>Supprimer</Button>
                      </div>
                      <div className="max-h-[55vh] space-y-2 overflow-y-auto p-3">
                        {(collection.properties || []).map((prop: any) => {
                          const displayed = displayFieldIds.includes(prop.id);
                          const prefilled = prefillFieldIds.includes(prop.id);
                          const updateDisplayFields = (checked: boolean) => {
                            const next = checked ? Array.from(new Set([...displayFieldIds, prop.id])) : displayFieldIds.filter((id: string) => id !== prop.id);
                            updateTemplate(index, { displayFieldIds: next, fieldIds: next, prefillFieldIds });
                          };
                          const updatePrefillFields = (checked: boolean) => {
                            const next = checked ? Array.from(new Set([...prefillFieldIds, prop.id])) : prefillFieldIds.filter((id: string) => id !== prop.id);
                            updateTemplate(index, { prefillFieldIds: next });
                          };
                          const currentValue = values[prop.id] ?? (['multiselect', 'multi_select'].includes(prop.type) ? [] : prop.type === 'checkbox' || prop.type === 'boolean' ? false : '');
                          const savedDateParts = template.dateDefaults?.[prop.id];
                          const dateParts = savedDateParts || {
                            day: values[prop.id] === 'current_date' ? 'today' : values[prop.id] ? 'fixed' : 'none',
                            fixedDate: toLocalDateInputValue(values[prop.id]),
                            time: toTimeInputValue(values[prop.id]),
                            duration: values[`${prop.id}_duration`] !== undefined && values[`${prop.id}_duration`] !== ''
                              ? Number(values[`${prop.id}_duration`]) : null,
                          };
                          return <div key={prop.id} className="rounded-lg border border-border/70 p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                              <FormCheckbox label={<span className="flex items-center gap-2">{prop.name}<span className="text-[10px] text-muted-foreground">{prop.type === 'relation' ? 'Relation' : prop.type}</span></span>}
                                checked={displayed} onChange={updateDisplayFields} />
                              <FormCheckbox label="Préremplir ce champ" checked={prefilled} onChange={updatePrefillFields} />
                            </div>
                            {prefilled && prop.type === 'date' && <div className="ml-6 mt-3 space-y-3">
                              <p className="text-xs text-muted-foreground">Choisis les éléments que le template doit préremplir.</p>
                              <div className="grid gap-2 sm:grid-cols-3">
                                <FormCheckbox label="Jour" checked={dateParts.day !== 'none'} onChange={checked => updateTemplateDateParts(index, prop.id, {
                                  ...dateParts, day: checked ? (dateParts.day === 'none' ? 'today' : dateParts.day) : 'none',
                                })} />
                                <FormCheckbox label="Heure de départ" checked={Boolean(dateParts.time)} onChange={checked => updateTemplateDateParts(index, prop.id, {
                                  ...dateParts, time: checked ? (dateParts.time || '09:00') : '',
                                })} />
                                <FormCheckbox label="Durée" checked={dateParts.duration !== null && dateParts.duration !== undefined} onChange={checked => updateTemplateDateParts(index, prop.id, {
                                  ...dateParts, duration: checked ? (dateParts.duration ?? 1) : null,
                                })} />
                              </div>
                              {dateParts.day !== 'none' && <div className="flex flex-wrap items-center gap-2">
                                <Button type="button" size="sm" variant={dateParts.day === 'today' ? 'default' : 'outline'} onClick={() => updateTemplateDateParts(index, prop.id, { ...dateParts, day: 'today' })}>Aujourd'hui, à l'application</Button>
                                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <span>Jour fixe</span>
                                  <input type="date" value={dateParts.day === 'fixed' ? (dateParts.fixedDate || '') : ''}
                                    onChange={event => updateTemplateDateParts(index, prop.id, { ...dateParts, day: 'fixed', fixedDate: event.target.value })}
                                    className="rounded-md border border-border bg-background px-2 py-1.5 text-foreground" />
                                </label>
                              </div>}
                              {Boolean(dateParts.time) && <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                Heure de départ
                                <input type="time" value={dateParts.time} onChange={event => updateTemplateDateParts(index, prop.id, { ...dateParts, time: event.target.value })}
                                  className="rounded-md border border-border bg-background px-2 py-1.5 text-foreground" />
                              </label>}
                              {dateParts.duration !== null && dateParts.duration !== undefined && <label className="flex items-center gap-2 text-xs text-muted-foreground">
                                Durée
                                <select value={String(dateParts.duration)} onChange={event => updateTemplateDateParts(index, prop.id, { ...dateParts, duration: Number(event.target.value) })}
                                  className="max-h-40 overflow-y-auto rounded-md border border-border bg-background px-2 py-1.5 text-foreground">
                                  {Array.from({ length: 97 }, (_, valueIndex) => valueIndex / 4).map(duration => {
                                    const label = `${String(Math.floor(duration)).padStart(2, '0')}:${String((duration % 1) * 60).padStart(2, '0')}`;
                                    return <option key={duration} value={duration}>{label}</option>;
                                  })}
                                </select>
                              </label>}
                            </div>}
                            {prefilled && prop.type !== 'date' && <div className="ml-6 mt-2">
                              <EditableProperty property={prop} value={currentValue}
                                onChange={value => updateTemplateValue(index, prop.id, value)}
                                onRelationChange={(_property: any, updatedItem: any, value: any) => {
                                  updateTemplateValue(index, prop.id, value);
                                }}
                                collections={collections} collection={collection} currentItem={values} size="sm" forceRichEditor />
                            </div>}
                          </div>;
                        })}
                        {(collection.properties || []).length === 0 && <div className="text-xs text-muted-foreground">Ajoute d’abord des champs à cette collection.</div>}
                      </div>
                    </section>
                  </SettingsTabContent>;
                })}
              </SettingsTabs>
            ) : <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">Aucun template. Ajoute un template pour définir les champs affichés et leurs valeurs.</div>}
          </div>
        </SettingsTabContent>
        {renderPluginSettings && <SettingsTabContent value="plugins" scrollable>
          {renderPluginSettings({ ...collection, ...pluginChanges }, changes => setPluginChanges(previous => ({ ...previous, ...changes })))}
        </SettingsTabContent>}
        <SettingsTabContent value="history" scrollable className="p-0">
          <HistoryPanel collectionId={collection.id} title={`Historique · ${collection.name || 'Collection'}`} />
        </SettingsTabContent>
      </SettingsTabs>
      <SettingsFooter>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Annuler</Button>
        <DeleteConfirmButton onDelete={() => onDelete(collection.id)} title="Supprimer la collection" />
        <Button type="button" size="sm" onClick={handleSave}>Enregistrer</Button>
      </SettingsFooter>
    </SettingsSheet>
  );
};

export default EditCollectionModal;
