'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Package,
  Plus,
  Trash2,
  Sparkles,
  Loader2,
  User2,
  Search,
  Pencil,
  Zap,
  Sword,
  Swords,
  Scale,
  Lock,
  X,
  Check,
  Archive,
  MapPin,
} from 'lucide-react';
import type { Armor, CharacterBackpackItem, MagicItem, PlayerCharacter, Weapon } from '@/lib/types';
import * as actions from '@/lib/platform/client-actions';
import { useToast } from '@/hooks/use-toast';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { pcMatchesPolicy } from '@/lib/live-sync/payload-filter';
import { isPlayerMode, isViewBlockedInPlayerMode } from '@/lib/pin-storage';
import { cn } from '@/lib/utils';
import {
  DEFAULT_STORAGE_LOCATION,
  STORAGE_LOCATION_PRESETS,
  getStorageLocationKey,
  getStorageLocationLabel,
  getUniqueStorageLocations,
  isCarriedLocation,
  normalizeStorageLocation,
} from '@/lib/inventory-storage';
import {
  WEAPON_MASTERY_OPTIONS,
  formatWeightKg,
  getWeaponMasteryInfo,
  parseWeightKg,
  resolveItemWeightKg,
} from '@/lib/weapon-utils';

type StarterKitDraftRow = {
  tempId: string;
  selected: boolean;
  name: string;
  category: 'weapon' | 'armor' | 'consumable' | 'magic' | 'gear';
  quantity: number;
  damage: string;
  charges: string;
  weight?: string;
  description: string;
};

const DEFAULT_STARTER_KIT_DRAFT: Omit<StarterKitDraftRow, 'tempId'>[] = [
  {
    selected: true,
    name: 'Zaino da esploratore',
    category: 'gear',
    quantity: 1,
    damage: '',
    charges: '',
    weight: '2,5 kg',
    description: 'Zaino robusto per equipaggiamento da viaggio',
  },
  {
    selected: true,
    name: 'Frecce',
    category: 'gear',
    quantity: 20,
    damage: '',
    charges: '',
    weight: '0,05 kg',
    description: 'Scorta di frecce da caccia e combattimento',
  },
  {
    selected: true,
    name: 'Torce',
    category: 'gear',
    quantity: 5,
    damage: '',
    charges: '',
    weight: '0,5 kg',
    description: 'Forniscono luce intensa per 1 ora ciascuna',
  },
  {
    selected: true,
    name: 'Razioni da viaggio (1 giorno)',
    category: 'consumable',
    quantity: 10,
    damage: '',
    charges: '',
    weight: '1 kg',
    description: 'Cibo secco conservato per lunghe traversate',
  },
  {
    selected: true,
    name: 'Corda di canapa (15m)',
    category: 'gear',
    quantity: 1,
    damage: '',
    charges: '',
    weight: '5 kg',
    description: 'Corda resistente multiuso',
  },
  {
    selected: true,
    name: 'Pozione di Guarigione',
    category: 'consumable',
    quantity: 1,
    damage: '',
    charges: '1 uso',
    weight: '0,25 kg',
    description: 'Recupera 2d4+2 PF quando bevuta',
  },
];

const CATEGORY_LABELS: Record<string, string> = {
  all: 'Tutti',
  weapon: 'Armi',
  armor: 'Armature',
  consumable: 'Consumabili',
  magic: 'Magici',
  gear: 'Equipaggiamento',
  custom: 'Altro',
};

function decrementChargeLabel(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/(\d+)/);
  if (!match) return trimmed;
  const curr = parseInt(match[1], 10);
  const next = Math.max(0, curr - 1);
  return trimmed.replace(match[1], String(next));
}

type CatalogSearchEntry = {
  id: string;
  section: 'armory' | 'objects';
  name: string;
  typeLabel: string;
  rarity?: string | null;
  category: 'weapon' | 'armor' | 'consumable' | 'magic' | 'gear';
  damage: string;
  charges: string;
  weight: string;
  mastery: string;
  description: string;
  properties: string;
  imageUrl?: string | null;
};

function isArmoryCatalogCandidate(item: any): boolean {
  const typeLow = String(item?.type || '').toLowerCase();
  const nameLow = String(item?.name || '').toLowerCase();
  return (
    typeLow.includes('arma') ||
    typeLow.includes('armatura') ||
    typeLow.includes('scudo') ||
    typeLow.includes('assedio') ||
    typeLow.includes('sword') ||
    typeLow.includes('armor') ||
    typeLow.includes('shield') ||
    typeLow.includes('weapon') ||
    nameLow.includes('spada') ||
    nameLow.includes('ascia') ||
    nameLow.includes('arco') ||
    nameLow.includes('balestra') ||
    nameLow.includes('martello') ||
    nameLow.includes('pugnale') ||
    nameLow.includes('lancia') ||
    nameLow.includes('giaco') ||
    nameLow.includes('usbergo') ||
    nameLow.includes('piastre') ||
    nameLow.includes('cuoio') ||
    nameLow.includes('stocco') ||
    nameLow.includes('scimitarra') ||
    nameLow.includes('maglia') ||
    nameLow.includes('lanciabarili') ||
    nameLow.includes('manganella') ||
    nameLow.includes('trabucco') ||
    nameLow.includes("torre d'assedio")
  );
}

function mapCatalogItemToEntry(item: any, section: 'armory' | 'objects', idx: number): CatalogSearchEntry {
  const typeLow = String(item?.type || '').toLowerCase();
  const nameLow = String(item?.name || '').toLowerCase();
  const isArmor = 'armorClass' in item || typeLow.includes('armatura') || typeLow.includes('scudo');
  const isWeapon = ('properties' in item && 'damage' in item) || typeLow.includes('arma');
  const isConsumable =
    item?.techType === 'alchemy' ||
    item?.techType === 'cure' ||
    typeLow.includes('pozione') ||
    typeLow.includes('pergamena') ||
    nameLow.includes('pozione') ||
    nameLow.includes('frecce') ||
    nameLow.includes('razione');

  const category: CatalogSearchEntry['category'] = isArmor
    ? 'armor'
    : isWeapon
      ? 'weapon'
      : isConsumable
        ? 'consumable'
        : section === 'objects'
          ? 'magic'
          : 'gear';

  const damage = isArmor && 'armorClass' in item
    ? `CA ${item.armorClass}`
    : String(item?.damage || '');

  const charges =
    item?.techType === 'charges' || item?.techType === 'cure' || item?.techType === 'alchemy'
      ? (isConsumable ? '1 uso' : '')
      : '';

  let description = String(item?.description || '').trim();
  if (!description && isArmor && 'armorClass' in item) {
    description = [
      `Classe Armatura: ${item.armorClass}`,
      item.strength && item.strength !== '—' ? `Forza: ${item.strength}` : null,
      item.stealth && item.stealth !== '—' ? `Furtività: ${item.stealth}` : null,
      item.weight ? `Peso: ${item.weight}` : null,
      item.cost ? `Valore: ${item.cost}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  } else if (!description && isWeapon) {
    description = [
      item.damage ? `Danno: ${item.damage}` : null,
      item.properties && item.properties !== '—' ? `Proprietà: ${item.properties}` : null,
      item.mastery ? `Padronanza 5e: ${item.mastery}` : null,
      item.weight ? `Peso: ${item.weight}` : null,
      item.cost ? `Valore: ${item.cost}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return {
    id: `${section}_${item?.id || item?.name || idx}`,
    section,
    name: String(item?.name || ''),
    typeLabel: String(item?.type || (section === 'armory' ? 'Armeria' : 'Oggetto')),
    rarity: item?.rarity || null,
    category,
    damage,
    charges,
    weight: String(item?.weight || ''),
    mastery: String(item?.mastery || ''),
    description,
    properties: String(item?.properties || item?.attunement || ''),
    imageUrl: item?.imageUrl || null,
  };
}

export function ZainoView({
  campaignId,
  playerCharacters = [],
  armor = [],
  weapons = [],
  magicArmor = [],
  magicWeapons = [],
  allItems = [],
}: {
  campaignId: string;
  playerCharacters: PlayerCharacter[];
  armor?: Armor[];
  weapons?: Weapon[];
  magicArmor?: MagicItem[];
  magicWeapons?: MagicItem[];
  allItems?: MagicItem[];
}) {
  const { toast } = useToast();
  const {
    isClientConnected,
    clientPolicy,
    remoteSnapshot,
    localDeviceId,
    playerCharacterName,
    upsertBackpackItemToMaster,
    deleteBackpackItemFromMaster,
  } = useLiveSession();

  const [playerMode, setPlayerMode] = useState<boolean>(() => isPlayerMode());
  const [armoryAllowed, setArmoryAllowed] = useState<boolean>(() => !isViewBlockedInPlayerMode('equipaggiamento'));
  const [objectsAllowed, setObjectsAllowed] = useState<boolean>(() => !isViewBlockedInPlayerMode('oggetti'));

  useEffect(() => {
    const syncPermissions = () => {
      setPlayerMode(isPlayerMode());
      setArmoryAllowed(!isViewBlockedInPlayerMode('equipaggiamento'));
      setObjectsAllowed(!isViewBlockedInPlayerMode('oggetti'));
    };
    syncPermissions();
    window.addEventListener('dnd-player-mode-changed', syncPermissions);
    window.addEventListener('dnd-visible-views-changed', syncPermissions);
    window.addEventListener('dnd-blocked-views-changed', syncPermissions);
    window.addEventListener('dnd-device-config-changed', syncPermissions);
    return () => {
      window.removeEventListener('dnd-player-mode-changed', syncPermissions);
      window.removeEventListener('dnd-visible-views-changed', syncPermissions);
      window.removeEventListener('dnd-blocked-views-changed', syncPermissions);
      window.removeEventListener('dnd-device-config-changed', syncPermissions);
    };
  }, [clientPolicy]);

  const visiblePcs = useMemo(() => {
    if (isClientConnected && clientPolicy) {
      if (clientPolicy.mode === 'master') return playerCharacters;
      return playerCharacters.filter((pc) => pcMatchesPolicy(pc, clientPolicy));
    }
    if (playerMode) {
      const targetName = (playerCharacterName || '').trim().toLowerCase();
      const matched = playerCharacters.filter((pc) => {
        if (localDeviceId && pc.ownerDeviceId === localDeviceId) return true;
        if (targetName && (pc.name || '').trim().toLowerCase() === targetName) return true;
        return false;
      });
      return matched.length > 0 ? matched : playerCharacters;
    }
    return playerCharacters;
  }, [playerCharacters, isClientConnected, clientPolicy, playerMode, localDeviceId, playerCharacterName]);

  const [selectedPcId, setSelectedPcId] = useState<string>(() => visiblePcs[0]?.id || '');

  useEffect(() => {
    if (visiblePcs.length === 0) {
      if (selectedPcId) setSelectedPcId('');
      return;
    }
    if (!visiblePcs.some((pc) => pc.id === selectedPcId)) {
      setSelectedPcId(visiblePcs[0].id);
    }
  }, [visiblePcs, selectedPcId]);

  const activePc = useMemo(
    () => visiblePcs.find((p) => p.id === selectedPcId) || visiblePcs[0] || null,
    [visiblePcs, selectedPcId]
  );

  const [items, setItems] = useState<CharacterBackpackItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [customLocations, setCustomLocations] = useState<string[]>([]);
  const [isAddingContainer, setIsAddingContainer] = useState(false);
  const [newContainerName, setNewContainerName] = useState('');
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  // Add / Edit item dialog state
  const [isAddItemOpen, setIsAddItemOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<CharacterBackpackItem | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<'weapon' | 'armor' | 'consumable' | 'magic' | 'gear'>('gear');
  const [newItemLocation, setNewItemLocation] = useState<string>(DEFAULT_STORAGE_LOCATION);
  const [newItemCustomLocation, setNewItemCustomLocation] = useState<string>('');
  const [newItemQty, setNewItemQty] = useState(1);
  const [newItemDamage, setNewItemDamage] = useState('');
  const [newItemCharges, setNewItemCharges] = useState('');
  const [newItemWeight, setNewItemWeight] = useState('');
  const [newItemMastery, setNewItemMastery] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemRarity, setNewItemRarity] = useState<string | null>(null);
  const [newItemProperties, setNewItemProperties] = useState<string | null>(null);
  const [newItemImageUrl, setNewItemImageUrl] = useState<string | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogScope, setCatalogScope] = useState<'all' | 'armory' | 'objects'>('all');
  const [selectedCatalogName, setSelectedCatalogName] = useState<string | null>(null);
  const [isSavingItem, setIsSavingItem] = useState(false);

  useEffect(() => {
    if (!activePc?.id || typeof window === 'undefined') {
      setCustomLocations([]);
      return;
    }
    try {
      const raw = localStorage.getItem(`dnd_custom_containers_${activePc.id}`);
      const parsed = raw ? JSON.parse(raw) : [];
      setCustomLocations(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : []);
    } catch {
      setCustomLocations([]);
    }
  }, [activePc?.id]);

  const registerCustomLocation = useCallback(
    (rawName: string) => {
      const norm = normalizeStorageLocation(rawName);
      if (isCarriedLocation(norm) || STORAGE_LOCATION_PRESETS.some((p) => p.id === norm)) return norm;
      setCustomLocations((prev) => {
        if (prev.some((p) => p.toLowerCase() === norm.toLowerCase())) return prev;
        const next = [...prev, norm];
        if (activePc?.id && typeof window !== 'undefined') {
          try {
            localStorage.setItem(`dnd_custom_containers_${activePc.id}`, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
      return norm;
    },
    [activePc?.id]
  );

  useEffect(() => {
    setAvatarLoadError(false);
  }, [activePc?.id, activePc?.imageUrl]);

  // Master-only Optional Starter Kit Builder Dialog
  const [isKitDialogOpen, setIsKitDialogOpen] = useState(false);
  const [isApplyingKit, setIsApplyingKit] = useState<boolean>(false);
  const [kitRows, setKitRows] = useState<StarterKitDraftRow[]>([]);

  const loadBackpack = useCallback(
    async (pcId: string) => {
      if (!pcId) {
        setItems([]);
        return;
      }
      if (isClientConnected) {
        const snapItems = Array.isArray(remoteSnapshot?.backpackItems)
          ? remoteSnapshot.backpackItems.filter(
              (item) => item.characterId === pcId && (Number(item.quantity) || 0) > 0
            )
          : [];
        setItems(snapItems);
        return;
      }
      setIsLoading(true);
      try {
        const res = await actions.getCharacterBackpackItems(pcId);
        if (res.success && Array.isArray(res.data)) {
          setItems(res.data.filter((item) => (Number(item.quantity) || 0) > 0));
        } else {
          setItems([]);
        }
      } catch (err) {
        console.error('Errore caricamento zaino:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [isClientConnected, remoteSnapshot?.backpackItems]
  );

  useEffect(() => {
    if (activePc?.id) {
      void loadBackpack(activePc.id);
    } else {
      setItems([]);
    }
  }, [activePc?.id, loadBackpack]);

  useEffect(() => {
    const handleDataUpdated = () => {
      if (activePc?.id && !isClientConnected) {
        void loadBackpack(activePc.id);
      }
    };
    window.addEventListener('dnd-data-updated', handleDataUpdated);
    return () => window.removeEventListener('dnd-data-updated', handleDataUpdated);
  }, [activePc?.id, isClientConnected, loadBackpack]);

  const openCreateDialog = () => {
    setEditingItem(null);
    setNewItemName('');
    setNewItemCategory('gear');
    setNewItemLocation(locationFilter !== 'all' ? locationFilter : DEFAULT_STORAGE_LOCATION);
    setNewItemCustomLocation('');
    setNewItemQty(1);
    setNewItemDamage('');
    setNewItemCharges('');
    setNewItemWeight('');
    setNewItemMastery('');
    setNewItemDesc('');
    setNewItemRarity(null);
    setNewItemProperties(null);
    setNewItemImageUrl(null);
    setCatalogSearch('');
    setCatalogScope(armoryAllowed && !objectsAllowed ? 'armory' : !armoryAllowed && objectsAllowed ? 'objects' : 'all');
    setSelectedCatalogName(null);
    setIsAddItemOpen(true);
  };

  const openEditDialog = (item: CharacterBackpackItem) => {
    setEditingItem(item);
    setNewItemName(item.name);
    setNewItemCategory(
      item.category === 'weapon' ||
        item.category === 'armor' ||
        item.category === 'consumable' ||
        item.category === 'magic'
        ? item.category
        : 'gear'
    );
    setNewItemLocation(normalizeStorageLocation(item.storageLocation));
    setNewItemCustomLocation('');
    setNewItemQty(item.quantity ?? 1);
    setNewItemDamage(item.damage || '');
    setNewItemCharges(item.charges != null ? String(item.charges) : '');
    setNewItemWeight(item.weight || '');
    setNewItemMastery(item.mastery || '');
    setNewItemDesc(item.description || '');
    setNewItemRarity(item.rarity || null);
    setNewItemProperties(item.properties || null);
    setNewItemImageUrl(item.imageUrl || null);
    setCatalogSearch('');
    setSelectedCatalogName(null);
    setIsAddItemOpen(true);
  };

  const handleSelectCatalogEntry = (entry: CatalogSearchEntry) => {
    setNewItemName(entry.name);
    setNewItemCategory(entry.category);
    setNewItemDamage(entry.damage);
    setNewItemCharges(entry.charges);
    setNewItemWeight(entry.weight || '');
    setNewItemMastery(entry.mastery || '');
    setNewItemDesc(entry.description);
    setNewItemRarity(entry.rarity || null);
    setNewItemProperties(entry.properties || null);
    setNewItemImageUrl(entry.imageUrl || null);
    setSelectedCatalogName(entry.name);
  };

  const handleSaveItem = async () => {
    if (!newItemName.trim() || !activePc) return;
    setIsSavingItem(true);
    try {
      const resolvedLocation =
        newItemLocation === '__custom__'
          ? registerCustomLocation(newItemCustomLocation.trim() || DEFAULT_STORAGE_LOCATION)
          : normalizeStorageLocation(newItemLocation);
      const payload = {
        ...(editingItem || {}),
        id: editingItem?.id,
        campaignId,
        characterId: activePc.id,
        name: newItemName.trim(),
        category: newItemCategory,
        storageLocation: resolvedLocation,
        quantity: Math.max(0, Number(newItemQty) || 0),
        damage: newItemDamage.trim() || null,
        charges: newItemCharges.trim() || null,
        weight: newItemWeight.trim() || null,
        mastery: newItemMastery.trim() || null,
        description: newItemDesc.trim() || null,
        rarity: newItemRarity,
        properties: newItemProperties,
        imageUrl: newItemImageUrl,
        source: editingItem?.source || ('player_added' as const),
      };

      const res = isClientConnected
        ? await upsertBackpackItemToMaster(payload)
        : await actions.saveCharacterBackpackItem(payload);

      if (res.success) {
        const destLabel = getStorageLocationLabel(resolvedLocation, true);
        toast({ title: editingItem ? 'Oggetto aggiornato!' : `Oggetto salvato in ${destLabel}!` });
        setIsAddItemOpen(false);
        setEditingItem(null);
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        if (!isClientConnected) {
          await loadBackpack(activePc.id);
        }
      } else {
        toast({ variant: 'destructive', title: 'Errore', description: res.error || 'Salvataggio fallito.' });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore', description: e.message });
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!activePc) return;
    try {
      const res = isClientConnected
        ? await deleteBackpackItemFromMaster(itemId, activePc.id)
        : await actions.deleteCharacterBackpackItem(itemId);

      if (res.success) {
        toast({ title: 'Oggetto rimosso dallo zaino.' });
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        if (!isClientConnected) {
          await loadBackpack(activePc.id);
        }
      } else {
        toast({ variant: 'destructive', title: 'Errore', description: res.error });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore', description: e.message });
    }
  };

  const handleUpdateQty = async (item: CharacterBackpackItem, nextQty: number) => {
    const clamped = Math.max(0, nextQty);
    if (clamped <= 0) {
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      await handleDeleteItem(item.id);
      return;
    }
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, quantity: clamped } : i)));
    try {
      const payload = { ...item, quantity: clamped };
      const res = isClientConnected
        ? await upsertBackpackItemToMaster(payload)
        : await actions.saveCharacterBackpackItem(payload);
      if (res.success) {
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
      }
    } catch (e) {
      console.error('Errore aggiornamento qtà:', e);
    }
  };

  const handleDecrementCharge = async (item: CharacterBackpackItem) => {
    const nextCharges = decrementChargeLabel(item.charges);
    if (nextCharges === null || nextCharges === item.charges) return;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, charges: nextCharges } : i)));
    try {
      const payload = { ...item, charges: nextCharges };
      const res = isClientConnected
        ? await upsertBackpackItemToMaster(payload)
        : await actions.saveCharacterBackpackItem(payload);
      if (res.success) {
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
      }
    } catch (e) {
      console.error('Errore aggiornamento cariche:', e);
    }
  };

  const handleMoveItem = async (item: CharacterBackpackItem, nextLocationRaw: string) => {
    const nextLocation = normalizeStorageLocation(nextLocationRaw);
    if (getStorageLocationKey(item.storageLocation) === getStorageLocationKey(nextLocation)) return;
    registerCustomLocation(nextLocation);
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, storageLocation: nextLocation } : i)));
    try {
      const payload = { ...item, storageLocation: nextLocation };
      const res = isClientConnected
        ? await upsertBackpackItemToMaster(payload)
        : await actions.saveCharacterBackpackItem(payload);
      if (res.success) {
        toast({
          title: 'Oggetto spostato',
          description: `"${item.name}" ora si trova in: ${getStorageLocationLabel(nextLocation, true)}.`,
        });
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
      }
    } catch (e) {
      console.error('Errore spostamento oggetto:', e);
    }
  };

  const handleCreateContainer = () => {
    const trimmed = newContainerName.trim();
    if (!trimmed) return;
    const savedLoc = registerCustomLocation(trimmed);
    setLocationFilter(savedLoc);
    setNewContainerName('');
    setIsAddingContainer(false);
    toast({ title: `Contenitore "${getStorageLocationLabel(savedLoc, true)}" pronto!` });
  };

  const openStarterKitBuilder = () => {
    setKitRows(
      DEFAULT_STARTER_KIT_DRAFT.map((row, idx) => ({
        ...row,
        tempId: `kit_${idx}_${Date.now()}`,
      }))
    );
    setIsKitDialogOpen(true);
  };

  const handleConfirmStarterKit = async () => {
    if (!activePc) return;
    const chosen = kitRows
      .filter((r) => r.selected && r.name.trim())
      .map((r) => ({
        name: r.name.trim(),
        category: r.category,
        quantity: Math.max(1, Number(r.quantity) || 1),
        damage: r.damage.trim() || null,
        charges: r.charges.trim() || null,
        weight: r.weight?.trim() || null,
        description: r.description.trim() || null,
      }));
    if (chosen.length === 0) {
      toast({ variant: 'destructive', title: 'Seleziona almeno un oggetto per il kit.' });
      return;
    }
    setIsApplyingKit(true);
    try {
      const res = await actions.applyStarterKitToCharacter(campaignId, activePc.id, chosen);
      if (res.success) {
        toast({ title: `Kit iniziale inviato nello zaino di ${activePc.name}!` });
        setIsKitDialogOpen(false);
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        await loadBackpack(activePc.id);
      } else {
        toast({ variant: 'destructive', title: 'Errore', description: res.error });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore', description: e.message });
    } finally {
      setIsApplyingKit(false);
    }
  };

  const activeLocations = useMemo(
    () => getUniqueStorageLocations(items, customLocations, false),
    [items, customLocations]
  );

  const allAssignableLocations = useMemo(
    () => getUniqueStorageLocations(items, customLocations, true),
    [items, customLocations]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filterKey = locationFilter === 'all' ? 'all' : getStorageLocationKey(locationFilter);
    return items.filter((item) => {
      if ((Number(item.quantity) || 0) <= 0) return false;
      if (filterKey !== 'all' && getStorageLocationKey(item.storageLocation) !== filterKey) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        const matches =
          item.name.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q) ||
          (item.damage || '').toLowerCase().includes(q) ||
          getStorageLocationLabel(item.storageLocation).toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [items, locationFilter, categoryFilter, searchQuery]);

  const { carriedWeightKg, storedWeightKg, selectedLocationWeightKg } = useMemo(() => {
    const catalog = { allWeapons: weapons, allArmor: armor, magicWeapons, magicArmor, allItems };
    let carried = 0;
    let stored = 0;
    let selectedLoc = 0;
    const filterKey = locationFilter === 'all' ? 'all' : getStorageLocationKey(locationFilter);
    for (const item of items) {
      const qty = Math.max(0, Number(item.quantity ?? 1));
      const unitKg = resolveItemWeightKg(item.name, item.weight, catalog);
      const w = unitKg * qty;
      if (isCarriedLocation(item.storageLocation)) carried += w;
      else stored += w;
      if (filterKey !== 'all' && getStorageLocationKey(item.storageLocation) === filterKey) {
        selectedLoc += w;
      }
    }
    return {
      carriedWeightKg: carried,
      storedWeightKg: stored,
      selectedLocationWeightKg: selectedLoc,
    };
  }, [items, locationFilter, weapons, armor, magicWeapons, magicArmor, allItems]);

  const isMaster = !playerMode && !isClientConnected;
  const canSearchArmory = isMaster;
  const canSearchObjects = isMaster;

  const searchableCatalog = useMemo<CatalogSearchEntry[]>(() => {
    if (!canSearchArmory && !canSearchObjects) return [];
    const uniqueMap = new Map<string, CatalogSearchEntry>();
    let idx = 0;

    if (canSearchArmory) {
      for (const a of armor) {
        const key = String(a?.name || '').trim().toLowerCase();
        if (key && !uniqueMap.has(key)) {
          uniqueMap.set(key, mapCatalogItemToEntry(a, 'armory', idx++));
        }
      }
      for (const w of weapons) {
        const key = String(w?.name || '').trim().toLowerCase();
        if (key && !uniqueMap.has(key)) {
          uniqueMap.set(key, mapCatalogItemToEntry(w, 'armory', idx++));
        }
      }
      for (const ma of magicArmor) {
        const key = String(ma?.name || '').trim().toLowerCase();
        if (key && !uniqueMap.has(key)) {
          uniqueMap.set(key, mapCatalogItemToEntry(ma, 'armory', idx++));
        }
      }
      for (const mw of magicWeapons) {
        const key = String(mw?.name || '').trim().toLowerCase();
        if (key && !uniqueMap.has(key)) {
          uniqueMap.set(key, mapCatalogItemToEntry(mw, 'armory', idx++));
        }
      }
    }

    for (const item of allItems) {
      const key = String(item?.name || '').trim().toLowerCase();
      if (!key || uniqueMap.has(key)) continue;
      const section: 'armory' | 'objects' = isArmoryCatalogCandidate(item) ? 'armory' : 'objects';
      if (section === 'armory' && !canSearchArmory) continue;
      if (section === 'objects' && !canSearchObjects) continue;
      uniqueMap.set(key, mapCatalogItemToEntry(item, section, idx++));
    }

    return Array.from(uniqueMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [canSearchArmory, canSearchObjects, armor, weapons, magicArmor, magicWeapons, allItems]);

  const filteredCatalogEntries = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const effectiveScope =
      catalogScope === 'armory' && !canSearchArmory
        ? 'objects'
        : catalogScope === 'objects' && !canSearchObjects
          ? 'armory'
          : catalogScope;

    return searchableCatalog
      .filter((entry) => {
        if (effectiveScope !== 'all' && entry.section !== effectiveScope) return false;
        if (!q) return true;
        return (
          entry.name.toLowerCase().includes(q) ||
          entry.typeLabel.toLowerCase().includes(q) ||
          (entry.rarity || '').toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q)
        );
      })
      .slice(0, 24);
  }, [searchableCatalog, catalogSearch, catalogScope, canSearchArmory, canSearchObjects]);

  return (
    <div className="w-full space-y-6 max-w-6xl mx-auto px-2 sm:px-4 py-4 sm:py-6">
      <Card className="border-amber-500/30 bg-card/90 backdrop-blur-md shadow-xl overflow-hidden">
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b">
          <div className="min-w-0 max-w-full">
            <CardTitle className="text-xl sm:text-2xl font-headline flex items-center gap-2 text-primary">
              <Package className="h-6 w-6 text-amber-500 shrink-0" />
              <span className="truncate">Zaino &amp; Casse (Contenitori)</span>
            </CardTitle>
            <CardDescription className="break-words">
              Gestisci l&apos;inventario addosso (Zaino) e i depositi (Cassa di Casa, Bastione, Gilda o contenitori personalizzati). Usa i filtri sotto o il menu a tendina su ogni oggetto per spostarlo.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto min-w-0 max-w-full">
            {visiblePcs.length > 1 && (
              <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-lg border w-full sm:w-auto max-w-full min-w-0 overflow-hidden">
                <span className="text-xs font-bold uppercase px-2 text-muted-foreground shrink-0">Eroe:</span>
                <select
                  value={activePc?.id || ''}
                  onChange={(e) => setSelectedPcId(e.target.value)}
                  className="bg-background border rounded px-2 py-1 text-xs font-semibold flex-1 min-w-0 w-full sm:w-auto sm:max-w-[230px] truncate"
                >
                  {visiblePcs.map((pc) => (
                    <option key={pc.id} value={pc.id}>
                      {pc.name} ({pc.class || 'Avventuriero'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isMaster && activePc && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openStarterKitBuilder}
                disabled={isApplyingKit}
                className="gap-1.5 border-amber-500/40 text-amber-300 bg-amber-950/20 hover:bg-amber-950/50 w-full sm:w-auto justify-center"
              >
                <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
                Kit Iniziale (Opzionale)
              </Button>
            )}

            {activePc && (
              <Button
                type="button"
                size="sm"
                onClick={openCreateDialog}
                className="gap-2 shadow-lg w-full sm:w-auto justify-center"
              >
                <Plus className="h-4 w-4 shrink-0" /> Aggiungi Oggetto
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          {!activePc ? (
            <div className="text-center py-12 text-muted-foreground">
              <User2 className="h-10 w-10 mx-auto opacity-40 mb-2" />
              <p>Nessun personaggio disponibile per lo zaino in questa sessione.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Banner Eroe + Ricerca/Filtri */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-muted/30 p-3 rounded-lg border min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative h-12 w-12 rounded-full overflow-hidden border bg-background shrink-0">
                    {activePc.imageUrl && !avatarLoadError ? (
                      <img
                        src={activePc.imageUrl}
                        alt={activePc.name}
                        className="h-full w-full object-cover"
                        onError={() => setAvatarLoadError(true)}
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-muted-foreground">
                        <User2 className="h-6 w-6" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-headline font-bold text-base sm:text-lg text-primary break-words leading-snug">
                      {activePc.name}
                    </h3>
                    <p className="text-xs text-muted-foreground break-words">
                      {[
                        activePc.race,
                        activePc.class,
                        activePc.archetype ? `(${activePc.archetype})` : null,
                        activePc.level ? `Liv. ${activePc.level}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-end">
                  <Badge variant="outline" className="h-8 px-2.5 font-mono text-xs gap-1.5 border-amber-500/40 bg-amber-950/20 text-amber-200 shrink-0">
                    <Scale className="h-3.5 w-3.5 text-amber-400" />
                    Peso Addosso (Zaino): {formatWeightKg(carriedWeightKg)}
                  </Badge>
                  {storedWeightKg > 0 && (
                    <Badge variant="outline" className="h-8 px-2.5 font-mono text-xs gap-1.5 border-sky-500/35 bg-sky-950/20 text-sky-200 shrink-0">
                      <Archive className="h-3.5 w-3.5 text-sky-400" />
                      {locationFilter !== 'all' && !isCarriedLocation(locationFilter)
                        ? `${getStorageLocationLabel(locationFilter, true)}: ${formatWeightKg(selectedLocationWeightKg)}`
                        : `Depositato: ${formatWeightKg(storedWeightKg)}`}
                    </Badge>
                  )}
                  <div className="relative w-full md:w-64">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cerca nell'inventario..."
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Posizioni / Contenitori (Zaino, Casse, Bastione, Gilda, Personalizzati) */}
              <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-amber-400" />
                    Posizione / Contenitori
                  </span>
                  {!isAddingContainer ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setIsAddingContainer(true)}
                      className="h-6 px-2 text-[10px] font-semibold gap-1 text-amber-300 hover:bg-amber-500/10"
                    >
                      <Plus className="h-3 w-3" /> Nuovo Contenitore
                    </Button>
                  ) : (
                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                      <Input
                        value={newContainerName}
                        onChange={(e) => setNewContainerName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCreateContainer();
                          }
                        }}
                        placeholder="es. Cassa in Taverna, Baule Nave..."
                        className="h-7 text-xs flex-1 sm:w-52"
                        autoFocus
                      />
                      <Button type="button" size="sm" onClick={handleCreateContainer} className="h-7 px-2.5 text-[11px]">
                        Crea
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setIsAddingContainer(false);
                          setNewContainerName('');
                        }}
                        className="h-7 w-7 p-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={locationFilter === 'all' ? 'default' : 'outline'}
                    onClick={() => setLocationFilter('all')}
                    className="h-7 px-2.5 text-[11px] font-semibold gap-1"
                  >
                    Tutti ({items.length})
                  </Button>
                  {activeLocations.map((loc) => {
                    const locKey = getStorageLocationKey(loc);
                    const count = items.filter((it) => getStorageLocationKey(it.storageLocation) === locKey).length;
                    const carried = isCarriedLocation(loc);
                    const isActive = locationFilter !== 'all' && getStorageLocationKey(locationFilter) === locKey;
                    return (
                      <Button
                        key={locKey}
                        type="button"
                        size="sm"
                        variant={isActive ? 'default' : 'outline'}
                        onClick={() => setLocationFilter(loc)}
                        className={cn(
                          'h-7 px-2.5 text-[11px] font-semibold gap-1',
                          !isActive && !carried && 'border-sky-500/35 text-sky-200 hover:bg-sky-950/30'
                        )}
                      >
                        {carried ? <Package className="h-3 w-3" /> : <Archive className="h-3 w-3" />}
                        {getStorageLocationLabel(loc, true)} ({count})
                      </Button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground leading-snug">
                  Solo gli oggetti nello <strong>Zaino</strong> contano nel peso trasportato e attivano le faretre in scheda. Puoi lasciare armi, scorte o tesori in casse, bastioni, gilde o contenitori personalizzati.
                </p>
              </div>

              {/* Filtri Categoria */}
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'weapon', 'armor', 'consumable', 'magic', 'gear'] as const).map((cat) => (
                  <Button
                    key={cat}
                    type="button"
                    size="sm"
                    variant={categoryFilter === cat ? 'default' : 'outline'}
                    onClick={() => setCategoryFilter(cat)}
                    className="h-7 px-2.5 text-[11px] font-semibold"
                  >
                    {CATEGORY_LABELS[cat]}
                  </Button>
                ))}
              </div>

              {isLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg space-y-3">
                  <Package className="h-10 w-10 mx-auto opacity-30" />
                  <p className="text-sm">
                    {items.length === 0
                      ? `Lo zaino di ${activePc.name} è attualmente vuoto.`
                      : 'Nessun oggetto corrisponde ai filtri attuali.'}
                  </p>
                  {items.length === 0 && (
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <Button type="button" size="sm" onClick={openCreateDialog} className="gap-1.5">
                        <Plus className="h-4 w-4" /> Inserisci Oggetto
                      </Button>
                      {isMaster && (
                        <Button type="button" variant="outline" size="sm" onClick={openStarterKitBuilder} className="gap-1.5">
                          <Sparkles className="h-4 w-4 text-amber-400" /> Prepara Kit Iniziale
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {filteredItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border bg-card/60 shadow-sm hover:border-primary/50 transition-all flex flex-col justify-between gap-2 relative"
                    >
                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        {item.source === 'master_sent' && (
                          <Badge
                            variant="secondary"
                            className="text-[9px] uppercase bg-amber-500/10 text-amber-500 border-amber-500/30"
                          >
                            DM
                          </Badge>
                        )}
                        {item.source === 'starter_kit' && (
                          <Badge
                            variant="secondary"
                            className="text-[9px] uppercase bg-sky-500/10 text-sky-500 border-sky-500/30"
                          >
                            Kit
                          </Badge>
                        )}
                      </div>

                      <div>
                        <div className="flex items-start gap-2 pr-12">
                          <h4 className="font-bold text-sm text-foreground leading-tight">{item.name}</h4>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1.5 items-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[9px] py-0 px-1.5 gap-1',
                              isCarriedLocation(item.storageLocation)
                                ? 'border-amber-500/40 text-amber-300 bg-amber-950/20'
                                : 'border-sky-500/40 text-sky-300 bg-sky-950/20'
                            )}
                          >
                            {isCarriedLocation(item.storageLocation) ? (
                              <Package className="h-2.5 w-2.5" />
                            ) : (
                              <Archive className="h-2.5 w-2.5" />
                            )}
                            {getStorageLocationLabel(item.storageLocation, true)}
                          </Badge>
                          <Badge variant="outline" className="text-[9px] uppercase py-0 px-1.5">
                            {CATEGORY_LABELS[item.category] || item.category}
                          </Badge>
                          {item.rarity && (
                            <Badge variant="secondary" className="text-[9px] uppercase py-0 px-1.5">
                              {item.rarity}
                            </Badge>
                          )}
                          {item.damage && (
                            <Badge variant="outline" className="text-[9px] font-mono py-0 px-1.5 text-rose-400">
                              {item.damage}
                            </Badge>
                          )}
                          {item.charges && (
                            <Badge variant="outline" className="text-[9px] font-mono py-0 px-1.5 text-amber-400 gap-1">
                              <Zap className="h-2.5 w-2.5" />
                              {item.charges}
                            </Badge>
                          )}
                          {getWeaponMasteryInfo(item.mastery) && (
                            <Badge variant="outline" className="text-[9px] py-0 px-1.5 border-emerald-500/40 text-emerald-300 gap-1">
                              <Swords className="h-2.5 w-2.5" />
                              {getWeaponMasteryInfo(item.mastery)!.label}
                            </Badge>
                          )}
                          {(() => {
                            const unitKg = resolveItemWeightKg(item.name, item.weight, {
                              allWeapons: weapons,
                              allArmor: armor,
                              magicWeapons,
                              magicArmor,
                              allItems,
                            });
                            if (unitKg <= 0 && !item.weight) return null;
                            const totalKg = unitKg * Math.max(0, Number(item.quantity ?? 1));
                            return (
                              <Badge variant="outline" className="text-[9px] font-mono py-0 px-1.5 border-stone-600 text-stone-300 gap-1">
                                <Scale className="h-2.5 w-2.5" />
                                {item.quantity > 1 && unitKg > 0
                                  ? `${formatWeightKg(totalKg)} (${formatWeightKg(unitKg)} cad.)`
                                  : unitKg > 0
                                    ? formatWeightKg(unitKg)
                                    : item.weight}
                              </Badge>
                            );
                          })()}
                        </div>
                        {item.description && (
                          <p className="text-xs text-muted-foreground mt-2 line-clamp-3 leading-relaxed italic">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-border/40 mt-1 gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] uppercase font-bold text-muted-foreground">Qtà:</span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item, item.quantity - 1)}
                            className="h-6 w-6 rounded bg-muted flex items-center justify-center font-bold text-xs hover:bg-muted-foreground/20"
                          >
                            -
                          </button>
                          <span className="text-xs font-bold min-w-5 text-center">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item, item.quantity + 1)}
                            className="h-6 w-6 rounded bg-muted flex items-center justify-center font-bold text-xs hover:bg-muted-foreground/20"
                          >
                            +
                          </button>

                          {item.charges && /\d+/.test(item.charges) && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleDecrementCharge(item)}
                              className="h-6 px-1.5 text-[10px] font-mono ml-1 border-amber-500/40 text-amber-400"
                              title="Scala 1 carica / uso"
                            >
                              -1 Carica
                            </Button>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <select
                            value={normalizeStorageLocation(item.storageLocation)}
                            onChange={(e) => {
                              if (e.target.value === '__edit__') {
                                openEditDialog(item);
                                return;
                              }
                              void handleMoveItem(item, e.target.value);
                            }}
                            title="Sposta in un altro contenitore"
                            className="h-7 max-w-[110px] rounded border border-border/60 bg-background px-1.5 text-[10px] text-foreground truncate"
                          >
                            {allAssignableLocations.map((loc) => (
                              <option key={getStorageLocationKey(loc)} value={loc}>
                                {getStorageLocationLabel(loc, true)}
                              </option>
                            ))}
                            <option value="__edit__">+ Altro...</option>
                          </select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            onClick={() => openEditDialog(item)}
                            title="Modifica oggetto"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            onClick={() => handleDeleteItem(item.id)}
                            title="Elimina oggetto"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog Aggiungi / Modifica Oggetto */}
      <Dialog open={isAddItemOpen} onOpenChange={setIsAddItemOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[90vh] overflow-y-auto overflow-x-hidden flex flex-col p-4 sm:p-6">
          <DialogHeader className="min-w-0 pr-7 text-left">
            <DialogTitle className="break-words">
              {editingItem ? 'Modifica Oggetto' : 'Nuovo Oggetto nello Zaino'}
            </DialogTitle>
            <DialogDescription className="break-words text-xs sm:text-sm">
              {editingItem
                ? `Aggiorna i dettagli o le cariche per ${activePc?.name || 'questo eroe'}.`
                : isMaster
                  ? `Cerca nei cataloghi (Armeria e Oggetti) o inserisci un oggetto personale per ${activePc?.name || 'questo eroe'}.`
                  : `Inserisci un oggetto personale nei contenitori di ${activePc?.name || 'questo eroe'}. Solo il Master può aggiungere oggetti dai cataloghi.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 min-w-0 w-full">
            {!editingItem && (
              (canSearchArmory || canSearchObjects) ? (
                <div className="space-y-2.5 rounded-lg border border-amber-500/25 bg-muted/30 p-2.5 sm:p-3 min-w-0 w-full overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5 min-w-0">
                      <Search className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Cerca in Armeria e Oggetti</span>
                    </span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {canSearchArmory && canSearchObjects && (
                        <Button
                          type="button"
                          size="sm"
                          variant={catalogScope === 'all' ? 'default' : 'outline'}
                          onClick={() => setCatalogScope('all')}
                          className="h-6 px-2 text-[10px] font-semibold"
                        >
                          Tutti
                        </Button>
                      )}
                      {canSearchArmory && (
                        <Button
                          type="button"
                          size="sm"
                          variant={catalogScope === 'armory' ? 'default' : 'outline'}
                          onClick={() => setCatalogScope('armory')}
                          className="h-6 px-2 text-[10px] font-semibold gap-1"
                        >
                          <Sword className="h-3 w-3 shrink-0" /> Armeria
                        </Button>
                      )}
                      {canSearchObjects && (
                        <Button
                          type="button"
                          size="sm"
                          variant={catalogScope === 'objects' ? 'default' : 'outline'}
                          onClick={() => setCatalogScope('objects')}
                          className="h-6 px-2 text-[10px] font-semibold gap-1"
                        >
                          <Sparkles className="h-3 w-3 shrink-0" /> Oggetti
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="relative min-w-0 w-full">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder={
                        canSearchArmory && canSearchObjects
                          ? 'Cerca arma, armatura, pozione o oggetto...'
                          : canSearchArmory
                            ? 'Cerca arma o armatura in Armeria...'
                            : 'Cerca oggetto o pozione in Oggetti...'
                      }
                      className="pl-8 pr-8 h-8 text-xs w-full min-w-0"
                    />
                    {catalogSearch && (
                      <button
                        type="button"
                        onClick={() => setCatalogSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        title="Pulisci ricerca"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {selectedCatalogName && (
                    <div className="flex items-center justify-between gap-2 rounded bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] text-emerald-300 min-w-0">
                      <span className="truncate flex items-center gap-1.5 min-w-0">
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          Precompilato da: <strong>{selectedCatalogName}</strong>
                        </span>
                      </span>
                    </div>
                  )}

                  {searchableCatalog.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground italic">
                      Nessun oggetto disponibile nei cataloghi sbloccati.
                    </p>
                  ) : filteredCatalogEntries.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground italic break-words">
                      Nessun risultato per &quot;{catalogSearch}&quot;. Puoi inserirlo manualmente sotto.
                    </p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto overflow-x-hidden space-y-1 pr-0.5 min-w-0 w-full">
                      {filteredCatalogEntries.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => handleSelectCatalogEntry(entry)}
                          className={cn(
                            'w-full max-w-full min-w-0 overflow-hidden text-left px-2 sm:px-2.5 py-1.5 rounded-md border text-xs transition-colors flex items-center justify-between gap-2',
                            selectedCatalogName === entry.name
                              ? 'bg-primary/15 border-primary/50 text-foreground'
                              : 'bg-background/70 border-border/60 hover:bg-muted/80'
                          )}
                        >
                          <div className="min-w-0 flex-1 overflow-hidden">
                            <div className="font-semibold truncate">{entry.name}</div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              {entry.typeLabel}
                              {entry.damage ? ` • ${entry.damage}` : ''}
                              {entry.mastery ? ` • Padronanza: ${entry.mastery}` : ''}
                              {entry.weight ? ` • ${entry.weight}` : ''}
                              {entry.rarity && entry.rarity !== 'Comune' ? ` • ${entry.rarity}` : ''}
                            </div>
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[9px] shrink-0 uppercase px-1.5',
                              entry.section === 'armory'
                                ? 'border-amber-500/40 text-amber-300'
                                : 'border-purple-500/40 text-purple-300'
                            )}
                          >
                            {entry.section === 'armory' ? 'Armeria' : 'Oggetti'}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground min-w-0">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
                  <span className="break-words min-w-0">
                    Solo il Master può aggiungere armi e oggetti dalle sezioni Armeria e Oggetti. Puoi comunque spostare ciò che possiedi tra Zaino e contenitori o annotare oggetti personali.
                  </span>
                </div>
              )
            )}

            <div className="space-y-1 min-w-0">
              <label className="text-xs font-bold uppercase">Nome Oggetto</label>
              <Input
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="es. Frecce, Faretra, Pozione, Pugnale..."
                className="w-full min-w-0"
              />
            </div>
            <div className="space-y-1.5 min-w-0">
              <label className="text-xs font-bold uppercase flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-amber-400" />
                Posizione / Contenitore
              </label>
              <select
                value={
                  newItemLocation === '__custom__'
                    ? '__custom__'
                    : allAssignableLocations.find((l) => getStorageLocationKey(l) === getStorageLocationKey(newItemLocation)) || '__custom__'
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setNewItemLocation(val);
                  if (val !== '__custom__') setNewItemCustomLocation('');
                }}
                className="w-full min-w-0 border rounded-md p-2 text-xs bg-background truncate"
              >
                {allAssignableLocations.map((loc) => (
                  <option key={getStorageLocationKey(loc)} value={loc}>
                    {getStorageLocationLabel(loc)}
                  </option>
                ))}
                <option value="__custom__">+ Altro contenitore personalizzato...</option>
              </select>
              {newItemLocation === '__custom__' && (
                <Input
                  value={newItemCustomLocation}
                  onChange={(e) => setNewItemCustomLocation(e.target.value)}
                  placeholder="es. Cassa in taverna, Baule della nave, Stanza segreta..."
                  className="w-full min-w-0 text-xs"
                />
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="space-y-1 min-w-0">
                <label className="text-xs font-bold uppercase">Categoria</label>
                <select
                  value={newItemCategory}
                  onChange={(e) => setNewItemCategory(e.target.value as any)}
                  className="w-full min-w-0 border rounded-md p-2 text-xs bg-background truncate"
                >
                  <option value="gear">Equipaggiamento</option>
                  <option value="weapon">Arma</option>
                  <option value="armor">Armatura / Scudo</option>
                  <option value="consumable">Consumabile / Pozione</option>
                  <option value="magic">Oggetto Magico</option>
                </select>
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-xs font-bold uppercase">Quantità</label>
                <Input
                  type="number"
                  min={0}
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(parseInt(e.target.value, 10) || 0)}
                  className="w-full min-w-0"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="space-y-1 min-w-0">
                <label className="text-xs font-bold uppercase">Danno / CA</label>
                <Input
                  value={newItemDamage}
                  onChange={(e) => setNewItemDamage(e.target.value)}
                  placeholder="es. 1d6 tagliente"
                  className="w-full min-w-0"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-xs font-bold uppercase">Cariche / Usi</label>
                <Input
                  value={newItemCharges}
                  onChange={(e) => setNewItemCharges(e.target.value)}
                  placeholder="es. 3 cariche"
                  className="w-full min-w-0"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="space-y-1 min-w-0">
                <label className="text-xs font-bold uppercase">Peso unitario (Kg)</label>
                <Input
                  value={newItemWeight}
                  onChange={(e) => setNewItemWeight(e.target.value)}
                  placeholder="es. 0,5 kg"
                  className="w-full min-w-0"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-xs font-bold uppercase">Padronanza 5e (Armi)</label>
                <select
                  value={newItemMastery}
                  onChange={(e) => setNewItemMastery(e.target.value)}
                  className="w-full min-w-0 border rounded-md p-2 text-xs bg-background truncate"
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
            <div className="space-y-1 min-w-0">
              <label className="text-xs font-bold uppercase">Descrizione / Proprietà</label>
              <Textarea
                value={newItemDesc}
                onChange={(e) => setNewItemDesc(e.target.value)}
                placeholder="Effetti, peso o note..."
                className="min-h-[80px] text-xs w-full min-w-0"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsAddItemOpen(false)} className="w-full sm:w-auto">
              Annulla
            </Button>
            <Button type="button" onClick={handleSaveItem} disabled={isSavingItem || !newItemName.trim()} className="w-full sm:w-auto">
              {isSavingItem ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              {editingItem ? 'Salva Modifiche' : 'Salva nello Zaino'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Master: Kit Iniziale Personalizzabile (Solo su scelta del Master) */}
      {isMaster && (
        <Dialog open={isKitDialogOpen} onOpenChange={setIsKitDialogOpen}>
          <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-400" />
                Prepara Kit Iniziale per {activePc?.name}
              </DialogTitle>
              <DialogDescription>
                Questo kit viene creato solo se decidi di assegnarlo. Personalizza, seleziona o rimuovi gli oggetti prima di inviarli nello zaino dell&apos;eroe.
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-1">
              {kitRows.map((row, idx) => (
                <div key={row.tempId} className="grid grid-cols-12 gap-1.5 items-center border rounded-lg p-2 bg-muted/20">
                  <div className="col-span-1 flex justify-center">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) => {
                        setKitRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, selected: e.target.checked } : r))
                        );
                      }}
                      className="h-4 w-4 accent-amber-500 cursor-pointer"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <Input
                      type="number"
                      min={1}
                      value={row.quantity}
                      onChange={(e) => {
                        const qty = Math.max(1, parseInt(e.target.value, 10) || 1);
                        setKitRows((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: qty } : r)));
                      }}
                      className="h-8 text-xs text-center px-1"
                    />
                  </div>
                  <div className="col-span-9 sm:col-span-4">
                    <Input
                      value={row.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setKitRows((prev) => prev.map((r, i) => (i === idx ? { ...r, name: val } : r)));
                      }}
                      placeholder="Nome oggetto..."
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <select
                      value={row.category}
                      onChange={(e) => {
                        const val = e.target.value as StarterKitDraftRow['category'];
                        setKitRows((prev) => prev.map((r, i) => (i === idx ? { ...r, category: val } : r)));
                      }}
                      className="w-full h-8 border rounded-md px-1.5 text-xs bg-background"
                    >
                      <option value="gear">Equipaggiamento</option>
                      <option value="weapon">Arma</option>
                      <option value="armor">Armatura</option>
                      <option value="consumable">Consumabile</option>
                      <option value="magic">Magico</option>
                    </select>
                  </div>
                  <div className="col-span-5 sm:col-span-2">
                    <Input
                      value={row.charges || row.damage}
                      onChange={(e) => {
                        const val = e.target.value;
                        setKitRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? r.category === 'consumable' || r.category === 'magic'
                                ? { ...r, charges: val }
                                : { ...r, damage: val }
                              : r
                          )
                        );
                      }}
                      placeholder="Cariche/Danno"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setKitRows((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setKitRows((prev) => [
                    ...prev,
                    {
                      tempId: `kit_custom_${Date.now()}`,
                      selected: true,
                      name: '',
                      category: 'gear',
                      quantity: 1,
                      damage: '',
                      charges: '',
                      description: '',
                    },
                  ])
                }
                className="gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Aggiungi Riga al Kit
              </Button>
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" variant="ghost" onClick={() => setIsKitDialogOpen(false)}>
                Annulla
              </Button>
              <Button type="button" onClick={handleConfirmStarterKit} disabled={isApplyingKit} className="gap-1.5">
                {isApplyingKit ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Conferma e Invia Kit Iniziale
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
