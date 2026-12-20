'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Castle,
  Shield,
  Sword,
  Plus,
  Trash2,
  Coins,
  Users,
  Calendar,
  Dices,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Wrench,
  ArrowUpCircle,
  RefreshCw,
  ScrollText,
  Clock,
  Search,
  Edit3,
  Minus,
  Sparkles,
  Package,
  Send,
  Hammer,
  Loader2,
  Check,
  HelpCircle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import {
  BASTION_ACQUISITION_TABLE,
  BASTION_DEFENSIVE_WALL_RULES,
  BASTION_EVENTS_TABLE,
  BASTION_ORDERS,
  BASTION_SPACE_INFO,
  BASTION_TURN_DAYS,
  BASIC_FACILITIES,
  SPECIAL_FACILITIES,
  getBasicFacilityById,
  getDefaultStarterBasicFacilities,
  getMaxSpecialFacilitiesForLevel,
  getSpecialFacilityById,
} from '@/lib/bastion-rules';
import type {
  Bastion,
  BastionBasicFacilityInstance,
  BastionCompletedReward,
  BastionFacilityInstance,
  BastionOrder,
  BastionProductionTask,
  BastionSpace,
  CampaignWithRelations,
  Npc,
  PlayerCharacter,
  WorldLocation,
} from '@/lib/types';

type BastionManagerProps = {
  campaign: CampaignWithRelations;
  worldLocations?: WorldLocation[];
  npcs?: Npc[];
  playerModeActive?: boolean;
};

const STATUS_META: Record<
  Bastion['status'],
  { label: string; className: string }
> = {
  active: { label: 'Attivo', className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  neglected: { label: 'Trascurato', className: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  abandoned: { label: 'Abbandonato', className: 'bg-red-500/15 text-red-300 border-red-500/30' },
  ruined: { label: 'In Rovina', className: 'bg-red-900/40 text-red-200 border-red-700/50' },
};

function makeLocalId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getPcLevel(pc?: PlayerCharacter | null): number {
  const raw = Number((pc as any)?.level ?? 5);
  if (!Number.isFinite(raw) || raw < 1) return 5;
  return Math.min(20, Math.floor(raw));
}

export function BastionManager({
  campaign,
  worldLocations = [],
  npcs = [],
}: BastionManagerProps) {
  const { toast } = useToast();
  const pcs = useMemo(() => campaign.playerCharacters || [], [campaign.playerCharacters]);

  const [bastions, setBastions] = useState<Bastion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedPcId, setSelectedPcId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>('special');

  // Dialogs
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createLocationId, setCreateLocationId] = useState<string>('none');
  const [createDescription, setCreateDescription] = useState('');

  const [addSpecialOpen, setAddSpecialOpen] = useState(false);
  const [specialSearch, setSpecialSearch] = useState('');
  const [specialTierFilter, setSpecialTierFilter] = useState<string>('all');

  const [addBasicOpen, setAddBasicOpen] = useState(false);
  const [newBasicFacilityId, setNewBasicFacilityId] = useState(BASIC_FACILITIES[0].id);
  const [newBasicSpace, setNewBasicSpace] = useState<BastionSpace>('roomy');
  const [newBasicCustomName, setNewBasicCustomName] = useState('');

  const [editMetaOpen, setEditMetaOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editLevel, setEditLevel] = useState('5');
  const [editLocationId, setEditLocationId] = useState('none');
  const [editDescription, setEditDescription] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [customEventRoll, setCustomEventRoll] = useState('');
  const [goldDeltaInput, setGoldDeltaInput] = useState('100');
  const [isGeneratingAi, setIsGeneratingAi] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Production Queue dialog state
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [taskFacilityId, setTaskFacilityId] = useState('');
  const [taskOrder, setTaskOrder] = useState<BastionOrder>('craft');
  const [taskItemName, setTaskItemName] = useState('');
  const [taskCategory, setTaskCategory] = useState('gear');
  const [taskTotalDays, setTaskTotalDays] = useState('7');
  const [taskQuantity, setTaskQuantity] = useState('1');
  const [taskCostGp, setTaskCostGp] = useState('0');
  const [taskNotes, setTaskNotes] = useState('');

  const loadBastions = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await actions.getBastionsAction(campaign.id);
      if (res?.success && Array.isArray(res.data)) {
        setBastions(res.data);
      } else {
        setBastions([]);
        if (res?.error) {
          toast({ variant: 'destructive', title: 'Errore Bastioni', description: res.error });
        }
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore caricamento', description: e?.message || 'Errore di rete' });
    } finally {
      setIsLoading(false);
    }
  }, [campaign.id, toast]);

  useEffect(() => {
    void loadBastions();
  }, [loadBastions]);

  useEffect(() => {
    if (!selectedPcId && pcs.length > 0) {
      const firstWithBastion = pcs.find((pc) => bastions.some((b) => b.playerCharacterId === pc.id));
      setSelectedPcId(firstWithBastion?.id || pcs[0].id);
    } else if (selectedPcId && pcs.length > 0 && !pcs.some((pc) => pc.id === selectedPcId)) {
      setSelectedPcId(pcs[0].id);
    }
  }, [pcs, bastions, selectedPcId]);

  const selectedPc = useMemo(
    () => pcs.find((pc) => pc.id === selectedPcId) || null,
    [pcs, selectedPcId]
  );

  const activeBastion = useMemo(
    () => bastions.find((b) => b.playerCharacterId === selectedPcId) || null,
    [bastions, selectedPcId]
  );

  const persistBastion = useCallback(
    async (updated: Bastion, successToast?: string) => {
      setIsSaving(true);
      try {
        const res = await actions.saveBastionAction(updated);
        if (res?.success && res.data) {
          setBastions((prev) => {
            const exists = prev.some((b) => b.id === res.data.id);
            if (exists) return prev.map((b) => (b.id === res.data.id ? res.data : b));
            return [res.data, ...prev];
          });
          if (successToast) {
            toast({ title: successToast });
          }
          return res.data as Bastion;
        }
        toast({ variant: 'destructive', title: 'Salvataggio fallito', description: res?.error || 'Errore' });
        return null;
      } finally {
        setIsSaving(false);
      }
    },
    [toast]
  );

  const handleOpenCreate = () => {
    if (!selectedPc) return;
    setCreateName(`Bastione di ${selectedPc.name}`);
    setCreateLocationId('none');
    setCreateDescription('');
    setCreateOpen(true);
  };

  const handleCreateBastion = async () => {
    if (!selectedPc || !createName.trim()) return;
    const pcLvl = getPcLevel(selectedPc);
    const created = await actions.saveBastionAction({
      campaignId: campaign.id,
      playerCharacterId: selectedPc.id,
      name: createName.trim(),
      locationId: createLocationId === 'none' ? null : createLocationId,
      description: createDescription.trim(),
      characterLevel: pcLvl,
      basicFacilities: getDefaultStarterBasicFacilities(),
      facilities: [],
      defendersCount: 0,
      hasDefensiveWalls: false,
      wallSquares: 0,
      armoryStocked: false,
      treasuryGp: 0,
      currentDay: 0,
      currentTurn: 0,
      missedTurns: 0,
      status: 'active',
    });
    if (created?.success && created.data) {
      setBastions((prev) => [created.data, ...prev.filter((b) => b.id !== created.data.id)]);
      setCreateOpen(false);
      toast({
        title: 'Bastione Fondato!',
        description: `${created.data.name} creato con 2 strutture base gratuite (1 Angusta, 1 Spaziosa).`,
      });
    } else {
      toast({ variant: 'destructive', title: 'Errore', description: created?.error || 'Creazione fallita.' });
    }
  };

  const handleDeleteBastion = async () => {
    if (!activeBastion) return;
    const res = await actions.deleteBastionAction(activeBastion.id);
    if (res?.success) {
      setBastions((prev) => prev.filter((b) => b.id !== activeBastion.id));
      toast({ title: 'Bastione eliminato' });
    } else {
      toast({ variant: 'destructive', title: 'Errore', description: res?.error });
    }
  };

  const openEditMeta = () => {
    if (!activeBastion) return;
    setEditName(activeBastion.name);
    setEditLevel(String(activeBastion.characterLevel));
    setEditLocationId(activeBastion.locationId || 'none');
    setEditDescription(activeBastion.description || '');
    setEditNotes(activeBastion.notes || '');
    setEditMetaOpen(true);
  };

  const handleSaveMeta = async () => {
    if (!activeBastion || !editName.trim()) return;
    const lvl = Math.max(1, Math.min(20, Number(editLevel) || activeBastion.characterLevel));
    const saved = await persistBastion(
      {
        ...activeBastion,
        name: editName.trim(),
        characterLevel: lvl,
        locationId: editLocationId === 'none' ? null : editLocationId,
        description: editDescription.trim(),
        notes: editNotes,
      },
      'Dettagli Bastione aggiornati'
    );
    if (saved) setEditMetaOpen(false);
  };

  // Calculations
  const maxSpecialSlots = activeBastion ? getMaxSpecialFacilitiesForLevel(activeBastion.characterLevel) : 0;
  const usedSpecialSlots = activeBastion ? activeBastion.facilities.length : 0;
  const hasBarrack = useMemo(
    () => Boolean(activeBastion?.facilities.some((f) => f.facilityId === 'barrack')),
    [activeBastion]
  );
  const barrackCap = useMemo(() => {
    if (!activeBastion) return 0;
    return activeBastion.facilities
      .filter((f) => f.facilityId === 'barrack')
      .reduce((acc, f) => acc + (f.space === 'vast' ? 25 : 12), 0);
  }, [activeBastion]);
  const hasSmithy = useMemo(
    () => Boolean(activeBastion?.facilities.some((f) => f.facilityId === 'smithy')),
    [activeBastion]
  );
  const armoryRestockCost = useMemo(() => {
    if (!activeBastion) return 0;
    const base = 100 + 100 * activeBastion.defendersCount;
    return hasSmithy ? Math.ceil(base / 2) : base;
  }, [activeBastion, hasSmithy]);

  const handleAddSpecialFacility = async (facilityId: string) => {
    if (!activeBastion) return;
    const def = getSpecialFacilityById(facilityId);
    if (!def) return;
    if (activeBastion.facilities.length >= maxSpecialSlots) {
      toast({
        variant: 'destructive',
        title: 'Limite slot raggiunto',
        description: `Al livello ${activeBastion.characterLevel} il Bastione può avere al massimo ${maxSpecialSlots} strutture speciali.`,
      });
      return;
    }
    const newInst: BastionFacilityInstance = {
      instanceId: makeLocalId('sf'),
      facilityId: def.id,
      customName: def.name,
      space: def.space,
      status: 'active',
      hirelingsCount: def.hirelings,
      hirelingNames: '',
      npcId: null,
      lastOrder: null,
      pendingOrder: def.primaryOrder,
      notes: '',
    };
    const saved = await persistBastion(
      {
        ...activeBastion,
        facilities: [...activeBastion.facilities, newInst],
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'build',
            title: `Aggiunta Struttura Speciale: ${def.name}`,
            description: `Spazio ${BASTION_SPACE_INFO[def.space].label}, ${def.hirelings} dipendente/i. Costo: 0 MO / 0 gg (regola ufficiale DMG 2024).`,
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      `${def.name} aggiunta al Bastione`
    );
    if (saved) setAddSpecialOpen(false);
  };

  const handleUpdateFacility = async (instanceId: string, patch: Partial<BastionFacilityInstance>) => {
    if (!activeBastion) return;
    const nextFacilities = activeBastion.facilities.map((f) =>
      f.instanceId === instanceId ? { ...f, ...patch } : f
    );
    await persistBastion({ ...activeBastion, facilities: nextFacilities });
  };

  const handleRemoveFacility = async (instanceId: string) => {
    if (!activeBastion) return;
    const target = activeBastion.facilities.find((f) => f.instanceId === instanceId);
    const nextFacilities = activeBastion.facilities.filter((f) => f.instanceId !== instanceId);
    await persistBastion(
      {
        ...activeBastion,
        facilities: nextFacilities,
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'build',
            title: `Rimossa/Sostituita: ${target?.customName || 'Struttura Speciale'}`,
            description: 'Slot speciale liberato (consentito 1 cambio per avanzamento di livello).',
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      'Struttura rimossa'
    );
  };

  const handleEnlargeSpecialFacility = async (inst: BastionFacilityInstance) => {
    if (!activeBastion) return;
    const def = getSpecialFacilityById(inst.facilityId);
    if (!def?.enlargeableTo?.length || inst.space === 'vast') return;
    const cost = def.enlargeCostGp || 2000;
    const nextTreasury = activeBastion.treasuryGp - cost;
    const nextFacilities = activeBastion.facilities.map((f) =>
      f.instanceId === inst.instanceId ? { ...f, space: 'vast' as BastionSpace } : f
    );
    await persistBastion(
      {
        ...activeBastion,
        treasuryGp: Math.max(0, nextTreasury),
        facilities: nextFacilities,
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'build',
            title: `Ampliata: ${inst.customName || def.name} → Vasta`,
            description: `Costo previsto DMG 2024: ${cost} MO (scalati dalla tesoreria se disponibili).`,
            goldDelta: activeBastion.treasuryGp >= cost ? -cost : 0,
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      `${inst.customName || def.name} ampliata a Vasta`
    );
  };

  const handleAddBasicFacility = async () => {
    if (!activeBastion) return;
    const def = getBasicFacilityById(newBasicFacilityId);
    if (!def) return;
    const spaceMeta = BASTION_SPACE_INFO[newBasicSpace];
    const newInst: BastionBasicFacilityInstance = {
      instanceId: makeLocalId('bf'),
      facilityId: def.id,
      customName: newBasicCustomName.trim() || def.name,
      space: newBasicSpace,
      underConstructionDaysLeft: spaceMeta.buildDays,
      notes: '',
    };
    const saved = await persistBastion(
      {
        ...activeBastion,
        treasuryGp: Math.max(0, activeBastion.treasuryGp - spaceMeta.buildCostGp),
        basicFacilities: [...activeBastion.basicFacilities, newInst],
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'build',
            title: `Costruzione Struttura Base: ${newInst.customName} (${spaceMeta.label})`,
            description: `Costo DMG 2024: ${spaceMeta.buildCostGp} MO · Tempo: ${spaceMeta.buildDays} giorni.`,
            goldDelta: activeBastion.treasuryGp >= spaceMeta.buildCostGp ? -spaceMeta.buildCostGp : 0,
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      `${newInst.customName} aggiunta`
    );
    if (saved) {
      setNewBasicCustomName('');
      setAddBasicOpen(false);
    }
  };

  const handleEnlargeBasicFacility = async (inst: BastionBasicFacilityInstance) => {
    if (!activeBastion) return;
    const spaceMeta = BASTION_SPACE_INFO[inst.space];
    if (!spaceMeta.enlargeTo || !spaceMeta.enlargeCostGp || !spaceMeta.enlargeDays) return;
    const nextSpace = spaceMeta.enlargeTo;
    const nextBasic = activeBastion.basicFacilities.map((b) =>
      b.instanceId === inst.instanceId
        ? { ...b, space: nextSpace, underConstructionDaysLeft: spaceMeta.enlargeDays }
        : b
    );
    await persistBastion(
      {
        ...activeBastion,
        treasuryGp: Math.max(0, activeBastion.treasuryGp - spaceMeta.enlargeCostGp),
        basicFacilities: nextBasic,
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'build',
            title: `Ampliamento Base: ${inst.customName || inst.facilityId} → ${BASTION_SPACE_INFO[nextSpace].label}`,
            description: `Costo DMG 2024: ${spaceMeta.enlargeCostGp} MO · Tempo: ${spaceMeta.enlargeDays} giorni.`,
            goldDelta: activeBastion.treasuryGp >= spaceMeta.enlargeCostGp ? -spaceMeta.enlargeCostGp : 0,
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      'Ampliamento avviato'
    );
  };

  const handleRemoveBasicFacility = async (instanceId: string) => {
    if (!activeBastion) return;
    await persistBastion(
      {
        ...activeBastion,
        basicFacilities: activeBastion.basicFacilities.filter((b) => b.instanceId !== instanceId),
      },
      'Struttura base rimossa'
    );
  };

  const handleAdjustTreasury = async (delta: number, reason: string) => {
    if (!activeBastion || !delta) return;
    const next = Math.max(0, activeBastion.treasuryGp + delta);
    await persistBastion(
      {
        ...activeBastion,
        treasuryGp: next,
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'treasury',
            title: delta > 0 ? `Entrata Tesoreria (+${delta} MO)` : `Spesa Tesoreria (${delta} MO)`,
            description: `${reason}. Saldo attuale: ${next} MO.`,
            goldDelta: delta,
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      `Tesoreria aggiornata: ${next} MO`
    );
  };

  const handleAdvanceTurn = async (mode: 'orders' | 'maintain') => {
    if (!activeBastion) return;
    setIsSaving(true);
    try {
      const ordersByInstance: Record<string, { order: BastionOrder; notes?: string }> = {};
      if (mode === 'orders') {
        for (const f of activeBastion.facilities) {
          if (f.status === 'active' && f.pendingOrder) {
            ordersByInstance[f.instanceId] = { order: f.pendingOrder };
          }
        }
      }
      const parsedRoll = customEventRoll.trim() ? Number(customEventRoll.trim()) : undefined;
      const validRoll = parsedRoll && parsedRoll >= 1 && parsedRoll <= 100 ? parsedRoll : undefined;

      const res = await actions.advanceBastionTurnAction(activeBastion.id, mode, {
        customRoll: mode === 'maintain' ? validRoll : undefined,
        ordersByInstance,
      });

      if (res?.success && res.data?.bastion) {
        setBastions((prev) =>
          prev.map((b) => (b.id === res.data.bastion.id ? res.data.bastion : b))
        );
        setCustomEventRoll('');
        const firstEntry = res.data.createdEntries?.[0];
        toast({
          title: firstEntry?.title || `Turno #${res.data.bastion.currentTurn} completato`,
          description: firstEntry?.description,
        });
      } else {
        toast({ variant: 'destructive', title: 'Errore turno', description: res?.error || 'Operazione fallita' });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestockArmoryWithGold = async () => {
    if (!activeBastion || activeBastion.armoryStocked) return;
    if (activeBastion.treasuryGp < armoryRestockCost) {
      toast({
        variant: 'destructive',
        title: 'Fondi insufficienti in Tesoreria',
        description: `Servono ${armoryRestockCost} MO per rifornire l'Armeria (saldo attuale: ${activeBastion.treasuryGp} MO).`,
      });
      return;
    }
    const nextTreasury = activeBastion.treasuryGp - armoryRestockCost;
    await persistBastion(
      {
        ...activeBastion,
        treasuryGp: nextTreasury,
        armoryStocked: true,
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'treasury',
            title: `Armeria Rifornita (−${armoryRestockCost} MO)`,
            description: `Acquistate armi e armature per ${activeBastion.defendersCount} difensori${hasSmithy ? ' (sconto 50% Fucina applicato)' : ''}. I dadi perdita in caso di Attacco passano a d8.`,
            goldDelta: -armoryRestockCost,
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      `Armeria rifornita (−${armoryRestockCost} MO)`
    );
  };

  const handleOpenAddTask = (preselectedFacilityId?: string) => {
    if (!activeBastion) return;
    const activeFacs = activeBastion.facilities.filter((f) => f.status === 'active');
    const chosen =
      activeFacs.find((f) => f.instanceId === preselectedFacilityId) ||
      activeFacs[0] ||
      activeBastion.facilities[0];
    if (!chosen) {
      toast({
        variant: 'destructive',
        title: 'Nessuna Struttura Speciale',
        description: 'Aggiungi almeno una Struttura Speciale per avviare una coda di produzione.',
      });
      return;
    }
    const def = getSpecialFacilityById(chosen.facilityId);
    setTaskFacilityId(chosen.instanceId);
    setTaskOrder(chosen.pendingOrder || def?.primaryOrder || 'craft');
    setTaskItemName('');
    setTaskCategory('gear');
    setTaskTotalDays('7');
    setTaskQuantity('1');
    setTaskCostGp('0');
    setTaskNotes('');
    setAddTaskOpen(true);
  };

  const handleAddProductionTask = async () => {
    if (!activeBastion || !taskFacilityId || !taskItemName.trim()) return;
    const fac = activeBastion.facilities.find((f) => f.instanceId === taskFacilityId);
    if (!fac) return;
    const def = getSpecialFacilityById(fac.facilityId);
    const facName = fac.customName || def?.name || fac.facilityId;
    const totalDays = Math.max(1, Number(taskTotalDays) || 7);
    const quantity = Math.max(1, Number(taskQuantity) || 1);
    const costGp = Math.max(0, Number(taskCostGp) || 0);

    if (costGp > activeBastion.treasuryGp) {
      toast({
        variant: 'destructive',
        title: 'Fondi insufficienti in Tesoreria',
        description: `Costo materiali ${costGp} MO superiore al saldo (${activeBastion.treasuryGp} MO).`,
      });
      return;
    }

    const newTask: BastionProductionTask = {
      id: makeLocalId('task'),
      facilityInstanceId: fac.instanceId,
      facilityName: facName,
      order: taskOrder,
      itemName: taskItemName.trim(),
      itemCategory: taskCategory,
      totalDays,
      remainingDays: totalDays,
      quantity,
      costGp: costGp || undefined,
      notes: taskNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const nextQueue = [...(activeBastion.productionQueue || []), newTask];
    const nextTreasury = activeBastion.treasuryGp - costGp;
    const nextFacilities = activeBastion.facilities.map((f) =>
      f.instanceId === fac.instanceId ? { ...f, pendingOrder: taskOrder } : f
    );

    const saved = await persistBastion(
      {
        ...activeBastion,
        treasuryGp: nextTreasury,
        facilities: nextFacilities,
        productionQueue: nextQueue,
        eventLog: [
          {
            id: makeLocalId('log'),
            timestamp: new Date().toISOString(),
            turn: activeBastion.currentTurn,
            day: activeBastion.currentDay,
            type: 'build',
            title: `Iniziata Produzione: ${newTask.itemName}${quantity > 1 ? ` ×${quantity}` : ''}`,
            description: `${facName} (${BASTION_ORDERS[taskOrder].label}) · ${totalDays} giorni richiesti${costGp > 0 ? ` · Spesi ${costGp} MO` : ''}.`,
            goldDelta: costGp > 0 ? -costGp : undefined,
          },
          ...activeBastion.eventLog,
        ].slice(0, 150),
      },
      `Compito "${newTask.itemName}" messo in coda`
    );
    if (saved) setAddTaskOpen(false);
  };

  const handleRemoveProductionTask = async (taskId: string) => {
    if (!activeBastion) return;
    await persistBastion(
      {
        ...activeBastion,
        productionQueue: (activeBastion.productionQueue || []).filter((t) => t.id !== taskId),
      },
      'Compito rimosso dalla coda'
    );
  };

  const handleSendRewardToBackpack = async (reward: BastionCompletedReward) => {
    if (!activeBastion || reward.claimed) return;
    setIsSaving(true);
    try {
      const cat =
        reward.itemCategory === 'consumable' ||
        reward.itemCategory === 'weapon' ||
        reward.itemCategory === 'armor' ||
        reward.itemCategory === 'treasure'
          ? reward.itemCategory
          : 'gear';
      const sendRes = await actions.sendItemToCharacterBackpack(
        campaign.id,
        activeBastion.playerCharacterId,
        {
          name: reward.itemName,
          category: cat,
          quantity: Math.max(1, Number(reward.quantity) || 1),
          description: `Prodotto dal Bastione "${activeBastion.name}" (${reward.facilityName}, Turno #${reward.completedTurn}).${reward.notes ? ` ${reward.notes}` : ''}`,
        }
      );
      if (!sendRes?.success) {
        toast({
          variant: 'destructive',
          title: 'Invio fallito',
          description: sendRes?.error || 'Impossibile inviare allo zaino del PG.',
        });
        return;
      }
      const nextCompleted = (activeBastion.completedItems || []).map((c) =>
        c.id === reward.id ? { ...c, claimed: true } : c
      );
      await persistBastion(
        {
          ...activeBastion,
          completedItems: nextCompleted,
        },
        `${reward.itemName} inviato nello Zaino di ${selectedPc?.name || 'PG'}`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveCompletedReward = async (rewardId: string) => {
    if (!activeBastion) return;
    await persistBastion(
      {
        ...activeBastion,
        completedItems: (activeBastion.completedItems || []).filter((c) => c.id !== rewardId),
      },
      'Voce rimossa dallo storico completati'
    );
  };

  const handleGenerateAiOverview = async () => {
    if (!activeBastion || !selectedPc) return;
    setIsGeneratingAi('overview');
    try {
      const res = await actions.generateBastionContentAction({
        campaignId: campaign.id,
        mode: 'overview',
        bastionName: activeBastion.name,
        ownerName: selectedPc.name,
        characterLevel: activeBastion.characterLevel,
        locationName: linkedLocation?.name,
      });
      if (res?.success && res.data?.narrative) {
        const nextDescription = res.data.title
          ? `${res.data.title} — ${res.data.narrative}`
          : res.data.narrative;
        const hookNote = res.data.plotHook
          ? `\n[Voce locale IA]: ${res.data.plotHook}`
          : '';
        await persistBastion(
          {
            ...activeBastion,
            description: nextDescription,
            notes: `${activeBastion.notes || ''}${hookNote}`.trim(),
          },
          'Descrizione del Bastione generata con IA'
        );
      } else {
        toast({
          variant: 'destructive',
          title: 'Generazione IA fallita',
          description: res?.error || 'Controlla la chiave Gemini nelle impostazioni.',
        });
      }
    } finally {
      setIsGeneratingAi(null);
    }
  };

  const handleGenerateAiFacility = async (inst: BastionFacilityInstance) => {
    if (!activeBastion || !selectedPc) return;
    const def = getSpecialFacilityById(inst.facilityId);
    const facTitle = inst.customName || def?.name || inst.facilityId;
    setIsGeneratingAi(inst.instanceId);
    try {
      const res = await actions.generateBastionContentAction({
        campaignId: campaign.id,
        mode: 'facility',
        bastionName: activeBastion.name,
        ownerName: selectedPc.name,
        characterLevel: activeBastion.characterLevel,
        locationName: linkedLocation?.name,
        facilityName: facTitle,
      });
      if (res?.success && res.data?.narrative) {
        const composedNote = [
          res.data.title ? `${res.data.title}: ${res.data.narrative}` : res.data.narrative,
          res.data.plotHook ? `Spunto: ${res.data.plotHook}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        await handleUpdateFacility(inst.instanceId, {
          hirelingNames: res.data.hirelingNote || inst.hirelingNames,
          notes: composedNote,
        });
        toast({ title: `Dettagli IA generati per ${facTitle}` });
      } else {
        toast({
          variant: 'destructive',
          title: 'Generazione IA fallita',
          description: res?.error || 'Errore nella generazione.',
        });
      }
    } finally {
      setIsGeneratingAi(null);
    }
  };

  const handleGenerateAiEventScene = async (existingEntry?: Bastion['eventLog'][number]) => {
    if (!activeBastion || !selectedPc) return;
    setIsGeneratingAi(existingEntry ? `evt_${existingEntry.id}` : 'event');
    try {
      const res = await actions.generateBastionContentAction({
        campaignId: campaign.id,
        mode: 'event',
        bastionName: activeBastion.name,
        ownerName: selectedPc.name,
        characterLevel: activeBastion.characterLevel,
        locationName: linkedLocation?.name,
        eventTitle: existingEntry?.title || 'Giornata di Vita nel Bastione',
        eventMechanics: existingEntry?.details || existingEntry?.description,
      });
      if (res?.success && res.data?.narrative) {
        const composed = [
          res.data.narrative,
          res.data.hirelingNote ? `Siniscalco: ${res.data.hirelingNote}` : '',
          res.data.plotHook ? `Scelte al tavolo: ${res.data.plotHook}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        if (existingEntry) {
          const nextLog = activeBastion.eventLog.map((e) =>
            e.id === existingEntry.id ? { ...e, details: composed } : e
          );
          await persistBastion({ ...activeBastion, eventLog: nextLog }, 'Scena narrativa IA allegata all’evento');
        } else {
          await persistBastion(
            {
              ...activeBastion,
              eventLog: [
                {
                  id: makeLocalId('log'),
                  timestamp: new Date().toISOString(),
                  turn: activeBastion.currentTurn,
                  day: activeBastion.currentDay,
                  type: 'event',
                  title: `Scena Bastione (IA): ${res.data.title}`,
                  description: res.data.narrative,
                  details: [
                    res.data.hirelingNote ? `Siniscalco: ${res.data.hirelingNote}` : '',
                    res.data.plotHook ? `Spunti: ${res.data.plotHook}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · '),
                },
                ...activeBastion.eventLog,
              ].slice(0, 150),
            },
            'Nuovo evento narrativo IA creato'
          );
        }
      } else {
        toast({
          variant: 'destructive',
          title: 'Generazione IA fallita',
          description: res?.error || 'Errore nella generazione.',
        });
      }
    } finally {
      setIsGeneratingAi(null);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = specialSearch.trim().toLowerCase();
    return SPECIAL_FACILITIES.filter((f) => {
      if (specialTierFilter !== 'all' && String(f.level) !== specialTierFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.nameEn.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        (f.prerequisite || '').toLowerCase().includes(q) ||
        BASTION_ORDERS[f.primaryOrder].label.toLowerCase().includes(q)
      );
    });
  }, [specialSearch, specialTierFilter]);

  const linkedLocation = useMemo(
    () => worldLocations.find((l) => l.id === activeBastion?.locationId) || null,
    [worldLocations, activeBastion]
  );

  const productionQueueCount = activeBastion?.productionQueue?.length || 0;
  const unclaimedRewardsCount = (activeBastion?.completedItems || []).filter((c) => !c.claimed).length;

  if (pcs.length === 0) {
    return (
      <Card className="border-amber-500/20 bg-card/80">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-headline text-xl">
            <Castle className="h-5 w-5 text-amber-400" />
            Bastioni D&amp;D 2024
          </CardTitle>
          <CardDescription>
            Ogni Personaggio Giocante può gestire il proprio Bastione personale a partire dal 5° livello.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-dashed border-muted-foreground/30 p-8 text-center text-sm text-muted-foreground">
            Non ci sono ancora Personaggi Giocanti in questa campagna. Crea prima i PG nella sezione <strong>Personaggi Giocanti</strong> per fondare i loro Bastioni.
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Selettore Bastioni per ogni PG */}
      <Card className="border-amber-500/25 bg-card/85">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 font-headline text-xl">
                <Castle className="h-5 w-5 text-amber-400" />
                Bastioni del Gruppo (D&amp;D 2024)
              </CardTitle>
              <CardDescription>
                Regole ufficiali DMG 2024 (Cap. 8): 1 Bastione per ogni Personaggio Giocante.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 border-amber-500/40 text-amber-300"
                onClick={() => setGuideOpen(true)}
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Guida
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void loadBastions()}
                disabled={isLoading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                Aggiorna
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {pcs.map((pc) => {
              const b = bastions.find((item) => item.playerCharacterId === pc.id);
              const isSelected = pc.id === selectedPcId;
              const lvl = getPcLevel(pc);
              const maxSlots = getMaxSpecialFacilitiesForLevel(b?.characterLevel ?? lvl);
              return (
                <button
                  key={pc.id}
                  type="button"
                  onClick={() => setSelectedPcId(pc.id)}
                  className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-amber-400/70 bg-amber-500/15 text-foreground'
                      : 'border-border/60 bg-background/50 hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{pc.name}</span>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                      Lv {b?.characterLevel ?? lvl}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {b
                      ? `${b.name} · ${b.facilities.length}/${maxSlots} slot`
                      : 'Nessun Bastione ancora'}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Stato vuoto per il PG selezionato */}
      {!activeBastion && selectedPc && !isLoading && (
        <Card className="border-dashed border-amber-500/35 bg-card/60">
          <CardContent className="flex flex-col items-center justify-center gap-3 p-10 text-center">
            <Castle className="h-12 w-12 text-amber-400/70" />
            <h3 className="font-headline text-lg font-bold">
              {selectedPc.name} non ha ancora un Bastione
            </h3>
            <p className="max-w-lg text-sm text-muted-foreground">
              Secondo il DMG 2024, al <strong>5° livello</strong> ogni PG ottiene un Bastione con <strong>2 strutture speciali gratuite</strong> (a scelta secondo prerequisiti) e <strong>2 strutture base gratuite</strong> (1 Angusta e 1 Spaziosa).
            </p>
            {getPcLevel(selectedPc) < 5 && (
              <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Il PG risulta sotto il 5° livello (Lv {getPcLevel(selectedPc)}). Puoi comunque fondarlo anticipatamente se il DM lo consente.
              </div>
            )}
            <Button onClick={handleOpenCreate} className="mt-2 gap-2">
              <Plus className="h-4 w-4" />
              Fonda Bastione per {selectedPc.name}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Vista attiva del Bastione */}
      {activeBastion && (
        <div className="space-y-4">
          {/* Header & KPI */}
          <Card className="border-amber-500/25 bg-card/85">
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="font-headline text-2xl">{activeBastion.name}</CardTitle>
                    <Badge variant="outline" className={STATUS_META[activeBastion.status]?.className}>
                      {STATUS_META[activeBastion.status]?.label}
                    </Badge>
                    {linkedLocation && (
                      <Badge variant="outline" className="gap-1 text-xs">
                        <MapPin className="h-3 w-3 text-amber-400" />
                        {linkedLocation.name}
                      </Badge>
                    )}
                  </div>
                  <CardDescription>
                    Proprietario: <strong>{selectedPc?.name}</strong> (Lv {activeBastion.characterLevel})
                    {activeBastion.description ? ` — ${activeBastion.description}` : ''}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 border-purple-500/40 text-purple-200 hover:bg-purple-500/10"
                    disabled={isGeneratingAi !== null || isSaving}
                    onClick={() => void handleGenerateAiOverview()}
                  >
                    {isGeneratingAi === 'overview' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Descrivi IA
                  </Button>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={openEditMeta}>
                    <Edit3 className="h-3.5 w-3.5" />
                    Modifica
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-destructive hover:bg-destructive/10"
                    onClick={handleDeleteBastion}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Elimina
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                {/* Slot Speciali */}
                <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Slot Speciali</div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold">{usedSpecialSlots}</span>
                    <span className="text-sm text-muted-foreground">/ {maxSpecialSlots}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Livello PG: {activeBastion.characterLevel}
                  </div>
                </div>

                {/* Difensori */}
                <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
                    <span>Difensori</span>
                    <Shield className="h-3.5 w-3.5 text-sky-400" />
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-2xl font-bold">{activeBastion.defendersCount}</span>
                    <div className="flex gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-6 w-6"
                        disabled={isSaving || activeBastion.defendersCount <= 0}
                        onClick={() =>
                          void persistBastion({
                            ...activeBastion,
                            defendersCount: Math.max(0, activeBastion.defendersCount - 1),
                          })
                        }
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-6 w-6"
                        disabled={isSaving}
                        onClick={() =>
                          void persistBastion({
                            ...activeBastion,
                            defendersCount: activeBastion.defendersCount + 1,
                          })
                        }
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {hasBarrack ? `Capienza Caserma: ${barrackCap}` : 'Nessuna Caserma costruita'}
                  </div>
                </div>

                {/* Difese Attacco */}
                <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
                    <span>Difesa Attacco</span>
                    <Sword className="h-3.5 w-3.5 text-amber-400" />
                  </div>
                  <div className="mt-1 text-xl font-bold">
                    {activeBastion.hasDefensiveWalls ? '4' : '6'}
                    {activeBastion.armoryStocked ? 'd8' : 'd6'}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {activeBastion.hasDefensiveWalls ? 'Mura (−2 dadi)' : 'Senza mura'} ·{' '}
                    {activeBastion.armoryStocked ? 'Armeria d8' : 'Base d6'}
                  </div>
                </div>

                {/* Tesoreria */}
                <div className="rounded-lg border border-border/70 bg-background/50 p-3">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
                    <span>Tesoreria</span>
                    <Coins className="h-3.5 w-3.5 text-yellow-400" />
                  </div>
                  <div className="mt-1 text-2xl font-bold">{activeBastion.treasuryGp} MO</div>
                  <div className="mt-1 flex items-center gap-1">
                    <Input
                      type="number"
                      min={1}
                      value={goldDeltaInput}
                      onChange={(e) => setGoldDeltaInput(e.target.value)}
                      className="h-6 text-[11px] px-1.5"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-6 px-1.5 text-[10px]"
                      onClick={() => void handleAdjustTreasury(Math.abs(Number(goldDeltaInput) || 0), 'Deposito manuale')}
                    >
                      +
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-6 px-1.5 text-[10px]"
                      onClick={() => void handleAdjustTreasury(-Math.abs(Number(goldDeltaInput) || 0), 'Prelievo/spesa manuale')}
                    >
                      −
                    </Button>
                  </div>
                </div>

                {/* Turno / Tempo */}
                <div className="col-span-2 lg:col-span-1 rounded-lg border border-border/70 bg-background/50 p-3">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
                    <span>Tempo</span>
                    <Calendar className="h-3.5 w-3.5 text-purple-400" />
                  </div>
                  <div className="mt-1 text-xl font-bold">Turno #{activeBastion.currentTurn}</div>
                  <div className="text-[11px] text-muted-foreground">
                    Giorno {activeBastion.currentDay} · Inattivi: {activeBastion.missedTurns}/{activeBastion.characterLevel}
                  </div>
                </div>
              </div>

              {/* Azioni rapide difese */}
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border/60 bg-background/30 px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={Boolean(activeBastion.hasDefensiveWalls)}
                    onCheckedChange={(checked) =>
                      void persistBastion({ ...activeBastion, hasDefensiveWalls: checked })
                    }
                  />
                  <span>Mura Difensive complete (−2 dadi negli Attacchi)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Switch
                    checked={Boolean(activeBastion.armoryStocked)}
                    onCheckedChange={(checked) =>
                      void persistBastion({ ...activeBastion, armoryStocked: checked })
                    }
                  />
                  <span>
                    Armeria rifornita (d8 negli Attacchi — costo: {armoryRestockCost} MO{hasSmithy ? ', −50% Fucina' : ''})
                  </span>
                  {!activeBastion.armoryStocked && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 border-amber-500/40 text-[11px] text-amber-300"
                      disabled={isSaving}
                      onClick={() => void handleRestockArmoryWithGold()}
                    >
                      <Coins className="h-3 w-3" />
                      Paga e Rifornisci ({armoryRestockCost} MO)
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-3">
            <TabsList className="grid h-auto min-h-10 w-full grid-cols-2 gap-1 p-1 sm:grid-cols-3 lg:grid-cols-5">
              <TabsTrigger value="special" className="h-auto gap-1.5 px-2 py-2 text-xs sm:text-sm">
                <Castle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Speciali ({usedSpecialSlots}/{maxSpecialSlots})</span>
              </TabsTrigger>
              <TabsTrigger value="production" className="h-auto gap-1.5 px-2 py-2 text-xs sm:text-sm">
                <Hammer className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Produzione ({productionQueueCount + unclaimedRewardsCount})</span>
              </TabsTrigger>
              <TabsTrigger value="basic" className="h-auto gap-1.5 px-2 py-2 text-xs sm:text-sm">
                <Wrench className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Base &amp; Mura ({activeBastion.basicFacilities.length})</span>
              </TabsTrigger>
              <TabsTrigger value="turns" className="h-auto gap-1.5 px-2 py-2 text-xs sm:text-sm">
                <Dices className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Turni &amp; Eventi</span>
              </TabsTrigger>
              <TabsTrigger value="rules" className="col-span-2 sm:col-span-1 h-auto gap-1.5 px-2 py-2 text-xs sm:text-sm">
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Guida &amp; Regole</span>
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: Strutture Speciali */}
            <TabsContent value="special" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Le Strutture Speciali costano <strong>0 MO e 0 giorni</strong> allo sblocco (Lv 5: 2 · Lv 9: 4 · Lv 13: 5 · Lv 17: 6). Puoi sostituirne 1 ad ogni level up.
                </p>
                <Button
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setAddSpecialOpen(true)}
                  disabled={usedSpecialSlots >= maxSpecialSlots}
                >
                  <Plus className="h-4 w-4" />
                  Aggiungi Struttura Speciale
                </Button>
              </div>

              {activeBastion.facilities.length === 0 ? (
                <Card className="border-dashed border-muted-foreground/30">
                  <CardContent className="p-8 text-center text-sm text-muted-foreground">
                    Nessuna Struttura Speciale ancora scelta. Al livello {activeBastion.characterLevel} hai <strong>{maxSpecialSlots}</strong> slot gratuiti disponibili!
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {activeBastion.facilities.map((inst) => {
                    const def = getSpecialFacilityById(inst.facilityId);
                    const spaceInfo = BASTION_SPACE_INFO[inst.space];
                    const orderMeta = def ? BASTION_ORDERS[def.primaryOrder] : null;
                    const linkedNpc = npcs.find((n) => n.id === inst.npcId);
                    const canEnlarge = Boolean(def?.enlargeableTo?.includes('vast') && inst.space !== 'vast');

                    return (
                      <Card
                        key={inst.instanceId}
                        className={`border-border/70 bg-card/85 ${
                          inst.status === 'damaged' ? 'border-red-500/50 bg-red-950/15' : ''
                        }`}
                      >
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <CardTitle className="text-base flex flex-wrap items-center gap-2">
                                {inst.customName || def?.name || inst.facilityId}
                                <Badge variant="outline" className="text-[10px]">
                                  Lv {def?.level ?? 5}
                                </Badge>
                                <Badge variant="outline" className="text-[10px]">
                                  {spaceInfo.label}
                                </Badge>
                                {inst.status === 'damaged' && (
                                  <Badge variant="destructive" className="text-[10px]">
                                    Danneggiata ({inst.damagedTurnsLeft || 1} turno)
                                  </Badge>
                                )}
                              </CardTitle>
                              {def?.prerequisite && (
                                <CardDescription className="mt-1 text-[11px] text-amber-300/90">
                                  Prerequisito: {def.prerequisite}
                                </CardDescription>
                              )}
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => void handleRemoveFacility(inst.instanceId)}
                              title="Rimuovi / sostituisci struttura"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3 text-xs">
                          {orderMeta && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline" className={orderMeta.badgeClass}>
                                Ordine: {orderMeta.label}
                              </Badge>
                              <Badge variant="outline" className="gap-1">
                                <Users className="h-3 w-3" />
                                {inst.hirelingsCount} dipendente/i
                              </Badge>
                              {linkedNpc && (
                                <Badge variant="outline" className="border-emerald-500/30 text-emerald-300">
                                  PNG: {linkedNpc.name}
                                </Badge>
                              )}
                            </div>
                          )}

                          {def?.passiveBenefit && (
                            <div className="rounded border border-purple-500/25 bg-purple-500/10 p-2 text-[11px] text-purple-100">
                              <strong>Beneficio passivo:</strong> {def.passiveBenefit}
                            </div>
                          )}
                          <p className="text-muted-foreground">{def?.orderEffect}</p>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div className="space-y-1">
                              <Label className="text-[11px] text-muted-foreground">Ordine prossimo turno</Label>
                              <Select
                                value={inst.pendingOrder || def?.primaryOrder || 'craft'}
                                onValueChange={(val) =>
                                  void handleUpdateFacility(inst.instanceId, { pendingOrder: val as BastionOrder })
                                }
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {(def?.orders || ['craft']).map((ord) => (
                                    <SelectItem key={ord} value={ord}>
                                      {BASTION_ORDERS[ord].label} ({BASTION_ORDERS[ord].labelEn})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1">
                              <Label className="text-[11px] text-muted-foreground">Responsabile (Archivio PNG)</Label>
                              <Select
                                value={inst.npcId || 'none'}
                                onValueChange={(val) =>
                                  void handleUpdateFacility(inst.instanceId, { npcId: val === 'none' ? null : val })
                                }
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue placeholder="Seleziona PNG" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">Nessun PNG collegato</SelectItem>
                                  {npcs.map((n) => (
                                    <SelectItem key={n.id} value={n.id}>
                                      {n.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          {inst.hirelingNames && (
                            <div className="rounded border border-sky-500/25 bg-sky-500/10 p-2 text-[11px] text-sky-100">
                              <strong>Dipendente/i:</strong> {inst.hirelingNames}
                            </div>
                          )}

                          {inst.notes && (
                            <div className="rounded border border-border/60 bg-background/40 p-2 text-[11px] text-muted-foreground whitespace-pre-line">
                              {inst.notes}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-[11px]"
                                onClick={() =>
                                  void handleUpdateFacility(inst.instanceId, {
                                    status: inst.status === 'damaged' ? 'active' : 'damaged',
                                    damagedTurnsLeft: inst.status === 'damaged' ? 0 : 1,
                                  })
                                }
                              >
                                {inst.status === 'damaged' ? 'Ripara ora' : 'Segna danneggiata'}
                              </Button>

                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 gap-1 text-[11px] border-purple-500/35 text-purple-200"
                                disabled={isGeneratingAi !== null || isSaving}
                                onClick={() => void handleGenerateAiFacility(inst)}
                              >
                                {isGeneratingAi === inst.instanceId ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Sparkles className="h-3 w-3" />
                                )}
                                IA
                              </Button>

                              {inst.status === 'active' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 gap-1 text-[11px] border-emerald-500/35 text-emerald-200"
                                  onClick={() => handleOpenAddTask(inst.instanceId)}
                                >
                                  <Hammer className="h-3 w-3" />
                                  Produci
                                </Button>
                              )}
                            </div>

                            {canEnlarge && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 gap-1 text-[11px] border-amber-500/40 text-amber-300"
                                onClick={() => void handleEnlargeSpecialFacility(inst)}
                              >
                                <ArrowUpCircle className="h-3.5 w-3.5" />
                                Amplia a Vasta ({def?.enlargeCostGp || 2000} MO)
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            {/* TAB 2: Coda di Produzione & Oggetti Completati */}
            <TabsContent value="production" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Ogni turno avanzato con <strong>Ordini (+7 gg)</strong> riduce di 7 giorni i compiti in coda assegnati alle strutture attive. Gli oggetti completati possono essere inviati direttamente nello zaino di <strong>{selectedPc?.name}</strong>.
                </p>
                <Button size="sm" className="gap-1.5" onClick={() => handleOpenAddTask()}>
                  <Plus className="h-4 w-4" />
                  Nuovo Compito in Coda
                </Button>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {/* Coda Attiva */}
                <Card className="border-amber-500/20 bg-card/85">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Hammer className="h-4 w-4 text-amber-400" />
                      In Lavorazione ({productionQueueCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {productionQueueCount === 0 ? (
                      <div className="rounded-lg border border-dashed border-muted-foreground/30 p-6 text-center text-xs text-muted-foreground">
                        Nessun oggetto o progetto attualmente in produzione.
                      </div>
                    ) : (
                      (activeBastion.productionQueue || []).map((task) => {
                        const pct = Math.min(
                          100,
                          Math.max(
                            0,
                            Math.round(((task.totalDays - task.remainingDays) / Math.max(1, task.totalDays)) * 100)
                          )
                        );
                        const orderMeta = BASTION_ORDERS[task.order];
                        return (
                          <div
                            key={task.id}
                            className="rounded-lg border border-border/70 bg-background/50 p-3 text-xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-sm text-foreground">
                                    {task.itemName}
                                    {task.quantity > 1 ? ` ×${task.quantity}` : ''}
                                  </span>
                                  {orderMeta && (
                                    <Badge variant="outline" className={`text-[10px] ${orderMeta.badgeClass}`}>
                                      {orderMeta.label}
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {task.facilityName} · Mancano <strong>{task.remainingDays}</strong> / {task.totalDays} gg
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                onClick={() => void handleRemoveProductionTask(task.id)}
                                title="Annulla produzione"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full bg-amber-400 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            {task.notes && <p className="text-[11px] text-muted-foreground">{task.notes}</p>}
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                {/* Completati & Invio Zaino */}
                <Card className="border-emerald-500/20 bg-card/85">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Package className="h-4 w-4 text-emerald-400" />
                      Completati &amp; Pronti ({activeBastion.completedItems?.length || 0})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {!(activeBastion.completedItems?.length) ? (
                      <div className="rounded-lg border border-dashed border-muted-foreground/30 p-6 text-center text-xs text-muted-foreground">
                        Gli oggetti e i risultati completati dai dipendenti appariranno qui.
                      </div>
                    ) : (
                      (activeBastion.completedItems || []).map((reward) => (
                        <div
                          key={reward.id}
                          className={`rounded-lg border p-3 text-xs flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${
                            reward.claimed
                              ? 'border-border/50 bg-background/30 opacity-75'
                              : 'border-emerald-500/35 bg-emerald-950/15'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-sm text-foreground">
                                {reward.itemName}
                                {reward.quantity > 1 ? ` ×${reward.quantity}` : ''}
                              </span>
                              {reward.claimed && (
                                <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300 gap-1">
                                  <Check className="h-3 w-3" />
                                  Inviato nello Zaino
                                </Badge>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {reward.facilityName} · Completato Turno #{reward.completedTurn} (Giorno {reward.completedDay})
                            </div>
                            {reward.notes && <p className="text-[11px] text-muted-foreground">{reward.notes}</p>}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!reward.claimed && (
                              <Button
                                size="sm"
                                className="h-7 gap-1 text-[11px]"
                                disabled={isSaving}
                                onClick={() => void handleSendRewardToBackpack(reward)}
                              >
                                <Send className="h-3 w-3" />
                                Invia nello Zaino PG
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => void handleRemoveCompletedReward(reward.id)}
                              title="Rimuovi dallo storico"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* TAB 2: Strutture Base & Mura */}
            <TabsContent value="basic" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Alla creazione (Lv 5): 2 strutture base gratuite (1 Angusta, 1 Spaziosa). Aggiungere nuove strutture costa MO e giorni (500/20gg · 1.000/45gg · 3.000/125gg).
                </p>
                <Button size="sm" className="gap-1.5" onClick={() => setAddBasicOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Aggiungi Struttura Base
                </Button>
              </div>

              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {activeBastion.basicFacilities.map((inst) => {
                  const def = getBasicFacilityById(inst.facilityId);
                  const spaceInfo = BASTION_SPACE_INFO[inst.space];
                  return (
                    <Card key={inst.instanceId} className="border-border/70 bg-card/80">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-sm font-semibold">
                              {inst.customName || def?.name || inst.facilityId}
                            </CardTitle>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <Badge variant="outline" className="text-[10px]">
                                {spaceInfo.label} (max {spaceInfo.maxSquares} quad.)
                              </Badge>
                              {inst.isStarterFree && (
                                <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-300">
                                  Gratuita Lv 5
                                </Badge>
                              )}
                              {(inst.underConstructionDaysLeft ?? 0) > 0 && (
                                <Badge variant="outline" className="text-[10px] gap-1 border-amber-500/40 text-amber-300">
                                  <Clock className="h-3 w-3" />
                                  {inst.underConstructionDaysLeft} gg
                                </Badge>
                              )}
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => void handleRemoveBasicFacility(inst.instanceId)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs text-muted-foreground">
                        <p>{def?.description}</p>
                        {spaceInfo.enlargeTo && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 w-full gap-1 text-[11px]"
                            onClick={() => void handleEnlargeBasicFacility(inst)}
                          >
                            <ArrowUpCircle className="h-3.5 w-3.5" />
                            Amplia a {BASTION_SPACE_INFO[spaceInfo.enlargeTo].label} ({spaceInfo.enlargeCostGp} MO · {spaceInfo.enlargeDays} gg)
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Calcolatore Mura Difensive */}
              <Card className="border-amber-500/20 bg-card/85">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Shield className="h-4 w-4 text-amber-400" />
                    Mura Difensive (DMG 2024)
                  </CardTitle>
                  <CardDescription>
                    Mura alte {BASTION_DEFENSIVE_WALL_RULES.heightFeet} ft con camminamento. Costo: <strong>{BASTION_DEFENSIVE_WALL_RULES.costPerSquareGp} MO</strong> e <strong>{BASTION_DEFENSIVE_WALL_RULES.daysPerSquare} giorni</strong> per ogni quadretto da 5 ft.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="space-y-1">
                    <Label className="text-xs">Quadretti di Mura (5 ft)</Label>
                    <Input
                      type="number"
                      min={0}
                      className="w-36"
                      value={activeBastion.wallSquares}
                      onChange={(e) =>
                        void persistBastion({
                          ...activeBastion,
                          wallSquares: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <div>
                      Costo totale stimato:{' '}
                      <strong className="text-foreground">
                        {(activeBastion.wallSquares * BASTION_DEFENSIVE_WALL_RULES.costPerSquareGp).toLocaleString('it-IT')} MO
                      </strong>
                    </div>
                    <div>
                      Tempo di costruzione:{' '}
                      <strong className="text-foreground">
                        {(activeBastion.wallSquares * BASTION_DEFENSIVE_WALL_RULES.daysPerSquare).toLocaleString('it-IT')} giorni
                      </strong>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 3: Turni & Eventi */}
            <TabsContent value="turns" className="space-y-4">
              <Card className="border-amber-500/25 bg-card/85">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Dices className="h-4 w-4 text-purple-400" />
                    Avanza Turno Bastione (+{BASTION_TURN_DAYS} giorni)
                  </CardTitle>
                  <CardDescription>
                    Scegli se impartire ordini alle strutture speciali oppure usare <strong>Manutenzione</strong> (tira 1d100 sulla tabella Eventi del Bastione).
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <Button
                    className="gap-2"
                    disabled={isSaving}
                    onClick={() => void handleAdvanceTurn('orders')}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Avanza con Ordini (+7 gg)
                  </Button>
                  <div className="flex items-end gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">d100 manuale (opzionale)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        placeholder="Casuale"
                        value={customEventRoll}
                        onChange={(e) => setCustomEventRoll(e.target.value)}
                        className="h-9 w-28"
                      />
                    </div>
                    <Button
                      variant="outline"
                      className="gap-2 border-purple-500/40 text-purple-200"
                      disabled={isSaving}
                      onClick={() => void handleAdvanceTurn('maintain')}
                    >
                      <Dices className="h-4 w-4" />
                      Manutenzione &amp; Evento
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/70 bg-card/85">
                <CardHeader className="pb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ScrollText className="h-4 w-4 text-amber-400" />
                    Registro Eventi &amp; Operazioni
                  </CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 self-start sm:self-auto text-[11px] border-purple-500/40 text-purple-200"
                    disabled={isGeneratingAi !== null || isSaving}
                    onClick={() => void handleGenerateAiEventScene()}
                  >
                    {isGeneratingAi === 'event' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    Genera Evento Narrativo IA
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {activeBastion.eventLog.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted-foreground">Nessun evento registrato.</p>
                  ) : (
                    activeBastion.eventLog.map((entry) => (
                      <div
                        key={entry.id}
                        className={`rounded-lg border p-3 text-xs ${
                          entry.type === 'attack'
                            ? 'border-red-500/40 bg-red-950/20'
                            : entry.type === 'maintain'
                              ? 'border-purple-500/30 bg-purple-950/15'
                              : 'border-border/60 bg-background/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{entry.title}</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {typeof entry.roll === 'number' && (
                              <Badge variant="outline" className="text-[10px]">
                                d100: {entry.roll}
                              </Badge>
                            )}
                            {typeof entry.turn === 'number' && (
                              <Badge variant="outline" className="text-[10px]">
                                Turno #{entry.turn} · Giorno {entry.day ?? 0}
                              </Badge>
                            )}
                            {(entry.type === 'maintain' || entry.type === 'attack') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-1.5 gap-1 text-[10px] text-purple-200 hover:bg-purple-500/10"
                                disabled={isGeneratingAi !== null || isSaving}
                                onClick={() => void handleGenerateAiEventScene(entry)}
                              >
                                {isGeneratingAi === `evt_${entry.id}` ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Sparkles className="h-3 w-3" />
                                )}
                                Narrativa IA
                              </Button>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 text-muted-foreground">{entry.description}</p>
                        {entry.details && (
                          <p className="mt-1 text-[11px] italic text-amber-300/80 whitespace-pre-line">{entry.details}</p>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 4: Guida & Regole Rapide 2024 */}
            <TabsContent value="rules" className="space-y-4">
              <Card className="border-amber-500/30 bg-card/90">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <HelpCircle className="h-4 w-4 text-amber-400" />
                    Guida Pratica ai Bastioni (D&amp;D 2024)
                  </CardTitle>
                  <CardDescription>
                    Come funziona passo passo la gestione dei manieri personali in questa sezione.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
                    <div className="font-semibold text-amber-300">1. Fondazione e Livello PG</div>
                    <p className="text-muted-foreground">
                      Ogni PG può avere 1 Bastione. Da regole ufficiali si sblocca al <strong>5° livello</strong> con 2 Strutture Base gratuite (1 Angusta + 1 Spaziosa) e 2 Strutture Speciali gratuite (poi 4 al Lv 9, 5 al Lv 13, 6 al Lv 17). Se il PG è sotto il Lv 5 puoi comunque fondarlo in anticipo e alzare il livello da <em>Modifica</em>.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
                    <div className="font-semibold text-amber-300">2. Strutture Speciali &amp; Ordini</div>
                    <p className="text-muted-foreground">
                      Le Strutture Speciali non costano oro né giorni allo sblocco. Ognuna offre un beneficio passivo (es. incantesimo/vantaggio) e può ricevere 1 <strong>Ordine Bastione</strong> per turno (Creazione, Potenziamento, Raccolta, Reclutamento, Ricerca, Commercio). Ad ogni level up puoi sostituirne 1.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
                    <div className="font-semibold text-amber-300">3. Turni (+7 gg) e Coda di Produzione</div>
                    <p className="text-muted-foreground">
                      Nella scheda <strong>Produzione</strong> puoi mettere in coda oggetti da forgiare, pozioni o commerci indicando durata e materiali. Premendo <strong>Avanza con Ordini (+7 gg)</strong> in <em>Turni &amp; Eventi</em>, tutti i progetti attivi scalano di 7 giorni e a fine lavoro vanno in <em>Completati</em> con il tasto <strong>Invia nello Zaino PG</strong>.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
                    <div className="font-semibold text-amber-300">4. Manutenzione (1d100) &amp; Abbandono</div>
                    <p className="text-muted-foreground">
                      Se il PG è lontano e non impartisce ordini, usa <strong>Manutenzione &amp; Evento</strong>: il sistema tira 1d100 (o usa un valore manuale) sulla tabella eventi DMG 2024. Attenzione: dopo un numero di turni consecutivi in manutenzione pari al <strong>livello del PG</strong>, il Bastione diventa Abbandonato.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
                    <div className="font-semibold text-amber-300">5. Difensori, Armeria &amp; Mura</div>
                    <p className="text-muted-foreground">
                      In un evento <em>Attacco</em> il Bastione perde <strong>6d6 Difensori</strong> (ridotti a <strong>4d6</strong> con le Mura Difensive complete). Se l’Armeria è rifornita (<code>100 + 100×Difensori MO</code>, dimezzato con la Fucina), il tiro usa i <strong>d8</strong> al posto dei d6 e l’Armeria poi si scarica.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
                    <div className="font-semibold text-amber-300">6. Assistente IA &amp; Sync Offline</div>
                    <p className="text-muted-foreground">
                      Usa i pulsanti <strong>IA</strong> nell’intestazione, nelle singole stanze o nel registro eventi per generare descrizioni atmosferiche, dipendenti e ganci di quest giocabili al tavolo. I dati sono salvati sia su Server PC sia nel database offline Android.
                    </p>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="border-border/70 bg-card/85">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Acquisizione Strutture Speciali</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs space-y-2">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-border/60 text-muted-foreground">
                          <th className="py-1.5">Livello PG</th>
                          <th className="py-1.5">Totale Speciali</th>
                          <th className="py-1.5">Nuove Sbloccate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {BASTION_ACQUISITION_TABLE.map((row) => (
                          <tr key={row.level} className="border-b border-border/40 last:border-0">
                            <td className="py-1.5 font-semibold">Livello {row.level}</td>
                            <td className="py-1.5">{row.totalSpecialFacilities}</td>
                            <td className="py-1.5">+{row.newGained}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="text-muted-foreground">
                      Le strutture speciali non costano oro né giorni allo sblocco. Ad ogni avanzamento di livello è possibile sostituire 1 struttura speciale con un’altra di cui si soddisfano i prerequisiti.
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-border/70 bg-card/85">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Spazi, Costi Base &amp; Ampliamenti</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs space-y-2">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-border/60 text-muted-foreground">
                          <th className="py-1.5">Spazio</th>
                          <th className="py-1.5">Max Quad. (5ft)</th>
                          <th className="py-1.5">Costo Nuova</th>
                          <th className="py-1.5">Ampliamento</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(['cramped', 'roomy', 'vast'] as BastionSpace[]).map((sp) => {
                          const info = BASTION_SPACE_INFO[sp];
                          return (
                            <tr key={sp} className="border-b border-border/40 last:border-0">
                              <td className="py-1.5 font-semibold">{info.label}</td>
                              <td className="py-1.5">{info.maxSquares}</td>
                              <td className="py-1.5">
                                {info.buildCostGp} MO / {info.buildDays} gg
                              </td>
                              <td className="py-1.5">
                                {info.enlargeTo
                                  ? `→ ${BASTION_SPACE_INFO[info.enlargeTo].label}: ${info.enlargeCostGp} MO / ${info.enlargeDays} gg`
                                  : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <p className="text-muted-foreground">
                      <strong>Mura Difensive:</strong> 250 MO / 10 gg per quadretto da 5 ft (se chiudono tutto il perimetro: −2 dadi negli Attacchi).
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card className="border-border/70 bg-card/85">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Tabella Eventi del Bastione (d100 — Ordine Manutenzione)</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-xs">
                    {BASTION_EVENTS_TABLE.map((evt) => (
                      <div key={evt.id} className="rounded border border-border/50 bg-background/40 p-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="text-[10px]">
                            {String(evt.min).padStart(2, '0')}–{evt.max === 100 ? '00' : String(evt.max).padStart(2, '0')}
                          </Badge>
                          <span className="font-semibold text-foreground">{evt.title}</span>
                          <span className="text-[11px] text-muted-foreground">({evt.titleEn})</span>
                        </div>
                        <p className="mt-1 text-muted-foreground">{evt.mechanics}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      )}

      {/* Dialog: Fonda Bastione */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="flex flex-col max-h-[88dvh] overflow-hidden">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle>Fonda Bastione per {selectedPc?.name}</DialogTitle>
            <DialogDescription>
              Verranno create automaticamente 2 strutture base gratuite (1 Angusta e 1 Spaziosa) come previsto dal DMG 2024.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-3 py-1">
            <div className="space-y-1">
              <Label>Nome del Bastione</Label>
              <Input value={createName} onChange={(e) => setCreateName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Luogo nel Mondo (opzionale)</Label>
              <Select value={createLocationId} onValueChange={setCreateLocationId}>
                <SelectTrigger>
                  <SelectValue placeholder="Nessun luogo collegato" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nessun luogo collegato</SelectItem>
                  {worldLocations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Descrizione breve (opzionale)</Label>
              <Textarea
                rows={2}
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                placeholder="Es. Torre di guardia restaurata alle pendici dei Monti..."
              />
            </div>
          </div>
          <DialogFooter className="shrink-0 flex-row justify-end gap-2 border-t border-border/50 pt-3">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Annulla
            </Button>
            <Button onClick={() => void handleCreateBastion()} disabled={!createName.trim() || isSaving}>
              Fonda Bastione
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Modifica Metadati */}
      <Dialog open={editMetaOpen} onOpenChange={setEditMetaOpen}>
        <DialogContent className="flex flex-col max-h-[88dvh] overflow-hidden">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle>Modifica Dettagli Bastione</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-3 py-1">
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Livello PG (per slot)</Label>
                <Input type="number" min={1} max={20} value={editLevel} onChange={(e) => setEditLevel(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Luogo</Label>
                <Select value={editLocationId} onValueChange={setEditLocationId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nessuno</SelectItem>
                    {worldLocations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Descrizione</Label>
              <Textarea rows={2} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Note private / DM</Label>
              <Textarea rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter className="shrink-0 flex-row justify-end gap-2 border-t border-border/50 pt-3">
            <Button variant="outline" onClick={() => setEditMetaOpen(false)}>
              Annulla
            </Button>
            <Button onClick={() => void handleSaveMeta()}>Salva</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Catalogo 29 Strutture Speciali */}
      <Dialog open={addSpecialOpen} onOpenChange={setAddSpecialOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Aggiungi Struttura Speciale (DMG 2024)</DialogTitle>
            <DialogDescription>
              Catalogo completo delle 29 strutture speciali ufficiali. Slot usati: {usedSpecialSlots}/{maxSpecialSlots} (Livello {activeBastion?.characterLevel}).
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={specialSearch}
                onChange={(e) => setSpecialSearch(e.target.value)}
                placeholder="Cerca struttura, ordine o prerequisito..."
                className="pl-8"
              />
            </div>
            <Select value={specialTierFilter} onValueChange={setSpecialTierFilter}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tutti i livelli</SelectItem>
                <SelectItem value="5">Livello 5</SelectItem>
                <SelectItem value="9">Livello 9</SelectItem>
                <SelectItem value="13">Livello 13</SelectItem>
                <SelectItem value="17">Livello 17</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 mt-2">
            {filteredCatalog.map((fac) => {
              const lockedByLevel = (activeBastion?.characterLevel ?? 5) < fac.level;
              const orderMeta = BASTION_ORDERS[fac.primaryOrder];
              return (
                <div
                  key={fac.id}
                  className={`rounded-lg border p-3 ${
                    lockedByLevel
                      ? 'border-border/40 bg-background/20 opacity-65'
                      : 'border-border/70 bg-background/50 hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm">{fac.name}</span>
                        <span className="text-[11px] text-muted-foreground">({fac.nameEn})</span>
                        <Badge variant="outline" className="text-[10px]">
                          Lv {fac.level}
                        </Badge>
                        <Badge variant="outline" className={`text-[10px] ${orderMeta.badgeClass}`}>
                          {orderMeta.label}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {BASTION_SPACE_INFO[fac.space].label}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {fac.hirelings} dip.
                        </Badge>
                      </div>
                      {fac.prerequisite && (
                        <p className="text-[11px] text-amber-300">
                          Prerequisito: {fac.prerequisite}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">{fac.orderEffect}</p>
                    </div>
                    <Button
                      size="sm"
                      disabled={lockedByLevel || isSaving}
                      onClick={() => void handleAddSpecialFacility(fac.id)}
                      className="shrink-0"
                    >
                      {lockedByLevel ? `Richiede Lv ${fac.level}` : 'Scegli'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Aggiungi Struttura Base */}
      <Dialog open={addBasicOpen} onOpenChange={setAddBasicOpen}>
        <DialogContent className="flex flex-col max-h-[88dvh] overflow-hidden">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle>Aggiungi Struttura Base</DialogTitle>
            <DialogDescription>
              Il costo e il tempo dipendono esclusivamente dalla taglia scelta (DMG 2024).
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-3 py-1">
            <div className="space-y-1">
              <Label>Tipologia</Label>
              <Select value={newBasicFacilityId} onValueChange={setNewBasicFacilityId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BASIC_FACILITIES.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name} ({b.nameEn})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Spazio</Label>
              <Select value={newBasicSpace} onValueChange={(v) => setNewBasicSpace(v as BastionSpace)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['cramped', 'roomy', 'vast'] as BastionSpace[]).map((sp) => {
                    const info = BASTION_SPACE_INFO[sp];
                    return (
                      <SelectItem key={sp} value={sp}>
                        {info.label} (max {info.maxSquares} quad.) — {info.buildCostGp} MO / {info.buildDays} gg
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Nome personalizzato (opzionale)</Label>
              <Input
                value={newBasicCustomName}
                onChange={(e) => setNewBasicCustomName(e.target.value)}
                placeholder="Es. Sala dei Banchetti"
              />
            </div>
          </div>
          <DialogFooter className="shrink-0 flex-row justify-end gap-2 border-t border-border/50 pt-3">
            <Button variant="outline" onClick={() => setAddBasicOpen(false)}>
              Annulla
            </Button>
            <Button onClick={() => void handleAddBasicFacility()}>
              Avvia Costruzione
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Aggiungi Compito in Coda Produzione */}
      <Dialog open={addTaskOpen} onOpenChange={setAddTaskOpen}>
        <DialogContent className="flex flex-col max-h-[88dvh] overflow-hidden">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle>Nuovo Compito di Produzione / Artigianato</DialogTitle>
            <DialogDescription>
              Assegna un progetto a una struttura attiva: ogni turno con Ordini (+7 gg) ne ridurrà i giorni rimanenti.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-3 py-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Struttura Speciale</Label>
                <Select value={taskFacilityId} onValueChange={setTaskFacilityId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleziona struttura" />
                  </SelectTrigger>
                  <SelectContent>
                    {(activeBastion?.facilities || [])
                      .filter((f) => f.status === 'active')
                      .map((f) => {
                        const def = getSpecialFacilityById(f.facilityId);
                        return (
                          <SelectItem key={f.instanceId} value={f.instanceId}>
                            {f.customName || def?.name || f.facilityId}
                          </SelectItem>
                        );
                      })}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Ordine Associato</Label>
                <Select value={taskOrder} onValueChange={(v) => setTaskOrder(v as BastionOrder)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(BASTION_ORDERS) as BastionOrder[]).map((ord) => (
                      <SelectItem key={ord} value={ord}>
                        {BASTION_ORDERS[ord].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Oggetto / Risultato atteso</Label>
              <Input
                value={taskItemName}
                onChange={(e) => setTaskItemName(e.target.value)}
                placeholder="Es. Pozione di Guarigione, Spada +1, Pergamena di Palla di Fuoco..."
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label>Categoria Zaino</Label>
                <Select value={taskCategory} onValueChange={setTaskCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gear">Equipaggiamento</SelectItem>
                    <SelectItem value="consumable">Consumabile / Pozione</SelectItem>
                    <SelectItem value="weapon">Arma</SelectItem>
                    <SelectItem value="armor">Armatura</SelectItem>
                    <SelectItem value="treasure">Tesoro / Oggetto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Quantità</Label>
                <Input
                  type="number"
                  min={1}
                  value={taskQuantity}
                  onChange={(e) => setTaskQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Costo (MO)</Label>
                <Input
                  type="number"
                  min={0}
                  value={taskCostGp}
                  onChange={(e) => setTaskCostGp(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Durata richiesta (giorni)</Label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[7, 14, 21, 28].map((d) => (
                  <Button
                    key={d}
                    type="button"
                    variant={taskTotalDays === String(d) ? 'default' : 'outline'}
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setTaskTotalDays(String(d))}
                  >
                    {d} gg ({d / 7}t)
                  </Button>
                ))}
                <Input
                  type="number"
                  min={1}
                  value={taskTotalDays}
                  onChange={(e) => setTaskTotalDays(e.target.value)}
                  className="h-7 w-20 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Note aggiuntive (opzionale)</Label>
              <Textarea
                rows={2}
                value={taskNotes}
                onChange={(e) => setTaskNotes(e.target.value)}
                placeholder="Materiali richiesti, formula, effetti..."
              />
            </div>
          </div>
          <DialogFooter className="shrink-0 flex-row justify-end gap-2 border-t border-border/50 pt-3">
            <Button variant="outline" onClick={() => setAddTaskOpen(false)}>
              Annulla
            </Button>
            <Button
              onClick={() => void handleAddProductionTask()}
              disabled={!taskItemName.trim() || !taskFacilityId || isSaving}
            >
              Aggiungi alla Coda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Dialog: Guida Rapida ai Bastioni */}
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="flex flex-col max-h-[88dvh] max-w-2xl overflow-hidden">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-amber-400" />
              Guida Rapida ai Bastioni (D&amp;D 2024)
            </DialogTitle>
            <DialogDescription>
              Riepilogo rapido delle regole ufficiali DMG 2024 e dei comandi disponibili in questa pagina.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-3 py-1 text-xs">
            <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
              <div className="font-semibold text-amber-300">1. Fondazione &amp; Livello del PG</div>
              <p className="text-muted-foreground">
                Ogni Personaggio Giocante può gestire 1 Bastione. Ufficialmente si ottiene al <strong>5° livello</strong> con 2 Strutture Base gratuite (1 Angusta, 1 Spaziosa) e gli slot speciali gratuiti (<strong>Lv 5: 2</strong> · <strong>Lv 9: 4</strong> · <strong>Lv 13: 5</strong> · <strong>Lv 17: 6</strong>). Sotto il Lv 5 puoi comunque fondarlo in anticipo e regolare il livello da <em>Modifica</em>.
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
              <div className="font-semibold text-amber-300">2. Strutture Speciali, Base &amp; Ordini</div>
              <p className="text-muted-foreground">
                Le 29 Strutture Speciali costano <strong>0 MO e 0 giorni</strong> allo sblocco; assegnano dipendenti, un bonus passivo e un <strong>Ordine</strong> settimanale (Creazione, Raccolta, Commercio, Reclutamento, Ricerca, Potenziamento). Le Strutture Base extra costano oro/giorni in base allo spazio (500/20gg · 1.000/45gg · 3.000/125gg).
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
              <div className="font-semibold text-amber-300">3. Produzione &amp; Invio nello Zaino PG</div>
              <p className="text-muted-foreground">
                Nella scheda <strong>Produzione</strong> puoi aggiungere oggetti o progetti a qualsiasi struttura attiva (es. pozioni, armi, pergamene). Ogni turno avanzato con <strong>Avanza con Ordini (+7 gg)</strong> riduce i giorni rimanenti finché il risultato non appare tra i <em>Completati</em> con il pulsante <strong>Invia nello Zaino PG</strong>.
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
              <div className="font-semibold text-amber-300">4. Turni di Manutenzione (1d100) &amp; Difese</div>
              <p className="text-muted-foreground">
                Se non impartisci ordini, scegli <strong>Manutenzione &amp; Evento</strong> per tirare sulla tabella d100 ufficiale (dopo N turni consecutivi in manutenzione pari al livello del PG, il Bastione è Abbandonato). Negli eventi <em>Attacco</em> le Mura Difensive riducono i dadi da 6 a 4 e l’Armeria rifornita trasforma i d6 in d8.
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-background/40 p-3 space-y-1">
              <div className="font-semibold text-amber-300">5. Generazione IA &amp; Uso su Mobile/PC</div>
              <p className="text-muted-foreground">
                I pulsanti <strong>IA</strong> creano descrizioni del maniero, dettagli di ogni stanza con nome del siniscalco e scene giocabili per gli eventi. Su PC e smartphone puoi scorrere liberamente con rotella o dito anche nei modali.
              </p>
            </div>
          </div>
          <DialogFooter className="shrink-0 flex-row justify-end gap-2 border-t border-border/50 pt-3">
            {activeBastion && (
              <Button
                variant="outline"
                onClick={() => {
                  setActiveTab('rules');
                  setGuideOpen(false);
                }}
              >
                Apri Tabella Completa Regole
              </Button>
            )}
            <Button onClick={() => setGuideOpen(false)}>Chiudi</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


