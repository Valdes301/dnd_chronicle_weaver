'use client';

import { useState, useEffect } from 'react';
import type { CampaignWithRelations } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import {
  BookOpen,
  Check,
  Cpu,
  Database,
  Download,
  Globe,
  Hammer,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  Palette,
  PanelLeft,
  Plus,
  QrCode,
  Server,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { SettingsView } from './settings-view';
import { HomebrewCompendium } from './homebrew-compendium';
import { BackgroundCustomizer } from './background-customizer';
import { SystemLogsViewer } from './system-logs-viewer';
import { AssetList } from './asset-list';
import { SystemAssetsTools } from './system-assets-tools';
import { SystemMaintenanceTools } from './system-maintenance-tools';
import { AppGuideView } from './app-guide-view';
import {
  isPinConfigured,
  setIsLocked,
  isPlayerMasterSwitchAllowed,
  setPlayerMasterSwitchAllowed,
} from '@/lib/pin-storage';
import { useToast } from '@/hooks/use-toast';
import { PlayerPermissionsMatrix } from './player-permissions-matrix';
import { LiveTableHostPanel } from './live-table-host-panel';
import { DockerComposeBackupCard } from './docker-compose-backup-card';
import { Icons } from './icons';
import {
  SIDEBAR_ICON_SETTING_KEY,
  SIDEBAR_ICON_STORAGE_KEY,
  type SidebarIconVariant,
  normalizeSidebarIconVariant,
} from './sidebar-trigger-icon';
import * as actions from '@/lib/platform/client-actions';
import { isCapacitorNative, isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import {
  clearMtlsClientCertificate,
  getMtlsCertificateStatus,
  isPublicHttpsUrl,
  selectMtlsClientCertificate,
  type MtlsCertStatus,
} from '@/lib/platform/http-client';

type SystemTabId =
  | 'control'
  | 'ai'
  | 'live'
  | 'assets'
  | 'backgrounds'
  | 'maintenance'
  | 'homebrew'
  | 'logs'
  | 'guide';

type SystemPanelProps = {
  campaign: CampaignWithRelations;
  onOpenPinConfig: () => void;
  onBackupData: () => void;
  onBackupImages: () => void;
  onNewCampaign: () => void;
};

export function SystemPanel({
  campaign,
  onOpenPinConfig,
  onBackupData,
  onBackupImages,
  onNewCampaign,
}: SystemPanelProps) {
  const [activeTab, setActiveTab] = useState<SystemTabId>('control');
  const [assetsRefreshKey, setAssetsRefreshKey] = useState(0);
  const [pinReady, setPinReady] = useState(false);
  const [allowPlayerMasterSwitch, setAllowPlayerMasterSwitch] = useState(false);
  const { toast } = useToast();
  const [autoCloseSidebar, setAutoCloseSidebar] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('dnd_auto_close_sidebar');
      if (stored !== null) return stored === 'true';
    }
    return true;
  });
  const [sidebarIconType, setSidebarIconType] = useState<SidebarIconVariant>(() => {
    if (typeof window !== 'undefined') {
      return normalizeSidebarIconVariant(localStorage.getItem(SIDEBAR_ICON_STORAGE_KEY));
    }
    return 'dice';
  });

  const isMobileRuntime = isStandaloneMobileRuntime();
  const isCapacitorApp = isCapacitorNative();
  const [serverLocalUrl, setServerLocalUrl] = useState('');
  const [serverExternalUrl, setServerExternalUrl] = useState('');
  const [detectedLanUrls, setDetectedLanUrls] = useState<string[]>([]);
  const [detectedServerPort, setDetectedServerPort] = useState<string>('');
  const [portAutoUpdated, setPortAutoUpdated] = useState(false);
  const [isLoadingServerNet, setIsLoadingServerNet] = useState(false);
  const [isSavingServerNet, setIsSavingServerNet] = useState(false);

  const [mtlsStatus, setMtlsStatus] = useState<MtlsCertStatus>({
    supported: false,
    hasAlias: false,
    alias: null,
  });
  const [isSelectingMtls, setIsSelectingMtls] = useState(false);

  useEffect(() => {
    setPinReady(isPinConfigured());
    setAllowPlayerMasterSwitch(isPlayerMasterSwitchAllowed());
    actions
      .getAppSettingAction('autoCloseSidebar', 'true')
      .then((res) => {
        if (res && res.success && res.data) {
          const val = res.data !== 'false';
          setAutoCloseSidebar(val);
          localStorage.setItem('dnd_auto_close_sidebar', val ? 'true' : 'false');
        }
      })
      .catch(() => {});

    actions
      .getAppSettingAction(SIDEBAR_ICON_SETTING_KEY, 'dice')
      .then((res) => {
        if (res && res.success && res.data) {
          const val = normalizeSidebarIconVariant(String(res.data));
          setSidebarIconType(val);
          localStorage.setItem(SIDEBAR_ICON_STORAGE_KEY, val);
        }
      })
      .catch(() => {});

    if (!isMobileRuntime) {
      setIsLoadingServerNet(true);
      actions
        .getServerNetworkConfigAction()
        .then((res: any) => {
          if (res?.success && res.data) {
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            const isPrivateOrigin =
              /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|[^/]+\.local(?::|$))/i.test(origin) &&
              !/^https?:\/\/172\.17\./i.test(origin);
            const serverList: string[] = Array.isArray(res.data.detectedLanUrls)
              ? res.data.detectedLanUrls
              : [];
            const lanList = isPrivateOrigin && !serverList.includes(origin)
              ? [origin, ...serverList]
              : serverList;
            setDetectedLanUrls(lanList);

            const serverLocal = String(res.data.localUrl || '').trim();
            const isStaleBridgeUrl = /^https?:\/\/172\.17\./i.test(serverLocal);
            let originHasNewerPort = false;
            if (isPrivateOrigin && serverLocal) {
              try {
                const origU = new URL(origin);
                const savedU = new URL(serverLocal);
                const origPort = origU.port || (origU.protocol === 'https:' ? '443' : '80');
                const savedPort = savedU.port || (savedU.protocol === 'https:' ? '443' : '80');
                originHasNewerPort = origPort !== savedPort;
              } catch {}
            }
            const resolvedLocal =
              originHasNewerPort
                ? origin
                : (!isStaleBridgeUrl && serverLocal) ||
                  (isPrivateOrigin ? origin : '') ||
                  lanList[0] ||
                  serverLocal;

            const rawExternal = String(res.data.externalUrl || '').trim();
            const resolvedExternal =
              (isPublicHttpsUrl(rawExternal) ? rawExternal : '') ||
              (isPublicHttpsUrl(origin) ? origin : '');

            const effPort = String(res.data.effectivePort || res.data.containerPort || '').trim();
            setDetectedServerPort(effPort);
            setPortAutoUpdated(Boolean(res.data.portChangedFromSaved || originHasNewerPort));

            setServerLocalUrl(resolvedLocal);
            setServerExternalUrl(resolvedExternal);
          }
        })
        .catch(() => {})
        .finally(() => setIsLoadingServerNet(false));
    } else if (isCapacitorApp) {
      void getMtlsCertificateStatus().then(setMtlsStatus).catch(() => {});
    }

    const handleSettingChange = (e: any) => {
      if (e.detail?.key === 'autoCloseSidebar') {
        const val = e.detail?.value !== 'false';
        setAutoCloseSidebar(val);
        localStorage.setItem('dnd_auto_close_sidebar', val ? 'true' : 'false');
      } else if (e.detail?.key === SIDEBAR_ICON_SETTING_KEY) {
        const val = normalizeSidebarIconVariant(String(e.detail?.value || 'dice'));
        setSidebarIconType(val);
        localStorage.setItem(SIDEBAR_ICON_STORAGE_KEY, val);
      }
    };
    const handlePinChange = () => {
      setPinReady(isPinConfigured());
    };
    const handleSwitchPermChange = (e: any) => {
      if (typeof e?.detail?.allowed === 'boolean') {
        setAllowPlayerMasterSwitch(e.detail.allowed);
      } else {
        setAllowPlayerMasterSwitch(isPlayerMasterSwitchAllowed());
      }
    };
    const handleServerNetUpdated = (e: any) => {
      if (e?.detail) {
        if (typeof e.detail.localUrl === 'string') setServerLocalUrl(e.detail.localUrl);
        if (typeof e.detail.externalUrl === 'string') setServerExternalUrl(e.detail.externalUrl);
      }
    };
    window.addEventListener('dnd-setting-changed', handleSettingChange);
    window.addEventListener('dnd-pin-config-changed', handlePinChange);
    window.addEventListener('dnd-pin-changed', handlePinChange);
    window.addEventListener('dnd-allow-player-master-switch-changed', handleSwitchPermChange);
    window.addEventListener('dnd-server-network-updated', handleServerNetUpdated);
    return () => {
      window.removeEventListener('dnd-setting-changed', handleSettingChange);
      window.removeEventListener('dnd-pin-config-changed', handlePinChange);
      window.removeEventListener('dnd-pin-changed', handlePinChange);
      window.removeEventListener('dnd-allow-player-master-switch-changed', handleSwitchPermChange);
      window.removeEventListener('dnd-server-network-updated', handleServerNetUpdated);
    };
  }, [isMobileRuntime, isCapacitorApp]);

  const handleSaveServerNetwork = async () => {
    setIsSavingServerNet(true);
    try {
      const res: any = await actions.saveServerNetworkConfigAction(serverLocalUrl, serverExternalUrl);
      if (res?.success) {
        const savedLocal = String(res.data?.localUrl ?? serverLocalUrl).trim();
        const savedExternal = String(res.data?.externalUrl ?? serverExternalUrl).trim();
        setServerLocalUrl(savedLocal);
        setServerExternalUrl(savedExternal);
        window.dispatchEvent(
          new CustomEvent('dnd-server-network-updated', {
            detail: { localUrl: savedLocal, externalUrl: savedExternal },
          })
        );
        toast({
          title: 'Indirizzi Server Salvati',
          description: 'I QR di collegamento includeranno automaticamente rete locale LAN e Proxy (HTTPS).',
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Errore Salvataggio Indirizzi',
          description: res?.error || 'Impossibile salvare la configurazione di rete del server.',
        });
      }
    } finally {
      setIsSavingServerNet(false);
    }
  };

  const handleSelectMtlsCert = async () => {
    setIsSelectingMtls(true);
    try {
      const res = await selectMtlsClientCertificate();
      const updated = await getMtlsCertificateStatus();
      setMtlsStatus(updated);
      if (res.selected && res.alias) {
        toast({
          title: 'Certificato mTLS (.p12) Collegato',
          description: `Alias selezionato: ${res.alias}`,
        });
      } else if (res.error) {
        toast({
          variant: 'destructive',
          title: 'Selezione Certificato Non Riuscita',
          description: res.error,
        });
      }
    } finally {
      setIsSelectingMtls(false);
    }
  };

  const handleClearMtlsCert = async () => {
    await clearMtlsClientCertificate();
    const updated = await getMtlsCertificateStatus();
    setMtlsStatus(updated);
    toast({
      title: 'Certificato mTLS Scollegato',
      description: 'Le richieste HTTPS non invieranno più il certificato client selezionato.',
    });
  };

  const handleQuickLock = () => {
    if (isPinConfigured()) {
      setIsLocked(true);
      toast({ title: 'Schermo Sigillato', description: 'Inserisci il PIN per riprendere.' });
    } else {
      onOpenPinConfig();
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as SystemTabId)} className="w-full">
        {/* Griglia ordinata 3x3 su desktop/tablet (2 colonne su smartphone) — nessuna scheda orfana */}
        <TabsList className="grid grid-cols-2 sm:grid-cols-3 w-full h-auto bg-neutral-900/80 p-1.5 border border-border/50 rounded-xl mb-6 gap-1.5">
          <TabsTrigger
            id="tab-system-control"
            value="control"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-primary/20 data-[state=active]:text-primary font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <Sliders className="h-4 w-4 shrink-0" />
            <span className="truncate">Generale &amp; Backup</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-ai"
            value="ai"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-sky-600/25 data-[state=active]:text-sky-200 font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <KeyRound className="h-4 w-4 shrink-0 text-sky-400" />
            <span className="truncate">IA &amp; Chiavi API</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-live"
            value="live"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-emerald-600/25 data-[state=active]:text-emerald-200 font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <QrCode className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate">Tavolo Live &amp; Giocatori</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-assets"
            value="assets"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-sky-600/20 data-[state=active]:text-sky-300 font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <ImageIcon className="h-4 w-4 shrink-0 text-sky-400" />
            <span className="truncate">Immagini &amp; Asset</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-backgrounds"
            value="backgrounds"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-amber-600/25 data-[state=active]:text-amber-200 font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <Palette className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="truncate">Sfondi &amp; Tema</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-maintenance"
            value="maintenance"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-rose-600/20 data-[state=active]:text-rose-300 font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <Database className="h-4 w-4 shrink-0 text-rose-400" />
            <span className="truncate">Database &amp; Manutenzione</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-homebrew"
            value="homebrew"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-primary/20 data-[state=active]:text-primary font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <Hammer className="h-4 w-4 shrink-0" />
            <span className="truncate">Compendio Homebrew</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-logs"
            value="logs"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-amber-600/25 data-[state=active]:text-amber-200 font-medium text-xs sm:text-sm whitespace-nowrap transition-colors"
          >
            <Cpu className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="truncate">Log &amp; Errori</span>
          </TabsTrigger>

          <TabsTrigger
            id="tab-system-guide"
            value="guide"
            className="w-full min-h-[44px] py-2 px-3 flex items-center justify-center gap-2 rounded-lg data-[state=active]:bg-emerald-600/25 data-[state=active]:text-emerald-200 font-medium text-xs sm:text-sm whitespace-nowrap transition-colors col-span-2 sm:col-span-1"
          >
            <BookOpen className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate">Guida Completa</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Generale & Backup */}
        <TabsContent value="control" className="space-y-6 mt-0">
          {/* Riga 1: Interfaccia Sidebar + Sicurezza PIN (2 colonne bilanciate) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <Card className="bg-card/75 border-border/80 flex flex-col justify-between">
              <CardHeader className="p-4 sm:p-5 pb-3">
                <CardTitle className="text-base font-headline flex items-center gap-2 text-foreground">
                  <PanelLeft className="h-5 w-5 text-primary shrink-0" />
                  <span>Interfaccia &amp; Sidebar</span>
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Regola la chiusura automatica del menu laterale quando clicchi o tocchi fuori su PC e tablet.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0 space-y-3">
                <div className="flex items-center justify-between gap-4 p-3 rounded-lg bg-stone-900/60 border border-stone-800">
                  <div className="space-y-0.5 min-w-0">
                    <Label
                      htmlFor="system-control-auto-close-sidebar"
                      className="text-xs sm:text-sm font-medium text-foreground cursor-pointer"
                    >
                      Chiusura automatica sidebar
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      {autoCloseSidebar
                        ? 'Attiva · si chiude automaticamente al tocco esterno.'
                        : 'Disattivata · resta aperta fino a chiusura manuale.'}
                    </p>
                  </div>
                  <Switch
                    id="system-control-auto-close-sidebar"
                    checked={autoCloseSidebar}
                    onCheckedChange={(checked) => {
                      setAutoCloseSidebar(checked);
                      localStorage.setItem('dnd_auto_close_sidebar', checked.toString());
                      actions.setAppSettingAction('autoCloseSidebar', checked.toString());
                      window.dispatchEvent(
                        new CustomEvent('dnd-setting-changed', {
                          detail: { key: 'autoCloseSidebar', value: checked.toString() },
                        })
                      );
                      toast({
                        title: checked ? 'Chiusura Automatica Attivata' : 'Chiusura Automatica Disattivata',
                      });
                    }}
                  />
                </div>

                <div className="p-3 rounded-lg bg-stone-900/60 border border-stone-800 space-y-2.5">
                  <div className="space-y-0.5">
                    <Label className="text-xs sm:text-sm font-medium text-foreground">
                      Icona sidebar e pulsante menu
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      Scegli l&apos;icona mostrata per aprire il menu laterale e nell&apos;intestazione della sidebar.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSidebarIconType('dice');
                        localStorage.setItem(SIDEBAR_ICON_STORAGE_KEY, 'dice');
                        actions.setAppSettingAction(SIDEBAR_ICON_SETTING_KEY, 'dice');
                        window.dispatchEvent(
                          new CustomEvent('dnd-setting-changed', {
                            detail: { key: SIDEBAR_ICON_SETTING_KEY, value: 'dice' },
                          })
                        );
                        toast({ title: 'Icona Sidebar: Due Dadi' });
                      }}
                      className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-all ${
                        sidebarIconType === 'dice'
                          ? 'border-primary bg-primary/15 text-primary shadow-sm'
                          : 'border-stone-700/80 bg-stone-950/50 text-stone-300 hover:bg-stone-800/70'
                      }`}
                    >
                      <Icons.dice className="h-5 w-5" />
                      <span>Due Dadi</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSidebarIconType('emblem');
                        localStorage.setItem(SIDEBAR_ICON_STORAGE_KEY, 'emblem');
                        actions.setAppSettingAction(SIDEBAR_ICON_SETTING_KEY, 'emblem');
                        window.dispatchEvent(
                          new CustomEvent('dnd-setting-changed', {
                            detail: { key: SIDEBAR_ICON_SETTING_KEY, value: 'emblem' },
                          })
                        );
                        toast({ title: 'Icona Sidebar: Icona App' });
                      }}
                      className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-all ${
                        sidebarIconType === 'emblem'
                          ? 'border-primary bg-primary/15 text-primary shadow-sm'
                          : 'border-stone-700/80 bg-stone-950/50 text-stone-300 hover:bg-stone-800/70'
                      }`}
                    >
                      <Icons.logo className="h-5 w-5" />
                      <span>Icona App</span>
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card/75 border-border/80 flex flex-col justify-between">
              <CardHeader className="p-4 sm:p-5 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base font-headline flex items-center gap-2 text-foreground">
                    <Lock className="h-5 w-5 text-amber-400 shrink-0" />
                    <span>Protezione Schermo (PIN)</span>
                  </CardTitle>
                  <span
                    className={
                      pinReady
                        ? 'text-xs font-semibold text-emerald-400'
                        : 'text-xs font-medium text-muted-foreground'
                    }
                  >
                    {pinReady ? 'PIN Attivo' : 'Non impostato'}
                  </span>
                </div>
                <CardDescription className="text-xs leading-relaxed">
                  Blocca l&apos;app con PIN a 4 cifre e timer di inattività per proteggere appunti e trame dal tavolo.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    type="button"
                    onClick={handleQuickLock}
                    variant="secondary"
                    className="flex-1 h-10 text-xs font-semibold gap-2"
                  >
                    <Lock className="h-4 w-4 text-amber-400 shrink-0" />
                    <span>Sigilla Schermo</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={onOpenPinConfig}
                    variant="outline"
                    className="flex-1 h-10 text-xs font-semibold gap-2"
                  >
                    <KeyRound className="h-4 w-4 text-primary shrink-0" />
                    <span>{pinReady ? 'Modifica PIN & Timer' : 'Configura PIN'}</span>
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-4 p-3 rounded-lg bg-stone-900/60 border border-stone-800">
                  <div className="space-y-0.5 min-w-0">
                    <Label
                      htmlFor="system-allow-player-master-switch"
                      className="text-xs sm:text-sm font-medium text-foreground cursor-pointer"
                    >
                      Passaggio a Master da dispositivi Giocatori
                    </Label>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {allowPlayerMasterSwitch
                        ? 'Attivo · toccando l’icona su un dispositivo giocatore verrà richiesto il PIN del Master.'
                        : 'Disattivato · toccando l’icona su un dispositivo giocatore non succede nulla.'}
                    </p>
                  </div>
                  <Switch
                    id="system-allow-player-master-switch"
                    checked={allowPlayerMasterSwitch}
                    onCheckedChange={(checked) => {
                      setAllowPlayerMasterSwitch(checked);
                      setPlayerMasterSwitchAllowed(checked);
                      toast({
                        title: checked
                          ? 'Passaggio Master da Giocatori Abilitato'
                          : 'Passaggio Master da Giocatori Disabilitato',
                        description: checked
                          ? 'I dispositivi dei giocatori possono ora richiedere il PIN del Master toccando l’icona ruolo.'
                          : 'L’icona giocatore non richiederà più il PIN Master.',
                      });
                    }}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Riga 1.5: Indirizzi Server Perenni (su Server) OPPURE Certificato Client mTLS .p12 (su Android) */}
          {!isMobileRuntime ? (
            <Card className="bg-card/75 border-violet-500/35">
              <CardHeader className="p-4 sm:p-5 pb-3">
                <CardTitle className="text-base font-headline flex items-center gap-2 text-violet-200">
                  <Server className="h-5 w-5 text-violet-400 shrink-0" />
                  <span>Indirizzi Server per Collegamento Perenne (LAN &amp; Proxy (HTTPS))</span>
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Configura sia l&apos;indirizzo locale Wi-Fi (LAN) sia l&apos;eventuale indirizzo pubblico via Proxy (HTTPS): il QR generato li conterrà entrambi e l&apos;App Android proverà prima la LAN e poi il Proxy (HTTPS) in automatico.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="sys-server-local-url" className="text-xs font-medium text-foreground">
                        Indirizzo Locale (LAN / Wi-Fi)
                      </Label>
                      {detectedServerPort && (
                        <span className="text-[10px] font-mono text-emerald-300">
                          Porta rilevata: :{detectedServerPort}
                          {portAutoUpdated ? ' (aggiornata)' : ''}
                        </span>
                      )}
                    </div>
                    <Input
                      id="sys-server-local-url"
                      value={serverLocalUrl}
                      onChange={(e) => setServerLocalUrl(e.target.value)}
                      placeholder="http://192.168.1.50:3000"
                      disabled={isLoadingServerNet}
                      className="h-9 text-xs font-mono bg-stone-900/80 border-stone-700"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {detectedLanUrls.map((lanUrl) => (
                        <button
                          key={lanUrl}
                          type="button"
                          onClick={() => setServerLocalUrl(lanUrl)}
                          className={`text-[11px] font-mono px-2 py-0.5 rounded border transition-colors ${
                            serverLocalUrl.trim() === lanUrl
                              ? 'border-violet-400 bg-violet-950/60 text-violet-200'
                              : 'border-stone-700 bg-stone-900/70 text-stone-300 hover:border-violet-500/50'
                          }`}
                        >
                          {lanUrl}
                        </button>
                      ))}
                      {typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin) && (
                        <button
                          type="button"
                          onClick={() => {
                            const orig = window.location.origin;
                            if (/^https:\/\/(?!localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(orig)) {
                              setServerExternalUrl(orig);
                            } else {
                              setServerLocalUrl(orig);
                            }
                          }}
                          className="text-[11px] px-2 py-0.5 rounded border border-stone-700 bg-stone-900/70 text-amber-300 hover:border-amber-500/50"
                        >
                          Usa URL corrente
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="sys-server-external-url" className="text-xs font-medium text-foreground flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-sky-400" />
                      <span>Indirizzo Internet — Proxy (HTTPS)</span>
                    </Label>
                    <Input
                      id="sys-server-external-url"
                      value={serverExternalUrl}
                      onChange={(e) => setServerExternalUrl(e.target.value)}
                      placeholder="https://tavolo.tuodominio.it"
                      disabled={isLoadingServerNet}
                      className="h-9 text-xs font-mono bg-stone-900/80 border-stone-700"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Se protetto da mTLS sul Proxy (HTTPS) con certificato <code className="text-violet-300">.p12</code>: il <strong>Master</strong> lo seleziona sul proprio Android in <strong>Sistema</strong> o <strong>Sezione 4 (SOLO MASTER)</strong>; i <strong>Giocatori</strong> lo selezionano direttamente in <strong>Unisciti al Tavolo → Server</strong>.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => void handleSaveServerNetwork()}
                    disabled={isSavingServerNet || isLoadingServerNet}
                    className="h-9 px-4 text-xs font-semibold gap-2 bg-violet-600 hover:bg-violet-500 text-white"
                  >
                    {isSavingServerNet ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    <span>Salva Indirizzi in Sistema</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-card/75 border-violet-500/35">
              <CardHeader className="p-4 sm:p-5 pb-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <CardTitle className="text-base font-headline flex items-center gap-2 text-violet-200">
                    <ShieldCheck className="h-5 w-5 text-violet-400 shrink-0" />
                    <span>Certificato Client mTLS (.p12 Android)</span>
                  </CardTitle>
                  <span
                    className={
                      mtlsStatus.hasAlias
                        ? 'text-xs font-semibold text-emerald-400'
                        : 'text-xs font-medium text-muted-foreground'
                    }
                  >
                    {mtlsStatus.hasAlias ? `Attivo: ${mtlsStatus.alias}` : 'Nessun certificato selezionato'}
                  </span>
                </div>
                <CardDescription className="text-xs leading-relaxed">
                  Se il tuo Proxy (HTTPS) richiede autenticazione mTLS con file <code className="text-violet-300">.p12</code> installato nello spazio sicuro Android, collegalo qui una sola volta per sincronizzare il dispositivo Master.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 sm:p-5 pt-0 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={() => void handleSelectMtlsCert()}
                    disabled={isSelectingMtls || !isCapacitorApp}
                    className="h-9 px-4 text-xs font-semibold gap-2 bg-violet-600 hover:bg-violet-500 text-white"
                  >
                    {isSelectingMtls ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                    <span>{mtlsStatus.hasAlias ? 'Cambia Certificato (.p12)' : 'Seleziona Certificato (.p12)'}</span>
                  </Button>
                  {mtlsStatus.hasAlias && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleClearMtlsCert()}
                      className="h-9 px-3 text-xs gap-1.5 border-rose-500/40 text-rose-300 hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Rimuovi</span>
                    </Button>
                  )}
                </div>
                {!mtlsStatus.supported && isCapacitorApp && (
                  <p className="text-[11px] text-amber-300/90">
                    Nota: per attivare il selettore nativo KeyChain mTLS assicurati di aver compilato un APK aggiornato dopo questa modifica.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Riga 2: Backup & Ripristino (3 colonne uniformi) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary uppercase tracking-wider">
              <Database className="h-4 w-4 text-primary shrink-0" />
              <span>Backup &amp; Ripristino Campagna</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
              <Card className="bg-card/75 border-border/80 flex flex-col justify-between">
                <CardHeader className="p-4 pb-3">
                  <CardTitle className="text-sm font-headline flex items-center gap-2 text-foreground">
                    <Download className="h-4 w-4 text-primary shrink-0" />
                    <span>Backup Dati (JSON)</span>
                  </CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    Esporta cronache, personaggi, PNG, magie, mostri e impostazioni del database.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <Button onClick={onBackupData} variant="secondary" className="w-full h-10 text-xs font-semibold gap-2">
                    <Download className="h-4 w-4 shrink-0" />
                    <span>Scarica Backup Dati</span>
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-card/75 border-border/80 flex flex-col justify-between">
                <CardHeader className="p-4 pb-3">
                  <CardTitle className="text-sm font-headline flex items-center gap-2 text-foreground">
                    <ImageIcon className="h-4 w-4 text-sky-400 shrink-0" />
                    <span>Backup Immagini</span>
                  </CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    Esporta ritratti, mappe e illustrazioni salvate in un file pacchetto separato.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <Button onClick={onBackupImages} variant="secondary" className="w-full h-10 text-xs font-semibold gap-2">
                    <ImageIcon className="h-4 w-4 shrink-0" />
                    <span>Scarica Immagini</span>
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-card/75 border-border/80 flex flex-col justify-between">
                <CardHeader className="p-4 pb-3">
                  <CardTitle className="text-sm font-headline flex items-center gap-2 text-foreground">
                    <Upload className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Ripristina Backup</span>
                  </CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    Importa un file JSON di dati (e successivamente quello delle immagini) su questo dispositivo.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <Button
                    asChild
                    variant="outline"
                    className="w-full h-10 text-xs font-semibold gap-2 cursor-pointer"
                  >
                    <label
                      htmlFor="restore-backup-input"
                      className="cursor-pointer flex items-center justify-center gap-2 w-full h-full"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>Carica File Backup</span>
                    </label>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Riga 3: Nuova Campagna + Scorciatoie rapide proporzionate */}
          <Card className="bg-card/75 border-border/80">
            <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h4 className="text-base font-headline flex items-center gap-2 text-foreground">
                  <Sparkles className="h-4 w-4 text-primary shrink-0" />
                  <span>Crea Nuova Campagna</span>
                </h4>
                <p className="text-xs text-muted-foreground">
                  Avvia la procedura guidata per creare o generare una nuova campagna. Quella attuale resta salvata.
                </p>
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" className="h-10 px-4 text-xs font-semibold gap-2 shrink-0">
                    <Plus className="h-4 w-4 text-primary" />
                    <span>Nuova Campagna</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="w-[95vw] max-w-md">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Creare una Nuova Campagna?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Verrai portato alla schermata di creazione guidata. La campagna attuale non verrà modificata.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annulla</AlertDialogCancel>
                    <AlertDialogAction onClick={onNewCampaign}>Continua</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardContent>
          </Card>

          {/* Riga 4: Recupero Docker Compose YAML (sempre disponibile anche offline su Android) */}
          <DockerComposeBackupCard />
        </TabsContent>

        {/* TAB 2: IA & Chiavi API (Globale + 6 Sezioni + Quote + Modelli) */}
        <TabsContent value="ai" className="mt-0">
          <SettingsView campaignId={campaign.id} />
        </TabsContent>

        {/* TAB 3: Tavolo Live, QR & Visibilità Schede Giocatori */}
        <TabsContent value="live" className="space-y-6 mt-0">
          <LiveTableHostPanel campaignId={campaign.id} />
          <Card className="bg-card/75 border border-amber-900/40 p-4 sm:p-6">
            <CardHeader className="px-0 pt-0 pb-4">
              <CardTitle className="text-lg font-headline font-bold text-amber-200 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-400" />
                <span>Controllo Visibilità Schede Giocatore</span>
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Scegli quali strumenti e sezioni sono visibili o oscurati per i giocatori quando l&apos;app è in Modalità Giocatore.
              </CardDescription>
            </CardHeader>
            <PlayerPermissionsMatrix campaignId={campaign.id} />
          </Card>
        </TabsContent>

        {/* TAB 4: Immagini & Asset */}
        <TabsContent value="assets" className="space-y-6 mt-0">
          <SystemAssetsTools onChanged={() => setAssetsRefreshKey((k) => k + 1)} />
          <Card className="bg-card/75 border-border/80">
            <CardHeader className="p-4 sm:p-5 pb-3">
              <CardTitle className="text-base font-headline flex items-center gap-2 text-foreground">
                <ImageIcon className="h-5 w-5 text-sky-400 shrink-0" />
                <span>Archivio File Immagini su Disco</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Cerca immagini salvate, trova eventuali file orfani non più collegati o rimuovi singoli asset.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 pt-0">
              <AssetList key={assetsRefreshKey} />
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: Sfondi & Tema */}
        <TabsContent value="backgrounds" className="mt-0">
          <BackgroundCustomizer />
        </TabsContent>

        {/* TAB 6: Database & Manutenzione */}
        <TabsContent value="maintenance" className="mt-0">
          <SystemMaintenanceTools campaign={campaign} />
        </TabsContent>

        {/* TAB 7: Compendio Homebrew */}
        <TabsContent value="homebrew" className="mt-0">
          <HomebrewCompendium campaign={campaign} />
        </TabsContent>

        {/* TAB 8: Log & Errori */}
        <TabsContent value="logs" className="mt-0">
          <SystemLogsViewer />
        </TabsContent>

        {/* TAB 9: Guida Completa */}
        <TabsContent value="guide" className="mt-0">
          <AppGuideView />
        </TabsContent>
      </Tabs>
    </div>
  );
}
