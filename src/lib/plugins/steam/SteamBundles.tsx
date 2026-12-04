import { useItems } from '@/lib/hooks/useItems';
import { getSteamBundleConfig } from './collectionRoles';
import { useEffect, useRef, useState } from 'react';
import { pluginManager } from '@/lib/plugins';
import { useCanEdit } from '@/lib/hooks/useCanEdit';
import { bundleGroupPrefill, bundleTitleProperty, importBundle } from './bundles';
import {
  activeBundleGroupPath,
  bundleGroupScheme,
  publicBundleGroupValues,
} from './bundleGrouping';
import { BundleGroupedList } from './BundleGroupedList';
import { BundlePublishingContent } from './BundlePublishingDialog';
import { BundlePublicPreviewDialog } from './BundlePublicPreviewDialog';
import { bundleRequest, loadPublicBundles } from './bundleApi';
import EditableProperty from '@/components/fields/EditableProperty';
import {
  SettingsHint,
  SettingsLabel,
  SettingsSectionTitle,
  SettingsSheet,
  SettingsTabContent,
  SettingsTabs,
} from '@/components/ui/settings-panel';
import { IconButton } from '@/components/ui/icon-button';
import { Button } from '@/components/ui/button';
import { Download, Folder, Globe, Plus, RefreshCw } from 'lucide-react';

export function SteamBundles({
  organizationId,
  collection,
  collections,
  setCollections,
  groupPath,
  groups,
  properties,
  view = {},
}: any) {
  const latestCollections = useRef(collections);
  useEffect(() => {
    latestCollections.current = collections;
  }, [collections]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [, redraw] = useState(0);
  useEffect(() => {
    const refresh = () => redraw((v) => v + 1);
    window.addEventListener('steam-config-changed', refresh);
    return () => window.removeEventListener('steam-config-changed', refresh);
  }, []);
  const config = getSteamBundleConfig(collections);
  const games = collections.find((c: any) => c.id === config.gamesCollectionId);
  const bundles = collections.find((c: any) => c.id === config.bundlesCollectionId);
  const { saveItem } = useItems(collections, setCollections, bundles?.id || null);
  const canGames = useCanEdit(games?.id);
  const canBundles = useCanEdit(bundles?.id);
  const [openingPath, setOpeningPath] = useState('');
  const [mode, setMode] = useState<'create' | 'import' | 'publish'>(
    canBundles && collection.id === games?.id ? 'create' : 'import',
  );
  const [panelOpen, setPanelOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [publicBundles, setPublicBundles] = useState<any[]>([]);
  const [previewBundle, setPreviewBundle] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (
    !organizationId ||
    !pluginManager.isPluginActive(organizationId, 'steam') ||
    !games ||
    !bundles ||
    ![games.id, bundles.id].includes(collection.id)
  )
    return null;
  const scheme = bundleGroupScheme(groups, properties, collection, bundles, view, openingPath);
  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const importSnapshot = (snapshot: any) => {
    if (!alive.current) return;
    setCollections(importBundle(snapshot, latestCollections.current, config));
    setPreviewBundle(null);
    setPanelOpen(false);
  };
  const prepareDraft = (path: string) => {
    setDraft(bundleGroupPrefill(path, groups, properties, games, bundles));
  };
  const selectTab = (tab: string) => {
    if (tab !== 'create' && tab !== 'import' && tab !== 'publish') return;
    const changed = tab !== mode;
    const path = activeBundleGroupPath(collection.id, groups, groupPath);
    setMode(tab);
    setOpeningPath(path);
    if (changed) setError('');
    if (tab === 'create' && changed) prepareDraft(path);
    if (tab === 'import' && changed) {
      setPublicBundles([]);
      void run(async () => setPublicBundles(await loadPublicBundles()));
    }
  };
  const tabItems = [
    ...(canBundles && collection.id === games.id
      ? [{ id: 'create', label: 'Créer', icon: Plus }]
      : []),
    { id: 'import', label: 'Importer', icon: Download },
    ...(canBundles ? [{ id: 'publish', label: 'Publier', icon: Globe }] : []),
  ];
  const renderPublicItems = (rows: any[]) => (
    <div className="space-y-2">
      {rows.map((row) => {
        const b = row.publication;
        return (
          <article key={b.id} className="space-y-3 rounded-lg border p-3">
            <div>
              <p className="font-medium">{b.title}</p>
              <p className="text-xs text-muted-foreground">{b.gameCount} jeux</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPreviewBundle(b)}
              >
                Voir le bundle
              </Button>
              {canGames && canBundles && (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const snapshot = await bundleRequest(`public-bundles/${b.id}?format=json`);
                      importSnapshot(snapshot);
                    })
                  }
                >
                  Importer les jeux
                </Button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
  return (
    <SettingsSheet
      open={panelOpen}
      onOpenChange={(open) => {
        setPanelOpen(open);
        if (open) {
          const path = activeBundleGroupPath(collection.id, groups, groupPath);
          setOpeningPath(path);
          if (mode === 'create') {
            prepareDraft(path);
            setError('');
          }
          if (mode === 'import') {
            setPublicBundles([]);
            void run(async () => setPublicBundles(await loadPublicBundles()));
          }
        }
      }}
      title="Bundles Steam"
      description="Créer, importer ou publier des bundles."
      icon={Folder}
      trigger={
        <IconButton label="Actions des bundles Steam" className="h-8 w-8 rounded-md">
          <Folder size={14} />
        </IconButton>
      }
    >
      <SettingsTabs
        value={mode}
        onValueChange={selectTab}
        label="Actions des bundles Steam"
        items={tabItems}
      >
        {tabItems.some((tab) => tab.id === 'create') && (
          <SettingsTabContent value="create" className="w-full min-w-0 overflow-x-hidden">
            <div className="w-full min-w-0 space-y-4 p-2">
              <SettingsSectionTitle>Créer un bundle</SettingsSectionTitle>
              <SettingsHint>
                {pluginManager.getPluginConfig(organizationId, 'steam').bundlesPublicByDefault ===
                true
                  ? 'Le bundle sera publié après sa création et actualisé avec les jeux ajoutés.'
                  : 'Le bundle restera privé. Vous pourrez le publier depuis l’onglet Publier.'}
              </SettingsHint>
              {error && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {bundles.properties
                  .filter(
                    (p: any) =>
                      [
                        'text',
                        'number',
                        'date',
                        'select',
                        'multiselect',
                        'multi_select',
                        'checkbox',
                        'relation',
                      ].includes(p.type) &&
                      !p.isRelationLinkedColumn &&
                      p.relation?.targetCollectionId !== games.id,
                  )
                  .map((p: any) => (
                    <label key={p.id} className="grid gap-1.5">
                      <SettingsLabel className="!text-sm !font-semibold !text-foreground">
                        {p.name}
                      </SettingsLabel>
                      <EditableProperty
                        property={p}
                        value={draft[p.id]}
                        onChange={(value: any) => setDraft((prev) => ({ ...prev, [p.id]: value }))}
                        collections={collections}
                        collection={bundles}
                        currentItem={draft}
                        fullWidth
                        onRelationChange={(property, _item, value) =>
                          setDraft((prev) => ({ ...prev, [property.id]: value }))
                        }
                      />
                    </label>
                  ))}
              </div>
              <Button
                type="button"
                className="w-full"
                disabled={busy}
                onClick={() => {
                  const title = bundleTitleProperty(bundles);
                  if (!title || !String(draft[title.id] || '').trim()) {
                    setError('Renseignez le nom du bundle (champ texte).');
                    return;
                  }
                  saveItem(draft, null, bundles.id);
                  setPanelOpen(false);
                }}
              >
                Créer le bundle
              </Button>
            </div>
          </SettingsTabContent>
        )}
        <SettingsTabContent value="import" className="w-full min-w-0 overflow-x-hidden">
          <div className="w-full min-w-0 space-y-5">
            {error && (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            {canGames && canBundles && (
              <div className="space-y-2">
                <SettingsSectionTitle>Importer un fichier</SettingsSectionTitle>
                <SettingsHint>Fichier JSON de bundle, jusqu’à 5 Mo.</SettingsHint>
                <input
                  type="file"
                  accept="application/json,.json"
                  className="w-full cursor-pointer rounded-md border border-input bg-background p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file)
                      void run(async () => {
                        if (file.size > 5_000_000) throw new Error('Fichier trop volumineux.');
                        importSnapshot(JSON.parse(await file.text()));
                      });
                    e.target.value = '';
                  }}
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <SettingsSectionTitle className="!m-0">Catalogue public</SettingsSectionTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void run(async () => setPublicBundles(await loadPublicBundles()))}
              >
                <RefreshCw size={14} />
                Actualiser
              </Button>
            </div>
            <SettingsHint>
              Le catalogue respecte les groupes sélectionnés dans la vue. Les jeux existants sont
              reconnus par leur identifiant Steam ; les champs de même nom et type sont repris.
            </SettingsHint>
            {busy && <p className="text-sm text-neutral-500">Chargement…</p>}
            <BundleGroupedList
              items={publicBundles.map((b) => publicBundleGroupValues(b, bundles))}
              bundles={bundles}
              collections={collections}
              scheme={scheme}
              storageId={`steam-import:${bundles.id}`}
              renderItems={renderPublicItems}
            />
          </div>
        </SettingsTabContent>
        {canBundles && (
          <SettingsTabContent value="publish" className="w-full min-w-0 overflow-x-hidden">
            <div className="w-full min-w-0">
              <BundlePublishingContent bundles={bundles} collections={collections} scheme={scheme} />
            </div>
          </SettingsTabContent>
        )}
      </SettingsTabs>
      {previewBundle && (
        <BundlePublicPreviewDialog
          key={previewBundle.id}
          publication={previewBundle}
          canImport={canGames && canBundles}
          importing={busy}
          onImport={(snapshot) => void run(async () => importSnapshot(snapshot))}
          onOpenChange={(open) => {
            if (!open) setPreviewBundle(null);
          }}
        />
      )}
    </SettingsSheet>
  );
}
