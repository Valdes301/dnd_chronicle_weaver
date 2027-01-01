'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { MarkdownRenderer } from '@/components/ui/markdown-renderer';
import type { SystemRule } from '@/components/manuale-db';
import type { Armor, MagicItem, Skill, Spell, TechType, Weapon } from '@/lib/types';
import { findManualRule } from '@/lib/sheet-help-rules';
import {
  WEAPON_MASTERY_OPTIONS,
  findBestWeaponOrItemMatch,
  formatWeightKg,
  getWeaponMasteryInfo,
  parseWeightKg,
} from '@/lib/weapon-utils';
import * as actions from '@/lib/platform/client-actions';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { getBlockedViews, isPlayerMode } from '@/lib/pin-storage';
import { useToast } from '@/hooks/use-toast';
import {
  BookOpen,
  BrainCircuit,
  ExternalLink,
  Info,
  Loader2,
  Package,
  Pencil,
  Save,
  Scale,
  Sparkles,
  Sword,
  Swords,
  Wand,
  X,
} from 'lucide-react';

export type SheetHelpTarget =
  | {
      kind: 'manual';
      ruleId?: string;
      ruleTitle: string;
      fallbackTitle?: string;
      fallbackContent?: string;
      contextSubtitle?: string;
      defaultChapter?: string;
    }
  | {
      kind: 'skill';
      skillName: string;
      statLabel: string;
      bonusText?: string;
    }
  | {
      kind: 'spell';
      spellName: string;
      fallbackNotes?: string;
      school?: string;
      level?: string | number;
      range?: string;
      components?: string;
    }
  | {
      kind: 'item';
      itemName: string;
      preferredSection?: 'oggetti' | 'equipaggiamento';
      fallbackNotes?: string;
    };

export interface SheetCompendiaProp {
  dbMagicItems?: MagicItem[];
  dbSpells?: Spell[];
  allArmor?: Armor[];
  allWeapons?: Weapon[];
  magicArmor?: MagicItem[];
  magicWeapons?: MagicItem[];
  skills?: Skill[];
  allItems?: MagicItem[];
}

interface SheetInfoModalProps {
  target: SheetHelpTarget | null;
  onClose: () => void;
  campaignId: string;
  manualRules: SystemRule[];
  compendia?: SheetCompendiaProp;
  onNavigateToSection?: (view: string) => void;
  onRulesUpdated?: () => void;
  onCompendiaUpdated?: () => void;
  onOpenAiGenerate?: (req: {
    kind: 'spell' | 'skill';
    name: string;
    initialSpell?: {
      level?: string | number;
      school?: string;
      casting_time?: string;
      range?: string;
      components?: string;
      duration?: string;
      description?: string;
    };
    initialSkill?: {
      ability?: string;
      description?: string;
    };
  }) => void;
}

const SKILL_NAME_ALIASES: Record<string, string> = {
  'rapidita': 'Rapidità di Mano',
  'rapidità': 'Rapidità di Mano',
  'rapidita di mano': 'Rapidità di Mano',
  'rapidità di mano': 'Rapidità di Mano',
  'addestrare': 'Addestrare Animali',
  'addestrare animali': 'Addestrare Animali',
  'sopravv.': 'Sopravvivenza',
  'sopravv': 'Sopravvivenza',
  'sopravvivenza': 'Sopravvivenza',
  'intratt.': 'Spettacolo',
  'intratt': 'Spettacolo',
  'intrattenimento': 'Spettacolo',
  'spettacolo': 'Spettacolo',
};

function resolveCanonicalSkillName(rawName: string): string {
  const key = (rawName || '').trim().toLowerCase();
  return SKILL_NAME_ALIASES[key] || rawName.trim();
}

function isArmoryTypeOrName(type?: string, name?: string): boolean {
  const typeLow = (type || '').toLowerCase();
  const nameLow = (name || '').toLowerCase();
  return (
    typeLow.includes('arma') ||
    typeLow.includes('armatura') ||
    typeLow.includes('scudo') ||
    typeLow.includes('assedio') ||
    typeLow.includes('weapon') ||
    typeLow.includes('armor') ||
    typeLow.includes('shield') ||
    nameLow.includes('arco') ||
    nameLow.includes('spada') ||
    nameLow.includes('ascia') ||
    nameLow.includes('pugnale') ||
    nameLow.includes('balestra') ||
    nameLow.includes('scimitarra') ||
    nameLow.includes('giaco') ||
    nameLow.includes('cuoio') ||
    nameLow.includes('piastre') ||
    nameLow.includes('scudo')
  );
}

export function SheetInfoTrigger({
  onClick,
  title = 'Spiegazione e regole',
  className = '',
  size = 'sm',
}: {
  onClick: (e: React.MouseEvent) => void;
  title?: string;
  className?: string;
  size?: 'xs' | 'sm';
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick(e);
      }}
      title={title}
      aria-label={title}
      className={`inline-flex items-center justify-center rounded-full border border-sky-400/35 bg-sky-950/40 text-sky-300 hover:bg-sky-800/60 hover:text-white hover:border-sky-300/70 transition-colors cursor-pointer shrink-0 ${
        size === 'xs' ? 'h-4 w-4' : 'h-5 w-5'
      } ${className}`}
    >
      <Info className={size === 'xs' ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
    </button>
  );
}

export function SheetInfoModal({
  target,
  onClose,
  campaignId,
  manualRules,
  compendia,
  onNavigateToSection,
  onRulesUpdated,
  onCompendiaUpdated,
  onOpenAiGenerate,
}: SheetInfoModalProps) {
  const { toast } = useToast();
  const {
    isClientConnected,
    isWebRtcHostActive,
    isNearbyHostActive,
    broadcastSnapshotToAll,
  } = useLiveSession();

  const [playerMode, setPlayerMode] = useState<boolean>(() => isPlayerMode());
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Draft fields
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftSourceBook, setDraftSourceBook] = useState<'phb' | 'dmg'>('phb');
  const [draftContent, setDraftContent] = useState('');

  // Extra structured drafts for spell/item/skill
  const [draftLevel, setDraftLevel] = useState('1');
  const [draftSchool, setDraftSchool] = useState('');
  const [draftCastTime, setDraftCastTime] = useState('1 azione');
  const [draftRange, setDraftRange] = useState('');
  const [draftComponents, setDraftComponents] = useState('V, S');
  const [draftDuration, setDraftDuration] = useState('Istantanea');

  const [draftType, setDraftType] = useState('Oggetto meraviglioso');
  const [draftRarity, setDraftRarity] = useState('Comune');
  const [draftAttunement, setDraftAttunement] = useState('No');
  const [draftCost, setDraftCost] = useState('');
  const [draftDamage, setDraftDamage] = useState('');
  const [draftWeight, setDraftWeight] = useState('');
  const [draftMastery, setDraftMastery] = useState('');

  useEffect(() => {
    const sync = () => setPlayerMode(isPlayerMode());
    sync();
    window.addEventListener('dnd-player-mode-changed', sync);
    return () => window.removeEventListener('dnd-player-mode-changed', sync);
  }, []);

  const canEdit = !playerMode && !isClientConnected;

  // Resolve matched entity from real section data
  const resolved = useMemo(() => {
    if (!target) return null;

    if (target.kind === 'manual') {
      const rule = findManualRule(manualRules, target.ruleId, target.ruleTitle);
      return {
        kind: 'manual' as const,
        sectionView: 'manuale',
        sectionLabel: 'Manuale di Gioco',
        rule,
        title: rule?.title || target.fallbackTitle || target.ruleTitle,
        chapterTitle: rule?.chapterTitle || target.defaultChapter || 'Regole Scheda',
        sourceBook: (rule?.sourceBook || 'phb') as 'phb' | 'dmg',
        content:
          rule?.content ||
          target.fallbackContent ||
          'Nessuna voce trovata nel Manuale per questo argomento. Il Master può crearne una descrizione dettagliata usando il tasto Modifica.',
      };
    }

    if (target.kind === 'skill') {
      const canonical = resolveCanonicalSkillName(target.skillName);
      const normCanonical = canonical.toLowerCase();
      const normRaw = target.skillName.trim().toLowerCase();
      const skillsList = compendia?.skills || [];
      const createdMatches = skillsList.filter((s) => s.source === 'created');
      const searchOrder = [...createdMatches, ...skillsList];
      const skill =
        searchOrder.find((s) => (s.name || '').toLowerCase().trim() === normCanonical) ||
        searchOrder.find((s) => (s.name || '').toLowerCase().trim() === normRaw) ||
        searchOrder.find((s) => (s.name || '').toLowerCase().includes(normCanonical));

      return {
        kind: 'skill' as const,
        sectionView: 'abilità',
        sectionLabel: 'Abilità',
        skill,
        canonicalName: skill?.name || canonical,
        ability: skill?.ability || target.statLabel,
        description:
          skill?.description ||
          `Prova basata su ${target.statLabel}. Nessuna descrizione salvata nel compendio Abilità.`,
      };
    }

    if (target.kind === 'spell') {
      const norm = target.spellName.trim().toLowerCase();
      const spells = compendia?.dbSpells || [];
      const created = spells.filter((s) => s.source === 'created');
      const ordered = [...created, ...spells];
      const spell = norm
        ? ordered.find((s) => (s.name || '').toLowerCase().trim() === norm) ||
          ordered.find((s) => (s.name || '').toLowerCase().includes(norm))
        : undefined;

      return {
        kind: 'spell' as const,
        sectionView: 'magie',
        sectionLabel: 'Incantesimi',
        spell,
        name: spell?.name || target.spellName || 'Incantesimo',
        level: spell?.level ?? (target.level !== undefined ? String(target.level) : '1'),
        school: spell?.school || target.school || 'Universale',
        casting_time: spell?.casting_time || '1 azione',
        range: spell?.range || target.range || '18m',
        components: spell?.components || target.components || 'V, S',
        duration: spell?.duration || 'Istantanea',
        description:
          spell?.description ||
          target.fallbackNotes ||
          'Incantesimo non ancora presente nel Grimorio della campagna. Il Master può aggiungerlo o modificarlo qui.',
      };
    }

    // kind === 'item'
    const allMagic: MagicItem[] = [
      ...(compendia?.allItems || []),
      ...(compendia?.magicWeapons || []),
      ...(compendia?.magicArmor || []),
      ...(compendia?.dbMagicItems || []),
    ];
    const normExact = target.itemName.trim().toLowerCase();
    const createdExact = normExact
      ? allMagic.find(
          (i) => i.source === 'created' && (i.name || '').toLowerCase().trim() === normExact
        )
      : undefined;

    const smartMatch = createdExact
      ? { kind: 'item' as const, item: createdExact, matchedBy: 'exact' as const }
      : findBestWeaponOrItemMatch(target.itemName, {
          allWeapons: compendia?.allWeapons,
          allArmor: compendia?.allArmor,
          magicWeapons: compendia?.magicWeapons,
          magicArmor: compendia?.magicArmor,
          allItems: [
            ...(compendia?.allItems || []),
            ...(compendia?.dbMagicItems || []),
          ],
        });

    const matchedMagic =
      smartMatch &&
      (smartMatch.kind === 'magicWeapon' ||
        smartMatch.kind === 'magicArmor' ||
        smartMatch.kind === 'item')
        ? (smartMatch.item as MagicItem)
        : undefined;
    const matchedWeapon =
      smartMatch && smartMatch.kind === 'weapon' ? (smartMatch.item as Weapon) : undefined;
    const matchedArmor =
      smartMatch && smartMatch.kind === 'armor' ? (smartMatch.item as Armor) : undefined;

    let displayItem: {
      id?: string;
      source?: 'base' | 'created';
      name: string;
      type: string;
      rarity: string;
      attunement: string;
      cost: string;
      damage: string;
      weight: string;
      mastery: string;
      techType: TechType;
      description: string;
    };

    if (matchedMagic) {
      displayItem = {
        id: matchedMagic.id,
        source: matchedMagic.source,
        name: matchedMagic.name,
        type: matchedMagic.type || 'Oggetto meraviglioso',
        rarity: matchedMagic.rarity || 'Comune',
        attunement: matchedMagic.attunement || 'No',
        cost: matchedMagic.cost || '',
        damage: matchedMagic.damage || '',
        weight: matchedMagic.weight || '',
        mastery: matchedMagic.mastery || '',
        techType: (matchedMagic.techType as TechType) || 'none',
        description: matchedMagic.description || target.fallbackNotes || '',
      };
    } else if (matchedWeapon) {
      displayItem = {
        source: 'base',
        name: matchedWeapon.name,
        type: `Arma (${matchedWeapon.type || 'Comune'})`,
        rarity: matchedWeapon.rarity || 'Comune',
        attunement: 'No',
        cost: matchedWeapon.cost || '',
        damage: matchedWeapon.damage || '',
        weight: matchedWeapon.weight || '',
        mastery: matchedWeapon.mastery || '',
        techType: 'damage',
        description: `Danno: ${matchedWeapon.damage || '—'}\nProprietà: ${matchedWeapon.properties || '—'}${matchedWeapon.mastery ? `\nPadronanza 5e: ${matchedWeapon.mastery}` : ''}\nPeso: ${matchedWeapon.weight || '—'}`,
      };
    } else if (matchedArmor) {
      displayItem = {
        source: 'base',
        name: matchedArmor.name,
        type: `Armatura (${matchedArmor.type || 'Media'})`,
        rarity: matchedArmor.rarity || 'Comune',
        attunement: 'No',
        cost: matchedArmor.cost || '',
        damage: matchedArmor.armorClass || '',
        weight: matchedArmor.weight || '',
        mastery: '',
        techType: 'defense',
        description: `Classe Armatura: ${matchedArmor.armorClass || '—'}\nForza Richiesta: ${matchedArmor.strength || '—'}\nFurtività: ${matchedArmor.stealth || '—'}\nPeso: ${matchedArmor.weight || '—'}`,
      };
    } else {
      displayItem = {
        name: target.itemName || 'Oggetto',
        type: target.preferredSection === 'equipaggiamento' ? 'Arma / Armatura' : 'Oggetto meraviglioso',
        rarity: 'Comune',
        attunement: 'No',
        cost: '',
        damage: '',
        weight: '',
        mastery: '',
        techType: target.preferredSection === 'equipaggiamento' ? 'damage' : 'none',
        description:
          target.fallbackNotes ||
          'Oggetto non ancora censito in Oggetti / Armeria. Il Master può salvarne la scheda qui sotto.',
      };
    }

    const isArmory =
      target.preferredSection === 'equipaggiamento' ||
      Boolean(matchedWeapon || matchedArmor) ||
      isArmoryTypeOrName(displayItem.type, displayItem.name);

    return {
      kind: 'item' as const,
      sectionView: isArmory ? 'equipaggiamento' : 'oggetti',
      sectionLabel: isArmory ? 'Armeria' : 'Oggetti',
      matchedMagic,
      displayItem,
    };
  }, [target, manualRules, compendia]);

  // Reset edit state when target changes
  useEffect(() => {
    setIsEditing(false);
  }, [target]);

  const beginEdit = () => {
    if (!resolved) return;
    if (resolved.kind === 'manual') {
      setDraftTitle(resolved.title);
      setDraftSubtitle(resolved.chapterTitle);
      setDraftSourceBook(resolved.sourceBook);
      setDraftContent(resolved.rule?.content || (target?.kind === 'manual' ? target.fallbackContent : '') || '');
    } else if (resolved.kind === 'skill') {
      setDraftTitle(resolved.canonicalName);
      setDraftSubtitle(resolved.ability);
      setDraftContent(resolved.skill?.description || '');
    } else if (resolved.kind === 'spell') {
      setDraftTitle(resolved.name);
      setDraftLevel(String(resolved.level || '1'));
      setDraftSchool(resolved.school || 'Invocazione');
      setDraftCastTime(resolved.casting_time || '1 azione');
      setDraftRange(resolved.range || '18m');
      setDraftComponents(resolved.components || 'V, S');
      setDraftDuration(resolved.duration || 'Istantanea');
      setDraftContent(resolved.spell?.description || (target?.kind === 'spell' ? target.fallbackNotes : '') || '');
    } else if (resolved.kind === 'item') {
      const it = resolved.displayItem;
      setDraftTitle(it.name);
      setDraftType(it.type);
      setDraftRarity(it.rarity);
      setDraftAttunement(it.attunement);
      setDraftCost(it.cost);
      setDraftDamage(it.damage);
      setDraftWeight(it.weight || '');
      setDraftMastery(it.mastery || '');
      setDraftContent(it.description);
    }
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!resolved || !target) return;
    if (!draftTitle.trim()) {
      toast({ variant: 'destructive', title: 'Titolo obbligatorio' });
      return;
    }

    setIsSaving(true);
    try {
      let ok = false;
      let errMsg = '';

      if (resolved.kind === 'manual') {
        const ruleId =
          resolved.rule?.id ||
          (target.kind === 'manual' && target.ruleId ? target.ruleId : `sheet-custom-${Date.now()}`);
        const res = await actions.importSystemRuleAction({
          ...(resolved.rule || {}),
          id: ruleId,
          title: draftTitle.trim(),
          chapterTitle: draftSubtitle.trim() || 'Regole Scheda',
          sourceBook: draftSourceBook,
          content: draftContent,
        });
        ok = Boolean(res?.success);
        errMsg = res?.error || '';
        if (ok) {
          window.dispatchEvent(new CustomEvent('dnd-manual-updated'));
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
          onRulesUpdated?.();
        }
      } else if (resolved.kind === 'skill') {
        const existing = resolved.skill;
        const res = await actions.saveSkill({
          ...(existing?.source === 'created' && existing?.id ? { id: existing.id } : {}),
          campaignId,
          name: draftTitle.trim(),
          ability: draftSubtitle.trim() || 'Varia',
          description: draftContent,
        });
        ok = Boolean(res?.success);
        errMsg = res?.error || '';
        if (ok) {
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
          onCompendiaUpdated?.();
        }
      } else if (resolved.kind === 'spell') {
        const existing = resolved.spell;
        const res = await actions.saveSpell({
          ...(existing?.source === 'created' && existing?.id ? { id: existing.id } : {}),
          campaignId,
          name: draftTitle.trim(),
          level: draftLevel.trim() || '0',
          school: draftSchool.trim() || 'Invocazione',
          casting_time: draftCastTime.trim() || '1 azione',
          range: draftRange.trim() || '18m',
          components: draftComponents.trim() || 'V, S',
          duration: draftDuration.trim() || 'Istantanea',
          description: draftContent,
          classes: existing?.classes || '',
        });
        ok = Boolean(res?.success);
        errMsg = res?.error || '';
        if (ok) {
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
          onCompendiaUpdated?.();
        }
      } else if (resolved.kind === 'item') {
        const existingMagic = resolved.matchedMagic;
        const it = resolved.displayItem;
        const itemPayload = {
          ...(existingMagic?.source === 'created' && existingMagic?.id
            ? { id: existingMagic.id }
            : {}),
          campaignId,
          previousName: it.name,
          name: draftTitle.trim(),
          type: draftType.trim() || it.type,
          rarity: draftRarity.trim() || 'Comune',
          attunement: draftAttunement.trim() || 'No',
          cost: draftCost.trim() || 'N/D',
          damage: draftDamage.trim(),
          weight: draftWeight.trim() || null,
          mastery: draftMastery.trim() || null,
          techType: it.techType || 'none',
          description: draftContent,
        };
        const res = await actions.saveMagicItem(itemPayload);
        ok = Boolean(res?.success);
        errMsg = res?.error || '';
        if (ok) {
          window.dispatchEvent(
            new CustomEvent('dnd-equipment-propagated', {
              detail: {
                item: {
                  ...itemPayload,
                  id: (res as any)?.data?.id || existingMagic?.id,
                  source: 'created',
                },
                previousName: it.name,
              },
            })
          );
          window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { full: true } }));
          onCompendiaUpdated?.();
        }
      }

      if (ok) {
        if (isWebRtcHostActive || isNearbyHostActive) {
          setTimeout(() => {
            void broadcastSnapshotToAll();
          }, 220);
        }
        toast({
          title: 'Salvato e sincronizzato',
          description: `La voce è stata aggiornata anche nella sezione ${resolved.sectionLabel}.`,
        });
        setIsEditing(false);
      } else {
        toast({
          variant: 'destructive',
          title: 'Errore salvataggio',
          description: errMsg || 'Impossibile salvare la modifica.',
        });
      }
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Errore salvataggio',
        description: e?.message || 'Errore imprevisto.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (!target || !resolved) return null;

  const blockedViews = playerMode ? getBlockedViews() : [];
  const canNavigate =
    Boolean(onNavigateToSection) && !blockedViews.includes(resolved.sectionView);

  const HeaderIcon =
    resolved.kind === 'manual'
      ? BookOpen
      : resolved.kind === 'skill'
        ? BrainCircuit
        : resolved.kind === 'spell'
          ? Wand
          : resolved.sectionView === 'equipaggiamento'
            ? Sword
            : Package;

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) {
          setIsEditing(false);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-2xl max-h-[92dvh] flex flex-col p-0 overflow-hidden border-primary/30">
        <DialogHeader className="shrink-0 p-4 sm:p-5 border-b bg-muted/20 text-left">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="text-[10px] uppercase gap-1 border-primary/40 text-primary bg-primary/10">
                  <HeaderIcon className="h-3 w-3" />
                  {resolved.sectionLabel}
                </Badge>
                {resolved.kind === 'manual' && (
                  <Badge variant="secondary" className="text-[10px]">
                    {resolved.chapterTitle}
                  </Badge>
                )}
                {resolved.kind === 'skill' && (
                  <>
                    <Badge variant="secondary" className="text-[10px]">
                      {resolved.ability}
                    </Badge>
                    {target.kind === 'skill' && target.bonusText && (
                      <Badge variant="outline" className="text-[10px] font-mono">
                        Bonus PG: {target.bonusText}
                      </Badge>
                    )}
                  </>
                )}
                {resolved.kind === 'spell' && (
                  <>
                    <Badge variant="secondary" className="text-[10px]">
                      {resolved.level === '0' ? 'Trucchetto' : `Livello ${resolved.level}`}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {resolved.school}
                    </Badge>
                  </>
                )}
                {resolved.kind === 'item' && (
                  <>
                    <Badge variant="secondary" className="text-[10px]">
                      {resolved.displayItem.type}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {resolved.displayItem.rarity}
                    </Badge>
                    {resolved.displayItem.weight && (
                      <Badge variant="outline" className="text-[10px] font-mono gap-1">
                        <Scale className="h-2.5 w-2.5" />
                        {parseWeightKg(resolved.displayItem.weight) > 0
                          ? formatWeightKg(parseWeightKg(resolved.displayItem.weight))
                          : resolved.displayItem.weight}
                      </Badge>
                    )}
                    {getWeaponMasteryInfo(resolved.displayItem.mastery) && (
                      <Badge variant="outline" className="text-[10px] gap-1 border-emerald-500/40 bg-emerald-950/30 text-emerald-300">
                        <Swords className="h-2.5 w-2.5" />
                        Padronanza: {getWeaponMasteryInfo(resolved.displayItem.mastery)!.label}
                      </Badge>
                    )}
                  </>
                )}
              </div>
              <DialogTitle className="font-headline text-xl sm:text-2xl text-foreground">
                {resolved.kind === 'manual'
                  ? resolved.title
                  : resolved.kind === 'skill'
                    ? resolved.canonicalName
                    : resolved.kind === 'spell'
                      ? resolved.name
                      : resolved.displayItem.name}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {target.kind === 'manual' && target.contextSubtitle
                  ? target.contextSubtitle
                  : `Scheda informativa collegata in tempo reale alla sezione ${resolved.sectionLabel}.`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {isEditing ? (
            <div className="space-y-3">
              {resolved.kind === 'manual' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Titolo Voce</Label>
                      <Input
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Capitolo Manuale</Label>
                      <Input
                        value={draftSubtitle}
                        onChange={(e) => setDraftSubtitle(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Manuale di Riferimento</Label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={draftSourceBook === 'phb' ? 'default' : 'outline'}
                        onClick={() => setDraftSourceBook('phb')}
                      >
                        Manuale del Giocatore (PHB)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={draftSourceBook === 'dmg' ? 'default' : 'outline'}
                        onClick={() => setDraftSourceBook('dmg')}
                      >
                        Guida del DM (DMG)
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Testo / Regola (Markdown)</Label>
                    <Textarea
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      className="min-h-[200px] text-xs font-mono leading-relaxed"
                    />
                  </div>
                </>
              )}

              {resolved.kind === 'skill' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Nome Abilità</Label>
                      <Input
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Caratteristica Associata</Label>
                      <Input
                        value={draftSubtitle}
                        onChange={(e) => setDraftSubtitle(e.target.value)}
                        placeholder="Es. Saggezza, Destrezza..."
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Descrizione</Label>
                    <Textarea
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      className="min-h-[160px] text-xs leading-relaxed"
                    />
                  </div>
                </>
              )}

              {resolved.kind === 'spell' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">Nome Incantesimo</Label>
                      <Input
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Livello (0 = Trucchetto)</Label>
                      <Input
                        value={draftLevel}
                        onChange={(e) => setDraftLevel(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Scuola</Label>
                      <Input value={draftSchool} onChange={(e) => setDraftSchool(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Tempo</Label>
                      <Input value={draftCastTime} onChange={(e) => setDraftCastTime(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Gittata</Label>
                      <Input value={draftRange} onChange={(e) => setDraftRange(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Durata</Label>
                      <Input value={draftDuration} onChange={(e) => setDraftDuration(e.target.value)} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Componenti</Label>
                    <Input value={draftComponents} onChange={(e) => setDraftComponents(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Descrizione</Label>
                    <Textarea
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      className="min-h-[160px] text-xs leading-relaxed"
                    />
                  </div>
                </>
              )}

              {resolved.kind === 'item' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Nome Oggetto / Arma</Label>
                      <Input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Tipo</Label>
                      <Input value={draftType} onChange={(e) => setDraftType(e.target.value)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Rarità</Label>
                      <Input value={draftRarity} onChange={(e) => setDraftRarity(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Sintonia</Label>
                      <Input value={draftAttunement} onChange={(e) => setDraftAttunement(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Costo</Label>
                      <Input value={draftCost} onChange={(e) => setDraftCost(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Danno / CA</Label>
                      <Input value={draftDamage} onChange={(e) => setDraftDamage(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Peso (Kg)</Label>
                      <Input
                        value={draftWeight}
                        onChange={(e) => setDraftWeight(e.target.value)}
                        placeholder="es. 1,5 kg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Padronanza (5e)</Label>
                      <select
                        value={draftMastery}
                        onChange={(e) => setDraftMastery(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">Nessuna</option>
                        {WEAPON_MASTERY_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.label}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Descrizione & Effetti</Label>
                    <Textarea
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      className="min-h-[160px] text-xs leading-relaxed"
                    />
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {resolved.kind === 'manual' && (
                <MarkdownRenderer content={resolved.content} className="text-sm" />
              )}

              {resolved.kind === 'skill' && (
                <div className="space-y-2">
                  <MarkdownRenderer content={resolved.description} className="text-sm" />
                </div>
              )}

              {resolved.kind === 'spell' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-lg border bg-background/60 p-2">
                      <span className="text-[10px] uppercase text-muted-foreground block">Tempo</span>
                      <span className="font-semibold">{resolved.casting_time}</span>
                    </div>
                    <div className="rounded-lg border bg-background/60 p-2">
                      <span className="text-[10px] uppercase text-muted-foreground block">Gittata</span>
                      <span className="font-semibold">{resolved.range}</span>
                    </div>
                    <div className="rounded-lg border bg-background/60 p-2">
                      <span className="text-[10px] uppercase text-muted-foreground block">Componenti</span>
                      <span className="font-semibold">{resolved.components}</span>
                    </div>
                    <div className="rounded-lg border bg-background/60 p-2">
                      <span className="text-[10px] uppercase text-muted-foreground block">Durata</span>
                      <span className="font-semibold">{resolved.duration}</span>
                    </div>
                  </div>
                  <MarkdownRenderer content={resolved.description} className="text-sm" />
                </div>
              )}

              {resolved.kind === 'item' && (() => {
                const masteryInfo = getWeaponMasteryInfo(resolved.displayItem.mastery);
                const parsedWeight = parseWeightKg(resolved.displayItem.weight);
                const weightLabel = parsedWeight > 0
                  ? formatWeightKg(parsedWeight)
                  : resolved.displayItem.weight;
                return (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {resolved.displayItem.damage && (
                      <div className="rounded-lg border bg-background/60 p-2">
                        <span className="text-[10px] uppercase text-muted-foreground block">Danno / CA</span>
                        <span className="font-semibold font-mono">{resolved.displayItem.damage}</span>
                      </div>
                    )}
                    {weightLabel && (
                      <div className="rounded-lg border bg-background/60 p-2">
                        <span className="text-[10px] uppercase text-muted-foreground block">Peso</span>
                        <span className="font-semibold font-mono">{weightLabel}</span>
                      </div>
                    )}
                    {resolved.displayItem.cost && (
                      <div className="rounded-lg border bg-background/60 p-2">
                        <span className="text-[10px] uppercase text-muted-foreground block">Valore</span>
                        <span className="font-semibold">{resolved.displayItem.cost}</span>
                      </div>
                    )}
                    <div className="rounded-lg border bg-background/60 p-2">
                      <span className="text-[10px] uppercase text-muted-foreground block">Sintonia</span>
                      <span className="font-semibold">{resolved.displayItem.attunement || 'No'}</span>
                    </div>
                  </div>
                  {masteryInfo && (
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 p-3 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                        <Swords className="h-3.5 w-3.5" />
                        Padronanza 5e (2024): {masteryInfo.label} ({masteryInfo.englishName})
                      </div>
                      <p className="text-xs text-stone-200 leading-relaxed">
                        {masteryInfo.description}
                      </p>
                    </div>
                  )}
                  <MarkdownRenderer content={resolved.displayItem.description} className="text-sm whitespace-pre-line" />
                </div>
                );
              })()}
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 p-3 sm:p-4 border-t bg-muted/15 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canNavigate && !isEditing && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => {
                  const view = resolved.sectionView;
                  onClose();
                  onNavigateToSection?.(view);
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Apri in {resolved.sectionLabel}
              </Button>
            )}
            {!isEditing &&
              onOpenAiGenerate &&
              resolved.kind === 'spell' &&
              !resolved.spell &&
              resolved.name.trim().length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5 text-xs bg-amber-600/90 hover:bg-amber-500 text-stone-950 font-semibold border border-amber-400/70"
                  onClick={() => {
                    const req = {
                      kind: 'spell' as const,
                      name: resolved.name.trim(),
                      initialSpell: {
                        level: resolved.level,
                        school: resolved.school,
                        casting_time: resolved.casting_time,
                        range: resolved.range,
                        components: resolved.components,
                        duration: resolved.duration,
                        description:
                          target.kind === 'spell' ? target.fallbackNotes || '' : '',
                      },
                    };
                    onClose();
                    onOpenAiGenerate(req);
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Genera con IA e salva in Incantesimi
                </Button>
              )}
            {!isEditing &&
              onOpenAiGenerate &&
              resolved.kind === 'skill' &&
              !resolved.skill &&
              resolved.canonicalName.trim().length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5 text-xs bg-amber-600/90 hover:bg-amber-500 text-stone-950 font-semibold border border-amber-400/70"
                  onClick={() => {
                    const req = {
                      kind: 'skill' as const,
                      name: resolved.canonicalName.trim(),
                      initialSkill: {
                        ability: resolved.ability,
                      },
                    };
                    onClose();
                    onOpenAiGenerate(req);
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Genera con IA e salva in Abilità
                </Button>
              )}
            {!isEditing &&
              onOpenAiGenerate &&
              resolved.kind === 'manual' &&
              !resolved.rule &&
              resolved.title.trim().length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5 text-xs bg-amber-600/90 hover:bg-amber-500 text-stone-950 font-semibold border border-amber-400/70"
                  onClick={() => {
                    const req = {
                      kind: 'skill' as const,
                      name: resolved.title.trim(),
                      initialSkill: {
                        description:
                          target.kind === 'manual' ? target.fallbackContent || '' : '',
                      },
                    };
                    onClose();
                    onOpenAiGenerate(req);
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Genera con IA e salva in Abilità
                </Button>
              )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {isEditing ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                  disabled={isSaving}
                  className="gap-1 text-xs"
                >
                  <X className="h-3.5 w-3.5" /> Annulla
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="gap-1.5 text-xs"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Salva in {resolved.sectionLabel}
                </Button>
              </>
            ) : (
              <>
                {canEdit && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={beginEdit}
                    className="gap-1.5 text-xs border border-amber-500/40 bg-amber-950/40 text-amber-200 hover:bg-amber-900/60"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Modifica (Master)
                  </Button>
                )}
                <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
                  Chiudi
                </Button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
