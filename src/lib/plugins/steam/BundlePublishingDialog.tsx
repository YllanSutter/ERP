import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { useCanEdit } from '@/lib/hooks/useCanEdit';
import { pluginManager } from '@/lib/plugins';
import { getSteamBundleConfig } from './collectionRoles';
import { bundleTitle } from './bundles';
import { bundleRequest, STEAM_API } from './bundleApi';
import { BundleGroupedList } from './BundleGroupedList';
import {
  SettingsBody,
  SettingsHint,
  SettingsSectionTitle,
  SettingsSheet,
} from '@/components/ui/settings-panel';
import { Button } from '@/components/ui/button';
import { ExternalLink, Globe, RefreshCw } from 'lucide-react';

export function BundlePublishingContent({ bundles, collections, scheme, bundleId }: any) {
  const [own, setOwn] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    bundleRequest('bundles/publications')
      .then((data) => {
        if (active) setOwn(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      setOwn(await bundleRequest('bundles/publications'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const items = bundleId ? bundles.items.filter((b: any) => b.id === bundleId) : bundles.items;
  const renderItems = (rows: any[]) => (
    <div className="space-y-2">
      {rows.map((b) => {
        const published = own.find((p) => p.bundle_id === b.id);
        return (
          <article key={b.id} className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{bundleTitle(bundles, b)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {published
                    ? `${published.gameCount ?? 0} jeux partagés`
                    : 'Ce bundle n’est pas encore public.'}
                  {published?.excludedGameCount > 0
                    ? ` · ${published.excludedGameCount} jeux sans identifiant exclus`
                    : ''}
                </p>
              </div>
              <span className="rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                {published ? 'Public' : 'Privé'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await bundleRequest(`bundles/${encodeURIComponent(b.id)}/publish`, {
                      method: 'POST',
                    });
                  })
                }
              >
                {published && <RefreshCw size={14} />}
                {published ? 'Actualiser' : 'Rendre public'}
              </Button>
              {published && (
                <>
                  <Button type="button" variant="outline" size="sm" asChild>
                    <a
                      href={`${STEAM_API}/public-bundles/${published.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={14} />
                      Lien public
                    </a>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await bundleRequest(`bundles/publications/${published.id}`, {
                          method: 'DELETE',
                        });
                      })
                    }
                  >
                    Rendre privé
                  </Button>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
  return (
    <div className="space-y-4">
      <SettingsSectionTitle>Publications</SettingsSectionTitle>
      <SettingsHint>
        Les publications se mettent à jour après les sauvegardes du bundle ou de ses jeux. Seuls les
        jeux avec un Steam App ID valide sont partagés ; les champs secrets et autres relations sont
        exclus.
      </SettingsHint>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {busy && <p className="text-sm text-muted-foreground">Chargement des publications…</p>}
      {bundleId ? (
        renderItems(items)
      ) : (
        <BundleGroupedList
          items={items}
          bundles={bundles}
          collections={collections}
          scheme={scheme}
          storageId={`steam-publish:${bundles.id}`}
          renderItems={renderItems}
        />
      )}
    </div>
  );
}

export function BundlePublishingDialog({ bundles, collections, scheme, bundleId, onClose }: any) {
  return (
    <SettingsSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Publier un bundle"
      description="Gérer les publications publiques de vos bundles."
      icon={Globe}
    >
      <SettingsBody>
        <BundlePublishingContent
          bundles={bundles}
          collections={collections}
          scheme={scheme}
          bundleId={bundleId}
        />
      </SettingsBody>
    </SettingsSheet>
  );
}

/** Small integration point for an existing bundle's item sheet. */
export function SteamBundlePublishButton({ collection, item, collections }: any) {
  const { activeOrganizationId } = useAuth();
  const canEdit = useCanEdit(collection?.id);
  const [open, setOpen] = useState(false);
  const config = getSteamBundleConfig(collections);
  if (
    !item?.id ||
    collection?.id !== config.bundlesCollectionId ||
    !activeOrganizationId ||
    !canEdit ||
    !pluginManager.isPluginActive(activeOrganizationId, 'steam')
  )
    return null;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        Publication du bundle
      </Button>
      {open && (
        <BundlePublishingDialog
          key={activeOrganizationId}
          bundles={collection}
          collections={collections}
          bundleId={item.id}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
