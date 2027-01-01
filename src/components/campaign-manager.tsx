'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';
import { ApiKeyGuidedModal } from '@/components/api-key-guided-modal';
import type { Campaign, CampaignWithRelations, Session, MagicItem, Monster, Spell, Skill, PlayerCharacter, Weapon, Armor, LetterPreset, Shop, WorldLocation, Npc, Combat } from '@/lib/types';
import { CampaignHub } from '@/components/campaign-hub';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import { cn } from '@/lib/utils';
import * as actions from '@/lib/platform/client-actions';
import {
    createCampaignAdapter as createCampaign,
    updateCampaignInfoAdapter as updateCampaignInfo,
    importSessionAdapter as importSession,
    summarizeCampaignAdapter as summarizeCampaign,
    updateSessionTitleAdapter as updateSessionTitle,
    updateSessionNumberAdapter as updateSessionNumber,
    updateSessionNotesAdapter as updateSessionNotes,
    deleteSessionAdapter as deleteSession,
    reorderSessionsAdapter as reorderSessions,
    updateSessionXpAdapter as updateSessionXp,
    toggleSessionReadStatusAdapter as toggleSessionReadStatus,
    clearSessionLootAdapter as clearSessionLoot,
    savePlayerCharacterAdapter as savePlayerCharacter,
    deletePlayerCharacterAdapter as deletePlayerCharacter,
    saveSkillAdapter as saveSkill,
    deleteSkillAdapter as deleteSkill,
    toggleItemPossessionAdapter as toggleItemPossession,
    saveMagicItemAdapter as saveMagicItem,
    deleteMagicItemAdapter as deleteMagicItem,
    saveMonsterAdapter as saveMonster,
    deleteMonsterAdapter as deleteMonster,
    saveSpellAdapter as saveSpell,
    deleteSpellAdapter as deleteSpell,
    triggerBootstrapReload,
} from '@/lib/platform/actions-adapter';

async function callBackupApi(url: string, options: RequestInit & { timeoutMs?: number } = {}) {
  const timeoutMs = options.timeoutMs ?? 60000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { timeoutMs: _ignored, ...restOptions } = options;
    const res = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...restOptions,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(restOptions.body ? { 'Content-Type': 'application/json' } : {}),
        ...(restOptions.headers || {}),
      },
    });

    const rawText = await res.text();
    let parsed: any = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
      throw new Error(
        `Risposta non valida dal server (HTTP ${res.status})${snippet ? `: ${snippet}` : ''}`
      );
    }

    if (!res.ok || !parsed?.success) {
      throw new Error(parsed?.error || `Errore server (HTTP ${res.status})`);
    }
    return parsed;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Timeout durante la comunicazione con il server per il backup. Riprova.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
import { useToast } from '@/hooks/use-toast';
import { 
    Check, 
    Loader2, 
    Beer, 
    LibraryBig, 
    Hammer, 
    Library, 
    BrainCircuit, 
    Shield, 
    Sparkles, 
    Skull, 
    Wand, 
    Map, 
    Mail, 
    Store, 
    MapPin, 
    UserCircle, 
    Sword, 
    LayoutGrid,
    Palette,
    Settings,
    Pencil,
    ChevronsUpDown,
    Users,
    BookMarked,
    BookOpen,
    Compass,
    Trophy,
    ArrowLeft,
    Package,
    FileText,
    ScrollText,
    ChevronRight,
    X,
    Zap,
    Castle,
    Dices,
    Gem
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarProvider, SidebarInset, useSidebar } from '@/components/ui/sidebar';
import { SidebarNav } from './sidebar-nav';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './ui/sheet';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { SidebarTriggerIcon } from './sidebar-trigger-icon';
import { QuickLockButton } from './quick-lock-button';
import { PlayerModeToggle } from './player-mode-toggle';
import { LiveStatusBadge } from './live-status-badge';
import { WhisperInboxButton } from './whisper-inbox-button';
import { 
  getBackgroundSettings, 
  DEFAULT_BACKGROUND_SETTINGS,
  resolveBackgroundStyle, 
  BackgroundConfig 
} from '@/lib/background-storage';
import { BlockedViewShield } from './blocked-view-shield';
import { getIsLocked, touchActivity, checkAutoLockExpiry, isPlayerMode, isLiveClientActive, getBlockedViews, isPinConfigured, isPasswordConfigured, syncFromDatabase, clearLocalPinProtection, DEFAULT_BLOCKED_VIEWS } from '@/lib/pin-storage';
import { DeviceSyncProvider } from './device-sync-provider';
import dynamic from 'next/dynamic';
import { retryChunkImport } from '@/lib/dynamic-with-retry';
import { ArcaneLoadingScreen } from './arcane-loading-screen';

const CampaignInitializer = dynamic(
  () => retryChunkImport(() => import('@/components/campaign-initializer').then((m) => m.CampaignInitializer)),
  { loading: () => <ArcaneLoadingScreen title="Inizializzazione Reame" subtitle="Preparazione cronache..." variant="fullscreen" />, ssr: false }
);
const CampaignDashboard = dynamic(
  () => retryChunkImport(() => import('@/components/campaign-dashboard').then((m) => m.CampaignDashboard)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const LockOverlay = dynamic(
  () => retryChunkImport(() => import('./lock-overlay').then((m) => m.LockOverlay)),
  { ssr: false }
);
const PinConfigDialog = dynamic(
  () => retryChunkImport(() => import('./pin-config-dialog').then((m) => m.PinConfigDialog)),
  { ssr: false }
);
const HostTableDialog = dynamic(
  () => retryChunkImport(() => import('./host-table-dialog').then((m) => m.HostTableDialog)),
  { ssr: false }
);
const MasterCommsHeaderButton = dynamic(
  () => retryChunkImport(() => import('./table-comms-center').then((m) => m.MasterCommsHeaderButton)),
  { ssr: false }
);
const TableCommsCenter = dynamic(
  () => retryChunkImport(() => import('./table-comms-center').then((m) => m.TableCommsCenter)),
  { ssr: false }
);

function SectionDynamicFallback() {
  return (
    <ArcaneLoadingScreen
      title="Apertura del Grimorio"
      subtitle="Sfogliando le pagine della sezione..."
      variant="section"
    />
  );
}

const SystemPanel = dynamic(
  () => retryChunkImport(() => import('./system-panel').then((m) => m.SystemPanel)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const EquipmentDb = dynamic(
  () => retryChunkImport(() => import('./equipment-db').then((m) => m.EquipmentDb)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const MonstersDb = dynamic(
  () => retryChunkImport(() => import('./monsters-db').then((m) => m.MonstersDb)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const SpellsDb = dynamic(
  () => retryChunkImport(() => import('./spells-db').then((m) => m.SpellsDb)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const SkillsDb = dynamic(
  () => retryChunkImport(() => import('./skills-db').then((m) => m.SkillsDb)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const MapGenerator = dynamic(
  () => retryChunkImport(() => import('./map-generator').then((m) => m.MapGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const ContentImporterNew = dynamic(
  () => retryChunkImport(() => import('./content-importer-new').then((m) => m.ContentImporterNew)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const ManualeDb = dynamic(
  () => retryChunkImport(() => import('./manuale-db').then((m) => m.ManualeDb)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const UnifiedCardGenerator = dynamic(
  () => retryChunkImport(() => import('./unified-card-generator').then((m) => m.UnifiedCardGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const ExperimentalCardGenerator = dynamic(
  () => retryChunkImport(() => import('./experimental-card-generator').then((m) => m.ExperimentalCardGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const CardBackgroundUploader = dynamic(
  () => retryChunkImport(() => import('./card-background-uploader').then((m) => m.CardBackgroundUploader)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const LetterGenerator = dynamic(
  () => retryChunkImport(() => import('./letter-generator').then((m) => m.LetterGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const ShopManager = dynamic(
  () => retryChunkImport(() => import('./shop-manager').then((m) => m.ShopManager)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const WorldArchitect = dynamic(
  () => retryChunkImport(() => import('./world-architect').then((m) => m.WorldArchitect)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const BastionManager = dynamic(
  () => retryChunkImport(() => import('./bastion-manager').then((m) => m.BastionManager)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const DiceRoller = dynamic(
  () => retryChunkImport(() => import('@/components/dice-roller').then((m) => m.DiceRoller)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const NpcGenerator = dynamic(
  () => retryChunkImport(() => import('./npc-generator').then((m) => m.NpcGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const CombatGenerator = dynamic(
  () => retryChunkImport(() => import('./combat-generator').then((m) => m.CombatGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const TreasureGenerator = dynamic(
  () => retryChunkImport(() => import('./treasure-generator').then((m) => m.TreasureGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const NpcSummary = dynamic(
  () => retryChunkImport(() => import('./npc-summary').then((m) => m.NpcSummary)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const PlayerCharactersDb = dynamic(
  () => retryChunkImport(() => import('./player-characters-db').then((m) => m.PlayerCharactersDb)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const ArchiveView = dynamic(
  () => retryChunkImport(() => import('./archive-view').then((m) => m.ArchiveView)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const SettingsView = dynamic(
  () => retryChunkImport(() => import('./settings-view').then((m) => m.SettingsView)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const HomebrewCompendium = dynamic(
  () => retryChunkImport(() => import('./homebrew-compendium').then((m) => m.HomebrewCompendium)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const QuickImprovWidget = dynamic(
  () => retryChunkImport(() => import('./quick-improv-widget').then((m) => m.QuickImprovWidget)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const LoreView = dynamic(
  () => retryChunkImport(() => import('./lore-view').then((m) => m.LoreView)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const GranularQuestCreator = dynamic(
  () => retryChunkImport(() => import('./dnd/granular-quest-creator').then((m) => m.GranularQuestCreator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const QuickQuestGenerator = dynamic(
  () => retryChunkImport(() => import('./quick-quest-generator').then((m) => m.QuickQuestGenerator)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const PartyXpManager = dynamic(
  () => retryChunkImport(() => import('./dnd/party-xp-manager').then((m) => m.PartyXpManager)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const OracoloAi = dynamic(
  () => retryChunkImport(() => import('./oracolo-ai').then((m) => m.OracoloAi)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);
const ZainoView = dynamic(
  () => retryChunkImport(() => import('./zaino-view').then((m) => m.ZainoView)),
  { loading: () => <SectionDynamicFallback />, ssr: false }
);

type CampaignManagerProps = {
  campaigns: Campaign[];
  activeCampaign: CampaignWithRelations | null;
  initialView?: string;
  sessions: Session[];
  dbMagicItems?: MagicItem[];
  dbMonsters?: Monster[];
  dbSpells?: Spell[];
  allArmor?: Armor[];
  allWeapons?: Weapon[];
  magicArmor?: MagicItem[];
  magicWeapons?: MagicItem[];
  skills?: Skill[];
  possessedItems: string[];
  allItems?: MagicItem[];
  letterPresets: LetterPreset[];
  shops: Shop[];
  worldLocations: WorldLocation[];
  npcs: Npc[];
  combats: Combat[];
  customSpells?: Spell[];
  customSkills?: Skill[];
  dbSettings?: Record<string, string>;
  onReloadData?: (options?: boolean | { forceFull?: boolean }) => Promise<void> | void;
};

const VIEW_METADATA: Record<string, { title: string, desc: string, icon: any }> = {
    'storia': { title: 'Storia & Cronache', desc: 'Cronache & Trama del DM.', icon: ScrollText },
    'quest-creator': { title: 'Crea Nuova Quest (Granulare)', desc: 'Generatore avanzato per storie, PG, PNG e agganci.', icon: Compass },
    'quest-al-volo': { title: 'Quest Rapida', desc: 'Generatore rapido per città, villaggi, viaggi e dicerie.', icon: Zap },
    'oracolo-ai': { title: 'Oracolo', desc: 'Chiedi consigli sulle regole, storia dei Forgotten Realms e pianifica le tue quest.', icon: BrainCircuit },
    'party-xp': { title: 'Assegnazione PX Party', desc: 'Calcolo e distribuzione ufficiale dei Punti Esperienza.', icon: Trophy },
    'lore': { title: 'Lore & Ambientazione', desc: 'Dossier canonici, fazioni, città e cronologie.', icon: BookMarked },
    'scheda-pg': { title: 'Scheda PG', desc: 'Scheda personaggio completa D&D.', icon: FileText },
    'bastioni': { title: 'Bastioni (2024)', desc: 'Gestione ufficiale dei Bastioni D&D 2024 (DMG Cap. 8) per ogni Personaggio Giocante.', icon: Castle },
    'dadi': { title: 'Lancia Dadi', desc: 'Tutti i dadi di D&D (d4–d100) con formule, vantaggio, effetti e storico.', icon: Dices },
    'personaggi': { title: 'Personaggi Giocanti', desc: 'Gestisci gli eroi della tua storia.', icon: Users },
    'taverna': { title: 'Taverna', desc: "L'Oste serve risposte e sussurra segreti...", icon: Beer },
    'biblioteca': { title: 'Biblioteca delle Cronache', desc: 'Ogni volume racchiude un\'era di gesta.', icon: LibraryBig },
    'riepilogo-png': { title: 'Anagrafe dei PNG', desc: 'Directory centrale dei personaggi incontrati.', icon: UserCircle },
    'homebrew': { title: 'Compendio Homebrew', desc: 'Regole della tua ambientazione e logiche IA.', icon: Hammer },
    'manuale': { title: 'Manuale di Gioco', desc: 'Consulta le regole del PHB, DMG e del Tesserato.', icon: BookOpen },
    'manuale-importa': { title: 'Importazione Intelligente', desc: 'Estrai dati tecnici dai tuoi manuali con scansione visiva e ritaglio token.', icon: Sparkles },
    'abilità': { title: 'Abilità', desc: 'Consulta il compendio delle capacità.', icon: BrainCircuit },
    'zaino': { title: 'Zaino & Casse', desc: 'Inventario personale, casse, bastione, gilda e contenitori personalizzati.', icon: Package },
    'equipaggiamento': { title: 'Armeria', desc: 'Armi, armature e strumenti d\'assedio (magici e non).', icon: Sword },
    'oggetti': { title: 'Oggetti', desc: 'Reliquie, pozioni, oggetti meravigliosi e attrezzatura varia.', icon: Package },
    'bestiario': { title: 'Bestiario', desc: 'Statistiche e illustrazioni delle creature.', icon: Skull },
    'magie': { title: 'Incantesimi', desc: 'Il grimorio arcano della campagna.', icon: Wand },
    'mappe': { title: 'Studio Cartografico', desc: 'Crea mappe tattiche con pennelli materici, livelli, tavoletta grafica, timbri e griglia.', icon: Map },
    'lettere': { title: 'Ordini e Lettere', desc: 'Crea pergamene e decreti realistici.', icon: Mail },
    'botteghe': { title: 'Botteghe ed Empori', desc: 'Mercanti unici e inventari speciali.', icon: Store },
    'architetto': { title: 'Architetto di Mondi', desc: 'Plasmare luoghi, atmosfere e segreti.', icon: MapPin },
    'anagrafe': { title: 'Emporio dei Volti', desc: 'Generare identità e psicologie profonde.', icon: UserCircle },
    'combattimenti': { title: 'Arena del Destino', desc: 'Configura scontri tattici bilanciati.', icon: Sword },
    'tesori': { title: 'Generatore di Tesori', desc: 'Crea bottini coerenti e memorabili.', icon: Sparkles },
    'layout-sperimentale': { title: 'Genera Carte Complete', icon: LayoutGrid, desc: 'Handout professionali per la stampa.' },
    'crea-carte': { title: 'Crea Carte', desc: 'Handout fisici per oggetti e magie.', icon: Hammer },
    'personalizza': { title: 'Personalizza Sfondi', desc: 'Gestisci le texture delle tue carte.', icon: Palette },
    'impostazioni': { title: 'Stato Sistema', desc: 'Verifica configurazione e chiavi API.', icon: Settings },
    'sistema': { title: 'Pannello di Sistema', desc: 'Sicurezza, backup, configurazione API e regole della campagna.', icon: Settings },
};

function ManagerContent(props: CampaignManagerProps & { initialView?: string; onOpenPinConfig?: () => void; onRequestNewCampaign?: () => void }) {
  const { 
    campaigns, activeCampaign, sessions, dbMagicItems, dbMonsters, dbSpells, 
    allArmor, allWeapons, magicArmor, magicWeapons, skills, possessedItems, 
    allItems, letterPresets, shops, worldLocations, npcs, combats, initialView, 
    onOpenPinConfig, onRequestNewCampaign, customSpells, customSkills, dbSettings, onReloadData 
  } = props;

  const router = useRouter();
  const { toast } = useToast();
  const { toggleSidebar } = useSidebar();

  const compendia = useMemo(() => {
    return {
      dbMagicItems: dbMagicItems || [],
      dbMonsters: dbMonsters || [],
      dbSpells: dbSpells || [],
      allArmor: allArmor || [],
      allWeapons: allWeapons || [],
      magicArmor: magicArmor || [],
      magicWeapons: magicWeapons || [],
      skills: skills || [],
      allItems: allItems || dbMagicItems || [],
    };
  }, [
    dbMagicItems, dbMonsters, dbSpells, allItems, skills,
    allArmor, allWeapons, magicArmor, magicWeapons,
  ]);

  const initialStackView =
    initialView && initialView !== 'bacheca' && initialView !== 'nuova' ? initialView : null;
  const [viewStack, setViewStack] = useState<string[]>(initialStackView ? [initialStackView] : []);
  const [overlayView, setOverlayView] = useState<string | null>(initialStackView);
  const [isEditingCampaign, setIsEditingCampaign] = useState(false);
  const [tempName, setTempName] = useState(activeCampaign?.name || '');
  const [tempSetting, setTempSetting] = useState(activeCampaign?.setting || '');
  const [isSavingCampaign, setIsSavingCampaign] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [playerModeActive, setPlayerModeActive] = useState<boolean>(true);
  const [blockedViewsList, setBlockedViewsList] = useState<string[]>(DEFAULT_BLOCKED_VIEWS);
  const [mainBgConfig, setMainBgConfig] = useState<BackgroundConfig>(DEFAULT_BACKGROUND_SETTINGS.main);
  const [assetsEpoch, setAssetsEpoch] = useState<number>(0);
  const [isTopBarScrolled, setIsTopBarScrolled] = useState<boolean>(false);
  const [topBarHeight, setTopBarHeight] = useState<number>(52);
  const [storyFocusState, setStoryFocusState] = useState<{
    active: boolean;
    open: boolean;
    tab: 'mappe' | 'oggetti' | 'png';
    mapCount: number;
  }>({ active: false, open: false, tab: 'mappe', mapCount: 0 });
  const [pcSheetFocusActive, setPcSheetFocusActive] = useState<boolean>(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const scrollPositionsRef = useRef<Record<string, number>>({});
  const handleViewChangeRef = useRef<(v: string | null) => void>(() => {});

  const saveCurrentScroll = useCallback((currentKey: string) => {
    if (typeof window === 'undefined') return;
    const y = window.scrollY || document.documentElement.scrollTop || mainRef.current?.scrollTop || 0;
    scrollPositionsRef.current[currentKey] = y;
  }, []);

  const restoreOrResetScroll = useCallback((targetKey: string, resetToTop: boolean) => {
    if (typeof window === 'undefined') return;
    const targetY = resetToTop ? 0 : (scrollPositionsRef.current[targetKey] ?? 0);
    requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
      if (mainRef.current) {
        mainRef.current.scrollTop = targetY;
      }
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || mainRef.current?.scrollTop || 0;
      setIsTopBarScrolled(y > 8);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const el = topBarRef.current;
    if (!el) return;
    const updateHeight = () => {
      const next = Math.round(el.getBoundingClientRect().height);
      if (next > 0) setTopBarHeight(next);
    };
    updateHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewStack.length, overlayView]);

  useEffect(() => {
    setMainBgConfig(getBackgroundSettings().main);
    setPlayerModeActive(isPlayerMode());
    setBlockedViewsList(getBlockedViews());

    if (typeof window !== 'undefined' && window.location.search.includes('view=nuova')) {
      const cleanUrl = window.location.pathname + (activeCampaign ? `?campaignId=${activeCampaign.id}` : '');
      window.history.replaceState({}, '', cleanUrl);
    }

    const handlePlayerModeChange = (e: any) => {
      setPlayerModeActive(Boolean(e.detail?.isPlayerMode));
    };
    const handleBlockedViewsChange = (e: any) => {
      setBlockedViewsList(e.detail?.blockedViews || []);
    };
    const handleBgChange = (e: any) => {
      if (e.detail?.main) {
        setMainBgConfig(e.detail.main);
      }
    };

    const handleAssetsUpdated = () => {
      setAssetsEpoch(Date.now());
    };

    const handleDataUpdated = (e: Event) => {
      const wantsFull = Boolean((e as CustomEvent)?.detail?.full);
      const win = window as any;
      if (wantsFull) win._refreshPendingFull = true;
      // Simple throttle to avoid rapid refreshes
      if (win._refreshDebounce) clearTimeout(win._refreshDebounce);
      win._refreshDebounce = setTimeout(() => {
        const forceFull = Boolean(win._refreshPendingFull);
        win._refreshPendingFull = false;
        if (onReloadData) {
          void onReloadData(forceFull ? { forceFull: true } : undefined);
        } else {
          triggerBootstrapReload(forceFull ? { full: true } : undefined);
          router.refresh();
        }
      }, 300);
    };

    const handleNavigateView = (e: any) => {
      const target = String(e?.detail?.view || '').trim();
      handleViewChangeRef.current(!target || target === 'bacheca' ? null : target);
    };

    const handleStoryFocusState = (e: Event) => {
      const d = (e as CustomEvent)?.detail;
      if (!d) return;
      setStoryFocusState({
        active: Boolean(d.active),
        open: Boolean(d.open),
        tab: d.tab === 'oggetti' || d.tab === 'png' ? d.tab : 'mappe',
        mapCount: Number(d.mapCount) || 0,
      });
    };

    const handlePcSheetFocus = (e: Event) => {
      const active = Boolean((e as CustomEvent)?.detail?.active);
      setPcSheetFocusActive(active);
    };

    window.addEventListener('dnd-player-mode-changed', handlePlayerModeChange);
    window.addEventListener('dnd-blocked-views-changed', handleBlockedViewsChange);
    window.addEventListener('dnd-backgrounds-changed', handleBgChange);
    window.addEventListener('dnd-assets-updated', handleAssetsUpdated);
    window.addEventListener('dnd-data-updated', handleDataUpdated);
    window.addEventListener('dnd-navigate-view', handleNavigateView);
    window.addEventListener('dnd-story-focus-state', handleStoryFocusState);
    window.addEventListener('dnd-pc-sheet-focus', handlePcSheetFocus);

    return () => {
      window.removeEventListener('dnd-player-mode-changed', handlePlayerModeChange);
      window.removeEventListener('dnd-blocked-views-changed', handleBlockedViewsChange);
      window.removeEventListener('dnd-backgrounds-changed', handleBgChange);
      window.removeEventListener('dnd-assets-updated', handleAssetsUpdated);
      window.removeEventListener('dnd-data-updated', handleDataUpdated);
      window.removeEventListener('dnd-navigate-view', handleNavigateView);
      window.removeEventListener('dnd-story-focus-state', handleStoryFocusState);
      window.removeEventListener('dnd-pc-sheet-focus', handlePcSheetFocus);
    };
  }, [activeCampaign, onReloadData, router]);

  const reloadCampaignData = useCallback(() => {
    if (onReloadData) {
      void onReloadData();
    } else {
      triggerBootstrapReload();
      router.refresh();
    }
  }, [onReloadData, router]);

  const isCurrentViewBlocked = (view: string) => {
    if (!playerModeActive) return false;
    return blockedViewsList.includes(view);
  };

  const handleUpdateCampaign = async () => {
      if (!activeCampaign) return;
      setIsSavingCampaign(true);
      try {
          const res = await updateCampaignInfo(activeCampaign.id, tempName, tempSetting);
          if (res.success) {
              toast({ title: "Dati Campagna Aggiornati!" });
              setIsEditingCampaign(false);
              reloadCampaignData();
          } else throw new Error(res.error || "Errore");
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Errore", description: e.message });
      } finally {
          setIsSavingCampaign(false);
      }
  };

  const wrapReload = useCallback((action: (...args: any[]) => Promise<any>) => async (...args: any[]) => {
      try {
          const res = await action(...args);
          if (res?.success) reloadCampaignData();
          else toast({ variant: 'destructive', title: 'Errore', description: res?.error || 'Operazione non riuscita.' });
          return res;
      } catch (e: any) {
          toast({ variant: 'destructive', title: 'Errore connessione server', description: e?.message || 'Ricarica la pagina e riprova.' });
          return { success: false, error: e?.message || 'Errore connessione server' };
      }
  }, [reloadCampaignData, toast]);

  const wrapReloadFull = useCallback((action: (...args: any[]) => Promise<any>) => async (...args: any[]) => {
      try {
          const res = await action(...args);
          if (res?.success) {
              if (onReloadData) {
                  void onReloadData({ forceFull: true });
              } else {
                  triggerBootstrapReload({ full: true });
                  router.refresh();
              }
          } else {
              toast({ variant: 'destructive', title: 'Errore', description: res?.error || 'Operazione non riuscita.' });
          }
          return res;
      } catch (e: any) {
          toast({ variant: 'destructive', title: 'Errore connessione server', description: e?.message || 'Ricarica la pagina e riprova.' });
          return { success: false, error: e?.message || 'Errore connessione server' };
      }
  }, [onReloadData, router, toast]);

  const handleViewChange = useCallback((v: string | null) => {
    const normalized = !v || v === 'bacheca' ? null : v;
    const currentKey = overlayView || 'bacheca';
    if (normalized === overlayView) return;

    saveCurrentScroll(currentKey);

    if (!normalized) {
      setOverlayView(null);
      restoreOrResetScroll('bacheca', false);
      return;
    }

    const alreadyOpen = viewStack.includes(normalized);
    if (!alreadyOpen) {
      setViewStack((prev) => {
        if (prev.includes(normalized)) return prev;
        const next = [...prev, normalized];
        if (next.length > 5) {
          const dropIdx = next.findIndex((item) => item !== 'storia' && item !== normalized && item !== overlayView);
          if (dropIdx !== -1) {
            const [dropped] = next.splice(dropIdx, 1);
            delete scrollPositionsRef.current[dropped];
          }
        }
        return next;
      });
    }
    setOverlayView(normalized);
    restoreOrResetScroll(normalized, !alreadyOpen);
  }, [overlayView, viewStack, saveCurrentScroll, restoreOrResetScroll]);

  handleViewChangeRef.current = handleViewChange;

  const handleFocusStackView = useCallback((targetView: string | null) => {
    const normalized = !targetView || targetView === 'bacheca' ? null : targetView;
    const currentKey = overlayView || 'bacheca';
    if (normalized === overlayView) return;

    saveCurrentScroll(currentKey);
    setOverlayView(normalized);
    restoreOrResetScroll(normalized || 'bacheca', false);
  }, [overlayView, saveCurrentScroll, restoreOrResetScroll]);

  const handleCloseStackView = useCallback((targetView: string) => {
    delete scrollPositionsRef.current[targetView];
    const idx = viewStack.indexOf(targetView);
    const nextStack = viewStack.filter((item) => item !== targetView);
    setViewStack(nextStack);

    if (overlayView === targetView) {
      const fallbackView = idx > 0 ? nextStack[idx - 1] || null : nextStack[0] || null;
      setOverlayView(fallbackView);
      restoreOrResetScroll(fallbackView || 'bacheca', false);
    }
  }, [viewStack, overlayView, restoreOrResetScroll]);

  const handleGoBack = useCallback(() => {
    if (!overlayView) return;
    if (
      !playerModeActive &&
      pcSheetFocusActive &&
      (overlayView === 'personaggi' || overlayView === 'scheda-pg')
    ) {
      window.dispatchEvent(new CustomEvent('dnd-pc-sheet-exit'));
      return;
    }
    handleCloseStackView(overlayView);
  }, [overlayView, handleCloseStackView, playerModeActive, pcSheetFocusActive]);

  const handleNewCampaign = useCallback(() => {
    if (onRequestNewCampaign) {
      onRequestNewCampaign();
    } else {
      router.push(`/?campaignId=${activeCampaign?.id || ''}&view=nuova`);
    }
  }, [onRequestNewCampaign, router, activeCampaign?.id]);

  const handleBackupData = useCallback(async () => {
    try {
      const res = isStandaloneMobileRuntime()
        ? await actions.getBackupData()
        : await callBackupApi('/api/backup/export?type=data', { method: 'GET' });
      if (res?.data) {
        const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const now = new Date();
        const dateStr = now.toISOString().slice(0, 10);
        const timeStr = now.getHours().toString().padStart(2, '0') + now.getMinutes().toString().padStart(2, '0');
        a.download = `dnd_backup-${dateStr}_${timeStr}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        toast({ variant: 'destructive', title: 'Errore Backup', description: res?.error || 'Impossibile generare il backup.' });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore Backup', description: e?.message || 'Errore durante il download del backup.' });
    }
  }, [toast]);

  const renderToolContent = (view: string) => {
    if (!activeCampaign) return null;
    const content = (() => {
      switch (view) {
        case 'quest-creator': 
          return (
            <GranularQuestCreator
              campaign={activeCampaign}
              onBackToStories={() => handleViewChange('storia')}
              onQuestSaved={() => {
                handleCloseStackView('quest-creator');
                handleViewChange('storia');
                reloadCampaignData();
              }}
              onPcsUpdated={() => {
                reloadCampaignData();
              }}
            />
          );
        case 'quest-al-volo':
          return (
            <QuickQuestGenerator
              campaign={activeCampaign}
              sessions={sessions}
              onQuestSaved={() => {
                reloadCampaignData();
              }}
            />
          );
        case 'oracolo-ai':
          return (
            <OracoloAi
              campaignId={activeCampaign.id}
              dbSpells={compendia.dbSpells}
              dbMonsters={compendia.dbMonsters}
              dbMagicItems={compendia.dbMagicItems}
              skills={compendia.skills}
              worldLocations={worldLocations}
              npcs={npcs}
            />
          );
        case 'party-xp':
          return (
            <PartyXpManager
              campaignId={activeCampaign.id}
              playerCharacters={activeCampaign.playerCharacters || []}
              onClose={() => handleCloseStackView('party-xp')}
              onPcsUpdated={() => {
                reloadCampaignData();
              }}
            />
          );
        case 'scheda-pg':
        case 'personaggi':
          return (
            <PlayerCharactersDb
              campaignId={activeCampaign.id}
              initialCharacters={activeCampaign.playerCharacters}
              oldData={null}
              skills={compendia.skills}
              compendia={compendia}
              onNavigateToSection={(view: string) => setOverlayView(view)}
              onSave={savePlayerCharacter}
              onDelete={deletePlayerCharacter}
              onCharactersUpdated={reloadCampaignData}
            />
          );
        case 'bastioni':
          return (
            <BastionManager
              campaign={activeCampaign}
              worldLocations={worldLocations}
              npcs={npcs}
              playerModeActive={playerModeActive}
            />
          );
        case 'dadi':
          return <DiceRoller />;
        case 'biblioteca': return <ArchiveView campaignId={activeCampaign.id} />;
        case 'homebrew': return <HomebrewCompendium campaign={activeCampaign} />;
        case 'riepilogo-png': return <NpcSummary campaignId={activeCampaign.id} npcs={npcs} />;
        case 'abilità': return <SkillsDb skills={compendia.skills} campaignId={activeCampaign.id} onSave={wrapReload(saveSkill)} onDelete={wrapReload(deleteSkill)} possessedItems={possessedItems} onTogglePossession={(itemName: string) => wrapReload(toggleItemPossession)(activeCampaign.id, itemName)} />;
        case 'zaino':
          return (
            <ZainoView
              campaignId={activeCampaign.id}
              playerCharacters={activeCampaign.playerCharacters || []}
              armor={compendia.allArmor}
              weapons={compendia.allWeapons}
              magicArmor={compendia.magicArmor}
              magicWeapons={compendia.magicWeapons}
              allItems={compendia.allItems}
            />
          );
        case 'oggetti': return <EquipmentDb key="oggetti" mode="magic" campaignId={activeCampaign.id} armor={compendia.allArmor} weapons={compendia.allWeapons} magicArmor={compendia.magicArmor} magicWeapons={compendia.magicWeapons} allItems={compendia.allItems} onSaveItem={wrapReloadFull(saveMagicItem)} onDeleteItem={wrapReloadFull(deleteMagicItem)} possessedItems={possessedItems} onTogglePossession={(itemName: string) => wrapReload(toggleItemPossession)(activeCampaign.id, itemName)} />;
        case 'equipaggiamento': return <EquipmentDb key="equipaggiamento" mode="armory" campaignId={activeCampaign.id} armor={compendia.allArmor} weapons={compendia.allWeapons} magicArmor={compendia.magicArmor} magicWeapons={compendia.magicWeapons} allItems={compendia.allItems} onSaveItem={wrapReloadFull(saveMagicItem)} onDeleteItem={wrapReloadFull(deleteMagicItem)} possessedItems={possessedItems} onTogglePossession={(itemName: string) => wrapReload(toggleItemPossession)(activeCampaign.id, itemName)} />;
        case 'bestiario': return <MonstersDb monsters={compendia.dbMonsters} campaignId={activeCampaign.id} onSave={wrapReload(saveMonster)} onDelete={(idOrName: string, name?: string) => wrapReload(deleteMonster)(idOrName, name, activeCampaign.id)} possessedItems={possessedItems} onTogglePossession={(itemName: string) => wrapReload(toggleItemPossession)(activeCampaign.id, itemName)} />;
        case 'magie': return <SpellsDb spells={compendia.dbSpells} campaignId={activeCampaign.id} onSave={wrapReload(saveSpell)} onDelete={wrapReload(deleteSpell)} possessedItems={possessedItems} onTogglePossession={(itemName: string) => wrapReload(toggleItemPossession)(activeCampaign.id, itemName)} />;
        case 'mappe':
          return (
            <MapGenerator
              campaignId={activeCampaign.id}
              npcs={npcs}
              items={compendia.allItems}
              weapons={compendia.allWeapons}
              armor={compendia.allArmor}
              magicWeapons={compendia.magicWeapons}
              magicArmor={compendia.magicArmor}
            />
          );
        case 'lettere': return <LetterGenerator presets={letterPresets} />;
        case 'botteghe': return <ShopManager campaign={activeCampaign} dbItems={compendia.allItems} savedShops={shops} />;
        case 'architetto': return <WorldArchitect campaign={activeCampaign} savedLocations={worldLocations} />;
        case 'anagrafe': return <NpcGenerator campaign={activeCampaign} savedNpcs={npcs} />;
        case 'combattimenti': return <CombatGenerator campaign={activeCampaign} savedCombats={combats} />;
        case 'tesori': return <TreasureGenerator campaign={activeCampaign} />;
        case 'manuale': return <ManualeDb campaignId={activeCampaign.id} />;
        case 'manuale-importa':
        case 'manuale-importa-new':
          return <ContentImporterNew campaignId={activeCampaign.id} />;
        case 'layout-sperimentale': return <ExperimentalCardGenerator allItems={compendia.allItems} dbSpells={compendia.dbSpells} />;
        case 'crea-carte': return <UnifiedCardGenerator allItems={compendia.allItems} dbSpells={compendia.dbSpells} />;
        case 'personalizza': return <CardBackgroundUploader />;
        case 'impostazioni': return <SettingsView campaignId={activeCampaign.id} />;
        case 'taverna': return <QuickImprovWidget campaignId={activeCampaign.id} inline />;
        case 'lore': return <LoreView campaign={activeCampaign} />;
        case 'sistema':
          return (
            <SystemPanel
              campaign={activeCampaign}
              onOpenPinConfig={() => {
                if (onOpenPinConfig) onOpenPinConfig();
              }}
              onBackupData={async () => {
                try {
                  const res = isStandaloneMobileRuntime()
                    ? await actions.getBackupData()
                    : await callBackupApi('/api/backup/export?type=data', { method: 'GET' });
                  if (res?.data) {
                    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    const now = new Date();
                    const dateStr = now.toISOString().slice(0, 10);
                    const timeStr = now.getHours().toString().padStart(2, '0') + now.getMinutes().toString().padStart(2, '0');
                    a.download = `dnd_backup-${dateStr}_${timeStr}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast({ title: "Backup Dati Scaricato" });
                  } else {
                    toast({ variant: 'destructive', title: "Errore", description: res?.error || "Impossibile scaricare il backup." });
                  }
                } catch (e: any) {
                  toast({ variant: 'destructive', title: "Errore", description: e?.message || "Impossibile scaricare il backup." });
                }
              }}
              onBackupImages={async () => {
                try {
                  toast({ title: "Preparazione backup immagini..." });
                  const res = isStandaloneMobileRuntime()
                    ? await actions.getAssetsBackup()
                    : await callBackupApi('/api/backup/export?type=assets', { method: 'GET' });
                  if (res?.data) {
                    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    const now = new Date();
                    const dateStr = now.toISOString().slice(0, 10);
                    a.download = `dnd_backup-immagini-${dateStr}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast({ title: "Backup Immagini Scaricato" });
                  } else {
                    toast({ variant: 'destructive', title: "Errore", description: res?.error || "Impossibile scaricare le immagini." });
                  }
                } catch (e: any) {
                  toast({ variant: 'destructive', title: "Errore", description: e?.message || "Impossibile scaricare le immagini." });
                }
              }}
              onNewCampaign={() => {
                if (onRequestNewCampaign) {
                  onRequestNewCampaign();
                } else {
                  router.push(`/?campaignId=${activeCampaign?.id || ''}&view=nuova`);
                }
              }}
            />
          );
        default: return null;
      }
    })();

    if (!content) return null;
    return (
      <SectionErrorBoundary sectionTitle={view}>
        {content}
      </SectionErrorBoundary>
    );
  };

  const mainBgStyle = resolveBackgroundStyle('main', mainBgConfig);
  const resolvedMainBgImage = useMemo(() => {
    const raw = mainBgStyle.backgroundImage
      ? `${mainBgStyle.backgroundImage}, url('/hero-dnd-bg.jpg'), url('/api/assets/hero-dnd-bg.jpg')`
      : "url('/hero-dnd-bg.jpg'), url('/api/assets/hero-dnd-bg.jpg')";
    if (!assetsEpoch) return raw;
    return raw.replace(/\/api\/assets\/([^"')?\s]+)/g, `/api/assets/$1?v=${assetsEpoch}`);
  }, [mainBgStyle.backgroundImage, assetsEpoch]);

  return (
    <>
        <ApiKeyGuidedModal onNavigateToAiTab={() => handleViewChange('sistema')} />
        <SidebarNav 
          activeView={overlayView || "bacheca"} 
          onViewChange={handleViewChange} 
          onNewCampaign={handleNewCampaign} 
          onBackup={handleBackupData} 
          onOpenPinConfig={onOpenPinConfig} 
          dbSettings={dbSettings}
        />
        
        <SidebarInset className="relative overflow-x-clip min-h-screen !bg-transparent">
            {/* Sfondo Personalizzabile Dinamico per l'intera app */}
            <div 
              key={`main-bg-${assetsEpoch}`}
              suppressHydrationWarning
              className="fixed inset-0 pointer-events-none bg-cover bg-center transition-all duration-300 -z-10"
              style={{
                backgroundImage: resolvedMainBgImage,
                opacity: mainBgStyle.opacity ?? 0.35,
                filter: mainBgStyle.filter,
              }}
            />
            {/* Overlay di oscuramento protettivo per il contrasto */}
            <div 
              className="fixed inset-0 pointer-events-none transition-all duration-300 -z-10"
              style={{
                backgroundColor: `rgba(12, 10, 9, ${mainBgConfig.overlayDarkness})`
              }}
            />

            <main ref={mainRef} style={{ overflowAnchor: 'none' }} className="w-full p-0 relative z-0">
                {/* Barra superiore sempre visibile e fissa in alto su ogni schermata, integrata con lo sfondo dell'app */}
                <div
                  ref={topBarRef}
                  className={cn(
                    "sticky top-0 z-30 w-full transition-colors duration-200",
                    (isTopBarScrolled || (storyFocusState.active && overlayView === 'storia'))
                      ? "bg-background/85 backdrop-blur-md border-b border-border/50"
                      : "bg-transparent border-b border-transparent"
                  )}
                >
                    <div className="flex items-center justify-between px-2 sm:px-6 py-1 gap-1.5 min-w-0">
                        <div className="flex items-center gap-1 min-w-0 shrink-0">
                            <Button 
                                type="button"
                                variant="ghost" 
                                size="icon" 
                                id="sidebar-toggle-btn"
                                data-sidebar="trigger"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSidebar();
                                }}
                                onTouchEnd={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  toggleSidebar();
                                }}
                                className="h-9 w-9 sm:h-10 sm:w-10 text-primary hover:bg-amber-500/15 touch-manipulation cursor-pointer active:scale-95 transition-transform flex items-center justify-center shrink-0"
                                aria-label="Apri/Chiudi Menu di Navigazione"
                                title="Apri/Chiudi Menu di Navigazione"
                            >
                                <SidebarTriggerIcon className="h-5 w-5 sm:h-6 sm:w-6 pointer-events-none" />
                            </Button>
                            {storyFocusState.active && overlayView === 'storia' ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  window.dispatchEvent(new CustomEvent('dnd-story-focus-exit'));
                                }}
                                className="h-8 px-1.5 sm:px-2.5 gap-1 text-xs font-medium text-muted-foreground hover:text-primary shrink-0 touch-manipulation"
                                title="Torna alla Cronologia"
                                aria-label="Torna alla Cronologia"
                              >
                                <ArrowLeft className="h-4 w-4 shrink-0" />
                                <span className="hidden sm:inline">Cronologia</span>
                              </Button>
                            ) : overlayView ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleGoBack}
                                className="h-8 px-2.5 gap-1 text-xs font-medium border-border/70 bg-background/50 hover:bg-accent shrink-0 touch-manipulation"
                                title="Torna alla schermata precedente"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                <span>Indietro</span>
                              </Button>
                            ) : null}
                        </div>

                        {storyFocusState.active && overlayView === 'storia' ? (
                          <div className="flex items-center gap-1 sm:gap-1.5 ml-auto shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              variant={storyFocusState.open && storyFocusState.tab === 'mappe' ? 'default' : 'outline'}
                              onClick={() =>
                                window.dispatchEvent(
                                  new CustomEvent('dnd-story-focus-toggle-tab', { detail: { tab: 'mappe' } })
                                )
                              }
                              className="h-8 px-2 sm:px-2.5 text-[11px] sm:text-xs gap-1 border-primary/35 whitespace-nowrap shrink-0 touch-manipulation"
                            >
                              <Map className="h-3.5 w-3.5 shrink-0" />
                              <span>Mappe</span>
                              {storyFocusState.mapCount > 0 && (
                                <span className="hidden sm:inline text-[10px] opacity-80 tabular-nums">
                                  ({storyFocusState.mapCount})
                                </span>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={storyFocusState.open && storyFocusState.tab === 'oggetti' ? 'default' : 'outline'}
                              onClick={() =>
                                window.dispatchEvent(
                                  new CustomEvent('dnd-story-focus-toggle-tab', { detail: { tab: 'oggetti' } })
                                )
                              }
                              className="h-8 px-2 sm:px-2.5 text-[11px] sm:text-xs gap-1 border-primary/35 whitespace-nowrap shrink-0 touch-manipulation"
                            >
                              <Gem className="h-3.5 w-3.5 shrink-0" />
                              <span>Oggetti</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={storyFocusState.open && storyFocusState.tab === 'png' ? 'default' : 'outline'}
                              onClick={() =>
                                window.dispatchEvent(
                                  new CustomEvent('dnd-story-focus-toggle-tab', { detail: { tab: 'png' } })
                                )
                              }
                              className="h-8 px-2 sm:px-2.5 text-[11px] sm:text-xs gap-1 border-primary/35 whitespace-nowrap shrink-0 touch-manipulation"
                            >
                              <Users className="h-3.5 w-3.5 shrink-0" />
                              <span>PNG</span>
                            </Button>
                            <QuickLockButton
                              variant="ghost"
                              onOpenConfig={onOpenPinConfig}
                              className="h-8 w-8 shrink-0"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0">
                              <MasterCommsHeaderButton />
                              <WhisperInboxButton />
                              <LiveStatusBadge onHostClick={() => handleViewChange('sistema')} />
                              <PlayerModeToggle variant="ghost" />
                              <QuickLockButton variant="ghost" onOpenConfig={onOpenPinConfig} />
                          </div>
                        )}
                    </div>

                    {viewStack.length > 0 && !(storyFocusState.active && overlayView === 'storia') && (
                      <div
                        className={cn(
                          "flex items-center gap-1.5 px-3 sm:px-6 py-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden transition-colors duration-200",
                          isTopBarScrolled ? "border-t border-border/30" : "border-t border-border/15"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => handleFocusStackView(null)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors shrink-0 touch-manipulation",
                            !overlayView
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                          )}
                        >
                          <Shield className="h-3 w-3" />
                          <span>Bacheca</span>
                        </button>
                        {viewStack.map((viewId) => {
                          const meta = VIEW_METADATA[viewId];
                          const Icon = meta?.icon;
                          const isActive = overlayView === viewId;
                          const shortLabel = meta?.title || viewId;
                          return (
                            <div key={viewId} className="inline-flex items-center gap-1 shrink-0">
                              <ChevronRight className="h-3 w-3 text-muted-foreground/60 shrink-0" />
                              <div
                                className={cn(
                                  "inline-flex items-center rounded-md border text-[11px] font-medium transition-colors overflow-hidden",
                                  isActive
                                    ? "bg-primary/20 text-primary border-primary/50 shadow-sm"
                                    : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleFocusStackView(viewId)}
                                  className="inline-flex items-center gap-1.5 px-2 py-1 whitespace-nowrap touch-manipulation"
                                >
                                  {Icon && <Icon className="h-3 w-3 shrink-0" />}
                                  <span className="max-w-[140px] truncate">{shortLabel}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCloseStackView(viewId);
                                  }}
                                  className="px-1.5 py-1 hover:bg-destructive/20 hover:text-destructive transition-colors touch-manipulation"
                                  aria-label={`Chiudi ${shortLabel}`}
                                  title={`Chiudi ${shortLabel}`}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                </div>

                {(overlayView && overlayView !== 'bacheca' && !(storyFocusState.active && overlayView === 'storia')) && (
                    <header className="flex flex-col border-b pb-1.5 mb-1.5 sm:pb-2 sm:mb-2.5 relative group w-full px-4 sm:px-6 pt-2 sm:pt-3">
                        <div className="flex flex-col items-center justify-center text-center gap-0.5 w-full max-w-4xl mx-auto px-4 md:px-10">
                            <div className="relative flex items-center justify-center w-full">
                                <h1 className="font-headline text-xl sm:text-2xl md:text-4xl font-bold text-primary leading-tight text-center px-2">
                                    {activeCampaign?.name}
                                </h1>
                                <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    {!playerModeActive && (
                                        <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9 shrink-0" onClick={() => setIsEditingCampaign(true)}>
                                            <Pencil className="h-4 w-4" />
                                        </Button>
                                    )}
                                    {campaigns.length > 1 && (
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9 shrink-0">
                                                    <ChevronsUpDown className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>Cambia Campagna</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                {campaigns.map((c) => (
                                                    <DropdownMenuItem key={c.id} onSelect={() => router.push(`/?campaignId=${c.id}&view=storia`)}>
                                                        {c.name}
                                                    </DropdownMenuItem>
                                                ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    )}
                                </div>
                            </div>
                            <p className="text-[10px] md:text-sm text-muted-foreground tracking-[0.2em] uppercase font-light italic mt-0.5">
                                {activeCampaign?.setting}
                            </p>
                        </div>
                    </header>
                )}
                
                <Dialog open={isEditingCampaign} onOpenChange={setIsEditingCampaign}>
                    <DialogContent className="sm:max-w-[425px] w-[95vw]">
                        <DialogHeader>
                            <DialogTitle>Modifica Campagna</DialogTitle>
                            <DialogDescription>Aggiorna le informazioni di base della tua cronaca.</DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 py-4">
                            <div className="space-y-2">
                                <Label>Nome Campagna</Label>
                                <Input value={tempName} onChange={(e) => setTempName(e.target.value)} />
                            </div>
                            <div className="space-y-2">
                                <Label>Ambientazione</Label>
                                <Input value={tempSetting} onChange={(e) => setTempSetting(e.target.value)} />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button variant="ghost" onClick={() => setIsEditingCampaign(false)}>Annulla</Button>
                            <Button onClick={handleUpdateCampaign} disabled={isSavingCampaign}>
                                {isSavingCampaign ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4"/>}
                                Salva
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                <div className="w-full pt-0 mt-0">
                    {activeCampaign && (
                      <>
                        <div
                          key="bacheca"
                          className={overlayView ? 'hidden' : 'block'}
                          style={!overlayView ? { marginTop: -topBarHeight } : undefined}
                        >
                            <CampaignHub 
                                campaign={activeCampaign}
                                sessions={sessions}
                                onNavigateTo={(v) => handleViewChange(v)}
                                onEditCampaign={() => setIsEditingCampaign(true)}
                                campaigns={campaigns}
                                onSelectCampaign={(id) => router.push(`/?campaignId=${id}`)}
                                onToggleSidebar={() => toggleSidebar()}
                                onOpenPinConfig={onOpenPinConfig}
                                topOffset={topBarHeight}
                            />
                        </div>
                        {viewStack.map((viewId) => {
                          const isActiveLayer = overlayView === viewId;
                          const layerKey = viewId;
                          return (
                            <div key={layerKey} className={isActiveLayer ? 'block' : 'hidden'}>
                              {viewId === 'storia' ? (
                                isCurrentViewBlocked('storia') ? (
                                    <BlockedViewShield
                                        viewName="Storia & Cronache"
                                        onGoBack={handleGoBack}
                                        isNotConfigured={!isPinConfigured()}
                                    />
                                ) : (
                                    <div className={cn("px-2.5 sm:px-6", storyFocusState.active ? "py-2" : "space-y-6 py-4")}>
                                        {!storyFocusState.active && (
                                            <div className="flex items-center justify-between border-b border-border/60 pb-3">
                                                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider text-center sm:text-left">
                                                    Cronache & Trama del DM
                                                </div>
                                            </div>
                                        )}
                                        <CampaignDashboard 
                                            campaign={activeCampaign} 
                                            sessions={sessions} 
                                            onImportSession={async (n, t) => { const r = await importSession(n, t, activeCampaign.id, sessions.length + 1); if (r.success) reloadCampaignData(); else toast({ variant: 'destructive', title: 'Errore', description: r.error }); }} 
                                            onSummarizeCampaign={async () => { setIsSummarizing(true); const r = await summarizeCampaign(activeCampaign.id); if (r.success) reloadCampaignData(); setIsSummarizing(false); }} 
                                            isSummarizing={isSummarizing} 
                                            onUpdateSessionTitle={wrapReload(updateSessionTitle)} 
                                            onUpdateSessionNumber={wrapReload(updateSessionNumber)} 
                                            onUpdateSessionNotes={wrapReload(updateSessionNotes)} 
                                            onDeleteSession={wrapReload(deleteSession)} 
                                            onReorderSessions={wrapReload(reorderSessions)} 
                                            onUpdateSessionXp={wrapReload(updateSessionXp)} 
                                            onToggleSessionRead={wrapReload(toggleSessionReadStatus)} 
                                            onClearSessionLoot={wrapReload(clearSessionLoot)} 
                                            onFocusSession={(id: string) => { const s = sessions.find(x => x.id === id); if (s) router.push(`/?campaignId=${activeCampaign.id}&view=storia&focus=${id}`); }}
                                            onNavigateToQuestCreator={() => handleViewChange('quest-creator')}
                                        />
                                    </div>
                                )
                              ) : isCurrentViewBlocked(viewId) ? (
                                <div className="p-4 sm:p-6">
                                    <BlockedViewShield
                                        viewName={VIEW_METADATA[viewId]?.title || viewId}
                                        onGoBack={handleGoBack}
                                        isNotConfigured={!isPinConfigured()}
                                    />
                                </div>
                              ) : (
                                <div className="space-y-3 sm:space-y-6 px-3 sm:px-6 py-2 sm:py-4 animate-in fade-in duration-200">
                                    <div className="flex items-center justify-between border-b border-border/60 pb-2 sm:pb-3">
                                        <div className="flex items-center gap-2">
                                            {VIEW_METADATA[viewId]?.icon && 
                                                (() => {
                                                    const Icon = VIEW_METADATA[viewId].icon;
                                                    return <Icon className="h-4 w-4 text-primary shrink-0" />;
                                                })()
                                            }
                                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                                {VIEW_METADATA[viewId]?.title || viewId}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="w-full">
                                        {renderToolContent(viewId)}
                                    </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </>
                    )}
                </div>
            </main>
        </SidebarInset>
        <HostTableDialog campaignId={activeCampaign?.id} />
        <TableCommsCenter campaignId={activeCampaign?.id} />
    </>
  );
}

export function CampaignManager(props: CampaignManagerProps) {
  const { campaigns, activeCampaign, initialView, onReloadData } = props;
  const LAST_CAMPAIGN_KEY = 'dnd_last_active_campaign_id';
  const router = useRouter();

  const hasPopulatedCampaign = Boolean(
    activeCampaign &&
      activeCampaign.description !== 'Campagna principale generata automaticamente.' &&
      ((activeCampaign.playerCharacters?.length || 0) > 0 ||
        (props.sessions?.length || 0) > 0 ||
        (props.npcs?.length || 0) > 0 ||
        (props.worldLocations?.length || 0) > 0 ||
        (activeCampaign.loreEntries?.length || 0) > 0 ||
        (props.shops?.length || 0) > 0 ||
        (props.combats?.length || 0) > 0)
  );

  // Se non esistono campagne (o c'è solo un segnaposto vuoto), mostra la schermata iniziale di creazione / ripristino
  const [isCreating, setIsCreating] = useState<boolean>(() => {
    if (!activeCampaign || !campaigns || campaigns.length === 0) return true;
    if (activeCampaign.description === 'Campagna principale generata automaticamente.' && !hasPopulatedCampaign) {
      return true;
    }
    return false;
  });
  const REQUIRE_MASTER_PIN_KEY = 'dnd_require_master_pin';
  const [loading, setLoading] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [isLocked, setIsLockedState] = useState<boolean>(false);
  const [isPinDialogOpen, setIsPinDialogOpen] = useState<boolean>(false);
  const [pinConfigOnboardingMode, setPinConfigOnboardingMode] = useState<boolean>(false);
  const [forcePinSetup, setForcePinSetup] = useState<boolean>(false);
  const [pendingTargetView, setPendingTargetView] = useState<string | null>(null);
  const activeCampaignRef = useRef(activeCampaign);
  activeCampaignRef.current = activeCampaign;
  const onReloadDataRef = useRef(onReloadData);
  onReloadDataRef.current = onReloadData;
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = sessionStorage.getItem('dnd_pending_restore_toast');
      if (raw) {
        sessionStorage.removeItem('dnd_pending_restore_toast');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.title) {
          setTimeout(() => {
            toast(parsed);
          }, 120);
        }
      }
    } catch {}
  }, [toast]);

  const prevActiveCampaignIdRef = useRef<string | null>(activeCampaign?.id ?? null);

  // Memorizza l'ultima campagna attiva in localStorage e chiude schermata iniziale quando diventa disponibile una campagna reale
  useEffect(() => {
    const prevId = prevActiveCampaignIdRef.current;
    const currId = activeCampaign?.id ?? null;
    prevActiveCampaignIdRef.current = currId;

    if (activeCampaign && isLiveClientActive()) {
      setIsCreating(false);
    } else if (!prevId && currId && activeCampaign?.description !== 'Campagna principale generata automaticamente.') {
      setIsCreating(false);
    } else if (!activeCampaign && (!campaigns || campaigns.length === 0)) {
      setIsCreating(true);
    }
    if (activeCampaign?.id && typeof window !== 'undefined' && !isLiveClientActive()) {
      try {
        localStorage.setItem(LAST_CAMPAIGN_KEY, activeCampaign.id);
      } catch {}
    }
  }, [activeCampaign, campaigns]);

  useEffect(() => {
    setIsLockedState(getIsLocked());

    const handleLock = (e: any) => {
      setIsLockedState(Boolean(e.detail?.isLocked));
    };
    window.addEventListener('dnd-lock-state-changed', handleLock);

    const handleOpenPinConfig = (e: any) => {
      const isOnboardingSetup = Boolean(e?.detail?.onboardingSetup);
      setPinConfigOnboardingMode(isOnboardingSetup);
      setIsPinDialogOpen(true);
    };
    window.addEventListener('dnd-open-pin-config', handleOpenPinConfig);

    const handleMasterUnlockedFromOnboarding = () => {
      if (!activeCampaignRef.current || !isPinConfigured() || !isPasswordConfigured()) {
        setIsCreating(true);
      } else {
        setIsCreating(false);
      }
    };
    window.addEventListener('dnd-master-unlocked-from-onboarding', handleMasterUnlockedFromOnboarding);

    const handlePlayerOnboardingComplete = async (e: any) => {
      const targetView = e?.detail?.targetView === 'scheda-pg' ? 'scheda-pg' : 'bacheca';
      setPendingTargetView(targetView);

      if (!activeCampaignRef.current) {
        setLoading(true);
        try {
          const res = await createCampaign({
            name: 'Cronache del Reame',
            setting: 'Forgotten Realms',
            description: 'Campagna principale generata automaticamente.',
          });
          const createdId = res?.data?.campaign?.id || res?.data?.id;
          if (res?.success && createdId) {
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(LAST_CAMPAIGN_KEY, createdId);
              } catch {}
            }
            if (onReloadDataRef.current) {
              await onReloadDataRef.current();
            } else {
              triggerBootstrapReload();
            }
          }
        } catch (err) {
          console.error('Errore creazione campagna base per giocatore:', err);
        } finally {
          setLoading(false);
        }
      }

      setIsCreating(false);
      if (typeof window !== 'undefined') {
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('dnd-navigate-view', { detail: { view: targetView } }));
        }, 0);
      }
    };
    window.addEventListener('dnd-player-onboarding-complete', handlePlayerOnboardingComplete);

    const handlePinConfigChanged = () => {
      if (isPinConfigured() && isPasswordConfigured()) {
        try {
          localStorage.removeItem(REQUIRE_MASTER_PIN_KEY);
        } catch {}
        setForcePinSetup(false);
      }
    };
    window.addEventListener('dnd-pin-config-changed', handlePinConfigChanged);

    const recordActivity = () => {
      touchActivity();
    };
    window.addEventListener('mousemove', recordActivity, { passive: true });
    window.addEventListener('touchstart', recordActivity, { passive: true });
    window.addEventListener('keydown', recordActivity, { passive: true });

    const interval = setInterval(() => {
      checkAutoLockExpiry();
    }, 20000);

    return () => {
      window.removeEventListener('dnd-lock-state-changed', handleLock);
      window.removeEventListener('dnd-open-pin-config', handleOpenPinConfig);
      window.removeEventListener('dnd-master-unlocked-from-onboarding', handleMasterUnlockedFromOnboarding);
      window.removeEventListener('dnd-player-onboarding-complete', handlePlayerOnboardingComplete);
      window.removeEventListener('dnd-pin-config-changed', handlePinConfigChanged);
      window.removeEventListener('mousemove', recordActivity);
      window.removeEventListener('touchstart', recordActivity);
      window.removeEventListener('keydown', recordActivity);
      clearInterval(interval);
    };
  }, [hasPopulatedCampaign]);

  useEffect(() => {
    if (props.dbSettings && Object.keys(props.dbSettings).length > 0) {
      syncFromDatabase(props.dbSettings);
    }
  }, [props.dbSettings]);

  const evaluateMandatoryPinSetup = useCallback(() => {
    if (typeof window === 'undefined' || isRestoringBackup) return;
    let requireFlag = false;
    try {
      requireFlag = localStorage.getItem(REQUIRE_MASTER_PIN_KEY) === '1';
    } catch {}
    const hasPin = (isPinConfigured() && isPasswordConfigured()) || (Boolean(props.dbSettings?.master_pin_hash) && Boolean(props.dbSettings?.master_password_hash));
    if (hasPin) {
      try {
        localStorage.removeItem(REQUIRE_MASTER_PIN_KEY);
      } catch {}
      setForcePinSetup(false);
      return;
    }
    if (requireFlag && activeCampaign && !isCreating && !isLiveClientActive() && !isPlayerMode()) {
      setForcePinSetup(true);
      setPinConfigOnboardingMode(false);
      setIsPinDialogOpen(true);
    }
  }, [activeCampaign, isCreating, isRestoringBackup, props.dbSettings]);

  useEffect(() => {
    evaluateMandatoryPinSetup();
    const handleModeChange = () => evaluateMandatoryPinSetup();
    window.addEventListener('dnd-player-mode-changed', handleModeChange);
    return () => window.removeEventListener('dnd-player-mode-changed', handleModeChange);
  }, [evaluateMandatoryPinSetup]);

  // Se activeCampaign non è fornito ma esistono campagne, reindirizza all'ultima attiva salvata
  useEffect(() => {
    if (!activeCampaign && campaigns && campaigns.length > 0 && !isCreating) {
      let targetId = campaigns[0].id;
      if (typeof window !== 'undefined') {
        try {
          const stored = localStorage.getItem(LAST_CAMPAIGN_KEY);
          if (stored && campaigns.some(c => c.id === stored)) {
            targetId = stored;
          }
        } catch {}
      }
      router.replace(`/?campaignId=${encodeURIComponent(targetId)}`);
    }
  }, [activeCampaign, campaigns, isCreating, router]);

  const handleCreateCampaign = async (data: any) => {
    setLoading(true);
    try {
      const result = await createCampaign(data);
      const createdId = result?.data?.campaign?.id || result?.data?.id;
      if (result.success && createdId) {
        if (typeof window !== 'undefined') {
          let dbHasPin = Boolean(props.dbSettings?.master_pin_hash && props.dbSettings?.master_password_hash);
          try {
            const freshSettings = await actions.getSystemSettings();
            if (freshSettings && Object.keys(freshSettings).length > 0) {
              dbHasPin = Boolean(freshSettings.master_pin_hash && freshSettings.master_password_hash);
            }
          } catch {}
          const localPinHash = localStorage.getItem('dnd_master_pin_hash') || '';
          const localPwdHash = localStorage.getItem('dnd_master_pwd_hash') || '';
          const localAutoLock = localStorage.getItem('dnd_master_autolock_min') || '0';
          localStorage.setItem('dnd_master_is_player_mode', 'false');
          localStorage.setItem('dnd_device_last_mode', 'master');
          localStorage.setItem('dnd_role_onboarding_done', '1');
          if (!dbHasPin && localPinHash && localPwdHash) {
            try {
              await actions.saveSystemSetting('master_pin_hash', localPinHash);
              await actions.saveSystemSetting('master_password_hash', localPwdHash);
              await actions.saveSystemSetting('autolock_minutes', localAutoLock);
            } catch {}
            localStorage.removeItem(REQUIRE_MASTER_PIN_KEY);
          } else if (!dbHasPin) {
            localStorage.setItem(REQUIRE_MASTER_PIN_KEY, '1');
          } else {
            localStorage.removeItem(REQUIRE_MASTER_PIN_KEY);
          }
          const devId = localStorage.getItem('dnd_device_id');
          if (devId) {
            try {
              await actions.updateDeviceConfigAction(devId, { mode: 'master' });
            } catch {}
          }
        }
        toast({ title: "Campagna Creata!", description: result.data?.progress || 'Campagna creata con successo.' });
        setIsCreating(false);
        window.location.href = `/?campaignId=${createdId}`;
      } else {
        throw new Error(result.error || "Errore nella creazione della campagna.");
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Errore", description: error.message });
    } finally { 
      setLoading(false); 
    }
  };

  const handleRestoreFile = async (jsonText: string) => {
    setIsRestoringBackup(true);
    if (typeof window !== 'undefined') {
      (window as any).__dndRestoreInProgress = true;
    }
    try {
      const data = JSON.parse(jsonText);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error("Formato backup non valido.");
      }

      let deviceId = '';
      let deviceName = '';
      let preserveMaster = false;
      if (typeof window !== 'undefined') {
        deviceId = localStorage.getItem('dnd_device_id') || '';
        if (!deviceId) {
          deviceId = 'dev_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString().slice(-4);
          localStorage.setItem('dnd_device_id', deviceId);
        }
        deviceName = localStorage.getItem('dnd_device_name') || '';
        if (!deviceName) {
          let defaultName = 'Desktop PC';
          if (/iPad/.test(navigator.userAgent)) defaultName = 'iPad';
          else if (/iPhone/.test(navigator.userAgent)) defaultName = 'iPhone';
          else if (/Android/.test(navigator.userAgent)) defaultName = 'Android';
          else if (/Mobi/i.test(navigator.userAgent)) defaultName = 'Mobile';
          const randomCode = Math.floor(1000 + Math.random() * 9000);
          deviceName = `${defaultName} #${randomCode}`;
          localStorage.setItem('dnd_device_name', deviceName);
        }
        preserveMaster = !activeCampaign || !isPlayerMode() || !isPinConfigured();
      }

      const restoringDevice = deviceId
        ? {
            id: deviceId,
            name: deviceName || 'Dispositivo Master',
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
            preserveMaster,
          }
        : undefined;

      const assets = Array.isArray(data.Assets)
        ? data.Assets
        : Array.isArray(data.assets)
          ? data.assets
          : null;

      const dataKeys = Object.keys(data).filter(
        (k) => k.toLowerCase() !== 'assets' && Array.isArray(data[k])
      );
      const hasTableData = dataKeys.length > 0;

      let targetCampaignId = activeCampaign?.id;

      const uploadAssetsInChunks = async (assetsList: any[]): Promise<number> => {
        const normalized = assetsList
          .map((item: any) => ({
            name: String(item?.name ?? item?.filename ?? item?.Name ?? '').trim(),
            content: String(item?.content ?? item?.dataUrl ?? item?.data ?? item?.Content ?? '').trim(),
          }))
          .filter((item) => item.name && item.content);

        if (normalized.length === 0) {
          throw new Error('Il backup immagini non contiene file validi.');
        }

        let uploadedCount = 0;
        if (isStandaloneMobileRuntime()) {
          const res: any = await actions.uploadBatchImages(normalized);
          if (!res?.success) throw new Error(res?.error || "Errore caricamento immagini mobile.");
          uploadedCount = Number(res?.data?.count ?? res?.data?.paths?.length ?? 0);
        } else {
          const chunkSize = 2;
          for (let i = 0; i < normalized.length; i += chunkSize) {
            const chunk = normalized.slice(i, i + chunkSize);
            const res = await callBackupApi('/api/backup/assets', {
              method: 'POST',
              body: JSON.stringify({ images: chunk }),
            });
            uploadedCount += Number(res?.count ?? res?.paths?.length ?? 0);
          }
        }

        if (uploadedCount === 0) {
          throw new Error('Nessuna immagine salvata dal file di backup.');
        }
        return uploadedCount;
      };

      let pendingToast: { title: string; description?: string } = {
        title: "Backup Ripristinato con Successo!",
      };
      let uploadedAssetsCount = 0;

      if (assets && assets.length > 0 && !hasTableData) {
        uploadedAssetsCount = await uploadAssetsInChunks(assets);
        let relinkedCount = 0;
        try {
          const relinkRes = await actions.relinkImagesAction();
          if (relinkRes?.success) {
            relinkedCount = Number(relinkRes?.data?.relinkedCount || 0);
          }
        } catch {}
        pendingToast = {
          title: "Backup Immagini Ripristinato!",
          description:
            relinkedCount > 0
              ? `Ripristinati ${uploadedAssetsCount} file immagine e aggiornati ${relinkedCount} collegamenti.`
              : `Ripristinati ${uploadedAssetsCount} file immagine con successo.`,
        };
        toast(pendingToast);
      } else {
        const dbData: Record<string, any> = {};
        for (const k of dataKeys) {
          dbData[k] = data[k];
        }

        if (isStandaloneMobileRuntime()) {
          const res = await actions.restoreBackupData(dbData);
          if (!res.success) throw new Error(res.error || "Errore ripristino database mobile.");
          targetCampaignId = res?.data?.campaignId || activeCampaign?.id;
        } else {
          const serializedSize = JSON.stringify(dbData).length;
          if (serializedSize <= 400_000) {
            const res = await callBackupApi('/api/backup/restore', {
              method: 'POST',
              body: JSON.stringify({ data: dbData, clearExisting: true, restoringDevice }),
            });
            targetCampaignId = res?.campaignId || activeCampaign?.id;
          } else {
          // Invio progressivo con chunk più piccoli (max 400KB) per evitare errori 502 Bad Gateway del proxy
          const chunks: Record<string, any[]>[] = [];
          let currentChunk: Record<string, any[]> = {};
          let currentChunkBytes = 0;

          for (const key of dataKeys) {
            const rows = Array.isArray(dbData[key]) ? dbData[key] : [];
            if (rows.length === 0) continue;

            for (let i = 0; i < rows.length; i += 40) {
              const slice = rows.slice(i, i + 40);
              const sliceBytes = JSON.stringify(slice).length;
              if (currentChunkBytes > 0 && currentChunkBytes + sliceBytes > 400_000) {
                chunks.push(currentChunk);
                currentChunk = {};
                currentChunkBytes = 0;
              }
              currentChunk[key] = (currentChunk[key] || []).concat(slice);
              currentChunkBytes += sliceBytes;
            }
          }
          if (Object.keys(currentChunk).length > 0) {
            chunks.push(currentChunk);
          }

          if (chunks.length === 0) {
            chunks.push({});
          }

          for (let idx = 0; idx < chunks.length; idx++) {
            const isLastChunk = idx === chunks.length - 1;
            const res = await callBackupApi('/api/backup/restore', {
              method: 'POST',
              body: JSON.stringify({
                data: chunks[idx],
                clearExisting: idx === 0,
                ...(isLastChunk && restoringDevice ? { restoringDevice } : {}),
              }),
            });
            if (res?.campaignId) {
              targetCampaignId = res.campaignId;
            }
          }
         }
        }

        if (assets && assets.length > 0) {
          uploadedAssetsCount = await uploadAssetsInChunks(assets);
          try {
            await actions.relinkImagesAction();
          } catch {}
        }

        if (typeof window !== 'undefined' && preserveMaster) {
          localStorage.setItem('dnd_master_is_player_mode', 'false');
          localStorage.setItem('dnd_device_last_mode', 'master');
          localStorage.setItem('dnd_role_onboarding_done', '1');
          window.dispatchEvent(
            new CustomEvent('dnd-player-mode-changed', { detail: { isPlayerMode: false } })
          );
        }

        pendingToast = { title: "Backup Ripristinato con Successo!" };
        toast(pendingToast);
      }

      if (typeof window !== 'undefined') {
        try {
          if (hasTableData) {
            if (targetCampaignId) {
              localStorage.setItem(LAST_CAMPAIGN_KEY, targetCampaignId);
            } else {
              localStorage.removeItem(LAST_CAMPAIGN_KEY);
            }
          }
        } catch {}
      }

      if (hasTableData && targetCampaignId) {
        let restoredHasPin = false;
        try {
          const freshSettings = await actions.getSystemSettings();
          if (freshSettings && freshSettings.master_pin_hash && freshSettings.master_password_hash) {
            syncFromDatabase(freshSettings);
            restoredHasPin = true;
          } else if (typeof window !== 'undefined' && localStorage.getItem('dnd_master_pin_hash') && localStorage.getItem('dnd_master_pwd_hash')) {
            const localPinHash = localStorage.getItem('dnd_master_pin_hash') || '';
            const localPwdHash = localStorage.getItem('dnd_master_pwd_hash') || '';
            const localAutoLock = localStorage.getItem('dnd_master_autolock_min') || '0';
            await actions.saveSystemSetting('master_pin_hash', localPinHash);
            await actions.saveSystemSetting('master_password_hash', localPwdHash);
            await actions.saveSystemSetting('autolock_minutes', localAutoLock);
            restoredHasPin = true;
          } else {
            clearLocalPinProtection();
          }
        } catch {
          restoredHasPin = isPinConfigured() && isPasswordConfigured();
        }

        if (typeof window !== 'undefined') {
          if (restoredHasPin) {
            localStorage.removeItem(REQUIRE_MASTER_PIN_KEY);
            setForcePinSetup(false);
          } else if (preserveMaster || !isPlayerMode()) {
            localStorage.setItem(REQUIRE_MASTER_PIN_KEY, '1');
            setForcePinSetup(true);
            setPinConfigOnboardingMode(false);
            setIsPinDialogOpen(true);
          }
          (window as any).__dndRestoreInProgress = false;
        }

        const currentCampaignParam =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('campaignId')
            : null;
        if (currentCampaignParam !== targetCampaignId) {
          router.replace(`/?campaignId=${encodeURIComponent(targetCampaignId)}`);
        }
        if (onReloadData) {
          await onReloadData();
        } else {
          triggerBootstrapReload();
        }
        setIsCreating(false);
        if (typeof window !== 'undefined') {
          if (uploadedAssetsCount > 0 || (assets && assets.length > 0)) {
            window.dispatchEvent(new CustomEvent('dnd-assets-updated'));
          }
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        }
      } else {
        if (onReloadData) {
          await onReloadData();
        } else {
          triggerBootstrapReload();
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('dnd-assets-updated'));
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        }
      }
    } catch (err: any) {
      console.error("Errore critico ripristino:", err);
      toast({
        variant: 'destructive',
        title: 'Errore Ripristino',
        description: err?.message || 'Impossibile completare il ripristino.',
      });
    } finally {
      if (typeof window !== 'undefined') {
        (window as any).__dndRestoreInProgress = false;
      }
      setIsRestoringBackup(false);
    }
  };

  return (
    <SidebarProvider>
      <DeviceSyncProvider campaignId={activeCampaign?.id || undefined} hasPopulatedCampaign={hasPopulatedCampaign}>
      <input 
        id="restore-backup-input" 
        type="file" 
        onChange={(e) => { 
          const f = e.target.files?.[0]; 
          if (!f) return; 
          const r = new FileReader(); 
          r.onload = (ev) => { 
            const text = ev.target?.result as string;
            if (text) handleRestoreFile(text);
          }; 
          r.readAsText(f); 
          // Reset input to allow same file selection
          e.target.value = '';
        }} 
        className="hidden" 
        accept=".json" 
      />
      {isCreating ? (
        <CampaignInitializer 
          onCreateCampaign={handleCreateCampaign} 
          isRestoringBackup={isRestoringBackup}
          onCancel={campaigns && campaigns.length > 0 && activeCampaign && activeCampaign.description !== 'Campagna principale generata automaticamente.' ? () => {
            setIsCreating(false);
            if (typeof window !== 'undefined' && window.location.search.includes('view=nuova')) {
              window.history.replaceState({}, '', `/?campaignId=${activeCampaign?.id || campaigns[0]?.id}`);
            }
          } : undefined} 
        />
      ) : activeCampaign ? (
        <ManagerContent 
            {...props}
            initialView={pendingTargetView || initialView}
            onRequestNewCampaign={() => setIsCreating(true)}
            onOpenPinConfig={() => {
              setPinConfigOnboardingMode(false);
              setIsPinDialogOpen(true);
            }}
        />
      ) : (
        <ArcaneLoadingScreen
          title="Caricamento Campagna"
          subtitle="Evocando mappe, eroi e cronache..."
          variant="fullscreen"
        />
      )}

      {loading && (
        <ArcaneLoadingScreen
          title="Incantesimo in Corso"
          subtitle="Intrecciando i fili del destino..."
          variant="overlay"
        />
      )}

      {/* Overlay di Blocco Schermo con Sigillo Magico e Sfondo Sfocato */}
      {isLocked && (
        <LockOverlay 
          onUnlock={() => setIsLockedState(false)} 
          onOpenPinSettings={() => {
            setPinConfigOnboardingMode(false);
            setIsPinDialogOpen(true);
          }}
        />
      )}

      {/* Dialog di Configurazione PIN, Password e Timer */}
      <PinConfigDialog 
        open={isPinDialogOpen} 
        onOpenChange={(nextOpen) => {
          if (!nextOpen && forcePinSetup && !(isPinConfigured() && isPasswordConfigured())) return;
          if (!nextOpen) setPinConfigOnboardingMode(false);
          setIsPinDialogOpen(nextOpen);
        }}
        forceSetup={forcePinSetup}
        initialSetupMode={pinConfigOnboardingMode}
        onConfigSaved={() => {
          try {
            localStorage.removeItem(REQUIRE_MASTER_PIN_KEY);
          } catch {}
          setForcePinSetup(false);
          if (pinConfigOnboardingMode) {
            setPinConfigOnboardingMode(false);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('dnd-master-pin-onboarding-saved'));
            }
          }
        }}
      />
      </DeviceSyncProvider>
    </SidebarProvider>
  );
}
