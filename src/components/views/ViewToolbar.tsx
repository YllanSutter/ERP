import ItemSearchResults from '@/components/menus/ItemSearchResults';
import { CommandDialog, CommandInput, CommandList, CommandEmpty } from '@/components/ui/command';
import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  Zap,
  Filter,
  Layers,
  Table,
  Columns,
  LayoutGrid,
  X,
  Settings,
  Calendar as CalendarIcon,
} from 'lucide-react';
import * as Icons from 'lucide-react';
import { cn } from '@/lib/utils';
import { getViewRegistrations } from '@/lib/views';
import { ToolbarButton } from '@/components/ui/toolbar-button';
import { IconButton } from '@/components/ui/icon-button';
import { Button } from '@/components/ui/button';
import { useCanEdit } from '@/lib/hooks/useCanEdit';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu';

interface ViewToolbarProps {
  currentCollection: any;
  currentViews: any[];
  currentViewConfig: any;
  activeView: string | null;
  relationFilter: { collectionId: string | null; ids: string[] };
  activeCollection: string | null;
  favorites: { views: string[]; items: string[] };
  onSetActiveView: (viewId: string) => void;
  onDeleteView: (viewId: string) => void;
  onShowNewViewModal: () => void;
  onShowNewItemModal: (prefill?: Record<string, any>) => void;
  onQuickCreateItem: (prefill?: Record<string, any>) => void;
  onClearRelationFilter: () => void;
  onToggleFavoriteView: (viewId: string) => void;
  onManageViewVisibility: (viewId: string) => void;
  onEditView: (viewId: string) => void;
  onOpenCollectionSettings: (collectionId: string, viewId?: string, section?: 'filters' | 'display') => void;
  onDuplicateView: (viewId: string) => void;
  onOpenItemFromSearch: (collection: any, item: any) => void;
  steamBundleActions?: React.ReactNode;
}

const ViewToolbar: React.FC<ViewToolbarProps> = ({
  currentCollection,
  currentViews,
  currentViewConfig,
  activeView,
  relationFilter,
  activeCollection,
  favorites,
  onSetActiveView,
  onDeleteView,
  onShowNewViewModal,
  onShowNewItemModal,
  onQuickCreateItem,
  onClearRelationFilter,
  onToggleFavoriteView,
  onManageViewVisibility,
  onEditView,
  onDuplicateView,
  onOpenItemFromSearch,
  onOpenCollectionSettings,
  steamBundleActions,
}) => {
  const isLayout = currentViewConfig?.type === 'layout';
  // Hook de permission
  const canEdit = useCanEdit(activeCollection);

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
        {steamBundleActions}
        <IconButton
          label="Réglages de la vue"
          onClick={() => currentCollection && onOpenCollectionSettings(currentCollection.id, currentViewConfig?.id || activeView || undefined)}
          disabled={!currentViewConfig || currentViewConfig.temporaryRelationView || !currentCollection}
          className="h-8 w-8 rounded-md"
        >
          <Settings size={14} />
        </IconButton>
        <IconButton
          label="Filtres"
          onClick={() => currentCollection && onOpenCollectionSettings(currentCollection.id, currentViewConfig?.id || activeView || undefined, 'filters')}
          disabled={!currentViewConfig || currentViewConfig.temporaryRelationView}
          className="h-8 w-8 rounded-md"
        >
          <Filter size={14} />
        </IconButton>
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
            <Button
              type="button"
              variant="outline"
              onClick={() => canEdit && onQuickCreateItem()}
              disabled={!canEdit}
              className="h-9 shrink-0 gap-1.5 px-3 text-xs font-medium"
              aria-label="Création rapide"
            >
              <Zap size={14} />
              <span>Création rapide</span>
            </Button>
            </div>
        
        </div>
      </div>



    </motion.div>
  );
};

export default ViewToolbar;
