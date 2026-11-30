import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Moon, Sun, LogOut, Shield, Search, Command, Pencil, Sparkles } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/auth/AuthProvider';
import { useCanManagePermissions } from '@/lib/hooks/useCanEdit';
import type { Socket } from 'socket.io-client';
import type { SaveStatus } from '@/lib/saveQueue';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useAnimatedBackdrop } from '@/lib/hooks/useAnimatedBackdrop';
import { IconButton } from '@/components/ui/icon-button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface AppHeaderProps {
  impersonatedRoleId: string | null;
  availableRoles: any[];
  collectionFilters?: React.ReactNode;
  activeCollectionName?: string | null;
  dashboardTitle?: { name: string; onRename: (name: string) => void };
  saveStatus?: SaveStatus;
  onRetrySave?: () => void;
  socket: Socket | null;
  onReviewConflict?: () => void;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  onImpersonate: (roleId: string | null) => void;
  onShowAccessManager: () => void;
  onOpenCommandMenu?: () => void;
}

const AppHeader: React.FC<AppHeaderProps> = ({
  impersonatedRoleId,
  availableRoles,
  activeCollectionName,
  collectionFilters,
  dashboardTitle,
  saveStatus,
  onRetrySave,
  socket,
  onReviewConflict,
  onImpersonate,
  theme,
  setTheme,
  onShowAccessManager,
  onOpenCommandMenu,
}) => {
  const { user, logout, isAdminBase } = useAuth();
  const { enabled: backdropEnabled, toggle: toggleBackdrop } = useAnimatedBackdrop();
  // Hook de permissions
  const canManagePermissions = useCanManagePermissions();

  const [connectedUsers, setConnectedUsers] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    setConnectedUsers([]);
    if (!socket) return;
    const clearPresence = () => setConnectedUsers([]);
    socket.on('usersConnected', setConnectedUsers);
    socket.on('disconnect', clearPresence);
    socket.emit('whoIsConnected');
    return () => {
      socket.off('usersConnected', setConnectedUsers);
      socket.off('disconnect', clearPresence);
    };
  }, [socket]);

  // Génère une couleur de fond pseudo-aléatoire à partir de l'id utilisateur
  function getUserColor(id: string) {
    // Palette pastel
    const colors = [
      '#f87171', // rouge
      '#fbbf24', // jaune
      '#34d399', // vert
      '#60a5fa', // bleu
      '#a78bfa', // violet
      '#f472b6', // rose
      '#38bdf8', // cyan
      '#facc15', // or
      '#fb7185', // rose foncé
      '#4ade80', // vert clair
    ];
    let hash = 0;
    for (let i = 0; i < id.length; i++) {
      hash = id.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }

  const saveStatusLabel = saveStatus
    ? ({ loading: 'Chargement…', pending: 'En attente', saving: 'Enregistrement…', saved: 'Enregistré', retrying: 'En attente · nouvel essai', conflict: 'Conflit · non enregistré', 'too-large': 'Taille dépassée · non enregistré' } as const)[saveStatus]
    : '';
  const saveStatusDescription = saveStatus === 'too-large'
    ? 'Les données dépassent la limite du serveur. Augmentez JSON_BODY_LIMIT puis redémarrez le serveur. Gardez cette page ouverte pour conserver les modifications en attente.'
    : saveStatus === 'conflict'
      ? 'Une autre session a modifié les données. Vos modifications locales ne sont pas enregistrées. Gardez cette page ouverte pour les récupérer.'
      : saveStatus === 'retrying'
        ? 'Serveur indisponible ou enregistrement échoué. Nouvelle tentative automatique ; gardez cette page ouverte.'
        : '';

  return (
    <motion.div
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="border-b border-black/10 dark:border-white/5 backdrop-blur lg:px-4 px-2 py-2 flex items-center justify-between"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <TooltipProvider delayDuration={500}>
          <Tooltip>
            <TooltipTrigger asChild>
              <SidebarTrigger
                className="md:hidden shrink-0 rounded-full border border-black/10 dark:border-white/10"
                aria-label="Ouvrir la navigation"
              />
            </TooltipTrigger>
            <TooltipContent className="z-[550]">Ouvrir la navigation</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        {dashboardTitle ? (
          <h1 className="min-w-0" aria-label={dashboardTitle.name}>
            <label className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-md px-2 py-1 hover:bg-muted focus-within:bg-muted focus-within:ring-1 focus-within:ring-brand-500">
              <input
                type="text"
                aria-label="Nom du dashboard"
                size={Math.max(8, Math.min(30, dashboardTitle.name.length + 1))}
                value={dashboardTitle.name}
                onChange={(event) => dashboardTitle.onRename(event.target.value)}
                className="min-w-0 bg-transparent text-sm font-semibold tracking-tight text-foreground outline-none md:text-base"
              />
              <Pencil aria-hidden="true" size={13} className="shrink-0 text-muted-foreground" />
            </label>
          </h1>
        ) : (
          <h1 className="max-w-[240px] truncate text-sm font-semibold md:text-base">
            {activeCollectionName || 'Collections'}
          </h1>
        )}
        {collectionFilters}
      </div>
      <div className="ml-2 flex shrink-0 items-center gap-2">
        {saveStatus && (saveStatusDescription ? (
          <TooltipProvider delayDuration={400}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span role="status" aria-live="polite" className={`cursor-help text-[11px] ${saveStatus === 'conflict' || saveStatus === 'retrying' || saveStatus === 'too-large' ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}>
                  {saveStatusLabel}
                </span>
              </TooltipTrigger>
              <TooltipContent className="z-[550] max-w-sm whitespace-normal">{saveStatusDescription}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          <span role="status" aria-live="polite" className={`text-[11px] ${saveStatus === 'conflict' || saveStatus === 'retrying' || saveStatus === 'too-large' ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}>
            {saveStatusLabel}
          </span>
        ))}
        {saveStatus === 'conflict' && onReviewConflict && (
          <button type="button" onClick={onReviewConflict} className="text-xs text-foreground underline underline-offset-2">
            Voir le conflit
          </button>
        )}
        {saveStatus === 'too-large' && onRetrySave && (
          <button type="button" onClick={onRetrySave} className="text-xs text-foreground underline underline-offset-2">
            Réessayer
          </button>
        )}
        {onOpenCommandMenu && (() => {
          const isMac = typeof window !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(window.navigator.platform);
          return (
            <button
              type="button"
              onClick={onOpenCommandMenu}
              className="hidden md:inline-flex items-center gap-2 h-8 pl-2.5 pr-2 rounded-md bg-muted/70 hover:bg-muted text-muted-foreground text-xs border border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1"
              aria-label="Ouvrir la recherche globale"
            >
              <Search size={13} />
              <span className="mr-4">Rechercher…</span>
              <kbd className="ml-auto inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {isMac ? <Command size={10} /> : <span>Ctrl</span>}
                <span>K</span>
              </kbd>
            </button>
          );
        })()}
        {/* Affiche tous les utilisateurs connect\u00e9s avec couleur et uppercase */}
        <TooltipProvider>
          {connectedUsers.map((u: any) => (
            <Tooltip key={u.id}>
              <TooltipTrigger asChild>
                <div
                  className="text-sm text-neutral-400 grid items-center justify-center size-[22px] rounded-full"
                  style={{ background: getUserColor(u.id) }}
                >
                  <span className="text-white font-bold text-xs leading-none text-center">
                    {(u.name?.charAt(0) || 'U').toUpperCase()}
                  </span>
                </div>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="center">
                <span>{u.name || 'Utilisateur'}</span>
              </TooltipContent>
            </Tooltip>
          ))}
        </TooltipProvider>
        {(isAdminBase || canManagePermissions || Boolean(impersonatedRoleId)) && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground hidden md:inline">Rôle :</span>
            <Select
              value={impersonatedRoleId || '__self__'}
              onValueChange={(val) => {
                onImpersonate(val === '__self__' ? null : val);
              }}
            >
              <SelectTrigger className="h-8 w-auto min-w-[140px] text-xs px-2 py-1 gap-1.5 focus:ring-brand-500">
                <SelectValue placeholder="Mon rôle" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__self__">(Mon rôle réel)</SelectItem>
                {availableRoles.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {canManagePermissions && (
          <IconButton
            onClick={onShowAccessManager}
            label="Comptes & Permissions"
            className="h-8 w-8 rounded-full flex items-center justify-center bg-black/5 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/10 border border-black/10 dark:border-white/10 transition-all duration-300"
          >
            <Shield size={16} />
          </IconButton>
        )}
        <IconButton
          className="h-8 w-8 rounded-full flex items-center justify-center bg-black/5 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/10 border border-black/10 dark:border-white/10 transition-all duration-300"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </IconButton>
        <IconButton
          className="h-8 w-8 rounded-full flex items-center justify-center bg-black/5 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/10 border border-black/10 dark:border-white/10 transition-all duration-300"
          onClick={toggleBackdrop}
          aria-pressed={backdropEnabled}
          label={backdropEnabled ? 'Désactiver le fond animé' : 'Activer le fond animé'}
        >
          <Sparkles size={16} className={backdropEnabled ? '' : 'opacity-40'} />
        </IconButton>
        <IconButton
          onClick={logout}
          label="Déconnexion"
          className="h-8 w-8 rounded-full flex items-center justify-center bg-black/5 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/10 border border-black/10 dark:border-white/10 transition-all duration-300"
        >
          <LogOut size={16} />
        </IconButton>
      </div>
    </motion.div>
  );
};

export default AppHeader;
