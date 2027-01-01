'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  RangerSheetData,
  SheetFeatureItem,
  calcStatMod,
  calcProficiencyBonus,
} from '@/lib/character-sheet-types';
import {
  CLASS_TEMPLATES,
  applyClassTemplateToSheet,
  createDefaultSheetDataForClass,
  getClassTemplateById,
  getLevelUpExplanation,
  inferFeatureLevel,
  materializeClassFeatures,
  syncRangerFeaturesFromList,
  type ClassTemplate,
} from '@/lib/class-templates';
import { DND5E_LEVEL_XP, resolvePcLevelAndXp } from '@/lib/dnd5e-xp';
import {
  ClassSelectionScreen,
  ClassTemplateIcon,
} from '@/components/character-sheet/class-selection-screen';
import { loadAndSeedSheetManualRules } from '@/lib/sheet-help-rules';
import type { SystemRule } from '@/components/manuale-db';
import {
  SheetInfoModal,
  SheetInfoTrigger,
  type SheetCompendiaProp,
  type SheetHelpTarget,
} from '@/components/character-sheet/sheet-info-modal';
import type { CharacterBackpackItem, MagicItem, PlayerCharacter } from '@/lib/types';
import * as actions from '@/lib/platform/client-actions';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { isPlayerMode } from '@/lib/pin-storage';
import { useToast } from '@/hooks/use-toast';
import { isCarriedLocation } from '@/lib/inventory-storage';
import { BackpackPickerModal } from '@/components/character-sheet/backpack-picker-modal';
import { CompendiumAutocompleteInput } from '@/components/character-sheet/compendium-autocomplete-input';
import {
  QuiverModal,
  getQuiverStats,
  type SheetQuiver,
} from '@/components/character-sheet/quiver-modal';
import {
  computeArmorDetailsFromMatch,
  computeQuiverDefaultsFromArmory,
  computeWeaponEntryForSheet,
  formatItemForConsumable,
  formatItemForWorn,
  formatSpellForSheetRow,
  isQuiverItem,
  searchArmorSuggestions,
  searchItemSuggestions,
  searchQuiverSuggestions,
  searchSkillOrRuleSuggestions,
  searchSpellSuggestions,
} from '@/lib/compendium-search';
import {
  WEAPON_MASTERY_OPTIONS,
  computeSheetTotalWeightBreakdown,
  computeWeaponAttackProfile,
  findBestWeaponOrItemMatch,
  formatWeightKg,
  getWeaponMasteryInfo,
  inferMasteryFromWeaponNameOrType,
  normalizeWeaponMastery,
  parseWeightKg,
  resolveItemWeightKg,
  searchWeaponSuggestions,
  type CompendiumMatchResult,
  type CompendiumSearchCatalog,
} from '@/lib/weapon-utils';
import {
  Save,
  Plus,
  Minus,
  Trash2,
  PawPrint,
  Loader2,
  Star,
  Upload,
  User,
  Check,
  Package,
  ArrowLeft,
  RefreshCw,
  Shield,
  Heart,
  Sparkles,
  BookOpen,
  Info,
  Pencil,
  Unlock,
  Lock,
  Swords,
  Printer,
  FileDown,
  Crown,
  ArrowRight,
  CheckCircle2,
  Scale,
  Wand2,
  PlusCircle,
  AlertTriangle,
  Crosshair,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { cn, scheduleScrollToTop } from '@/lib/utils';
import { exportCharacterSheetPdf } from '@/lib/character-sheet-pdf';
import { notifyExportSuccess } from '@/lib/export-notify';

function decrementChargeString(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const m = trimmed.match(/(\d+)/);
  if (!m) return trimmed;
  const curr = parseInt(m[1], 10);
  const next = Math.max(0, curr - 1);
  return trimmed.replace(m[1], String(next));
}

function AutoResizeTextarea({
  value,
  onChange,
  placeholder,
  className,
  minRows = 2,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  className?: string;
  minRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const adjustHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => adjustHeight());
    ro.observe(el);
    return () => ro.disconnect();
  }, [adjustHeight]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => {
        const el = e.currentTarget;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
        onChange(e);
      }}
      placeholder={placeholder}
      className={cn('resize-none overflow-hidden', className)}
    />
  );
}

function SheetNumberInput({
  value,
  onCommit,
  fallbackValue = 0,
  min = 0,
  max,
  className,
  onFocus,
  onBlur,
  ...props
}: Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type' | 'min' | 'max'
> & {
  value: number | string | undefined | null;
  onCommit: (num: number) => void;
  fallbackValue?: number;
  min?: number;
  max?: number;
}) {
  const formatExternal = (v: number | string | undefined | null) => {
    if (v === undefined || v === null || v === '') return '';
    const n = Number(v);
    return Number.isFinite(n) ? String(Math.trunc(n)) : '';
  };

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatExternal(value));

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatExternal(value));
    }
  }, [value, isFocused]);

  const clampValue = (n: number) => {
    let next = n;
    if (typeof min === 'number') next = Math.max(min, next);
    if (typeof max === 'number') next = Math.min(max, next);
    return next;
  };

  return (
    <input
      size={1}
      {...props}
      type="text"
      inputMode="numeric"
      value={isFocused ? draft : formatExternal(value)}
      onFocus={(e) => {
        setIsFocused(true);
        setDraft(formatExternal(value));
        onFocus?.(e);
      }}
      onChange={(e) => {
        const allowNegative = typeof min === 'number' && min < 0;
        const raw = e.target.value;
        const cleaned = allowNegative
          ? raw.replace(/(?!^)-|[^0-9-]/g, '')
          : raw.replace(/[^0-9]/g, '');
        const parsed = parseInt(cleaned, 10);
        if (!Number.isNaN(parsed)) {
          const nextVal = typeof max === 'number' ? Math.min(max, parsed) : parsed;
          setDraft(cleaned.length > 1 && !cleaned.startsWith('-') ? String(parsed) : cleaned);
          onCommit(nextVal);
          return;
        }
        setDraft(cleaned);
      }}
      onBlur={(e) => {
        setIsFocused(false);
        const trimmed = draft.trim();
        const parsed = parseInt(trimmed, 10);
        const resolved = Number.isNaN(parsed) ? fallbackValue : clampValue(parsed);
        setDraft(String(resolved));
        if (Number.isNaN(parsed) || String(resolved) !== formatExternal(value)) {
          onCommit(resolved);
        }
        onBlur?.(e);
      }}
      className={className}
    />
  );
}

async function compressPortraitToDataUri(file: File, maxDim = 640): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Errore lettura file immagine'));
    r.readAsDataURL(file);
  });
  if (typeof window === 'undefined' || typeof Image === 'undefined') return rawDataUrl;
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function buildSheetDataFromCharacter(
  character?: PlayerCharacter | null,
  fallbackName?: string
): RangerSheetData {
  const resolved = resolvePcLevelAndXp(character);

  if (character?.sheetData) {
    try {
      const parsed = JSON.parse(character.sheetData);
      if (parsed && parsed.header) {
        const resolvedTemplate = getClassTemplateById(
          parsed.classTemplateId,
          parsed.header.className || character.class
        );
        const defaults = createDefaultSheetDataForClass(resolvedTemplate.id, {
          ...character,
          level: resolved.level,
          experiencePoints: resolved.xp,
        });
        const prevHeaderLevel = Number(parsed.header.level) || 0;
        const effectivePending =
          resolved.pendingLevelUp ||
          (prevHeaderLevel > 0 && resolved.level > prevHeaderLevel
            ? { fromLevel: prevHeaderLevel, toLevel: resolved.level }
            : null);

        return {
          ...defaults,
          ...parsed,
          classTemplateId: parsed.classTemplateId || resolvedTemplate.id,
          proficiencyBonus: calcProficiencyBonus(resolved.level),
          pendingLevelUp: effectivePending,
          hitDice: {
            ...defaults.hitDice,
            ...(parsed.hitDice || {}),
            total:
              typeof parsed.hitDice?.total === 'number' &&
              Number.isFinite(parsed.hitDice.total) &&
              !effectivePending
                ? parsed.hitDice.total
                : Math.max(Number(parsed.hitDice?.total || 0), resolved.level),
          },
          header: {
            ...defaults.header,
            ...parsed.header,
            characterName: parsed.header.characterName || character.name || fallbackName || '',
            species: parsed.header.species || character.race || '',
            specialization: parsed.header.specialization || character.archetype || '',
            background: parsed.header.background || character.background || '',
            level: resolved.level,
            xp: String(resolved.xp),
          },
          appearance: {
            ...defaults.appearance,
            ...(parsed.appearance || {}),
            portraitUrl: parsed.appearance?.portraitUrl || character.imageUrl || '',
          },
        } as RangerSheetData;
      }
    } catch (e) {
      console.warn('Errore parsing sheetData, uso template base:', e);
    }
  }
  const tpl = getClassTemplateById(undefined, character?.class);
  const built = createDefaultSheetDataForClass(
    tpl.id,
    character
      ? { ...character, level: resolved.level, experiencePoints: resolved.xp }
      : fallbackName
        ? { name: fallbackName }
        : undefined
  );
  if (resolved.pendingLevelUp) {
    built.pendingLevelUp = resolved.pendingLevelUp;
  }
  return built;
}

interface UnifiedCharacterSheetProps {
  character?: PlayerCharacter | null;
  campaignId: string;
  defaultCharacterName?: string;
  onCharacterUpdated?: (updated: PlayerCharacter) => void;
  onBackToParty?: () => void;
  partyCharacters?: PlayerCharacter[];
  onSelectCharacter?: (pc: PlayerCharacter) => void;
  compendia?: SheetCompendiaProp;
  onNavigateToSection?: (view: string) => void;
  onCompendiaUpdated?: () => void;
}

export function UnifiedCharacterSheet({
  character,
  campaignId,
  defaultCharacterName,
  onCharacterUpdated,
  onBackToParty,
  partyCharacters,
  onSelectCharacter,
  compendia,
  onNavigateToSection,
  onCompendiaUpdated,
}: UnifiedCharacterSheetProps) {
  const { toast } = useToast();
  const {
    isClientConnected,
    isWebRtcHostActive,
    isNearbyHostActive,
    submitPlayerCharacterToMaster,
    upsertBackpackItemToMaster,
    deleteBackpackItemFromMaster,
    broadcastSnapshotToAll,
    remoteSnapshot,
    localDeviceId,
  } = useLiveSession();

  const [playerMode, setPlayerMode] = useState<boolean>(() => isPlayerMode());
  const [isMasterStructureMode, setIsMasterStructureMode] = useState(false);
  const [helpTarget, setHelpTarget] = useState<SheetHelpTarget | null>(null);
  const [manualRules, setManualRules] = useState<SystemRule[]>([]);

  const [activeTab, setActiveTab] = useState<'page1' | 'page2' | 'page3' | 'page4'>('page1');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [hasExternalUpdate, setHasExternalUpdate] = useState(false);
  const [isUploadingImg, setIsUploadingImg] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pickerContext, setPickerContext] = useState<{
    target: 'attack' | 'weapon' | 'backpack' | 'consumable' | 'armor' | 'worn';
    wornKey?: string;
    wornLabel?: string;
  } | null>(null);

  const zainoItemsRef = useRef<CharacterBackpackItem[]>([]);
  const syncTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingSyncPayloadsRef = useRef<
    Record<string, { item: CharacterBackpackItem; patch: { quantity?: number; charges?: string | null } }>
  >({});
  const ignoreExternalZainoUntilRef = useRef<number>(0);
  const lastCharacterKeyRef = useRef<string>(character?.id || '__new__');
  const lastCharacterStampRef = useRef<string>(
    `${character?.id || ''}:${character?.updatedAt || ''}:${character?.sheetData || ''}:${character?.hitPoints ?? ''}:${character?.armorClass ?? ''}:${character?.level ?? ''}:${character?.experiencePoints ?? ''}:${character?.imageUrl ?? ''}`
  );
  const sheetRootRef = useRef<HTMLDivElement | null>(null);
  const isDirtyRef = useRef(false);

  const [data, setData] = useState<RangerSheetData>(() =>
    buildSheetDataFromCharacter(character, defaultCharacterName)
  );
  const [needsClassSelection, setNeedsClassSelection] = useState<boolean>(
    () => !character?.id && !character?.sheetData
  );
  const [showFirstSaveLockDialog, setShowFirstSaveLockDialog] = useState(false);
  const [showLevelUpPopup, setShowLevelUpPopup] = useState(false);
  const lastShownPendingKeyRef = useRef<string>('');
  const [showAddFeatureBar, setShowAddFeatureBar] = useState(false);
  const [addFeatureQuery, setAddFeatureQuery] = useState('');
  const [localAddedDbItems, setLocalAddedDbItems] = useState<MagicItem[]>([]);
  const [createWeaponDialog, setCreateWeaponDialog] = useState<{
    attackIdx: number;
    targetList?: 'attacks' | 'weapons';
    name: string;
    category: string;
    damage: string;
    properties: string;
    mastery: string;
    weight: string;
    rarity: string;
    cost: string;
    description: string;
  } | null>(null);
  const [isSavingNewWeapon, setIsSavingNewWeapon] = useState(false);
  const [activeQuiverId, setActiveQuiverId] = useState<string | null>(null);
  const [zainoItems, setZainoItems] = useState<CharacterBackpackItem[]>([]);
  const backpackQuiversRef = useRef<SheetQuiver[]>([]);

  const handleUpdateQuiver = useCallback((updated: SheetQuiver) => {
    setIsDirty(true);
    setData((prev) => {
      const existing = prev.quivers || [];
      const matchIdx = existing.findIndex(
        (q) =>
          q.id === updated.id ||
          (updated.backpackSourceKey && q.backpackSourceKey === updated.backpackSourceKey)
      );
      if (matchIdx >= 0) {
        return {
          ...prev,
          quivers: existing.map((q, idx) => (idx === matchIdx ? updated : q)),
        };
      }
      return {
        ...prev,
        quivers: [...existing, updated],
      };
    });
  }, []);

  const handleAdjustQuiverAmmo = useCallback(
    (quiverId: string, ammoId: string, delta: number) => {
      setIsDirty(true);
      setData((prev) => {
        const existing = prev.quivers || [];
        const baseList = existing.some((q) => q.id === quiverId)
          ? existing
          : [
              ...existing,
              ...backpackQuiversRef.current.filter(
                (bq) => bq.id === quiverId && !existing.some((e) => e.id === bq.id)
              ),
            ];
        return {
          ...prev,
          quivers: baseList.map((q) => {
            if (q.id !== quiverId) return q;
            return {
              ...q,
              ammo: (q.ammo || []).map((a) =>
                a.id === ammoId
                  ? { ...a, quantity: Math.max(0, (Number(a.quantity) || 0) + delta) }
                  : a
              ),
            };
          }),
        };
      });
    },
    []
  );

  const handleDeleteQuiver = useCallback((quiverId: string) => {
    setIsDirty(true);
    setData((prev) => ({
      ...prev,
      quivers: (prev.quivers || []).filter((q) => q.id !== quiverId),
    }));
    setActiveQuiverId((prevId) => (prevId === quiverId ? null : prevId));
  }, []);

  const handleTransferQuiverAmmo = useCallback(
    (fromQuiverId: string, toQuiverId: string, ammoId: string, qty: number) => {
      if (fromQuiverId === toQuiverId || qty <= 0) return;
      setIsDirty(true);
      setData((prev) => {
        const existing = [...(prev.quivers || [])];
        for (const bq of backpackQuiversRef.current) {
          if (
            (bq.id === fromQuiverId || bq.id === toQuiverId) &&
            !existing.some((q) => q.id === bq.id)
          ) {
            existing.push(bq);
          }
        }
        const fromQ = existing.find((q) => q.id === fromQuiverId);
        const toQ = existing.find((q) => q.id === toQuiverId);
        if (!fromQ || !toQ) return prev;
        const srcAmmo = (fromQ.ammo || []).find((a) => a.id === ammoId);
        if (!srcAmmo) return prev;
        const moveQty = Math.min(Math.max(0, qty), Math.max(0, Number(srcAmmo.quantity) || 0));
        if (moveQty <= 0) return prev;

        const normSrcName = srcAmmo.name.trim().toLowerCase();
        return {
          ...prev,
          quivers: existing.map((q) => {
            if (q.id === fromQuiverId) {
              return {
                ...q,
                ammo: (q.ammo || [])
                  .map((a) =>
                    a.id === ammoId
                      ? { ...a, quantity: Math.max(0, (Number(a.quantity) || 0) - moveQty) }
                      : a
                  )
                  .filter((a) => a.quantity > 0),
              };
            }
            if (q.id === toQuiverId) {
              const existingIdx = (q.ammo || []).findIndex(
                (a) => a.name.trim().toLowerCase() === normSrcName
              );
              if (existingIdx >= 0) {
                const updatedAmmo = [...(q.ammo || [])];
                updatedAmmo[existingIdx] = {
                  ...updatedAmmo[existingIdx],
                  quantity: (Number(updatedAmmo[existingIdx].quantity) || 0) + moveQty,
                };
                return { ...q, ammo: updatedAmmo };
              }
              return {
                ...q,
                ammo: [
                  ...(q.ammo || []),
                  {
                    ...srcAmmo,
                    id: `ammo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    quantity: moveQty,
                  },
                ],
              };
            }
            return q;
          }),
        };
      });
    },
    []
  );

  const isClassLocked = Boolean(character?.id || data.classLocked);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    if (needsClassSelection) return;
    const p = data.pendingLevelUp;
    if (p && p.toLevel > p.fromLevel) {
      const key = `${character?.id || '__new__'}:${p.fromLevel}->${p.toLevel}:${p.updatedAt || ''}`;
      if (lastShownPendingKeyRef.current !== key) {
        lastShownPendingKeyRef.current = key;
        setShowLevelUpPopup(true);
      }
    } else {
      lastShownPendingKeyRef.current = '';
      setShowLevelUpPopup(false);
    }
  }, [character?.id, data.pendingLevelUp, needsClassSelection]);

  // Forza lo scroll sempre all'inizio della pagina quando si apre una scheda, si cambia PG, classe o scheda
  useEffect(() => {
    return scheduleScrollToTop(sheetRootRef.current, true);
  }, [character?.id, needsClassSelection, activeTab]);

  useEffect(() => {
    const syncMode = () => {
      const next = isPlayerMode();
      setPlayerMode(next);
      if (next) setIsMasterStructureMode(false);
    };
    syncMode();
    window.addEventListener('dnd-player-mode-changed', syncMode);
    return () => window.removeEventListener('dnd-player-mode-changed', syncMode);
  }, []);

  const refreshManualRules = useCallback(async () => {
    if (isClientConnected && Array.isArray(remoteSnapshot?.systemRules)) {
      setManualRules(remoteSnapshot.systemRules as SystemRule[]);
      return;
    }
    const rules = await loadAndSeedSheetManualRules();
    setManualRules(rules);
  }, [isClientConnected, remoteSnapshot?.systemRules]);

  useEffect(() => {
    void refreshManualRules();
    const onManualUpdated = () => {
      void refreshManualRules();
    };
    window.addEventListener('dnd-manual-updated', onManualUpdated);
    return () => window.removeEventListener('dnd-manual-updated', onManualUpdated);
  }, [refreshManualRules]);

  // Fast sync polling notification while character sheet section is mounted
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('dnd-fast-pc-sync', { detail: { active: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent('dnd-fast-pc-sync', { detail: { active: false } }));
    };
  }, []);

  // Sincronizzazione intelligente su cambio personaggio o aggiornamento in tempo reale
  useEffect(() => {
    const nextId = character?.id || '__new__';
    const nextStamp = `${character?.id || ''}:${character?.updatedAt || ''}:${character?.sheetData || ''}:${character?.hitPoints ?? ''}:${character?.armorClass ?? ''}:${character?.level ?? ''}:${character?.experiencePoints ?? ''}:${character?.imageUrl ?? ''}`;

    if (nextId !== lastCharacterKeyRef.current) {
      lastCharacterKeyRef.current = nextId;
      lastCharacterStampRef.current = nextStamp;
      setData(buildSheetDataFromCharacter(character, defaultCharacterName));
      setNeedsClassSelection(!character?.id && !character?.sheetData);
      setIsDirty(false);
      setHasExternalUpdate(false);
      return;
    }

    if (nextStamp !== lastCharacterStampRef.current) {
      lastCharacterStampRef.current = nextStamp;
      if (!isDirtyRef.current) {
        setData(buildSheetDataFromCharacter(character, defaultCharacterName));
        setHasExternalUpdate(false);
      } else {
        setHasExternalUpdate(true);
      }
    }
  }, [character, defaultCharacterName]);

  const applyExternalRefresh = () => {
    setData(buildSheetDataFromCharacter(character, defaultCharacterName));
    setIsDirty(false);
    setHasExternalUpdate(false);
    toast({ title: 'Scheda allineata agli ultimi aggiornamenti' });
  };

  const reconcileSheetWithZaino = useCallback((bpList: CharacterBackpackItem[]) => {
    zainoItemsRef.current = bpList;
    setZainoItems(bpList);
    if (Date.now() < ignoreExternalZainoUntilRef.current || bpList.length === 0) return;

    const byId = new Map<string, CharacterBackpackItem>();
    const byNormName = new Map<string, CharacterBackpackItem[]>();
    for (const bp of bpList) {
      if (bp.id) byId.set(bp.id, bp);
      const norm = (bp.name || '').trim().toLowerCase();
      if (norm) {
        const arr = byNormName.get(norm) || [];
        arr.push(bp);
        byNormName.set(norm, arr);
      }
    }

    const resolveMatch = (backpackItemId?: string, name?: string) => {
      if (backpackItemId && byId.has(backpackItemId)) return byId.get(backpackItemId)!;
      const norm = (name || '').trim().toLowerCase();
      if (!norm) return undefined;
      const exactMatches = byNormName.get(norm);
      if (exactMatches && exactMatches.length === 1) return exactMatches[0];
      return undefined;
    };

    setData((prev) => {
      let changed = false;

      const nextBackpack = (prev.backpack || []).map((row) => {
        const match = resolveMatch(row.backpackItemId, row.name);
        if (!match) return row;
        const nextQty = typeof match.quantity === 'number' ? match.quantity : row.quantity;
        if (row.backpackItemId !== match.id || row.quantity !== nextQty) {
          changed = true;
          return { ...row, backpackItemId: match.id, quantity: nextQty };
        }
        return row;
      });

      const nextConsumables = (prev.consumables || []).map((c) => {
        const match = resolveMatch(c.backpackItemId, c.name);
        if (!match) return c;
        const currQty =
          typeof c.quantity === 'number'
            ? c.quantity
            : parseInt(String(c.qty ?? '0'), 10) || 0;
        const targetQty = typeof match.quantity === 'number' ? match.quantity : currQty;
        const targetCharges =
          match.charges !== undefined && match.charges !== null ? match.charges : c.charges;
        if (
          c.backpackItemId !== match.id ||
          currQty !== targetQty ||
          String(c.qty ?? '') !== String(targetQty) ||
          (targetCharges ?? '') !== (c.charges ?? '')
        ) {
          changed = true;
          return {
            ...c,
            backpackItemId: match.id,
            quantity: targetQty,
            qty: String(targetQty),
            charges: targetCharges || '',
          };
        }
        return c;
      });

      if (!changed) return prev;
      return {
        ...prev,
        backpack: nextBackpack,
        consumables: nextConsumables,
      };
    });
  }, []);

  const loadAndReconcileZaino = useCallback(async () => {
    if (!character?.id) return;
    if (isClientConnected) {
      const snapItems = Array.isArray(remoteSnapshot?.backpackItems)
        ? remoteSnapshot.backpackItems.filter((b) => b.characterId === character.id)
        : [];
      reconcileSheetWithZaino(snapItems);
      return;
    }
    try {
      const res = await actions.getCharacterBackpackItems(character.id);
      if (res.success && Array.isArray(res.data)) {
        reconcileSheetWithZaino(res.data);
      }
    } catch {}
  }, [character?.id, isClientConnected, remoteSnapshot?.backpackItems, reconcileSheetWithZaino]);

  useEffect(() => {
    void loadAndReconcileZaino();
  }, [loadAndReconcileZaino]);

  useEffect(() => {
    const handleExternalUpdate = () => {
      void loadAndReconcileZaino();
    };
    window.addEventListener('dnd-data-updated', handleExternalUpdate);
    return () => window.removeEventListener('dnd-data-updated', handleExternalUpdate);
  }, [loadAndReconcileZaino]);

  useEffect(() => {
    const timers = syncTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);

  const openPicker = useCallback(
    (ctx: {
      target: 'attack' | 'weapon' | 'backpack' | 'consumable' | 'armor' | 'worn';
      wornKey?: string;
      wornLabel?: string;
    }) => {
      if (!character?.id) {
        toast({
          title: 'Salva prima la scheda',
          description: 'Salva la scheda almeno una volta per collegare gli oggetti dal tuo Zaino.',
        });
        return;
      }
      setPickerContext(ctx);
    },
    [character?.id, toast]
  );

  const persistBackpackPatch = useCallback(
    async (
      targetItem: CharacterBackpackItem,
      patch: { quantity?: number; charges?: string | number | null }
    ) => {
      const updatedItem: CharacterBackpackItem = {
        ...targetItem,
        ...(typeof patch.quantity === 'number' ? { quantity: Math.max(0, patch.quantity) } : {}),
        ...(patch.charges !== undefined ? { charges: patch.charges } : {}),
      };
      zainoItemsRef.current = zainoItemsRef.current.map((b) =>
        b.id === updatedItem.id ? updatedItem : b
      );
      ignoreExternalZainoUntilRef.current = Date.now() + 900;
      try {
        const res = isClientConnected
          ? await upsertBackpackItemToMaster(updatedItem)
          : await actions.saveCharacterBackpackItem(updatedItem);
        if (res?.success) {
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        }
      } catch (e) {
        console.error('Errore sync scheda -> zaino:', e);
      }
    },
    [isClientConnected, upsertBackpackItemToMaster]
  );

  const findLinkedZainoItem = useCallback(
    (backpackItemId?: string, name?: string): CharacterBackpackItem | undefined => {
      const list = zainoItemsRef.current;
      if (backpackItemId) {
        const byId = list.find((b) => b.id === backpackItemId);
        if (byId) return byId;
      }
      const norm = (name || '').trim().toLowerCase();
      if (!norm) return undefined;
      const matches = list.filter((b) => (b.name || '').trim().toLowerCase() === norm);
      return matches.length === 1 ? matches[0] : undefined;
    },
    []
  );

  const scheduleSheetToZainoSync = useCallback(
    (
      key: string,
      backpackItemId: string | undefined,
      name: string,
      patch: { quantity?: number; charges?: string | null },
      immediate = false
    ) => {
      const target = findLinkedZainoItem(backpackItemId, name);
      if (!target) return;

      if (syncTimersRef.current[key]) {
        clearTimeout(syncTimersRef.current[key]);
        delete syncTimersRef.current[key];
      }

      if (immediate) {
        delete pendingSyncPayloadsRef.current[key];
        void persistBackpackPatch(target, patch);
      } else {
        pendingSyncPayloadsRef.current[key] = { item: target, patch };
        syncTimersRef.current[key] = setTimeout(() => {
          delete syncTimersRef.current[key];
          const pending = pendingSyncPayloadsRef.current[key];
          delete pendingSyncPayloadsRef.current[key];
          if (pending) {
            void persistBackpackPatch(pending.item, pending.patch);
          }
        }, 420);
      }
    },
    [findLinkedZainoItem, persistBackpackPatch]
  );

  const level = Number(data.header.level) || 1;
  const pb = data.proficiencyBonus || calcProficiencyBonus(level);

  const compendiumCatalog = React.useMemo<CompendiumSearchCatalog>(() => {
    const mergedAllItems = [
      ...localAddedDbItems,
      ...(compendia?.allItems || []),
      ...(compendia?.dbMagicItems || []),
    ];
    return {
      allWeapons: compendia?.allWeapons || [],
      allArmor: compendia?.allArmor || [],
      magicWeapons: [...localAddedDbItems, ...(compendia?.magicWeapons || [])],
      magicArmor: compendia?.magicArmor || [],
      allItems: mergedAllItems,
    };
  }, [compendia, localAddedDbItems]);

  const backpackQuivers = React.useMemo<SheetQuiver[]>(() => {
    type RawSource = {
      baseKey: string;
      name: string;
      quantity: number;
      weight?: string;
      description?: string;
      properties?: string;
      backpackItemId?: string;
      countedInBackpack: boolean;
    };

    const bySourceId = new Map<string, RawSource>();
    const unlinkedSheetByName = new Map<string, RawSource>();
    const unlinkedDbByName = new Map<string, RawSource>();

    const parseQty = (v: any) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 1;
    };

    const dbById = new Map<string, (typeof zainoItems)[number]>();
    const dbNamesCarried = new Set<string>();
    const dbNamesAll = new Set<string>();
    for (const dbItem of zainoItems || []) {
      if (!dbItem?.name?.trim()) continue;
      const n = dbItem.name.trim().toLowerCase();
      dbNamesAll.add(n);
      if (isCarriedLocation(dbItem.storageLocation)) {
        dbNamesCarried.add(n);
      }
      if (dbItem.id) dbById.set(dbItem.id, dbItem);
    }

    // 1. Voci dallo Zaino della scheda (data.backpack) — esclude eventuali faretre spostate in casse/bastioni
    for (const row of data.backpack || []) {
      if (!row?.name?.trim()) continue;
      if (!isQuiverItem({ name: row.name, type: '' })) continue;
      const qty = parseQty(row.quantity ?? row.qty ?? 1);
      if (qty <= 0) continue;
      const normName = row.name.trim().toLowerCase();
      if (row.backpackItemId) {
        const linkedDb = dbById.get(row.backpackItemId);
        if (linkedDb && !isCarriedLocation(linkedDb.storageLocation)) continue;
        const prev = bySourceId.get(row.backpackItemId);
        bySourceId.set(row.backpackItemId, {
          baseKey: `bp:${row.backpackItemId}`,
          name: row.name.trim(),
          quantity: (prev?.quantity || 0) + qty,
          weight: row.weight || prev?.weight,
          backpackItemId: row.backpackItemId,
          countedInBackpack: true,
        });
      } else {
        // Se nel DB esiste già un oggetto con lo stesso nome ma non è nello Zaino (è in cassa/bastione), non attivarlo
        if (dbNamesAll.has(normName) && !dbNamesCarried.has(normName)) continue;
        const prev = unlinkedSheetByName.get(normName);
        unlinkedSheetByName.set(normName, {
          baseKey: `sheet:${normName}`,
          name: row.name.trim(),
          quantity: (prev?.quantity || 0) + qty,
          weight: row.weight || prev?.weight,
          countedInBackpack: true,
        });
      }
    }

    // 2. Voci dallo Zaino del database / live session (zainoItems) — SOLO oggetti effettivamente nello zaino (addosso)
    for (const dbItem of zainoItems || []) {
      if (!dbItem?.name?.trim()) continue;
      if (!isCarriedLocation(dbItem.storageLocation)) continue;
      if (!isQuiverItem(dbItem)) continue;
      const qty = parseQty(dbItem.quantity ?? 1);
      if (qty <= 0) continue;
      const normName = dbItem.name.trim().toLowerCase();

      if (dbItem.id && bySourceId.has(dbItem.id)) {
        const existing = bySourceId.get(dbItem.id)!;
        bySourceId.set(dbItem.id, {
          ...existing,
          name: dbItem.name.trim() || existing.name,
          quantity: Math.max(existing.quantity, qty),
          weight: existing.weight || (dbItem as any).weight,
          description: dbItem.notes || (dbItem as any).description || existing.description,
          properties: (dbItem as any).properties || existing.properties,
        });
        continue;
      }

      if (unlinkedSheetByName.has(normName)) {
        const existing = unlinkedSheetByName.get(normName)!;
        unlinkedSheetByName.set(normName, {
          ...existing,
          backpackItemId: dbItem.id || existing.backpackItemId,
          quantity: Math.max(existing.quantity, qty),
          weight: existing.weight || (dbItem as any).weight,
          description: dbItem.notes || (dbItem as any).description || existing.description,
          properties: (dbItem as any).properties || existing.properties,
        });
        continue;
      }

      const prevDb = unlinkedDbByName.get(normName);
      unlinkedDbByName.set(normName, {
        baseKey: `db:${dbItem.id || normName}`,
        name: dbItem.name.trim(),
        quantity: Math.max(prevDb?.quantity || 0, qty),
        weight: (dbItem as any).weight || prevDb?.weight,
        description: dbItem.notes || (dbItem as any).description || prevDb?.description,
        properties: (dbItem as any).properties || prevDb?.properties,
        backpackItemId: dbItem.id,
        countedInBackpack: false,
      });
    }

    const sources: RawSource[] = [
      ...Array.from(bySourceId.values()),
      ...Array.from(unlinkedSheetByName.values()),
      ...Array.from(unlinkedDbByName.values()),
    ];

    if (sources.length === 0) return [];

    const savedList = data.quivers || [];
    const claimedIds = new Set<string>();

    const result: SheetQuiver[] = [];
    for (const src of sources) {
      const armoryMatch = searchQuiverSuggestions(src.name, compendiumCatalog, 3).find(
        (cand) =>
          String(cand.name || '').trim().toLowerCase() === src.name.trim().toLowerCase()
      ) || searchQuiverSuggestions(src.name, compendiumCatalog, 1)[0];

      const defaults = computeQuiverDefaultsFromArmory({
        ...(armoryMatch || {}),
        name: src.name,
        weight: src.weight || (armoryMatch as any)?.weight,
        properties: src.properties || (armoryMatch as any)?.properties,
        description: src.description || (armoryMatch as any)?.description,
      });

      const count = Math.min(src.quantity, 10);
      for (let i = 0; i < count; i++) {
        const sourceKey = `${src.baseKey}#${i}`;
        let matched = savedList.find(
          (q) => !claimedIds.has(q.id) && q.backpackSourceKey === sourceKey
        );
        if (!matched && src.backpackItemId && i === 0) {
          matched = savedList.find(
            (q) => !claimedIds.has(q.id) && q.backpackItemId === src.backpackItemId
          );
        }
        if (!matched) {
          matched = savedList.find(
            (q) =>
              !claimedIds.has(q.id) &&
              q.name.trim().toLowerCase() === src.name.trim().toLowerCase()
          );
        }
        if (!matched) {
          matched = savedList.find(
            (q) => !claimedIds.has(q.id) && q.position === defaults.position
          );
        }

        if (matched) {
          claimedIds.add(matched.id);
          result.push({
            ...matched,
            name: matched.name?.trim() || defaults.name,
            backpackItemId: src.backpackItemId || matched.backpackItemId,
            backpackSourceKey: sourceKey,
            countedInBackpack: src.countedInBackpack,
          });
        } else {
          result.push({
            id: `qv-bp-${sourceKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
            name: defaults.name,
            position: defaults.position,
            capacity: defaults.capacity,
            emptyWeight: defaults.emptyWeight,
            isMagicWeightless: defaults.isMagicWeightless,
            notes: defaults.notes || '',
            backpackItemId: src.backpackItemId,
            backpackSourceKey: sourceKey,
            countedInBackpack: src.countedInBackpack,
            ammo: [],
          });
        }
      }
    }

    return result;
  }, [data.backpack, data.quivers, zainoItems, compendiumCatalog]);

  useEffect(() => {
    backpackQuiversRef.current = backpackQuivers;
  }, [backpackQuivers]);

  const weightBreakdown = React.useMemo(
    () =>
      computeSheetTotalWeightBreakdown(
        { ...data, quivers: backpackQuivers },
        compendiumCatalog
      ),
    [data, backpackQuivers, compendiumCatalog]
  );

  const applyCompendiumMatchToAttack = useCallback(
    (idx: number, match: CompendiumMatchResult, overwriteName = false) => {
      const profile = computeWeaponAttackProfile(
        match,
        {
          stats: data.stats,
          proficiencyBonus: pb,
          proficiencies: data.proficiencies,
        },
        compendiumCatalog
      );
      setIsDirty(true);
      setData((prev) => {
        const list = [...(prev.attacks || [])];
        if (!list[idx]) return prev;
        list[idx] = {
          ...list[idx],
          name: overwriteName || !list[idx].name?.trim() ? profile.name : list[idx].name,
          bonus: profile.bonus,
          damage: profile.damage,
          type: profile.type,
          notes: profile.notes,
          mastery: profile.mastery,
          weight: profile.weight,
        };
        return { ...prev, attacks: list };
      });
      toast({
        title: `Arma compilata: ${profile.name}`,
        description: [
          `Bonus ${profile.bonus}`,
          profile.damage ? `Danni ${profile.damage}` : null,
          profile.mastery ? `Padronanza ${profile.mastery}` : null,
          profile.weight ? `Peso ${profile.weight}` : null,
        ]
          .filter(Boolean)
          .join(' • '),
      });
    },
    [data.stats, data.proficiencies, pb, compendiumCatalog, toast]
  );

  const applyCompendiumMatchToWeapon = useCallback(
    (idx: number, match: CompendiumMatchResult, overwriteName = false) => {
      const entry = computeWeaponEntryForSheet(
        match,
        {
          stats: data.stats,
          proficiencyBonus: pb,
          proficiencies: data.proficiencies,
        },
        compendiumCatalog
      );
      setIsDirty(true);
      setData((prev) => {
        const list = [...(prev.weapons || [])];
        if (!list[idx]) return prev;
        list[idx] = {
          ...list[idx],
          name: overwriteName || !list[idx].name?.trim() ? entry.name : list[idx].name,
          bonus: entry.bonus,
          properties: entry.properties,
          description: entry.description,
          mastery: entry.mastery,
          weight: entry.weight,
        };
        return { ...prev, weapons: list };
      });
      toast({
        title: `Arma compilata: ${entry.name}`,
        description: [
          `Bonus ${entry.bonus}`,
          entry.mastery ? `Padronanza ${entry.mastery}` : null,
          entry.weight ? `Peso ${entry.weight}` : null,
        ]
          .filter(Boolean)
          .join(' • '),
      });
    },
    [data.stats, data.proficiencies, pb, compendiumCatalog, toast]
  );

  const sendWeaponToAttacks = useCallback(
    (wp: {
      id: string;
      name: string;
      bonus: string;
      properties: string;
      description: string;
      mastery?: string;
      weight?: string;
    }) => {
      const trimmedName = wp.name?.trim();
      if (!trimmedName) {
        toast({ title: 'Inserisci prima il nome dell’arma' });
        return;
      }
      const dbMatch = findBestWeaponOrItemMatch(trimmedName, compendiumCatalog);
      const profile = dbMatch
        ? computeWeaponAttackProfile(
            dbMatch,
            {
              stats: data.stats,
              proficiencyBonus: pb,
              proficiencies: data.proficiencies,
            },
            compendiumCatalog
          )
        : null;
      const newAttack = {
        id: String(Date.now()),
        name: trimmedName,
        bonus: wp.bonus?.trim() || profile?.bonus || '+',
        damage: profile?.damage || '',
        type: profile?.type || '',
        notes: wp.properties?.trim() || profile?.notes || wp.description?.trim() || '',
        mastery: normalizeWeaponMastery(wp.mastery) || profile?.mastery || '',
        weight: wp.weight?.trim() || profile?.weight || '',
      };
      setIsDirty(true);
      setData((prev) => ({
        ...prev,
        attacks: [...(prev.attacks || []), newAttack],
      }));
      toast({
        title: `"${trimmedName}" inviata ad Attacchi`,
        description: 'La trovi ora nella sezione Attacchi & Armi in Pagina 1.',
      });
    },
    [compendiumCatalog, data.stats, data.proficiencies, pb, toast]
  );

  const handleOpenCreateWeaponModal = useCallback(
    (idx: number) => {
      const atk = data.attacks[idx];
      if (!atk) return;
      setCreateWeaponDialog({
        attackIdx: idx,
        targetList: 'attacks',
        name: atk.name.trim(),
        category: 'Arma da guerra in mischia',
        damage: [atk.damage?.trim(), atk.type?.trim()].filter(Boolean).join(' ') || '1d8 tagliente',
        properties: atk.notes?.trim() || '',
        mastery: normalizeWeaponMastery(atk.mastery) || '',
        weight: atk.weight?.trim() || '1 kg',
        rarity: 'Comune',
        cost: '15 mo',
        description: atk.notes?.trim() || 'Arma personalizzata aggiunta dalla scheda personaggio.',
      });
    },
    [data.attacks]
  );

  const handleOpenCreateWeaponModalFromWeapons = useCallback(
    (idx: number) => {
      const wp = (data.weapons || [])[idx];
      if (!wp) return;
      setCreateWeaponDialog({
        attackIdx: idx,
        targetList: 'weapons',
        name: wp.name.trim(),
        category: 'Arma da guerra in mischia',
        damage: '1d8 tagliente',
        properties: wp.properties?.trim() || '',
        mastery: normalizeWeaponMastery(wp.mastery) || '',
        weight: wp.weight?.trim() || '1 kg',
        rarity: 'Comune',
        cost: '15 mo',
        description: wp.description?.trim() || wp.properties?.trim() || 'Arma personalizzata aggiunta dalla scheda personaggio.',
      });
    },
    [data.weapons]
  );

  const handleSaveNewWeaponToDb = async () => {
    if (!createWeaponDialog || !createWeaponDialog.name.trim()) return;
    setIsSavingNewWeapon(true);
    try {
      const masteryClean = normalizeWeaponMastery(createWeaponDialog.mastery);
      const fullDesc = [
        createWeaponDialog.damage ? `Danno: ${createWeaponDialog.damage}` : null,
        createWeaponDialog.properties ? `Proprietà: ${createWeaponDialog.properties}` : null,
        masteryClean ? `Padronanza 5e: ${masteryClean}` : null,
        createWeaponDialog.weight ? `Peso: ${createWeaponDialog.weight}` : null,
        createWeaponDialog.description ? `\n${createWeaponDialog.description}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const newItemPayload: Partial<MagicItem> & { campaignId: string; target?: string } = {
        campaignId: 'system',
        target: 'system',
        name: createWeaponDialog.name.trim(),
        type: createWeaponDialog.category.trim() || 'Arma',
        rarity: createWeaponDialog.rarity.trim() || 'Comune',
        attunement: 'No',
        cost: createWeaponDialog.cost.trim() || '—',
        damage: createWeaponDialog.damage.trim() || '1d6 tagliente',
        weight: createWeaponDialog.weight.trim() || '1 kg',
        mastery: masteryClean || null,
        techType: 'damage',
        description: fullDesc,
      };

      const res = await actions.saveMagicItem(newItemPayload);
      if (res?.success) {
        const savedItem: MagicItem = {
          id: (res as any)?.data?.id || `custom_weapon_${Date.now()}`,
          campaignId,
          name: newItemPayload.name!,
          type: newItemPayload.type!,
          rarity: newItemPayload.rarity!,
          attunement: newItemPayload.attunement!,
          cost: newItemPayload.cost!,
          damage: newItemPayload.damage!,
          weight: newItemPayload.weight,
          mastery: newItemPayload.mastery,
          techType: 'damage',
          description: fullDesc,
          source: 'created',
        };
        setLocalAddedDbItems((prev) => [
          savedItem,
          ...prev.filter((i) => i.name.toLowerCase() !== savedItem.name.toLowerCase()),
        ]);

        const targetIdx = createWeaponDialog.attackIdx;
        const targetList = createWeaponDialog.targetList || 'attacks';
        setIsDirty(true);

        if (targetList === 'weapons') {
          const entry = computeWeaponEntryForSheet(
            { kind: 'magicWeapon', item: savedItem, matchedBy: 'exact' },
            { stats: data.stats, proficiencyBonus: pb, proficiencies: data.proficiencies },
            compendiumCatalog
          );
          setData((prev) => {
            const list = [...(prev.weapons || [])];
            if (list[targetIdx]) {
              list[targetIdx] = {
                ...list[targetIdx],
                name: savedItem.name,
                bonus: list[targetIdx].bonus && list[targetIdx].bonus !== '+' ? list[targetIdx].bonus : entry.bonus,
                properties: createWeaponDialog.properties.trim() || entry.properties || list[targetIdx].properties,
                description: entry.description || list[targetIdx].description,
                mastery: masteryClean || list[targetIdx].mastery,
                weight: createWeaponDialog.weight.trim() || list[targetIdx].weight,
              };
            }
            return { ...prev, weapons: list };
          });
        } else {
          // Compila subito la riga dell'attacco con i nuovi dati
          const profile = computeWeaponAttackProfile(
            { kind: 'magicWeapon', item: savedItem, matchedBy: 'exact' },
            { stats: data.stats, proficiencyBonus: pb, proficiencies: data.proficiencies },
            compendiumCatalog
          );
          setData((prev) => {
            const list = [...(prev.attacks || [])];
            if (list[targetIdx]) {
              list[targetIdx] = {
                ...list[targetIdx],
                name: savedItem.name,
                bonus: list[targetIdx].bonus && list[targetIdx].bonus !== '+' ? list[targetIdx].bonus : profile.bonus,
                damage: profile.damage || list[targetIdx].damage,
                type: profile.type || list[targetIdx].type,
                notes: createWeaponDialog.properties.trim() || list[targetIdx].notes,
                mastery: masteryClean || list[targetIdx].mastery,
                weight: createWeaponDialog.weight.trim() || list[targetIdx].weight,
              };
            }
            return { ...prev, attacks: list };
          });
        }

        window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { full: true } }));
        onCompendiaUpdated?.();
        setCreateWeaponDialog(null);
        toast({
          title: 'Arma salvata nel Database!',
          description: `"${savedItem.name}" è ora disponibile in Armeria e per tutti i giocatori.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Errore salvataggio arma',
          description: res?.error || 'Impossibile salvare nel database.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore salvataggio arma',
        description: err?.message || 'Errore imprevisto.',
      });
    } finally {
      setIsSavingNewWeapon(false);
    }
  };

  const strMod = calcStatMod(data.stats.strength);
  const dexMod = calcStatMod(data.stats.dexterity);
  const conMod = calcStatMod(data.stats.constitution);
  const intMod = calcStatMod(data.stats.intelligence);
  const wisMod = calcStatMod(data.stats.wisdom);
  const chaMod = calcStatMod(data.stats.charisma);

  const formatMod = (val: number) => (val >= 0 ? `+${val}` : `${val}`);

  const getSkillBonus = (
    baseMod: number,
    skillState: { prof: boolean; mastery: boolean }
  ) => {
    let bonus = baseMod;
    if (skillState?.mastery) bonus += pb * 2;
    else if (skillState?.prof) bonus += pb;
    return formatMod(bonus);
  };

  const getSaveBonus = (baseMod: number, isProf: boolean) =>
    formatMod(baseMod + (isProf ? pb : 0));

  const activeTemplate = getClassTemplateById(data.classTemplateId, data.header.className);
  const spellAbilityRaw = (
    data.spellcasting.ability ||
    activeTemplate.spellcastingAbility ||
    'SAGGEZZA'
  ).toUpperCase();
  const isNonSpellcaster = spellAbilityRaw === 'NESSUNA' || spellAbilityRaw === 'NONE';
  const { spellMod, spellAbilityShort } = (() => {
    if (isNonSpellcaster) return { spellMod: 0, spellAbilityShort: '—' };
    if (spellAbilityRaw.startsWith('FOR')) return { spellMod: strMod, spellAbilityShort: 'For' };
    if (spellAbilityRaw.startsWith('DES')) return { spellMod: dexMod, spellAbilityShort: 'Des' };
    if (spellAbilityRaw.startsWith('COS')) return { spellMod: conMod, spellAbilityShort: 'Cos' };
    if (spellAbilityRaw.startsWith('INT')) return { spellMod: intMod, spellAbilityShort: 'Int' };
    if (spellAbilityRaw.startsWith('CAR')) return { spellMod: chaMod, spellAbilityShort: 'Car' };
    return { spellMod: wisMod, spellAbilityShort: 'Sag' };
  })();

  const spellDC = isNonSpellcaster
    ? '—'
    : data.spellcasting.spellSaveDCOverride
      ? data.spellcasting.spellSaveDCOverride
      : 8 + pb + spellMod;
  const spellAtkBonus = isNonSpellcaster
    ? '—'
    : data.spellcasting.spellAttackBonusOverride
      ? data.spellcasting.spellAttackBonusOverride
      : formatMod(pb + spellMod);

  const levelUpExplanation = data.pendingLevelUp
    ? getLevelUpExplanation({
        className: data.header.className || character?.class,
        classTemplateId: data.classTemplateId,
        fromLevel: data.pendingLevelUp.fromLevel,
        toLevel: data.pendingLevelUp.toLevel,
        constitution: data.stats.constitution,
      })
    : null;

  const featuresList = materializeClassFeatures(data);

  const updateFeaturesList = (nextFeatures: SheetFeatureItem[]) => {
    setIsDirty(true);
    setData((prev) => syncRangerFeaturesFromList(prev, nextFeatures));
  };

  const handleChooseClassFromScreen = (tpl: ClassTemplate, customName: string) => {
    const resolvedName =
      customName.trim() || data.header.characterName || defaultCharacterName || '';
    const nextSheet = createDefaultSheetDataForClass(tpl.id, {
      name: resolvedName,
      level: data.header.level || 1,
      race: data.header.species,
      archetype: data.header.specialization,
      background: data.header.background,
    });
    setData(nextSheet);
    setNeedsClassSelection(false);
    setIsDirty(true);
    setActiveTab('page1');
    toast({
      title: `Scheda ${tpl.label} pronta`,
      description: 'Compila i dettagli e salva la scheda quando hai finito.',
    });
  };

  const handleApplyClassTemplate = (templateId: string) => {
    setIsDirty(true);
    setData((prev) => applyClassTemplateToSheet(prev, templateId));
    const tpl = CLASS_TEMPLATES.find((t) => t.id === templateId);
    if (tpl) {
      toast({
        title: `Modello ${tpl.label} applicato`,
        description: 'Ricordati di salvare la scheda per confermare le modifiche.',
      });
    }
  };

  const updateField = (path: string, val: any) => {
    setIsDirty(true);
    setData((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      const parts = path.split('.');
      let current = copy;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!current[parts[i]]) current[parts[i]] = {};
        current = current[parts[i]];
      }
      current[parts[parts.length - 1]] = val;
      if (path === 'spellcasting.spellsPreparedCount' && Array.isArray(copy.classFeatures)) {
        copy.classFeatures = copy.classFeatures.map((f: SheetFeatureItem) =>
          f.id === 'ranger-spells-lvl1' ||
          f.id === 'bardo-incantesimi' ||
          f.id === 'chierico-incantesimi' ||
          f.id === 'druido-incantesimi' ||
          f.id === 'mago-incantesimi' ||
          f.id === 'paladino-incantesimi' ||
          f.id === 'stregone-incantesimi' ||
          f.id === 'warlock-magia-del-patto'
            ? { ...f, maxCount: Number(val) || 0 }
            : f
        );
      }
      if (path === 'spellcasting.cantripsKnown' && Array.isArray(copy.classFeatures)) {
        copy.classFeatures = copy.classFeatures.map((f: SheetFeatureItem) =>
          f.id === 'bardo-trucchetti' ||
          f.id === 'chierico-trucchetti' ||
          f.id === 'druido-trucchetti' ||
          f.id === 'mago-trucchetti' ||
          f.id === 'stregone-trucchetti' ||
          f.id === 'warlock-trucchetti'
            ? { ...f, maxCount: Number(val) || 0 }
            : f
        );
      }
      return copy;
    });
  };

  const performSave = async (lockClass = false) => {
    const resolvedName = (data.header.characterName || character?.name || defaultCharacterName || '').trim();
    if (!resolvedName) {
      toast({
        variant: 'destructive',
        title: 'Inserisci il Nome del Personaggio',
        description: 'Compila il nome del personaggio prima di salvare la scheda.',
      });
      return;
    }

    setIsSaving(true);
    setSaveSuccess(false);
    try {
      Object.values(syncTimersRef.current).forEach((t) => clearTimeout(t));
      syncTimersRef.current = {};
      const pendingList = Object.values(pendingSyncPayloadsRef.current);
      pendingSyncPayloadsRef.current = {};
      for (const p of pendingList) {
        await persistBackpackPatch(p.item, p.patch);
      }
      for (const row of data.backpack || []) {
        const linked = findLinkedZainoItem(row.backpackItemId, row.name);
        if (linked && typeof row.quantity === 'number' && linked.quantity !== row.quantity) {
          await persistBackpackPatch(linked, { quantity: row.quantity });
        }
      }
      for (const c of data.consumables || []) {
        const linked = findLinkedZainoItem(c.backpackItemId, c.name);
        const qtyNum = parseInt(String(c.qty ?? c.quantity ?? ''), 10);
        if (linked) {
          const nextQty = Number.isNaN(qtyNum) ? linked.quantity : qtyNum;
          const nextCharges: string | null =
            c.charges !== undefined && c.charges !== null && String(c.charges).trim() !== ''
              ? String(c.charges)
              : null;
          if (linked.quantity !== nextQty || (linked.charges ?? null) !== nextCharges) {
            await persistBackpackPatch(linked, { quantity: nextQty, charges: nextCharges });
          }
        }
      }

      const devId =
        localDeviceId ||
        (typeof window !== 'undefined' ? localStorage.getItem('dnd_device_id') || undefined : undefined);
      const isPlayer = isPlayerMode();
      const shouldLockClass = Boolean(lockClass || isClassLocked);
      const resolvedSaveLevel = Math.max(1, Math.min(20, Number(data.header.level) || character?.level || 1));
      const resolvedSaveXp = Math.max(
        parseInt(data.header.xp, 10) || 0,
        Number(character?.experiencePoints ?? 0),
        DND5E_LEVEL_XP[resolvedSaveLevel] ?? 0
      );
      const serializedSheet = JSON.stringify({
        ...data,
        ...(shouldLockClass ? { classLocked: true } : {}),
        pendingLevelUp: null,
        proficiencyBonus: calcProficiencyBonus(resolvedSaveLevel),
        header: {
          ...data.header,
          characterName: resolvedName,
          level: resolvedSaveLevel,
          xp: String(resolvedSaveXp),
        },
      });

      const payload: Partial<PlayerCharacter> & { name: string } = {
        ...(character || {}),
        campaignId,
        ...(character?.id ? { id: character.id } : {}),
        name: resolvedName,
        race: data.header.species || character?.race || null,
        class: data.header.className || character?.class || 'Ranger',
        archetype: data.header.specialization || character?.archetype || null,
        level: resolvedSaveLevel,
        hitPoints: Number.isFinite(Number(data.hp.max)) ? Number(data.hp.max) : (character?.hitPoints ?? 10),
        armorClass: Number.isFinite(Number(data.armorClass)) ? Number(data.armorClass) : (character?.armorClass ?? 10),
        strength: Number(data.stats.strength),
        dexterity: Number(data.stats.dexterity),
        constitution: Number(data.stats.constitution),
        intelligence: Number(data.stats.intelligence),
        wisdom: Number(data.stats.wisdom),
        charisma: Number(data.stats.charisma),
        background: data.header.background || character?.background || null,
        traits: data.personality?.traits || data.traitsNotes || character?.traits || null,
        imageUrl: data.appearance?.portraitUrl || character?.imageUrl || null,
        experiencePoints: resolvedSaveXp,
        sheetData: serializedSheet,
        ...(isPlayer || isClientConnected
          ? { ownerDeviceId: character?.ownerDeviceId || devId }
          : {}),
      };

      const res = isClientConnected
        ? await submitPlayerCharacterToMaster(payload)
        : await actions.savePlayerCharacter(payload);

      if (res && res.success) {
        const savedId = (res as any)?.data?.id || character?.id;
        setData((prev) => ({
          ...prev,
          ...(shouldLockClass ? { classLocked: true } : {}),
          pendingLevelUp: null,
          proficiencyBonus: calcProficiencyBonus(resolvedSaveLevel),
          header: {
            ...prev.header,
            characterName: resolvedName,
            level: resolvedSaveLevel,
            xp: String(resolvedSaveXp),
          },
        }));
        setShowLevelUpPopup(false);
        setSaveSuccess(true);
        setIsDirty(false);
        setHasExternalUpdate(false);

        if (typeof window !== 'undefined' && (isPlayer || isClientConnected)) {
          localStorage.setItem('dnd_player_character_name', resolvedName);
          window.dispatchEvent(
            new CustomEvent('dnd-player-character-name-changed', {
              detail: { characterName: resolvedName },
            })
          );
        }

        if (!isClientConnected && (isWebRtcHostActive || isNearbyHostActive)) {
          setTimeout(() => {
            void broadcastSnapshotToAll();
          }, 150);
        }

        if (!isClientConnected) {
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        }

        toast({
          title: isClientConnected ? 'Scheda inviata al Master!' : 'Scheda salvata!',
          description: isClientConnected
            ? `I dati di ${resolvedName} sono stati aggiornati sul tavolo del Master.`
            : `Tutti i dati di ${resolvedName} sono stati aggiornati in tempo reale.`,
        });

        if (onCharacterUpdated) {
          onCharacterUpdated({
            ...(character || ({} as PlayerCharacter)),
            ...payload,
            id: savedId || character?.id || '',
            sheetData: serializedSheet,
          } as PlayerCharacter);
        }
        setTimeout(() => setSaveSuccess(false), 2500);
      } else {
        toast({
          title: 'Errore durante il salvataggio',
          description: res?.error || 'Impossibile salvare la scheda.',
          variant: 'destructive',
        });
      }
    } catch (err: any) {
      toast({
        title: 'Errore imprevisto',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = () => {
    const resolvedName = (data.header.characterName || character?.name || defaultCharacterName || '').trim();
    if (!resolvedName) {
      toast({
        variant: 'destructive',
        title: 'Inserisci il Nome del Personaggio',
        description: 'Compila il nome del personaggio prima di salvare la scheda.',
      });
      return;
    }
    if (!isClassLocked) {
      setShowFirstSaveLockDialog(true);
      return;
    }
    void performSave(false);
  };

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    toast({ title: 'Generazione PDF A4 della scheda...' });
    try {
      const result = await exportCharacterSheetPdf(data, {
        characterNameFallback: character?.name || defaultCharacterName,
        classLabel: activeTemplate.label,
        portraitUrlFallback: character?.imageUrl || null,
      });
      notifyExportSuccess(toast, result, 'Scheda PDF A4 salvata!');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore esportazione PDF',
        description: err?.message || 'Impossibile generare il PDF della scheda.',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImg(true);
    try {
      const compressed = await compressPortraitToDataUri(file, isClientConnected ? 512 : 800);
      if (isClientConnected) {
        updateField('appearance.portraitUrl', compressed);
        toast({ title: "Ritratto pronto per l'invio al Master!" });
      } else {
        const res = await actions.uploadGenericImage(
          compressed,
          data.header.characterName || 'eroe'
        );
        if (res.success && res.data) {
          updateField('appearance.portraitUrl', res.data.url);
          toast({ title: 'Ritratto caricato!' });
        } else {
          updateField('appearance.portraitUrl', compressed);
          toast({ title: 'Ritratto allegato!' });
        }
      }
    } catch (err: any) {
      toast({ title: 'Errore upload', description: err?.message, variant: 'destructive' });
    } finally {
      setIsUploadingImg(false);
    }
  };

  const inputClass =
    'w-full bg-background/70 border border-border/80 rounded-md px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/70 transition-colors';
  const sectionCardClass =
    'rounded-xl border border-border/80 bg-card/75 backdrop-blur-md p-2 sm:p-2.5 sm:p-3 shadow-lg';
  const subPanelClass =
    'rounded-lg border border-border/60 bg-background/50 p-1.5 sm:p-2';

  if (needsClassSelection && !isClassLocked) {
    return (
      <div ref={sheetRootRef} style={{ overflowAnchor: 'none' }}>
        <ClassSelectionScreen
          initialName={data.header.characterName || defaultCharacterName || ''}
          initialTemplateId={data.classTemplateId}
          onSelectClass={handleChooseClassFromScreen}
          onCancel={onBackToParty}
        />
      </div>
    );
  }

  return (
    <div
      ref={sheetRootRef}
      style={{ overflowAnchor: 'none' }}
      className="w-full max-w-full overflow-x-hidden space-y-3 sm:space-y-4"
    >
      {/* Barra Superiore Compatta della Scheda: Navigazione Pagine + Salvataggio + Ritorno Master */}
      <div className="rounded-xl border border-border/80 bg-card/85 backdrop-blur-md p-2.5 sm:p-3 shadow-lg flex flex-col gap-2 w-full min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 w-full min-w-0">
          {/* Riga 1: Indietro + Nome PG */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {onBackToParty && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onBackToParty}
                className="h-8 px-2.5 text-xs gap-1.5 border-border/80 bg-background/60 hover:bg-muted shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Riepilogo PG</span>
              </Button>
            )}

            <div className="flex items-center gap-2 min-w-0 flex-1">
              <h2 className="font-headline text-base sm:text-xl font-bold text-foreground truncate">
                {data.header.characterName || defaultCharacterName || 'Nuovo Personaggio'}
              </h2>
              {isDirty && (
                <>
                  <span
                    title="Modifiche non salvate"
                    className="h-2 w-2 rounded-full bg-amber-400 shrink-0 md:hidden"
                  />
                  <span className="text-[11px] text-amber-400 font-medium shrink-0 hidden md:inline">
                    • Modifiche non salvate
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Riga 2 (mobile): Selettore Party a tutta larghezza + Griglia uniforme Pulsanti */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2 w-full lg:w-auto min-w-0">
            {partyCharacters && partyCharacters.length > 1 && onSelectCharacter && (
              <select
                aria-label="Seleziona Personaggio"
                value={character?.id || ''}
                onChange={(e) => {
                  const found = partyCharacters.find((p) => p.id === e.target.value);
                  if (found) onSelectCharacter(found);
                }}
                className="h-8 w-full sm:w-auto sm:max-w-[200px] min-w-0 rounded-md border border-border bg-background/80 px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                {partyCharacters.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <div
              className={cn(
                'grid gap-2 w-full sm:flex sm:w-auto sm:items-center',
                !isClassLocked ? 'grid-cols-3' : 'grid-cols-2'
              )}
            >
              {!isClassLocked && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setNeedsClassSelection(true)}
                  className="h-9 sm:h-8 w-full sm:w-auto px-2 sm:px-2.5 text-xs gap-1.5 border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/50"
                >
                  <Swords className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Cambia Classe</span>
                  <span className="sm:hidden truncate">Classe</span>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isExportingPdf}
                onClick={handleExportPdf}
                className="h-9 sm:h-8 w-full sm:w-auto px-2 sm:px-2.5 text-xs gap-1.5 border-border/80 bg-background/60 hover:bg-muted print:hidden"
              >
                {isExportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <FileDown className="h-3.5 w-3.5 text-primary shrink-0" />
                )}
                <span className="hidden sm:inline">{isExportingPdf ? 'Generazione...' : 'Scarica PDF A4'}</span>
                <span className="sm:hidden truncate">{isExportingPdf ? 'PDF...' : 'PDF A4'}</span>
              </Button>

              <Button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                size="sm"
                className={cn(
                  'h-9 sm:h-8 w-full sm:w-auto px-2 sm:px-3 font-semibold text-xs gap-1.5 shadow transition-all',
                  saveSuccess
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : isDirty
                      ? 'bg-primary text-primary-foreground hover:bg-primary/90 ring-2 ring-primary/30'
                      : 'bg-primary/90 hover:bg-primary text-primary-foreground'
                )}
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : saveSuccess ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Save className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {saveSuccess ? 'Salvato!' : !isClassLocked ? 'Salva' : 'Salva Scheda'}
                </span>
              </Button>
            </div>
          </div>
        </div>

        {/* Barra selezione Classe / Template (Nuova scheda non bloccata o Modifica Struttura Master) */}
        {(!isClassLocked || isMasterStructureMode) && (
          <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <ClassTemplateIcon iconName={activeTemplate.iconName} className="h-4 w-4 shrink-0" />
              <span className="font-semibold text-amber-200">
                {isMasterStructureMode
                  ? isClassLocked
                    ? 'Modalità Master attiva: puoi modificare dado vita, privilegi e statistiche (la classe resta bloccata).'
                    : 'Modalità Master attiva: puoi modificare classe, dado vita e privilegi di questa scheda.'
                  : 'Modello di Classe attivo per questa scheda (modificabile fino al primo salvataggio):'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {!isClassLocked ? (
                <select
                  aria-label="Modello di Classe"
                  value={activeTemplate.id}
                  onChange={(e) => handleApplyClassTemplate(e.target.value)}
                  className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:border-primary"
                >
                  {CLASS_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-background/70 px-2 py-1 text-[11px] font-semibold text-amber-200">
                  <Lock className="h-3 w-3" />
                  Classe bloccata: {activeTemplate.label}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Notifica aggiornamento esterno in tempo reale se ci sono modifiche non salvate */}
        {hasExternalUpdate && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-amber-200">
              La scheda è stata aggiornata dal tavolo mentre stai modificando dei campi.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={applyExternalRefresh}
              className="h-7 text-xs gap-1 border-amber-500/50 text-amber-200 hover:bg-amber-900/50"
            >
              <RefreshCw className="h-3 w-3" /> Carica ultima versione
            </Button>
          </div>
        )}

        {/* Banner dorato persistente quando c'è un passaggio di livello da applicare */}
        {data.pendingLevelUp && (
          <div className="rounded-lg border border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-[0_0_20px_-6px_rgba(245,158,11,0.45)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <Crown className="h-4 w-4 text-amber-300 shrink-0" />
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <span className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-amber-500/25 text-amber-200 border border-amber-400/50">
                  Liv. {data.pendingLevelUp.fromLevel}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-amber-300" />
                <span className="rounded px-1.5 py-0.5 text-[11px] font-extrabold bg-gradient-to-r from-amber-400 to-yellow-300 text-stone-950">
                  Liv. {data.pendingLevelUp.toLevel}
                </span>
              </div>
              <span className="text-amber-100 font-medium">
                Passaggio di livello! Aggiorna PF, privilegi e incantesimi sulla scheda e clicca Salva.
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setShowLevelUpPopup(true)}
              className="h-7 text-xs gap-1.5 bg-amber-400 hover:bg-amber-300 text-stone-950 font-bold shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Vedi Novità Liv. {data.pendingLevelUp.toLevel}
            </Button>
          </div>
        )}

        {/* 4 Tabs dirette e sempre visibili su Smartphone e Desktop */}
        <div className="grid grid-cols-4 gap-1.5 w-full">
          {[
            { id: 'page1', num: '1', short: 'PG & Comb.', label: '1. Combattimento & Privilegi' },
            { id: 'page2', num: '2', short: 'Equip', label: '2. Equipaggiamento' },
            { id: 'page3', num: '3', short: 'Magie', label: '3. Incantesimi' },
            { id: 'page4', num: '4', short: 'Bestia & BG', label: '4. Compagno & BG' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                'py-2 px-1.5 rounded-lg text-center text-[11px] sm:text-xs font-semibold transition-all truncate border cursor-pointer',
                activeTab === tab.id
                  ? 'bg-primary text-primary-foreground border-primary shadow-md'
                  : 'bg-background/50 text-muted-foreground border-border/70 hover:bg-muted/60 hover:text-foreground'
              )}
            >
              <span className="sm:hidden">
                {tab.num}. {tab.short}
              </span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* PAGINA 1: COMBATTIMENTO & PRIVILEGI */}
      {/* ========================================================================= */}
      {activeTab === 'page1' && (
        <div className="space-y-3 sm:space-y-4">
          {/* TESTATA PERSONAGGIO */}
          <div className={sectionCardClass}>
            <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-2 mb-3 gap-2">
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-xl font-bold tracking-wide text-primary font-headline">
                  DUNGEONS & DRAGONS
                </span>
              </div>
              <span className="text-[11px] font-serif italic text-muted-foreground">
                Scheda Personaggio • D&D
              </span>
            </div>

            <div className="space-y-3">
              {/* Riga superiore: Nome del Personaggio + Classe / Specializzazione / Livello */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                {/* Nome Personaggio */}
                <div className="md:col-span-5 rounded-xl border border-primary/30 bg-background/60 p-3 text-center flex flex-col justify-center min-w-0">
                  <span className="block text-[10px] font-bold uppercase text-primary/80 tracking-widest mb-1">
                    Nome del Personaggio
                  </span>
                  <input
                    value={data.header.characterName}
                    onChange={(e) => updateField('header.characterName', e.target.value)}
                    className="w-full min-w-0 bg-transparent text-center font-headline font-bold text-lg sm:text-xl border-b border-border/80 focus:border-primary focus:outline-none text-foreground pb-1"
                    placeholder="Nome del Personaggio..."
                  />
                </div>

                {/* Classe & Livello */}
                <div className="md:col-span-7 flex items-center gap-3 rounded-xl border border-border/60 bg-background/40 p-3 min-w-0">
                  <div className="text-left flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ClassTemplateIcon iconName={activeTemplate.iconName} className="h-4 w-4 shrink-0" />
                      {isMasterStructureMode && !isClassLocked ? (
                        <input
                          value={data.header.className || activeTemplate.className}
                          onChange={(e) => updateField('header.className', e.target.value)}
                          className={cn(inputClass, 'font-bold uppercase tracking-wider text-sm w-full min-w-0')}
                          placeholder="Classe..."
                        />
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-base sm:text-lg font-bold tracking-wider font-headline text-foreground leading-tight uppercase min-w-0 break-words">
                          {isClassLocked && (
                            <span title="Classe bloccata dopo il primo salvataggio" className="inline-flex shrink-0">
                              <Lock className="h-3.5 w-3.5 text-amber-400/80 shrink-0" />
                            </span>
                          )}
                          <span className="truncate">{data.header.className || activeTemplate.className}</span>
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5 leading-tight">
                        {activeTemplate.subclassLabel || 'Specializzazione'}
                      </span>
                      <input
                        value={data.header.specialization}
                        onChange={(e) => updateField('header.specialization', e.target.value)}
                        className={cn(inputClass, 'w-full min-w-0')}
                        placeholder="Sottoclasse..."
                      />
                    </div>
                  </div>

                  <div className="border border-primary/40 bg-primary/10 rounded-xl p-2 text-center w-[74px] shrink-0 overflow-hidden">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-primary leading-tight">
                      Livello
                    </span>
                    <SheetNumberInput
                      min={1}
                      max={20}
                      fallbackValue={1}
                      value={data.header.level}
                      onCommit={(val) => updateField('header.level', val)}
                      className="w-full min-w-0 text-center text-xl font-black font-mono tabular-nums bg-transparent border-0 focus:outline-none p-0 text-foreground mt-0.5"
                    />
                  </div>
                </div>
              </div>

              {/* Riga inferiore: Anagrafica */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Giocatore
                  </span>
                  <input
                    value={data.header.playerName}
                    onChange={(e) => updateField('header.playerName', e.target.value)}
                    className={cn(inputClass, 'w-full min-w-0')}
                    placeholder="Nome"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Allineamento
                  </span>
                  <input
                    value={data.header.alignment}
                    onChange={(e) => updateField('header.alignment', e.target.value)}
                    className={cn(inputClass, 'w-full min-w-0')}
                    placeholder="NB"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Background
                  </span>
                  <input
                    value={data.header.background}
                    onChange={(e) => updateField('header.background', e.target.value)}
                    className={cn(inputClass, 'w-full min-w-0')}
                    placeholder="Guida"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Specie
                  </span>
                  <input
                    value={data.header.species}
                    onChange={(e) => updateField('header.species', e.target.value)}
                    className={cn(inputClass, 'w-full min-w-0')}
                    placeholder="Elfo"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Taglia
                  </span>
                  <input
                    value={data.header.size}
                    onChange={(e) => updateField('header.size', e.target.value)}
                    className={cn(inputClass, 'w-full min-w-0')}
                    placeholder="Media"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    PX
                  </span>
                  <input
                    value={data.header.xp}
                    onChange={(e) => updateField('header.xp', e.target.value)}
                    className={cn(inputClass, 'w-full min-w-0 font-mono tabular-nums')}
                    placeholder="0"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* BOX ISPIRAZIONE / COMPETENZE + 6 CARATTERISTICHE SOPRA */}
          <div className="space-y-2 sm:space-y-2.5">
            <div className={cn(sectionCardClass, 'p-2.5 sm:p-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch')}>
              <div className="md:col-span-7 lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
                {/* Ispirazione Eroica */}
                <div className={cn(subPanelClass, 'text-center flex flex-col items-center justify-center gap-1 relative h-full')}>
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Ispirazione</span>
                    <SheetInfoTrigger
                      size="xs"
                      title="Cos'è l'Ispirazione Eroica"
                      onClick={() =>
                        setHelpTarget({
                          kind: 'manual',
                          ruleId: 'sheet-heroic-inspiration',
                          ruleTitle: 'Ispirazione Eroica',
                        })
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => updateField('heroicInspiration', !data.heroicInspiration)}
                    className={cn(
                      'h-7 w-7 border rounded-md flex items-center justify-center cursor-pointer transition-colors',
                      data.heroicInspiration
                        ? 'border-primary bg-primary/20 text-primary'
                        : 'border-border bg-background/70 text-muted-foreground hover:border-primary/50'
                    )}
                  >
                    {data.heroicInspiration && <Star className="h-4 w-4 fill-primary text-primary" />}
                  </button>
                </div>

                {/* Competenza */}
                <div className={cn(subPanelClass, 'text-center flex flex-col items-center justify-center h-full')}>
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Competenza</span>
                    <SheetInfoTrigger
                      size="xs"
                      title="Bonus di Competenza e Maestria"
                      onClick={() =>
                        setHelpTarget({
                          kind: 'manual',
                          ruleId: 'sheet-proficiency-mastery',
                          ruleTitle: 'Competenza, Maestria e Percezione Passiva',
                        })
                      }
                    />
                  </div>
                  <span className="text-base font-black font-mono tabular-nums text-primary mt-0.5">+{pb}</span>
                </div>

                {/* Percezione Passiva */}
                <div className={cn(subPanelClass, 'text-center flex flex-col items-center justify-center h-full')}>
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Perc. Passiva</span>
                    <SheetInfoTrigger
                      size="xs"
                      title="Percezione Passiva"
                      onClick={() =>
                        setHelpTarget({
                          kind: 'manual',
                          ruleId: 'sheet-proficiency-mastery',
                          ruleTitle: 'Competenza, Maestria e Percezione Passiva',
                        })
                      }
                    />
                  </div>
                  <span className="text-base font-black font-mono tabular-nums text-foreground mt-0.5">
                    {10 +
                      wisMod +
                      (data.skills.perception.prof ? pb : 0) +
                      (data.skills.perception.mastery ? pb : 0)}
                  </span>
                </div>

                {/* Velocità & Carico */}
                <div className={cn(subPanelClass, 'text-center flex flex-col items-center justify-center h-full gap-1')}>
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">Velocità</span>
                  <input
                    value={data.speed}
                    onChange={(e) => updateField('speed', e.target.value)}
                    className="w-full text-center text-sm font-bold font-mono bg-transparent border-0 focus:outline-none p-0 text-foreground"
                    placeholder="9m"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('page2')}
                    title="Peso trasportato / Capacità massima (clicca per aprire Equipaggiamento)"
                    className={cn(
                      'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] font-mono font-bold border transition-colors cursor-pointer',
                      weightBreakdown.isOverloaded
                        ? 'border-rose-500/60 bg-rose-950/40 text-rose-300'
                        : weightBreakdown.isHeavilyEncumbered
                          ? 'border-amber-500/50 bg-amber-950/30 text-amber-300'
                          : 'border-border/70 bg-background/60 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Scale className="h-2.5 w-2.5" />
                    {formatWeightKg(weightBreakdown.totalKg, false)}/{formatWeightKg(weightBreakdown.capacityKg)}
                  </button>
                </div>
              </div>

              {/* Competenze */}
              <div className={cn(subPanelClass, 'md:col-span-5 lg:col-span-4 space-y-1.5 text-[11px] flex flex-col justify-center')}>
                <span className="block font-bold uppercase text-[10px] border-b border-border/60 pb-1 text-center text-primary">
                  Competenze
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { key: 'light', label: 'Leg.' },
                    { key: 'medium', label: 'Med.' },
                    { key: 'heavy', label: 'Pes.' },
                    { key: 'shields', label: 'Scudi' },
                  ].map(({ key, label }) => (
                    <label key={key} className="flex items-center gap-1 cursor-pointer text-foreground/90 justify-center">
                      <input
                        type="checkbox"
                        checked={Boolean((data.proficiencies.armor as any)[key])}
                        onChange={(e) => updateField(`proficiencies.armor.${key}`, e.target.checked)}
                        className="h-3.5 w-3.5 accent-amber-500 rounded"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="pt-1 border-t border-border/50 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[10px] text-muted-foreground shrink-0">Armi:</span>
                  <div className="flex gap-3">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={data.proficiencies.weapons.simple}
                        onChange={(e) => updateField('proficiencies.weapons.simple', e.target.checked)}
                        className="h-3.5 w-3.5 accent-amber-500 rounded"
                      />
                      <span>Sempl.</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={data.proficiencies.weapons.martial}
                        onChange={(e) => updateField('proficiencies.weapons.martial', e.target.checked)}
                        className="h-3.5 w-3.5 accent-amber-500 rounded"
                      />
                      <span>Marz.</span>
                    </label>
                  </div>
                </div>

                <div className="pt-1 border-t border-border/50 flex items-center gap-2">
                  <span className="font-semibold text-[10px] text-muted-foreground shrink-0">Strumenti:</span>
                  <input
                    value={data.proficiencies.tools}
                    onChange={(e) => updateField('proficiencies.tools', e.target.value)}
                    className="w-full text-[11px] bg-transparent border-b border-border/60 focus:border-primary focus:outline-none py-0.5 text-foreground"
                    placeholder="Navigatore..."
                  />
                </div>
              </div>
            </div>

            {/* 6 CARATTERISTICHE IN GRIGLIA A 6 COLONNE */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2.5">
              {[
                {
                  key: 'strength',
                  label: 'FORZA',
                  mod: strMod,
                  saveKey: 'str',
                  skills: [{ key: 'athletics', label: 'Atletica' }],
                },
                {
                  key: 'dexterity',
                  label: 'DESTREZZA',
                  mod: dexMod,
                  saveKey: 'dex',
                  skills: [
                    { key: 'acrobatics', label: 'Acrobazia' },
                    { key: 'stealth', label: 'Furtività' },
                    { key: 'sleightOfHand', label: 'Rapidità' },
                  ],
                },
                {
                  key: 'constitution',
                  label: 'COSTITUZIONE',
                  mod: conMod,
                  saveKey: 'con',
                  skills: [],
                },
                {
                  key: 'intelligence',
                  label: 'INTELLIGENZA',
                  mod: intMod,
                  saveKey: 'int',
                  skills: [
                    { key: 'arcana', label: 'Arcano' },
                    { key: 'investigation', label: 'Indagare' },
                    { key: 'nature', label: 'Natura' },
                    { key: 'religion', label: 'Religione' },
                    { key: 'history', label: 'Storia' },
                  ],
                },
                {
                  key: 'wisdom',
                  label: 'SAGGEZZA',
                  mod: wisMod,
                  saveKey: 'wis',
                  skills: [
                    { key: 'animalHandling', label: 'Addestrare' },
                    { key: 'insight', label: 'Intuizione' },
                    { key: 'medicine', label: 'Medicina' },
                    { key: 'perception', label: 'Percezione' },
                    { key: 'survival', label: 'Sopravv.' },
                  ],
                },
                {
                  key: 'charisma',
                  label: 'CARISMA',
                  mod: chaMod,
                  saveKey: 'cha',
                  skills: [
                    { key: 'deception', label: 'Inganno' },
                    { key: 'intimidation', label: 'Intimidire' },
                    { key: 'performance', label: 'Intratt.' },
                    { key: 'persuasion', label: 'Persuasione' },
                  ],
                },
              ].map(({ key, label, mod, saveKey, skills }) => {
                const statVal = (data.stats as any)[key];
                const isSaveProf = (data.savingThrows as any)[saveKey];
                const statRuleId = `sheet-stat-${key}`;

                return (
                  <div
                    key={key}
                    className="rounded-xl border border-border/80 bg-card/75 backdrop-blur-md p-1.5 sm:p-2.5 flex flex-col justify-between gap-1.5 sm:gap-2 shadow-md min-w-0"
                  >
                    <div className="text-center border-b border-border/60 pb-1.5 sm:pb-2">
                      <div className="flex items-center justify-center gap-0.5 sm:gap-1 min-w-0">
                        <span className="font-bold text-[9px] sm:text-[11px] tracking-tight sm:tracking-wider uppercase text-primary font-headline leading-none truncate">
                          {label}
                        </span>
                        <SheetInfoTrigger
                          size="xs"
                          title={`Spiegazione ${label}`}
                          onClick={() =>
                            setHelpTarget({
                              kind: 'manual',
                              ruleId: statRuleId,
                              ruleTitle: label,
                            })
                          }
                        />
                      </div>
                      <div className="my-1 sm:my-2 flex justify-center">
                        <div className="h-8 w-8 sm:h-11 sm:w-11 rounded-full border-2 border-primary/50 bg-background/80 flex items-center justify-center text-sm sm:text-base font-black font-mono tabular-nums shadow-inner text-foreground">
                          {formatMod(mod)}
                        </div>
                      </div>
                      <div className="flex items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-semibold">
                        <span className="text-[9px] sm:text-[10px] text-muted-foreground">Punt.</span>
                        <SheetNumberInput
                          min={0}
                          fallbackValue={0}
                          value={statVal}
                          onCommit={(val) => updateField(`stats.${key}`, val)}
                          className="w-9 sm:w-11 text-center font-bold font-mono tabular-nums bg-background/80 border border-border rounded h-5 sm:h-6 text-[11px] sm:text-xs text-foreground focus:outline-none focus:border-primary px-0.5"
                        />
                      </div>
                    </div>

                    <div className="space-y-0.5 sm:space-y-1 text-[10px] sm:text-xs flex-1 min-w-0">
                      <label className="flex items-center justify-between border-b border-border/60 pb-0.5 sm:pb-1 cursor-pointer gap-1">
                        <div className="flex items-center gap-1 sm:gap-1.5">
                          <input
                            type="checkbox"
                            checked={isSaveProf}
                            onChange={(e) =>
                              updateField(`savingThrows.${saveKey}`, e.target.checked)
                            }
                            className="h-3 w-3 sm:h-3.5 sm:w-3.5 accent-amber-500 rounded shrink-0"
                          />
                          <span className="font-bold uppercase text-[9px] sm:text-[10px] text-primary/90">TS</span>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[10px] sm:text-xs text-foreground shrink-0">
                          {getSaveBonus(mod, isSaveProf)}
                        </span>
                      </label>

                      {skills.map(({ key: skillKey, label: skillLabel }) => {
                        const s = (data.skills as any)[skillKey] || { prof: false, mastery: false };
                        const bonusStr = getSkillBonus(mod, s);
                        return (
                          <div
                            key={skillKey}
                            className="flex items-center justify-between py-0.5 border-b border-border/30 last:border-b-0 gap-1 min-w-0"
                          >
                            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!s.prof && !s.mastery)
                                    updateField(`skills.${skillKey}`, { prof: true, mastery: false });
                                  else if (s.prof && !s.mastery)
                                    updateField(`skills.${skillKey}`, { prof: true, mastery: true });
                                  else
                                    updateField(`skills.${skillKey}`, { prof: false, mastery: false });
                                }}
                                className={cn(
                                  'h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-full border flex items-center justify-center text-[8px] sm:text-[9px] font-bold shrink-0 cursor-pointer transition-colors',
                                  s.mastery
                                    ? 'bg-primary border-primary text-primary-foreground'
                                    : s.prof
                                      ? 'bg-emerald-600/80 border-emerald-400 text-white'
                                      : 'bg-background/80 border-border text-transparent'
                                )}
                                title="Clicca: Vuoto -> Competenza -> Maestria"
                              >
                                {s.mastery ? '★' : s.prof ? '✓' : ''}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setHelpTarget({
                                    kind: 'skill',
                                    skillName: skillLabel,
                                    statLabel: label,
                                    bonusText: bonusStr,
                                  })
                                }
                                title={`Spiegazione ${skillLabel} (Abilità)`}
                                className="truncate text-[9.5px] sm:text-[11px] text-foreground/90 hover:text-sky-300 leading-tight text-left cursor-pointer inline-flex items-center gap-0.5 min-w-0"
                              >
                                <span className="truncate">{skillLabel}</span>
                                <Info className="h-2.5 w-2.5 text-sky-400/75 shrink-0" />
                              </button>
                            </div>
                            <span className="font-mono tabular-nums font-semibold text-[9.5px] sm:text-[11px] shrink-0 text-muted-foreground">
                              {bonusStr}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGA 3: COMBATTIMENTO */}
          <div className={cn(sectionCardClass, 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2.5')}>
            {/* Iniziativa */}
            <div className={cn(subPanelClass, 'lg:col-span-2 text-center flex flex-col justify-between')}>
              <div className="flex items-center justify-center gap-1">
                <span className="text-[10px] font-bold uppercase text-muted-foreground">Iniziativa</span>
                <SheetInfoTrigger
                  size="xs"
                  title="Spiegazione Iniziativa"
                  onClick={() =>
                    setHelpTarget({
                      kind: 'manual',
                      ruleId: 'sheet-combat-initiative',
                      ruleTitle: 'Iniziativa e Turno',
                    })
                  }
                />
              </div>
              <input
                value={data.initiative || formatMod(dexMod)}
                onChange={(e) => updateField('initiative', e.target.value)}
                className="w-full text-center text-xl font-black font-mono tabular-nums bg-transparent border-0 focus:outline-none p-0 text-primary my-1"
              />
              <span className="text-[10px] text-muted-foreground font-mono">Des: {formatMod(dexMod)}</span>
            </div>

            {/* CA */}
            <div className={cn(subPanelClass, 'lg:col-span-2 text-center flex flex-col justify-between')}>
              <div className="flex items-center justify-center gap-1">
                <span className="text-[10px] font-bold uppercase text-muted-foreground flex items-center justify-center gap-1">
                  <Shield className="h-3 w-3 text-sky-400" /> CA
                </span>
                <SheetInfoTrigger
                  size="xs"
                  title="Spiegazione Classe Armatura"
                  onClick={() =>
                    setHelpTarget({
                      kind: 'manual',
                      ruleId: 'sheet-combat-ac',
                      ruleTitle: 'Classe Armatura (CA)',
                    })
                  }
                />
              </div>
              <SheetNumberInput
                min={0}
                fallbackValue={0}
                value={data.armorClass}
                onCommit={(val) => updateField('armorClass', val)}
                className="w-full text-center text-xl font-black font-mono tabular-nums bg-transparent border-0 focus:outline-none p-0 text-sky-400 my-1"
              />
              <span className="text-[10px] text-muted-foreground">Classe Armatura</span>
            </div>

            {/* Punti Ferita */}
            <div className={cn(subPanelClass, 'col-span-2 lg:col-span-4 flex flex-col justify-between gap-1.5')}>
              <div className="flex items-center justify-center gap-1 border-b border-border/60 pb-1">
                <span className="text-[10px] font-bold uppercase text-rose-400 flex items-center gap-1">
                  <Heart className="h-3 w-3 fill-rose-500/20" /> Punti Ferita
                </span>
                <SheetInfoTrigger
                  size="xs"
                  title="Spiegazione Punti Ferita e Riposi"
                  onClick={() =>
                    setHelpTarget({
                      kind: 'manual',
                      ruleId: 'sheet-combat-hp',
                      ruleTitle: 'Punti Ferita, PF Temporanei e Riposo',
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <span className="text-[10px] font-semibold uppercase block text-muted-foreground">Max</span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.hp.max}
                    onCommit={(val) => updateField('hp.max', val)}
                    className="w-full text-center font-bold font-mono tabular-nums text-sm border-b border-border/70 bg-transparent focus:border-primary focus:outline-none text-foreground py-0.5"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase block text-muted-foreground">Attuali</span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.hp.current}
                    onCommit={(val) => updateField('hp.current', val)}
                    className="w-full text-center font-black font-mono tabular-nums text-sm text-rose-400 border-b border-border/70 bg-transparent focus:border-rose-400 focus:outline-none py-0.5"
                  />
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase block text-muted-foreground">Temp</span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.hp.temp}
                    onCommit={(val) => updateField('hp.temp', val)}
                    className="w-full text-center font-bold font-mono tabular-nums text-sm border-b border-border/70 bg-transparent focus:border-primary focus:outline-none text-emerald-400 py-0.5"
                  />
                </div>
              </div>
              <input
                value={data.hp.conditions}
                onChange={(e) => updateField('hp.conditions', e.target.value)}
                className="w-full text-[11px] bg-background/60 border border-border/50 rounded px-2 py-1 focus:outline-none focus:border-primary text-foreground placeholder:text-muted-foreground/50"
                placeholder="Condizioni & Pericoli..."
              />
            </div>

            {/* Dadi Vita */}
            <div className={cn(subPanelClass, 'lg:col-span-2 text-center flex flex-col justify-between')}>
              <div className="flex items-center justify-center gap-1">
                <span className="text-[10px] font-bold uppercase text-muted-foreground">Dadi Vita</span>
                <SheetInfoTrigger
                  size="xs"
                  title="Spiegazione Dadi Vita"
                  onClick={() =>
                    setHelpTarget({
                      kind: 'manual',
                      ruleId: 'sheet-combat-hitdice',
                      ruleTitle: 'Dadi Vita',
                    })
                  }
                />
              </div>
              {isMasterStructureMode ? (
                <select
                  value={data.hitDice.dieType || 'd10'}
                  onChange={(e) => updateField('hitDice.dieType', e.target.value)}
                  className="mx-auto my-0.5 h-7 rounded border border-border bg-background px-2 text-sm font-black font-mono text-primary"
                >
                  {['d6', 'd8', 'd10', 'd12'].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-base font-black font-mono text-primary my-0.5">
                  {data.hitDice.dieType || 'd10'}
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5 text-[10px] border-t border-border/50 pt-1">
                <div>
                  <span className="text-muted-foreground block">Tot</span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.hitDice.total}
                    onCommit={(val) => updateField('hitDice.total', val)}
                    className="w-full text-center font-bold font-mono bg-transparent border-0 text-foreground p-0 focus:outline-none"
                  />
                </div>
                <div>
                  <span className="text-muted-foreground block">Spesi</span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.hitDice.spent}
                    onCommit={(val) => updateField('hitDice.spent', val)}
                    className="w-full text-center font-bold font-mono bg-transparent border-0 text-foreground p-0 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Indebolimento & TS Morte */}
            <div className={cn(subPanelClass, 'lg:col-span-2 flex flex-col justify-between gap-2')}>
              <div>
                <div className="flex items-center justify-center gap-1 mb-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">
                    Indebolimento
                  </span>
                  <SheetInfoTrigger
                    size="xs"
                    title="Spiegazione Indebolimento"
                    onClick={() =>
                      setHelpTarget({
                        kind: 'manual',
                        ruleId: 'sheet-combat-exhaustion',
                        ruleTitle: 'Indebolimento (Livelli 1-6)',
                      })
                    }
                  />
                </div>
                <div className="flex justify-between gap-0.5">
                  {[1, 2, 3, 4, 5, 6].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        updateField(
                          'exhaustionLevel',
                          data.exhaustionLevel === num ? num - 1 : num
                        )
                      }
                      className={cn(
                        'h-5 w-5 rounded-full border text-[10px] font-bold font-mono flex items-center justify-center cursor-pointer transition-colors',
                        data.exhaustionLevel >= num
                          ? 'bg-rose-600 border-rose-400 text-white'
                          : 'bg-background/80 border-border text-muted-foreground hover:border-primary/60'
                      )}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-border/50 pt-1.5">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">
                    TS Morte
                  </span>
                  <SheetInfoTrigger
                    size="xs"
                    title="Spiegazione Tiri Salvezza contro Morte"
                    onClick={() =>
                      setHelpTarget({
                        kind: 'manual',
                        ruleId: 'sheet-combat-deathsaves',
                        ruleTitle: 'Tiri Salvezza contro Morte',
                      })
                    }
                  />
                </div>
                <div className="flex justify-between items-center text-[10px] px-0.5">
                  <span className="font-bold text-emerald-400">S</span>
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          const curr = data.deathSaves.successes;
                          updateField('deathSaves.successes', curr === idx + 1 ? idx : idx + 1);
                        }}
                        className={cn(
                          'h-3 w-3 rotate-45 border cursor-pointer transition-colors',
                          data.deathSaves.successes > idx
                            ? 'bg-emerald-500 border-emerald-300'
                            : 'bg-background border-border'
                        )}
                      />
                    ))}
                  </div>
                  <span className="font-bold text-rose-400 ml-1">F</span>
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          const curr = data.deathSaves.failures;
                          updateField('deathSaves.failures', curr === idx + 1 ? idx : idx + 1);
                        }}
                        className={cn(
                          'h-3 w-3 rotate-45 border cursor-pointer transition-colors',
                          data.deathSaves.failures > idx
                            ? 'bg-rose-500 border-rose-300'
                            : 'bg-background border-border'
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGA 4: ATTACCHI & ARMI (AUTO-COMPILAZIONE DB + PADRONANZA 5E + PESO KG) */}
          <div className={sectionCardClass}>
            <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-2 mb-2.5 gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-headline font-bold text-sm uppercase tracking-wider text-primary">
                  Attacchi &amp; Armi
                </span>
                <SheetInfoTrigger
                  size="xs"
                  title="Padronanza delle Armi (D&D 5e 2024)"
                  onClick={() =>
                    setHelpTarget({
                      kind: 'manual',
                      ruleId: 'sheet-ranger-padronanza-armi',
                      ruleTitle: 'Padronanza delle Armi (D&D 5e 2024)',
                    })
                  }
                />
                <span className="text-[10px] text-muted-foreground hidden sm:inline">
                  • Digita il nome di un&apos;arma per compilarla dal DB o aggiungerla
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openPicker({ target: 'attack' })}
                  className="h-7 px-2 text-xs gap-1 border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/50"
                >
                  <Package className="h-3.5 w-3.5" /> Dallo Zaino
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    updateField('attacks', [
                      ...data.attacks,
                      { id: String(Date.now()), name: '', bonus: '+', damage: '', type: '', notes: '', mastery: '', weight: '' },
                    ]);
                  }}
                  className="h-7 px-2 text-xs gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Attacco
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {data.attacks.map((atk, idx) => {
                const dbMatch = atk.name?.trim()
                  ? findBestWeaponOrItemMatch(atk.name, compendiumCatalog)
                  : null;
                const isWeaponOrGearMatch =
                  dbMatch &&
                  (dbMatch.kind === 'weapon' ||
                    dbMatch.kind === 'magicWeapon' ||
                    (dbMatch.kind === 'item' &&
                      ((dbMatch.item as MagicItem).type || '').toLowerCase().includes('arma')));
                const effectiveMatch = isWeaponOrGearMatch ? dbMatch : null;
                const resolvedDbMastery = effectiveMatch
                  ? normalizeWeaponMastery((effectiveMatch.item as any).mastery)
                  : '';
                const displayMastery = normalizeWeaponMastery(atk.mastery) || resolvedDbMastery;
                const masteryInfo = getWeaponMasteryInfo(displayMastery);
                const resolvedKg = resolveItemWeightKg(atk.name, atk.weight, compendiumCatalog);
                const matchedDamageRaw = effectiveMatch ? String((effectiveMatch.item as any).damage || '').trim() : '';

                return (
                  <div
                    key={atk.id || idx}
                    className={cn(
                      subPanelClass,
                      'p-2 space-y-1.5 relative transition-colors',
                      effectiveMatch ? 'border-emerald-500/35' : ''
                    )}
                  >
                    <div className="grid grid-cols-12 gap-1.5 items-center">
                      {/* Nome arma + Autocomplete DB */}
                      <div className="col-span-12 sm:col-span-4 relative">
                        <div className="flex items-center gap-1">
                          <SheetInfoTrigger
                            size="xs"
                            title={`Dettagli arma: ${atk.name || 'Arma'}`}
                            onClick={() =>
                              setHelpTarget({
                                kind: 'item',
                                itemName: atk.name || 'Arma',
                                preferredSection: 'equipaggiamento',
                                fallbackNotes: [
                                  atk.damage ? `Danno: ${atk.damage} ${atk.type || ''}` : '',
                                  masteryInfo ? `Padronanza 5e: ${masteryInfo.label} — ${masteryInfo.description}` : '',
                                  atk.weight ? `Peso: ${atk.weight}` : '',
                                  atk.notes || '',
                                ]
                                  .filter(Boolean)
                                  .join('\n'),
                              })
                            }
                          />
                          <CompendiumAutocompleteInput
                            value={atk.name}
                            onValueChange={(val) => {
                              const list = [...data.attacks];
                              list[idx] = { ...list[idx], name: val };
                              updateField('attacks', list);
                            }}
                            getSuggestions={(q) =>
                              searchWeaponSuggestions(q, compendiumCatalog, 8).map((sug, sIdx) => {
                                const sItem: any = sug.item;
                                const sMastery = getWeaponMasteryInfo(sItem.mastery);
                                return {
                                  id: `${sug.kind}_${sItem.name}_${sIdx}`,
                                  title: sItem.name,
                                  subtitle: [
                                    sItem.damage || '—',
                                    sMastery ? `Padronanza: ${sMastery.label}` : '',
                                    sItem.weight || '',
                                  ]
                                    .filter(Boolean)
                                    .join(' • '),
                                  badge: sug.kind === 'weapon' ? 'Base' : 'Magica',
                                  badgeVariant: sug.kind === 'weapon' ? 'emerald' : 'purple',
                                  data: sug,
                                };
                              })
                            }
                            onSelectSuggestion={(item) => applyCompendiumMatchToAttack(idx, item.data, true)}
                            className={cn(inputClass, 'font-semibold')}
                            placeholder="Nome arma (es. Pugnale, Arco Lungo)..."
                          />
                        </div>
                      </div>

                      {/* Bonus */}
                      <div className="col-span-4 sm:col-span-2">
                        <input
                          value={atk.bonus}
                          onChange={(e) => {
                            const list = [...data.attacks];
                            list[idx] = { ...list[idx], bonus: e.target.value };
                            updateField('attacks', list);
                          }}
                          className={cn(inputClass, 'text-center font-bold font-mono')}
                          placeholder="Bonus (+7)"
                          title="Bonus al tiro per colpire"
                        />
                      </div>

                      {/* Danni */}
                      <div className="col-span-4 sm:col-span-2">
                        <input
                          value={atk.damage}
                          onChange={(e) => {
                            const list = [...data.attacks];
                            list[idx] = { ...list[idx], damage: e.target.value };
                            updateField('attacks', list);
                          }}
                          className={cn(inputClass, 'text-center font-bold font-mono', !atk.damage && matchedDamageRaw && 'placeholder:text-emerald-300/75')}
                          placeholder={matchedDamageRaw || 'Danni (1d8+4)'}
                          title="Dadi e bonus danni"
                        />
                      </div>

                      {/* Tipo */}
                      <div className="col-span-4 sm:col-span-2">
                        <input
                          value={atk.type}
                          onChange={(e) => {
                            const list = [...data.attacks];
                            list[idx] = { ...list[idx], type: e.target.value };
                            updateField('attacks', list);
                          }}
                          className={cn(inputClass, 'text-center')}
                          placeholder="Tipo (Perf.)"
                          title="Tipo di danno"
                        />
                      </div>

                      {/* Peso + Elimina */}
                      <div className="col-span-12 sm:col-span-2 flex items-center gap-1">
                        <div className="relative flex-1 min-w-0">
                          <Scale className="h-3 w-3 text-muted-foreground absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            value={atk.weight ?? ''}
                            onChange={(e) => {
                              const list = [...data.attacks];
                              list[idx] = { ...list[idx], weight: e.target.value };
                              updateField('attacks', list);
                            }}
                            className={cn(inputClass, 'pl-5 text-center font-mono', !atk.weight && resolvedKg > 0 && 'placeholder:text-emerald-300/80')}
                            placeholder={resolvedKg > 0 ? formatWeightKg(resolvedKg) : 'Kg'}
                            title="Peso arma in Kg"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            updateField(
                              'attacks',
                              data.attacks.filter((_, i) => i !== idx)
                            );
                          }}
                          className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer shrink-0"
                          title="Rimuovi attacco"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Riga secondaria: Note, Padronanza 5e + Compila / Aggiungi al DB */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <input
                        value={atk.notes}
                        onChange={(e) => {
                          const list = [...data.attacks];
                          list[idx] = { ...list[idx], notes: e.target.value };
                          updateField('attacks', list);
                        }}
                        className={cn(inputClass, 'flex-1 min-w-[140px] h-7 text-[11px]')}
                        placeholder="Proprietà / Note (Accurata, Leggera, Gittata...)"
                      />

                      <div className="flex items-center gap-1 shrink-0">
                        <select
                          aria-label="Padronanza arma 5e"
                          value={displayMastery}
                          onChange={(e) => {
                            const list = [...data.attacks];
                            list[idx] = { ...list[idx], mastery: e.target.value };
                            updateField('attacks', list);
                          }}
                          className="h-7 rounded-md border border-emerald-500/35 bg-emerald-950/25 px-2 text-[11px] font-semibold text-emerald-200 focus:outline-none focus:border-emerald-400"
                          title="Seleziona la Padronanza 5e (2024) dell'arma"
                        >
                          <option value="">Padronanza 5e: —</option>
                          {WEAPON_MASTERY_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.label}>
                              Padronanza: {opt.label}
                            </option>
                          ))}
                        </select>

                        {masteryInfo && (
                          <button
                            type="button"
                            onClick={() =>
                              setHelpTarget({
                                kind: 'manual',
                                ruleId: masteryInfo.manualRuleId,
                                ruleTitle: `Padronanza: ${masteryInfo.label}`,
                                fallbackTitle: `Padronanza 5e: ${masteryInfo.label} (${masteryInfo.englishName})`,
                                fallbackContent: masteryInfo.description,
                                defaultChapter: 'Equipaggiamento & Padronanze 5e',
                              })
                            }
                            title={`${masteryInfo.label}: ${masteryInfo.shortEffect} (clicca per la spiegazione completa)`}
                            className="h-7 px-2 rounded-md border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/60 text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Info className="h-3 w-3 shrink-0" />
                            <span className="hidden md:inline max-w-[170px] truncate">
                              {masteryInfo.shortEffect}
                            </span>
                          </button>
                        )}
                      </div>

                      {atk.name?.trim() && (
                        effectiveMatch ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => applyCompendiumMatchToAttack(idx, effectiveMatch, false)}
                            title={`Compila statistiche dal database (${effectiveMatch.item.name})`}
                            className="h-7 px-2 text-[11px] gap-1 border-emerald-500/45 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/50 shrink-0"
                          >
                            <Wand2 className="h-3 w-3 shrink-0" />
                            <span>Compila DB ({effectiveMatch.item.name})</span>
                          </Button>
                        ) : atk.name.trim().length >= 2 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenCreateWeaponModal(idx)}
                            title="Arma non trovata nel database: clicca per aggiungerla all'Armeria"
                            className="h-7 px-2 text-[11px] gap-1 border-amber-500/45 bg-amber-950/35 text-amber-200 hover:bg-amber-900/50 shrink-0"
                          >
                            <PlusCircle className="h-3 w-3 shrink-0" />
                            <span>Aggiungi al DB</span>
                          </Button>
                        ) : null
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGA 4B: FARETRE & MUNIZIONI (VISIBILE SOLO SE PRESENTI NELLO ZAINO) */}
          {backpackQuivers.length > 0 && (
          <div className={sectionCardClass}>
            <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-1.5 mb-2.5 gap-2">
              <div className="flex items-center gap-1.5">
                <Crosshair className="h-3.5 w-3.5 text-primary" />
                <span className="font-headline font-bold text-xs uppercase tracking-wider text-primary">
                  Faretre &amp; Munizioni
                </span>
                <span className="text-[10px] font-mono text-muted-foreground">
                  ({formatWeightKg(weightBreakdown.categories.quiversKg)})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {backpackQuivers.map((qv) => {
                  const stats = getQuiverStats(qv);
                  const ammoList = qv.ammo || [];
                  return (
                    <div
                      key={qv.id}
                      className={cn(
                        subPanelClass,
                        'rounded-lg border p-2.5 space-y-2',
                        stats.isOverCapacity
                          ? 'border-rose-500/60 bg-rose-950/20'
                          : qv.isMagicWeightless
                            ? 'border-amber-500/40'
                            : 'border-border/70'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveQuiverId(qv.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer group"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate">
                              {qv.name || 'Faretra'}
                            </span>
                            <span className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded border border-border/70 bg-background/60 text-muted-foreground">
                              {qv.position === 'leg' ? 'Gamba' : 'Schiena'}
                            </span>
                            {qv.isMagicWeightless && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-950/35 text-amber-200"
                                title="Peso fisso magico"
                              >
                                <Sparkles className="h-2.5 w-2.5" /> Peso fisso
                              </span>
                            )}
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={cn(
                              'text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1',
                              stats.isOverCapacity
                                ? 'border-rose-500/60 bg-rose-950/50 text-rose-200'
                                : stats.isNearFull
                                  ? 'border-amber-500/50 bg-amber-950/40 text-amber-200'
                                  : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                            )}
                          >
                            {stats.isOverCapacity && <AlertTriangle className="h-2.5 w-2.5" />}
                            {stats.totalCount}/{stats.capacity}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setActiveQuiverId(qv.id)}
                            className="h-6 px-2 text-[10px] gap-1"
                            title="Apri gestione munizioni e impostazioni"
                          >
                            <Pencil className="h-2.5 w-2.5" /> Gestisci
                          </Button>
                        </div>
                      </div>

                      {ammoList.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveQuiverId(qv.id)}
                          className="w-full text-left text-[11px] text-amber-200/90 hover:text-amber-100 rounded border border-dashed border-amber-500/35 bg-amber-950/15 px-2 py-1.5 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="h-3 w-3 shrink-0" />
                          <span>Vuota — tocca per inserire munizioni</span>
                        </button>
                      ) : (
                        <div className="space-y-1">
                          {ammoList.map((ammo) => (
                            <div
                              key={ammo.id}
                              className="flex items-center justify-between gap-2 rounded border border-border/50 bg-background/50 px-2 py-1"
                            >
                              <button
                                type="button"
                                onClick={() => setActiveQuiverId(qv.id)}
                                className="min-w-0 flex-1 text-left truncate text-[11px] font-medium text-foreground hover:text-primary cursor-pointer"
                              >
                                {ammo.name}
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleAdjustQuiverAmmo(qv.id, ammo.id, -1)}
                                  className="h-6 w-6 rounded border border-border/70 bg-background hover:bg-muted inline-flex items-center justify-center cursor-pointer"
                                  title="Spara / -1"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="w-7 text-center font-mono text-[11px] font-bold text-foreground">
                                  {ammo.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustQuiverAmmo(qv.id, ammo.id, 1)}
                                  className="h-6 w-6 rounded border border-border/70 bg-background hover:bg-muted inline-flex items-center justify-center cursor-pointer"
                                  title="Recupera / +1"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-0.5">
                        <button
                          type="button"
                          onClick={() => setActiveQuiverId(qv.id)}
                          className="hover:text-primary cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="h-2.5 w-2.5" /> Aggiungi frecce / munizioni
                        </button>
                        <span className="font-mono text-foreground font-semibold inline-flex items-center gap-1">
                          <Scale className="h-2.5 w-2.5 text-muted-foreground" />
                          {formatWeightKg(stats.totalKg)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
          </div>
          )}

          {/* RIGA 5: PRIVILEGI DI CLASSE (DINAMICO + EDITOR MASTER) */}
          <div className={sectionCardClass}>
            <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-2 mb-3 gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  {isMasterStructureMode ? (
                    <input
                      value={(data.classFeaturesTitle || `Privilegi di Classe ${data.header.className || ''}`).replace(/\s+5e\b/gi, '')}
                      onChange={(e) => updateField('classFeaturesTitle', e.target.value)}
                      className={cn(inputClass, 'font-headline font-bold text-sm uppercase tracking-wider text-primary max-w-sm')}
                    />
                  ) : (
                    <span className="font-headline font-bold text-sm uppercase tracking-wider text-primary truncate">
                      {(data.classFeaturesTitle || 'Privilegi di Classe').replace(/\s+5e\b/gi, '')}
                    </span>
                  )}
                  {!playerMode && !isClientConnected && (
                    <Button
                      type="button"
                      size="sm"
                      variant={isMasterStructureMode ? 'default' : 'outline'}
                      onClick={() => setIsMasterStructureMode((v) => !v)}
                      className={cn(
                        'h-6 px-2 text-[11px] gap-1 shrink-0',
                        isMasterStructureMode
                          ? 'bg-amber-600 text-white hover:bg-amber-500 border-amber-400'
                          : 'border-amber-500/40 bg-amber-950/40 text-amber-200 hover:bg-amber-900/60'
                      )}
                      title="Modifica struttura e testi dei privilegi di classe (Master)"
                    >
                      {isMasterStructureMode ? <Unlock className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
                      <span>{isMasterStructureMode ? 'Fine Modifica' : 'Modifica Struttura'}</span>
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span>
                    {featuresList.filter((f) => f.unlocked).length}/{featuresList.length} Ottenute
                  </span>
                </span>
                <span>⬟ Azione</span>
                <span>▲ Az. Bonus</span>
                <span>🗲 Reazione</span>
                <span>■ Uso Limitato</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowAddFeatureBar((v) => !v);
                    setAddFeatureQuery('');
                  }}
                  className="h-7 px-2 text-xs gap-1 border-emerald-500/40 bg-emerald-950/30 text-emerald-200 hover:bg-emerald-900/50"
                >
                  <Plus className="h-3.5 w-3.5" /> Abilità / Privilegio
                </Button>
                {isMasterStructureMode && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      updateFeaturesList([
                        ...featuresList,
                        {
                          id: `custom-feat-${Date.now()}`,
                          level: 1,
                          column: 1,
                          title: 'Liv. 1 Nuovo Privilegio',
                          badge: '',
                          description: 'Descrivi effetto e regole del privilegio...',
                          unlocked: false,
                          hasUses: false,
                          usesTotal: 1,
                          usesCurrent: 1,
                          hasMaxCount: false,
                          maxCount: 2,
                          maxCountLabel: 'Max',
                          hasField: false,
                          fieldLabel: '',
                          fieldValue: '',
                          fieldPlaceholder: 'Note o scelta...',
                        },
                      ]);
                    }}
                    className="h-7 px-2 text-xs gap-1 border-amber-500/40 text-amber-200 hover:bg-amber-950/40"
                  >
                    <Plus className="h-3.5 w-3.5" /> Aggiungi Privilegio
                  </Button>
                )}
              </div>
            </div>

            {showAddFeatureBar && (
              <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-950/20 p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
                <CompendiumAutocompleteInput
                  autoFocus
                  value={addFeatureQuery}
                  onValueChange={setAddFeatureQuery}
                  placeholder="Cerca abilità o privilegio (es. Ira, Attacco Furtivo, Azione Astuta, Nemico Prescelto)..."
                  className={cn(inputClass, 'font-semibold')}
                  getSuggestions={(q) =>
                    searchSkillOrRuleSuggestions(q, compendia?.skills || [], manualRules, 10).map(
                      (res, sIdx) => {
                        if (res.kind === 'skill') {
                          return {
                            id: `sk_${res.item.id || res.item.name}_${sIdx}`,
                            title: res.item.name,
                            subtitle: res.item.ability
                              ? `${res.item.ability} • ${(res.item.description || '').slice(0, 75)}`
                              : (res.item.description || '').slice(0, 80),
                            badge: 'Abilità',
                            badgeVariant: 'emerald' as const,
                            data: res,
                          };
                        }
                        return {
                          id: `rule_${res.item.id || res.item.title}_${sIdx}`,
                          title: res.item.title,
                          subtitle: (res.item.chapter || res.item.content || '').slice(0, 80),
                          badge: 'Manuale',
                          badgeVariant: 'sky' as const,
                          data: res,
                        };
                      }
                    )
                  }
                  onSelectSuggestion={(sug) => {
                    const entry = sug.data;
                    const newFeat: SheetFeatureItem =
                      entry.kind === 'skill'
                        ? {
                            id: `custom-feat-${Date.now()}`,
                            level: level || 1,
                            column: 1,
                            title: entry.item.name,
                            badge: entry.item.ability || 'Abilità',
                            description: entry.item.description || '',
                            unlocked: true,
                          }
                        : {
                            id: `custom-feat-${Date.now()}`,
                            level: level || 1,
                            column: 1,
                            title: entry.item.title,
                            badge: entry.item.chapter || 'Privilegio',
                            description: entry.item.content || '',
                            manualRuleId: entry.item.id,
                            manualRuleTitle: entry.item.title,
                            unlocked: true,
                          };
                    updateFeaturesList([...featuresList, newFeat]);
                    setAddFeatureQuery('');
                    setShowAddFeatureBar(false);
                    toast({
                      title: `Aggiunto: ${newFeat.title}`,
                      description: 'Descrizione e dettagli compilati automaticamente dal database.',
                    });
                  }}
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!addFeatureQuery.trim()}
                    onClick={() => {
                      const title = addFeatureQuery.trim();
                      if (!title) return;
                      updateFeaturesList([
                        ...featuresList,
                        {
                          id: `custom-feat-${Date.now()}`,
                          level: level || 1,
                          column: 1,
                          title,
                          badge: 'Personalizzato',
                          description: '',
                          unlocked: true,
                        },
                      ]);
                      setAddFeatureQuery('');
                      setShowAddFeatureBar(false);
                    }}
                    className="h-8 px-2.5 text-xs"
                  >
                    Aggiungi manuale
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setShowAddFeatureBar(false);
                      setAddFeatureQuery('');
                    }}
                    className="h-8 px-2 text-xs"
                  >
                    Chiudi
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch text-xs leading-relaxed">
              {[...featuresList]
                .sort((a, b) => inferFeatureLevel(a) - inferFeatureLevel(b))
                .map((feat) => {
                  const featIndex = featuresList.findIndex((x) => x.id === feat.id);
                  const patchFeature = (patch: Partial<SheetFeatureItem>) => {
                    if (featIndex < 0) return;
                    const next = [...featuresList];
                    next[featIndex] = { ...next[featIndex], ...patch };
                    updateFeaturesList(next);
                  };

                  return (
                    <div
                      key={feat.id}
                      className={cn(
                        subPanelClass,
                        'min-w-0 h-full flex flex-col justify-between gap-2.5 transition-all',
                        feat.unlocked
                          ? 'border-emerald-500/75 bg-emerald-950/25 shadow-[0_0_12px_rgba(16,185,129,0.14)] ring-1 ring-emerald-500/30'
                          : ''
                      )}
                    >
                      {isMasterStructureMode ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center gap-1 shrink-0" title="Livello di sblocco">
                              <span className="text-[10px] font-bold text-muted-foreground">Liv.</span>
                              <SheetNumberInput
                                min={1}
                                max={20}
                                fallbackValue={1}
                                value={inferFeatureLevel(feat)}
                                onCommit={(val) => patchFeature({ level: val })}
                                className="w-11 h-7 rounded border border-border bg-background px-1 text-center font-mono text-[11px] font-bold text-foreground"
                              />
                            </div>
                            <CompendiumAutocompleteInput
                              value={feat.title}
                              onValueChange={(val) => patchFeature({ title: val })}
                              wrapperClassName="flex-1 min-w-0"
                              className={cn(inputClass, 'font-bold w-full')}
                              placeholder="Titolo privilegio o abilità..."
                              getSuggestions={(q) =>
                                searchSkillOrRuleSuggestions(q, compendia?.skills || [], manualRules, 8).map(
                                  (res, sIdx) => ({
                                    id: `${res.kind}_${res.kind === 'skill' ? res.item.name : res.item.title}_${sIdx}`,
                                    title: res.kind === 'skill' ? res.item.name : res.item.title,
                                    subtitle:
                                      res.kind === 'skill'
                                        ? res.item.ability || (res.item.description || '').slice(0, 70)
                                        : (res.item.chapter || res.item.content || '').slice(0, 70),
                                    badge: res.kind === 'skill' ? 'Abilità' : 'Manuale',
                                    badgeVariant: res.kind === 'skill' ? 'emerald' : 'sky',
                                    data: res,
                                  })
                                )
                              }
                              onSelectSuggestion={(sug) => {
                                const entry = sug.data;
                                if (entry.kind === 'skill') {
                                  patchFeature({
                                    title: entry.item.name,
                                    badge: entry.item.ability || feat.badge || 'Abilità',
                                    description: entry.item.description || feat.description,
                                  });
                                } else {
                                  patchFeature({
                                    title: entry.item.title,
                                    badge: entry.item.chapter || feat.badge || 'Privilegio',
                                    description: entry.item.content || feat.description,
                                    manualRuleId: entry.item.id,
                                    manualRuleTitle: entry.item.title,
                                  });
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                updateFeaturesList(featuresList.filter((x) => x.id !== feat.id));
                              }}
                              className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer shrink-0"
                              title="Elimina privilegio"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              value={feat.badge || ''}
                              onChange={(e) => patchFeature({ badge: e.target.value })}
                              className={cn(inputClass, 'text-[10px]')}
                              placeholder="Etichetta (es. Passivo, Azione)..."
                            />
                            <input
                              value={feat.manualRuleTitle || ''}
                              onChange={(e) => patchFeature({ manualRuleTitle: e.target.value })}
                              className={cn(inputClass, 'text-[10px]')}
                              placeholder="Voce Manuale collegata..."
                            />
                          </div>

                          <AutoResizeTextarea
                            minRows={2}
                            value={feat.description}
                            onChange={(e) => patchFeature({ description: e.target.value })}
                            className="w-full min-h-[54px] bg-background/70 border border-border/80 rounded-md px-2 py-1 text-[11px] text-foreground focus:outline-none focus:border-primary/70"
                            placeholder="Descrizione precompilata visibile al PG..."
                          />

                          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-border/40 text-[10px]">
                            <label className="flex items-center gap-1 cursor-pointer text-emerald-300">
                              <input
                                type="checkbox"
                                checked={Boolean(feat.unlocked)}
                                onChange={(e) => patchFeature({ unlocked: e.target.checked })}
                                className="accent-emerald-500"
                              />
                              <span>Ottenuta (Liv. raggiunto)</span>
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(feat.hasUses)}
                                onChange={(e) =>
                                  patchFeature({
                                    hasUses: e.target.checked,
                                    usesTotal: feat.usesTotal ?? 2,
                                    usesCurrent: feat.usesCurrent ?? 2,
                                  })
                                }
                                className="accent-amber-500"
                              />
                              <span>Contatore Usi</span>
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(feat.hasMaxCount)}
                                onChange={(e) =>
                                  patchFeature({
                                    hasMaxCount: e.target.checked,
                                    maxCount: feat.maxCount ?? 2,
                                    maxCountLabel: feat.maxCountLabel || 'Max',
                                  })
                                }
                                className="accent-amber-500"
                              />
                              <span>Numero Max</span>
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(feat.hasField)}
                                onChange={(e) => patchFeature({ hasField: e.target.checked })}
                                className="accent-amber-500"
                              />
                              <span>Campo appunti PG</span>
                            </label>
                          </div>

                          {feat.hasUses && (
                            <div className="flex items-center gap-2 text-[11px] bg-card/60 p-1.5 rounded border border-border/50">
                              <span>Tot Usi:</span>
                              <SheetNumberInput
                                min={0}
                                fallbackValue={0}
                                value={feat.usesTotal ?? 1}
                                onCommit={(val) => patchFeature({ usesTotal: val })}
                                className="w-12 text-center font-mono font-bold bg-background border border-border rounded h-6 text-xs"
                              />
                            </div>
                          )}

                          {feat.hasMaxCount && (
                            <div className="flex items-center gap-2 text-[11px] bg-card/60 p-1.5 rounded border border-border/50">
                              <input
                                value={feat.maxCountLabel || 'Max'}
                                onChange={(e) => patchFeature({ maxCountLabel: e.target.value })}
                                className={cn(inputClass, 'text-[10px] flex-1')}
                                placeholder="Etichetta Max..."
                              />
                              <SheetNumberInput
                                min={0}
                                fallbackValue={0}
                                value={feat.maxCount ?? 2}
                                onCommit={(val) => patchFeature({ maxCount: val })}
                                className="w-12 text-center font-mono font-bold bg-background border border-border rounded h-6 text-xs"
                              />
                            </div>
                          )}

                          {feat.hasField && (
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                value={feat.fieldLabel || ''}
                                onChange={(e) => patchFeature({ fieldLabel: e.target.value })}
                                className={cn(inputClass, 'text-[10px]')}
                                placeholder="Label campo 1 (opz.)"
                              />
                              <input
                                value={feat.secondaryFieldLabel || ''}
                                onChange={(e) =>
                                  patchFeature({ secondaryFieldLabel: e.target.value })
                                }
                                className={cn(inputClass, 'text-[10px]')}
                                placeholder="Label campo 2 (opz.)"
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="h-full flex flex-col justify-between gap-2">
                          <div className="space-y-1.5">
                            <div
                              className={cn(
                                'font-bold border-b pb-1 flex justify-between items-center gap-2',
                                feat.unlocked ? 'border-emerald-500/40' : 'border-border/50'
                              )}
                            >
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => patchFeature({ unlocked: !feat.unlocked })}
                                  aria-pressed={Boolean(feat.unlocked)}
                                  title={
                                    feat.unlocked
                                      ? 'Livello raggiunto e abilità ottenuta (clicca per rimuovere)'
                                      : 'Flagga per evidenziare livello raggiunto e abilità ottenuta'
                                  }
                                  className={cn(
                                    'h-4 w-4 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-all',
                                    feat.unlocked
                                      ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow-sm'
                                      : 'bg-background/80 border-border hover:border-emerald-400/70 text-transparent'
                                  )}
                                >
                                  <Check className="h-3 w-3 stroke-[3]" />
                                </button>
                                <span
                                  className={cn(
                                    'font-headline font-bold text-xs leading-tight transition-colors',
                                    feat.unlocked ? 'text-emerald-200' : 'text-foreground'
                                  )}
                                >
                                  {feat.title}
                                </span>
                                <SheetInfoTrigger
                                  size="xs"
                                  title={`Regola: ${feat.title}`}
                                  onClick={() =>
                                    setHelpTarget({
                                      kind: 'manual',
                                      ruleId: feat.manualRuleId,
                                      ruleTitle: feat.manualRuleTitle || feat.title,
                                      fallbackTitle: feat.title,
                                      fallbackContent: feat.description,
                                      defaultChapter: `Classi & Privilegi: ${data.header.className || 'Personaggio'}`,
                                    })
                                  }
                                />
                              </div>
                              {feat.badge && (
                                <span className="text-[10px] text-primary font-semibold shrink-0">
                                  {feat.badge}
                                </span>
                              )}
                            </div>

                            {feat.description && (
                              <p
                                className={cn(
                                  'text-[11px] leading-snug whitespace-pre-line',
                                  feat.unlocked ? 'text-emerald-100/85' : 'text-muted-foreground'
                                )}
                              >
                                {feat.description}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5 pt-1">
                            {feat.hasMaxCount && (
                              <div className="flex items-center justify-between gap-2 bg-card/60 px-2 py-1 border border-border/60 rounded-md">
                                <span className="font-semibold text-[11px] uppercase tracking-wide text-muted-foreground">
                                  {feat.maxCountLabel || 'Max'}:
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchFeature({
                                        maxCount: Math.max(0, (feat.maxCount ?? 2) - 1),
                                      })
                                    }
                                    className="h-6 w-6 rounded bg-background/80 border border-border hover:bg-muted text-foreground flex items-center justify-center cursor-pointer"
                                    title="Diminuisci"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <SheetNumberInput
                                    min={0}
                                    fallbackValue={0}
                                    value={feat.maxCount ?? 2}
                                    onCommit={(val) => patchFeature({ maxCount: val })}
                                    className="w-11 text-center font-bold font-mono bg-background border border-border rounded h-6 text-xs text-primary"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchFeature({
                                        maxCount: (feat.maxCount ?? 2) + 1,
                                      })
                                    }
                                    className="h-6 w-6 rounded bg-background/80 border border-border hover:bg-muted text-foreground flex items-center justify-center cursor-pointer"
                                    title="Aumenta"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {feat.hasUses && (
                              <div className="flex items-center justify-between gap-2 bg-card/60 p-1.5 border border-border/60 rounded-md">
                                <span className="font-semibold text-[11px] text-muted-foreground">
                                  Usi:
                                </span>
                                <div className="flex items-center gap-2.5">
                                  <div className="flex items-center gap-1">
                                    <span className="text-[11px]">Tot:</span>
                                    <SheetNumberInput
                                      min={0}
                                      fallbackValue={0}
                                      value={feat.usesTotal ?? 1}
                                      onCommit={(val) => patchFeature({ usesTotal: val })}
                                      className="w-10 text-center font-bold font-mono bg-background border border-border rounded h-6 text-xs text-foreground"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <span className="text-[11px]">Att:</span>
                                    <SheetNumberInput
                                      min={0}
                                      fallbackValue={0}
                                      value={feat.usesCurrent ?? 0}
                                      onCommit={(val) => patchFeature({ usesCurrent: val })}
                                      className="w-10 text-center font-bold font-mono text-rose-400 bg-background border border-border rounded h-6 text-xs"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {feat.hasField && (
                              <div className="space-y-1.5 pt-0.5">
                                <div>
                                  {feat.fieldLabel && (
                                    <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">
                                      {feat.fieldLabel}
                                    </span>
                                  )}
                                  <AutoResizeTextarea
                                    minRows={feat.description ? 2 : 3}
                                    value={feat.fieldValue || ''}
                                    onChange={(e) => patchFeature({ fieldValue: e.target.value })}
                                    className={cn(
                                      inputClass,
                                      'leading-snug py-1.5 font-sans'
                                    )}
                                    placeholder={feat.fieldPlaceholder || 'Scrivi qui i tuoi appunti...'}
                                  />
                                </div>
                                {feat.secondaryFieldLabel && (
                                  <div>
                                    <span className="text-[10px] font-semibold uppercase text-muted-foreground block mb-0.5">
                                      {feat.secondaryFieldLabel}
                                    </span>
                                    <AutoResizeTextarea
                                      minRows={1}
                                      value={feat.secondaryFieldValue || ''}
                                      onChange={(e) =>
                                        patchFeature({ secondaryFieldValue: e.target.value })
                                      }
                                      className={cn(
                                        inputClass,
                                        'leading-snug py-1.5 font-sans'
                                      )}
                                      placeholder={
                                        feat.secondaryFieldPlaceholder || 'Annota dettagli...'
                                      }
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PAGINA 2: EQUIPAGGIAMENTO */}
      {/* ========================================================================= */}
      {activeTab === 'page2' && (
        <div className="space-y-3 sm:space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* SINISTRA: MONETE + ZAINO + SINTONIE */}
            <div className="lg:col-span-5 space-y-3">
              <div className={sectionCardClass}>
                <span className="font-headline font-bold text-xs uppercase block text-center border-b border-border/70 pb-1.5 mb-2.5 text-primary">
                  Soldi & Tesoro
                </span>
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {[
                    { key: 'cp', label: 'MR' },
                    { key: 'sp', label: 'MA' },
                    { key: 'ep', label: 'ME' },
                    { key: 'gp', label: 'MO' },
                    { key: 'pp', label: 'MP' },
                  ].map(({ key, label }) => (
                    <div key={key} className={cn(subPanelClass, 'p-1.5')}>
                      <span className="block font-bold text-[10px] text-muted-foreground">{label}</span>
                      <SheetNumberInput
                        min={0}
                        fallbackValue={0}
                        value={(data.treasure as any)[key]}
                        onCommit={(val) => updateField(`treasure.${key}`, val)}
                        className="w-full text-center font-bold font-mono tabular-nums text-sm bg-transparent border-0 focus:outline-none p-0 text-foreground mt-0.5"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* CAPACITÀ DI TRASPORTO (KG) */}
              <div className={sectionCardClass}>
                <div className="flex items-center justify-between border-b border-border/70 pb-1.5 mb-2 gap-2">
                  <div className="flex items-center gap-1.5">
                    <Scale className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span className="font-headline font-bold text-xs uppercase text-primary">
                      Capacità di Trasporto (Kg)
                    </span>
                    <SheetInfoTrigger
                      size="xs"
                      title="Regole Peso e Capacità di Trasporto"
                      onClick={() =>
                        setHelpTarget({
                          kind: 'manual',
                          ruleId: 'sheet-equip-carrying-capacity',
                          ruleTitle: 'Capacità di Trasporto e Peso (Kg)',
                        })
                      }
                    />
                  </div>
                  <span
                    className={cn(
                      'font-mono font-bold text-xs px-2 py-0.5 rounded border',
                      weightBreakdown.isOverloaded
                        ? 'border-rose-500/60 bg-rose-950/50 text-rose-300'
                        : weightBreakdown.isHeavilyEncumbered
                          ? 'border-amber-500/50 bg-amber-950/40 text-amber-300'
                          : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                    )}
                  >
                    {formatWeightKg(weightBreakdown.totalKg)} / {formatWeightKg(weightBreakdown.capacityKg)}
                  </span>
                </div>

                {/* Barra progresso carico */}
                <div className="w-full h-2 rounded-full bg-background/80 border border-border/60 overflow-hidden mb-2">
                  <div
                    className={cn(
                      'h-full transition-all duration-300',
                      weightBreakdown.isOverloaded
                        ? 'bg-rose-500'
                        : weightBreakdown.isHeavilyEncumbered
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    )}
                    style={{ width: `${Math.min(100, Math.round(weightBreakdown.ratio * 100))}%` }}
                  />
                </div>

                {weightBreakdown.isOverloaded && (
                  <div className="mb-2 rounded-md border border-rose-500/50 bg-rose-950/40 px-2.5 py-1.5 text-[11px] text-rose-200 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                    <span>
                      <strong>Sovraccarico!</strong> Superi la capacità massima (Forza × 7,5 kg): la Velocità scende a 1,5 m.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] mb-2">
                  <div className={cn(subPanelClass, 'p-1.5 text-center')}>
                    <span className="text-muted-foreground block">Armi</span>
                    <span className="font-mono font-bold text-foreground">{formatWeightKg(weightBreakdown.categories.weaponsKg)}</span>
                  </div>
                  <div className={cn(subPanelClass, 'p-1.5 text-center')}>
                    <span className="text-muted-foreground block">Faretre</span>
                    <span className="font-mono font-bold text-foreground">{formatWeightKg(weightBreakdown.categories.quiversKg)}</span>
                  </div>
                  <div className={cn(subPanelClass, 'p-1.5 text-center')}>
                    <span className="text-muted-foreground block">Armatura</span>
                    <span className="font-mono font-bold text-foreground">{formatWeightKg(weightBreakdown.categories.armorKg)}</span>
                  </div>
                  <div className={cn(subPanelClass, 'p-1.5 text-center')}>
                    <span className="text-muted-foreground block">Indossato</span>
                    <span className="font-mono font-bold text-foreground">{formatWeightKg(weightBreakdown.categories.wornKg)}</span>
                  </div>
                  <div className={cn(subPanelClass, 'p-1.5 text-center')}>
                    <span className="text-muted-foreground block">Zaino</span>
                    <span className="font-mono font-bold text-foreground">{formatWeightKg(weightBreakdown.categories.backpackKg)}</span>
                  </div>
                  <div className={cn(subPanelClass, 'p-1.5 text-center')}>
                    <span className="text-muted-foreground block">Consumabili</span>
                    <span className="font-mono font-bold text-foreground">{formatWeightKg(weightBreakdown.categories.consumablesKg)}</span>
                  </div>
                  <div className={cn(subPanelClass, 'p-1.5 text-center col-span-2 sm:col-span-2')}>
                    <span className="text-muted-foreground block">Monete ({weightBreakdown.totalCoinsCount})</span>
                    <span className="font-mono font-bold text-foreground">{formatWeightKg(weightBreakdown.categories.coinsKg)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/50 text-[10px] text-muted-foreground">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={data.includeCoinsInWeight !== false}
                      onChange={(e) => updateField('includeCoinsInWeight', e.target.checked)}
                      className="h-3.5 w-3.5 accent-amber-500 rounded"
                    />
                    <span>Peso monete (100 = 1 kg)</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <span>Bonus (+Kg):</span>
                    <SheetNumberInput
                      min={-500}
                      fallbackValue={0}
                      value={data.carryingCapacityBonusKg ?? 0}
                      onCommit={(val) => updateField('carryingCapacityBonusKg', val)}
                      className="w-12 text-center font-mono font-bold bg-background/80 border border-border rounded h-6 text-[11px] text-foreground"
                      title="Bonus extra capacità (es. Borsa Conservante o Forza Possente)"
                    />
                  </div>
                </div>
              </div>

              {/* ZAINO */}
              <div className={cn(sectionCardClass, 'flex flex-col min-h-[340px]')}>
                <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-2 mb-2.5 gap-2">
                  <span className="font-headline font-bold text-xs uppercase text-primary">
                    Zaino in Scheda
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openPicker({ target: 'backpack' })}
                      className="h-7 px-2 text-xs gap-1 border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/50"
                      title="Seleziona un oggetto dallo Zaino del PG"
                    >
                      <Package className="h-3 w-3" /> Dallo Zaino
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        updateField('backpack', [
                          ...data.backpack,
                          { id: String(Date.now()), name: '', quantity: 1 },
                        ]);
                      }}
                      className="h-7 px-2 text-xs gap-1"
                    >
                      <Plus className="h-3 w-3" /> Aggiungi
                    </Button>
                  </div>
                </div>

                <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[420px] pr-0.5">
                  {data.backpack.map((item, idx) => {
                    const qtyVal = Number(item.quantity ?? 0);
                    return (
                      <div key={item.id || idx} className="flex items-center gap-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            const nextQty = Math.max(0, qtyVal - 1);
                            const list = [...data.backpack];
                            list[idx] = { ...list[idx], quantity: nextQty };
                            updateField('backpack', list);
                            scheduleSheetToZainoSync(
                              `bp_${item.id || idx}`,
                              item.backpackItemId,
                              item.name,
                              { quantity: nextQty },
                              true
                            );
                          }}
                          className="h-7 w-6 rounded bg-background/80 border border-border hover:bg-muted text-foreground flex items-center justify-center shrink-0 cursor-pointer"
                          title="Scala 1"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <SheetNumberInput
                          min={0}
                          fallbackValue={0}
                          value={qtyVal}
                          onCommit={(nextQty) => {
                            const list = [...data.backpack];
                            list[idx] = { ...list[idx], quantity: nextQty };
                            updateField('backpack', list);
                            scheduleSheetToZainoSync(
                              `bp_${item.id || idx}`,
                              item.backpackItemId,
                              item.name,
                              { quantity: nextQty },
                              false
                            );
                          }}
                          className="w-11 text-center bg-background/80 border border-border rounded h-7 text-xs font-bold font-mono text-foreground shrink-0"
                          placeholder="Qtà"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const nextQty = qtyVal + 1;
                            const list = [...data.backpack];
                            list[idx] = { ...list[idx], quantity: nextQty };
                            updateField('backpack', list);
                            scheduleSheetToZainoSync(
                              `bp_${item.id || idx}`,
                              item.backpackItemId,
                              item.name,
                              { quantity: nextQty },
                              true
                            );
                          }}
                          className="h-7 w-6 rounded bg-background/80 border border-border hover:bg-muted text-foreground flex items-center justify-center shrink-0 cursor-pointer"
                          title="Aggiungi 1"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <SheetInfoTrigger
                          size="xs"
                          title={`Dettagli oggetto: ${item.name || 'Oggetto'}`}
                          onClick={() =>
                            setHelpTarget({
                              kind: 'item',
                              itemName: item.name || 'Oggetto',
                              preferredSection: 'oggetti',
                            })
                          }
                        />
                        <CompendiumAutocompleteInput
                          value={item.name}
                          onValueChange={(val) => {
                            const list = [...data.backpack];
                            list[idx] = { ...list[idx], name: val };
                            updateField('backpack', list);
                          }}
                          wrapperClassName="flex-1 min-w-0"
                          className={cn(inputClass, 'w-full h-7')}
                          placeholder="Oggetto nello zaino..."
                          getSuggestions={(q) =>
                            searchItemSuggestions(q, compendiumCatalog, 'all', 8).map((m, sIdx) => {
                              const it: any = m.item;
                              return {
                                id: `bp_${m.kind}_${it.name}_${sIdx}`,
                                title: it.name,
                                subtitle: [it.type || '', it.weight || '', it.cost || ''].filter(Boolean).join(' • '),
                                badge:
                                  m.kind === 'weapon' || m.kind === 'magicWeapon'
                                    ? 'Arma'
                                    : m.kind === 'armor' || m.kind === 'magicArmor'
                                      ? 'Armatura'
                                      : 'Oggetto',
                                badgeVariant:
                                  m.kind === 'weapon' || m.kind === 'magicWeapon'
                                    ? 'amber'
                                    : m.kind === 'armor' || m.kind === 'magicArmor'
                                      ? 'sky'
                                      : 'emerald',
                                data: m,
                              };
                            })
                          }
                          onSelectSuggestion={(sug) => {
                            const it: any = sug.data.item;
                            const list = [...data.backpack];
                            list[idx] = {
                              ...list[idx],
                              name: String(it.name || '').trim(),
                              weight: String(it.weight || '').trim() || list[idx].weight || '',
                            };
                            updateField('backpack', list);
                          }}
                        />
                        <input
                          value={item.weight ?? ''}
                          onChange={(e) => {
                            const list = [...data.backpack];
                            list[idx] = { ...list[idx], weight: e.target.value };
                            updateField('backpack', list);
                          }}
                          className={cn(
                            inputClass,
                            'w-14 text-center font-mono h-7 shrink-0',
                            !item.weight && resolveItemWeightKg(item.name, item.weight, compendiumCatalog) > 0 && 'placeholder:text-emerald-300/80'
                          )}
                          placeholder={(() => {
                            const kg = resolveItemWeightKg(item.name, item.weight, compendiumCatalog);
                            return kg > 0 ? formatWeightKg(kg, false) : 'Kg';
                          })()}
                          title="Peso unitario in Kg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateField(
                              'backpack',
                              data.backpack.filter((_, i) => i !== idx)
                            );
                          }}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer p-1 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Sintonie */}
                <div className="border-t border-border/60 pt-2.5 mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-muted-foreground">
                      Sintonie Attive (Max 3)
                    </span>
                    <SheetInfoTrigger
                      size="xs"
                      title="Regole Sintonia Oggetti Magici"
                      onClick={() =>
                        setHelpTarget({
                          kind: 'manual',
                          ruleId: 'sheet-equip-attunement',
                          ruleTitle: 'Sintonie e Oggetti Magici',
                        })
                      }
                    />
                  </div>
                  <div className="flex gap-2.5 pr-1">
                    {[0, 1, 2].map((idx) => {
                      const isAttuned = Boolean(
                        data.attunements && data.attunements[idx as 0 | 1 | 2]
                      );
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            const list: [boolean, boolean, boolean] = data.attunements
                              ? [...data.attunements]
                              : [false, false, false];
                            list[idx as 0 | 1 | 2] = !list[idx as 0 | 1 | 2];
                            updateField('attunements', list);
                          }}
                          className={cn(
                            'h-4 w-4 rotate-45 border-2 transition-all cursor-pointer',
                            isAttuned
                              ? 'bg-primary border-primary shadow-sm'
                              : 'bg-background border-border hover:border-primary/60'
                          )}
                          title="Slot sintonia"
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* DESTRA: INDOSSATO + ARMATURA + CONSUMABILI */}
            <div className="lg:col-span-7 space-y-3">
              <div className={sectionCardClass}>
                <span className="font-headline font-bold text-xs uppercase block border-b border-border/70 pb-1.5 mb-2.5 text-primary">
                  Equipaggiamento Indossato
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {[
                    { key: 'face', label: 'Viso' },
                    { key: 'head', label: 'Testa' },
                    { key: 'neck', label: 'Collo' },
                    { key: 'back', label: 'Schiena' },
                    { key: 'body', label: 'Corpo' },
                    { key: 'torso', label: 'Torso' },
                    { key: 'arms', label: 'Braccia' },
                    { key: 'hands', label: 'Mani' },
                    { key: 'ring1', label: 'Anello (S)' },
                    { key: 'ring2', label: 'Anello (D)' },
                    { key: 'feet', label: 'Piedi' },
                  ].map(({ key, label }) => {
                    const fallbackKey =
                      key === 'ring1' ? 'ringLeft' : key === 'ring2' ? 'ringRight' : key;
                    const val = (data.wornEquipment as any)[key] ||
                      (data.wornEquipment as any)[fallbackKey] || {
                        name: '',
                        desc: '',
                        description: '',
                      };
                    const descText = val.desc ?? val.description ?? '';
                    return (
                      <div
                        key={key}
                        className={cn(subPanelClass, 'space-y-1 p-2')}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[10px] font-bold text-primary/90 uppercase truncate">
                              {label}
                            </span>
                            {val.name && (
                              <SheetInfoTrigger
                                size="xs"
                                title={`Dettagli ${val.name}`}
                                onClick={() =>
                                  setHelpTarget({
                                    kind: 'item',
                                    itemName: val.name,
                                    preferredSection: 'oggetti',
                                    fallbackNotes: descText,
                                  })
                                }
                              />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              openPicker({ target: 'worn', wornKey: key, wornLabel: label })
                            }
                            className="h-6 px-1.5 rounded bg-amber-950/40 border border-amber-500/40 text-amber-200 flex items-center gap-1 text-[10px] shrink-0 cursor-pointer hover:bg-amber-900/50"
                            title={`Scegli ${label} dallo Zaino`}
                          >
                            <Package className="h-3 w-3" />
                            <span>Zaino</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-12 gap-1.5">
                          <CompendiumAutocompleteInput
                            value={val.name || ''}
                            onValueChange={(nextName) =>
                              updateField(`wornEquipment.${key}`, {
                                ...val,
                                name: nextName,
                                desc: descText,
                                description: descText,
                              })
                            }
                            wrapperClassName="col-span-5"
                            className={cn(inputClass, 'w-full font-semibold')}
                            placeholder="Nome..."
                            getSuggestions={(q) =>
                              searchItemSuggestions(q, compendiumCatalog, 'worn', 8).map((m, sIdx) => {
                                const it: any = m.item;
                                return {
                                  id: `worn_${key}_${m.kind}_${it.name}_${sIdx}`,
                                  title: it.name,
                                  subtitle: [it.type || '', it.weight || '', it.rarity || ''].filter(Boolean).join(' • '),
                                  badge:
                                    m.kind === 'armor' || m.kind === 'magicArmor'
                                      ? 'Armatura'
                                      : 'Oggetto',
                                  badgeVariant:
                                    m.kind === 'armor' || m.kind === 'magicArmor' ? 'sky' : 'purple',
                                  data: m,
                                };
                              })
                            }
                            onSelectSuggestion={(sug) => {
                              const formatted = formatItemForWorn(sug.data);
                              updateField(`wornEquipment.${key}`, {
                                ...val,
                                name: formatted.name,
                                desc: formatted.desc || descText,
                                description: formatted.desc || descText,
                                weight: formatted.weight || val.weight || '',
                              });
                            }}
                          />
                          <input
                            value={descText}
                            onChange={(e) =>
                              updateField(`wornEquipment.${key}`, {
                                ...val,
                                desc: e.target.value,
                                description: e.target.value,
                              })
                            }
                            className={cn(inputClass, 'col-span-5')}
                            placeholder="Effetto / Note..."
                          />
                          <input
                            value={val.weight || ''}
                            onChange={(e) =>
                              updateField(`wornEquipment.${key}`, {
                                ...val,
                                weight: e.target.value,
                              })
                            }
                            className={cn(
                              inputClass,
                              'col-span-2 text-center font-mono px-1',
                              !val.weight && resolveItemWeightKg(val.name, val.weight, compendiumCatalog) > 0 && 'placeholder:text-emerald-300/80'
                            )}
                            placeholder={(() => {
                              const kg = resolveItemWeightKg(val.name, val.weight, compendiumCatalog);
                              return kg > 0 ? formatWeightKg(kg, false) : 'Kg';
                            })()}
                            title="Peso in Kg"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ARMATURA */}
              {(() => {
                const armorMatches = data.armorDetails?.name?.trim()
                  ? searchArmorSuggestions(data.armorDetails.name, compendiumCatalog, 1)
                  : [];
                const exactArmorMatch = armorMatches[0] || null;
                const armorPreview = exactArmorMatch
                  ? computeArmorDetailsFromMatch(exactArmorMatch, dexMod)
                  : null;
                const suggestedAc = armorPreview?.suggestedAc ?? null;
                return (
                  <div className={sectionCardClass}>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-1.5 mb-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-headline font-bold text-xs uppercase text-primary">
                          Armatura
                        </span>
                        <SheetInfoTrigger
                          size="xs"
                          title={`Dettagli armatura: ${data.armorDetails?.name || 'Armatura'}`}
                          onClick={() =>
                            setHelpTarget({
                              kind: 'item',
                              itemName: data.armorDetails?.name || 'Armatura',
                              preferredSection: 'equipaggiamento',
                              fallbackNotes: [
                                data.armorDetails?.bonus ? `Bonus CA: ${data.armorDetails.bonus}` : '',
                                data.armorDetails?.desc || '',
                              ]
                                .filter(Boolean)
                                .join('\n'),
                            })
                          }
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        {suggestedAc !== null && suggestedAc !== Number(data.armorClass) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => updateField('armorClass', suggestedAc)}
                            className="h-7 px-2 text-[11px] gap-1 border-emerald-500/45 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/50"
                            title="Aggiorna la Classe Armatura (CA) della scheda con questo valore"
                          >
                            <Shield className="h-3 w-3" /> Applica CA {suggestedAc}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openPicker({ target: 'armor' })}
                          className="h-7 px-2 text-xs gap-1 border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/50"
                        >
                          <Package className="h-3 w-3" /> Dallo Zaino
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <CompendiumAutocompleteInput
                        value={data.armorDetails?.name || ''}
                        onValueChange={(val) => updateField('armorDetails.name', val)}
                        wrapperClassName="sm:col-span-4"
                        className={cn(inputClass, 'w-full font-semibold')}
                        placeholder="Nome Armatura (es. Cuoio Borchiato)..."
                        getSuggestions={(q) =>
                          searchArmorSuggestions(q, compendiumCatalog, 8).map((m, sIdx) => {
                            const it: any = m.item;
                            return {
                              id: `arm_${m.kind}_${it.name}_${sIdx}`,
                              title: it.name,
                              subtitle: [it.armorClass || '', it.type || '', it.weight || ''].filter(Boolean).join(' • '),
                              badge: m.kind === 'armor' ? 'Base' : 'Magica',
                              badgeVariant: m.kind === 'armor' ? 'sky' : 'purple',
                              data: m,
                            };
                          })
                        }
                        onSelectSuggestion={(sug) => {
                          const filled = computeArmorDetailsFromMatch(sug.data, dexMod);
                          setIsDirty(true);
                          setData((prev) => ({
                            ...prev,
                            armorDetails: {
                              ...(prev.armorDetails || { name: '', bonus: '', desc: '' }),
                              name: filled.name,
                              bonus: filled.bonus,
                              desc: filled.desc,
                              weight: filled.weight,
                            },
                          }));
                          toast({
                            title: `Armatura compilata: ${filled.name}`,
                            description: [
                              filled.bonus ? `CA: ${filled.bonus}` : null,
                              filled.weight ? `Peso: ${filled.weight}` : null,
                            ]
                              .filter(Boolean)
                              .join(' • '),
                          });
                        }}
                      />
                      <input
                        value={data.armorDetails?.bonus || ''}
                        onChange={(e) => updateField('armorDetails.bonus', e.target.value)}
                        className={cn(inputClass, 'sm:col-span-2 text-center font-bold font-mono')}
                        placeholder="+CA"
                      />
                      <input
                        value={data.armorDetails?.desc || ''}
                        onChange={(e) => updateField('armorDetails.desc', e.target.value)}
                        className={cn(inputClass, 'sm:col-span-4')}
                        placeholder="Proprietà..."
                      />
                      <div className="sm:col-span-2 relative">
                        <Scale className="h-3 w-3 text-muted-foreground absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          value={data.armorDetails?.weight || ''}
                          onChange={(e) => updateField('armorDetails.weight', e.target.value)}
                          className={cn(
                            inputClass,
                            'pl-5 text-center font-mono',
                            !data.armorDetails?.weight && resolveItemWeightKg(data.armorDetails?.name, data.armorDetails?.weight, compendiumCatalog) > 0 && 'placeholder:text-emerald-300/80'
                          )}
                          placeholder={(() => {
                            const kg = resolveItemWeightKg(
                              data.armorDetails?.name,
                              data.armorDetails?.weight,
                              compendiumCatalog
                            );
                            return kg > 0 ? formatWeightKg(kg) : 'Kg';
                          })()}
                          title="Peso armatura in Kg"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* ARMI */}
              <div className={sectionCardClass}>
                <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-1.5 mb-2.5 gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-headline font-bold text-xs uppercase text-primary flex items-center gap-1">
                      <Swords className="h-3.5 w-3.5" /> Armi
                    </span>
                    <span className="text-[10px] text-muted-foreground hidden sm:inline">
                      • Compila automaticamente da Armeria
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openPicker({ target: 'weapon' })}
                      className="h-7 px-2 text-xs gap-1 border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/50"
                    >
                      <Package className="h-3 w-3" /> Dallo Zaino
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        updateField('weapons', [
                          ...(data.weapons || []),
                          {
                            id: String(Date.now()),
                            name: '',
                            bonus: '+',
                            properties: '',
                            description: '',
                            mastery: '',
                            weight: '',
                          },
                        ]);
                      }}
                      className="h-7 px-2 text-xs gap-1"
                    >
                      <Plus className="h-3 w-3" /> Arma
                    </Button>
                  </div>
                </div>

                {(data.weapons || []).length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic py-2 text-center">
                    Nessuna arma inserita. Premi &ldquo;+ Arma&rdquo; o &ldquo;Dallo Zaino&rdquo; per aggiungerne una.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(data.weapons || []).map((wp, idx) => {
                      const dbMatch = wp.name?.trim()
                        ? findBestWeaponOrItemMatch(wp.name, compendiumCatalog)
                        : null;
                      const isWeaponMatch =
                        dbMatch &&
                        (dbMatch.kind === 'weapon' ||
                          dbMatch.kind === 'magicWeapon' ||
                          (dbMatch.kind === 'item' &&
                            ((dbMatch.item as MagicItem).type || '').toLowerCase().includes('arma')));
                      const effectiveMatch = isWeaponMatch ? dbMatch : null;
                      const resolvedDbMastery = effectiveMatch
                        ? normalizeWeaponMastery((effectiveMatch.item as any).mastery)
                        : '';
                      const displayMastery = normalizeWeaponMastery(wp.mastery) || resolvedDbMastery;
                      const masteryInfo = getWeaponMasteryInfo(displayMastery);
                      const resolvedKg = resolveItemWeightKg(wp.name, wp.weight, compendiumCatalog);

                      return (
                        <div
                          key={wp.id || idx}
                          className={cn(
                            subPanelClass,
                            'p-2 space-y-1.5 transition-colors',
                            effectiveMatch ? 'border-emerald-500/35' : ''
                          )}
                        >
                          <div className="grid grid-cols-12 gap-1.5 items-center">
                            <div className="col-span-12 sm:col-span-5 flex items-center gap-1">
                              <SheetInfoTrigger
                                size="xs"
                                title={`Dettagli arma: ${wp.name || 'Arma'}`}
                                onClick={() =>
                                  setHelpTarget({
                                    kind: 'item',
                                    itemName: wp.name || 'Arma',
                                    preferredSection: 'equipaggiamento',
                                    fallbackNotes: [
                                      wp.bonus ? `Bonus: ${wp.bonus}` : '',
                                      wp.properties ? `Proprietà: ${wp.properties}` : '',
                                      masteryInfo ? `Padronanza 5e: ${masteryInfo.label} — ${masteryInfo.description}` : '',
                                      wp.weight ? `Peso: ${wp.weight}` : '',
                                      wp.description || '',
                                    ]
                                      .filter(Boolean)
                                      .join('\n'),
                                  })
                                }
                              />
                              <CompendiumAutocompleteInput
                                value={wp.name}
                                onValueChange={(val) => {
                                  const list = [...(data.weapons || [])];
                                  list[idx] = { ...list[idx], name: val };
                                  updateField('weapons', list);
                                }}
                                className={cn(inputClass, 'w-full font-semibold')}
                                placeholder="Nome arma (es. Spada Lunga, Arco Lungo)..."
                                getSuggestions={(q) =>
                                  searchWeaponSuggestions(q, compendiumCatalog, 8).map((sug, sIdx) => {
                                    const sItem: any = sug.item;
                                    const sMastery = getWeaponMasteryInfo(sItem.mastery);
                                    return {
                                      id: `wp_${sug.kind}_${sItem.name}_${sIdx}`,
                                      title: sItem.name,
                                      subtitle: [
                                        sItem.damage || '—',
                                        sMastery ? `Padronanza: ${sMastery.label}` : '',
                                        sItem.weight || '',
                                      ]
                                        .filter(Boolean)
                                        .join(' • '),
                                      badge: sug.kind === 'weapon' ? 'Base' : 'Magica',
                                      badgeVariant: sug.kind === 'weapon' ? 'emerald' : 'purple',
                                      data: sug,
                                    };
                                  })
                                }
                                onSelectSuggestion={(sug) => applyCompendiumMatchToWeapon(idx, sug.data, true)}
                              />
                            </div>

                            <div className="col-span-3 sm:col-span-2">
                              <input
                                value={wp.bonus}
                                onChange={(e) => {
                                  const list = [...(data.weapons || [])];
                                  list[idx] = { ...list[idx], bonus: e.target.value };
                                  updateField('weapons', list);
                                }}
                                className={cn(inputClass, 'text-center font-bold font-mono')}
                                placeholder="Bonus"
                                title="Bonus tiro per colpire"
                              />
                            </div>

                            <div className="col-span-5 sm:col-span-3">
                              <select
                                aria-label="Padronanza arma 5e"
                                value={displayMastery}
                                onChange={(e) => {
                                  const list = [...(data.weapons || [])];
                                  list[idx] = { ...list[idx], mastery: e.target.value };
                                  updateField('weapons', list);
                                }}
                                className="w-full h-7 rounded-md border border-emerald-500/35 bg-emerald-950/25 px-1.5 text-[11px] font-semibold text-emerald-200 focus:outline-none focus:border-emerald-400"
                                title="Padronanza 5e"
                              >
                                <option value="">Padronanza: —</option>
                                {WEAPON_MASTERY_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.label}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="col-span-4 sm:col-span-2 flex items-center gap-1">
                              <div className="relative flex-1 min-w-0">
                                <Scale className="h-3 w-3 text-muted-foreground absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  value={wp.weight ?? ''}
                                  onChange={(e) => {
                                    const list = [...(data.weapons || [])];
                                    list[idx] = { ...list[idx], weight: e.target.value };
                                    updateField('weapons', list);
                                  }}
                                  className={cn(
                                    inputClass,
                                    'pl-5 text-center font-mono',
                                    !wp.weight && resolvedKg > 0 && 'placeholder:text-emerald-300/80'
                                  )}
                                  placeholder={resolvedKg > 0 ? formatWeightKg(resolvedKg, false) : 'Kg'}
                                  title="Peso in Kg"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateField(
                                    'weapons',
                                    (data.weapons || []).filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer shrink-0"
                                title="Rimuovi arma"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            <input
                              value={wp.properties}
                              onChange={(e) => {
                                const list = [...(data.weapons || [])];
                                list[idx] = { ...list[idx], properties: e.target.value };
                                updateField('weapons', list);
                              }}
                              className={cn(inputClass, 'h-7 text-[11px]')}
                              placeholder="Proprietà (Accurata, Versatile, Gittata...)"
                            />
                            <AutoResizeTextarea
                              minRows={1}
                              value={wp.description}
                              onChange={(e) => {
                                const list = [...(data.weapons || [])];
                                list[idx] = { ...list[idx], description: e.target.value };
                                updateField('weapons', list);
                              }}
                              className={cn(inputClass, 'min-h-[28px] py-1 text-[11px] leading-snug')}
                              placeholder="Danni, costo e descrizione arma..."
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {wp.name?.trim() && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => sendWeaponToAttacks(wp)}
                                  className="h-6 px-2 text-[10px] gap-1 border-sky-500/40 bg-sky-950/30 text-sky-200 hover:bg-sky-900/50"
                                  title="Copia questa arma negli Attacchi & Armi di Pagina 1"
                                >
                                  <ArrowRight className="h-3 w-3" /> Invia ad Attacchi
                                </Button>
                                {effectiveMatch ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => applyCompendiumMatchToWeapon(idx, effectiveMatch, false)}
                                    className="h-6 px-2 text-[10px] gap-1 border-emerald-500/45 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/50"
                                  >
                                    <Wand2 className="h-3 w-3" /> Compila DB
                                  </Button>
                                ) : wp.name.trim().length >= 2 ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleOpenCreateWeaponModalFromWeapons(idx)}
                                    className="h-6 px-2 text-[10px] gap-1 border-amber-500/45 bg-amber-950/35 text-amber-200 hover:bg-amber-900/50"
                                  >
                                    <PlusCircle className="h-3 w-3" /> Aggiungi al DB
                                  </Button>
                                ) : null}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* FARETRE & MUNIZIONI */}
              <div className={sectionCardClass}>
                <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-1.5 mb-2.5 gap-2">
                  <div className="flex items-center gap-1.5">
                    <Crosshair className="h-3.5 w-3.5 text-primary" />
                    <span className="font-headline font-bold text-xs uppercase text-primary">
                      Faretre &amp; Munizioni
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      ({formatWeightKg(weightBreakdown.categories.quiversKg)})
                    </span>
                  </div>
                  {backpackQuivers.length === 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openPicker({ target: 'backpack' })}
                      className="h-7 px-2 text-[11px] gap-1 border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/50"
                    >
                      <Package className="h-3 w-3" /> Aggiungi da Zaino &amp; Casse
                    </Button>
                  )}
                </div>

                {backpackQuivers.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic py-1">
                    Nessuna faretra nello Zaino. Sposta o aggiungi una faretra in Zaino (non in cassa/bastione) per abilitarla in scheda.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {backpackQuivers.map((qv) => {
                      const stats = getQuiverStats(qv);
                      const ammoList = qv.ammo || [];
                      return (
                        <div
                          key={qv.id}
                          className={cn(
                            subPanelClass,
                            'rounded-lg border p-2.5 space-y-2',
                            stats.isOverCapacity
                              ? 'border-rose-500/60 bg-rose-950/20'
                              : qv.isMagicWeightless
                                ? 'border-amber-500/40'
                                : 'border-border/70'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveQuiverId(qv.id)}
                              className="min-w-0 flex-1 text-left cursor-pointer group"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate">
                                  {qv.name || 'Faretra'}
                                </span>
                                <span className="text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded border border-border/70 bg-background/60 text-muted-foreground">
                                  {qv.position === 'leg' ? 'Gamba' : 'Schiena'}
                                </span>
                                {qv.isMagicWeightless && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-950/35 text-amber-200"
                                    title="Peso fisso magico: il peso delle munizioni non si somma"
                                  >
                                    <Sparkles className="h-2.5 w-2.5" /> Peso fisso
                                  </span>
                                )}
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={cn(
                                  'text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1',
                                  stats.isOverCapacity
                                    ? 'border-rose-500/60 bg-rose-950/50 text-rose-200'
                                    : stats.isNearFull
                                      ? 'border-amber-500/50 bg-amber-950/40 text-amber-200'
                                      : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                                )}
                              >
                                {stats.isOverCapacity && <AlertTriangle className="h-2.5 w-2.5" />}
                                {stats.totalCount}/{stats.capacity}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setActiveQuiverId(qv.id)}
                                className="h-6 px-2 text-[10px] gap-1"
                              >
                                <Pencil className="h-2.5 w-2.5" /> Gestisci
                              </Button>
                            </div>
                          </div>

                          {ammoList.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => setActiveQuiverId(qv.id)}
                              className="w-full text-left text-[11px] text-amber-200/90 hover:text-amber-100 rounded border border-dashed border-amber-500/35 bg-amber-950/15 px-2 py-1.5 cursor-pointer inline-flex items-center gap-1"
                            >
                              <Plus className="h-3 w-3 shrink-0" />
                              <span>Vuota — tocca per inserire munizioni</span>
                            </button>
                          ) : (
                            <div className="space-y-1">
                              {ammoList.map((ammo) => (
                                <div
                                  key={ammo.id}
                                  className="flex items-center justify-between gap-2 rounded border border-border/50 bg-background/50 px-2 py-1"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setActiveQuiverId(qv.id)}
                                    className="min-w-0 flex-1 text-left truncate text-[11px] font-medium text-foreground hover:text-primary cursor-pointer"
                                  >
                                    {ammo.name}
                                  </button>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleAdjustQuiverAmmo(qv.id, ammo.id, -1)}
                                      className="h-6 w-6 rounded border border-border/70 bg-background hover:bg-muted inline-flex items-center justify-center cursor-pointer"
                                      title="Spara / -1"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <span className="w-7 text-center font-mono text-[11px] font-bold text-foreground">
                                      {ammo.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleAdjustQuiverAmmo(qv.id, ammo.id, 1)}
                                      className="h-6 w-6 rounded border border-border/70 bg-background hover:bg-muted inline-flex items-center justify-center cursor-pointer"
                                      title="Recupera / +1"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-0.5">
                            <button
                              type="button"
                              onClick={() => setActiveQuiverId(qv.id)}
                              className="hover:text-primary cursor-pointer inline-flex items-center gap-1"
                            >
                              <Plus className="h-2.5 w-2.5" /> Aggiungi frecce / munizioni
                            </button>
                            <span className="font-mono text-foreground font-semibold inline-flex items-center gap-1">
                              <Scale className="h-2.5 w-2.5 text-muted-foreground" />
                              {formatWeightKg(stats.totalKg)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* CONSUMABILI */}
              <div className={sectionCardClass}>
                <div className="flex flex-wrap items-center justify-between border-b border-border/70 pb-1.5 mb-2.5 gap-2">
                  <span className="font-headline font-bold text-xs uppercase text-primary">
                    Oggetti Consumabili & Magici
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openPicker({ target: 'consumable' })}
                      className="h-7 px-2 text-xs gap-1 border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/50"
                    >
                      <Package className="h-3 w-3" /> Dallo Zaino
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        updateField('consumables', [
                          ...data.consumables,
                          {
                            id: String(Date.now()),
                            qty: '1',
                            quantity: 1,
                            name: '',
                            desc: '',
                            charges: '',
                          },
                        ]);
                      }}
                      className="h-7 px-2 text-xs gap-1"
                    >
                      <Plus className="h-3 w-3" /> Aggiungi
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  {data.consumables.map((c, idx) => {
                    const qtyVal = Math.max(
                      0,
                      parseInt(String(c.qty ?? c.quantity ?? '0'), 10) || 0
                    );
                    return (
                      <div
                        key={c.id || idx}
                        className={cn(
                          subPanelClass,
                          'flex flex-col sm:flex-row sm:items-center gap-1.5 text-xs'
                        )}
                      >
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const nextQty = Math.max(0, qtyVal - 1);
                              const list = [...data.consumables];
                              list[idx] = {
                                ...list[idx],
                                qty: String(nextQty),
                                quantity: nextQty,
                              };
                              updateField('consumables', list);
                              scheduleSheetToZainoSync(
                                `cons_${c.id || idx}`,
                                c.backpackItemId,
                                c.name,
                                { quantity: nextQty },
                                true
                              );
                            }}
                            className="h-7 w-6 rounded bg-background/80 border border-border hover:bg-muted text-foreground flex items-center justify-center shrink-0 cursor-pointer"
                            title="Scala 1 quantità"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            value={c.qty ?? c.quantity ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const list = [...data.consumables];
                              const parsed = parseInt(raw, 10);
                              list[idx] = {
                                ...list[idx],
                                qty: raw,
                                ...(!Number.isNaN(parsed)
                                  ? { quantity: Math.max(0, parsed) }
                                  : {}),
                              };
                              updateField('consumables', list);
                              if (!Number.isNaN(parsed)) {
                                scheduleSheetToZainoSync(
                                  `cons_${c.id || idx}`,
                                  c.backpackItemId,
                                  c.name,
                                  { quantity: Math.max(0, parsed) },
                                  false
                                );
                              }
                            }}
                            className="w-10 text-center bg-background/80 border border-border rounded h-7 font-bold font-mono text-foreground"
                            placeholder="Qtà"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const nextQty = qtyVal + 1;
                              const list = [...data.consumables];
                              list[idx] = {
                                ...list[idx],
                                qty: String(nextQty),
                                quantity: nextQty,
                              };
                              updateField('consumables', list);
                              scheduleSheetToZainoSync(
                                `cons_${c.id || idx}`,
                                c.backpackItemId,
                                c.name,
                                { quantity: nextQty },
                                true
                              );
                            }}
                            className="h-7 w-6 rounded bg-background/80 border border-border hover:bg-muted text-foreground flex items-center justify-center shrink-0 cursor-pointer"
                            title="Aggiungi 1 quantità"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <div className="flex items-center gap-1">
                            <SheetInfoTrigger
                              size="xs"
                              title={`Dettagli oggetto: ${c.name || 'Oggetto'}`}
                              onClick={() =>
                                setHelpTarget({
                                  kind: 'item',
                                  itemName: c.name || 'Oggetto',
                                  preferredSection: 'oggetti',
                                  fallbackNotes: c.desc ?? c.description ?? '',
                                })
                              }
                            />
                            <CompendiumAutocompleteInput
                              value={c.name}
                              onValueChange={(val) => {
                                const list = [...data.consumables];
                                list[idx] = { ...list[idx], name: val };
                                updateField('consumables', list);
                              }}
                              className={cn(inputClass, 'w-full font-semibold h-7')}
                              placeholder="Pozione / Pergamena..."
                              getSuggestions={(q) =>
                                searchItemSuggestions(q, compendiumCatalog, 'consumable', 8).map(
                                  (m, sIdx) => {
                                    const it: any = m.item;
                                    return {
                                      id: `cons_${m.kind}_${it.name}_${sIdx}`,
                                      title: it.name,
                                      subtitle: [it.type || '', it.rarity || '', it.weight || ''].filter(Boolean).join(' • '),
                                      badge: 'Oggetto',
                                      badgeVariant: 'amber',
                                      data: m,
                                    };
                                  }
                                )
                              }
                              onSelectSuggestion={(sug) => {
                                const filled = formatItemForConsumable(sug.data);
                                const list = [...data.consumables];
                                list[idx] = {
                                  ...list[idx],
                                  name: filled.name,
                                  desc: filled.desc || list[idx].desc || '',
                                  description: filled.desc || list[idx].description || '',
                                  weight: filled.weight || list[idx].weight || '',
                                  charges: filled.charges || list[idx].charges || '',
                                };
                                updateField('consumables', list);
                              }}
                            />
                          </div>
                          <input
                            value={c.desc ?? c.description ?? ''}
                            onChange={(e) => {
                              const list = [...data.consumables];
                              list[idx].desc = e.target.value;
                              list[idx].description = e.target.value;
                              updateField('consumables', list);
                            }}
                            className={cn(inputClass, 'h-7')}
                            placeholder="Effetto..."
                          />
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            value={c.weight ?? ''}
                            onChange={(e) => {
                              const list = [...data.consumables];
                              list[idx] = { ...list[idx], weight: e.target.value };
                              updateField('consumables', list);
                            }}
                            className={cn(
                              'w-14 text-center bg-background/80 border border-border rounded h-7 text-xs font-mono text-foreground',
                              !c.weight && resolveItemWeightKg(c.name, c.weight, compendiumCatalog) > 0 && 'placeholder:text-emerald-300/80'
                            )}
                            placeholder={(() => {
                              const kg = resolveItemWeightKg(c.name, c.weight, compendiumCatalog);
                              return kg > 0 ? formatWeightKg(kg, false) : 'Kg';
                            })()}
                            title="Peso unitario in Kg"
                          />
                          <input
                            value={c.charges ?? ''}
                            onChange={(e) => {
                              const nextCharges = e.target.value;
                              const list = [...data.consumables];
                              list[idx].charges = nextCharges;
                              updateField('consumables', list);
                              scheduleSheetToZainoSync(
                                `cons_ch_${c.id || idx}`,
                                c.backpackItemId,
                                c.name,
                                { charges: nextCharges || null },
                                false
                              );
                            }}
                            className="w-20 text-center bg-background/80 border border-border rounded h-7 text-xs text-foreground"
                            placeholder="Cariche"
                          />
                          {c.charges && /\d+/.test(String(c.charges)) && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextCharges = decrementChargeString(String(c.charges));
                                const list = [...data.consumables];
                                list[idx].charges = nextCharges;
                                updateField('consumables', list);
                                scheduleSheetToZainoSync(
                                  `cons_ch_${c.id || idx}`,
                                  c.backpackItemId,
                                  c.name,
                                  { charges: nextCharges || null },
                                  true
                                );
                              }}
                              className="h-7 px-2 rounded bg-amber-950/50 border border-amber-500/50 text-amber-200 font-bold text-xs shrink-0 cursor-pointer hover:bg-amber-900/60"
                              title="Scala 1 carica"
                            >
                              -1
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              updateField(
                                'consumables',
                                data.consumables.filter((_, i) => i !== idx)
                              );
                            }}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer p-1 shrink-0 ml-auto"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PAGINA 3: INCANTESIMI */}
      {/* ========================================================================= */}
      {activeTab === 'page3' && (
        <div className="space-y-3 sm:space-y-4">
          {isNonSpellcaster && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-100">
              <Info className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-200">
                  Classe Marziale senza Incantesimi di Classe
                </p>
                <p className="text-[11px] text-amber-100/80 leading-relaxed">
                  {activeTemplate.id === 'barbarian'
                    ? 'Il Barbaro non lancia incantesimi e non può mantenere Concentrazione né lanciare magie mentre è in Ira. Puoi comunque usare questa pagina per eventuali incantesimi razziali, talenti o oggetti magici.'
                    : 'Questa classe non dispone di incantesimi di classe predefiniti. Puoi comunque annotare qui eventuali incantesimi ottenuti da specie, talenti o oggetti.'}
                </p>
              </div>
            </div>
          )}
          <div className={cn(sectionCardClass, 'grid grid-cols-1 lg:grid-cols-12 gap-3')}>
            {/* SLOT INCANTESIMO */}
            <div className={cn(subPanelClass, 'lg:col-span-5')}>
              <div className="flex items-center justify-center gap-1.5 border-b border-border/60 pb-1.5 mb-2">
                <span className="font-headline font-bold text-xs uppercase text-primary">
                  Slot Incantesimo
                </span>
                <SheetInfoTrigger
                  size="xs"
                  title="Spiegazione Slot Incantesimo & CD"
                  onClick={() =>
                    setHelpTarget({
                      kind: 'manual',
                      ruleId: 'sheet-magic-slots',
                      ruleTitle: 'Lancio di Incantesimi, Slot e CD',
                    })
                  }
                />
              </div>
              <div className="space-y-1.5 text-xs">
                {activeTemplate.id === 'warlock' ? (
                  (() => {
                    const defaultPactLvl =
                      level >= 9 ? 5 : level >= 7 ? 4 : level >= 5 ? 3 : level >= 3 ? 2 : 1;
                    const defaultPactTot =
                      level >= 17 ? 4 : level >= 11 ? 3 : level >= 2 ? 2 : 1;
                    const pact = data.spellcasting.pactMagic || {
                      slotLevel: defaultPactLvl,
                      total: defaultPactTot,
                      spent: 0,
                    };
                    return (
                      <div className="space-y-3">
                        <div className="rounded-md border border-purple-500/35 bg-purple-950/20 p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase text-purple-200">
                            <span>Magia del Patto (Riposo Breve/Lungo)</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-muted-foreground">Livello:</span>
                              <select
                                value={pact.slotLevel}
                                onChange={(e) =>
                                  updateField('spellcasting.pactMagic', {
                                    ...pact,
                                    slotLevel: parseInt(e.target.value, 10) || 1,
                                  })
                                }
                                className="h-6 rounded border border-border bg-background/80 px-1.5 text-xs font-bold text-primary"
                              >
                                {[1, 2, 3, 4, 5].map((l) => (
                                  <option key={l} value={l}>
                                    {l}°
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[11px] text-muted-foreground">Totali:</span>
                              <SheetNumberInput
                                min={0}
                                max={4}
                                fallbackValue={0}
                                value={pact.total}
                                onCommit={(val) =>
                                  updateField('spellcasting.pactMagic', {
                                    ...pact,
                                    total: val,
                                  })
                                }
                                className="w-10 text-center font-bold font-mono border border-border bg-background/80 rounded h-6 text-foreground p-0"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-muted-foreground">Spesi:</span>
                              <div className="flex gap-1.5">
                                {Array.from({ length: 4 }).map((_, dIdx) => (
                                  <button
                                    key={dIdx}
                                    type="button"
                                    onClick={() => {
                                      const curr = pact.spent || 0;
                                      const next = curr === dIdx + 1 ? dIdx : dIdx + 1;
                                      updateField('spellcasting.pactMagic', {
                                        ...pact,
                                        spent: next,
                                      });
                                    }}
                                    className={cn(
                                      'h-3.5 w-3.5 rotate-45 border transition-all cursor-pointer',
                                      (pact.spent || 0) > dIdx
                                        ? 'bg-rose-500 border-rose-300'
                                        : 'bg-background border-border hover:border-primary/60'
                                    )}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="block text-[10px] font-bold uppercase text-muted-foreground">
                            Arcanum Mistico (1/Riposo Lungo)
                          </span>
                          {[6, 7, 8, 9].map((lvl) => {
                            const slotData = (data.spellSlots as any)?.[`level${lvl}`] || {
                              total: 0,
                              spent: 0,
                            };
                            return (
                              <div
                                key={lvl}
                                className="flex items-center justify-between border-b border-border/40 pb-1 last:border-b-0"
                              >
                                <span className="font-bold text-xs w-8 text-primary">{lvl}°</span>
                                <div className="flex items-center gap-1">
                                  <span className="text-[11px] text-muted-foreground">Tot:</span>
                                  <SheetNumberInput
                                    min={0}
                                    fallbackValue={0}
                                    value={slotData.total}
                                    onCommit={(val) =>
                                      updateField(`spellSlots.level${lvl}.total`, val)
                                    }
                                    className="w-10 text-center font-bold font-mono border border-border bg-background/80 rounded h-6 text-foreground p-0"
                                  />
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-muted-foreground">Spesi:</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = (slotData.spent || 0) >= 1 ? 0 : 1;
                                      updateField(`spellSlots.level${lvl}.spent`, next);
                                    }}
                                    className={cn(
                                      'h-3.5 w-3.5 rotate-45 border transition-all cursor-pointer',
                                      (slotData.spent || 0) > 0
                                        ? 'bg-rose-500 border-rose-300'
                                        : 'bg-background border-border hover:border-primary/60'
                                    )}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  (activeTemplate.isFullCaster ||
                  activeTemplate.id === 'custom' ||
                  [6, 7, 8, 9].some(
                    (lvl) =>
                      ((data.spellSlots as any)?.[`level${lvl}`]?.total || 0) > 0 ||
                      ((data.spellSlots as any)?.[`level${lvl}`]?.spent || 0) > 0
                  )
                    ? [
                        { lvl: 1, label: '1°', maxDiamonds: 4 },
                        { lvl: 2, label: '2°', maxDiamonds: 3 },
                        { lvl: 3, label: '3°', maxDiamonds: 3 },
                        { lvl: 4, label: '4°', maxDiamonds: 3 },
                        { lvl: 5, label: '5°', maxDiamonds: 3 },
                        { lvl: 6, label: '6°', maxDiamonds: 2 },
                        { lvl: 7, label: '7°', maxDiamonds: 2 },
                        { lvl: 8, label: '8°', maxDiamonds: 1 },
                        { lvl: 9, label: '9°', maxDiamonds: 1 },
                      ]
                    : (activeTemplate.id === 'fighter' || activeTemplate.id === 'rogue') &&
                        !((data.spellSlots as any)?.level5?.total > 0 || (data.spellSlots as any)?.level5?.spent > 0)
                      ? [
                          { lvl: 1, label: '1°', maxDiamonds: 4 },
                          { lvl: 2, label: '2°', maxDiamonds: 3 },
                          { lvl: 3, label: '3°', maxDiamonds: 3 },
                          { lvl: 4, label: '4°', maxDiamonds: 1 },
                        ]
                      : [
                          { lvl: 1, label: '1°', maxDiamonds: 4 },
                          { lvl: 2, label: '2°', maxDiamonds: 3 },
                          { lvl: 3, label: '3°', maxDiamonds: 3 },
                          { lvl: 4, label: '4°', maxDiamonds: 3 },
                          { lvl: 5, label: '5°', maxDiamonds: 2 },
                        ]
                  ).map(({ lvl, label, maxDiamonds }) => {
                    const slotData = (data.spellSlots as any)?.[`level${lvl}`] || {
                      total: 0,
                      spent: 0,
                    };
                    return (
                      <div
                        key={lvl}
                        className="flex items-center justify-between border-b border-border/40 pb-1 last:border-b-0"
                      >
                        <span className="font-bold text-xs w-8 text-primary">{label}</span>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-muted-foreground">Tot:</span>
                          <SheetNumberInput
                            min={0}
                            fallbackValue={0}
                            value={slotData.total}
                            onCommit={(val) =>
                              updateField(`spellSlots.level${lvl}.total`, val)
                            }
                            className="w-10 text-center font-bold font-mono border border-border bg-background/80 rounded h-6 text-foreground p-0"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-muted-foreground">Spesi:</span>
                          <div className="flex gap-1.5">
                            {Array.from({ length: maxDiamonds }).map((_, dIdx) => (
                              <button
                                key={dIdx}
                                type="button"
                                onClick={() => {
                                  const curr = slotData.spent || 0;
                                  const next = curr === dIdx + 1 ? dIdx : dIdx + 1;
                                  updateField(`spellSlots.level${lvl}.spent`, next);
                                }}
                                className={cn(
                                  'h-3.5 w-3.5 rotate-45 border transition-all cursor-pointer',
                                  (slotData.spent || 0) > dIdx
                                    ? 'bg-rose-500 border-rose-300'
                                    : 'bg-background border-border hover:border-primary/60'
                                )}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* CARATTERISTICA DA INCANTATORE & CD SALVEZZA */}
            <div className={cn(subPanelClass, 'lg:col-span-7 flex flex-col justify-between gap-3')}>
              <div className="text-center border-b border-border/60 pb-2">
                <span className="block text-[10px] font-bold uppercase text-muted-foreground">
                  Caratteristica da Incantatore
                </span>
                {isMasterStructureMode ? (
                  <select
                    value={spellAbilityRaw}
                    onChange={(e) => updateField('spellcasting.ability', e.target.value)}
                    className="mt-1 h-8 rounded-md border border-border bg-background px-3 text-xs font-bold tracking-wider text-primary"
                  >
                    {[
                      'SAGGEZZA',
                      'INTELLIGENZA',
                      'CARISMA',
                      'COSTITUZIONE',
                      'DESTREZZA',
                      'FORZA',
                      'NESSUNA',
                    ].map((ab) => (
                      <option key={ab} value={ab}>
                        {ab}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-base font-bold tracking-widest text-primary font-headline flex items-center justify-center gap-1.5 mt-0.5">
                    <Sparkles className="h-4 w-4" />{' '}
                    {isNonSpellcaster ? 'NESSUNA (MARZIALE)' : spellAbilityRaw}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="rounded-lg border border-border/60 bg-card/60 p-2">
                  <span className="block text-[10px] font-bold uppercase text-muted-foreground">
                    Trucchetti
                  </span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.spellcasting.cantripsKnown}
                    onCommit={(val) => updateField('spellcasting.cantripsKnown', val)}
                    className="w-full text-center font-bold font-mono text-base bg-transparent p-0 text-foreground mt-0.5 focus:outline-none"
                  />
                </div>
                <div className="rounded-lg border border-border/60 bg-card/60 p-2">
                  <span className="block text-[10px] font-bold uppercase text-muted-foreground">
                    Preparati
                  </span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.spellcasting.spellsPreparedCount}
                    onCommit={(val) => updateField('spellcasting.spellsPreparedCount', val)}
                    className="w-full text-center font-bold font-mono text-base bg-transparent p-0 text-foreground mt-0.5 focus:outline-none"
                  />
                </div>
                <div className="rounded-lg border border-border/60 bg-card/60 p-2">
                  <span className="block text-[10px] font-bold uppercase text-muted-foreground">
                    Mod. {spellAbilityShort}
                  </span>
                  <span className="block text-base font-black font-mono tabular-nums text-foreground mt-0.5">
                    {isNonSpellcaster ? '—' : formatMod(spellMod)}
                  </span>
                </div>
                <div className="rounded-lg border border-border/60 bg-card/60 p-2">
                  <span className="block text-[10px] font-bold uppercase text-muted-foreground">
                    TxC Magico
                  </span>
                  <span className="block text-base font-black font-mono tabular-nums text-primary mt-0.5">
                    {spellAtkBonus}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-xs uppercase font-headline text-foreground">
                    Classe Difficoltà (CD) Salvezza Incantesimi
                  </span>
                  <SheetInfoTrigger
                    size="xs"
                    title="Come funziona la CD Incantesimi"
                    onClick={() =>
                      setHelpTarget({
                        kind: 'manual',
                        ruleId: 'sheet-magic-slots',
                        ruleTitle: 'Lancio di Incantesimi, Slot e CD',
                      })
                    }
                  />
                </div>
                <span className="text-xl font-black font-mono tabular-nums text-primary">
                  {spellDC}
                </span>
              </div>
            </div>
          </div>

          {/* LEGENDA */}
          <div className="rounded-lg border border-border/60 bg-card/60 px-3 py-1.5 text-[11px] text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 justify-center">
            <span><strong className="text-foreground">C:</strong> Concentrazione</span>
            <span><strong className="text-foreground">R:</strong> Rituale</span>
            <span><strong className="text-foreground">M:</strong> Materiale</span>
            <span><strong className="text-foreground">V:</strong> Vocale</span>
            <span><strong className="text-foreground">S:</strong> Somatico</span>
            <span>·</span>
            <span><strong className="text-foreground">A:</strong> Azione</span>
            <span><strong className="text-foreground">B:</strong> Azione Bonus</span>
            <span><strong className="text-foreground">Z:</strong> Reazione</span>
          </div>

          {/* TABELLA INCANTESIMI */}
          <div className={sectionCardClass}>
            <div className="flex items-center justify-between border-b border-border/70 pb-2 mb-2.5">
              <span className="font-headline font-bold text-sm uppercase tracking-wider text-primary">
                Grimorio Incantesimi
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  updateField('spellList', [
                    ...data.spellList,
                    {
                      id: String(Date.now()),
                      prepared: false,
                      level: 1,
                      name: '',
                      school: '',
                      range: '',
                      componentsTime: '',
                      notes: '',
                    },
                  ]);
                }}
                className="h-7 px-2 text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Incantesimo
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/70 font-semibold uppercase text-[10px] text-muted-foreground">
                    <th className="py-1.5 px-1 w-10 text-center">Prep</th>
                    <th className="py-1.5 px-1 w-14 text-center">Liv</th>
                    <th className="py-1.5 px-1">Nome</th>
                    <th className="py-1.5 px-1 w-28">Scuola</th>
                    <th className="py-1.5 px-1 w-20 text-center">Gittata</th>
                    <th className="py-1.5 px-1 w-28">Tempo/Comp</th>
                    <th className="py-1.5 px-1">Note</th>
                    <th className="py-1.5 px-1 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {data.spellList.map((sp, idx) => (
                    <tr key={sp.id || idx} className="border-b border-border/40 last:border-b-0">
                      <td className="py-1 px-1 text-center">
                        <input
                          type="checkbox"
                          checked={sp.prepared}
                          onChange={(e) => {
                            const list = [...data.spellList];
                            list[idx].prepared = e.target.checked;
                            updateField('spellList', list);
                          }}
                          className="h-4 w-4 accent-amber-500 rounded"
                        />
                      </td>
                      <td className="py-1 px-1">
                        <SheetNumberInput
                          min={0}
                          max={9}
                          fallbackValue={0}
                          value={sp.level}
                          onCommit={(val) => {
                            const list = [...data.spellList];
                            list[idx].level = val;
                            updateField('spellList', list);
                          }}
                          className={cn(inputClass, 'text-center font-bold font-mono')}
                        />
                      </td>
                      <td className="py-1 px-1">
                        <div className="flex items-center gap-1">
                          <SheetInfoTrigger
                            size="xs"
                            title={`Dettagli incantesimo: ${sp.name || 'Incantesimo'}`}
                            onClick={() =>
                              setHelpTarget({
                                kind: 'spell',
                                spellName: sp.name || 'Incantesimo',
                                fallbackNotes: sp.notes,
                                school: sp.school,
                                level: sp.level,
                                range: sp.range,
                                components: sp.componentsTime,
                              })
                            }
                          />
                          <CompendiumAutocompleteInput
                            value={sp.name}
                            onValueChange={(val) => {
                              const list = [...data.spellList];
                              list[idx] = { ...list[idx], name: val };
                              updateField('spellList', list);
                            }}
                            className={cn(inputClass, 'w-full font-semibold font-serif')}
                            placeholder="Es. Luce splendente, Marchio del Cacciatore..."
                            getSuggestions={(q) =>
                              searchSpellSuggestions(q, compendia?.dbSpells || [], 10).map(
                                (spell, sIdx) => ({
                                  id: `sp_${spell.id || spell.name}_${sIdx}`,
                                  title: spell.name,
                                  subtitle: [
                                    spell.level || '',
                                    spell.school || '',
                                    spell.range || '',
                                  ]
                                    .filter(Boolean)
                                    .join(' • '),
                                  badge: spell.school ? spell.school.slice(0, 12) : 'Magia',
                                  badgeVariant: 'purple',
                                  data: spell,
                                })
                              )
                            }
                            onSelectSuggestion={(sug) => {
                              const filled = formatSpellForSheetRow(sug.data);
                              const list = [...data.spellList];
                              list[idx] = {
                                ...list[idx],
                                name: filled.name,
                                level: filled.level,
                                school: filled.school,
                                range: filled.range,
                                componentsTime: filled.componentsTime,
                                notes: filled.notes,
                              };
                              updateField('spellList', list);
                              toast({
                                title: `Incantesimo compilato: ${filled.name}`,
                                description: [
                                  `Liv. ${filled.level}`,
                                  filled.school || null,
                                  filled.range || null,
                                ]
                                  .filter(Boolean)
                                  .join(' • '),
                              });
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-1 px-1">
                        <input
                          value={sp.school}
                          onChange={(e) => {
                            const list = [...data.spellList];
                            list[idx].school = e.target.value;
                            updateField('spellList', list);
                          }}
                          className={inputClass}
                          placeholder="Divinazione"
                        />
                      </td>
                      <td className="py-1 px-1">
                        <input
                          value={sp.range}
                          onChange={(e) => {
                            const list = [...data.spellList];
                            list[idx].range = e.target.value;
                            updateField('spellList', list);
                          }}
                          className={cn(inputClass, 'text-center')}
                          placeholder="27m"
                        />
                      </td>
                      <td className="py-1 px-1">
                        <input
                          value={sp.componentsTime}
                          onChange={(e) => {
                            const list = [...data.spellList];
                            list[idx].componentsTime = e.target.value;
                            updateField('spellList', list);
                          }}
                          className={inputClass}
                          placeholder="V, S / B"
                        />
                      </td>
                      <td className="py-1 px-1">
                        <AutoResizeTextarea
                          minRows={1}
                          value={sp.notes}
                          onChange={(e) => {
                            const list = [...data.spellList];
                            list[idx] = { ...list[idx], notes: e.target.value };
                            updateField('spellList', list);
                          }}
                          className={cn(inputClass, 'min-h-[28px] py-1 text-[11px] leading-snug')}
                          placeholder="Durata, descrizione e note..."
                        />
                      </td>
                      <td className="py-1 px-1 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            updateField(
                              'spellList',
                              data.spellList.filter((_, i) => i !== idx)
                            );
                          }}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PAGINA 4: BACKGROUND & COMPAGNO */}
      {/* ========================================================================= */}
      {activeTab === 'page4' && (
        <div className="space-y-3 sm:space-y-4">
          {/* ASPETTO + INFO FISICHE + PERSONALITÀ */}
          <div className={cn(sectionCardClass, 'grid grid-cols-1 lg:grid-cols-12 gap-3')}>
            <div className={cn(subPanelClass, 'lg:col-span-4 flex flex-col items-center justify-between text-center min-h-[240px] gap-2')}>
              <span className="font-headline font-bold text-xs uppercase border-b border-border/60 pb-1 w-full text-primary">
                Aspetto
              </span>

              <div className="relative w-full aspect-square max-w-[170px] rounded-xl border border-dashed border-border/80 overflow-hidden flex items-center justify-center bg-background/70">
                {data.appearance?.portraitUrl ? (
                  <img
                    src={data.appearance.portraitUrl}
                    alt="Ritratto"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-muted-foreground p-2">
                    <User className="h-10 w-10 mx-auto mb-1 opacity-40" />
                    <span className="text-xs block">Nessun Ritratto</span>
                  </div>
                )}
                {isUploadingImg && (
                  <div className="absolute inset-0 bg-background/70 flex items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  </div>
                )}
              </div>

              <label className="cursor-pointer bg-background/80 hover:bg-muted border border-border px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 text-foreground transition-colors">
                <Upload className="h-3.5 w-3.5 text-primary" />
                <span>Carica Ritratto</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={isUploadingImg}
                  className="hidden"
                />
              </label>
            </div>

            <div className="lg:col-span-8 flex flex-col gap-2.5">
              <div className={cn(subPanelClass, 'grid grid-cols-2 sm:grid-cols-4 gap-2')}>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Genere
                  </span>
                  <input
                    value={data.appearance?.gender || ''}
                    onChange={(e) => updateField('appearance.gender', e.target.value)}
                    className={inputClass}
                    placeholder="Genere"
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Età
                  </span>
                  <input
                    value={data.appearance?.age || ''}
                    onChange={(e) => updateField('appearance.age', e.target.value)}
                    className={inputClass}
                    placeholder="Età"
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Altezza
                  </span>
                  <input
                    value={data.appearance?.height || ''}
                    onChange={(e) => updateField('appearance.height', e.target.value)}
                    className={inputClass}
                    placeholder="1.80m"
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Peso
                  </span>
                  <input
                    value={data.appearance?.weight || ''}
                    onChange={(e) => updateField('appearance.weight', e.target.value)}
                    className={inputClass}
                    placeholder="75kg"
                  />
                </div>
              </div>

              <div className={cn(subPanelClass, 'flex-1 flex flex-col')}>
                <span className="font-headline font-bold text-xs uppercase border-b border-border/60 pb-1 mb-2 text-primary flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" /> Background e Personalità
                </span>
                <textarea
                  value={data.personality?.traits || ''}
                  onChange={(e) => updateField('personality.traits', e.target.value)}
                  className="flex-1 min-h-[130px] text-xs bg-background/70 border border-border/70 rounded-md resize-none font-serif leading-relaxed p-2.5 text-foreground focus:outline-none focus:border-primary/70"
                  placeholder="Storia del personaggio, ideali e legami..."
                />
              </div>
            </div>
          </div>

          {/* FORME SELVATICHE (WILD SHAPE) */}
          <div className={sectionCardClass}>
            <div className="border-b border-border/70 pb-2 mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal-400" />
                <span className="font-headline font-bold text-xs sm:text-sm uppercase tracking-wider text-primary">
                  Forme Selvatiche (Wild Shape - Druido)
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const beasts = data.wildShape?.beasts || [];
                  updateField('wildShape.beasts', [
                    ...beasts,
                    {
                      id: String(Date.now()),
                      name: '',
                      size: 'Media',
                      type: 'Bestia',
                      ac: 12,
                      initiative: '+2',
                      speed: '12m',
                      senses: '',
                      stats: {
                        str: { val: 12, mod: 1, save: 1 },
                        dex: { val: 14, mod: 2, save: 2 },
                        con: { val: 12, mod: 1, save: 1 },
                      },
                      traits: '',
                      attacks: [],
                    },
                  ]);
                }}
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Aggiungi Bestia
              </Button>
            </div>

            {/* Header Forme Selvatiche */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4 p-2.5 rounded-lg border border-border/60 bg-background/50">
              <div>
                <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                  Utilizzi (Tot / Attuali)
                </span>
                <div className="flex items-center gap-1.5">
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.wildShape?.usesTotal ?? 2}
                    onCommit={(val) => updateField('wildShape.usesTotal', val)}
                    className={cn(inputClass, 'w-16 text-center font-bold font-mono')}
                  />
                  <span className="text-muted-foreground">/</span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.wildShape?.usesCurrent ?? 2}
                    onCommit={(val) => updateField('wildShape.usesCurrent', val)}
                    className={cn(inputClass, 'w-16 text-center font-bold font-mono text-teal-400')}
                  />
                </div>
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                  GS Max
                </span>
                <input
                  value={data.wildShape?.gsMax ?? '1/4'}
                  onChange={(e) => updateField('wildShape.gsMax', e.target.value)}
                  className={cn(inputClass, 'text-center font-mono')}
                  placeholder="1/4, 1, 2..."
                />
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                  Nº Forme Conosciute
                </span>
                <input
                  value={data.wildShape?.formsKnown ?? '3'}
                  onChange={(e) => updateField('wildShape.formsKnown', e.target.value)}
                  className={cn(inputClass, 'text-center font-mono')}
                  placeholder="3"
                />
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                  Nome del Druido
                </span>
                <input
                  value={data.wildShape?.druidName ?? data.header.characterName}
                  onChange={(e) => updateField('wildShape.druidName', e.target.value)}
                  className={cn(inputClass, 'font-semibold')}
                  placeholder="Nome druido..."
                />
              </div>
            </div>

            {/* Griglia Carte Bestie */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {(data.wildShape?.beasts || []).map((beast, beastIdx) => (
                <div key={beast.id || beastIdx} className="rounded-lg border border-border/70 bg-card/70 p-3 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                    <input
                      value={beast.name}
                      onChange={(e) => {
                        const list = [...(data.wildShape?.beasts || [])];
                        list[beastIdx].name = e.target.value;
                        updateField('wildShape.beasts', list);
                      }}
                      className={cn(inputClass, 'font-headline font-bold text-sm flex-1')}
                      placeholder="Nome Bestia (es. Lupo Dire)..."
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const list = (data.wildShape?.beasts || []).filter((_, i) => i !== beastIdx);
                        updateField('wildShape.beasts', list);
                      }}
                      className="text-rose-400 hover:text-rose-300 p-1 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="block text-[9px] uppercase text-muted-foreground font-semibold">Taglia</span>
                      <input
                        value={beast.size}
                        onChange={(e) => {
                          const list = [...(data.wildShape?.beasts || [])];
                          list[beastIdx].size = e.target.value;
                          updateField('wildShape.beasts', list);
                        }}
                        className={inputClass}
                        placeholder="Media"
                      />
                    </div>
                    <div>
                      <span className="block text-[9px] uppercase text-muted-foreground font-semibold">Tipo</span>
                      <input
                        value={beast.type}
                        onChange={(e) => {
                          const list = [...(data.wildShape?.beasts || [])];
                          list[beastIdx].type = e.target.value;
                          updateField('wildShape.beasts', list);
                        }}
                        className={inputClass}
                        placeholder="Bestia"
                      />
                    </div>
                    <div>
                      <span className="block text-[9px] uppercase text-muted-foreground font-semibold">CA / Iniz</span>
                      <div className="flex gap-1">
                        <SheetNumberInput
                          min={0}
                          fallbackValue={0}
                          value={beast.ac}
                          onCommit={(val) => {
                            const list = [...(data.wildShape?.beasts || [])];
                            list[beastIdx].ac = val;
                            updateField('wildShape.beasts', list);
                          }}
                          className={cn(inputClass, 'text-center font-mono')}
                          title="CA"
                        />
                        <input
                          value={beast.initiative}
                          onChange={(e) => {
                            const list = [...(data.wildShape?.beasts || [])];
                            list[beastIdx].initiative = e.target.value;
                            updateField('wildShape.beasts', list);
                          }}
                          className={cn(inputClass, 'text-center font-mono')}
                          placeholder="+2"
                          title="Iniziativa"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Stats Bestia */}
                  <div className="grid grid-cols-3 gap-2">
                    {(['str', 'dex', 'con'] as const).map((statKey) => {
                      const st = beast.stats[statKey] || { val: 10, mod: 0, save: 0 };
                      return (
                        <div key={statKey} className="rounded border border-border/60 bg-background/60 p-1.5 text-center">
                          <span className="text-[10px] font-bold uppercase text-muted-foreground block">{statKey.toUpperCase()}</span>
                          <SheetNumberInput
                            min={0}
                            fallbackValue={0}
                            value={st.val}
                            onCommit={(val) => {
                              const mod = calcStatMod(val);
                              const list = [...(data.wildShape?.beasts || [])];
                              list[beastIdx].stats[statKey] = { val, mod, save: mod };
                              updateField('wildShape.beasts', list);
                            }}
                            className="w-full text-center font-bold font-mono text-xs bg-transparent focus:outline-none"
                          />
                          <span className="text-[10px] font-mono text-primary block">{formatMod(st.mod)}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <span className="block text-[9px] uppercase text-muted-foreground font-semibold mb-0.5">Sensi & Velocità</span>
                    <input
                      value={beast.speed}
                      onChange={(e) => {
                        const list = [...(data.wildShape?.beasts || [])];
                        list[beastIdx].speed = e.target.value;
                        updateField('wildShape.beasts', list);
                      }}
                      className={inputClass}
                      placeholder="Velocità 12m, Scurovisione 18m..."
                    />
                  </div>

                  <div>
                    <span className="block text-[9px] uppercase text-muted-foreground font-semibold mb-0.5">Tratti & Privilegi</span>
                    <AutoResizeTextarea
                      value={beast.traits}
                      onChange={(e) => {
                        const list = [...(data.wildShape?.beasts || [])];
                        list[beastIdx].traits = e.target.value;
                        updateField('wildShape.beasts', list);
                      }}
                      minRows={2}
                      className="w-full text-xs bg-background/60 border border-border/60 rounded p-1.5 font-serif text-foreground focus:outline-none focus:border-primary"
                      placeholder="Tattiche di Branco, Vista Cieca..."
                    />
                  </div>

                  {/* Attacchi Bestia */}
                  <div>
                    <div className="flex items-center justify-between border-b border-border/50 pb-1 mb-1.5">
                      <span className="text-[10px] font-bold uppercase text-primary">Attacchi</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const list = [...(data.wildShape?.beasts || [])];
                          list[beastIdx].attacks.push({
                            id: String(Date.now()),
                            attack: '',
                            bonus: '+',
                            damage: '',
                            notes: '',
                          });
                          updateField('wildShape.beasts', list);
                        }}
                        className="h-5 px-1.5 text-[10px] gap-1"
                      >
                        <Plus className="h-2.5 w-2.5" /> Attacco
                      </Button>
                    </div>
                    <div className="space-y-1">
                      {beast.attacks.map((bAtk, bAtkIdx) => (
                        <div key={bAtk.id || bAtkIdx} className="flex items-center gap-1 text-xs">
                          <input
                            value={bAtk.attack}
                            onChange={(e) => {
                              const list = [...(data.wildShape?.beasts || [])];
                              list[beastIdx].attacks[bAtkIdx].attack = e.target.value;
                              updateField('wildShape.beasts', list);
                            }}
                            className={cn(inputClass, 'flex-1 text-xs')}
                            placeholder="Morso"
                          />
                          <input
                            value={bAtk.bonus}
                            onChange={(e) => {
                              const list = [...(data.wildShape?.beasts || [])];
                              list[beastIdx].attacks[bAtkIdx].bonus = e.target.value;
                              updateField('wildShape.beasts', list);
                            }}
                            className={cn(inputClass, 'w-12 text-center text-xs font-mono')}
                            placeholder="+4"
                          />
                          <input
                            value={bAtk.damage}
                            onChange={(e) => {
                              const list = [...(data.wildShape?.beasts || [])];
                              list[beastIdx].attacks[bAtkIdx].damage = e.target.value;
                              updateField('wildShape.beasts', list);
                            }}
                            className={cn(inputClass, 'w-16 text-center text-xs font-mono')}
                            placeholder="1d6+2"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const list = [...(data.wildShape?.beasts || [])];
                              list[beastIdx].attacks = list[beastIdx].attacks.filter((_, i) => i !== bAtkIdx);
                              updateField('wildShape.beasts', list);
                            }}
                            className="text-rose-400 hover:text-rose-300 p-0.5"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* COMPAGNO ANIMALE */}
          <div className={sectionCardClass}>
            <div className="border-b border-border/70 pb-2 mb-3 flex items-center gap-2">
              <PawPrint className="h-4 w-4 text-emerald-400" />
              <span className="font-headline font-bold text-xs sm:text-sm uppercase tracking-wider text-primary">
                {activeTemplate.id === 'ranger'
                  ? 'Compagno Bestiale (Signore delle Bestie)'
                  : 'Compagno / Cavalcatura / Famiglio'}
              </span>
              <SheetInfoTrigger
                size="xs"
                title="Regole Compagno Animale"
                onClick={() =>
                  setHelpTarget({
                    kind: 'manual',
                    ruleId: 'sheet-companion-bestia',
                    ruleTitle: 'Compagno Animale (Bestia)',
                  })
                }
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className={cn(subPanelClass, 'lg:col-span-12 grid grid-cols-2 sm:grid-cols-5 gap-2')}>
                <div className="col-span-2">
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Nome Bestia
                  </span>
                  <input
                    value={data.companion.name}
                    onChange={(e) => updateField('companion.name', e.target.value)}
                    className={cn(inputClass, 'font-semibold')}
                    placeholder="Lupo / Pantera..."
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Tipo
                  </span>
                  <input
                    value={data.companion.type}
                    onChange={(e) => updateField('companion.type', e.target.value)}
                    className={inputClass}
                    placeholder="Terra/Cielo/Mare"
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    CA
                  </span>
                  <SheetNumberInput
                    min={0}
                    fallbackValue={0}
                    value={data.companion.ac}
                    onCommit={(val) => updateField('companion.ac', val)}
                    className={cn(inputClass, 'text-center font-bold font-mono')}
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground mb-0.5">
                    Velocità
                  </span>
                  <input
                    value={data.companion.speed}
                    onChange={(e) => updateField('companion.speed', e.target.value)}
                    className={cn(inputClass, 'text-center')}
                    placeholder="12m"
                  />
                </div>
              </div>

              {/* PF & Caratteristiche Bestia */}
              <div className="lg:col-span-6 space-y-2.5">
                <div className={subPanelClass}>
                  <span className="font-bold text-[10px] uppercase block border-b border-border/60 pb-1 mb-2 text-rose-400">
                    Punti Ferita Bestia
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Attuali</span>
                      <SheetNumberInput
                        min={0}
                        fallbackValue={0}
                        value={data.companion.hp.current}
                        onCommit={(val) => updateField('companion.hp.current', val)}
                        className="w-full text-center font-bold font-mono text-sm text-rose-400 border-b border-border/70 bg-transparent py-0.5 focus:outline-none"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Max</span>
                      <SheetNumberInput
                        min={0}
                        fallbackValue={0}
                        value={data.companion.hp.max}
                        onCommit={(val) => updateField('companion.hp.max', val)}
                        className="w-full text-center font-bold font-mono text-sm border-b border-border/70 bg-transparent py-0.5 text-foreground focus:outline-none"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Temp</span>
                      <SheetNumberInput
                        min={0}
                        fallbackValue={0}
                        value={data.companion.hp.temp}
                        onCommit={(val) => updateField('companion.hp.temp', val)}
                        className="w-full text-center font-bold font-mono text-sm border-b border-border/70 bg-transparent py-0.5 text-emerald-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className={subPanelClass}>
                  <span className="font-bold text-[10px] uppercase block border-b border-border/60 pb-1 mb-2 text-center text-primary">
                    Caratteristiche Bestia
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
                    {[
                      { key: 'str', label: 'FOR' },
                      { key: 'dex', label: 'DES' },
                      { key: 'con', label: 'COS' },
                      { key: 'int', label: 'INT' },
                      { key: 'wis', label: 'SAG' },
                      { key: 'cha', label: 'CAR' },
                    ].map(({ key, label }) => {
                      const s = (data.companion.stats as any)[key] || { val: 10, mod: 0 };
                      return (
                        <div
                          key={key}
                          className="rounded-md border border-border/60 p-1.5 bg-card/60"
                        >
                          <span className="font-bold text-[10px] text-muted-foreground block">
                            {label}
                          </span>
                          <SheetNumberInput
                            min={0}
                            fallbackValue={0}
                            value={s.val}
                            onCommit={(val) => {
                              const mod = calcStatMod(val);
                              updateField(`companion.stats.${key}`, { val, mod, save: mod });
                            }}
                            className="w-full text-center font-bold font-mono text-sm bg-transparent text-foreground p-0 focus:outline-none"
                          />
                          <span className="text-[10px] font-mono text-primary block">
                            {formatMod(s.mod)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sensi & Attacchi Bestia */}
              <div className="lg:col-span-6 space-y-2.5">
                <div className={subPanelClass}>
                  <span className="block font-semibold text-[10px] uppercase text-muted-foreground mb-1">
                    Sensi & Tratti
                  </span>
                  <input
                    value={data.companion.senses}
                    onChange={(e) => updateField('companion.senses', e.target.value)}
                    className={inputClass}
                    placeholder="Scurovisione 18m, Tattiche di Branco..."
                  />
                </div>

                <div className={subPanelClass}>
                  <div className="flex items-center justify-between border-b border-border/60 pb-1.5 mb-2">
                    <span className="font-bold text-[10px] uppercase text-primary">
                      Attacchi della Bestia
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        updateField('companion.attacks', [
                          ...data.companion.attacks,
                          {
                            id: String(Date.now()),
                            attack: '',
                            bonus: '+',
                            damage: '',
                            notes: '',
                          },
                        ]);
                      }}
                      className="h-6 px-2 text-[11px] gap-1"
                    >
                      <Plus className="h-3 w-3" /> Attacco
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    {data.companion.attacks.map((cAtk, idx) => (
                      <div key={cAtk.id || idx} className="flex items-center gap-1.5 text-xs">
                        <input
                          value={cAtk.attack}
                          onChange={(e) => {
                            const list = [...data.companion.attacks];
                            list[idx].attack = e.target.value;
                            updateField('companion.attacks', list);
                          }}
                          className={cn(inputClass, 'flex-1 min-w-0 font-semibold')}
                          placeholder="Morso"
                        />
                        <input
                          value={cAtk.bonus}
                          onChange={(e) => {
                            const list = [...data.companion.attacks];
                            list[idx].bonus = e.target.value;
                            updateField('companion.attacks', list);
                          }}
                          className={cn(inputClass, 'w-14 text-center font-mono shrink-0')}
                          placeholder="+5"
                        />
                        <input
                          value={cAtk.damage}
                          onChange={(e) => {
                            const list = [...data.companion.attacks];
                            list[idx].damage = e.target.value;
                            updateField('companion.attacks', list);
                          }}
                          className={cn(inputClass, 'w-20 text-center font-mono shrink-0')}
                          placeholder="1d8+3"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateField(
                              'companion.attacks',
                              data.companion.attacks.filter((_, i) => i !== idx)
                            );
                          }}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer p-1 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* NOTE GENERALI */}
          <div className={sectionCardClass}>
            <span className="font-headline font-bold text-xs uppercase block border-b border-border/70 pb-1.5 mb-2 text-primary">
              Tratti / Privilegi / Note
            </span>
            <textarea
              value={data.generalNotes || ''}
              onChange={(e) => updateField('generalNotes', e.target.value)}
              className="w-full min-h-[110px] text-xs bg-background/70 border border-border/70 rounded-md p-2.5 font-serif leading-relaxed text-foreground focus:outline-none focus:border-primary/70"
              placeholder="Appunti generali di campagna..."
            />
          </div>
        </div>
      )}

      {character?.id && (
        <BackpackPickerModal
          isOpen={Boolean(pickerContext)}
          onOpenChange={(open) => {
            if (!open) setPickerContext(null);
          }}
          characterId={character.id}
          characterName={data.header.characterName || character.name}
          defaultCategory={
            pickerContext?.target === 'attack' || pickerContext?.target === 'weapon'
              ? 'weapon'
              : pickerContext?.target === 'armor'
                ? 'armor'
                : pickerContext?.target === 'consumable'
                  ? 'consumable'
                  : 'all'
          }
          title={
            pickerContext?.target === 'worn' && pickerContext.wornLabel
              ? `Scegli per ${pickerContext.wornLabel}`
              : 'Seleziona dallo Zaino'
          }
          onSelect={(bp) => {
            if (!pickerContext) return;
            const bpQty = Number.isFinite(Number(bp.quantity)) ? Math.max(1, Number(bp.quantity)) : 1;
            const consumeFromStorage = (removeAmount: number) => {
              if (!bp.id || !character?.id) return;
              const currentQty = Number.isFinite(Number(bp.quantity)) ? Math.max(0, Number(bp.quantity)) : 1;
              const nextQty = Math.max(0, currentQty - removeAmount);
              ignoreExternalZainoUntilRef.current = Date.now() + 900;

              if (nextQty <= 0) {
                const nextList = zainoItemsRef.current.filter((it) => it.id !== bp.id);
                zainoItemsRef.current = nextList;
                setZainoItems(nextList);
                const promise = isClientConnected
                  ? deleteBackpackItemFromMaster(bp.id, character.id)
                  : actions.deleteCharacterBackpackItem(bp.id);
                promise
                  .then((res) => {
                    if (res?.success !== false) {
                      window.dispatchEvent(new CustomEvent('dnd-data-updated'));
                    } else {
                      console.error('Errore rimozione oggetto spostato dallo zaino:', res?.error);
                    }
                  })
                  .catch((err) => console.error('Errore rimozione oggetto spostato dallo zaino:', err));
              } else {
                const updatedBp: CharacterBackpackItem = { ...bp, quantity: nextQty };
                const nextList = zainoItemsRef.current.map((it) => (it.id === bp.id ? updatedBp : it));
                zainoItemsRef.current = nextList;
                setZainoItems(nextList);
                const promise = isClientConnected
                  ? upsertBackpackItemToMaster(updatedBp)
                  : actions.saveCharacterBackpackItem(updatedBp);
                promise
                  .then((res) => {
                    if (res?.success !== false) {
                      window.dispatchEvent(new CustomEvent('dnd-data-updated'));
                    } else {
                      console.error('Errore aggiornamento quantità oggetto nello zaino:', res?.error);
                    }
                  })
                  .catch((err) => console.error('Errore aggiornamento quantità oggetto nello zaino:', err));
              }
            };

            if (pickerContext.target === 'attack') {
              const dbMatch = findBestWeaponOrItemMatch(bp.name, compendiumCatalog);
              const computed = dbMatch
                ? computeWeaponAttackProfile(
                    dbMatch,
                    { stats: data.stats, proficiencyBonus: pb, proficiencies: data.proficiencies },
                    compendiumCatalog
                  )
                : null;
              updateField('attacks', [
                ...data.attacks,
                {
                  id: String(Date.now()),
                  name: bp.name,
                  bonus: computed?.bonus || '+',
                  damage: computed?.damage || bp.damage || '',
                  type: computed?.type || bp.properties || '',
                  notes: computed?.notes || bp.description || '',
                  mastery: normalizeWeaponMastery(bp.mastery) || computed?.mastery || '',
                  weight: bp.weight || computed?.weight || '',
                },
              ]);
              consumeFromStorage(1);
              toast({
                title: `"${bp.name}" spostato in Attacchi`,
                description: bpQty > 1 ? `Scalata 1 unità dall'inventario (rimangono ${bpQty - 1}).` : `Rimosso dall'inventario di origine.`,
              });
            } else if (pickerContext.target === 'weapon') {
              const dbMatch = findBestWeaponOrItemMatch(bp.name, compendiumCatalog);
              const computed = dbMatch
                ? computeWeaponEntryForSheet(
                    dbMatch,
                    { stats: data.stats, proficiencyBonus: pb, proficiencies: data.proficiencies },
                    compendiumCatalog
                  )
                : null;
              updateField('weapons', [
                ...(data.weapons || []),
                {
                  id: String(Date.now()),
                  name: bp.name,
                  bonus: computed?.bonus || '+',
                  properties: computed?.properties || bp.properties || '',
                  description: computed?.description || bp.description || '',
                  mastery: normalizeWeaponMastery(bp.mastery) || computed?.mastery || '',
                  weight: bp.weight || computed?.weight || '',
                },
              ]);
              consumeFromStorage(1);
              toast({
                title: `"${bp.name}" spostato in Armi`,
                description: bpQty > 1 ? `Scalata 1 unità dall'inventario (rimangono ${bpQty - 1}).` : `Rimosso dall'inventario di origine.`,
              });
            } else if (pickerContext.target === 'backpack') {
              const normTarget = bp.name.trim().toLowerCase();
              const existingIdx = data.backpack.findIndex(
                (b) => b.backpackItemId === bp.id || (!b.backpackItemId && (b.name || '').trim().toLowerCase() === normTarget)
              );
              if (existingIdx >= 0) {
                const list = [...data.backpack];
                const prevRow = list[existingIdx];
                const prevQty = Number.isFinite(Number(prevRow.quantity)) ? Math.max(0, Number(prevRow.quantity)) : 0;
                const nextQty = prevRow.backpackItemId === bp.id ? bpQty : prevQty + bpQty;
                list[existingIdx] = {
                  ...prevRow,
                  name: bp.name,
                  quantity: nextQty,
                  weight: bp.weight || prevRow.weight || '',
                  backpackItemId: undefined,
                };
                updateField('backpack', list);
              } else {
                updateField('backpack', [
                  ...data.backpack,
                  {
                    id: String(Date.now()),
                    name: bp.name,
                    quantity: bpQty,
                    weight: bp.weight || '',
                  },
                ]);
              }
              consumeFromStorage(bpQty);
              toast({
                title: `"${bp.name}" spostato in Scheda`,
                description: `Rimosso dall'inventario di origine.`,
              });
            } else if (pickerContext.target === 'consumable') {
              const normTarget = bp.name.trim().toLowerCase();
              const existingIdx = data.consumables.findIndex(
                (c) => c.backpackItemId === bp.id || (!c.backpackItemId && (c.name || '').trim().toLowerCase() === normTarget)
              );
              if (existingIdx >= 0) {
                const list = [...data.consumables];
                const prevRow = list[existingIdx];
                const prevQty =
                  typeof prevRow.quantity === 'number'
                    ? prevRow.quantity
                    : parseInt(String(prevRow.qty ?? '0'), 10) || 0;
                const nextQty = prevRow.backpackItemId === bp.id ? bpQty : prevQty + bpQty;
                list[existingIdx] = {
                  ...prevRow,
                  name: bp.name,
                  qty: String(nextQty),
                  quantity: nextQty,
                  desc: bp.description || prevRow.desc || '',
                  description: bp.description || prevRow.description || '',
                  charges: bp.charges != null ? String(bp.charges) : prevRow.charges || '',
                  weight: bp.weight || prevRow.weight || '',
                  backpackItemId: undefined,
                };
                updateField('consumables', list);
              } else {
                updateField('consumables', [
                  ...data.consumables,
                  {
                    id: String(Date.now()),
                    qty: String(bpQty),
                    quantity: bpQty,
                    name: bp.name,
                    desc: bp.description || '',
                    description: bp.description || '',
                    charges: bp.charges != null ? String(bp.charges) : '',
                    weight: bp.weight || '',
                  },
                ]);
              }
              consumeFromStorage(bpQty);
              toast({
                title: `"${bp.name}" spostato in Consumabili`,
                description: `Rimosso dall'inventario di origine.`,
              });
            } else if (pickerContext.target === 'armor') {
              updateField('armorDetails', {
                name: bp.name,
                bonus: bp.damage || '',
                desc: bp.description || bp.properties || '',
                weight: bp.weight || '',
              });
              consumeFromStorage(1);
              toast({
                title: `"${bp.name}" equipaggiato in Armatura`,
                description: bpQty > 1 ? `Scalata 1 unità dall'inventario (rimangono ${bpQty - 1}).` : `Rimosso dall'inventario di origine.`,
              });
            } else if (pickerContext.target === 'worn' && pickerContext.wornKey) {
              const slotDesc = bp.description || bp.properties || '';
              updateField(`wornEquipment.${pickerContext.wornKey}`, {
                name: bp.name,
                desc: slotDesc,
                description: slotDesc,
                weight: bp.weight || '',
                attuned: false,
              });
              consumeFromStorage(1);
              toast({
                title: `"${bp.name}" equipaggiato`,
                description: bpQty > 1 ? `Scalata 1 unità dall'inventario (rimangono ${bpQty - 1}).` : `Rimosso dall'inventario di origine.`,
              });
            }
          }}
        />
      )}
      <SheetInfoModal
        target={helpTarget}
        onClose={() => setHelpTarget(null)}
        campaignId={campaignId}
        manualRules={manualRules}
        compendia={{
          ...compendia,
          magicWeapons: compendiumCatalog.magicWeapons,
          allItems: compendiumCatalog.allItems,
        }}
        onNavigateToSection={onNavigateToSection}
        onRulesUpdated={() => {
          void refreshManualRules();
        }}
        onCompendiaUpdated={onCompendiaUpdated}
      />

      <AlertDialog open={showFirstSaveLockDialog} onOpenChange={setShowFirstSaveLockDialog}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md border-amber-500/40 bg-card/95 backdrop-blur-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 font-headline text-lg text-foreground">
              <Lock className="h-4 w-4 text-amber-400 shrink-0" />
              <span>Conferma Classe Definitiva ({activeTemplate.label})</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs sm:text-sm text-muted-foreground leading-relaxed text-left">
              Una volta salvata la scheda per la prima volta, la classe{' '}
              <strong className="text-foreground">{activeTemplate.label}</strong> verrà bloccata
              definitivamente e non potrà più essere cambiata.
              <br />
              <br />
              Tutti gli altri campi della scheda (statistiche, equipaggiamento, incantesimi,
              privilegi e note) resteranno sempre modificabili e salvabili in qualsiasi momento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel className="text-xs">Annulla</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowFirstSaveLockDialog(false);
                void performSave(true);
              }}
              className="text-xs font-semibold gap-1.5"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Conferma e Salva</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Popup dorato di Passaggio di Livello con spiegazione dettagliata dei benefici */}
      <Dialog open={showLevelUpPopup && Boolean(levelUpExplanation)} onOpenChange={setShowLevelUpPopup}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[90vh] overflow-hidden flex flex-col p-0 border-amber-400/70 bg-stone-950/95 text-stone-100 shadow-[0_0_50px_-10px_rgba(245,158,11,0.5)]">
          {levelUpExplanation && (
            <>
              <DialogHeader className="p-5 pb-4 border-b border-amber-500/30 bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-600/20 text-left space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-yellow-600 text-stone-950 flex items-center justify-center shadow-lg shrink-0">
                      <Crown className="h-5 w-5" />
                    </div>
                    <div>
                      <DialogTitle className="font-headline text-xl sm:text-2xl text-amber-200 tracking-wide">
                        Nuovo Livello Raggiunto!
                      </DialogTitle>
                      <DialogDescription className="text-xs text-amber-100/80">
                        {data.header.characterName || character?.name || 'Eroe'} • {levelUpExplanation.classLabel}
                      </DialogDescription>
                    </div>
                  </div>

                  {/* Grafica dorata: Livello precedente -> freccia -> Nuovo livello */}
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/45 border border-amber-400/50 shadow-inner">
                    <span className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold bg-amber-500/25 text-amber-200 border border-amber-400/60">
                      Liv. {levelUpExplanation.fromLevel}
                    </span>
                    <ArrowRight className="h-4 w-4 text-amber-300" />
                    <span className="inline-flex items-center rounded-md px-2.5 py-0.5 text-sm font-black bg-gradient-to-r from-amber-400 to-yellow-300 text-stone-950 shadow-sm">
                      Liv. {levelUpExplanation.toLevel}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-amber-400/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-100 leading-relaxed">
                  Il tuo personaggio ha accumulato abbastanza PX per salire al{' '}
                  <strong className="text-amber-300">{levelUpExplanation.toLevel}° livello</strong>!{' '}
                  Ti invitiamo ad aggiornare la tua scheda seguendo il riepilogo qui sotto e poi a premere{' '}
                  <strong className="text-amber-300">Salva Scheda</strong>.
                </div>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {/* Punti Ferita e Dadi Vita */}
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
                    <Heart className="h-4 w-4 text-rose-400" />
                    <span>Punti Ferita &amp; Dadi Vita ({levelUpExplanation.hitDie})</span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-200 leading-relaxed">
                    {levelUpExplanation.hpTip}
                  </p>
                </div>

                {/* Bonus Competenza, ASI/Talenti & Progressione Classe */}
                {levelUpExplanation.scalingImprovements.length > 0 && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      <span>Miglioramenti &amp; Progressione</span>
                    </div>
                    <ul className="space-y-1.5">
                      {levelUpExplanation.scalingImprovements.map((item, idx) => (
                        <li key={idx} className="text-xs sm:text-sm text-stone-200 leading-relaxed flex items-start gap-2">
                          <span className="text-amber-400 font-bold mt-0.5">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Nuovi Privilegi di Classe / Sottoclasse */}
                {levelUpExplanation.unlockedFeatures.length > 0 && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                      <Shield className="h-4 w-4 text-emerald-400" />
                      <span>Nuovi Privilegi Sbloccati ({levelUpExplanation.unlockedFeatures.length})</span>
                    </div>
                    <div className="space-y-2.5">
                      {levelUpExplanation.unlockedFeatures.map((feat) => (
                        <div
                          key={feat.id}
                          className="rounded-lg border border-emerald-500/25 bg-black/30 p-2.5 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-bold text-emerald-200">
                              {feat.title}
                            </span>
                            {feat.badge && (
                              <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300 bg-emerald-950/40">
                                {feat.badge}
                              </Badge>
                            )}
                          </div>
                          {feat.description ? (
                            <p className="text-xs text-stone-300 leading-relaxed whitespace-pre-line">
                              {feat.description}
                            </p>
                          ) : (
                            <p className="text-xs text-stone-400 italic">
                              Consulta la tua sottoclasse o i privilegi di livello {feat.level} nella sezione Privilegi.
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Incantesimi & Slot */}
                {levelUpExplanation.spellcastingSummary.length > 0 && (
                  <div className="rounded-xl border border-indigo-500/35 bg-indigo-950/20 p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-300">
                      <BookOpen className="h-4 w-4 text-indigo-400" />
                      <span>Incantesimi &amp; Slot</span>
                    </div>
                    <ul className="space-y-1.5">
                      {levelUpExplanation.spellcastingSummary.map((item, idx) => (
                        <li key={idx} className="text-xs sm:text-sm text-stone-200 leading-relaxed flex items-start gap-2">
                          <span className="text-indigo-400 font-bold mt-0.5">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Checklist Rapida */}
                <div className="rounded-xl border border-stone-700/70 bg-stone-900/60 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-300">
                    <CheckCircle2 className="h-4 w-4 text-amber-400" />
                    <span>Cosa aggiornare nella scheda</span>
                  </div>
                  <ul className="space-y-1.5">
                    {levelUpExplanation.checklist.map((step, idx) => (
                      <li key={idx} className="text-xs text-stone-300 leading-relaxed flex items-start gap-2">
                        <span className="text-amber-400 font-mono text-[11px] font-bold">{idx + 1}.</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <DialogFooter className="p-4 border-t border-amber-500/30 bg-stone-900/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowLevelUpPopup(false);
                    void performSave(false);
                  }}
                  disabled={isSaving}
                  className="text-xs border-amber-500/40 text-amber-200 hover:bg-amber-950/60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                  Scheda già aggiornata (Salva)
                </Button>
                <Button
                  type="button"
                  onClick={() => setShowLevelUpPopup(false)}
                  className="text-xs font-bold bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-stone-950 shadow-md"
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                  Aggiorna ora la scheda
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modale rapida: Aggiungi Arma non riconosciuta al Database (Armeria) */}
      <Dialog
        open={Boolean(createWeaponDialog)}
        onOpenChange={(open) => {
          if (!open) setCreateWeaponDialog(null);
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-lg max-h-[92dvh] flex flex-col p-0 overflow-hidden border-amber-500/40">
          {createWeaponDialog && (
            <>
              <DialogHeader className="shrink-0 p-4 sm:p-5 border-b bg-muted/20 text-left">
                <DialogTitle className="flex items-center gap-2 font-headline text-lg">
                  <PlusCircle className="h-5 w-5 text-amber-400 shrink-0" />
                  <span>Aggiungi Arma al Database</span>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Salva questa arma nell&apos;Armeria della campagna per poterla riutilizzare e compilare automaticamente in futuro.
                </DialogDescription>
              </DialogHeader>

              <div
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3 text-xs"
                style={{ WebkitOverflowScrolling: 'touch' }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">Nome Arma *</label>
                    <input
                      value={createWeaponDialog.name}
                      onChange={(e) =>
                        setCreateWeaponDialog((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                      }
                      className={inputClass}
                      placeholder="Es. Lancia del Crepuscolo"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">Categoria / Tipo</label>
                    <select
                      value={createWeaponDialog.category}
                      onChange={(e) =>
                        setCreateWeaponDialog((prev) => (prev ? { ...prev, category: e.target.value } : prev))
                      }
                      className={inputClass}
                    >
                      <option value="Arma semplice in mischia">Arma semplice in mischia</option>
                      <option value="Arma semplice a distanza">Arma semplice a distanza</option>
                      <option value="Arma da guerra in mischia">Arma da guerra in mischia</option>
                      <option value="Arma da guerra a distanza">Arma da guerra a distanza</option>
                      <option value="Arma magica">Arma magica</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">Danno e Tipo</label>
                    <input
                      value={createWeaponDialog.damage}
                      onChange={(e) =>
                        setCreateWeaponDialog((prev) => (prev ? { ...prev, damage: e.target.value } : prev))
                      }
                      className={inputClass}
                      placeholder="Es. 1d8 tagliente"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">Peso (Kg)</label>
                    <input
                      value={createWeaponDialog.weight}
                      onChange={(e) =>
                        setCreateWeaponDialog((prev) => (prev ? { ...prev, weight: e.target.value } : prev))
                      }
                      className={inputClass}
                      placeholder="Es. 1,5 kg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">Padronanza 5e</label>
                    <select
                      value={createWeaponDialog.mastery}
                      onChange={(e) =>
                        setCreateWeaponDialog((prev) => (prev ? { ...prev, mastery: e.target.value } : prev))
                      }
                      className={inputClass}
                    >
                      <option value="">Nessuna</option>
                      {WEAPON_MASTERY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.label}>
                          {opt.label} ({opt.englishName})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {getWeaponMasteryInfo(createWeaponDialog.mastery) && (
                  <div className="rounded-md border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-[11px] text-emerald-200">
                    <strong>{getWeaponMasteryInfo(createWeaponDialog.mastery)!.label}:</strong>{' '}
                    {getWeaponMasteryInfo(createWeaponDialog.mastery)!.description}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">Proprietà</label>
                    <input
                      value={createWeaponDialog.properties}
                      onChange={(e) =>
                        setCreateWeaponDialog((prev) => (prev ? { ...prev, properties: e.target.value } : prev))
                      }
                      className={inputClass}
                      placeholder="Es. Accurata, Leggera, Lancio (6/18)"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-muted-foreground">Costo</label>
                    <input
                      value={createWeaponDialog.cost}
                      onChange={(e) =>
                        setCreateWeaponDialog((prev) => (prev ? { ...prev, cost: e.target.value } : prev))
                      }
                      className={inputClass}
                      placeholder="Es. 15 mo"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">Rarità</label>
                  <select
                    value={createWeaponDialog.rarity}
                    onChange={(e) =>
                      setCreateWeaponDialog((prev) => (prev ? { ...prev, rarity: e.target.value } : prev))
                    }
                    className={inputClass}
                  >
                    <option value="Comune">Comune</option>
                    <option value="Non comune">Non comune</option>
                    <option value="Rara">Rara</option>
                    <option value="Molto rara">Molto rara</option>
                    <option value="Leggendaria">Leggendaria</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">Descrizione / Note</label>
                  <textarea
                    value={createWeaponDialog.description}
                    onChange={(e) =>
                      setCreateWeaponDialog((prev) => (prev ? { ...prev, description: e.target.value } : prev))
                    }
                    className={cn(inputClass, 'min-h-[80px]')}
                    placeholder="Descrivi caratteristiche speciali o aspetti narrativi..."
                  />
                </div>
              </div>

              <DialogFooter className="shrink-0 p-4 border-t bg-muted/15 gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCreateWeaponDialog(null)}
                  disabled={isSavingNewWeapon}
                >
                  Annulla
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveNewWeaponToDb}
                  disabled={isSavingNewWeapon || !createWeaponDialog.name.trim()}
                  className="gap-1.5"
                >
                  {isSavingNewWeapon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Salva in Armeria &amp; Compila
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <QuiverModal
        quiver={backpackQuivers.find((q) => q.id === activeQuiverId) || null}
        allQuivers={backpackQuivers}
        catalog={compendiumCatalog}
        inputClass={inputClass}
        onClose={() => setActiveQuiverId(null)}
        onUpdate={handleUpdateQuiver}
        onDelete={handleDeleteQuiver}
        onTransferAmmo={handleTransferQuiverAmmo}
      />
    </div>
  );
}
