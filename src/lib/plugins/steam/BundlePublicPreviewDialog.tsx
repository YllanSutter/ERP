import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { bundleRequest } from './bundleApi';
import { getSteamAppId, getSteamDisplayName } from './steamUtils';
import { SteamImage } from './SteamImage';

export function PublicBundleGamesTable({ snapshot }: { snapshot: any }) {
  const steamProperty = snapshot.gameProperties?.find((property: any) => property.type === 'steam');
  const games = Array.isArray(snapshot.games) ? snapshot.games : [];

  if (!games.length) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Aucun jeu dans ce bundle.</p>;
  }

  return (
    <div className="max-h-[55dvh] overflow-auto rounded-md border">
      <table className="w-full min-w-[28rem] text-sm">
        <thead className="sticky top-0 bg-muted">
          <tr className="border-b text-left">
            <th scope="col" className="px-3 py-2 font-medium">Jeu</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Steam App ID</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {games.map((game: any, index: number) => {
            const steamValue = steamProperty ? game[steamProperty.id] : null;
            const appId = getSteamAppId(steamValue);
            const name = getSteamDisplayName(steamValue) || (appId ? `Jeu ${appId}` : 'Jeu sans nom');
            return (
              <tr key={`${appId ?? 'game'}-${index}`}>
                <td className="px-3 py-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded bg-muted">
                      {appId ? <SteamImage appid={appId} alt="" className="h-full w-full object-cover" /> : null}
                    </span>
                    <span className="min-w-0 break-words font-medium">{name}</span>
                  </div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                  {appId ?? '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function BundlePublicPreviewDialog({
  publication,
  onOpenChange,
  onImport,
  canImport,
  importing,
}: {
  publication: { id: string; title: string; gameCount: number };
  onOpenChange: (open: boolean) => void;
  onImport: (snapshot: any) => void;
  canImport: boolean;
  importing: boolean;
}) {
  const [snapshot, setSnapshot] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    bundleRequest(`public-bundles/${encodeURIComponent(publication.id)}?format=json`)
      .then((data) => {
        if (active) setSnapshot(data);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [publication]);

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-3xl overflow-hidden">
        <DialogHeader className="pr-7 text-left">
          <DialogTitle>{publication.title || 'Bundle Steam'}</DialogTitle>
          <DialogDescription>
            {publication.gameCount ?? 0} jeux dans ce bundle public.
          </DialogDescription>
        </DialogHeader>
        {loading && <p className="py-8 text-center text-sm text-muted-foreground">Chargement des jeux…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {snapshot && !loading && <PublicBundleGamesTable snapshot={snapshot} />}
        {canImport && (
          <DialogFooter>
            <Button
              type="button"
              disabled={!snapshot || loading || importing}
              onClick={() => {
                if (snapshot) onImport(snapshot);
              }}
            >
              Importer les jeux
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
