import ItemSearchResults from '@/components/menus/ItemSearchResults';
import { CommandDialog, CommandInput, CommandList, CommandEmpty } from '@/components/ui/command';
import ViewTotalsSettings from './ViewTotalsSettings';
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { FieldGroup, FieldGroupsLayout } from '@/lib/types';
import {
  Plus,
  Filter,
  Layers,
  Table,
  Layout,
  Columns,
  LayoutGrid,
  X,
  Settings,
  Calendar as CalendarIcon,
} from 'lucide-react';
import * as Icons from 'lucide-react';
import { cn } from '@/lib/utils';
import { getViewRegistrations } from '@/lib/views';
import { SettingsSheet, SettingsTabs, SettingsTabContent } from '@/components/ui/settings-panel';
import ViewSettingsPanel from '@/components/views/ViewSettingsPanel';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import ShinyButton from '@/components/ui/ShinyButton';
import { ToolbarButton } from '@/components/ui/toolbar-button';
import { IconButton } from '@/components/ui/icon-button';
import { SettingsField } from '@/components/ui/settings-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import DraggableList from '@/components/inputs/DraggableList';
import { COMPACT_OPERATOR_LABELS, getOrderedProperties } from '@/components/modals/modalLib';
import FilterValueDisplay from '@/components/filters/FilterValueDisplay';
import { useCanEdit } from '@/lib/hooks/useCanEdit';
import { useAuth } from '@/auth/AuthProvider';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu';

const ROW_SELECTION_FIELD_ID = '__rowSelection';

interface ViewToolbarProps {
  currentCollection: any;
  currentViews: any[];
  currentViewConfig: any;
  activeView: string | null;
  orderedProperties: any[];
  collections: any[];
  allViews?: Record<string, any[]>;
  showViewSettings: boolean;
  viewSettingsSection?: 'filters' | 'groups';
  filterEditor?: React.ReactNode;
  groupEditor?: React.ReactNode;
  relationFilter: { collectionId: string | null; ids: string[] };
  activeCollection: string | null;
  favorites: { views: string[]; items: string[] };
  onSetActiveView: (viewId: string) => void;
  onDeleteView: (viewId: string) => void;
  onShowNewViewModal: () => void;
  onShowFilterModal: () => void;
  onShowGroupModal: () => void;
  onShowNewPropertyModal: () => void;
  onShowNewItemModal: (prefill?: Record<string, any>) => void;
  onQuickCreateItem: (prefill?: Record<string, any>) => void;
  onSetShowViewSettings: (show: boolean) => void;
  onToggleFieldVisibility: (fieldId: string) => void;
  onUpdateViewFieldOrder: (nextOrder: string[]) => void;
  onSetTotalField: (fieldId: string, totalType: string | null) => void;
  onEditProperty: (property: any) => void;
  onEditFilter: (index: number) => void;
  onUpdateFilterValue: (index: number, value: any) => void;
  onPinFilter: (index: number) => void;
  onRemoveFilter: (index: number) => void;
  onClearRelationFilter: () => void;
  onToggleFavoriteView: (viewId: string) => void;
  onManageViewVisibility: (viewId: string) => void;
  onEditView: (viewId: string) => void;
  onUpdateCollectionVisibleFields: (collectionId: string, visibleFieldIds: string[]) => void;
  onOpenCollectionSettings: (collectionId: string) => void;
  onDuplicateView: (viewId: string) => void;
  onOpenItemFromSearch: (collection: any, item: any) => void;
  /** Met à jour les groupes de champs de la vue courante */
  onUpdateFieldGroups: (groups: FieldGroup[]) => void;
  onUpdateFieldGroupsLayout: (layout: FieldGroupsLayout) => void;
  onUpdateViewConfig: (updates: Record<string, unknown>) => void;
}

const ViewToolbar: React.FC<ViewToolbarProps> = ({
  currentCollection,
  currentViews,
  currentViewConfig,
  activeView,
  orderedProperties,
  collections,
  allViews,
  showViewSettings,
  viewSettingsSection,
  filterEditor,
  groupEditor,
  relationFilter,
  activeCollection,
  favorites,
  onSetActiveView,
  onDeleteView,
  onShowNewViewModal,
  onShowFilterModal,
  onShowGroupModal,
  onShowNewPropertyModal,
  onShowNewItemModal,
  onSetShowViewSettings,
  onToggleFieldVisibility,
  onUpdateViewFieldOrder,
  onSetTotalField,
  onEditProperty,
  onEditFilter,
  onUpdateFilterValue,
  onRemoveFilter,
  onPinFilter,
  onClearRelationFilter,
  onToggleFavoriteView,
  onManageViewVisibility,
  onEditView,
  onUpdateCollectionVisibleFields,
  onDuplicateView,
  onOpenItemFromSearch,
  onUpdateFieldGroups,
  onUpdateFieldGroupsLayout,
  onUpdateViewConfig,
  onOpenCollectionSettings,
}) => {
  const isLayout = currentViewConfig?.type === 'layout';
  const [settingsTab, setSettingsTab] = useState('settings');
  const activeSettingsTab = viewSettingsSection ?? settingsTab;
  const openSettingsTab = (tab: string) => {
    setSettingsTab(tab);
    if (tab === 'groups') onShowGroupModal();
    else onSetShowViewSettings(true);
  };
  
  // Hook de permission
  const canEdit = useCanEdit(activeCollection);
  const { isAdmin, isEditor, permissions } = useAuth();
  const canViewFieldFn = (fieldId: string, collectionId?: string | null) => {
    const targetCollectionId = collectionId ?? activeCollection;
    if (isAdmin || isEditor) return true;
    const perms = permissions || [];
    if (fieldId) {
      const fieldPerm = perms.find(
        (p: any) =>
          (p.field_id || null) === fieldId &&
          (p.collection_id || null) === targetCollectionId &&
          (p.item_id || null) === null
      );
      if (fieldPerm) return Boolean(fieldPerm.can_read);
    }
    if (targetCollectionId) {
      const collectionPerm = perms.find(
        (p: any) =>
          (p.collection_id || null) === targetCollectionId &&
          (p.item_id || null) === null &&
          (p.field_id || null) === null
      );
      if (collectionPerm) return Boolean(collectionPerm.can_read);
    }
    const globalPerm = perms.find(
      (p: any) =>
        (p.collection_id || null) === null &&
        (p.item_id || null) === null &&
        (p.field_id || null) === null
    );
    if (globalPerm) return Boolean(globalPerm.can_read);
    return false;
  };
  
  // Filtrer les propriétés que l'utilisateur peut voir
  const viewableProperties = orderedProperties.filter(prop => canViewFieldFn(prop.id));
  const tableSystemOptions = useMemo(() => {
    if (currentViewConfig?.type !== 'table') return [];
    return [{ id: ROW_SELECTION_FIELD_ID, name: 'Cases de sélection' }];
  }, [currentViewConfig?.type]);
  const viewableSettingsItems = useMemo(
    () => [...tableSystemOptions, ...viewableProperties],
    [tableSystemOptions, viewableProperties]
  );
  const getFilterSource = (filter: any) => {
    const sourceCollection =
      (filter?.sourceCollectionId
        ? collections.find((c: any) => c.id === filter.sourceCollectionId)
        : null) ||
      collections.find((c: any) => c.properties?.some((p: any) => p.id === filter.property)) ||
      currentCollection;
    const sourceProp = getOrderedProperties(sourceCollection, null, collections).find((p: any) => p.id === filter.property);
    return { sourceCollection, sourceProp };
  };
  const calendarCollectionIds = Array.isArray(currentViewConfig?.calendarCollectionIds)
    ? currentViewConfig.calendarCollectionIds
    : currentCollection
    ? [currentCollection.id]
    : [];
  const calendarCollections = collections.filter((c: any) => calendarCollectionIds.includes(c.id));
  // Sécurise l'accès à l'icône de la collection
  let IconComponent = Icons.Folder;
  if (currentCollection && typeof currentCollection.icon === 'string' && (Icons as any)[currentCollection.icon]) {
    IconComponent = (Icons as any)[currentCollection.icon];
  }

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [openViewsMenu, setOpenViewsMenu] = useState<string | null>(null);
  React.useEffect(() => {
    if (!openViewsMenu) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      const menuRoot = target instanceof Element ? target.closest('[data-view-menu-root]') as HTMLElement | null : null;
      if (menuRoot?.dataset.viewMenuRoot !== openViewsMenu) setOpenViewsMenu(null);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [openViewsMenu]);
  // État pour la gestion des groupes de champs dans le panneau Paramètres
  const [newGroupLabel, setNewGroupLabel] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupLabel, setEditingGroupLabel] = useState('');
  const [groupFieldPickerOpen, setGroupFieldPickerOpen] = useState<string | null>(null);

  const viewIcons: Record<string, typeof Table> = {
    table: Table,
    cards: LayoutGrid,
    steamcards: LayoutGrid,
    kanban: Columns,
    calendar: CalendarIcon,
    layout: Layers,
  } as const;
  const viewTypeMeta = getViewRegistrations().map((registration) => ({
    ...registration,
    icon: viewIcons[registration.type] || LayoutGrid,
  }));

  const viewsByType = useMemo(() => {
    const grouped = new Map<string, any[]>();
    currentViews.forEach((view: any) => {
      const key = view?.type || 'table';
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(view);
    });
    return grouped;
  }, [currentViews]);

  return (
    <motion.div
      initial={{ y: -10, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.15 }}
      className={cn('relative z-10 min-w-0 border-b', isLayout ? 'border-border bg-card px-4 py-2.5' : 'border-black/5 px-2 py-3 dark:border-white/5 sm:px-4 sm:py-4 lg:px-6')}
    >

      <div className="flex min-w-0 items-center gap-2 flex-wrap">
        <div role="group" aria-label="Réglages et filtres" className="flex shrink-0 items-center gap-0.5 rounded-lg border border-black/10 bg-black/[0.02] p-1 dark:border-white/10 dark:bg-white/[0.03]">
        <ToolbarButton
          type="button"
          onClick={() => openSettingsTab('settings')}
          active={showViewSettings || Boolean(viewSettingsSection)}
          size="icon"
          title="Paramètres de la vue"
          aria-label="Paramètres de la vue"
          disabled={!currentViewConfig}
        >
          <Settings size={14} />
        </ToolbarButton>
        <ToolbarButton
          type="button"
          size="sm"
          onClick={() => openSettingsTab('filters')}
          active={(showViewSettings || Boolean(viewSettingsSection)) && activeSettingsTab === 'filters'}
          title="Filtres"
          aria-label="Filtres"
          disabled={!currentViewConfig}
        >
          <Filter size={14} />
          <span>Filtres</span>
        </ToolbarButton>
        </div>
          {relationFilter.collectionId === activeCollection && relationFilter.ids.length > 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2 px-3 py-1.5 bg-brand-500/20 text-neutral-700 dark:text-white rounded-lg text-sm border border-brand-500/30"
            >
              <span>Filtre relation : {relationFilter.ids.length} élément(s)</span>
              <IconButton onClick={onClearRelationFilter} label="Retirer le filtre relation" className="h-6 w-6 rounded p-0.5 hover:bg-brand-500/30">
                <X size={14} />
              </IconButton>
            </motion.div>
          )}

        <div role="group" aria-label="Choisir une vue" className="inline-flex min-w-0 max-w-full shrink flex-wrap rounded-full border border-black/10 bg-white/5 p-1 dark:border-white/10">
          {viewTypeMeta
            .filter((meta) => (viewsByType.get(meta.type) || []).length > 0)
            .map((meta) => {
              const Icon = meta.icon;
              const typeViews = viewsByType.get(meta.type) || [];
              const isActiveType = typeViews.some((v: any) => v.id === activeView);
              const activeTypeView = typeViews.find((view: any) => view.id === activeView) || typeViews[0];
              const displayedLabel = isActiveType && typeViews.length > 1
                ? activeTypeView?.name || meta.label
                : meta.label;
              return (
                <div key={meta.type} data-view-menu-root={meta.type} className="relative group">
                  <ToolbarButton
                    type="button"
                    onClick={() => {
                      if (typeViews.length > 1) {
                        setOpenViewsMenu((open) => open === meta.type ? null : meta.type);
                        return;
                      }
                      if (activeTypeView?.id) onSetActiveView(activeTypeView.id);
                    }}
                    active={isActiveType}
                    aria-pressed={isActiveType}
                    title={isActiveType ? `${meta.label} · ${activeTypeView?.name || ''}` : meta.label}
                    aria-label={`${meta.label} : ${activeTypeView?.name || ''}`}
                    aria-expanded={typeViews.length > 1 ? openViewsMenu === meta.type : undefined}
                    aria-controls={typeViews.length > 1 ? `views-${meta.type}` : undefined}
                    className="h-auto max-w-48 rounded-full px-3 py-1"
                  >
                    <Icon size={12} />
                    <span className="truncate">{displayedLabel}</span>
                    {typeViews.length > 1 && <Icons.ChevronDown size={12} className="shrink-0 opacity-60" />}
                  </ToolbarButton>
                  <div id={`views-${meta.type}`} className={cn(
                    'absolute left-0 top-full z-20 min-w-[220px] max-w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-black/10 bg-background p-2 shadow-xl backdrop-blur transition-opacity dark:border-white/10 dark:bg-neutral-950/95',
                    openViewsMenu === meta.type
                      ? 'pointer-events-auto opacity-100'
                      : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100'
                  )}>
                    {/* <div className="text-[11px] uppercase tracking-wide text-neutral-500 mb-1 px-2">
                      {meta.label}
                    </div> */}
                    <div className="space-y-1">
                      {typeViews.map((view: any) => {
                        const isActive = view.id === activeView;
                        const isFavorite = favorites.views.includes(view.id);
                        return (
                          <ContextMenu key={view.id}>
                            <ContextMenuTrigger asChild>
                              <Button
                                type="button"
                                onClick={() => {
                                  onSetActiveView(view.id);
                                  setOpenViewsMenu(null);
                                }}
                                variant={isActive ? 'secondary' : 'ghost'}
                                size="sm"
                                title={view.name}
                                className={cn(
                                  'h-auto w-full min-w-0 justify-start px-2 py-1 text-left text-xs transition-all',
                                  isActive
                                    ? 'bg-brand-500/20 text-neutral-600 dark:text-brand-100 border border-brand-400/30'
                                    : 'dark:text-neutral-300 text-neutral-700 hover:bg-white/10 dark:hover:bg-black/10'
                                )}
                              >
                                <span className="flex min-w-0 items-center gap-1.5">
                                  {isActive && <Icons.Check size={12} className="shrink-0 text-brand-500" aria-hidden="true" />}
                                  <span className="truncate">{isFavorite && <span className="text-brand-500">★ </span>}{view.name}</span>
                                </span>
                              </Button>
                            </ContextMenuTrigger>
                            <ContextMenuContent className="min-w-[200px]">
                              <ContextMenuItem onSelect={() => onEditView(view.id)} className="gap-2">
                                <Settings size={14} className="text-brand-400" />
                                <span>Modifier…</span>
                              </ContextMenuItem>
                              <ContextMenuItem onSelect={() => onManageViewVisibility(view.id)} className="gap-2">
                                <Icons.Eye size={14} className="text-brand-400" />
                                <span>Visibilité…</span>
                              </ContextMenuItem>
                              <ContextMenuItem onSelect={() => onToggleFavoriteView(view.id)} className="gap-2">
                                <Icons.Star
                                  size={14}
                                  className={isFavorite ? 'text-brand-500' : 'text-neutral-300'}
                                  fill={isFavorite ? 'currentColor' : 'none'}
                                />
                                <span>{isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}</span>
                              </ContextMenuItem>
                              <ContextMenuItem onSelect={() => onDuplicateView(view.id)} className="gap-2">
                                <Icons.Copy size={14} className="text-neutral-300" />
                                <span>Dupliquer</span>
                              </ContextMenuItem>
                              {currentViews.length > 1 && <ContextMenuSeparator />}
                              {currentViews.length > 1 && (
                                <ContextMenuItem
                                  onSelect={() => onDeleteView(view.id)}
                                  className="gap-2 text-red-500 focus:bg-red-500/20"
                                >
                                  <Icons.Trash size={14} />
                                  <span>Supprimer la vue</span>
                                </ContextMenuItem>
                              )}
                            </ContextMenuContent>
                          </ContextMenu>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <IconButton
                    onClick={() => canEdit && onShowNewViewModal()}
                    label="Ajouter une vue"
                    className={
                      'h-6 w-6 rounded-full border transition-all ' +
                      (!canEdit
                        ? 'opacity-60 pointer-events-none bg-black/5 dark:bg-white/5 text-neutral-400 border-black/10 dark:border-white/10'
                        : 'bg-black/5 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 border-black/10 dark:border-white/10 hover:bg-white/10')
                    }
                  >
                    <span className="relative inline-flex size-4 items-center justify-center" aria-hidden="true">
                      <Icons.Eye size={14} />
                      <Plus size={8} className="absolute -right-1 -top-1 rounded-full bg-background" strokeWidth={3} />
                    </span>
                  </IconButton>
                </TooltipTrigger>
                <TooltipContent side="top" align="center">
                  Ajouter une vue
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
        </div>
      
        <div className="flex min-w-0 items-center gap-2 flex-wrap">
          <div role="group" aria-label="Rechercher ou créer un objet" className="flex min-w-0 items-center gap-2 flex-wrap rounded-lg border border-black/10 bg-black/[0.02] p-1 dark:border-white/10 dark:bg-white/[0.03]">
            <Button variant="outline" onClick={() => setIsSearchOpen(true)}
              className="h-9 w-[min(16rem,calc(100vw-7rem))] max-w-full justify-start text-xs text-muted-foreground">
              <Icons.Search size={14} />
              Rechercher dans {currentCollection?.name || 'la collection'}…
            </Button>
            <CommandDialog open={isSearchOpen} onOpenChange={(open) => { setIsSearchOpen(open); setSearchQuery(''); }}>
              <CommandInput value={searchQuery} onValueChange={setSearchQuery}
                placeholder={`Rechercher dans ${currentCollection?.name || 'la collection'}…`} />
              <CommandList>
                <CommandEmpty>Aucun résultat.</CommandEmpty>
                <ItemSearchResults collections={currentCollection ? [currentCollection] : []} query={searchQuery}
                  onSelectItem={(collection, item) => {
                    setIsSearchOpen(false);
                    setSearchQuery('');
                    setTimeout(() => onOpenItemFromSearch(collection, item), 0);
                  }} />
              </CommandList>
            </CommandDialog>
            <Button
              type="button"
              onClick={() => canEdit && onShowNewItemModal()}
              disabled={!canEdit}
              className="h-9 shrink-0 gap-1.5 px-3 text-xs font-medium"
              aria-label="Nouvel objet"
            >
              <Plus size={14} />
              <span>Nouvel objet</span>
            </Button>
            </div>
        
        </div>
      </div>

      {currentViewConfig && (
                <SettingsSheet open={showViewSettings || Boolean(viewSettingsSection)}
                  onOpenChange={(open) => { if (!open) onSetShowViewSettings(false); }}
                  title="Réglages de la vue" description={currentViewConfig?.name}>
                    <SettingsTabs value={activeSettingsTab} onValueChange={openSettingsTab} label="Réglages de la vue"
                      items={[
                        { id: 'filters', label: 'Filtres', icon: Filter },
                        { id: 'groups', label: 'Groupage', icon: Layers },
                        ...(['table', 'kanban'].includes(currentViewConfig.type) ? [{ id: 'totals', label: 'Totaux', icon: Icons.Sigma }] : []),
                        { id: 'settings', label: 'Paramètres', icon: Settings },
                      ]}>
                      <SettingsTabContent value="filters" scrollable>
                        <p className="px-1 py-2 text-xs text-muted-foreground">{currentViewConfig.temporaryRelationView ? 'Vue temporaire : les filtres épinglés de la collection ne sont pas appliqués.' : 'Les règles ci-dessous se combinent. Les filtres globaux restent accessibles à côté du titre de la collection.'}</p>
                        {((currentViewConfig.filters?.length ?? 0) > 0 ||
                          (relationFilter.collectionId === activeCollection && relationFilter.ids.length > 0)) && (
                          <section className="my-2 rounded-lg border border-border bg-muted/25" aria-label="Filtres actifs">
                            <h3 className="border-b border-border px-2.5 py-2 text-xs font-semibold">Filtres de cette vue</h3>
                            <div className="divide-y divide-border">
                              {currentViewConfig?.filters?.map((filter: any, idx: number) => {
                                const { sourceCollection, sourceProp } = getFilterSource(filter);
                                const hasValue = !['is_empty', 'is_not_empty'].includes(filter.operator);
                                const accentColor = sourceCollection?.color || '#8b5cf6';

                                return (
                                  <motion.div
                                    key={idx}
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className="flex min-w-0 flex-wrap items-center gap-1.5 px-2.5 py-2 text-xs text-neutral-700 dark:text-neutral-200"
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      {sourceCollection?.name && (
                                        <span className="max-w-[120px] truncate text-[11px] font-medium" style={{ color: accentColor }} title={sourceCollection.name}>{sourceCollection.name}</span>
                                      )}
                                      <span className="max-w-[130px] truncate font-medium" title={sourceProp?.name || 'Champ'}>{sourceProp?.name || 'Champ'}</span>
                                      <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:bg-white/10 dark:text-neutral-300">
                                        {COMPACT_OPERATOR_LABELS[filter.operator] || filter.operator}
                                      </span>
                                    </span>
                                    {hasValue && (
                                      <div className="min-w-0 flex-1 overflow-hidden">
                                        <FilterValueDisplay
                                          filter={filter}
                                          property={sourceProp}
                                          collections={collections}
                                          currentCollection={currentCollection}
                                          canEdit={canEdit}
                                          compact
                                          onUpdateValue={(newValue) => onUpdateFilterValue(idx, newValue)}
                                        />
                                      </div>
                                    )}
                                    <div className="ml-auto flex shrink-0 items-center gap-1">
                                      {canEdit && (
                                        <IconButton
                                          onClick={() => onPinFilter(idx)}
                                          label="Rendre le filtre global à la collection"
                                          className="h-6 w-6 rounded-full p-1"
                                        >
                                          <Icons.Globe size={13} />
                                        </IconButton>
                                      )}
                                      <IconButton
                                        onClick={() => {
                                          if (!canEdit) return;
                                          onEditFilter(idx);
                                        }}
                                        label="Modifier la règle"
                                        className={cn('ml-0.5 h-6 w-6 rounded-full p-1', !canEdit && 'pointer-events-none opacity-60')}
                                        style={{ backgroundColor: 'transparent' }}
                                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}33`; }}
                                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                                      >
                                        <Icons.SlidersHorizontal size={13} />
                                      </IconButton>
                                      <IconButton
                                        onClick={() => onRemoveFilter(idx)}
                                        label="Retirer le filtre"
                                        className="h-6 w-6 rounded-full p-1"
                                        style={{ backgroundColor: 'transparent' }}
                                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${accentColor}33`; }}
                                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                                      >
                                        <X size={13} />
                                      </IconButton>
                                    </div>
                                  </motion.div>
                                );
                              })}

                              {relationFilter.collectionId === activeCollection && relationFilter.ids.length > 0 && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.9 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs text-foreground"
                                >
                                  <span>Filtre relation : {relationFilter.ids.length} élément(s)</span>
                                  <IconButton onClick={onClearRelationFilter} label="Retirer le filtre relation" className="h-6 w-6 rounded p-0.5 hover:bg-brand-500/30">
                                    <X size={14} />
                                  </IconButton>
                                </motion.div>
                              )}
                            </div>
                          </section>
                        )}
                        {canEdit && !filterEditor && (
                          <button type="button" onClick={onShowFilterModal} className="mt-2 flex items-center gap-1 rounded px-1 py-1 text-xs font-medium text-primary hover:underline">
                            <Plus size={12} aria-hidden="true" /> Nouveau filtre
                          </button>
                        )}
                        {filterEditor}
                      </SettingsTabContent>
                      <SettingsTabContent value="groups" scrollable>
                        {groupEditor}
                      </SettingsTabContent>
                      {['table', 'kanban'].includes(currentViewConfig.type) && <SettingsTabContent value="totals" scrollable>
                        <ViewTotalsSettings collections={collections} items={currentCollection.items || []} view={currentViewConfig} properties={orderedProperties.filter((property: any) => canViewFieldFn(property.id))} onUpdate={onUpdateViewConfig} />
                      </SettingsTabContent>}
                      <SettingsTabContent value="settings" scrollable>
                  <ViewSettingsPanel
                    view={currentViewConfig}
                    collection={currentCollection}
                    properties={orderedProperties}
                    collections={collections}
                    views={{ ...(allViews || {}), [currentCollection.id]: currentViews }}
                    onUpdate={onUpdateViewConfig}
                    onSelectView={onSetActiveView}
                    onOpenCollectionSettings={() => onOpenCollectionSettings(currentCollection.id)}
                  />
                  <div className="my-5 border-t border-border" />
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-semibold text-black dark:text-white">Colonnes visibles</h4>
                    <div className="flex items-center gap-2">
                      {canEdit && (
                        <ToolbarButton
                          onClick={onShowNewPropertyModal}
                          className="h-auto px-2 py-1 text-neutral-500 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                          title="Ajouter une propriété"
                        >
                          <Plus size={12} />
                          Propriété
                        </ToolbarButton>
                      )}
                    </div>
                  </div>
                  <div>
                    {currentViewConfig?.type === 'calendar' && calendarCollections.length > 0 ? (
                      <div className="space-y-4">
                        {calendarCollections.map((col) => {
                          const props = col.properties || [];
                          const visibleIds = Array.isArray(col.defaultVisibleFieldIds)
                            ? col.defaultVisibleFieldIds
                            : props[0]
                            ? [props[0].id]
                            : [];
                          const viewable = props.filter((p: any) => canViewFieldFn(p.id, col.id));
                          return (
                            <div key={col.id} className="rounded-lg border border-black/10 dark:border-white/10 p-2">
                              <div className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2">{col.name}</div>
                              <div className="columns-2 gap-1">
                                {viewable.map((prop: any) => {
                                  const isVisible = visibleIds.includes(prop.id);
                                  const PropIcon = (Icons as any)[prop.icon] || Icons.Tag;
                                  return (
                                    <label
                                      key={prop.id}
                                      className="break-inside-avoid mb-1 flex items-center gap-1.5 justify-between text-xs text-neutral-700 dark:text-neutral-300 p-1.5 rounded-md hover:bg-white/5 group cursor-pointer select-none"
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <PropIcon size={13} className="text-neutral-400 shrink-0" />
                                        <span className="truncate">{prop.name}</span>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <IconButton
                                          onClick={(e) => { e.preventDefault(); if (!canEdit) return; onEditProperty(prop); }}
                                          label="Modifier la propriété"
                                          className="h-5 w-5 opacity-0 text-neutral-500 transition-opacity hover:text-brand-400 group-hover:opacity-100"
                                        >
                                          <Icons.Edit2 size={11} />
                                        </IconButton>
                                        <Button
                                          role="checkbox"
                                          aria-checked={isVisible}
                                          onClick={(e) => {
                                            e.preventDefault();
                                            const next = isVisible
                                              ? visibleIds.filter((id: string) => id !== prop.id)
                                              : Array.from(new Set([...visibleIds, prop.id]));
                                            const normalized = next.length ? next : (props[0] ? [props[0].id] : []);
                                            onUpdateCollectionVisibleFields(col.id, normalized);
                                          }}
                                          variant="outline"
                                          size="sm"
                                          className={cn(
                                            'size-4 shrink-0 rounded-[4px] border p-0 transition-colors',
                                            isVisible
                                              ? 'bg-brand-500 border-brand-500 text-white'
                                              : 'border-neutral-400 dark:border-neutral-600 text-transparent'
                                          )}
                                        >
                                          <Icons.Check size={10} strokeWidth={3} />
                                        </Button>
                                      </div>
                                    </label>
                                  );
                                })}
                                {viewable.length === 0 && (
                                  <div className="col-span-2 text-xs text-neutral-500">Aucun champ visible.</div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <DraggableList
                        items={viewableSettingsItems}
                        getId={(p) => p.id}
                        onReorder={(next) => {
                          const nextOrder = next
                            .map((p: any) => p.id)
                            .filter((id: string) => id !== ROW_SELECTION_FIELD_ID);
                          onUpdateViewFieldOrder(nextOrder);
                        }}
                        renderContainer={(children) => (
                          <div className="columns-2 gap-1">{children}</div>
                        )}
                        renderItem={(prop: any, { isDragging }) => {
                          const isHidden = currentViewConfig?.hiddenFields?.includes(prop.id);
                          const isSystemOption = prop.id === ROW_SELECTION_FIELD_ID;
                          const PropIcon = isSystemOption ? Icons.Square : ((Icons as any)[prop.icon] || Icons.Tag);
                          return (
                            <div
                              className={cn(
                                'break-inside-avoid flex items-center gap-1.5 text-xs text-neutral-700 dark:text-neutral-300 p-1.5 rounded-md transition-colors hover:bg-white/5 group select-none mb-1',
                                isDragging && 'opacity-50'
                              )}
                            >
                              {!isSystemOption ? (
                                <Icons.GripVertical size={13} className="text-neutral-500 shrink-0" />
                              ) : (
                                <div className="w-[13px] shrink-0" />
                              )}
                              <PropIcon size={13} className="text-neutral-400 shrink-0" />
                              <span className="flex-1 truncate">{prop.name}</span>
                              {!isSystemOption && (
                                <IconButton
                                  onClick={(e) => { e.stopPropagation(); if (!canEdit) return; onEditProperty(prop); }}
                                  label="Modifier la propriété"
                                  className="h-5 w-5 shrink-0 opacity-0 text-neutral-500 transition-opacity hover:text-brand-400 group-hover:opacity-100"
                                >
                                  <Icons.Edit2 size={11} />
                                </IconButton>
                              )}
                              <Button
                                role="checkbox"
                                aria-checked={!isHidden}
                                onClick={(e) => { e.stopPropagation(); onToggleFieldVisibility(prop.id); }}
                                variant="outline"
                                size="sm"
                                className={cn(
                                  'size-4 shrink-0 rounded-[4px] border p-0 transition-colors',
                                  !isHidden
                                    ? 'bg-brand-500 border-brand-500 text-white'
                                    : 'border-neutral-400 dark:border-neutral-600 text-transparent'
                                )}
                              >
                                <Icons.Check size={10} strokeWidth={3} />
                              </Button>
                            </div>
                          );
                        }}
                      />
                    )}
                  </div>

                  {/* ── Groupes de champs ───────────────────────────────── */}
                  {currentViewConfig?.type !== 'calendar' && (
                    <div className="mt-4 pt-3 border-t border-black/10 dark:border-white/10">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400 uppercase tracking-wide">Groupes de champs</span>
                      </div>
                      <div className="flex items-center gap-1 mb-3">
                        <span className="text-[10px] text-neutral-500 mr-1">Affichage</span>
                        {([
                          { value: 'stacked', label: 'Empilés' },
                          { value: 'tabs', label: 'Onglets' },
                        ] as const).map((option) => (
                          <ToolbarButton
                            key={option.value}
                            type="button"
                            onClick={() => onUpdateFieldGroupsLayout(option.value)}
                            active={(currentViewConfig?.fieldGroupsLayout || 'stacked') === option.value}
                            className={cn(
                              'h-auto px-2 py-1 text-[10px] border',
                              (currentViewConfig?.fieldGroupsLayout || 'stacked') === option.value
                                ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-300'
                                : 'border-black/10 dark:border-white/10 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                            )}
                          >
                            {option.label}
                          </ToolbarButton>
                        ))}
                      </div>

                      {/* Liste des groupes existants */}
                      {(currentViewConfig?.fieldGroups || []).map((group: FieldGroup) => {
                        const isEditing = editingGroupId === group.id;
                        const isPickerOpen = groupFieldPickerOpen === group.id;
                        return (
                          <div key={group.id} className="mb-2 rounded-lg border border-black/10 dark:border-white/10 p-2">
                            {/* En-tête du groupe */}
                            <div className="flex items-center gap-1 mb-1.5">
                              {isEditing ? (
                                <input
                                  autoFocus
                                  value={editingGroupLabel}
                                  onChange={(e) => setEditingGroupLabel(e.target.value)}
                                  onBlur={() => {
                                    const trimmed = editingGroupLabel.trim();
                                    if (trimmed) {
                                      const next = (currentViewConfig?.fieldGroups || []).map((g: FieldGroup) =>
                                        g.id === group.id ? { ...g, label: trimmed } : g
                                      );
                                      onUpdateFieldGroups(next);
                                    }
                                    setEditingGroupId(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') e.currentTarget.blur();
                                    if (e.key === 'Escape') { setEditingGroupId(null); }
                                  }}
                                  className="flex-1 text-xs bg-transparent border-b border-brand-500 outline-none text-neutral-800 dark:text-neutral-200 py-0.5"
                                />
                              ) : (
                                <Button
                                  type="button"
                                  onClick={() => { setEditingGroupId(group.id); setEditingGroupLabel(group.label); }}
                                  variant="ghost"
                                  size="sm"
                                  className="h-auto flex-1 justify-start truncate p-0 text-left text-xs font-medium text-neutral-700 hover:text-black dark:text-neutral-300 dark:hover:text-white"
                                  title="Cliquer pour renommer"
                                >
                                  {group.label}
                                </Button>
                              )}
                              <IconButton
                                onClick={() => {
                                  const next = (currentViewConfig?.fieldGroups || []).filter((g: FieldGroup) => g.id !== group.id);
                                  onUpdateFieldGroups(next);
                                  if (groupFieldPickerOpen === group.id) setGroupFieldPickerOpen(null);
                                }}
                                label="Supprimer le groupe"
                                className="h-6 w-6 p-0.5 text-neutral-500 hover:text-red-500"
                              >
                                <Icons.X size={12} />
                              </IconButton>
                            </div>
                            {currentViewConfig?.type === 'cards' || currentViewConfig?.type === 'steamcards' ? (
                              <SettingsField label="Emplacement" className="mb-2">
                                <Select
                                  value={(currentViewConfig.cardGroupPlacements || {})[group.id] || 'description'}
                                  onValueChange={(placement) => {
                                    onUpdateViewConfig({ cardGroupPlacements: { ...(currentViewConfig.cardGroupPlacements || {}), [group.id]: placement } });
                                  }}
                                >
                                  <SelectTrigger className="h-7 w-full text-xs"><SelectValue placeholder="Emplacement" /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="header">En-tête</SelectItem>
                                    <SelectItem value="description">Description</SelectItem>
                                    <SelectItem value="footer">Encart bas</SelectItem>
                                    <SelectItem value="tags">Tags sur l’image</SelectItem>
                                    <SelectItem value="hidden">Masqué</SelectItem>
                                  </SelectContent>
                                </Select>
                              </SettingsField>
                            ) : null}

                            {/* Champs du groupe */}
                            <div className="flex flex-wrap gap-1 min-h-[22px]">
                              {group.fieldIds.map((fid) => {
                                const prop = viewableProperties.find((p) => p.id === fid);
                                if (!prop) return null;
                                return (
                                  <span key={fid} className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-neutral-700 dark:text-neutral-300">
                                    {prop.name}
                                    <IconButton
                                      onClick={() => {
                                        const next = (currentViewConfig?.fieldGroups || []).map((g: FieldGroup) =>
                                          g.id === group.id ? { ...g, fieldIds: g.fieldIds.filter((id) => id !== fid) } : g
                                        );
                                        onUpdateFieldGroups(next);
                                      }}
                                      label={`Retirer ${prop.name}`}
                                      className="h-4 w-4 text-neutral-400 hover:text-red-400"
                                    >
                                      <Icons.X size={9} />
                                    </IconButton>
                                  </span>
                                );
                              })}
                              {/* Bouton + ajouter un champ */}
                              <Button
                                type="button"
                                onClick={() => setGroupFieldPickerOpen(isPickerOpen ? null : group.id)}
                                variant="outline"
                                size="sm"
                                className="h-auto border-dashed border-neutral-400 px-1.5 py-0.5 text-[10px] text-neutral-500 hover:border-brand-500 hover:text-brand-500 dark:border-neutral-600"
                              >
                                + champ
                              </Button>
                            </div>

                            {/* Picker de champs — exclut relations, titre et champs déjà dans un groupe */}
                            {isPickerOpen && (() => {
                              const allAssignedIds = new Set(
                                (currentViewConfig?.fieldGroups || []).flatMap((g: FieldGroup) => g.fieldIds)
                              );
                              const titleFieldId = (currentCollection?.properties || [])[0]?.id;
                              const available = viewableProperties.filter((p) =>
                                !allAssignedIds.has(p.id) &&
                                p.type !== 'relation' &&
                                p.id !== titleFieldId
                              );
                              return (
                                <div className="mt-1.5 rounded-lg border border-black/10 dark:border-white/10 bg-gray-100 dark:bg-neutral-800 p-1.5 max-h-32 overflow-y-auto">
                                  {available.map((prop) => (
                                    <Button
                                      key={prop.id}
                                      type="button"
                                      onClick={() => {
                                        const next = (currentViewConfig?.fieldGroups || []).map((g: FieldGroup) =>
                                          g.id === group.id ? { ...g, fieldIds: [...g.fieldIds, prop.id] } : g
                                        );
                                        onUpdateFieldGroups(next);
                                        setGroupFieldPickerOpen(null);
                                      }}
                                      variant="ghost"
                                      size="sm"
                                      className="h-auto w-full justify-start truncate px-2 py-1 text-left text-xs text-neutral-700 hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10"
                                    >
                                      {prop.name}
                                    </Button>
                                  ))}
                                  {available.length === 0 && (
                                    <div className="text-xs text-neutral-500 px-2 py-1">Tous les champs sont déjà assignés</div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })}

                      {(currentViewConfig?.type === 'cards' || currentViewConfig?.type === 'steamcards') && (() => {
                        const groupedIds = new Set((currentViewConfig?.fieldGroups || []).flatMap((group: FieldGroup) => group.fieldIds));
                        const ungroupedCount = viewableProperties.filter((property) => !groupedIds.has(property.id)).length;
                        if (!ungroupedCount) return null;
                        return (
                          <SettingsField label={`Autres champs visibles · ${ungroupedCount}`} className="mb-2 rounded-lg border border-dashed border-border p-2">
                            <Select value={(currentViewConfig.cardGroupPlacements || {}).__ungrouped__ || 'description'} onValueChange={(placement) => onUpdateViewConfig({ cardGroupPlacements: { ...(currentViewConfig.cardGroupPlacements || {}), __ungrouped__: placement } })}>
                              <SelectTrigger className="h-7 w-full text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent><SelectItem value="header">En-tête</SelectItem><SelectItem value="description">Description</SelectItem><SelectItem value="footer">Encart bas</SelectItem><SelectItem value="tags">Tags sur l’image</SelectItem><SelectItem value="hidden">Masqué</SelectItem></SelectContent>
                            </Select>
                          </SettingsField>
                        );
                      })()}

                      {/* Créer un nouveau groupe */}
                      <div className="flex items-center gap-1.5 mt-1">
                        <Input
                          type="text"
                          value={newGroupLabel}
                          onChange={(e) => setNewGroupLabel(e.target.value)}
                          placeholder="Nom du groupe…"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const trimmed = newGroupLabel.trim();
                              if (!trimmed) return;
                              const newGroup: FieldGroup = { id: `group_${Date.now()}`, label: trimmed, fieldIds: [] };
                              onUpdateFieldGroups([...(currentViewConfig?.fieldGroups || []), newGroup]);
                              setNewGroupLabel('');
                            }
                          }}
                          className="h-auto flex-1 py-1.5 text-xs text-neutral-700 dark:text-neutral-300"
                        />
                        <IconButton
                          onClick={() => {
                            const trimmed = newGroupLabel.trim();
                            if (!trimmed) return;
                            const newGroup: FieldGroup = { id: `group_${Date.now()}`, label: trimmed, fieldIds: [] };
                            onUpdateFieldGroups([...(currentViewConfig?.fieldGroups || []), newGroup]);
                            setNewGroupLabel('');
                          }}
                          disabled={!newGroupLabel.trim()}
                          label="Créer le groupe"
                          variant="default"
                          className="h-7 w-7 bg-brand-600 text-white hover:bg-brand-500"
                        >
                          <Icons.Plus size={12} />
                        </IconButton>
                      </div>
                    </div>
                  )}
                      </SettingsTabContent>
                    </SettingsTabs>
                </SettingsSheet>
      )}

    </motion.div>
  );
};

export default ViewToolbar;
