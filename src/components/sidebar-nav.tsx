'use client';

import { useState, useEffect, memo } from 'react';
import * as actions from '@/lib/platform/client-actions';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  ScrollText,
  BrainCircuit,
  Shield,
  Sparkles,
  Skull,
  Wand,
  Map,
  LayoutGrid,
  Palette,
  Hammer,
  Beer,
  Library,
  Settings,
  MapPin,
  UserCircle,
  Sword,
  Mail,
  Store,
  Users,
  BookMarked,
  BookOpen,
  Lock,
  Compass,
  Trophy,
  Package,
  Radio,
  QrCode,
  FileText,
  Zap,
  ChevronDown,
  Castle,
  Dices,
} from 'lucide-react';
import { SidebarTriggerIcon } from './sidebar-trigger-icon';
import { cn } from "@/lib/utils";
import { useToast } from '@/hooks/use-toast';
import {
  isPinConfigured,
  isLiveClientActive,
  isPolicyEnforcementReady,
  isPlayerMode,
  setPlayerMode,
  openPinConfigDialog,
  getBlockedViews,
  getBlockedBehavior,
  BlockedBehavior,
  DEFAULT_BLOCKED_VIEWS,
  syncFromDatabase,
  canPromptMasterFromPlayerMode,
  setMasterDeviceAuthorized,
} from '@/lib/pin-storage';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { PinPromptDialog } from './pin-prompt-dialog';

type SidebarNavProps = {
  activeView: string;
  onViewChange: (view: string | null) => void;
  onNewCampaign?: () => void;
  onBackup?: () => void;
  onOpenPinConfig?: () => void;
  dbSettings?: Record<string, string>;
};

type SidebarMenuEntry = {
  id: string;
  label: string;
  icon: any;
};

type SidebarSectionGroup = {
  id: string;
  label: string;
  items: SidebarMenuEntry[];
};

const SIDEBAR_GROUPS: SidebarSectionGroup[] = [
  {
    id: 'campagna',
    label: 'Campagna',
    items: [
      { id: 'bacheca', label: 'Bacheca del Gruppo', icon: Shield },
      { id: 'storia', label: 'Storia & Cronache', icon: ScrollText },
      { id: 'lore', label: 'Lore & Ambientazione', icon: BookMarked },
      { id: 'personaggi', label: 'Personaggi Giocanti', icon: Users },
      { id: 'scheda-pg', label: 'Scheda PG', icon: FileText },
      { id: 'bastioni', label: 'Bastioni (2024)', icon: Castle },
      { id: 'riepilogo-png', label: 'Archivio PNG', icon: UserCircle },
      { id: 'party-xp', label: 'Assegna PX Party', icon: Trophy },
    ],
  },
  {
    id: 'tavolo',
    label: 'In Sessione',
    items: [
      { id: 'taverna', label: 'Taverna', icon: Beer },
      { id: 'quest-al-volo', label: 'Quest Rapida', icon: Zap },
      { id: 'oracolo-ai', label: 'Oracolo', icon: BrainCircuit },
      { id: 'combattimenti', label: 'Arena del Destino', icon: Sword },
      { id: 'mappe', label: 'Mappe', icon: Map },
      { id: 'dadi', label: 'Lancia Dadi', icon: Dices },
    ],
  },
  {
    id: 'creazione',
    label: 'Creazione & Generatori',
    items: [
      { id: 'quest-creator', label: 'Crea Nuova Quest', icon: Compass },
      { id: 'anagrafe', label: 'Generatore PNG', icon: UserCircle },
      { id: 'architetto', label: 'Architetto di Mondi', icon: MapPin },
      { id: 'botteghe', label: 'Botteghe ed Empori', icon: Store },
      { id: 'tesori', label: 'Generatore di Tesori', icon: Sparkles },
      { id: 'lettere', label: 'Ordini e Lettere', icon: Mail },
    ],
  },
  {
    id: 'compendio',
    label: 'Compendio',
    items: [
      { id: 'manuale', label: 'Manuale di Gioco', icon: BookOpen },
      { id: 'magie', label: 'Incantesimi', icon: Wand },
      { id: 'abilità', label: 'Abilità', icon: BrainCircuit },
      { id: 'bestiario', label: 'Bestiario', icon: Skull },
      { id: 'equipaggiamento', label: 'Armeria', icon: Sword },
      { id: 'oggetti', label: 'Oggetti', icon: Package },
      { id: 'zaino', label: 'Zaino & Equipaggiamento', icon: Package },
    ],
  },
  {
    id: 'carte-import',
    label: 'Carte & Importazione',
    items: [
      { id: 'manuale-importa', label: 'Importazione Intelligente', icon: Sparkles },
      { id: 'layout-sperimentale', label: 'Genera Carte Complete', icon: LayoutGrid },
      { id: 'crea-carte', label: 'Crea Carte (Multiplo)', icon: Hammer },
      { id: 'personalizza', label: 'Personalizza Sfondo', icon: Palette },
    ],
  },
];

const SIDEBAR_ITEM_LABELS: Record<string, string> = Object.fromEntries([
  ...SIDEBAR_GROUPS.flatMap((g) => g.items.map((item) => [item.id, item.label])),
  ['sistema', 'Sistema'],
]);

const COLLAPSED_GROUPS_KEY = 'dnd_sidebar_collapsed_groups_v1';

export const SidebarNav = memo(function SidebarNav({ activeView, onViewChange, onNewCampaign, onBackup, onOpenPinConfig, dbSettings }: SidebarNavProps) {
  const { isMobile, setOpenMobile, toggleSidebar, open, setOpen, openMobile } = useSidebar();
  const {
    isClientConnected,
    clientCampaignName,
    isWebRtcHostActive,
    isNearbyHostActive,
    connectedPeers,
    setJoinDialogOpen,
    setHostDialogOpen,
  } = useLiveSession();
  const [isClient, setIsClient] = useState(false);
  const [autoCloseEnabled, setAutoCloseEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('dnd_auto_close_sidebar');
      if (stored !== null) return stored === 'true';
    }
    return true;
  });

  // Inizializzazione sincrona dello stato di sicurezza basata sia sui dati DB sia su localStorage
  const initialHasPin = Boolean(dbSettings?.master_pin_hash);
  const initialBlockedViews = (() => {
    if (dbSettings?.blocked_views) {
      try {
        const parsed = JSON.parse(dbSettings.blocked_views);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return DEFAULT_BLOCKED_VIEWS;
  })();
  const initialBehavior = (dbSettings?.blocked_behavior as BlockedBehavior) || 'hide';

  const [hasPin, setHasPin] = useState<boolean>(initialHasPin);
  const [playerMode, setPlayerModeState] = useState<boolean>(true);
  const [blockedViews, setBlockedViewsState] = useState<string[]>(initialBlockedViews);
  const [blockedBehavior, setBlockedBehaviorState] = useState<BlockedBehavior>(initialBehavior);
  const [promptView, setPromptView] = useState<string | null>(null);
  const [isExitPlayerPromptOpen, setIsExitPlayerPromptOpen] = useState<boolean>(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(COLLAPSED_GROUPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setCollapsedGroups(parsed);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!activeView) return;
    const ownerGroup = SIDEBAR_GROUPS.find((g) => g.items.some((item) => item.id === activeView));
    if (!ownerGroup) return;
    setCollapsedGroups((prev) => {
      if (!prev[ownerGroup.id]) return prev;
      const next = { ...prev, [ownerGroup.id]: false };
      try {
        localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [activeView]);

  const toggleGroupCollapsed = (groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const fallbackBlockedViews = Array.isArray(DEFAULT_BLOCKED_VIEWS) ? DEFAULT_BLOCKED_VIEWS : [];
  const activePlayerMode = isClient ? playerMode : true;
  const activeBlockedViews = isClient ? (Array.isArray(blockedViews) ? blockedViews : fallbackBlockedViews) : initialBlockedViews;
  const activeBlockedBehavior = isClient ? blockedBehavior : initialBehavior;

  useEffect(() => {
    setIsClient(true);
    actions.getAppSettingAction('autoCloseSidebar', 'true')
      .then(res => {
        if (res && res.success && res.data) {
          const val = res.data !== 'false';
          setAutoCloseEnabled(val);
          localStorage.setItem('dnd_auto_close_sidebar', val ? 'true' : 'false');
        }
      })
      .catch(() => {
        // Fallback silenzioso a localStorage se la Server Action fallisce durante riavvii o deploy
      });

    if (dbSettings) {
      syncFromDatabase(dbSettings);
    }
    const policyActive = isPolicyEnforcementReady() || Boolean(dbSettings?.master_pin_hash);
    setHasPin(policyActive);
    setPlayerModeState(isPlayerMode());
    setBlockedViewsState(getBlockedViews());
    setBlockedBehaviorState(getBlockedBehavior());

    const handlePlayerModeChange = (e: any) => {
      setPlayerModeState(Boolean(e.detail?.isPlayerMode));
      setHasPin(isPolicyEnforcementReady() || Boolean(dbSettings?.master_pin_hash));
    };
    const handleBlockedViewsChange = (e: any) => {
      const views = e.detail?.blockedViews;
      setBlockedViewsState(Array.isArray(views) ? views : getBlockedViews());
      setHasPin(isPolicyEnforcementReady() || Boolean(dbSettings?.master_pin_hash));
    };
    const handleBehaviorChange = (e: any) => {
      setBlockedBehaviorState(e.detail?.behavior || 'hide');
    };
    const handlePinChange = () => {
      setHasPin(isPolicyEnforcementReady() || Boolean(dbSettings?.master_pin_hash));
      setBlockedViewsState(getBlockedViews());
    };
    const handleSettingChange = (e: any) => {
      if (e.detail?.key === 'autoCloseSidebar') {
        const val = e.detail?.value !== 'false';
        setAutoCloseEnabled(val);
        localStorage.setItem('dnd_auto_close_sidebar', val ? 'true' : 'false');
      }
    };

    window.addEventListener('dnd-player-mode-changed', handlePlayerModeChange);
    window.addEventListener('dnd-blocked-views-changed', handleBlockedViewsChange);
    window.addEventListener('dnd-blocked-behavior-changed', handleBehaviorChange);
    window.addEventListener('dnd-pin-changed', handlePinChange);
    window.addEventListener('dnd-pin-config-changed', handlePinChange);
    window.addEventListener('dnd-setting-changed', handleSettingChange);

    return () => {
      window.removeEventListener('dnd-player-mode-changed', handlePlayerModeChange);
      window.removeEventListener('dnd-blocked-views-changed', handleBlockedViewsChange);
      window.removeEventListener('dnd-blocked-behavior-changed', handleBehaviorChange);
      window.removeEventListener('dnd-pin-changed', handlePinChange);
      window.removeEventListener('dnd-pin-config-changed', handlePinChange);
      window.removeEventListener('dnd-setting-changed', handleSettingChange);
    };
  }, [dbSettings]);

  // Gestione chiusura automatica su desktop al click esterno alla sidebar (su mobile gestito nativamente da Sheet)
  useEffect(() => {
    if (!autoCloseEnabled || isMobile || !open) return;

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const sidebarEl = document.querySelector('[data-sidebar="sidebar"]');
      if (sidebarEl && sidebarEl.contains(target)) return;

      const isInsideDialog = target.closest('[role="dialog"], [data-radix-portal]');
      if (isInsideDialog) return;

      const triggerEl = target.closest('[data-sidebar="trigger"], [aria-label*="Menu"], [aria-label*="Navigazione"], #sidebar-toggle-btn');
      if (triggerEl) return;

      setOpen(false);
    };

    document.addEventListener('click', handleOutsideClick, true);

    return () => {
      document.removeEventListener('click', handleOutsideClick, true);
    };
  }, [autoCloseEnabled, isMobile, open, setOpen]);

  const handleViewChange = (view: string) => {
    if (view === 'bacheca') {
      onViewChange(null);
    } else {
      onViewChange(view);
    }
    
    if (isMobile) {
      setOpenMobile(false);
    } else if (autoCloseEnabled) {
      setOpen(false);
    }
  };

  const handleTogglePlayerMode = (e?: React.SyntheticEvent) => {
    if (e && e.type === 'touchend') {
      e.preventDefault();
    }
    if (playerMode) {
      if (!canPromptMasterFromPlayerMode()) {
        return;
      }
      if (!isPinConfigured()) {
        openPinConfigDialog();
      } else {
        setIsExitPlayerPromptOpen(true);
      }
    } else {
      if (typeof window !== 'undefined') {
        localStorage.setItem('dnd_role_onboarding_done', '1');
      }
      setPlayerMode(true);
      setPlayerModeState(true);
      toast({ title: "Modalità Giocatore Attiva", description: "Le sezioni riservate sono oscurate." });
    }
  };

  const isItemBlocked = (id: string) => {
    if (id === 'bacheca' || id === 'scheda-pg' || id === 'dadi') return false;
    if (!activePlayerMode) return false;

    // Se il PIN del Master NON è configurato, solo Bacheca, Scheda PG e Lancia Dadi sono accessibili ai giocatori
    if (!hasPin) {
      return true;
    }

    return activeBlockedViews.includes(id);
  };

  const renderMenuItem = (item: { id: string; label: string; icon: any }) => {
    const isBlocked = isItemBlocked(item.id);
    if (isBlocked && activeBlockedBehavior === 'hide') {
      return null;
    }

    const handleClick = () => {
      if (isBlocked) {
        setPromptView(item.id);
      } else {
        handleViewChange(item.id);
      }
    };

    return (
      <SidebarMenuItem key={item.id}>
        <SidebarMenuButton
          onClick={handleClick}
          isActive={activeView === item.id}
          tooltip={isBlocked ? `${item.label} (🔒 Riservato al DM)` : item.label}
          className={cn(
            "transition-colors",
            isBlocked && "opacity-60 text-muted-foreground hover:opacity-100 hover:text-amber-300"
          )}
        >
          {isBlocked ? (
            <Lock className="size-4 shrink-0 text-amber-500" />
          ) : (
            <item.icon className="size-4 shrink-0" />
          )}
          <span className="truncate flex-1">{item.label}</span>
          {isBlocked && (
            <span className="text-[9px] uppercase font-mono px-1 py-0.2 rounded bg-amber-950/80 text-amber-400 border border-amber-600/40">
              🔒 DM
            </span>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const isItemVisible = (id: string) => {
    if (id === 'bacheca' || id === 'scheda-pg' || id === 'dadi') return true;
    if (!activePlayerMode) return true;

    // Se il PIN del Master NON è configurato, la vista Giocatore mostra Bacheca, Scheda PG e Lancia Dadi
    if (!hasPin) {
      return false;
    }

    const isBlocked = isItemBlocked(id);
    return !(isBlocked && activeBlockedBehavior === 'hide');
  };
  const visibleGroups = SIDEBAR_GROUPS.filter((g) => g.items.some((i) => isItemVisible(i.id)));
  
  return (
    <>
      <Sidebar collapsible="offcanvas" style={{ "--sidebar-width": "13rem" } as React.CSSProperties}>
        <SidebarHeader>
          <SidebarMenu>
              <SidebarMenuItem>
                  <SidebarMenuButton 
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSidebar();
                      }}
                      onTouchEnd={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        toggleSidebar();
                      }}
                      tooltip="Contrai/Espandi Navigazione"
                      className="touch-manipulation cursor-pointer active:scale-95 transition-transform"
                  >
                      <SidebarTriggerIcon className="size-4 shrink-0 pointer-events-none" />
                      <span className="truncate font-headline font-bold text-lg pointer-events-none">Tessitore</span>
                  </SidebarMenuButton>
              </SidebarMenuItem>
              {/* Tasto Modalità Giocatore rapido nella barra */}
              <SidebarMenuItem>
                  <SidebarMenuButton
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePlayerMode(e);
                      }}
                      onTouchEnd={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        handleTogglePlayerMode(e);
                      }}
                      tooltip={activePlayerMode ? "Vista Giocatore Attiva (Clicca per sbloccare DM)" : "Passa a Modalità Giocatore"}
                      className={cn(
                        "text-xs font-serif transition-all touch-manipulation cursor-pointer active:scale-95",
                        activePlayerMode 
                          ? "bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950/60 border border-emerald-600/40" 
                          : "hover:bg-stone-800 text-stone-300"
                      )}
                  >
                      {activePlayerMode ? <Users className="size-4 text-emerald-400 shrink-0 pointer-events-none" /> : <Shield className="size-4 text-amber-400 shrink-0 pointer-events-none" />}
                      <span className="truncate flex-1 font-semibold pointer-events-none">{activePlayerMode ? "Vista Giocatori" : "Modalità DM"}</span>
                      {activePlayerMode && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0 pointer-events-none" />}
                  </SidebarMenuButton>
              </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          {visibleGroups.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.id]);
            return (
              <SidebarGroup key={group.id} className="py-1">
                <SidebarGroupLabel asChild>
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(group.id)}
                    aria-expanded={!isCollapsed}
                    className="w-full flex items-center justify-between text-left cursor-pointer hover:text-foreground transition-colors"
                  >
                    <span className="truncate">{group.label}</span>
                    <ChevronDown
                      className={cn(
                        'size-3.5 shrink-0 opacity-70 transition-transform duration-150',
                        isCollapsed && '-rotate-90'
                      )}
                    />
                  </button>
                </SidebarGroupLabel>
                {!isCollapsed && (
                  <SidebarMenu>
                    {group.items.map(renderMenuItem)}
                  </SidebarMenu>
                )}
              </SidebarGroup>
            );
          })}
          <SidebarGroup className="py-1">
              <SidebarGroupLabel asChild>
                <button
                  type="button"
                  onClick={() => toggleGroupCollapsed('tavolo-live')}
                  aria-expanded={!collapsedGroups['tavolo-live']}
                  className="w-full flex items-center justify-between text-left cursor-pointer hover:text-foreground transition-colors"
                >
                  <span className="truncate">Tavolo Live</span>
                  <ChevronDown
                    className={cn(
                      'size-3.5 shrink-0 opacity-70 transition-transform duration-150',
                      collapsedGroups['tavolo-live'] && '-rotate-90'
                    )}
                  />
                </button>
              </SidebarGroupLabel>
              {!collapsedGroups['tavolo-live'] && (
              <SidebarMenu>
                  <SidebarMenuItem>
                      <SidebarMenuButton
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isWebRtcHostActive || isNearbyHostActive) {
                              handleViewChange('sistema');
                            } else {
                              setJoinDialogOpen(true);
                            }
                          }}
                          tooltip={
                            isClientConnected
                              ? `Connesso a ${clientCampaignName || 'Tavolo Live'}`
                              : (isWebRtcHostActive || isNearbyHostActive)
                                ? `Trasmissione Live attiva (${connectedPeers.length} connessi)`
                                : 'Collegati al Tavolo Live del Master'
                          }
                          className={cn(
                            "text-xs transition-all cursor-pointer",
                            isClientConnected
                              ? "bg-emerald-950/50 text-emerald-300 border border-emerald-500/40"
                              : (isWebRtcHostActive || isNearbyHostActive)
                                ? "bg-amber-950/40 text-amber-300 border border-amber-500/40"
                                : "hover:bg-stone-800 text-stone-300"
                          )}
                      >
                          <Radio className={cn(
                            "size-4 shrink-0",
                            isClientConnected || isWebRtcHostActive || isNearbyHostActive ? "text-emerald-400 animate-pulse" : "text-sky-400"
                          )} />
                          <span className="truncate flex-1 font-medium">
                            {isClientConnected
                              ? 'Tavolo Live (Client)'
                              : (isWebRtcHostActive || isNearbyHostActive)
                                ? `Live (${connectedPeers.length})`
                                : 'Unisciti al Tavolo'}
                          </span>
                      </SidebarMenuButton>
                  </SidebarMenuItem>
                  {!activePlayerMode && !isClientConnected && (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        onClick={(e) => {
                          e.stopPropagation();
                          setHostDialogOpen(true);
                          if (isMobile) {
                            setOpenMobile(false);
                          } else if (autoCloseEnabled) {
                            setOpen(false);
                          }
                        }}
                        tooltip="Genera Codice QR e link per far entrare i giocatori"
                        className="text-xs transition-all cursor-pointer bg-emerald-950/30 hover:bg-emerald-950/60 text-emerald-300 border border-emerald-600/30"
                      >
                        <QrCode className="size-4 shrink-0 text-emerald-400" />
                        <span className="truncate flex-1 font-semibold">Condividi QR Tavolo</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
              </SidebarMenu>
              )}
          </SidebarGroup>
          {!activePlayerMode && (
            <SidebarGroup className="py-1">
              <SidebarGroupLabel>Sistema</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton 
                    onClick={() => {
                      if (isPinConfigured()) {
                        setPromptView('sistema');
                      } else {
                        handleViewChange('sistema');
                      }
                    }}
                    isActive={activeView === 'sistema'} 
                    tooltip={isClient && hasPin ? "Sistema (🔒 Protetto da PIN)" : "Pannello Sistema"}
                    className="hover:text-amber-300 font-medium"
                  >
                    <Settings className="w-4 h-4 text-amber-400" />
                    <span>Sistema</span>
                    {isClient && hasPin && <Lock className="w-3.5 h-3.5 text-amber-500 ml-auto" />}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          )}
        </SidebarContent>
        <SidebarFooter />

        {/* Dialog per apertura scheda protetta da PIN */}
        {promptView && (
          <PinPromptDialog
            open={Boolean(promptView)}
            onOpenChange={(open) => !open && setPromptView(null)}
            title="Sezione Protetta dal Dungeon Master"
            description={`Inserisci il PIN per accedere alla scheda "${SIDEBAR_ITEM_LABELS[promptView] || promptView}".`}
            onSuccess={() => {
              const target = promptView;
              setPromptView(null);
              handleViewChange(target);
            }}
          />
        )}

        {/* Dialog per sblocco Modalità Master */}
        <PinPromptDialog
          open={isExitPlayerPromptOpen}
          onOpenChange={setIsExitPlayerPromptOpen}
          title="Torna alla Modalità Dungeon Master"
          description="Inserisci il PIN del DM per disattivare la visuale giocatori."
          onSuccess={() => {
            setIsExitPlayerPromptOpen(false);
            setMasterDeviceAuthorized(true);
            setPlayerMode(false);
            setPlayerModeState(false);
            toast({ title: "Modalità DM Ripristinata", description: "Accesso completo sbloccato." });
          }}
        />
      </Sidebar>
    </>
  );
});
