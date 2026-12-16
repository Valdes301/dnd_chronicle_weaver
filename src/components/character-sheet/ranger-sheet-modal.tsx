'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import {
  RangerSheetData,
  getDefaultRangerSheetData,
  calcStatMod,
  calcProficiencyBonus,
} from '@/lib/character-sheet-types';
import type { CharacterBackpackItem, PlayerCharacter } from '@/lib/types';
import * as actions from '@/lib/platform/client-actions';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { isPlayerMode } from '@/lib/pin-storage';
import { useToast } from '@/hooks/use-toast';
import { BackpackPickerModal } from '@/components/character-sheet/backpack-picker-modal';
import {
  Save,
  Plus,
  Minus,
  Trash2,
  X,
  Compass,
  Sparkles,
  PawPrint,
  Loader2,
  Star,
  Upload,
  User,
  Check,
  Package,
} from 'lucide-react';
import { cn } from '@/lib/utils';

function decrementChargeString(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const m = trimmed.match(/(\d+)/);
  if (!m) return trimmed;
  const curr = parseInt(m[1], 10);
  const next = Math.max(0, curr - 1);
  return trimmed.replace(m[1], String(next));
}

interface RangerSheetModalProps {
  character: PlayerCharacter;
  campaignId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onCharacterUpdated?: (updated: PlayerCharacter) => void;
}

export function RangerSheetModal({
  character,
  campaignId,
  isOpen,
  onOpenChange,
  onCharacterUpdated,
}: RangerSheetModalProps) {
  const { toast } = useToast();
  const {
    isClientConnected,
    submitPlayerCharacterToMaster,
    upsertBackpackItemToMaster,
    remoteSnapshot,
    localDeviceId,
  } = useLiveSession();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'page1' | 'page2' | 'page3' | 'page4'>('page1');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isUploadingImg, setIsUploadingImg] = useState(false);
  const [pickerContext, setPickerContext] = useState<{
    target: 'attack' | 'backpack' | 'consumable' | 'armor' | 'worn';
    wornKey?: string;
    wornLabel?: string;
  } | null>(null);

  const zainoItemsRef = useRef<CharacterBackpackItem[]>([]);
  const syncTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingSyncPayloadsRef = useRef<
    Record<string, { item: CharacterBackpackItem; patch: { quantity?: number; charges?: string | null } }>
  >({});
  const ignoreExternalZainoUntilRef = useRef<number>(0);

  const [data, setData] = useState<RangerSheetData>(() => {
    if (character.sheetData) {
      try {
        const parsed = JSON.parse(character.sheetData);
        if (parsed.header && parsed.rangerFeatures) {
          return parsed as RangerSheetData;
        }
      } catch (e) {
        console.warn('Errore parsing sheetData, utilizzo default Ranger:', e);
      }
    }
    return getDefaultRangerSheetData(character);
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (character.sheetData) {
      try {
        const parsed = JSON.parse(character.sheetData);
        if (parsed.header && parsed.rangerFeatures) {
          setData(parsed as RangerSheetData);
          return;
        }
      } catch (e) {
        console.warn('Errore parsing sheetData su cambio character:', e);
      }
    }
    setData(getDefaultRangerSheetData(character));
  }, [character]);

  const reconcileSheetWithZaino = useCallback((bpList: CharacterBackpackItem[]) => {
    zainoItemsRef.current = bpList;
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
        const currQty = typeof c.quantity === 'number' ? c.quantity : parseInt(String(c.qty ?? '0'), 10) || 0;
        const targetQty = typeof match.quantity === 'number' ? match.quantity : currQty;
        const targetCharges = match.charges !== undefined && match.charges !== null ? match.charges : c.charges;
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
    if (!isOpen) return;
    void loadAndReconcileZaino();
  }, [isOpen, loadAndReconcileZaino]);

  useEffect(() => {
    if (!isOpen) return;
    const handleExternalUpdate = () => {
      void loadAndReconcileZaino();
    };
    window.addEventListener('dnd-data-updated', handleExternalUpdate);
    return () => window.removeEventListener('dnd-data-updated', handleExternalUpdate);
  }, [isOpen, loadAndReconcileZaino]);

  useEffect(() => {
    const timers = syncTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);

  const persistBackpackPatch = useCallback(
    async (targetItem: CharacterBackpackItem, patch: { quantity?: number; charges?: string | number | null }) => {
      const updatedItem = {
        ...targetItem,
        campaignId: targetItem.campaignId || campaignId,
        characterId: targetItem.characterId || character.id || '',
        name: targetItem.name || 'Oggetto',
        ...(typeof patch.quantity === 'number' ? { quantity: Math.max(0, patch.quantity) } : {}),
        ...(patch.charges !== undefined ? { charges: patch.charges } : {}),
      };
      zainoItemsRef.current = zainoItemsRef.current.map((b) => (b.id === updatedItem.id ? updatedItem : b));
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
    [isClientConnected, upsertBackpackItemToMaster, campaignId, character.id]
  );

  const findLinkedZainoItem = useCallback((backpackItemId?: string, name?: string): CharacterBackpackItem | undefined => {
    const list = zainoItemsRef.current;
    if (backpackItemId) {
      const byId = list.find((b) => b.id === backpackItemId);
      if (byId) return byId;
    }
    const norm = (name || '').trim().toLowerCase();
    if (!norm) return undefined;
    const matches = list.filter((b) => (b.name || '').trim().toLowerCase() === norm);
    return matches.length === 1 ? matches[0] : undefined;
  }, []);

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

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen || !mounted) return null;

  const level = Number(data.header.level) || 1;
  const pb = data.proficiencyBonus || calcProficiencyBonus(level);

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
    if (skillState?.mastery) {
      bonus += pb * 2;
    } else if (skillState?.prof) {
      bonus += pb;
    }
    return formatMod(bonus);
  };

  const getSaveBonus = (baseMod: number, isProf: boolean) => {
    return formatMod(baseMod + (isProf ? pb : 0));
  };

  const spellDC = data.spellcasting.spellSaveDCOverride
    ? data.spellcasting.spellSaveDCOverride
    : 8 + pb + wisMod;
  const spellAtkBonus = data.spellcasting.spellAttackBonusOverride
    ? data.spellcasting.spellAttackBonusOverride
    : formatMod(pb + wisMod);

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      // Flush pending debounced sheet -> zaino updates and diff check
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
          const nextCharges = c.charges ?? null;
          if (linked.quantity !== nextQty || (linked.charges ?? null) !== nextCharges) {
            await persistBackpackPatch(linked, { quantity: nextQty, charges: nextCharges });
          }
        }
      }

      const devId = localDeviceId || (typeof window !== 'undefined' ? localStorage.getItem('dnd_device_id') || undefined : undefined);
      const isPlayer = isPlayerMode();
      const payload: Partial<PlayerCharacter> = {
        ...character,
        campaignId,
        id: character.id,
        name: data.header.characterName || character.name,
        race: data.header.species || character.race,
        class: 'Ranger',
        archetype: data.header.specialization || character.archetype,
        level: Number(data.header.level) || character.level,
        hitPoints: Number(data.hp.max) || character.hitPoints,
        armorClass: Number(data.armorClass) || character.armorClass,
        strength: Number(data.stats.strength),
        dexterity: Number(data.stats.dexterity),
        constitution: Number(data.stats.constitution),
        intelligence: Number(data.stats.intelligence),
        wisdom: Number(data.stats.wisdom),
        charisma: Number(data.stats.charisma),
        background: data.header.background || character.background,
        experiencePoints: parseInt(data.header.xp, 10) || character.experiencePoints || 0,
        sheetData: JSON.stringify(data),
        ...(isPlayer || isClientConnected ? { ownerDeviceId: character.ownerDeviceId || devId } : {}),
      };

      const res = isClientConnected
        ? await submitPlayerCharacterToMaster({
            ...payload,
            name: payload.name || character.name || 'Ranger',
          })
        : await actions.savePlayerCharacter(payload);

      if (res && res.success) {
        setSaveSuccess(true);
        toast({
          title: isClientConnected ? 'Scheda inviata al Master!' : 'Scheda salvata!',
          description: isClientConnected
            ? `I dati di ${data.header.characterName || 'Ranger'} sono stati aggiornati sul tavolo del Master.`
            : `Tutti i dati di ${data.header.characterName || 'Ranger'} sono stati aggiornati.`,
        });
        if (onCharacterUpdated) {
          onCharacterUpdated({
            ...character,
            ...payload,
            sheetData: JSON.stringify(data),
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

  const updateField = (path: string, val: any) => {
    setData((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      const parts = path.split('.');
      let current = copy;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!current[parts[i]]) current[parts[i]] = {};
        current = current[parts[i]];
      }
      current[parts[parts.length - 1]] = val;
      return copy;
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImg(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const res = await actions.uploadGenericImage(
          event.target?.result as string,
          data.header.characterName || 'ranger'
        );
        if (res.success && res.data) {
          updateField('appearance.portraitUrl', res.data.url);
          toast({ title: 'Ritratto caricato!' });
        }
      } catch (err: any) {
        toast({ title: 'Errore upload', description: err.message, variant: 'destructive' });
      } finally {
        setIsUploadingImg(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const modalContent = (
    <div
      style={{ colorScheme: 'light' }}
      className="fixed inset-0 z-[999999] w-screen h-[100dvh] bg-white text-[#111111] flex flex-col overflow-hidden font-serif select-text"
    >
      {/* ========================================================================= */}
      {/* 1. SLIM TOP BAR: SCHEDE 1 2 3 4 + SALVA + CHIUDI (NESSUN SCORRIMENTO TABS) */}
      {/* ========================================================================= */}
      <div className="h-11 bg-[#1c1917] text-white px-2 sm:px-4 flex items-center justify-between border-b border-black shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-1 bg-red-900 text-white px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0">
            <span>5r 2024</span>
          </div>
          <span className="text-xs sm:text-sm font-bold text-amber-300 truncate hidden xs:inline max-w-[120px] sm:max-w-none">
            {data.header.characterName || 'Ranger'}
          </span>
        </div>

        {/* 4 TAB PULSANTI DIRETTI: TUTTI VISIBILI SU SMARTPHONE */}
        <div className="grid grid-cols-4 gap-1 max-w-[420px] flex-1 mx-1 sm:mx-3">
          {[
            { id: 'page1', num: '1', short: 'Core', label: '1. Core & Privilegi' },
            { id: 'page2', num: '2', short: 'Equip', label: '2. Equipaggiamento' },
            { id: 'page3', num: '3', short: 'Magie', label: '3. Incantesimi' },
            { id: 'page4', num: '4', short: 'Bestia', label: '4. Compagno & BG' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                'py-1 px-1 rounded text-center text-[10px] sm:text-xs font-bold transition-all truncate border',
                activeTab === tab.id
                  ? 'bg-red-700 text-white border-red-500 shadow'
                  : 'bg-stone-800 text-stone-300 border-stone-700 hover:bg-stone-700'
              )}
            >
              <span className="sm:hidden">{tab.num}. {tab.short}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* SALVA + CHIUDI */}
        <div className="flex items-center gap-1 shrink-0">
          <Button
            onClick={handleSave}
            disabled={isSaving}
            size="sm"
            className={cn(
              'h-7 px-2 sm:px-3 font-bold text-[11px] gap-1 shadow transition-all',
              saveSuccess
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-amber-600 hover:bg-amber-500 text-stone-950'
            )}
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : saveSuccess ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span className="hidden xs:inline">{saveSuccess ? 'Salvato!' : 'Salva'}</span>
          </Button>
          <button
            onClick={() => onOpenChange(false)}
            className="h-7 w-7 rounded flex items-center justify-center bg-stone-800 hover:bg-red-800 text-stone-300 hover:text-white transition-all ml-0.5 cursor-pointer"
            title="Chiudi Scheda"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. AREA FOGLIO SCHEDA JIMBOJAMBO (100% LARGHEZZA, NESSUN BORDO ESTERNO SPRECATO) */}
      {/* ========================================================================= */}
      <div className="flex-1 overflow-y-auto bg-white p-1 sm:p-4 text-stone-900">
        <div className="w-full max-w-[1100px] mx-auto bg-white flex flex-col gap-2.5">
          
          {/* ========================================================================= */}
          {/* PAGINA 1: CORE & PRIVILEGI RANGER 2024 */}
          {/* ========================================================================= */}
          {activeTab === 'page1' && (
            <div className="flex flex-col gap-2">
              {/* TESTATA SUPERIORE: LOGO ROSSO D&D + NOME PERSONAGGIO + RANGER */}
              <div className="border-2 border-black p-1.5 sm:p-2 bg-stone-50">
                <div className="flex items-center justify-between border-b border-black pb-1 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base sm:text-2xl font-black tracking-tight text-[#ba160c] font-serif leading-none">
                      DUNGEONS & DRAGONS
                    </span>
                    <span className="text-[9px] sm:text-xs font-bold text-black border border-black px-1 leading-tight">
                      5r 2024
                    </span>
                  </div>
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-stone-700">
                    BY JIMBOJAMBO
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  {/* Campi Anagrafica */}
                  <div className="md:col-span-5 grid grid-cols-3 gap-1 text-[9px]">
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Giocatore</span>
                      <input
                        value={data.header.playerName}
                        onChange={(e) => updateField('header.playerName', e.target.value)}
                        className="w-full border-b border-black bg-white px-1 py-0.5 text-[11px] font-semibold text-black focus:outline-none"
                        placeholder="Nome"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Allineamento</span>
                      <input
                        value={data.header.alignment}
                        onChange={(e) => updateField('header.alignment', e.target.value)}
                        className="w-full border-b border-black bg-white px-1 py-0.5 text-[11px] font-semibold text-black focus:outline-none"
                        placeholder="NB"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Background</span>
                      <input
                        value={data.header.background}
                        onChange={(e) => updateField('header.background', e.target.value)}
                        className="w-full border-b border-black bg-white px-1 py-0.5 text-[11px] font-semibold text-black focus:outline-none"
                        placeholder="Guida"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Specie</span>
                      <input
                        value={data.header.species}
                        onChange={(e) => updateField('header.species', e.target.value)}
                        className="w-full border-b border-black bg-white px-1 py-0.5 text-[11px] font-semibold text-black focus:outline-none"
                        placeholder="Elfo"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Taglia</span>
                      <input
                        value={data.header.size}
                        onChange={(e) => updateField('header.size', e.target.value)}
                        className="w-full border-b border-black bg-white px-1 py-0.5 text-[11px] font-semibold text-black focus:outline-none"
                        placeholder="Media"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">XP</span>
                      <input
                        value={data.header.xp}
                        onChange={(e) => updateField('header.xp', e.target.value)}
                        className="w-full border-b border-black bg-white px-1 py-0.5 text-[11px] font-semibold text-black focus:outline-none"
                        placeholder="0"
                      />
                    </div>
                  </div>

                  {/* Nome Personaggio al Centro */}
                  <div className="md:col-span-4 border border-black p-1 bg-white text-center rounded">
                    <span className="block text-[8px] font-bold uppercase text-stone-600 tracking-wider">
                      NOME DEL PERSONAGGIO
                    </span>
                    <input
                      value={data.header.characterName}
                      onChange={(e) => updateField('header.characterName', e.target.value)}
                      className="w-full bg-transparent text-center font-bold text-sm sm:text-base border-b border-stone-300 focus:outline-none font-serif text-black"
                      placeholder="Nome del Ranger..."
                    />
                  </div>

                  {/* Ranger & Livello a Destra */}
                  <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2 border-t md:border-t-0 md:border-l md:border-black pt-1 md:pt-0 md:pl-2">
                    <div className="text-left md:text-right">
                      <div className="flex items-center gap-1 justify-start md:justify-end">
                        <Compass className="h-4 w-4 text-emerald-800 shrink-0" />
                        <span className="text-lg sm:text-xl font-black tracking-widest font-serif text-black leading-none">
                          RANGER
                        </span>
                      </div>
                      <div className="mt-0.5">
                        <span className="block text-[7.5px] font-bold uppercase text-stone-600">
                          Specializzazione
                        </span>
                        <input
                          value={data.header.specialization}
                          onChange={(e) => updateField('header.specialization', e.target.value)}
                          className="w-28 md:w-32 text-left md:text-right border-b border-black bg-transparent text-[11px] font-semibold focus:outline-none"
                          placeholder="Sottoclasse..."
                        />
                      </div>
                    </div>

                    <div className="border-2 border-black bg-stone-100 rounded-b-lg p-1 text-center min-w-12">
                      <span className="block text-[7.5px] font-bold uppercase tracking-wider text-stone-700">
                        LIVELLO
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={data.header.level}
                        onChange={(e) => updateField('header.level', parseInt(e.target.value, 10) || 1)}
                        className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none p-0 text-black"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGA 2: COLONNA ISPIRAZIONE/COMPETENZE + 6 STATISTICHE */}
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5">
                {/* 1. ISPIRAZIONE / COMPETENZA / PERCEZIONE / VELOCITÀ / COMPETENZE */}
                <div className="col-span-2 sm:col-span-1 border-2 border-black p-1 flex flex-col justify-between gap-1 text-[9px] bg-stone-50">
                  <div className="grid grid-cols-2 sm:grid-cols-1 gap-1">
                    {/* Ispirazione Eroica */}
                    <div className="border border-black p-1 text-center bg-white flex items-center justify-between sm:block">
                      <span className="text-[7.5px] font-bold uppercase block">Ispirazione</span>
                      <button
                        type="button"
                        onClick={() => updateField('heroicInspiration', !data.heroicInspiration)}
                        className="h-5 w-5 border border-black rounded mx-auto flex items-center justify-center cursor-pointer"
                      >
                        {data.heroicInspiration && <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-600" />}
                      </button>
                    </div>

                    {/* Competenza */}
                    <div className="border border-black p-1 text-center bg-white flex items-center justify-between sm:block">
                      <span className="text-[7.5px] font-bold uppercase block">Competenza</span>
                      <span className="text-sm font-black font-mono leading-none block">+{pb}</span>
                    </div>

                    {/* Percezione Passiva */}
                    <div className="border border-black p-1 text-center bg-white flex items-center justify-between sm:block">
                      <span className="text-[7.5px] font-bold uppercase block">Perc. Passiva</span>
                      <span className="text-xs font-black font-mono leading-none block">
                        {10 + wisMod + (data.skills.perception.prof ? pb : 0) + (data.skills.perception.mastery ? pb : 0)}
                      </span>
                    </div>

                    {/* Velocità */}
                    <div className="border border-black p-1 text-center bg-white flex items-center justify-between sm:block">
                      <span className="text-[7.5px] font-bold uppercase block">Velocità</span>
                      <input
                        value={data.speed}
                        onChange={(e) => updateField('speed', e.target.value)}
                        className="w-full text-center text-xs font-bold bg-transparent border-0 focus:outline-none p-0"
                        placeholder="9m"
                      />
                    </div>
                  </div>

                  {/* Competenze Armature & Armi */}
                  <div className="border border-black p-1 text-[8.5px] bg-white space-y-0.5">
                    <span className="block font-bold uppercase text-[7.5px] border-b border-black pb-0.5 text-center">
                      Competenze
                    </span>
                    <div className="grid grid-cols-2 gap-0.5">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={data.proficiencies.armor.light}
                          onChange={(e) => updateField('proficiencies.armor.light', e.target.checked)}
                          className="h-2.5 w-2.5 accent-black"
                        />
                        <span>Leg.</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={data.proficiencies.armor.medium}
                          onChange={(e) => updateField('proficiencies.armor.medium', e.target.checked)}
                          className="h-2.5 w-2.5 accent-black"
                        />
                        <span>Med.</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={data.proficiencies.armor.heavy}
                          onChange={(e) => updateField('proficiencies.armor.heavy', e.target.checked)}
                          className="h-2.5 w-2.5 accent-black"
                        />
                        <span>Pes.</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={data.proficiencies.armor.shields}
                          onChange={(e) => updateField('proficiencies.armor.shields', e.target.checked)}
                          className="h-2.5 w-2.5 accent-black"
                        />
                        <span>Scudi</span>
                      </label>
                    </div>

                    <div className="pt-0.5 border-t border-stone-200">
                      <span className="block font-bold text-[7.5px]">Armi:</span>
                      <div className="flex gap-1.5">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={data.proficiencies.weapons.simple}
                            onChange={(e) => updateField('proficiencies.weapons.simple', e.target.checked)}
                            className="h-2.5 w-2.5 accent-black"
                          />
                          <span>Sempl.</span>
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={data.proficiencies.weapons.martial}
                            onChange={(e) => updateField('proficiencies.weapons.martial', e.target.checked)}
                            className="h-2.5 w-2.5 accent-black"
                          />
                          <span>Marz.</span>
                        </label>
                      </div>
                    </div>

                    <div className="pt-0.5 border-t border-stone-200">
                      <span className="block font-bold text-[7.5px]">Strumenti:</span>
                      <input
                        value={data.proficiencies.tools}
                        onChange={(e) => updateField('proficiencies.tools', e.target.value)}
                        className="w-full text-[8.5px] bg-transparent border-b border-stone-300 focus:outline-none"
                        placeholder="Navigatore..."
                      />
                    </div>
                  </div>
                </div>

                {/* 6 CARATTERISTICHE (FOR, DES, COS, INT, SAG, CAR) */}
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

                  return (
                    <div
                      key={key}
                      className="border-2 border-black rounded p-1 flex flex-col justify-between bg-stone-50"
                    >
                      {/* BARRACCA CON NOME & MODIFICATORE */}
                      <div className="text-center border-b border-black pb-0.5">
                        <span className="block font-black text-[9px] tracking-wider uppercase text-black font-serif leading-none">
                          {label}
                        </span>
                        <div className="my-0.5 flex justify-center">
                          <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-full border-2 border-black bg-white flex items-center justify-center text-sm font-black font-mono shadow-inner text-black">
                            {formatMod(mod)}
                          </div>
                        </div>
                        <div className="flex items-center justify-center gap-0.5 text-[8.5px] font-bold">
                          <span>Pt:</span>
                          <input
                            type="number"
                            value={statVal}
                            onChange={(e) =>
                              updateField(`stats.${key}`, parseInt(e.target.value, 10) || 10)
                            }
                            className="w-7 text-center font-bold bg-white border border-black rounded h-4 text-[9px] text-black"
                          />
                        </div>
                      </div>

                      {/* TIRO SALVEZZA & ABILITÀ */}
                      <div className="mt-0.5 space-y-0.5 text-[8.5px]">
                        {/* TIRO SALVEZZA */}
                        <label className="flex items-center justify-between border-b border-stone-300 pb-0.5 cursor-pointer">
                          <div className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={isSaveProf}
                              onChange={(e) =>
                                updateField(`savingThrows.${saveKey}`, e.target.checked)
                              }
                              className="h-2.5 w-2.5 accent-black"
                            />
                            <span className="font-bold uppercase text-[7.5px]">TS</span>
                          </div>
                          <span className="font-mono font-bold text-[8.5px]">{getSaveBonus(mod, isSaveProf)}</span>
                        </label>

                        {/* LISTA ABILITÀ */}
                        {skills.map(({ key: skillKey, label: skillLabel }) => {
                          const s = (data.skills as any)[skillKey] || { prof: false, mastery: false };
                          return (
                            <div
                              key={skillKey}
                              className="flex items-center justify-between py-0.5 border-b border-stone-200"
                            >
                              <div className="flex items-center gap-1 min-w-0">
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
                                    'h-2.5 w-2.5 rounded-full border border-black flex items-center justify-center text-[7px] font-bold shrink-0 cursor-pointer',
                                    s.mastery
                                      ? 'bg-black text-white'
                                      : s.prof
                                      ? 'bg-stone-500 text-white'
                                      : 'bg-white'
                                  )}
                                  title="Clicca: Vuoto -> Competenza -> Maestria"
                                >
                                  {s.mastery ? '★' : s.prof ? '✓' : ''}
                                </button>
                                <span className="truncate text-[8px] leading-tight">{skillLabel}</span>
                              </div>
                              <span className="font-mono font-bold text-[8.5px] shrink-0">
                                {getSkillBonus(mod, s)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* RIGA 3: COMBATTIMENTO (INIZIATIVA, CA, PUNTI FERITA, DADI VITA, INDEBOLIMENTO, TS MORTE) */}
              <div className="border-2 border-black p-1.5 bg-stone-50 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-12 gap-1.5">
                {/* Iniziativa */}
                <div className="md:col-span-2 border border-black bg-white rounded p-1 text-center flex flex-col justify-between">
                  <span className="text-[7.5px] font-bold uppercase">Iniziativa</span>
                  <input
                    value={data.initiative || formatMod(dexMod)}
                    onChange={(e) => updateField('initiative', e.target.value)}
                    className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none p-0 text-black"
                  />
                  <span className="text-[7px] text-stone-500">Des: {formatMod(dexMod)}</span>
                </div>

                {/* CA (Classe Armatura) */}
                <div className="md:col-span-2 border border-black bg-white rounded p-1 text-center flex flex-col justify-between">
                  <span className="text-[7.5px] font-bold uppercase">CA</span>
                  <input
                    type="number"
                    value={data.armorClass}
                    onChange={(e) => updateField('armorClass', parseInt(e.target.value, 10) || 10)}
                    className="w-full text-center text-lg font-black bg-transparent border-0 focus:outline-none p-0 text-black"
                  />
                  <span className="text-[7px] font-bold text-stone-600">Scudo (+2)</span>
                </div>

                {/* Punti Ferita */}
                <div className="col-span-2 md:col-span-4 border border-black bg-white rounded p-1 flex flex-col justify-between">
                  <span className="text-[7.5px] font-bold uppercase text-center border-b border-black pb-0.5">
                    Punti Ferita
                  </span>
                  <div className="grid grid-cols-3 gap-1 text-center py-0.5">
                    <div>
                      <span className="text-[7px] font-bold uppercase block text-stone-600">Max</span>
                      <input
                        type="number"
                        value={data.hp.max}
                        onChange={(e) => updateField('hp.max', parseInt(e.target.value, 10) || 10)}
                        className="w-full text-center font-bold text-xs border-b border-stone-300 bg-transparent focus:outline-none text-black"
                      />
                    </div>
                    <div>
                      <span className="text-[7px] font-bold uppercase block text-stone-600">Attuali</span>
                      <input
                        type="number"
                        value={data.hp.current}
                        onChange={(e) => updateField('hp.current', parseInt(e.target.value, 10) || 0)}
                        className="w-full text-center font-black text-xs text-red-700 border-b border-stone-300 bg-transparent focus:outline-none"
                      />
                    </div>
                    <div>
                      <span className="text-[7px] font-bold uppercase block text-stone-600">Temp</span>
                      <input
                        type="number"
                        value={data.hp.temp}
                        onChange={(e) => updateField('hp.temp', parseInt(e.target.value, 10) || 0)}
                        className="w-full text-center font-bold text-xs border-b border-stone-300 bg-transparent focus:outline-none text-black"
                      />
                    </div>
                  </div>
                  <div className="border-t border-stone-200 pt-0.5">
                    <input
                      value={data.hp.conditions}
                      onChange={(e) => updateField('hp.conditions', e.target.value)}
                      className="w-full text-[8px] bg-transparent focus:outline-none text-black"
                      placeholder="Condizioni & Pericoli..."
                    />
                  </div>
                </div>

                {/* Dadi Vita */}
                <div className="md:col-span-2 border border-black bg-white rounded p-1 text-center flex flex-col justify-between">
                  <span className="text-[7.5px] font-bold uppercase">Dadi Vita</span>
                  <div className="text-xs font-black text-[#ba160c]">d10</div>
                  <div className="grid grid-cols-2 gap-1 text-[7.5px] border-t border-stone-200 pt-0.5">
                    <div>
                      <span>Tot:</span>
                      <input
                        type="number"
                        value={data.hitDice.total}
                        onChange={(e) => updateField('hitDice.total', parseInt(e.target.value, 10) || level)}
                        className="w-full text-center font-bold bg-transparent border-0 text-black p-0"
                      />
                    </div>
                    <div>
                      <span>Spesi:</span>
                      <input
                        type="number"
                        value={data.hitDice.spent}
                        onChange={(e) => updateField('hitDice.spent', parseInt(e.target.value, 10) || 0)}
                        className="w-full text-center font-bold bg-transparent border-0 text-black p-0"
                      />
                    </div>
                  </div>
                </div>

                {/* Indebolimento & TS Morte */}
                <div className="md:col-span-2 border border-black bg-white rounded p-1 flex flex-col justify-between text-[7.5px]">
                  {/* Livelli Indebolimento 2024 */}
                  <div>
                    <span className="font-bold uppercase block text-center">Indebolimento</span>
                    <div className="flex justify-between mt-0.5 px-0.5">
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
                            'h-3.5 w-3.5 rounded-full border border-black text-[7px] font-bold flex items-center justify-center cursor-pointer',
                            data.exhaustionLevel >= num ? 'bg-black text-white' : 'bg-white text-black'
                          )}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* TS vs Morte */}
                  <div className="border-t border-stone-200 pt-0.5">
                    <span className="font-bold uppercase block text-center">TS Morte</span>
                    <div className="flex justify-between items-center px-0.5 mt-0.5">
                      <span className="font-bold text-emerald-800">S:</span>
                      <div className="flex gap-1">
                        {[0, 1, 2].map((idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              const curr = data.deathSaves.successes;
                              updateField('deathSaves.successes', curr === idx + 1 ? idx : idx + 1);
                            }}
                            className={cn(
                              'h-2.5 w-2.5 rotate-45 border border-black cursor-pointer',
                              data.deathSaves.successes > idx ? 'bg-emerald-600' : 'bg-white'
                            )}
                          />
                        ))}
                      </div>
                      <span className="font-bold text-red-800 ml-1">F:</span>
                      <div className="flex gap-1">
                        {[0, 1, 2].map((idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              const curr = data.deathSaves.failures;
                              updateField('deathSaves.failures', curr === idx + 1 ? idx : idx + 1);
                            }}
                            className={cn(
                              'h-2.5 w-2.5 rotate-45 border border-black cursor-pointer',
                              data.deathSaves.failures > idx ? 'bg-red-600' : 'bg-white'
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGA 4: TABELLA ATTACCHI */}
              <div className="border-2 border-black p-1.5 bg-stone-50">
                <div className="flex items-center justify-between border-b border-black pb-0.5 mb-1 gap-1">
                  <span className="font-black text-xs uppercase tracking-wider font-serif">
                    ATTACCHI
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPickerContext({ target: 'attack' })}
                      className="flex items-center gap-1 text-[8.5px] font-bold bg-amber-100 border border-amber-700 text-amber-950 px-1.5 py-0.5 rounded cursor-pointer hover:bg-amber-200"
                    >
                      <Package className="h-3 w-3" /> Dallo Zaino
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateField('attacks', [
                          ...data.attacks,
                          { id: String(Date.now()), name: '', bonus: '+', damage: '', type: '', notes: '' },
                        ]);
                      }}
                      className="flex items-center gap-0.5 text-[8.5px] font-bold bg-white border border-black px-1.5 py-0.5 rounded cursor-pointer hover:bg-stone-100"
                    >
                      <Plus className="h-3 w-3" /> Attacco
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[8.5px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black font-bold uppercase text-[7.5px]">
                        <th className="p-0.5">Attacco</th>
                        <th className="p-0.5 w-12 text-center">Bonus</th>
                        <th className="p-0.5 w-16 text-center">Danni</th>
                        <th className="p-0.5 w-12 text-center">Tipo</th>
                        <th className="p-0.5">Note</th>
                        <th className="p-0.5 w-5"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.attacks.map((atk, idx) => (
                        <tr key={atk.id || idx} className="border-b border-stone-200">
                          <td className="p-0.5">
                            <input
                              value={atk.name}
                              onChange={(e) => {
                                const list = [...data.attacks];
                                list[idx].name = e.target.value;
                                updateField('attacks', list);
                              }}
                              className="w-full bg-white border border-stone-300 px-1 py-0.5 font-bold text-black"
                              placeholder="Arco Lungo"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={atk.bonus}
                              onChange={(e) => {
                                const list = [...data.attacks];
                                list[idx].bonus = e.target.value;
                                updateField('attacks', list);
                              }}
                              className="w-full bg-white border border-stone-300 text-center py-0.5 font-bold font-mono text-black"
                              placeholder="+7"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={atk.damage}
                              onChange={(e) => {
                                const list = [...data.attacks];
                                list[idx].damage = e.target.value;
                                updateField('attacks', list);
                              }}
                              className="w-full bg-white border border-stone-300 text-center py-0.5 font-bold font-mono text-black"
                              placeholder="1d8+4"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={atk.type}
                              onChange={(e) => {
                                const list = [...data.attacks];
                                list[idx].type = e.target.value;
                                updateField('attacks', list);
                              }}
                              className="w-full bg-white border border-stone-300 text-center py-0.5 text-black"
                              placeholder="Perf."
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={atk.notes}
                              onChange={(e) => {
                                const list = [...data.attacks];
                                list[idx].notes = e.target.value;
                                updateField('attacks', list);
                              }}
                              className="w-full bg-white border border-stone-300 px-1 py-0.5 text-black"
                              placeholder="Gittata 45/180m, Lenta..."
                            />
                          </td>
                          <td className="p-0.5 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                updateField(
                                  'attacks',
                                  data.attacks.filter((_, i) => i !== idx)
                                );
                              }}
                              className="text-red-700 hover:text-red-900 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* RIGA 5: PRIVILEGI DI CLASSE RANGER 2024 */}
              <div className="border-2 border-black p-1.5 bg-stone-50">
                <div className="flex items-center justify-between border-b border-black pb-0.5 mb-1.5">
                  <span className="font-black text-xs uppercase tracking-widest font-serif">
                    PRIVILEGI DI CLASSE RANGER 2024
                  </span>
                  <div className="text-[7.5px] flex items-center gap-1.5 font-bold text-stone-600">
                    <span>⬟ Azione</span>
                    <span>▲ Az. Bonus</span>
                    <span>🗲 Reazione</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-1.5 text-[8.5px] leading-tight">
                  {/* COLONNA 1 */}
                  <div className="space-y-1.5 border-r md:border-black md:pr-1.5">
                    {/* Incantesimi Liv 1 */}
                    <div className="border border-black p-1 bg-white">
                      <div className="font-bold border-b border-stone-300 pb-0.5 flex justify-between">
                        <span>Liv. 1 INCANTESIMI</span>
                        <span className="text-[7.5px] text-stone-500">Riposo Lungo</span>
                      </div>
                      <p className="mt-0.5 text-stone-700">
                        Recuperi tutti gli slot spesi con Riposo Lungo. Focus: Focus Druidico.
                      </p>
                    </div>

                    {/* Nemico Prescelto */}
                    <div className="border border-black p-1 bg-white">
                      <div className="font-bold border-b border-stone-300 pb-0.5 flex justify-between items-center">
                        <span>NEMICO PRESCELTO</span>
                        <span className="text-[7.5px] text-red-700 font-black">2024</span>
                      </div>
                      <p className="mt-0.5 text-stone-700">
                        <strong>Marchio del Cacciatore</strong> sempre preparato. Hai utilizzi gratuiti:
                      </p>
                      <div className="mt-1 flex items-center gap-2 bg-stone-100 p-0.5 border border-stone-300 rounded">
                        <span className="font-bold text-[8px]">Usi Gratuiti:</span>
                        <div className="flex items-center gap-0.5">
                          <span>Tot:</span>
                          <input
                            type="number"
                            value={data.rangerFeatures.hunterMark.total}
                            onChange={(e) =>
                              updateField(
                                'rangerFeatures.hunterMark.total',
                                parseInt(e.target.value, 10) || 2
                              )
                            }
                            className="w-6 text-center font-bold bg-white border border-black rounded h-3.5 text-[8.5px]"
                          />
                        </div>
                        <div className="flex items-center gap-0.5">
                          <span>Att:</span>
                          <input
                            type="number"
                            value={data.rangerFeatures.hunterMark.current}
                            onChange={(e) =>
                              updateField(
                                'rangerFeatures.hunterMark.current',
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            className="w-6 text-center font-bold text-red-700 bg-white border border-black rounded h-3.5 text-[8.5px]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Padronanza d'Armi */}
                    <div className="border border-black p-1 bg-white">
                      <div className="font-bold border-b border-stone-300 pb-0.5 flex justify-between">
                        <span>PADRONANZA D'ARMI</span>
                        <span className="text-[7.5px]">Max: {data.rangerFeatures.weaponMastery.max || 2}</span>
                      </div>
                      <input
                        value={data.rangerFeatures.weaponMastery.selected}
                        onChange={(e) => updateField('rangerFeatures.weaponMastery.selected', e.target.value)}
                        className="w-full mt-1 border border-stone-300 bg-stone-50 p-0.5 text-[8.5px]"
                        placeholder="Arco Lungo (Lenta), Scimitarra (Incalzare)..."
                      />
                    </div>
                  </div>

                  {/* COLONNA 2 */}
                  <div className="space-y-1.5 border-r md:border-black md:pr-1.5">
                    {/* Stile di Combattimento */}
                    <div className="border border-black p-1 bg-white">
                      <div className="font-bold border-b border-stone-300 pb-0.5">
                        Liv. 2 STILE DI COMBATTIMENTO
                      </div>
                      <input
                        value={data.rangerFeatures.fightingStyle}
                        onChange={(e) => updateField('rangerFeatures.fightingStyle', e.target.value)}
                        className="w-full mt-0.5 border border-stone-300 p-0.5 text-[8.5px] bg-stone-50"
                        placeholder="Tiro con l'Arco (+2 TxC)..."
                      />
                    </div>

                    {/* Esploratore Esperto */}
                    <div className="border border-black p-1 bg-white space-y-0.5">
                      <div className="font-bold border-b border-stone-300 pb-0.5">
                        ESPLORATORE ESPERTO
                      </div>
                      <div>
                        <span className="font-bold text-[7.5px]">Maestria:</span>
                        <input
                          value={data.rangerFeatures.deftExplorer.expertiseSkill}
                          onChange={(e) =>
                            updateField('rangerFeatures.deftExplorer.expertiseSkill', e.target.value)
                          }
                          className="w-full border border-stone-300 p-0.5 bg-stone-50 text-[8.5px]"
                          placeholder="Furtività o Percezione"
                        />
                      </div>
                      <div>
                        <span className="font-bold text-[7.5px]">Lingue Conosciute:</span>
                        <input
                          value={data.rangerFeatures.deftExplorer.languages}
                          onChange={(e) =>
                            updateField('rangerFeatures.deftExplorer.languages', e.target.value)
                          }
                          className="w-full border border-stone-300 p-0.5 bg-stone-50 text-[8.5px]"
                          placeholder="Elfico, Silvano..."
                        />
                      </div>
                    </div>

                    {/* Sottoclasse & Consapevolezza */}
                    <div className="border border-black p-1 bg-white space-y-0.5">
                      <div className="font-bold border-b border-stone-300 pb-0.5">
                        Liv. 3 CONSAPEVOLEZZA PRIMORDIALE
                      </div>
                      <input
                        value={data.rangerFeatures.primalAwareness}
                        onChange={(e) => updateField('rangerFeatures.primalAwareness', e.target.value)}
                        className="w-full border border-stone-300 p-0.5 bg-stone-50 text-[8.5px]"
                        placeholder="Privilegio livello 3..."
                      />
                      <div className="pt-0.5">
                        <span className="font-bold text-[7.5px]">Liv. 7 Sottoclasse:</span>
                        <input
                          value={data.rangerFeatures.subclassFeatures.lvl7}
                          onChange={(e) =>
                            updateField('rangerFeatures.subclassFeatures.lvl7', e.target.value)
                          }
                          className="w-full border border-stone-300 p-0.5 bg-stone-50 text-[8.5px]"
                        />
                      </div>
                      <div className="pt-0.5">
                        <span className="font-bold text-[7.5px]">Liv. 11 / 15 Sottoclasse:</span>
                        <input
                          value={data.rangerFeatures.subclassFeatures.lvl11}
                          onChange={(e) =>
                            updateField('rangerFeatures.subclassFeatures.lvl11', e.target.value)
                          }
                          className="w-full border border-stone-300 p-0.5 bg-stone-50 text-[8.5px]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* COLONNA 3 */}
                  <div className="space-y-1">
                    <div className="border border-black p-1 bg-white">
                      <span className="font-bold block">Liv. 5 ATTACCO EXTRA</span>
                      <p className="text-stone-600">Azione di Attacco: puoi eseguire 2 attacchi.</p>
                    </div>

                    <div className="border border-black p-1 bg-white">
                      <span className="font-bold block">Liv. 6 GIROVAGO</span>
                      <p className="text-stone-600">+3m Velocità, velocità di Nuotare e Arrampicare.</p>
                    </div>

                    <div className="border border-black p-1 bg-white">
                      <div className="flex justify-between items-center">
                        <span className="font-bold">Liv. 10 INSTANCABILE</span>
                        <div className="flex items-center gap-0.5 text-[7.5px]">
                          <span>Usi:</span>
                          <input
                            type="number"
                            value={data.rangerFeatures.tireless.current}
                            onChange={(e) =>
                              updateField(
                                'rangerFeatures.tireless.current',
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            className="w-5 text-center border border-black rounded h-3.5"
                          />
                        </div>
                      </div>
                      <p className="text-stone-600">Riposo Breve riduce Indebolimento. 1d8+SAG PF Temp.</p>
                    </div>

                    <div className="border border-black p-1 bg-white">
                      <div className="flex justify-between items-center">
                        <span className="font-bold">Liv. 14 ▲ VELO DELLA NATURA</span>
                        <div className="flex items-center gap-0.5 text-[7.5px]">
                          <span>Usi:</span>
                          <input
                            type="number"
                            value={data.rangerFeatures.natureVeil.current}
                            onChange={(e) =>
                              updateField(
                                'rangerFeatures.natureVeil.current',
                                parseInt(e.target.value, 10) || 0
                              )
                            }
                            className="w-5 text-center border border-black rounded h-3.5"
                          />
                        </div>
                      </div>
                      <p className="text-stone-600">Invisibile come Azione Bonus fino all'inizio del prossimo turno.</p>
                    </div>

                    <div className="border border-black p-1 bg-white">
                      <span className="font-bold block">Liv. 18 SENSI FERINI</span>
                      <p className="text-stone-600">Vista Cieca entro 18m.</p>
                    </div>

                    <div className="border border-black p-1 bg-white">
                      <span className="font-bold block">Liv. 20 STERMINATORE DI NEMICI</span>
                      <p className="text-stone-600">Danno Marchio del Cacciatore diventa d10.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* PAGINA 2: EQUIPAGGIAMENTO */}
          {/* ========================================================================= */}
          {activeTab === 'page2' && (
            <div className="flex flex-col gap-2">
              <div className="border-b-2 border-black pb-1 flex justify-between items-center">
                <span className="font-black text-base sm:text-lg uppercase tracking-wider font-serif">
                  SCHEDA EQUIPAGGIAMENTO
                </span>
                <span className="text-[9px] font-bold text-stone-600">D&D 5r • BY JIMBOJAMBO</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                {/* SINISTRA: MONETE + ZAINO + SINTONIE */}
                <div className="md:col-span-4 space-y-2">
                  <div className="border-2 border-black p-1.5 bg-stone-50">
                    <span className="font-black text-xs uppercase block text-center border-b border-black pb-0.5 mb-1 font-serif">
                      SOLDI & TESORO
                    </span>
                    <div className="grid grid-cols-5 gap-1 text-center text-[8.5px]">
                      {[
                        { key: 'cp', label: 'MR' },
                        { key: 'sp', label: 'MA' },
                        { key: 'ep', label: 'ME' },
                        { key: 'gp', label: 'MO' },
                        { key: 'pp', label: 'MP' },
                      ].map(({ key, label }) => (
                        <div key={key} className="border border-black p-0.5 bg-white">
                          <span className="block font-bold text-[7.5px] text-stone-600">{label}</span>
                          <input
                            type="number"
                            value={(data.treasure as any)[key]}
                            onChange={(e) =>
                              updateField(`treasure.${key}`, parseInt(e.target.value, 10) || 0)
                            }
                            className="w-full text-center font-bold text-xs bg-transparent border-0 focus:outline-none p-0 text-black"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* ZAINO */}
                  <div className="border-2 border-black p-1.5 bg-stone-50 flex flex-col min-h-[350px]">
                    <div className="flex items-center justify-between border-b border-black pb-0.5 mb-1 gap-1">
                      <span className="font-black text-xs uppercase font-serif">ZAINO</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPickerContext({ target: 'backpack' })}
                          className="text-[8px] font-bold flex items-center gap-0.5 bg-amber-100 border border-amber-700 text-amber-950 px-1.5 py-0.5 rounded cursor-pointer hover:bg-amber-200"
                          title="Seleziona un oggetto dallo Zaino del PG"
                        >
                          <Package className="h-2.5 w-2.5" /> Dallo Zaino
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateField('backpack', [
                              ...data.backpack,
                              { id: String(Date.now()), name: '', quantity: 1 },
                            ]);
                          }}
                          className="text-[8px] font-bold flex items-center gap-0.5 bg-white border border-black px-1.5 py-0.5 rounded cursor-pointer"
                        >
                          <Plus className="h-2.5 w-2.5" /> Aggiungi
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 space-y-0.5 overflow-y-auto max-h-[420px]">
                      {data.backpack.map((item, idx) => {
                        const qtyVal = Number(item.quantity ?? 0);
                        return (
                          <div key={item.id || idx} className="flex items-center gap-0.5 text-[9px]">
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
                              className="h-5 w-4 rounded bg-stone-200 hover:bg-stone-300 text-black flex items-center justify-center shrink-0 cursor-pointer"
                              title="Scala 1"
                            >
                              <Minus className="h-2.5 w-2.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={qtyVal}
                              onChange={(e) => {
                                const nextQty = Math.max(0, parseInt(e.target.value, 10) || 0);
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
                              className="w-8 text-center bg-white border border-stone-300 py-0.5 text-xs font-bold text-black"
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
                              className="h-5 w-4 rounded bg-stone-200 hover:bg-stone-300 text-black flex items-center justify-center shrink-0 cursor-pointer"
                              title="Aggiungi 1"
                            >
                              <Plus className="h-2.5 w-2.5" />
                            </button>
                            <input
                              value={item.name}
                              onChange={(e) => {
                                const list = [...data.backpack];
                                list[idx] = {
                                  ...list[idx],
                                  name: e.target.value,
                                };
                                updateField('backpack', list);
                              }}
                              className="flex-1 min-w-0 bg-white border border-stone-300 px-1 py-0.5 text-xs text-black"
                              placeholder="Oggetto nello zaino..."
                            />
                            <button
                              type="button"
                              onClick={() => {
                                updateField(
                                  'backpack',
                                  data.backpack.filter((_, i) => i !== idx)
                                );
                              }}
                              className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Sintonie Attive */}
                    <div className="border-t border-black pt-1 mt-1">
                      <span className="text-[8px] font-bold uppercase block mb-0.5">Sintonie Attive (Max 3):</span>
                      <div className="flex gap-2">
                        {[0, 1, 2].map((idx) => {
                          const isAttuned = Boolean(data.attunements && data.attunements[idx as 0 | 1 | 2]);
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                const list: [boolean, boolean, boolean] = data.attunements ? [...data.attunements] : [false, false, false];
                                list[idx as 0 | 1 | 2] = !list[idx as 0 | 1 | 2];
                                updateField('attunements', list);
                              }}
                              className={cn(
                                'h-3.5 w-3.5 rotate-45 border-2 border-black transition-all cursor-pointer',
                                isAttuned ? 'bg-amber-500' : 'bg-white'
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
                <div className="md:col-span-8 space-y-2">
                  <div className="border-2 border-black p-1.5 bg-stone-50">
                    <span className="font-black text-xs uppercase block border-b border-black pb-0.5 mb-1 font-serif">
                      EQUIPAGGIAMENTO INDOSSATO
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[9px]">
                      {[
                        { key: 'face', label: 'VISO' },
                        { key: 'head', label: 'TESTA' },
                        { key: 'neck', label: 'COLLO' },
                        { key: 'back', label: 'SCHIENA' },
                        { key: 'body', label: 'CORPO' },
                        { key: 'torso', label: 'TORSO' },
                        { key: 'arms', label: 'BRACCIA' },
                        { key: 'hands', label: 'MANI' },
                        { key: 'ring1', label: 'ANELLO (S)' },
                        { key: 'ring2', label: 'ANELLO (D)' },
                        { key: 'feet', label: 'PIEDI' },
                      ].map(({ key, label }) => {
                        const fallbackKey = key === 'ring1' ? 'ringLeft' : key === 'ring2' ? 'ringRight' : key;
                        const val = (data.wornEquipment as any)[key] || (data.wornEquipment as any)[fallbackKey] || { name: '', desc: '', description: '' };
                        const descText = val.desc ?? val.description ?? '';
                        return (
                          <div key={key} className="flex items-center gap-1 border-b border-stone-200 pb-0.5">
                            <span className="w-16 text-[7.5px] font-bold text-stone-700 shrink-0 uppercase">{label}</span>
                            <input
                              value={val.name || ''}
                              onChange={(e) =>
                                updateField(`wornEquipment.${key}`, { ...val, name: e.target.value, desc: descText, description: descText })
                              }
                              className="flex-1 min-w-0 bg-white border border-stone-300 px-1 py-0.5 text-xs font-semibold text-black"
                              placeholder="Nome..."
                            />
                            <input
                              value={descText}
                              onChange={(e) =>
                                updateField(`wornEquipment.${key}`, { ...val, desc: e.target.value, description: e.target.value })
                              }
                              className="flex-1 min-w-0 bg-white border border-stone-300 px-1 py-0.5 text-xs text-stone-600"
                              placeholder="Descrizione..."
                            />
                            <button
                              type="button"
                              onClick={() => setPickerContext({ target: 'worn', wornKey: key, wornLabel: label })}
                              className="h-5 w-5 rounded bg-amber-100 border border-amber-700 text-amber-950 flex items-center justify-center shrink-0 cursor-pointer hover:bg-amber-200"
                              title={`Scegli ${label} dallo Zaino`}
                            >
                              <Package className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* ARMATURA */}
                  <div className="border-2 border-black p-1.5 bg-stone-50">
                    <div className="flex items-center justify-between border-b border-black pb-0.5 mb-1">
                      <span className="font-black text-xs uppercase font-serif">
                        ARMATURA
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickerContext({ target: 'armor' })}
                        className="text-[8px] font-bold flex items-center gap-0.5 bg-amber-100 border border-amber-700 text-amber-950 px-1.5 py-0.5 rounded cursor-pointer hover:bg-amber-200"
                      >
                        <Package className="h-2.5 w-2.5" /> Dallo Zaino
                      </button>
                    </div>
                    <div className="flex gap-1">
                      <input
                        value={data.armorDetails?.name || ''}
                        onChange={(e) => updateField('armorDetails.name', e.target.value)}
                        className="flex-1 bg-white border border-stone-300 p-0.5 text-xs font-bold text-black"
                        placeholder="Nome Armatura..."
                      />
                      <input
                        value={data.armorDetails?.bonus || ''}
                        onChange={(e) => updateField('armorDetails.bonus', e.target.value)}
                        className="w-16 bg-white border border-stone-300 p-0.5 text-xs text-center font-bold text-black"
                        placeholder="+X"
                      />
                      <input
                        value={data.armorDetails?.desc || ''}
                        onChange={(e) => updateField('armorDetails.desc', e.target.value)}
                        className="flex-1 bg-white border border-stone-300 p-0.5 text-xs text-stone-600"
                        placeholder="Proprietà..."
                      />
                    </div>
                  </div>

                  {/* CONSUMABILI */}
                  <div className="border-2 border-black p-1.5 bg-stone-50">
                    <div className="flex items-center justify-between border-b border-black pb-0.5 mb-1 gap-1">
                      <span className="font-black text-xs uppercase font-serif">
                        OGGETTI CONSUMABILI & MAGICI
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPickerContext({ target: 'consumable' })}
                          className="text-[8px] font-bold flex items-center gap-0.5 bg-amber-100 border border-amber-700 text-amber-950 px-1.5 py-0.5 rounded cursor-pointer hover:bg-amber-200"
                        >
                          <Package className="h-2.5 w-2.5" /> Dallo Zaino
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateField('consumables', [
                              ...data.consumables,
                              { id: String(Date.now()), qty: '1', quantity: 1, name: '', desc: '', charges: '' },
                            ]);
                          }}
                          className="text-[8px] font-bold flex items-center gap-0.5 bg-white border border-black px-1.5 py-0.5 rounded cursor-pointer"
                        >
                          <Plus className="h-2.5 w-2.5" /> Aggiungi
                        </button>
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      {data.consumables.map((c, idx) => {
                        const qtyVal = Math.max(0, parseInt(String(c.qty ?? c.quantity ?? '0'), 10) || 0);
                        return (
                          <div key={c.id || idx} className="flex items-center gap-0.5 text-[9px]">
                            <button
                              type="button"
                              onClick={() => {
                                const nextQty = Math.max(0, qtyVal - 1);
                                const list = [...data.consumables];
                                list[idx] = { ...list[idx], qty: String(nextQty), quantity: nextQty };
                                updateField('consumables', list);
                                scheduleSheetToZainoSync(
                                  `cons_${c.id || idx}`,
                                  c.backpackItemId,
                                  c.name,
                                  { quantity: nextQty },
                                  true
                                );
                              }}
                              className="h-5 w-4 rounded bg-stone-200 hover:bg-stone-300 text-black flex items-center justify-center shrink-0 cursor-pointer"
                              title="Scala 1 quantità"
                            >
                              <Minus className="h-2.5 w-2.5" />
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
                                  ...(!Number.isNaN(parsed) ? { quantity: Math.max(0, parsed) } : {}),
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
                              className="w-8 text-center bg-white border border-stone-300 py-0.5 font-bold text-black"
                              placeholder="Qtà"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextQty = qtyVal + 1;
                                const list = [...data.consumables];
                                list[idx] = { ...list[idx], qty: String(nextQty), quantity: nextQty };
                                updateField('consumables', list);
                                scheduleSheetToZainoSync(
                                  `cons_${c.id || idx}`,
                                  c.backpackItemId,
                                  c.name,
                                  { quantity: nextQty },
                                  true
                                );
                              }}
                              className="h-5 w-4 rounded bg-stone-200 hover:bg-stone-300 text-black flex items-center justify-center shrink-0 cursor-pointer"
                              title="Aggiungi 1 quantità"
                            >
                              <Plus className="h-2.5 w-2.5" />
                            </button>
                            <input
                              value={c.name}
                              onChange={(e) => {
                                const list = [...data.consumables];
                                list[idx].name = e.target.value;
                                updateField('consumables', list);
                              }}
                              className="flex-1 min-w-0 bg-white border border-stone-300 px-1 py-0.5 font-bold text-black"
                              placeholder="Pozione / Pergamena..."
                            />
                            <input
                              value={c.desc ?? c.description ?? ''}
                              onChange={(e) => {
                                const list = [...data.consumables];
                                list[idx].desc = e.target.value;
                                list[idx].description = e.target.value;
                                updateField('consumables', list);
                              }}
                              className="flex-1 min-w-0 bg-white border border-stone-300 px-1 py-0.5 text-stone-600"
                              placeholder="Effetto..."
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
                              className="w-14 text-center bg-white border border-stone-300 py-0.5 text-black"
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
                                className="h-5 px-1 rounded bg-amber-100 border border-amber-600 text-amber-950 font-bold text-[8px] shrink-0 cursor-pointer"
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
                              className="text-red-700 hover:text-red-900 cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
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
          {/* PAGINA 3: SCHEDA INCANTESIMI */}
          {/* ========================================================================= */}
          {activeTab === 'page3' && (
            <div className="flex flex-col gap-2">
              <div className="border-b-2 border-black pb-1 flex justify-between items-center">
                <span className="font-black text-base sm:text-lg uppercase tracking-wider font-serif">
                  SCHEDA INCANTESIMI
                </span>
                <span className="text-[9px] font-bold text-stone-600">D&D 5r • BY JIMBOJAMBO</span>
              </div>

              {/* TESTATA: SLOT A SINISTRA + SAGGEZZA & CD A DESTRA */}
              <div className="border-2 border-black p-1.5 bg-stone-50 grid grid-cols-1 md:grid-cols-12 gap-2">
                {/* SLOT INCANTESIMO (1° A 5°) */}
                <div className="md:col-span-5 border border-black p-1 bg-white">
                  <span className="font-black text-xs uppercase block text-center border-b border-black pb-0.5 mb-1 font-serif">
                    SLOT INCANTESIMO
                  </span>
                  <div className="space-y-0.5 text-[9px]">
                    {[
                      { lvl: 1, label: '1°', maxDiamonds: 4 },
                      { lvl: 2, label: '2°', maxDiamonds: 3 },
                      { lvl: 3, label: '3°', maxDiamonds: 3 },
                      { lvl: 4, label: '4°', maxDiamonds: 3 },
                      { lvl: 5, label: '5°', maxDiamonds: 2 },
                    ].map(({ lvl, label, maxDiamonds }) => {
                      const slotData = (data.spellSlots as any)[`level${lvl}`] || { total: 0, spent: 0 };
                      return (
                        <div key={lvl} className="flex items-center justify-between border-b border-stone-200 py-0.5">
                          <span className="font-bold text-xs w-6">{label}</span>
                          <div className="flex items-center gap-0.5">
                            <span className="text-[7.5px] text-stone-500">Tot:</span>
                            <input
                              type="number"
                              value={slotData.total}
                              onChange={(e) =>
                                updateField(`spellSlots.level${lvl}.total`, parseInt(e.target.value, 10) || 0)
                              }
                              className="w-6 text-center font-bold border border-stone-300 rounded h-3.5 text-black p-0"
                            />
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="text-[7.5px] text-stone-500">Spesi:</span>
                            <div className="flex gap-1">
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
                                    'h-2.5 w-2.5 rotate-45 border border-black transition-all cursor-pointer',
                                    (slotData.spent || 0) > dIdx ? 'bg-red-700' : 'bg-white'
                                  )}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SAGGEZZA & CD SALVEZZA */}
                <div className="md:col-span-7 border border-black p-1.5 bg-white flex flex-col justify-between">
                  <div className="text-center border-b border-black pb-0.5">
                    <span className="block text-[7.5px] font-bold uppercase text-stone-600">
                      CARATTERISTICA DA INCANTATORE
                    </span>
                    <span className="text-sm font-black tracking-widest text-[#ba160c] font-serif leading-none">
                      SAGGEZZA
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1 text-center py-1">
                    <div className="border border-black p-0.5 bg-stone-50">
                      <span className="block text-[7px] font-bold uppercase">Trucchetti</span>
                      <input
                        type="number"
                        value={data.spellcasting.cantripsKnown}
                        onChange={(e) =>
                          updateField('spellcasting.cantripsKnown', parseInt(e.target.value, 10) || 0)
                        }
                        className="w-full text-center font-bold text-xs bg-transparent p-0 text-black"
                      />
                    </div>
                    <div className="border border-black p-0.5 bg-stone-50">
                      <span className="block text-[7px] font-bold uppercase">Preparati</span>
                      <input
                        type="number"
                        value={data.spellcasting.spellsPreparedCount}
                        onChange={(e) =>
                          updateField('spellcasting.spellsPreparedCount', parseInt(e.target.value, 10) || 0)
                        }
                        className="w-full text-center font-bold text-xs bg-transparent p-0 text-black"
                      />
                    </div>
                    <div className="border border-black p-0.5 bg-stone-50">
                      <span className="block text-[7px] font-bold uppercase">Mod. Sag</span>
                      <span className="block text-xs font-black font-mono leading-none">{formatMod(wisMod)}</span>
                    </div>
                    <div className="border border-black p-0.5 bg-stone-50">
                      <span className="block text-[7px] font-bold uppercase">TxC Magico</span>
                      <span className="block text-xs font-black font-mono leading-none">{spellAtkBonus}</span>
                    </div>
                  </div>

                  <div className="border-2 border-black bg-stone-100 p-1 text-center flex items-center justify-between px-2">
                    <span className="font-bold text-[11px] uppercase font-serif">
                      Classe Difficoltà (CD) Salvezza Incantesimi:
                    </span>
                    <span className="text-lg font-black font-mono text-[#ba160c]">{spellDC}</span>
                  </div>
                </div>
              </div>

              {/* LEGENDA */}
              <div className="border border-stone-300 p-0.5 text-[7.5px] text-stone-600 bg-stone-50 flex flex-wrap gap-x-2 gap-y-0.5 justify-center">
                <span><strong>C:</strong> Concentrazione</span>
                <span><strong>R:</strong> Rituale</span>
                <span><strong>M:</strong> Materiale</span>
                <span><strong>V:</strong> Vocale</span>
                <span><strong>S:</strong> Somatico</span>
                <span>•</span>
                <span><strong>A:</strong> Azione</span>
                <span><strong>B:</strong> Azione Bonus</span>
                <span><strong>Z:</strong> Reazione</span>
              </div>

              {/* TABELLA INCANTESIMI */}
              <div className="border-2 border-black p-1.5 bg-stone-50">
                <div className="flex items-center justify-between border-b border-black pb-0.5 mb-1">
                  <span className="font-black text-xs uppercase tracking-wider font-serif">
                    INCANTESIMI
                  </span>
                  <button
                    type="button"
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
                    className="flex items-center gap-0.5 text-[8.5px] font-bold bg-white border border-black px-1.5 py-0.5 rounded cursor-pointer hover:bg-stone-100"
                  >
                    <Plus className="h-2.5 w-2.5" /> Incantesimo
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[8.5px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-black font-bold uppercase text-[7.5px]">
                        <th className="p-0.5 w-6 text-center">Prep</th>
                        <th className="p-0.5 w-6 text-center">Liv</th>
                        <th className="p-0.5 font-serif">Nome</th>
                        <th className="p-0.5 w-16">Scuola</th>
                        <th className="p-0.5 w-12 text-center">Gittata</th>
                        <th className="p-0.5 w-16">Tempo/Comp</th>
                        <th className="p-0.5">Note</th>
                        <th className="p-0.5 w-5"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.spellList.map((sp, idx) => (
                        <tr key={sp.id || idx} className="border-b border-stone-200">
                          <td className="p-0.5 text-center">
                            <input
                              type="checkbox"
                              checked={sp.prepared}
                              onChange={(e) => {
                                const list = [...data.spellList];
                                list[idx].prepared = e.target.checked;
                                updateField('spellList', list);
                              }}
                              className="h-2.5 w-2.5 accent-black"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              type="number"
                              value={sp.level}
                              onChange={(e) => {
                                const list = [...data.spellList];
                                list[idx].level = parseInt(e.target.value, 10) || 0;
                                updateField('spellList', list);
                              }}
                              className="w-full text-center bg-white border border-stone-300 py-0.5 font-bold text-black"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={sp.name}
                              onChange={(e) => {
                                const list = [...data.spellList];
                                list[idx].name = e.target.value;
                                updateField('spellList', list);
                              }}
                              className="w-full bg-white border border-stone-300 px-1 py-0.5 font-bold font-serif text-black"
                              placeholder="Marchio del Cacciatore"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={sp.school}
                              onChange={(e) => {
                                const list = [...data.spellList];
                                list[idx].school = e.target.value;
                                updateField('spellList', list);
                              }}
                              className="w-full bg-white border border-stone-300 px-1 py-0.5 text-black"
                              placeholder="Divinazione"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={sp.range}
                              onChange={(e) => {
                                const list = [...data.spellList];
                                list[idx].range = e.target.value;
                                updateField('spellList', list);
                              }}
                              className="w-full text-center bg-white border border-stone-300 py-0.5 text-black"
                              placeholder="27m"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={sp.componentsTime}
                              onChange={(e) => {
                                const list = [...data.spellList];
                                list[idx].componentsTime = e.target.value;
                                updateField('spellList', list);
                              }}
                              className="w-full bg-white border border-stone-300 px-1 py-0.5 text-black"
                              placeholder="V, S / B"
                            />
                          </td>
                          <td className="p-0.5">
                            <input
                              value={sp.notes}
                              onChange={(e) => {
                                const list = [...data.spellList];
                                list[idx].notes = e.target.value;
                                updateField('spellList', list);
                              }}
                              className="w-full bg-white border border-stone-300 px-1 py-0.5 text-stone-600"
                              placeholder="Note..."
                            />
                          </td>
                          <td className="p-0.5 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                updateField(
                                  'spellList',
                                  data.spellList.filter((_, i) => i !== idx)
                                );
                              }}
                              className="text-red-700 hover:text-red-900 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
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
          {/* PAGINA 4: BACKGROUND & BESTIA (COMPAGNO) */}
          {/* ========================================================================= */}
          {activeTab === 'page4' && (
            <div className="flex flex-col gap-2">
              <div className="border-b-2 border-black pb-1 flex justify-between items-center">
                <span className="font-black text-base sm:text-lg uppercase tracking-wider font-serif">
                  SCHEDA BACKGROUND & COMPAGNO
                </span>
                <span className="text-[9px] font-bold text-stone-600">D&D 5r • BY JIMBOJAMBO</span>
              </div>

              {/* ASPETTO + INFO FISICHE + PERSONALITÀ */}
              <div className="border-2 border-black p-1.5 bg-stone-50 grid grid-cols-1 md:grid-cols-12 gap-2">
                {/* RITRATTO */}
                <div className="md:col-span-4 border border-black p-1.5 bg-white flex flex-col items-center justify-between text-center min-h-[220px]">
                  <span className="font-bold text-xs uppercase border-b border-black pb-0.5 w-full font-serif">
                    ASPETTO
                  </span>
                  
                  <div className="relative w-full aspect-square max-w-[160px] border border-dashed border-black my-1 overflow-hidden flex items-center justify-center bg-stone-50">
                    {data.appearance?.portraitUrl ? (
                      <img
                        src={data.appearance.portraitUrl}
                        alt="Ritratto"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-stone-400 p-1">
                        <User className="h-8 w-8 mx-auto mb-1 opacity-50" />
                        <span className="text-[8px] block">Nessun Ritratto</span>
                      </div>
                    )}
                  </div>

                  <label className="cursor-pointer bg-stone-100 hover:bg-stone-200 border border-black px-2 py-0.5 rounded text-[8px] font-bold flex items-center gap-1">
                    <Upload className="h-3 w-3" />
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

                {/* DETTAGLI FISICI & BACKGROUND */}
                <div className="md:col-span-8 flex flex-col gap-1.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-[9px] bg-white border border-black p-1">
                    <div>
                      <span className="block text-[7.5px] font-bold text-stone-600">Genere</span>
                      <input
                        value={data.appearance?.gender || ''}
                        onChange={(e) => updateField('appearance.gender', e.target.value)}
                        className="w-full border-b border-stone-300 bg-transparent text-xs text-black"
                        placeholder="Genere"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold text-stone-600">Età</span>
                      <input
                        value={data.appearance?.age || ''}
                        onChange={(e) => updateField('appearance.age', e.target.value)}
                        className="w-full border-b border-stone-300 bg-transparent text-xs text-black"
                        placeholder="Età"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold text-stone-600">Altezza</span>
                      <input
                        value={data.appearance?.height || ''}
                        onChange={(e) => updateField('appearance.height', e.target.value)}
                        className="w-full border-b border-stone-300 bg-transparent text-xs text-black"
                        placeholder="1.80m"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold text-stone-600">Peso</span>
                      <input
                        value={data.appearance?.weight || ''}
                        onChange={(e) => updateField('appearance.weight', e.target.value)}
                        className="w-full border-b border-stone-300 bg-transparent text-xs text-black"
                        placeholder="75kg"
                      />
                    </div>
                  </div>

                  <div className="flex-1 bg-white border border-black p-1 flex flex-col">
                    <span className="font-bold text-xs uppercase border-b border-stone-200 pb-0.5 mb-1 font-serif">
                      BACKGROUND E PERSONALITÀ
                    </span>
                    <textarea
                      value={data.personality?.traits || ''}
                      onChange={(e) => updateField('personality.traits', e.target.value)}
                      className="flex-1 min-h-[100px] text-xs bg-stone-50 border-0 resize-none font-serif leading-relaxed p-1 text-black"
                      placeholder="Storia del personaggio, ideali e legami..."
                    />
                  </div>
                </div>
              </div>

              {/* COMPAGNO ANIMALE BESTIALE (SIGNORE DELLE BESTIE 2024) */}
              <div className="border-2 border-black p-1.5 bg-stone-50">
                <div className="border-b border-black pb-0.5 mb-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <PawPrint className="h-4 w-4 text-emerald-800" />
                    <span className="font-black text-xs uppercase tracking-wider font-serif">
                      COMPAGNO BESTIALE DEL RANGER (SIGNORE DELLE BESTIE 2024)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-1.5">
                  {/* Info Base */}
                  <div className="md:col-span-12 grid grid-cols-2 sm:grid-cols-5 gap-1 text-[9px] bg-white border border-black p-1">
                    <div className="sm:col-span-2">
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Nome Bestia</span>
                      <input
                        value={data.companion.name}
                        onChange={(e) => updateField('companion.name', e.target.value)}
                        className="w-full border-b border-black text-xs font-bold text-black"
                        placeholder="Lupo / Pantera..."
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Tipo</span>
                      <input
                        value={data.companion.type}
                        onChange={(e) => updateField('companion.type', e.target.value)}
                        className="w-full border-b border-black text-xs text-black"
                        placeholder="Terra/Cielo/Mare"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">CA</span>
                      <input
                        type="number"
                        value={data.companion.ac}
                        onChange={(e) => updateField('companion.ac', parseInt(e.target.value, 10) || 13)}
                        className="w-full border-b border-black text-xs font-bold text-center text-black"
                      />
                    </div>
                    <div>
                      <span className="block text-[7.5px] font-bold uppercase text-stone-600">Velocità</span>
                      <input
                        value={data.companion.speed}
                        onChange={(e) => updateField('companion.speed', e.target.value)}
                        className="w-full border-b border-black text-xs text-center text-black"
                        placeholder="12m"
                      />
                    </div>
                  </div>

                  {/* PF & Statistiche */}
                  <div className="md:col-span-6 space-y-1">
                    <div className="border border-black p-1 bg-white">
                      <span className="font-bold text-[8px] uppercase block border-b border-stone-200 pb-0.5 mb-0.5">
                        Punti Ferita Bestia
                      </span>
                      <div className="grid grid-cols-3 gap-1 text-center text-[8.5px]">
                        <div>
                          <span className="text-[7px] text-stone-500 block">Attuali</span>
                          <input
                            type="number"
                            value={data.companion.hp.current}
                            onChange={(e) =>
                              updateField('companion.hp.current', parseInt(e.target.value, 10) || 0)
                            }
                            className="w-full text-center font-bold text-xs text-red-700 border-b border-stone-300"
                          />
                        </div>
                        <div>
                          <span className="text-[7px] text-stone-500 block">Max</span>
                          <input
                            type="number"
                            value={data.companion.hp.max}
                            onChange={(e) =>
                              updateField('companion.hp.max', parseInt(e.target.value, 10) || 20)
                            }
                            className="w-full text-center font-bold text-xs border-b border-stone-300 text-black"
                          />
                        </div>
                        <div>
                          <span className="text-[7px] text-stone-500 block">Temp</span>
                          <input
                            type="number"
                            value={data.companion.hp.temp}
                            onChange={(e) =>
                              updateField('companion.hp.temp', parseInt(e.target.value, 10) || 0)
                            }
                            className="w-full text-center font-bold text-xs border-b border-stone-300 text-black"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 6 Caratteristiche Bestia */}
                    <div className="border border-black p-1 bg-white">
                      <span className="font-bold text-[8px] uppercase block border-b border-stone-200 pb-0.5 mb-0.5 text-center">
                        Caratteristiche Bestia
                      </span>
                      <div className="grid grid-cols-6 gap-0.5 text-center text-[8.5px]">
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
                            <div key={key} className="border border-stone-300 p-0.5 bg-stone-50">
                              <span className="font-bold text-[7.5px] block">{label}</span>
                              <input
                                type="number"
                                value={s.val}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10) || 10;
                                  const mod = calcStatMod(val);
                                  updateField(`companion.stats.${key}`, { val, mod, save: mod });
                                }}
                                className="w-full text-center font-bold text-[11px] bg-transparent text-black p-0"
                              />
                              <span className="text-[7.5px] font-mono text-stone-600 block">
                                {formatMod(s.mod)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Attacchi & Tratti Bestia */}
                  <div className="md:col-span-6 space-y-1">
                    <div className="border border-black p-1 bg-white text-[9px]">
                      <div>
                        <span className="block font-bold text-[7.5px] text-stone-600">Sensi & Tratti</span>
                        <input
                          value={data.companion.senses}
                          onChange={(e) => updateField('companion.senses', e.target.value)}
                          className="w-full border-b border-stone-300 text-xs text-black"
                          placeholder="Scurovisione 18m, Tattiche di Branco..."
                        />
                      </div>
                    </div>

                    <div className="border border-black p-1 bg-white">
                      <div className="flex items-center justify-between border-b border-stone-300 pb-0.5 mb-0.5">
                        <span className="font-bold text-[8.5px] uppercase">Attacchi della Bestia</span>
                        <button
                          type="button"
                          onClick={() => {
                            updateField('companion.attacks', [
                              ...data.companion.attacks,
                              { id: String(Date.now()), attack: '', bonus: '+', damage: '', notes: '' },
                            ]);
                          }}
                          className="text-[7.5px] font-bold border border-black px-1 py-0.5 rounded cursor-pointer"
                        >
                          <Plus className="h-2 w-2 inline" /> Attacco
                        </button>
                      </div>

                      <div className="space-y-0.5">
                        {data.companion.attacks.map((cAtk, idx) => (
                          <div key={cAtk.id || idx} className="flex items-center gap-1 text-[8.5px]">
                            <input
                              value={cAtk.attack}
                              onChange={(e) => {
                                const list = [...data.companion.attacks];
                                list[idx].attack = e.target.value;
                                updateField('companion.attacks', list);
                              }}
                              className="flex-1 bg-stone-50 border border-stone-300 px-1 py-0.5 font-bold text-black"
                              placeholder="Morso"
                            />
                            <input
                              value={cAtk.bonus}
                              onChange={(e) => {
                                const list = [...data.companion.attacks];
                                list[idx].bonus = e.target.value;
                                updateField('companion.attacks', list);
                              }}
                              className="w-10 text-center bg-stone-50 border border-stone-300 py-0.5 font-mono text-black"
                              placeholder="+5"
                            />
                            <input
                              value={cAtk.damage}
                              onChange={(e) => {
                                const list = [...data.companion.attacks];
                                list[idx].damage = e.target.value;
                                updateField('companion.attacks', list);
                              }}
                              className="w-14 text-center bg-stone-50 border border-stone-300 py-0.5 font-mono text-black"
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
                              className="text-red-700 hover:text-red-900 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* NOTE GENERALI */}
              <div className="border-2 border-black p-1.5 bg-stone-50">
                <span className="font-black text-xs uppercase block border-b border-black pb-0.5 mb-1 font-serif">
                  TRATTI / PRIVILEGI / NOTE
                </span>
                <textarea
                  value={data.generalNotes || ''}
                  onChange={(e) => updateField('generalNotes', e.target.value)}
                  className="w-full min-h-[100px] text-xs bg-white border border-stone-300 p-1 font-serif leading-relaxed text-black"
                  placeholder="Appunti generali di campagna..."
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <BackpackPickerModal
        isOpen={Boolean(pickerContext)}
        onOpenChange={(open) => {
          if (!open) setPickerContext(null);
        }}
        characterId={character.id}
        characterName={data.header.characterName || character.name}
        defaultCategory={
          pickerContext?.target === 'attack'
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
          if (pickerContext.target === 'attack') {
            updateField('attacks', [
              ...data.attacks,
              {
                id: String(Date.now()),
                name: bp.name,
                bonus: '+',
                damage: bp.damage || '',
                type: bp.properties || '',
                notes: bp.description || '',
                backpackItemId: bp.id,
              },
            ]);
          } else if (pickerContext.target === 'backpack') {
            const existingIdx = data.backpack.findIndex((b) => b.backpackItemId === bp.id);
            if (existingIdx >= 0) {
              const list = [...data.backpack];
              list[existingIdx] = {
                ...list[existingIdx],
                name: bp.name,
                quantity: bp.quantity ?? 1,
                backpackItemId: bp.id,
              };
              updateField('backpack', list);
            } else {
              updateField('backpack', [
                ...data.backpack,
                {
                  id: String(Date.now()),
                  name: bp.name,
                  quantity: bp.quantity ?? 1,
                  backpackItemId: bp.id,
                },
              ]);
            }
          } else if (pickerContext.target === 'consumable') {
            const existingIdx = data.consumables.findIndex((c) => c.backpackItemId === bp.id);
            if (existingIdx >= 0) {
              const list = [...data.consumables];
              list[existingIdx] = {
                ...list[existingIdx],
                name: bp.name,
                qty: String(bp.quantity ?? 1),
                quantity: bp.quantity ?? 1,
                desc: bp.description || '',
                description: bp.description || '',
                charges: bp.charges || '',
                backpackItemId: bp.id,
              };
              updateField('consumables', list);
            } else {
              updateField('consumables', [
                ...data.consumables,
                {
                  id: String(Date.now()),
                  qty: String(bp.quantity ?? 1),
                  quantity: bp.quantity ?? 1,
                  name: bp.name,
                  desc: bp.description || '',
                  description: bp.description || '',
                  charges: bp.charges || '',
                  backpackItemId: bp.id,
                },
              ]);
            }
          } else if (pickerContext.target === 'armor') {
            updateField('armorDetails', {
              name: bp.name,
              bonus: bp.damage || '',
              desc: bp.description || bp.properties || '',
              backpackItemId: bp.id,
            });
          } else if (pickerContext.target === 'worn' && pickerContext.wornKey) {
            const slotDesc = bp.description || bp.properties || '';
            updateField(`wornEquipment.${pickerContext.wornKey}`, {
              name: bp.name,
              desc: slotDesc,
              description: slotDesc,
              attuned: false,
              backpackItemId: bp.id,
            });
          }
        }}
      />
    </div>
  );

  return createPortal(modalContent, document.body);
}
