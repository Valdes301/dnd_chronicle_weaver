'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  PlayerCharacter,
  PcXpAward,
} from '@/lib/types';
import {
  DND5E_NON_COMBAT_XP,
  getLevelFromXp,
  getXpProgress,
  evaluateEncounterDifficulty,
  resolvePcLevelAndXp,
} from '@/lib/dnd5e-xp';
import { assignQuestXpToCharacters } from '@/lib/platform/client-actions';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Trophy,
  Sparkles,
  CheckCircle2,
  User,
  Plus,
  Minus,
  RefreshCw,
  Swords,
  Scroll,
  ArrowRight,
  Crown,
  X,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';

interface PartyXpManagerProps {
  campaignId: string;
  playerCharacters: PlayerCharacter[];
  initialBaseXp?: number;
  initialReason?: string;
  onPcsUpdated?: (updatedPcs: PlayerCharacter[]) => void;
  onClose?: () => void;
  isModal?: boolean;
}

interface ConfirmedLevelUpRecord {
  pcId: string;
  pcName: string;
  fromLevel: number;
  toLevel: number;
  newXp: number;
}

export function PartyXpManager({
  campaignId,
  playerCharacters,
  initialBaseXp = 0,
  initialReason = 'Completamento Quest',
  onPcsUpdated,
  onClose,
  isModal = false,
}: PartyXpManagerProps) {
  const { toast } = useToast();
  const { isWebRtcHostActive, isNearbyHostActive, broadcastSnapshotToAll } = useLiveSession();

  const [localPcs, setLocalPcs] = useState<PlayerCharacter[]>(playerCharacters);
  const [baseXpPerPc, setBaseXpPerPc] = useState<number>(initialBaseXp);
  const [customReason, setCustomReason] = useState<string>(initialReason);
  const [bonusMap, setBonusMap] = useState<Record<string, { bonus: number; reason: string }>>({});
  const [selectedPcIds, setSelectedPcIds] = useState<Set<string>>(
    () => new Set(playerCharacters.map((pc) => pc.id))
  );
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'distribution' | 'thresholds' | 'guidelines'>('distribution');
  const [recentLevelUps, setRecentLevelUps] = useState<Record<string, ConfirmedLevelUpRecord>>({});
  const [lastAssignSummary, setLastAssignSummary] = useState<{
    assignedCount: number;
    totalXpDistributed: number;
    leveledUp: ConfirmedLevelUpRecord[];
  } | null>(null);

  // Sync local list whenever parent reloads characters
  useEffect(() => {
    setLocalPcs(playerCharacters);
    setSelectedPcIds((prev) => {
      if (prev.size === 0 && playerCharacters.length > 0) {
        return new Set(playerCharacters.map((p) => p.id));
      }
      const next = new Set(prev);
      for (const pc of playerCharacters) {
        if (!prev.has(pc.id) && playerCharacters.length > prev.size) {
          next.add(pc.id);
        }
      }
      return next;
    });
  }, [playerCharacters]);

  // Party levels using authoritative resolver
  const partyLevels = useMemo(() => {
    return localPcs.map((pc) => resolvePcLevelAndXp(pc).level);
  }, [localPcs]);

  const partyThresholds = useMemo(() => {
    return evaluateEncounterDifficulty(partyLevels, baseXpPerPc * Math.max(1, localPcs.length));
  }, [partyLevels, baseXpPerPc, localPcs.length]);

  // Compute live XP preview awards for selected PCs
  const awards = useMemo<PcXpAward[]>(() => {
    return localPcs
      .filter((pc) => selectedPcIds.has(pc.id))
      .map((pc) => {
        const resolved = resolvePcLevelAndXp(pc);
        const currentXp = resolved.xp;
        const currentLevel = resolved.level;
        const pcBonus = bonusMap[pc.id]?.bonus || 0;
        const bonusReason = bonusMap[pc.id]?.reason || '';
        const totalNewXp = Math.max(0, currentXp + baseXpPerPc + pcBonus);
        const newLevel = Math.max(currentLevel, getLevelFromXp(totalNewXp));
        const leveledUp = newLevel > currentLevel;

        return {
          pcId: pc.id,
          pcName: pc.name,
          currentXp,
          currentLevel,
          questBaseXp: baseXpPerPc,
          bonusXp: pcBonus,
          bonusReason,
          totalNewXp,
          newLevel,
          leveledUp,
        };
      });
  }, [localPcs, baseXpPerPc, bonusMap, selectedPcIds]);

  const previewLevelUps = useMemo(() => awards.filter((a) => a.leveledUp), [awards]);
  const confirmedLevelUpList = useMemo(() => Object.values(recentLevelUps), [recentLevelUps]);
  const hasXpInput = awards.some((a) => a.questBaseXp + a.bonusXp > 0);

  const togglePcSelection = (pcId: string) => {
    setSelectedPcIds((prev) => {
      const next = new Set(prev);
      if (next.has(pcId)) {
        next.delete(pcId);
      } else {
        next.add(pcId);
      }
      return next;
    });
  };

  const handleBonusChange = (pcId: string, bonus: number) => {
    setBonusMap((prev) => ({
      ...prev,
      [pcId]: {
        bonus: isNaN(bonus) ? 0 : Math.max(0, bonus),
        reason: prev[pcId]?.reason || '',
      },
    }));
  };

  const handleApplyPresetNonCombat = (xpAmount: number, label: string) => {
    setBaseXpPerPc((prev) => prev + xpAmount);
    setCustomReason((prev) => (prev ? `${prev} + ${label}` : label));
    setActiveTab('distribution');
    toast({ title: `Aggiunti +${xpAmount} PX base: ${label}` });
  };

  const handleSaveAndAssign = async () => {
    if (awards.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Errore',
        description: "Nessun personaggio selezionato per l'assegnazione.",
      });
      return;
    }
    const totalAdded = awards.reduce((sum, a) => sum + a.questBaseXp + a.bonusXp, 0);
    if (totalAdded <= 0) {
      toast({
        variant: 'destructive',
        title: 'Nessun PX inserito',
        description: 'Inserisci almeno un valore di PX Base o Bonus prima di confermare.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await assignQuestXpToCharacters(campaignId, awards);
      if (res.success && res.data) {
        const updatedList = res.data as PlayerCharacter[];
        setLocalPcs(updatedList);

        const leveledUpRecords: ConfirmedLevelUpRecord[] = awards
          .filter((a) => a.leveledUp)
          .map((a) => ({
            pcId: a.pcId,
            pcName: a.pcName,
            fromLevel: a.currentLevel,
            toLevel: a.newLevel,
            newXp: a.totalNewXp,
          }));

        if (leveledUpRecords.length > 0) {
          setRecentLevelUps((prev) => {
            const next = { ...prev };
            for (const rec of leveledUpRecords) {
              const existing = next[rec.pcId];
              next[rec.pcId] = {
                ...rec,
                fromLevel: existing ? Math.min(existing.fromLevel, rec.fromLevel) : rec.fromLevel,
              };
            }
            return next;
          });
          toast({
            title: 'PASSAGGIO DI LIVELLO!',
            description: `Saliti di livello: ${leveledUpRecords
              .map((p) => `${p.pcName} (Liv. ${p.fromLevel} → Liv. ${p.toLevel})`)
              .join(', ')}. Tutte le schede sono state aggiornate!`,
          });
        } else {
          toast({
            title: 'PX Assegnati!',
            description: 'Punti Esperienza aggiornati in tutte le schede e nella Bacheca.',
          });
        }

        setLastAssignSummary({
          assignedCount: awards.length,
          totalXpDistributed: totalAdded,
          leveledUp: leveledUpRecords,
        });

        // Clear inputs so user doesn't accidentally double-apply on a second click
        setBaseXpPerPc(0);
        setBonusMap({});

        if (onPcsUpdated) {
          onPcsUpdated(updatedList);
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        }
        if (isWebRtcHostActive || isNearbyHostActive) {
          setTimeout(() => {
            void broadcastSnapshotToAll();
          }, 150);
        }
      } else {
        toast({
          variant: 'destructive',
          title: 'Errore',
          description: res.error || "Errore durante l'assegnazione dei PX.",
        });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore', description: e.message });
    } finally {
      setIsSaving(false);
    }
  };

  const containerClasses = isModal
    ? 'bg-card border border-border/80 rounded-xl p-3 sm:p-4 text-foreground shadow-2xl flex flex-col max-h-[90dvh] w-full overflow-hidden'
    : 'bg-card/80 backdrop-blur-md border border-border/70 rounded-xl p-3 sm:p-5 text-foreground shadow-xl flex flex-col w-full';

  return (
    <div className={containerClasses} onClick={(e) => e.stopPropagation()}>
      {/* Compact Top Header + Tab Bar */}
      <div className="flex-none flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400 shrink-0">
            <Trophy className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold font-headline text-foreground truncate">
              Assegnazione PX Party
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg border border-border/50 text-[10px] sm:text-xs overflow-x-auto no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveTab('distribution');
              }}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                activeTab === 'distribution'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Distribuzione
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveTab('thresholds');
              }}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                activeTab === 'thresholds'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Soglie Difficoltà
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveTab('guidelines');
              }}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                activeTab === 'guidelines'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Guida Premi
            </button>
          </div>

          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              aria-label="Chiudi"
              className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className={isModal ? 'flex-1 overflow-y-auto pt-3 space-y-3 pr-0.5' : 'pt-3 space-y-3'}>
        {activeTab === 'distribution' && (
          <>
            {/* Compact Sticky-Friendly XP Assignment Bar — Characters sit directly below */}
            <div
              className="bg-background/70 border border-border/70 rounded-xl p-2.5 sm:p-3 space-y-2.5 shadow-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
                {/* Base XP Input */}
                <div className="lg:col-span-4 space-y-1">
                  <Label className="text-[11px] font-semibold text-foreground/90 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    PX Base Quest (per PG)
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 px-2 bg-muted/30 border-input hover:bg-muted/60 text-foreground"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBaseXpPerPc((prev) => Math.max(0, prev - 50));
                      }}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </Button>
                    <Input
                      type="number"
                      min="0"
                      step="25"
                      value={baseXpPerPc}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setBaseXpPerPc(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="h-9 bg-background/80 border-amber-500/40 text-amber-400 font-bold text-center text-base"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 px-2 bg-muted/30 border-input hover:bg-muted/60 text-foreground"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBaseXpPerPc((prev) => prev + 50);
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Reason Input */}
                <div className="lg:col-span-5 space-y-1">
                  <Label className="text-[11px] font-semibold text-foreground/90 flex items-center gap-1.5">
                    <Scroll className="w-3.5 h-3.5 text-primary" />
                    Motivazione / Traguardo
                  </Label>
                  <Input
                    type="text"
                    placeholder="Es. Fine Capitolo 1"
                    value={customReason}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setCustomReason(e.target.value)}
                    className="h-9 bg-background/80 border-input text-foreground text-xs sm:text-sm"
                  />
                </div>

                {/* Confirm Button right inside the top bar */}
                <div className="lg:col-span-3 flex items-center gap-2">
                  <Button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSaveAndAssign();
                    }}
                    disabled={isSaving || localPcs.length === 0 || !hasXpInput}
                    className="w-full h-9 text-xs bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50"
                  >
                    {isSaving ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Conferma PX
                  </Button>
                </div>
              </div>

              {/* Quick XP Presets + Party Total Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/40">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider mr-1">
                    Rapidi:
                  </span>
                  {[100, 250, 500, 1000, 2000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBaseXpPerPc((prev) => prev + amt);
                      }}
                      className="px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-semibold transition-colors"
                    >
                      +{amt}
                    </button>
                  ))}
                  {baseXpPerPc > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBaseXpPerPc(0);
                      }}
                      className="px-2 py-0.5 rounded bg-muted/40 hover:bg-muted text-muted-foreground text-[11px] transition-colors"
                    >
                      Azzera
                    </button>
                  )}
                </div>

                <div className="text-[11px] text-muted-foreground">
                  Totale da assegnare:{' '}
                  <strong className="text-amber-400 font-bold">
                    {awards.reduce((sum, a) => sum + a.questBaseXp + a.bonusXp, 0).toLocaleString('it-IT')} PX
                  </strong>
                </div>
              </div>
            </div>

            {/* Golden Level-Up Notification Banner (Preview OR Confirmed) */}
            {(confirmedLevelUpList.length > 0 || previewLevelUps.length > 0) && (
              <div className="rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/20 p-3 shadow-[0_0_25px_-5px_rgba(245,158,11,0.45)] animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-300 to-amber-600 text-stone-950 flex items-center justify-center shrink-0 shadow-md">
                      <Crown className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-amber-300">
                          {previewLevelUps.length > 0
                            ? 'Passaggio di Livello in Anteprima!'
                            : 'Passaggio di Livello Confermato!'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-amber-100/95">
                        {(previewLevelUps.length > 0
                          ? previewLevelUps.map((p) => ({
                              pcId: p.pcId,
                              pcName: p.pcName,
                              fromLevel: p.currentLevel,
                              toLevel: p.newLevel,
                            }))
                          : confirmedLevelUpList
                        ).map((item) => (
                          <span
                            key={item.pcId}
                            className="inline-flex items-center gap-1.5 bg-stone-950/60 border border-amber-400/50 rounded-md px-2 py-0.5"
                          >
                            <strong className="text-amber-200">{item.pcName}</strong>
                            <span className="text-amber-300 font-bold">Liv. {item.fromLevel}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                            <span className="text-yellow-300 font-extrabold">Liv. {item.toLevel}</span>
                          </span>
                        ))}
                      </div>
                      {previewLevelUps.length === 0 && confirmedLevelUpList.length > 0 && (
                        <p className="text-[11px] text-amber-200/85">
                          Schede, Bacheca ed elenco Personaggi aggiornati. I giocatori riceveranno il popup di livello con i nuovi privilegi aprendo la propria scheda.
                        </p>
                      )}
                    </div>
                  </div>
                  {confirmedLevelUpList.length > 0 && previewLevelUps.length === 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRecentLevelUps({});
                        setLastAssignSummary(null);
                      }}
                      className="h-7 text-[11px] border-amber-400/50 bg-amber-950/40 text-amber-200 hover:bg-amber-900/60 shrink-0 self-start sm:self-center"
                    >
                      Nascondi Avviso
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* Simple Confirmation Banner when XP assigned without level up */}
            {lastAssignSummary &&
              lastAssignSummary.leveledUp.length === 0 &&
              confirmedLevelUpList.length === 0 &&
              previewLevelUps.length === 0 && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs text-emerald-200">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    Assegnati con successo{' '}
                    <strong>{lastAssignSummary.totalXpDistributed.toLocaleString('it-IT')} PX</strong>{' '}
                    a {lastAssignSummary.assignedCount} personaggi. Tutte le schede e la Bacheca sono aggiornate.
                  </span>
                  <button
                    type="button"
                    onClick={() => setLastAssignSummary(null)}
                    className="text-emerald-300/70 hover:text-emerald-100"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

            {/* Character Cards Grid — Immediately Visible */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-xs sm:text-sm font-semibold text-foreground/90 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-primary" />
                  Personaggi del Party ({localPcs.length})
                </h3>
                <div className="flex items-center gap-2">
                  {localPcs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedPcIds.size === localPcs.length) {
                          setSelectedPcIds(new Set());
                        } else {
                          setSelectedPcIds(new Set(localPcs.map((p) => p.id)));
                        }
                      }}
                      className="text-[11px] text-primary hover:underline"
                    >
                      {selectedPcIds.size === localPcs.length ? 'Deseleziona tutti' : 'Seleziona tutti'}
                    </button>
                  )}
                </div>
              </div>

              {localPcs.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground bg-muted/20 rounded-xl border border-dashed border-border/60 text-sm">
                  Nessun personaggio giocante trovato. Aggiungili nella sezione Personaggi per gestire i PX.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {localPcs.map((pc) => {
                    const resolved = resolvePcLevelAndXp(pc);
                    const award = awards.find((a) => a.pcId === pc.id);
                    const isSelected = selectedPcIds.has(pc.id);
                    const confirmedRec = recentLevelUps[pc.id];

                    const currentXp = resolved.xp;
                    const currentLevel = resolved.level;
                    const projectedXp = award ? award.totalNewXp : currentXp;
                    const projectedLevel = award ? award.newLevel : currentLevel;
                    const isPreviewLevelUp = Boolean(award?.leveledUp);
                    const isConfirmedLevelUp = Boolean(confirmedRec) && !isPreviewLevelUp;
                    const showGoldLevelUp = isPreviewLevelUp || isConfirmedLevelUp;

                    const goldFromLevel = isPreviewLevelUp
                      ? currentLevel
                      : confirmedRec
                        ? confirmedRec.fromLevel
                        : currentLevel;
                    const goldToLevel = isPreviewLevelUp
                      ? projectedLevel
                      : confirmedRec
                        ? confirmedRec.toLevel
                        : currentLevel;

                    const currentProgress = getXpProgress(currentXp);
                    const projectedProgress = getXpProgress(projectedXp);

                    return (
                      <div
                        key={pc.id}
                        className={`p-3 rounded-xl border transition-all duration-300 ${
                          showGoldLevelUp
                            ? 'border-amber-400/90 bg-gradient-to-br from-amber-500/20 via-amber-400/10 to-card shadow-[0_0_24px_-6px_rgba(245,158,11,0.45)]'
                            : isSelected
                              ? 'bg-card/75 border-border/80 hover:border-primary/50'
                              : 'bg-card/30 border-border/40 opacity-65'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => togglePcSelection(pc.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-1"
                          />

                          {/* Portrait / Avatar */}
                          <div
                            className={`w-10 h-10 rounded-lg overflow-hidden border flex items-center justify-center font-bold shrink-0 text-xs ${
                              showGoldLevelUp
                                ? 'border-amber-400 bg-amber-500/20 text-amber-300 shadow-sm'
                                : 'border-primary/25 bg-primary/10 text-primary'
                            }`}
                          >
                            {pc.imageUrl ? (
                              <img src={pc.imageUrl} alt={pc.name} className="w-full h-full object-cover" />
                            ) : (
                              pc.name.slice(0, 2).toUpperCase()
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-2">
                            {/* Name + Class + Level Graphic */}
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-sm sm:text-base text-foreground truncate">
                                    {pc.name}
                                  </span>
                                  {(pc.race || pc.class) && (
                                    <span className="text-[11px] text-muted-foreground truncate">
                                      · {[pc.race, pc.class].filter(Boolean).join(' ')}
                                    </span>
                                  )}
                                </div>

                                {/* Level Graphic: Gold [Liv. X] -> [Liv. Y] */}
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  {showGoldLevelUp ? (
                                    <div className="inline-flex items-center gap-1.5 flex-wrap">
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-amber-500/25 text-amber-200 border border-amber-400/70 shadow-sm">
                                        Liv. {goldFromLevel}
                                      </span>
                                      <ArrowRight className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-extrabold bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-stone-950 border border-amber-200 shadow-md">
                                        <Crown className="w-3 h-3" />
                                        Liv. {goldToLevel}
                                      </span>
                                      <Badge className="bg-amber-500/25 text-amber-200 border border-amber-400/70 text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0">
                                        {isPreviewLevelUp ? 'Level Up!' : 'Salito di Livello!'}
                                      </Badge>
                                    </div>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className="text-xs font-semibold border-primary/35 bg-primary/10 text-primary px-2 py-0"
                                    >
                                      Liv. {currentLevel}
                                    </Badge>
                                  )}
                                </div>
                              </div>

                              {/* Bonus PX Input inside card */}
                              {isSelected && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <Label className="text-[10px] text-muted-foreground whitespace-nowrap">
                                    Bonus
                                  </Label>
                                  <Input
                                    type="number"
                                    min="0"
                                    step="10"
                                    placeholder="+0"
                                    value={bonusMap[pc.id]?.bonus || ''}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) =>
                                      handleBonusChange(pc.id, parseInt(e.target.value, 10) || 0)
                                    }
                                    className="w-16 h-7 bg-background/70 border-input text-xs text-right text-amber-400 font-semibold px-1.5"
                                  />
                                </div>
                              )}
                            </div>

                            {/* XP Values & Progress Bar */}
                            <div className="space-y-1">
                              <div className="flex justify-between items-center text-[11px] text-muted-foreground gap-2">
                                <span className="truncate">
                                  PX:{' '}
                                  <strong
                                    className={showGoldLevelUp ? 'text-amber-300 font-bold' : 'text-foreground'}
                                    suppressHydrationWarning
                                  >
                                    {currentXp.toLocaleString('it-IT')}
                                  </strong>
                                  {projectedXp > currentXp && (
                                    <>
                                      {' → '}
                                      <strong
                                        className={
                                          showGoldLevelUp
                                            ? 'text-yellow-300 font-extrabold'
                                            : 'text-amber-400 font-bold'
                                        }
                                        suppressHydrationWarning
                                      >
                                        {projectedXp.toLocaleString('it-IT')}
                                      </strong>
                                    </>
                                  )}
                                </span>
                                <span className="shrink-0 text-[10px]" suppressHydrationWarning>
                                  {projectedProgress.isMaxLevel
                                    ? 'Liv. Max'
                                    : `Prossimo liv: ${projectedProgress.nextLevelXp.toLocaleString('it-IT')}`}
                                </span>
                              </div>
                              <div className="w-full h-2 bg-muted/60 rounded-full overflow-hidden relative">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    showGoldLevelUp
                                      ? 'bg-gradient-to-r from-amber-500 to-yellow-300'
                                      : 'bg-primary/60'
                                  }`}
                                  style={{ width: `${currentProgress.progressPercent}%` }}
                                />
                                {projectedXp > currentXp && (
                                  <div
                                    className={`absolute top-0 bottom-0 rounded-full transition-all duration-500 ${
                                      showGoldLevelUp
                                        ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-200'
                                        : 'bg-amber-400/85'
                                    }`}
                                    style={{
                                      left: `${isPreviewLevelUp ? 0 : currentProgress.progressPercent}%`,
                                      width: `${
                                        isPreviewLevelUp
                                          ? projectedProgress.progressPercent
                                          : Math.max(
                                              2,
                                              Math.min(
                                                100 - currentProgress.progressPercent,
                                                projectedProgress.progressPercent - currentProgress.progressPercent
                                              )
                                            )
                                      }%`,
                                    }}
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Tab: Thresholds & Difficulty Calculation */}
        {activeTab === 'thresholds' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-card/75 border border-border/80 space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Swords className="w-4 h-4 text-primary" />
                Soglie Difficoltà ({localPcs.length} PG)
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Valori ufficiali di riferimento per quantificare la difficoltà di uno scontro o di una sessione per il party attuale.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-center">
                  <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider block mb-1">
                    Facile
                  </span>
                  <span className="text-lg font-bold text-foreground" suppressHydrationWarning>
                    {partyThresholds.partyThresholds.easy.toLocaleString('it-IT')}
                  </span>
                  <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
                </div>
                <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-500/30 text-center">
                  <span className="text-[10px] text-primary font-bold uppercase tracking-wider block mb-1">
                    Medio
                  </span>
                  <span className="text-lg font-bold text-foreground" suppressHydrationWarning>
                    {partyThresholds.partyThresholds.medium.toLocaleString('it-IT')}
                  </span>
                  <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
                </div>
                <div className="p-3 rounded-lg bg-orange-950/20 border border-orange-500/30 text-center">
                  <span className="text-[10px] text-orange-400 font-bold uppercase tracking-wider block mb-1">
                    Difficile
                  </span>
                  <span className="text-lg font-bold text-foreground" suppressHydrationWarning>
                    {partyThresholds.partyThresholds.hard.toLocaleString('it-IT')}
                  </span>
                  <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
                </div>
                <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-500/30 text-center">
                  <span className="text-[10px] text-rose-400 font-bold uppercase tracking-wider block mb-1">
                    Mortale
                  </span>
                  <span className="text-lg font-bold text-foreground" suppressHydrationWarning>
                    {partyThresholds.partyThresholds.deadly.toLocaleString('it-IT')}
                  </span>
                  <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-muted/40 border border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">Budget Giornaliero Consigliato:</span>
                <span className="font-mono font-bold text-primary text-sm" suppressHydrationWarning>
                  {partyThresholds.partyThresholds.daily.toLocaleString('it-IT')} PX
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Tab: Non-Combat XP Guidelines & Quick Presets */}
        {activeTab === 'guidelines' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-card/75 border border-border/80 space-y-3">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Scroll className="w-4 h-4 text-primary" />
                Guida Rapida Traguardi (DMG)
              </h3>
              <p className="text-xs text-muted-foreground">
                Applica automaticamente PX base cliccando sui traguardi:
              </p>

              <div className="space-y-3 pt-2">
                {DND5E_NON_COMBAT_XP.map((guideline, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-card border border-border/70 hover:border-primary/40 transition-colors space-y-2.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className="text-[10px] border-primary/30 text-primary bg-primary/10 uppercase font-bold"
                      >
                        {guideline.category}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground/90 leading-relaxed">{guideline.label}</p>

                    <div className="grid grid-cols-3 gap-2" onClick={(e) => e.stopPropagation()}>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-[10px] sm:text-xs px-1 bg-muted/20 border-border hover:bg-primary/20 hover:text-primary transition-all whitespace-nowrap"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApplyPresetNonCombat(guideline.tier1, `${guideline.category} (Tier 1)`);
                        }}
                      >
                        Tier 1 (+{guideline.tier1})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-[10px] sm:text-xs px-1 bg-muted/20 border-border hover:bg-primary/20 hover:text-primary transition-all whitespace-nowrap"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApplyPresetNonCombat(guideline.tier2, `${guideline.category} (Tier 2)`);
                        }}
                      >
                        Tier 2 (+{guideline.tier2})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-[10px] sm:text-xs px-1 bg-muted/20 border-border hover:bg-primary/20 hover:text-primary transition-all whitespace-nowrap"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApplyPresetNonCombat(guideline.tier3, `${guideline.category} (Tier 3)`);
                        }}
                      >
                        Tier 3 (+{guideline.tier3})
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div
        className="flex-none flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 mt-3 border-t border-border/60"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs text-muted-foreground text-center sm:text-left">
          {hasXpInput ? (
            <>
              Totale da distribuire:{' '}
              <strong className="text-amber-400 font-bold" suppressHydrationWarning>
                {awards.reduce((sum, a) => sum + a.questBaseXp + a.bonusXp, 0).toLocaleString('it-IT')} PX
              </strong>{' '}
              su {awards.length} PG
            </>
          ) : (
            <span>Inserisci i PX in alto o seleziona un traguardo dalla guida.</span>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onClose && (
            <Button
              type="button"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="flex-1 sm:flex-none h-9 text-xs bg-card border-border text-muted-foreground hover:text-foreground"
            >
              {isModal ? 'Chiudi' : 'Torna alla Bacheca'}
            </Button>
          )}

          <Button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSaveAndAssign();
            }}
            disabled={isSaving || localPcs.length === 0 || !hasXpInput}
            className="flex-[2] sm:flex-none h-9 text-xs bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50"
          >
            {isSaving ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            Conferma Assegnazione
          </Button>
        </div>
      </div>
    </div>
  );
}
