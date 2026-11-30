import { presenceSocketOptions } from '../shared/presenceSocketOptions.js';
import { databaseStorage } from '@/lib/databaseStorage';
import ItemArchives from '@/components/modals/ItemArchives';
import { visibleCollections } from '@/lib/itemArchive';
import { SelectOptionsContext } from '@/components/fields/select-options-context';
import { createTemporaryRelationView, splitTemporaryView } from '@/lib/views/temporaryRelationView';
import { SteamExchangeDialog } from '@/lib/plugins/steam/SteamExchangeDialog';
import { getSteamBundleConfig } from '@/lib/plugins/steam/collectionRoles';
import { STEAM_EXCHANGE_FIELD, steamExchanges } from '@/lib/plugins/steam/exchanges';
import { ItemImageRendererProvider } from '@/components/fields/ItemImageView';
import { prepareSteamItem } from '@/lib/plugins/steam/itemImages';
import { SteamImage } from '@/lib/plugins/steam/SteamImage';
import { SteamItemBanner } from '@/lib/plugins/steam/SteamItemBanner';
import { SteamBundlePublishButton } from '@/lib/plugins/steam/BundlePublishingDialog';
import { SteamCollectionSettings } from '@/lib/plugins/steam/SteamCollectionSettings';
import { SteamBundles } from '@/lib/plugins/steam/SteamBundles';



import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useErpSync } from '@/lib/useErpSync';
import { motion } from 'framer-motion';
import { Plus, Zap } from 'lucide-react';
import { ViewRendererHost } from '@/components/views/ViewRendererHost';
import { getViewRegistration } from '@/lib/views';
import ShinyButton from '@/components/ui/ShinyButton';
import LoginPage from '@/components/pages/LoginPage';
import AppHeader from '@/components/layout/AppHeader';
import Sidebar from '@/components/menus/Sidebar';
import CommandMenu from '@/components/menus/CommandMenu';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import PinnedCollectionFilters from '@/components/filters/PinnedCollectionFilters';
import type { CollectionFilter, Item, Property } from '@/lib/types';
import ViewToolbar from '@/components/views/ViewToolbar';
import ViewShell from '@/components/views/ViewShell';
import { useAuth } from '@/auth/AuthProvider';
const NewCollectionModal = React.lazy(() => import('@/components/modals/NewCollectionModal'));
const EditCollectionModal = React.lazy(() => import('@/components/modals/EditCollectionModal'));
const PropertyModal = React.lazy(() => import('@/components/modals/PropertyModal'));
const NewItemModal = React.lazy(() => import('@/components/modals/NewItemModal'));
import FilterModal from '@/components/modals/FilterModal';
import GroupModal from '@/components/modals/GroupModal';
const NewViewModal = React.lazy(() => import('@/components/modals/NewViewModal'));
import ViewVisibilityModal from '@/components/modals/ViewVisibilityModal';
import { getDashboardRegistration } from '@/lib/dashboardRegistry';
import { defaultDashboardRegistration } from '@/components/dashboard/DashboardRendererHost';
import { API_URL, defaultCollections, defaultDashboards, defaultViews } from '@/lib/constants';
import { useErpState } from '@/lib/useErpState';
import { useCanEdit, useCanEditField, useCanManagePermissions } from '@/lib/hooks/useCanEdit';
import { useCollections } from '@/lib/hooks/useCollections';
import { useItems } from '@/lib/hooks/useItems';
import { useViews } from '@/lib/hooks/useViews';
import { getFilteredItems, getOrderedProperties } from '@/lib/filterUtils';
import { DashboardConfig } from '@/lib/dashboardTypes';
import { applyCalculatedFieldsToCollections } from '@/lib/calculatedFields';
import { applyUserCalendarPreferences } from '@/lib/calendarUtils';
import { importPricesFromItad } from '@/lib/itadUtils';
import { isEmptyValue } from '@/lib/utils/valueUtils';
import { getRoundedNow } from '@/lib/utils/dateUtils';
import { pluginManager } from '@/lib/plugins/PluginManager';
import { initializePluginRegistry } from '@/lib/plugins';
import { InteractiveBackdrop } from '@/components/ui/InteractiveBackdrop';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu';

const AutomationsPage = lazy(() => import('@/components/pages/AutomationsPage'));
const AccessManager = lazy(() => import('@/components/admin/AccessManager'));

const App = () => {
  const [socket, setSocket] = useState<Socket | null>(null);

    // Gestion du thème clair/sombre
  // Thème persistant (clair/sombre)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return (databaseStorage.getItem('erp-theme') as 'light' | 'dark') || 'light';
    }
    return 'light';
  });
  useEffect(() => {
    document.body.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('dark', theme === 'dark');
    if (typeof window !== 'undefined') {
      databaseStorage.setItem('erp-theme', theme);
    }
  }, [theme]);

  useEffect(() => {
    const sync = () => {
      const saved = databaseStorage.getItem('erp-theme');
      if (saved === 'light' || saved === 'dark') setTheme(saved);
      setSidebarOpen(databaseStorage.getItem('erp_sidebar_open') !== '0');
    };
    window.addEventListener('erp-database-state-changed', sync);
    return () => window.removeEventListener('erp-database-state-changed', sync);
  }, []);

  // Filtres par dashboard (clé = dashboard.id)
  const [dashboardFilters, setDashboardFilters] = useState<Record<string, any[]>>({});
  const {
    user,
    roles: userRoles,
    organizations,
    activeOrganizationId,
    switchOrganization,
    createOrganization,
    loading: authLoading,
    login,
    register,
    logout,
    impersonate,
    impersonatedRoleId,
    isAdminBase
  } = useAuth();

  useEffect(() => {
    applyUserCalendarPreferences(user?.user_preferences || {});
  }, [user?.user_preferences]);

  useEffect(() => {
    const bootstrapPlugins = async () => {
      if (!activeOrganizationId || !user?.id) return;

      try {
        initializePluginRegistry();

        const response = await fetch(`${API_URL}/plugins/config/${activeOrganizationId}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          console.warn('[Plugin Bootstrap] Failed to load plugin configs');
          return;
        }

        const configs = await response.json() as Record<string, { enabled?: boolean; config?: Record<string, any> }>;
        const enabledPlugins = Object.entries(configs)
          .filter(([, value]) => Boolean(value?.enabled))
          .map(([pluginId]) => pluginId);

        const pluginConfigs = Object.fromEntries(
          Object.entries(configs).map(([pluginId, value]) => [pluginId, value?.config || {}])
        );

        await pluginManager.initializeOrganizationPlugins(
          activeOrganizationId,
          {
            organizationId: activeOrganizationId,
            plugins: pluginManager.getAllPlugins(),
            enabledPlugins,
            pluginConfigs,
          },
          {
            organizationId: activeOrganizationId,
            userId: user.id,
            api: {
              getOrganizationData: () => ({}),
              updateOrganizationConfig: async () => {},
              registerHook: (hookName, callback) => pluginManager.registerHook(hookName, callback),
              unregisterHook: (hookName, callback) => pluginManager.unregisterHook(hookName, callback),
              emit: (eventName, data) => {
                window.dispatchEvent(new CustomEvent(eventName, { detail: data }));
              },
            },
          }
        );
        window.dispatchEvent(new Event('steam-config-changed'));
      } catch (error) {
        console.error('[Plugin Bootstrap] Error:', error);
      }
    };

    bootstrapPlugins();
  }, [activeOrganizationId, user?.id]);

  const [collections, setCollections] = useState<any[]>(defaultCollections);
  // console.log(collections);
  const [views, setViews] = useState<Record<string, any[]>>(defaultViews);
  const [dashboards, setDashboards] = useState<DashboardConfig[]>(defaultDashboards);
  const [dashboardSort, setDashboardSort] = useState<'created' | 'name-asc' | 'name-desc'>('created');
  // State ERP global (activeCollection, activeView, activeDashboard)
  const {
    activeCollection,
    setActiveCollection,
    activeView,
    setActiveView,
    activeDashboard,
    setActiveDashboard,
    showViewSettings,
    setShowViewSettings,
  } = useErpState(activeOrganizationId);
  const [isLoaded, setIsLoaded] = useState(false);

  const [showNewCollectionModal, setShowNewCollectionModal] = useState(false);
  const [showPropertyModal, setShowPropertyModal] = useState(false);
  const [showNewItemModal, setShowNewItemModal] = useState(false);
  const [steamGroupPath, setSteamGroupPath] = useState('');
  const [groupContext, setGroupContext] = useState<Record<string, any> | null>(null);
  // Vider le contexte de groupe si la collection ou la vue change
  useEffect(() => { setGroupContext(null); setSteamGroupPath(''); }, [activeCollection, activeView]);
  const [modalCollection, setModalCollection] = useState<any>(null);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [editingFilterIndex, setEditingFilterIndex] = useState<number | null>(null);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showNewViewModal, setShowNewViewModal] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [steamExchangeTarget, setSteamExchangeTarget] = useState<{ collectionId: string; itemId: string; cancelOnly: boolean; receivedId?: string } | null>(null);
  const [editingProperty, setEditingProperty] = useState<any>(null);
  const [editingCollection, setEditingCollection] = useState<any>(null);
  const [showEditCollectionModal, setShowEditCollectionModal] = useState(false);
  const [editCollectionInitialTab, setEditCollectionInitialTab] = useState('general');
  const [editCollectionInitialViewId, setEditCollectionInitialViewId] = useState<string | null>(null);
  const [reopenCollectionSettingsId, setReopenCollectionSettingsId] = useState<string | null>(null);
  const [relationFilter, setRelationFilter] = useState<{ collectionId: string | null; ids: string[] }>({
    collectionId: null,
    ids: []
  });
  const [temporaryRelationView, setTemporaryRelationView] = useState<{ collectionId: string; organizationId: string | null; view: any } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const stored = databaseStorage.getItem('erp_sidebar_open');
    return stored ? stored === '1' : true;
  });
  const [showAccessManager, setShowAccessManager] = useState(false);
  const [showAutomations, setShowAutomations] = useState(
    () => databaseStorage.getItem('erp:show-automations') === '1'
  );
  useEffect(() => {
    databaseStorage.setItem('erp:show-automations', showAutomations ? '1' : '0');
  }, [showAutomations]);
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [availableRoles, setAvailableRoles] = useState<any[]>([]);
  const [availableUsers, setAvailableUsers] = useState<any[]>([]);
  const [favorites, setFavorites] = useState<{ views: string[]; items: string[] }>({ views: [], items: [] });
  const [viewVisibilityTarget, setViewVisibilityTarget] = useState<{ viewId: string; collectionId: string } | null>(
    null
  );

  // Hooks personnalisés pour les permissions
  const canEdit = useCanEdit(activeCollection);
  const canManagePermissions = useCanManagePermissions();

  const collectionHooks = useCollections(
    collections,
    setCollections,
    views,
    setViews,
    setActiveCollection,
    setActiveView,
    setRelationFilter,
    activeCollection
  );

  const preparePluginItem = React.useCallback((collection: any, item: any) =>
    activeOrganizationId && pluginManager.isPluginActive(activeOrganizationId, 'steam')
      ? prepareSteamItem(collection, item) : item, [activeOrganizationId]);
  const itemHooks = useItems(collections, setCollections, activeCollection, preparePluginItem);

  const itadOrganizationRef = useRef(activeOrganizationId);
  itadOrganizationRef.current = activeOrganizationId;

  const handleBulkImportItad = async (itemIds: string[]) => {
    if (!activeOrganizationId || !activeCollection) return;

    try {
      const config = pluginManager.getPluginConfig(activeOrganizationId, 'steam');
      const result = await importPricesFromItad(activeOrganizationId, itemIds, config);
      if (itadOrganizationRef.current !== activeOrganizationId) return;

      const updates = new Map(result.details.updates.map(({ itemId, prices }) => [itemId, prices]));
      const { priceSaleColumn, priceRegularColumn } = config || {};
      if (updates.size && (priceSaleColumn || priceRegularColumn)) {
        setCollections((current) => {
          if (itadOrganizationRef.current !== activeOrganizationId) return current;
          return current.map((collection) => collection.id === activeCollection
            ? {
              ...collection,
              items: collection.items.map((item: { id: string }) => {
                const prices = updates.get(item.id);
                if (!prices) return item;
                return {
                  ...item,
                  ...(priceSaleColumn ? { [priceSaleColumn]: prices.sale } : {}),
                  ...(priceRegularColumn ? { [priceRegularColumn]: prices.regular } : {}),
                };
              }),
            }
            : collection);
        });
      }
      alert(`✅ Import ITAD terminé\nMis à jour : ${result.updated}, Erreurs : ${result.errors}`);
    } catch (error) {
      console.error('ITAD import error:', error);
    }
  };

  const sessionView = temporaryRelationView?.organizationId === activeOrganizationId ? temporaryRelationView : null;
  const sessionViews = sessionView ? {
    ...views,
    [sessionView.collectionId]: [...(views[sessionView.collectionId] || []), sessionView.view],
  } : views;
  const updateSessionViews = (nextViewsOrUpdater: Record<string, any[]> | ((previous: Record<string, any[]>) => Record<string, any[]>)) => {
    const nextViews = typeof nextViewsOrUpdater === 'function' ? nextViewsOrUpdater(sessionViews) : nextViewsOrUpdater;
    if (!sessionView) { setViews(nextViews); return; }
    const { temporary, saved } = splitTemporaryView(nextViews, sessionView.collectionId, sessionView.view.id);
    setTemporaryRelationView(temporary ? { ...sessionView, view: temporary } : null);
    if (JSON.stringify(saved) !== JSON.stringify(views)) setViews(saved);
  };
  const viewHooks = useViews(sessionViews, updateSessionViews, activeCollection, activeView, setActiveView);
  const collectionsWithCalculatedFields = useMemo(
    () => applyCalculatedFieldsToCollections(visibleCollections(collections)),
    [collections]
  );
  useEffect(() => {
    if (!reopenCollectionSettingsId || showPropertyModal) return;
    const updatedCollection = collections.find((entry) => entry.id === reopenCollectionSettingsId);
    if (!updatedCollection) return;
    setEditingCollection(updatedCollection);
    setShowEditCollectionModal(true);
    setReopenCollectionSettingsId(null);
  }, [collections, reopenCollectionSettingsId, showPropertyModal]);
  const currentCollection = collectionsWithCalculatedFields.find((c) => c.id === activeCollection);
  const isSteamPluginActive = Boolean(
    activeOrganizationId && pluginManager.isPluginActive(activeOrganizationId, 'steam')
  );
  const { currentViews } = viewHooks;
  const activeDashboardConfig = dashboards.find((d) => d.id === activeDashboard) || null;
  const dashboardRegistration = getDashboardRegistration() || defaultDashboardRegistration;



  const getMatchingTemplate = (prop: any, data: any) => {
    const templates = Array.isArray(prop.defaultTemplates) ? prop.defaultTemplates : [];

    // Priorité 1 : template conditionnel dont la condition est vérifiée
    for (const template of templates) {
      const when = template?.when || {};
      if (!when.fieldId) continue;
      const sourceValue = data[when.fieldId];

      if (Array.isArray(sourceValue)) {
        if (sourceValue.includes(when.value)) return template;
      } else if (sourceValue === when.value) {
        return template;
      }
    }

    // Priorité 2 : template marqué isDefault (rétro-compat)
    // OU template sans condition (when.fieldId vide) — un template sans condition
    // est traité comme valeur par défaut, même sans le flag isDefault explicite.
    const fallback = templates.find(
      (t: any) => t?.isDefault || !t?.when?.fieldId
    );
    return fallback || null;
  };

  const applyDefaultTemplates = (data: any, props: any[]) => {
    let nextData = { ...data };
    props.forEach((prop: any) => {
      const match = getMatchingTemplate(prop, nextData);
      if (!match) return;
      const targetKey = prop.type === 'date' || prop.type === 'date_range'
        ? `${prop.id}_duration`
        : prop.id;
      const currentValue = nextData[targetKey];
      if (isEmptyValue(currentValue)) {
        nextData[targetKey] = match.value;
      }
    });
    return nextData;
  };

  const handleQuickCreateItem = (prefill?: Record<string, any>) => {
    console.log('[QuickCreate] triggered — currentCollection:', currentCollection?.id, 'activeCollection:', activeCollection, 'collections count:', collections.length);
    if (!currentCollection) { console.warn('[QuickCreate] ABORT: no currentCollection'); return; }
    const props = currentCollection.properties || [];
    const nameField = props.find((p: any) => p.name === 'Nom' || p.id === 'name') || props[0];
    const baseName = currentCollection.name ? `Nouveau ${currentCollection.name}` : 'Nouvel élément';
    let item: any = { ...(groupContext || {}), ...(prefill || {}) };
    if (nameField && !item[nameField.id]) item[nameField.id] = baseName;

    props.forEach((prop: any) => {
      if (prop.type === 'date') {
        const existing = item[prop.id];
        const existingDate = existing ? new Date(existing) : null;
        const isValidIso = existingDate && !isNaN(existingDate.getTime());
        if (!isValidIso) {
          // Si la valeur existante ressemble à une année (ex: "2026" venant du
          // groupContext d'un champ date/year), on place la date au 1er janvier
          // de cette année pour rester dans le bon groupe de groupage.
          const yearMatch = typeof existing === 'string' && /^\d{4}$/.test(existing.trim());
          if (yearMatch) {
            item[prop.id] = new Date(`${existing.trim()}-01-01T12:00:00.000Z`).toISOString();
          } else {
            item[prop.id] = getRoundedNow().toISOString();
          }
        }
      }
    });

    props.forEach((prop: any) => {
      if (prop.id.endsWith('_duration') && item[prop.id] === undefined) {
        item[prop.id] = 1;
      }
    });

    item._eventSegments = [];

    for (let i = 0; i < 3; i += 1) {
      const next = applyDefaultTemplates(item, props);
      if (JSON.stringify(next) === JSON.stringify(item)) break;
      item = next;
    }

    console.log('[QuickCreate] calling saveItem with collectionId:', currentCollection.id, 'item keys:', Object.keys(item));
    itemHooks.saveItem(item, null, currentCollection.id);
    console.log('[QuickCreate] saveItem returned');
  };

  const userRoleIds = (userRoles || []).map((r: any) => r.id);
  const canSeeView = (view: any) => {
    const allowed = view?.visibleToRoles;
    const allowedUsers = view?.visibleToUsers;
    const hasRoleRestriction = Array.isArray(allowed) && allowed.length > 0;
    const hasUserRestriction = Array.isArray(allowedUsers) && allowedUsers.length > 0;
    if (!hasRoleRestriction && !hasUserRestriction) return true;
    const roleOk = hasRoleRestriction ? allowed.some((rid: string) => userRoleIds.includes(rid)) : false;
    const userOk = hasUserRestriction ? allowedUsers.includes(user?.id) : false;
    return roleOk || userOk;
  };
  const visibleViews = useMemo(() => currentViews.filter(canSeeView), [currentViews, userRoleIds, user?.id]);
  const activeViewConfig =
    visibleViews.find((v: any) => v.id === activeView) || visibleViews[0] || null;
  useEffect(() => {
    if (collectionsWithCalculatedFields.length === 0) return;

    const selectedCollection = collectionsWithCalculatedFields.find((collection) => collection.id === activeCollection);
    if (!selectedCollection) {
      const firstCollection = collectionsWithCalculatedFields[0];
      const firstView = (views[firstCollection.id] || []).find(canSeeView);
      setActiveCollection(firstCollection.id);
      if (firstView) setActiveView(firstView.id);
      return;
    }

    if (!activeViewConfig && visibleViews[0]) {
      setActiveView(visibleViews[0].id);
    }
  }, [
    activeCollection,
    activeViewConfig,
    collectionsWithCalculatedFields,
    setActiveCollection,
    setActiveView,
    views,
    visibleViews,
  ]);
  useEffect(() => {
    // Utilise la même origine que la page (cookies/session OK)
    if (!user?.id || !activeOrganizationId) {
      setSocket(null);
      return;
    }
    const connection = io(presenceSocketOptions(activeOrganizationId));
    setSocket(connection);
    return () => { connection.disconnect(); };
  }, [user?.id, activeOrganizationId]);

  // Synchronisation ERP (sauvegarde, socket, hot reload)
  const { saveStatus, retrySave, itemConflicts, conflictOpen, setConflictOpen, replaceConflictingValues } = useErpSync({
    collections,
    views,
    dashboards,
    dashboardSort,
    dashboardFilters,
    favorites,
    isLoaded,
    user,
    organizationId: activeOrganizationId,
    canEdit,
    setCollections,
    setViews,
    setDashboards,
    setDashboardSort,
    setDashboardFilters,
    setFavorites,
    setIsLoaded,
    API_URL,
    socket
  });

  useEffect(() => {
    setIsLoaded(false);
    setCollections(defaultCollections);
    setViews(defaultViews);
    setDashboards(defaultDashboards);
    setDashboardSort('created');
    setDashboardFilters({});
    setFavorites({ views: [], items: [] });
  }, [activeOrganizationId]);
 useEffect(() => {
    // Hot reload sur événement 'stateUpdated' reçu du serveur
    // Pour éviter les reloads en boucle, on garde l'heure du dernier reload et un flag local
    const loadUsers = async () => {
      if (!user) return;
      try {
        // Ne pas envoyer le header d'impersonation pour charger la liste complète (besoin des droits admin)
        const res = await fetch(`${API_URL}/users`, { 
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          setAvailableUsers(data || []);
        }
      } catch (err) {
        console.error('Impossible de charger les utilisateurs', err);
      }
    };
    loadUsers();
  }, [user]);

  useEffect(() => {
    // Charger tous les rôles disponibles pour le sélecteur de rôle admin
    // IMPORTANT: on charge toujours les rôles si l'utilisateur est admin de base,
    // même s'il impersonne un rôle sans permissions
    const loadRoles = async () => {
      if (!user || !isAdminBase) return;
      try {
        // Ne pas envoyer le header d'impersonation pour charger la liste complète (besoin des droits admin de base)
        const res = await fetch(`${API_URL}/roles`, { 
          credentials: 'include'
        });
        if (res.ok) {
          const data = await res.json();
          setAvailableRoles(data || []);
        }
      } catch (err) {
        console.error('Impossible de charger les rôles', err);
      }
    };
    loadRoles();
  }, [user, isAdminBase]);

  useEffect(() => {
    if (!activeCollection) return;
    if (visibleViews.length === 0) {
      if (activeView !== null) setActiveView(null);
      return;
    }
    // Si la vue active existe dans la collection courante, on la garde
    const found = visibleViews.find((v: any) => v.id === activeView);
    if (!found) {
      const lastViewId = databaseStorage.getItem(`erp_lastView_${activeOrganizationId || 'default'}_${activeCollection}`);
      const lastViewExists = lastViewId && visibleViews.some((v: any) => v.id === lastViewId);
      setActiveView(lastViewExists ? lastViewId : visibleViews[0].id);
    }
    // Sinon, on ne touche pas à activeView
  }, [activeCollection, activeView, visibleViews]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    databaseStorage.setItem('erp_sidebar_open', sidebarOpen ? '1' : '0');
  }, [sidebarOpen]);

  useEffect(() => {
    if (!activeCollection || !activeView || activeView.startsWith('temporary-relation-')) return;
    databaseStorage.setItem(`erp_lastView_${activeOrganizationId || 'default'}_${activeCollection}`, activeView);
  }, [activeCollection, activeView, activeOrganizationId]);

  const handleNavigateToCollection = (collectionId: string, linkedIds?: string[]) => {
    setActiveDashboard(null);
    setActiveCollection(collectionId);
    if (linkedIds !== undefined) {
      const view = createTemporaryRelationView();
      setTemporaryRelationView({ collectionId, organizationId: activeOrganizationId, view });
      setActiveView(view.id);
      setShowFilterModal(false);
      setShowGroupModal(false);
      setShowViewSettings(false);
      setRelationFilter({ collectionId, ids: linkedIds });
    } else {
      setRelationFilter({ collectionId: null, ids: [] });
    }
  };

  const handleCreateDashboard = () => {
    const now = new Date();
    const newDashboard: DashboardConfig = {
      id: Date.now().toString(),
      name: `Dashboard ${dashboards.length + 1}`,
      modules: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    setDashboards((prev) => [...prev, newDashboard]);
    setActiveDashboard(newDashboard.id);
    setActiveCollection(null);
    setActiveView(null);
    setRelationFilter({ collectionId: null, ids: [] });
  };

  const handleUpdateDashboard = (dashboardId: string, patch: Partial<DashboardConfig>) => {
    setDashboards((prev) =>
      prev.map((db) =>
        db.id === dashboardId
          ? { ...db, ...patch, updatedAt: new Date().toISOString() }
          : db
      )
    );
  };

  const handleDeleteDashboard = (dashboardId: string) => {
    setDashboards((prev) => prev.filter((d) => d.id !== dashboardId));
    if (activeDashboard === dashboardId) {
      setActiveDashboard(null);
    }
  };

  const handleDuplicateDashboard = (dashboardId: string) => {
    const source = dashboards.find((d) => d.id === dashboardId);
    if (!source) return;
    const now = new Date();
    const clone: DashboardConfig = {
      ...source,
      id: Date.now().toString(),
      name: `${source.name} (copie)`,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    setDashboards((prev) => [...prev, clone]);
    setActiveDashboard(clone.id);
    setActiveCollection(null);
    setActiveView(null);
    setRelationFilter({ collectionId: null, ids: [] });
  };

  const clearRelationFilter = () => {
    setRelationFilter({ collectionId: null, ids: [] });
    if (sessionView && activeView === sessionView.view.id) {
      setTemporaryRelationView(null);
      const savedView = (views[sessionView.collectionId] || []).find(canSeeView);
      setActiveView(savedView?.id || null);
    }
  };

  const sortedDashboards = useMemo(() => {
    const base = [...dashboards];
    if (dashboardSort === 'name-asc') {
      return base.sort((a, b) => a.name.localeCompare(b.name));
    }
    if (dashboardSort === 'name-desc') {
      return base.sort((a, b) => b.name.localeCompare(a.name));
    }
    return base;
  }, [dashboards, dashboardSort]);

  const orderedProperties = useMemo(
    () => getOrderedProperties(currentCollection, activeViewConfig, collectionsWithCalculatedFields),
    [currentCollection, activeViewConfig, collectionsWithCalculatedFields]
  );

  const effectiveRelationFilter = useMemo(() => activeViewConfig?.temporaryRelationView
    ? relationFilter : { collectionId: null, ids: [] }, [activeViewConfig?.temporaryRelationView, relationFilter]);
  const filteredItems = useMemo(
    () =>
      getFilteredItems(
        currentCollection,
        activeViewConfig,
        effectiveRelationFilter,
        activeCollection,
        collectionsWithCalculatedFields
      ),
    [currentCollection, activeViewConfig, effectiveRelationFilter, activeCollection, collectionsWithCalculatedFields]
  );
  const updatePinnedFilters = (update: (filters: CollectionFilter[]) => CollectionFilter[]) => {
    if (!canEdit || !activeCollection) return;
    setCollections((previous) => previous.map((collection) =>
      collection.id === activeCollection
        ? { ...collection, pinnedFilters: update(collection.pinnedFilters ?? []) }
        : collection
    ));
  };

  const pinViewFilter = (index: number) => {
    const filter = activeViewConfig?.filters?.[index];
    if (!filter || !canEdit) return;
    updatePinnedFilters((filters) => [...filters, filter]);
    viewHooks.removeFilter(index);
    setEditingFilterIndex(null);
    setShowFilterModal(false);
    setShowViewSettings(true);
  };

  const unpinViewFilter = (index: number) => {
    const filter = currentCollection?.pinnedFilters?.[index];
    if (!filter || !activeView || !activeViewConfig || !canEdit) return;
    viewHooks.updateView(activeView, { filters: [...(activeViewConfig.filters ?? []), filter] });
    updatePinnedFilters((filters) => filters.filter((_, filterIndex) => filterIndex !== index));
  };

  const activeViewRegistration = getViewRegistration(activeViewConfig?.type);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#030303] text-black dark:text-white">
        <div className="text-neutral-400">Chargement de l'authentification…</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLogin={login} onRegister={register} loading={authLoading} />;
  }

  // Les groupes et leur disposition sont partagés entre les vues d'une même
  // collection. Le formulaire ne dépend donc pas de la vue qui l'a ouvert.
  const newItemCollection = modalCollection || currentCollection;
  const newItemCollectionViews = newItemCollection ? (views[newItemCollection.id] || []) : [];
  const newItemFieldGroupView = newItemCollectionViews.find((view: any) => Array.isArray(view.fieldGroups) && view.fieldGroups.length > 0)
    || newItemCollectionViews.find((view: any) => view.id === activeView);
  const newItemFieldGroups = newItemFieldGroupView?.fieldGroups || [];
  const newItemFieldGroupsLayout = newItemFieldGroupView?.fieldGroupsLayout === 'tabs' ? 'tabs' : 'stacked';

  return (
    <SelectOptionsContext.Provider value={{ collections, setCollections }}>
    <ItemImageRendererProvider value={(image, props) => image.source === 'steam' && activeOrganizationId && pluginManager.isPluginActive(activeOrganizationId, 'steam')
      ? <SteamImage appid={image.steamAppId} variant="header" className={props.className} alt={props.alt} style={props.style} /> : undefined}>
    <div className={`relative isolate h-screen flex flex-col ${theme === 'dark' ? 'bg-neutral-950 text-black dark:text-white' : 'bg-white text-neutral-900'}`}> 
      <AlertDialog open={canEdit && conflictOpen && itemConflicts.length > 0} onOpenChange={setConflictOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Conflit de sauvegarde</AlertDialogTitle>
            <AlertDialogDescription>
              Une autre session a modifié ces champs. Tu peux remplacer les valeurs enregistrées par les tiennes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-[45vh] space-y-3 overflow-auto">
            {itemConflicts.map(({ collectionId, itemId, key, current, proposed }) => {
              const collection = collections.find(({ id }) => id === collectionId);
              const field = collection?.properties?.find(({ id }: Property) => id === key);
              return (
                <li key={JSON.stringify([collectionId, itemId, key])} className="rounded-md border p-3">
                  <p className="mb-2 text-sm font-medium">{field?.name || key}</p>
                  <p className="mb-2 break-all text-xs text-muted-foreground">{collection?.name || collectionId} · {itemId}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {[['Valeur enregistrée', current], ['Ta valeur', proposed]].map(([label, value]) => (
                      <div key={String(label)} className="min-w-0">
                        <p className="text-xs font-medium">{String(label)}</p>
                        <p className="whitespace-pre-wrap break-words text-sm">
                          {value === undefined ? 'Champ absent' : typeof value === 'string' ? value || 'Texte vide' : JSON.stringify(value)}
                        </p>
                      </div>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>Plus tard</AlertDialogCancel>
            <AlertDialogAction onClick={replaceConflictingValues}>Remplacer et enregistrer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <InteractiveBackdrop className="-z-10" />

      

     

      <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen} className="flex flex-1 overflow-hidden">
        <Sidebar
          collections={collectionsWithCalculatedFields}
          views={views}
          dashboards={sortedDashboards}
          favorites={favorites}
          activeCollection={activeCollection}
          userRoleIds={userRoleIds}
          userId={user?.id || null}
          organizations={organizations}
          activeOrganizationId={activeOrganizationId}
          onSwitchOrganization={switchOrganization}
          onCreateOrganization={createOrganization}
          onSelectCollection={(collectionId) => {
            setShowAutomations(false);
            setActiveDashboard(null);
            setActiveCollection(collectionId);
            const lastViewId = databaseStorage.getItem(`erp_lastView_${collectionId}`);
            setActiveView(lastViewId || 'default');
            setRelationFilter({ collectionId: null, ids: [] });
          }}
          onEditCollection={(col) => {
            setEditingCollection(collections.find((entry) => entry.id === col.id) || col);
            setShowEditCollectionModal(true);
          }}
          onToggleFavoriteView={(viewId: string) => {
            setFavorites((prev) => ({
              ...prev,
              views: prev.views.includes(viewId)
                ? prev.views.filter((id) => id !== viewId)
                : [...prev.views, viewId],
            }));
          }}
          onToggleFavoriteItem={(itemId: string) => {
            setFavorites((prev) => ({
              ...prev,
              items: prev.items.includes(itemId)
                ? prev.items.filter((id) => id !== itemId)
                : [...prev.items, itemId],
            }));
          }}
          onSelectView={(collectionId: string, viewId: string) => {
            setShowAutomations(false);
            setActiveDashboard(null);
            setActiveCollection(collectionId);
            setActiveView(viewId);
            databaseStorage.setItem(`erp_lastView_${activeOrganizationId || 'default'}_${collectionId}`, viewId);
            setRelationFilter({ collectionId: null, ids: [] });
          }}
          onSelectItem={(collectionId: string, itemId: string) => {
            setShowAutomations(false);
            setActiveDashboard(null);
            const collection = collections.find((c) => c.id === collectionId);
            const item = collection?.items.find((it: any) => it.id === itemId);
            if (item) {
              setActiveCollection(collectionId);
              setEditingItem(item);
              setShowNewItemModal(true);
            }
          }}
          onSelectDashboard={(dashboardId: string) => {
            setShowAutomations(false);
            setActiveDashboard(dashboardId);
            setActiveCollection(null);
            setActiveView(null);
            setRelationFilter({ collectionId: null, ids: [] });
          }}
          onCreateDashboard={handleCreateDashboard}
          onCreateCollection={() => setShowNewCollectionModal(true)}
          onDeleteDashboard={handleDeleteDashboard}
          onDuplicateDashboard={handleDuplicateDashboard}
          onShowAutomations={() => {
            setShowAutomations(true);
            setActiveDashboard(null);
            setActiveCollection(null);
          }}
          showAutomations={showAutomations}
        />

        <SidebarInset className="min-w-0 flex-1 flex flex-col overflow-hidden bg-transparent">
           <AppHeader
            impersonatedRoleId={impersonatedRoleId}
            availableRoles={availableRoles}
            activeCollectionName={currentCollection?.name || null}
            collectionFilters={currentCollection && !activeViewConfig?.temporaryRelationView && !showAutomations && !activeDashboard && (
              <PinnedCollectionFilters
                key={currentCollection.id}
                collection={currentCollection}
                collections={collectionsWithCalculatedFields}
                canEdit={Boolean(canEdit && activeViewConfig)}
                onUpdateValue={(index, value) => updatePinnedFilters((filters) =>
                  filters.map((filter, filterIndex) => filterIndex === index ? { ...filter, value } : filter)
                )}
                onSave={(index, filter) => updatePinnedFilters((filters) => index === null
                  ? [...filters, filter]
                  : filters.map((current, filterIndex) => filterIndex === index ? filter : current))}
                onUnpin={unpinViewFilter}
              />
            )}
            dashboardTitle={!showAutomations && activeDashboardConfig ? {
              name: activeDashboardConfig.name,
              onRename: (name) => handleUpdateDashboard(activeDashboardConfig.id, { name }),
            } : undefined}
            saveStatus={canEdit ? saveStatus : undefined}
            onRetrySave={retrySave}
            socket={socket}
            onReviewConflict={itemConflicts.length ? () => setConflictOpen(true) : undefined}
            onImpersonate={impersonate}
            onShowAccessManager={() => setShowAccessManager(true)}
            onOpenCommandMenu={() => setCommandMenuOpen(true)}
            theme={theme}
            setTheme={setTheme}
          />
          {showAutomations ? (
            <Suspense fallback={<div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Chargement…</div>}>
              <AutomationsPage collections={collections} />
            </Suspense>
          ) : activeDashboard ? (
            <dashboardRegistration.Renderer
              dashboard={activeDashboardConfig}
              collections={collectionsWithCalculatedFields}
              views={views}
              onUpdate={(patch) => activeDashboard && handleUpdateDashboard(activeDashboard, patch)}
              onEdit={(item: any) => {
                const itemCollection = collections.find((col) => col.id === item.__collectionId || col.items?.some((it: any) => it.id === item.id));
                setEditingItem(item);
                setModalCollection(itemCollection || null);
                setShowNewItemModal(true);
              }}
              onViewDetail={(item: any) => {
                const itemCollection = collections.find((col) => col.id === item.__collectionId || col.items?.some((it: any) => it.id === item.id));
                setEditingItem(item);
                setModalCollection(itemCollection || null);
                setShowNewItemModal(true);
              }}
              onShowNewItemModal={(collection, item) => {
                setModalCollection(collection || null);
                setEditingItem(item || null);
                setShowNewItemModal(true);
              }}
            />
          ) : !isLoaded ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex-1 flex items-center justify-center"
            >
              <div className="text-center text-neutral-400">
                <div className="mx-auto mb-3 h-5 w-5 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
                <p>Chargement de votre espace…</p>
              </div>
            </motion.div>
          ) : !activeCollection ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="flex-1 flex items-center justify-center"
            >
              <div className="text-center">
                <h2 className="text-2xl font-bold mb-4">Aucune collection</h2>
                <p className="text-neutral-400 mb-6">Créez une nouvelle collection pour commencer</p>
                <ShinyButton onClick={() => setShowNewCollectionModal(true)}>
                  <Plus size={16} />
                  Créer une collection
                </ShinyButton>
              </div>
            </motion.div>
          ) : !currentCollection ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="flex-1 flex items-center justify-center"
            >
              <div className="text-center text-neutral-400">
                <p>Collection non accessible avec vos permissions actuelles</p>
              </div>
            </motion.div>
          ) : (
            <ViewShell>
              <ItemArchives key={currentCollection.id} collection={collections.find((entry) => entry.id === currentCollection.id) || currentCollection} canEdit={canEdit} onRestore={itemHooks.restoreItem} onDelete={itemHooks.permanentlyDeleteItem} />
              <SteamBundles key={`${activeOrganizationId}:${currentCollection.id}`} organizationId={activeOrganizationId} collection={currentCollection} collections={collections} setCollections={setCollections} groupPath={steamGroupPath} view={activeViewConfig} groups={activeViewConfig?.groups || []} properties={orderedProperties} />
              <ViewToolbar
                currentCollection={currentCollection}
                currentViews={visibleViews}
                currentViewConfig={activeViewConfig}
                activeView={activeView}
                orderedProperties={orderedProperties}
                collections={collectionsWithCalculatedFields}
                allViews={views}
                showViewSettings={showViewSettings}
                viewSettingsSection={showFilterModal ? 'filters' : showGroupModal ? 'groups' : undefined}
                filterEditor={showFilterModal && (
                  <FilterModal
                    key={editingFilterIndex ?? 'new'}
                    embedded
                    allowCollectionScope
                    scopeCollectionName={currentCollection.name}
                    properties={currentCollection?.properties || []}
                    collections={collections}
                    initialFilter={
                      editingFilterIndex !== null
                        ? activeViewConfig?.filters?.[editingFilterIndex] || null
                        : null
                    }
                    onClose={() => {
                      setShowFilterModal(false);
                      setEditingFilterIndex(null);
                      setShowViewSettings(true);
                    }}
                    onAdd={(property, operator, value, sourceCollectionId, filterMeta, collectionScope) => {
                      if (collectionScope) {
                        updatePinnedFilters((filters) => [...filters, { property, operator, value, sourceCollectionId, ...filterMeta }]);
                        if (editingFilterIndex !== null) viewHooks.removeFilter(editingFilterIndex);
                      } else if (editingFilterIndex !== null) {
                        viewHooks.updateFilter(editingFilterIndex, property, operator, value, sourceCollectionId, filterMeta);
                      } else {
                        viewHooks.addFilter(property, operator, value, sourceCollectionId, filterMeta);
                      }
                      setShowFilterModal(false);
                      setEditingFilterIndex(null);
                      setShowViewSettings(true);
                    }}
                  />
                )}
                groupEditor={showGroupModal && (
                  <GroupModal
                    key={`${activeCollection || ''}:${activeView || ''}`}
                    embedded
                    properties={orderedProperties || []}
                    collections={collectionsWithCalculatedFields || []}
                    currentGroups={activeViewConfig?.groups || []}
                    initialGroupTotalsByGroupId={activeViewConfig?.groupTotalsByGroupId || {}}
                    initialGroupDisplayModes={activeViewConfig?.groupDisplayModes || {}}
                    initialGroupDisplayColumnCounts={activeViewConfig?.groupDisplayColumnCounts || {}}
                    initialGroupTabStyleFieldIds={activeViewConfig?.groupTabStyleFieldIds || {}}
                    initialDefaultGroupDisplayMode={activeViewConfig?.groupDisplayMode || 'accordion'}
                    initialDefaultGroupDisplayColumnCount={activeViewConfig?.groupDisplayColumnCount || 3}
                    onClose={() => setShowGroupModal(false)}
                    onSave={(groups, groupTotalsByGroupId, groupDisplayModes, groupDisplayColumnCounts, groupTabStyleFieldIds) => {
                      if (!activeView) return;
                      viewHooks.updateView(activeView, {
                        groups,
                        groupTotalsByGroupId,
                        groupDisplayModes,
                        groupDisplayColumnCounts,
                        groupTabStyleFieldIds,
                        groupDisplayMode: groups[0] ? (groupDisplayModes[groups[0]] || 'accordion') : 'accordion',
                        groupDisplayColumnCount: groups[0] ? (groupDisplayColumnCounts[groups[0]] || 3) : 3,
                      });
                      setShowGroupModal(false);
                    }}
                  />
                )}
                relationFilter={effectiveRelationFilter}
                activeCollection={activeCollection}
                favorites={favorites}
                onSetActiveView={setActiveView}
                onDeleteView={viewHooks.deleteView}
                onShowNewViewModal={() => setShowNewViewModal(true)}
                onShowFilterModal={() => {
                  setEditingFilterIndex(null);
                  setShowGroupModal(false);
                  setShowViewSettings(false);
                  setShowFilterModal(true);
                }}
                onShowGroupModal={() => {
                  setShowFilterModal(false);
                  setEditingFilterIndex(null);
                  setShowViewSettings(false);
                  setShowGroupModal(true);
                }}
                onShowNewPropertyModal={() => {
                  setEditingProperty(null);
                  setShowPropertyModal(true);
                }}
                onShowNewItemModal={(prefill) => { console.log('[GroupContext] + clicked, groupContext:', groupContext, 'prefill:', prefill); if (prefill && Object.keys(prefill).length > 0) { setEditingItem(prefill); setGroupContext(prefill); } setShowNewItemModal(true); }}
                onQuickCreateItem={handleQuickCreateItem}
                onSetShowViewSettings={(show) => {
                  setShowFilterModal(false);
                  setEditingFilterIndex(null);
                  setShowGroupModal(false);
                  setShowViewSettings(show);
                }}
                onOpenCollectionSettings={(collectionId, viewId) => {
                  setShowViewSettings(false);
                  setShowGroupModal(false);
                  setShowFilterModal(false);
                  setEditingCollection(collections.find((entry) => entry.id === collectionId) || currentCollection);
                  setEditCollectionInitialTab(viewId ? 'view' : 'general');
                  setEditCollectionInitialViewId(viewId || null);
                  setShowEditCollectionModal(true);
                }}
                onToggleFieldVisibility={viewHooks.toggleFieldVisibility}
                onUpdateViewFieldOrder={viewHooks.updateViewFieldOrder}
                onSetTotalField={(fieldId: string, totalType: string | null) => {
                  if (!activeView) return;
                  const currentTotalFields = activeViewConfig?.totalFields || {};
                  const nextTotalFields = { ...currentTotalFields };
                  if (totalType === null) {
                    delete nextTotalFields[fieldId];
                  } else {
                    nextTotalFields[fieldId] = totalType;
                  }
                  viewHooks.updateView(activeView, { totalFields: nextTotalFields });
                }}
                onEditProperty={(prop) => {
                  setEditingProperty(prop);
                  setShowPropertyModal(true);
                }}
                onEditFilter={(index) => {
                  setShowGroupModal(false);
                  setShowViewSettings(false);
                  setEditingFilterIndex(index);
                  setShowFilterModal(true);
                }}
                onPinFilter={pinViewFilter}
                onRemoveFilter={viewHooks.removeFilter}
                onUpdateFilterValue={(index, newValue) => {
                  if (!activeView) return;
                  const nextFilters = [...(activeViewConfig?.filters || [])];
                  if (nextFilters[index]) {
                    nextFilters[index] = { ...nextFilters[index], value: newValue };
                    viewHooks.updateView(activeView, { filters: nextFilters });
                  }
                }}
                onClearRelationFilter={clearRelationFilter}
                onToggleFavoriteView={(viewId: string) => {
                  setFavorites((prev) => ({
                    ...prev,
                    views: prev.views.includes(viewId)
                      ? prev.views.filter((id) => id !== viewId)
                      : [...prev.views, viewId],
                  }));
                }}
                onManageViewVisibility={(viewId: string) => {
                  if (!activeCollection) return;
                  setViewVisibilityTarget({ viewId, collectionId: activeCollection });
                }}
                onEditView={(viewId: string) => {
                  setShowViewSettings(false);
                  setShowGroupModal(false);
                  setShowFilterModal(false);
                  setActiveView(viewId);
                  setEditingCollection(currentCollection);
                  setEditCollectionInitialTab('view');
                  setEditCollectionInitialViewId(viewId);
                  setShowEditCollectionModal(true);
                }}
                onDuplicateView={(viewId: string) => {
                  viewHooks.duplicateView(viewId);
                }}
                onUpdateCollectionVisibleFields={(collectionId, visibleFieldIds) => {
                  const col = collections.find((c) => c.id === collectionId);
                  if (!col) return;
                  collectionHooks.updateCollection({
                    ...col,
                    defaultVisibleFieldIds: visibleFieldIds
                  });
                }}
                onUpdateFieldGroups={(groups) => {
                  if (!activeCollection) return;
                  const collectionViews = views[activeCollection] || [];
                  setViews({
                    ...views,
                    [activeCollection]: collectionViews.map((view: any) => ({
                      ...view,
                      fieldGroups: groups,
                    })),
                  });
                }}
                onUpdateFieldGroupsLayout={(layout) => {
                  if (!activeCollection) return;
                  const collectionViews = views[activeCollection] || [];
                  setViews({
                    ...views,
                    [activeCollection]: collectionViews.map((view: any) => ({
                      ...view,
                      fieldGroupsLayout: layout,
                    })),
                  });
                }}
                onUpdateViewConfig={(updates) => {
                  if (activeView) viewHooks.updateView(activeView, updates);
                }}
                onOpenItemFromSearch={(collection, item) => {
                  setEditingItem(item);
                  setModalCollection(collection || null);
                  setShowNewItemModal(true);
                }}
              />

              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.2 }}
                    className={activeViewConfig?.type === 'layout'
                      ? 'z-[1] min-h-0 flex-1 overflow-auto p-2 sm:p-4'
                      : 'z-[1] m-2 min-h-0 shrink overflow-auto rounded-[var(--view-control-radius)] border border-black/10 bg-white/50 p-2 shadow-sm dark:border-white/10 dark:bg-black/50 sm:m-4 sm:p-4 lg:m-6 lg:p-6'}
                  >
                {activeViewRegistration.Renderer && activeViewConfig && currentCollection && (
                  <ViewRendererHost
                    key={activeViewConfig.type === 'layout' ? activeViewConfig.id : undefined}
                    view={activeViewConfig}
                    canConfigureLayout={canEdit}
                    views={activeViewConfig.type === 'layout'
                      ? Object.fromEntries(Object.entries(views).map(([id, entries]) => [id, entries.filter(canSeeView)]))
                      : views}
                    relationFilter={effectiveRelationFilter}
                    activeCollectionId={activeCollection}
                    properties={orderedProperties}
                    onUpdateView={(updates) => viewHooks.updateView(activeViewConfig.id, updates)}
                    onOpenCollectionSettings={(collectionId: string) => {
                      setShowViewSettings(false);
                      setShowGroupModal(false);
                      setShowFilterModal(false);
                      setEditingCollection(collections.find((entry) => entry.id === collectionId) || currentCollection);
                      setEditCollectionInitialTab('general');
                      setEditCollectionInitialViewId(null);
                      setShowEditCollectionModal(true);
                    }}
                    collection={currentCollection}
                    items={filteredItems}
                    favoriteItemIds={favorites.items}
                    onEdit={(item: any) => itemHooks.updateItem(item)}
                    onBulkUpdate={itemHooks.bulkUpdateItems}
                    onDelete={itemHooks.deleteItem}
                    onToggleFavoriteItem={(itemId: string) => {
                      setFavorites((prev) => ({
                        ...prev,
                        items: prev.items.includes(itemId)
                          ? prev.items.filter((id) => id !== itemId)
                          : [...prev.items, itemId],
                      }));
                    }}
                    onBulkDelete={itemHooks.bulkDeleteItems}
                    onViewDetail={(item: any, section?: 'steam-exchange' | 'cancel-steam-exchange') => {
                      const itemCollection = collectionsWithCalculatedFields.find((col) => col.id === item.__collectionId || col.items?.some((it: any) => it.id === item.id));
                      if (section && itemCollection) {
                        const cancelOnly = section === 'cancel-steam-exchange';
                        const parent = cancelOnly ? steamExchanges(itemCollection).parents.get(item.id) : undefined;
                        setSteamExchangeTarget({
                          collectionId: itemCollection.id,
                          itemId: parent?.id ?? item.id,
                          cancelOnly,
                          receivedId: parent ? item.id : undefined,
                        });
                        return;
                      }
                      setEditingItem(item);
                      setModalCollection(itemCollection || null);
                      setShowNewItemModal(true);
                    }}
                    hiddenFields={activeViewConfig?.hiddenFields || []}
                    orderedProperties={orderedProperties}
                    onReorderItems={(nextItems: any[]) => {
                      setCollections((previous) => previous.map((col) => {
                        if (col.id !== activeCollection) return col;
                        const itemsById = new Map<string, any>(col.items.map((item: any) => [item.id, item]));
                        const reordered = nextItems.map((item) => itemsById.get(item.id)).filter(Boolean);
                        const reorderedIds = new Set(reordered.map((item) => item.id));
                        let nextIndex = 0;
                        return {
                          ...col,
                          items: col.items.map((item: any) => reorderedIds.has(item.id) ? reordered[nextIndex++] : item),
                        };
                      }));
                    }}
                    onToggleField={viewHooks.toggleFieldVisibility}
                    onDeleteProperty={collectionHooks.deleteProperty}
                    onDuplicateProperty={collectionHooks.duplicateProperty}
                    onEditProperty={(prop: any) => {
                      setEditingProperty(prop);
                      setShowPropertyModal(true);
                    }}
                    collections={collectionsWithCalculatedFields}
                    onRelationChange={(prop: any, item: any, val: any) => {
                      const updatedItem = { ...item, [prop.id]: val };
                      itemHooks.updateItem(updatedItem);
                      
                      const targetCollectionId = prop.relation?.targetCollectionId;
                      if (targetCollectionId) {
                        const targetCollection = collections.find((c: any) => c.id === targetCollectionId);
                        if (targetCollection && targetCollection.__newItems) {
                          delete targetCollection.__newItems;
                        }
                      }
                    }}
                    onNavigateToCollection={handleNavigateToCollection}
                    groups={activeViewConfig?.groups || []}
                    groupDisplayMode={activeViewConfig?.groupDisplayMode || 'accordion'}
                    groupDisplayModes={activeViewConfig?.groupDisplayModes || {}}
                    groupDisplayColumnCount={activeViewConfig?.groupDisplayColumnCount || 3}
                    groupDisplayColumnCounts={activeViewConfig?.groupDisplayColumnCounts || {}}
                    groupTabStyleFieldIds={activeViewConfig?.groupTabStyleFieldIds || {}}
                    groupTotalsByGroupId={activeViewConfig?.groupTotalsByGroupId || {}}
                    onShowNewItemModalForCollection={(collection, item) => {
                      setModalCollection(collection);
                      setEditingItem(item || null);
                      setShowNewItemModal(true);
                    }}
                    onShowNewItemModal={(prefill?: Record<string, any>) => { if (prefill && Object.keys(prefill).length > 0) { setEditingItem(prefill); setGroupContext(prefill); } setShowNewItemModal(true); }}
                    onGroupContextChange={(prefill: Record<string, any> | null, groupPath?: string) => { setSteamGroupPath(groupPath || ''); console.log('[GroupContext] set from TableView:', prefill); setGroupContext(prefill); }}
                    onQuickCreateItem={handleQuickCreateItem}
                    initialSortState={activeViewConfig?.tableSortState || { column: null, direction: 'asc' }}
                    onSortStateChange={(state: { column: string | null; direction: 'asc' | 'desc' }) => {
                      if (!activeView) return;
                      viewHooks.updateView(activeView, { tableSortState: state });
                    }}
                    initialExpandedGroups={activeViewConfig?.expandedGroups}
                    onExpandedGroupsChange={(groupPaths: string[]) => {
                      if (!activeView) return;
                      viewHooks.updateView(activeView, { expandedGroups: groupPaths });
                    }}
                    totalFields={activeViewConfig?.totalFields || {}}
                    onBulkImportItad={isSteamPluginActive ? handleBulkImportItad : undefined}
                    onReorderField={viewHooks.updateViewFieldOrder}
                    cardStyleFieldId={
                      activeViewConfig?.cardColorFieldId ||
                      activeViewConfig?.cardIconFieldId ||
                      activeViewConfig?.cardStyleFieldId
                    }
                    cardColumns={activeViewConfig?.cardColumns || 'auto'}
                  />
                )}
              </motion.div>
                </ContextMenuTrigger>
                <ContextMenuContent className="min-w-[200px]">
                  <ContextMenuItem
                    onSelect={() => {
                      if (!canEdit) return;
                      setShowNewItemModal(true);
                    }}
                    className={!canEdit ? 'opacity-60 pointer-events-none' : ''}
                  >
                    <Plus size={14} className="mr-2 text-emerald-400" />
                    <span>{currentCollection?.name ? `Nouveau ${currentCollection.name}` : 'Nouvel élément'}</span>
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    onSelect={() => {
                      if (!canEdit) return;
                      handleQuickCreateItem();
                    }}
                    className={!canEdit ? 'opacity-60 pointer-events-none' : ''}
                  >
                    <Zap size={14} className="mr-2 text-amber-400" />
                    <span>Création rapide</span>
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            </ViewShell>
          )}
        </SidebarInset>
      </SidebarProvider>

      <CommandMenu
        open={commandMenuOpen}
        onOpenChange={setCommandMenuOpen}
        collections={collections}
        views={views}
        dashboards={sortedDashboards}
        organizations={organizations}
        activeOrganizationId={activeOrganizationId}
        theme={theme}
        onSelectCollection={(collectionId) => {
          setShowAutomations(false);
          setActiveDashboard(null);
          setActiveCollection(collectionId);
          const lastViewId = databaseStorage.getItem(`erp_lastView_${collectionId}`);
          setActiveView(lastViewId || 'default');
          setRelationFilter({ collectionId: null, ids: [] });
        }}
        onSelectView={(collectionId, viewId) => {
          setShowAutomations(false);
          setActiveDashboard(null);
          setActiveCollection(collectionId);
          setActiveView(viewId);
          databaseStorage.setItem(`erp_lastView_${activeOrganizationId || 'default'}_${collectionId}`, viewId);
          setRelationFilter({ collectionId: null, ids: [] });
        }}
        onSelectDashboard={(dashboardId) => {
          setShowAutomations(false);
          setActiveDashboard(dashboardId);
          setActiveCollection(null);
          setActiveView(null);
          setRelationFilter({ collectionId: null, ids: [] });
        }}
        onSelectItem={(collectionId, itemId) => {
          setShowAutomations(false);
          setActiveDashboard(null);
          const collection = collections.find((c) => c.id === collectionId);
          const item = collection?.items.find((it: any) => it.id === itemId);
          if (item) {
            setActiveCollection(collectionId);
            setEditingItem(item);
            setShowNewItemModal(true);
          }
        }}
        onCreateCollection={() => setShowNewCollectionModal(true)}
        onCreateDashboard={handleCreateDashboard}
        onSwitchOrganization={switchOrganization}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onLogout={logout}
        onShowAutomations={() => {
          setShowAutomations(true);
          setActiveDashboard(null);
          setActiveCollection(null);
        }}
      />

      {showNewCollectionModal && (
        <Suspense fallback={<div role="status">Chargement…</div>}><NewCollectionModal
          onClose={() => setShowNewCollectionModal(false)}
          onSave={(name, icon, color) => {
            collectionHooks.addCollection(name, icon, color);
            setShowNewCollectionModal(false);
          }}
        /></Suspense>
      )}
      {showEditCollectionModal && editingCollection && (
        <Suspense fallback={<div role="status">Chargement…</div>}><EditCollectionModal
          onClose={() => {
            setShowEditCollectionModal(false);
            setEditingCollection(null);
            setEditCollectionInitialTab('general');
            setEditCollectionInitialViewId(null);
          }}
          onSave={(updatedCollection) => {
            collectionHooks.updateCollection(updatedCollection);
            setShowEditCollectionModal(false);
            setEditingCollection(null);
            setEditCollectionInitialTab('general');
            setEditCollectionInitialViewId(null);
          }}
          onAddField={(collectionId) => {
            setReopenCollectionSettingsId(collectionId);
            setEditCollectionInitialTab('fields');
            setEditCollectionInitialViewId(null);
            setActiveCollection(collectionId);
            setEditingProperty(null);
            setShowPropertyModal(true);
          }}
          onDelete={(collectionId) => {
            collectionHooks.deleteCollection(collectionId);
            setShowEditCollectionModal(false);
          }}
          renderPluginSettings={(collection, onChange) => <SteamCollectionSettings collection={collection} collections={collections} onChange={onChange} />}
          collections={collections}
          views={sessionViews[editingCollection.id] || []}
          activeViewId={activeCollection === editingCollection.id ? activeView : null}
          initialTab={editCollectionInitialTab}
          initialViewId={editCollectionInitialViewId}
          onUpdateView={(viewId, updates) => viewHooks.updateView(viewId, updates)}
          onUpdateCollectionVisibleFields={(collectionId, visibleFieldIds) => {
            const targetCollection = collections.find((entry) => entry.id === collectionId);
            if (!targetCollection) return;
            collectionHooks.updateCollection({ ...targetCollection, defaultVisibleFieldIds: visibleFieldIds });
          }}
          collection={editingCollection}
        /></Suspense>
      )}
      {viewVisibilityTarget && (
        <ViewVisibilityModal
          view={
            views[viewVisibilityTarget.collectionId]?.find(
              (v: any) => v.id === viewVisibilityTarget.viewId
            )
          }
          roles={availableRoles}
          users={availableUsers}
          onClose={() => setViewVisibilityTarget(null)}
          onSave={(roleIds, userIds) => {
            viewHooks.updateViewVisibility(viewVisibilityTarget.viewId, roleIds, userIds);
            setViewVisibilityTarget(null);
          }}
        />
      )}
      {showPropertyModal && activeCollection && (
        <Suspense fallback={<div role="status">Chargement…</div>}><PropertyModal
          nested={showViewSettings || showFilterModal || showGroupModal}
          onClose={() => {
            setShowPropertyModal(false);
            setEditingProperty(null);
          }}
          onSave={(property) => {
            if (editingProperty) {
              // Modification
              collectionHooks.updateProperty(property);
            } else {
              // Création
              collectionHooks.addProperty(property);
            }
            setShowPropertyModal(false);
            setEditingProperty(null);
          }}
          onOptionsChange={(options) => {
            if (!editingProperty || !activeCollection) return;
            setCollections(previous => previous.map(collection => collection.id !== activeCollection ? collection : {
              ...collection,
              properties: collection.properties.map((field: any) => field.id === editingProperty.id ? { ...field, options } : field),
            }));
            setEditingProperty((previous: any) => previous ? { ...previous, options } : previous);
          }}
          property={editingProperty}
          collections={collections}
          currentCollectionId={activeCollection || ''}
        /></Suspense>
      )}
      {steamExchangeTarget && (() => {
        const collection = collections.find((entry) => entry.id === steamExchangeTarget.collectionId);
        const item = collection?.items.find((entry: Item) => entry.id === steamExchangeTarget.itemId);
        if (!collection || !item) return null;
        return <SteamExchangeDialog
          key={item.id}
          collection={collection}
          item={item}
          bundleField={getSteamBundleConfig(collections).bundleRelationPropertyId}
          cancelOnly={steamExchangeTarget.cancelOnly}
          receivedId={steamExchangeTarget.receivedId}
          onClose={() => setSteamExchangeTarget(null)}
          onSave={(ids, drafts) => {
            itemHooks.saveItem({ ...item, [STEAM_EXCHANGE_FIELD]: ids }, item, collection.id, drafts);
            setSteamExchangeTarget(null);
          }}
        />;
      })()}
      {showNewItemModal && (
        <Suspense fallback={<div role="status">Chargement…</div>}><NewItemModal
          onNavigateToCollection={(collectionId, linkedIds) => {
            handleNavigateToCollection(collectionId, linkedIds);
            setShowNewItemModal(false);
            setEditingItem(null);
            setModalCollection(null);
          }}
          preparePluginItem={preparePluginItem}
          renderPluginBanner={(collection, item) => <SteamItemBanner collection={collection} item={item} />}
          renderPluginActions={(collection, item) => <SteamBundlePublishButton collection={collection} item={item} collections={collections} />}
          collection={modalCollection || currentCollection!}
          collections={collections}
          favorites={favorites}
          orderedProperties={(() => {
            const col = modalCollection || currentCollection;
            if (!col) return [];
            const view = views[col.id]?.find((v: any) => v.id === activeView);
            if (!Array.isArray(view?.fieldOrder)) return col.properties;
            const orderedIds = new Set(view.fieldOrder);
            const orderedProperties = view.fieldOrder
              .map((fid: string) => col.properties.find((p: any) => p.id === fid))
              .filter(Boolean);
            const newlyAddedProperties = col.properties.filter((p: any) => !orderedIds.has(p.id));
            return [...orderedProperties, ...newlyAddedProperties];
          })()}
          onClose={() => {
            setShowNewItemModal(false);
            setEditingItem(null);
            setModalCollection(null);
          }}
          onSave={(item) => {
            // Correction : toujours utiliser __collectionId pour cibler la collection choisie dans la modale
            const colId = item.__collectionId || (modalCollection && modalCollection.id) || (currentCollection && currentCollection.id);
            // On mémorise la dernière collection utilisée pour la préselection
            setModalCollection(collections.find(c => c.id === colId) || null);
            // On retire __collectionId de l'objet avant sauvegarde réelle (pour ne pas polluer les données)
            const { __collectionId, __steamExchangeDrafts, ...itemToSave } = item;
            itemHooks.saveItem(itemToSave, editingItem, colId, __steamExchangeDrafts);
            setShowNewItemModal(false);
            setEditingItem(null);
            // setModalCollection(null); // On ne reset plus pour garder la préselection
          }}
          onDelete={(itemId) => {
            const colId = (editingItem && editingItem.__collectionId)
              || (modalCollection && modalCollection.id)
              || (currentCollection && currentCollection.id);
            if (!colId) return;
            itemHooks.deleteItem(itemId, colId);
            setShowNewItemModal(false);
            setEditingItem(null);
          }}
          onSaveAndStay={(item) => {
            const colId = item.__collectionId || (modalCollection && modalCollection.id) || (currentCollection && currentCollection.id);
            setModalCollection(collections.find(c => c.id === colId) || null);
            const { __collectionId, __steamExchangeDrafts, ...itemToSave } = item;
            itemHooks.saveItem(itemToSave, editingItem, colId, __steamExchangeDrafts);
            setEditingItem({ ...itemToSave, __collectionId: colId });
          }}
          editingItem={editingItem}
          groupContext={groupContext}
          fieldGroups={newItemFieldGroups}
          fieldGroupsLayout={newItemFieldGroupsLayout}
          onToggleFavoriteItem={(itemId: string) => {
            setFavorites((prev) => ({
              ...prev,
              items: prev.items.includes(itemId)
                ? prev.items.filter((id) => id !== itemId)
                : [...prev.items, itemId],
            }));
          }}
          onOpenRelatedItem={(targetCollection, targetItem) => {
            setModalCollection(targetCollection || null);
            setEditingItem(targetItem || null);
            setShowNewItemModal(true);
          }}
        /></Suspense>
      )}
      {showNewViewModal && (
        <Suspense fallback={<div role="status">Chargement…</div>}><NewViewModal
          collection={currentCollection}
          availableViews={currentCollection ? (views[currentCollection.id] || []) : []}
          collections={collections}
          allViews={views}
          onClose={() => setShowNewViewModal(false)}
          mode="create"
          onSave={(name, type, config) => {
            if (!type) return;
            viewHooks.addView(name, type, config);
            setShowNewViewModal(false);
          }}
        /></Suspense>
      )}
      {viewVisibilityTarget && (
        <ViewVisibilityModal
          view={(views[viewVisibilityTarget.collectionId] || []).find(
            (v) => v.id === viewVisibilityTarget.viewId
          )}
          roles={availableRoles}
          users={availableUsers}
          onClose={() => setViewVisibilityTarget(null)}
          onSave={(roleIds, userIds) => {
            viewHooks.updateViewVisibility(viewVisibilityTarget.viewId, roleIds, userIds);
            setViewVisibilityTarget(null);
          }}
        />
      )}
      {showAccessManager && canManagePermissions && (
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Chargement…</div>}>
              <AccessManager
                collections={collections}
                dashboards={dashboards}
                onClose={() => setShowAccessManager(false)}
                onUpdateDashboards={(nextDashboards) => setDashboards(nextDashboards)}
                onSaveSteamExchangeLabels={(collectionId, labels) => {
                  setCollections((current) => current.map((collection) =>
                    collection.id === collectionId
                      ? { ...collection, plugins: { ...collection.plugins, steam: { ...collection.plugins?.steam, ...labels } } }
                      : collection,
                  ));
                }}
                onImportCollections={(importedData) => {
                // Supporte l'ancien format (array) ou le nouveau (objet)
                let collectionsToImport = importedData;
                let favoritesToImport = undefined;
                let rolesToImport = undefined;
                let usersToImport = undefined;
                if (Array.isArray(importedData)) {
                  collectionsToImport = importedData;
                } else if (
                  typeof importedData === 'object' &&
                  importedData !== null &&
                  'collections' in importedData
                ) {
                  const dataObj = importedData as {
                    collections?: any[];
                    favorites?: any;
                    roles?: any[];
                    users?: any[];
                  };
                  collectionsToImport = dataObj.collections || [];
                  favoritesToImport = dataObj.favorites;
                  rolesToImport = dataObj.roles;
                  usersToImport = dataObj.users;
                }
                setCollections(collectionsToImport);
                // Générer les vues par défaut si absentes pour éviter undefined
                const newViews: Record<string, any[]> = {};
                collectionsToImport.forEach((col: any) => {
                  if (Array.isArray(col.views)) {
                    newViews[col.id] = col.views;
                  } else {
                    newViews[col.id] = [
                      {
                        id: 'default',
                        name: 'Vue par défaut',
                        type: 'table',
                        hiddenFields: [],
                        filters: [],
                        groups: [],
                        groupBy: null,
                        dateProperty: null,
                      },
                    ];
                  }
                });
                setViews(newViews);
                if (
                  favoritesToImport &&
                  typeof favoritesToImport === 'object' &&
                  Array.isArray(favoritesToImport.views) &&
                  Array.isArray(favoritesToImport.items)
                ) {
                  setFavorites(favoritesToImport);
                } else {
                  setFavorites({ views: [], items: [] });
                }
                if (Array.isArray(rolesToImport)) setAvailableRoles(rolesToImport);
                if (Array.isArray(usersToImport)) setAvailableUsers(usersToImport);
                setActiveCollection(null);
                setActiveView(null);
                setActiveDashboard(null);
                setRelationFilter({ collectionId: null, ids: [] });
                alert('Données importées !');
              }}
              />
            </Suspense>
      )}
    </div>
    </ItemImageRendererProvider>
    </SelectOptionsContext.Provider>
  );
};

export default App;
