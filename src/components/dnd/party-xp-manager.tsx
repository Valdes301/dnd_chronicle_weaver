'use client';

import React, { useState, useMemo } from 'react';
import { 
  PlayerCharacter, 
  PcXpAward 
} from '@/lib/types';
import { 
  DND5E_LEVEL_XP, 
  DND5E_ENCOUNTER_THRESHOLDS, 
  DND5E_NON_COMBAT_XP,
  getLevelFromXp, 
  getXpProgress,
  evaluateEncounterDifficulty
} from '@/lib/dnd5e-xp';
import { assignQuestXpToCharacters } from '@/lib/platform/client-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
  Trophy, 
  Award, 
  Sparkles, 
  TrendingUp, 
  ShieldAlert, 
  CheckCircle2, 
  User, 
  Plus, 
  Minus,
  RefreshCw,
  HelpCircle,
  Swords,
  Scroll,
  Flame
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
}

export function PartyXpManager({
  campaignId,
  playerCharacters,
  initialBaseXp = 0,
  initialReason = 'Completamento Quest',
  onPcsUpdated,
  onClose,
}: PartyXpManagerProps) {
  const { toast } = useToast();
  const [baseXpPerPc, setBaseXpPerPc] = useState<number>(initialBaseXp);
  const [customReason, setCustomReason] = useState<string>(initialReason);
  const [bonusMap, setBonusMap] = useState<Record<string, { bonus: number; reason: string }>>({});
  const [selectedPcIds, setSelectedPcIds] = useState<Set<string>>(new Set(playerCharacters.map(pc => pc.id)));
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'distribution' | 'thresholds' | 'guidelines'>('distribution');

  // Party levels
  const partyLevels = useMemo(() => {
    return playerCharacters.map(pc => {
      const xp = pc.experiencePoints ?? DND5E_LEVEL_XP[pc.level || 1] ?? 0;
      return getLevelFromXp(xp);
    });
  }, [playerCharacters]);

  // Difficulty thresholds for current party
  const partyThresholds = useMemo(() => {
    return evaluateEncounterDifficulty(partyLevels, baseXpPerPc * Math.max(1, playerCharacters.length));
  }, [partyLevels, baseXpPerPc, playerCharacters.length]);

  // Compute XP awards for each PC, filtered by selection
  const awards = useMemo<PcXpAward[]>(() => {
    return playerCharacters
      .filter(pc => selectedPcIds.has(pc.id))
      .map(pc => {
      const currentXp = pc.experiencePoints ?? DND5E_LEVEL_XP[pc.level || 1] ?? 0;
      const currentLevel = getLevelFromXp(currentXp);
      const pcBonus = bonusMap[pc.id]?.bonus || 0;
      const bonusReason = bonusMap[pc.id]?.reason || '';
      const totalNewXp = Math.max(0, currentXp + baseXpPerPc + pcBonus);
      const newLevel = getLevelFromXp(totalNewXp);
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
  }, [playerCharacters, baseXpPerPc, bonusMap, selectedPcIds]);

  const anyLevelUp = awards.some(a => a.leveledUp);

  const togglePcSelection = (pcId: string) => {
    setSelectedPcIds(prev => {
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
    setBonusMap(prev => ({
      ...prev,
      [pcId]: {
        bonus: isNaN(bonus) ? 0 : bonus,
        reason: prev[pcId]?.reason || '',
      },
    }));
  };

  const handleApplyPresetNonCombat = (xpAmount: number, label: string) => {
    setBaseXpPerPc(prev => prev + xpAmount);
    setCustomReason(prev => prev ? `${prev} + ${label}` : label);
    toast({ title: `Aggiunti +${xpAmount} PX base: ${label}` });
  };

  const handleSaveAndAssign = async () => {
    if (awards.length === 0) {
      toast({ variant: 'destructive', title: 'Errore', description: 'Nessun personaggio selezionato per l\'assegnazione.' });
      return;
    }
    setIsSaving(true);
    try {
      const res = await assignQuestXpToCharacters(campaignId, awards);
      if (res.success && res.data) {
        toast({ title: 'Successo', description: 'Punti Esperienza e Livelli assegnati ai personaggi selezionati!' });
        if (onPcsUpdated) {
          onPcsUpdated(res.data);
        }
        if (onClose) {
          onClose();
        }
      } else {
        toast({ variant: 'destructive', title: 'Errore', description: res.error || 'Errore durante l\'assegnazione dei PX.' });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore', description: e.message });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-card border border-border/70 rounded-xl p-4 sm:p-6 text-foreground shadow-2xl flex flex-col h-[90dvh] sm:h-[80vh] max-h-[90dvh] w-full" onClick={(e) => e.stopPropagation()}>
      {/* Header - Fixed Height */}
      <div className="flex-none flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-sm shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold font-headline text-foreground flex items-center gap-2">
              Assegnazione PX
              <Badge variant="outline" className="text-[10px] border-primary/30 text-primary bg-primary/10 font-mono">
                5e
              </Badge>
            </h2>
          </div>
        </div>
        
        {/* Tab Controls - Scrollable on mobile */}
        <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg border border-border/50 text-[10px] sm:text-xs overflow-x-auto no-scrollbar" onClick={(e) => e.stopPropagation()}>
          <button onClick={(e) => { e.stopPropagation(); setActiveTab('distribution'); }} className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${activeTab === 'distribution' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>Distribuzione</button>
          <button onClick={(e) => { e.stopPropagation(); setActiveTab('thresholds'); }} className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${activeTab === 'thresholds' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>Soglie Difficoltà</button>
          <button onClick={(e) => { e.stopPropagation(); setActiveTab('guidelines'); }} className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${activeTab === 'guidelines' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>Guida Premi</button>
        </div>
      </div>
      
      {/* Content - Scrollable */}
      <div className="flex-1 overflow-y-auto py-4 sm:py-6 space-y-6">
      
      {/* Global Quest Base XP Input */}
      {activeTab === 'distribution' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-background/40 p-4 rounded-xl border border-border/60" onClick={(e) => e.stopPropagation()}>
          <div>
            <Label className="text-xs font-semibold text-foreground/90 flex items-center gap-1.5 mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              PX Base Quest (per PG)
            </Label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 px-2 bg-muted/30 border-input hover:bg-muted/60 text-foreground"
                onClick={(e) => { e.stopPropagation(); setBaseXpPerPc(prev => Math.max(0, prev - 50)); }}
              >
                <Minus className="w-3.5 h-3.5" />
              </Button>
              <Input
                type="number"
                min="0"
                step="25"
                value={baseXpPerPc}
                onClick={(e) => e.stopPropagation()}
                onChange={e => setBaseXpPerPc(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="h-9 bg-background/60 border-input text-amber-400 font-bold text-center text-base"
              />
              <Button
                type="button"
                size="sm"
                className="h-9 px-2 bg-muted/30 border-input hover:bg-muted/60 text-foreground"
                onClick={(e) => { e.stopPropagation(); setBaseXpPerPc(prev => prev + 50); }}
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          <div className="md:col-span-2">
            <Label className="text-xs font-semibold text-foreground/90 flex items-center gap-1.5 mb-1.5">
              <Scroll className="w-3.5 h-3.5 text-primary" />
              Motivazione / Traguardo
            </Label>
            <Input
              type="text"
              placeholder="Es. Fine Capitolo 1"
              value={customReason}
              onClick={(e) => e.stopPropagation()}
              onChange={e => setCustomReason(e.target.value)}
              className="h-9 bg-background/60 border-input text-foreground text-sm"
            />
          </div>
        </div>
      )}

      {/* Main Tab: Distribution */}
      {activeTab === 'distribution' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground/90 flex items-center gap-2">
              <User className="w-4 h-4 text-primary" />
              Ripartizione per Personaggio ({playerCharacters.length} PG)
            </h3>
            {anyLevelUp && (
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 animate-pulse flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                Level Up!
              </Badge>
            )}
          </div>

          {playerCharacters.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground bg-muted/20 rounded-xl border border-dashed border-border/60">
              Nessun personaggio giocante trovato. Aggiungili nella sezione Personaggi per gestire i PX.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:gap-4">
              {playerCharacters.map(pc => {
                const award = awards.find(a => a.pcId === pc.id);
                const displayAward = award || { 
                    pcId: pc.id, 
                    pcName: pc.name, 
                    currentXp: pc.experiencePoints || 0,
                    currentLevel: getLevelFromXp(pc.experiencePoints || 0),
                    leveledUp: false,
                    totalNewXp: pc.experiencePoints || 0
                };
                const currentProgress = getXpProgress(displayAward.currentXp);
                const projectedProgress = displayAward.totalNewXp ? getXpProgress(displayAward.totalNewXp) : currentProgress;

                return (
                  <div
                    key={pc.id}
                    className={`p-3 sm:p-4 rounded-xl border transition-all ${
                      displayAward.leveledUp
                        ? 'bg-emerald-500/10 border-emerald-500/40 shadow-sm'
                        : 'bg-card/60 border-border/70 hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3">
                      <Checkbox
                        checked={selectedPcIds.has(pc.id)}
                        onCheckedChange={(checked) => {
                          togglePcSelection(pc.id);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 sm:mt-0"
                      />
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 flex-1 min-w-0">
                      {/* Character Info */}
                      <div className="flex items-start gap-3 min-w-0 sm:min-w-[220px]">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold shrink-0 text-sm">
                          {pc.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-foreground truncate block">{pc.name}</span>
                            <Badge variant="outline" className="hidden sm:inline-flex text-[10px] py-0 px-1.5 border-border/60 bg-muted/30 text-muted-foreground whitespace-nowrap">
                              {pc.race || 'Razza'} {pc.class || 'Classe'}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] sm:text-xs text-muted-foreground">
                            <span>Liv. <strong className="text-foreground">{displayAward.currentLevel}</strong></span>
                            {displayAward.leveledUp && (
                              <span className="text-emerald-400 font-bold flex items-center gap-1">
                                → Liv. {displayAward.newLevel}! 🎉
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Progress Bar and XP Stats (only if selected) */}
                      {selectedPcIds.has(pc.id) && (
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex justify-between text-[10px] sm:text-xs text-muted-foreground gap-2">
                            <span className="truncate">PX: <strong className="text-foreground">{displayAward.currentXp.toLocaleString()}</strong> → <strong className="text-primary font-semibold">{displayAward.totalNewXp?.toLocaleString() || displayAward.currentXp.toLocaleString()}</strong></span>
                            <span className="shrink-0">Next: <strong className="text-foreground">{projectedProgress.nextLevelXp.toLocaleString()}</strong></span>
                          </div>
                          <div className="w-full h-2 sm:h-2.5 bg-muted/60 rounded-full overflow-hidden relative">
                            <div className="h-full bg-muted-foreground/40 rounded-full transition-all duration-500" style={{ width: `${currentProgress.progressPercent}%` }} />
                            {displayAward.totalNewXp && displayAward.totalNewXp > displayAward.currentXp && (
                              <div className={`absolute top-0 bottom-0 ${displayAward.leveledUp ? 'bg-emerald-500' : 'bg-primary'} opacity-80 rounded-full transition-all duration-500`} style={{ left: `${displayAward.leveledUp ? 0 : currentProgress.progressPercent}%`, width: `${displayAward.leveledUp ? projectedProgress.progressPercent : Math.min(100 - currentProgress.progressPercent, (projectedProgress.progressPercent || 0) - (currentProgress.progressPercent || 0))}%` }} />
                            )}
                          </div>
                        </div>
                      )}

                      {/* Individual Bonus (only if selected) */}
                      {selectedPcIds.has(pc.id) && (
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <div className="flex items-center gap-1.5">
                            <Label className="text-[10px] sm:text-[11px] text-muted-foreground whitespace-nowrap">Bonus PX</Label>
                            <Input 
                              type="number" 
                              min="0" 
                              step="10" 
                              placeholder="+0" 
                              value={bonusMap[pc.id]?.bonus || ''} 
                              onClick={(e) => e.stopPropagation()}
                              onChange={e => handleBonusChange(pc.id, parseInt(e.target.value, 10) || 0)} 
                              className="w-16 sm:w-20 h-8 bg-background/50 border-input text-xs text-right text-primary font-semibold" 
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}


      {/* Tab: Thresholds & Difficulty Calculation */}
      {activeTab === 'thresholds' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-card/75 border border-border/80 space-y-4">
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Swords className="w-4 h-4 text-primary" />
              Soglie Difficoltà ({playerCharacters.length} PG)
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Valori ufficiali di riferimento per quantificare la difficoltà di uno scontro o di una sessione per il party attuale.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-center">
                <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider block mb-1">Facile</span>
                <span className="text-lg font-bold text-foreground">{partyThresholds.partyThresholds.easy.toLocaleString()}</span>
                <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
              </div>
              <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-500/30 text-center">
                <span className="text-[10px] text-primary font-bold uppercase tracking-wider block mb-1">Medio</span>
                <span className="text-lg font-bold text-foreground">{partyThresholds.partyThresholds.medium.toLocaleString()}</span>
                <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
              </div>
              <div className="p-3 rounded-lg bg-orange-950/20 border border-orange-500/30 text-center">
                <span className="text-[10px] text-orange-400 font-bold uppercase tracking-wider block mb-1">Difficile</span>
                <span className="text-lg font-bold text-foreground">{partyThresholds.partyThresholds.hard.toLocaleString()}</span>
                <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
              </div>
              <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-500/30 text-center">
                <span className="text-[10px] text-rose-400 font-bold uppercase tracking-wider block mb-1">Mortale</span>
                <span className="text-lg font-bold text-foreground">{partyThresholds.partyThresholds.deadly.toLocaleString()}</span>
                <span className="text-[10px] text-muted-foreground block mt-1">PX Totali</span>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-muted/40 border border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Budget Giornaliero Consigliato:</span>
              <span className="font-mono font-bold text-primary text-sm">{partyThresholds.partyThresholds.daily.toLocaleString()} PX</span>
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
                  className="p-3 sm:p-4 rounded-lg bg-card border border-border/70 hover:border-primary/40 transition-colors space-y-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="text-[10px] border-primary/30 text-primary bg-primary/10 uppercase font-bold">
                      {guideline.category}
                    </Badge>
                  </div>
                  <p className="text-[11px] sm:text-xs text-foreground/90 leading-relaxed">{guideline.label}</p>

                  <div className="grid grid-cols-3 gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-[9px] sm:text-[11px] px-1 bg-muted/20 border-border hover:bg-primary/20 hover:text-primary transition-all whitespace-nowrap"
                      onClick={(e) => { e.stopPropagation(); handleApplyPresetNonCombat(guideline.tier1, `${guideline.category} (Tier 1)`); }}
                    >
                      Tier 1 (+{guideline.tier1})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-[9px] sm:text-[11px] px-1 bg-muted/20 border-border hover:bg-primary/20 hover:text-primary transition-all whitespace-nowrap"
                      onClick={(e) => { e.stopPropagation(); handleApplyPresetNonCombat(guideline.tier2, `${guideline.category} (Tier 2)`); }}
                    >
                      Tier 2 (+{guideline.tier2})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-[9px] sm:text-[11px] px-1 bg-muted/20 border-border hover:bg-primary/20 hover:text-primary transition-all whitespace-nowrap"
                      onClick={(e) => { e.stopPropagation(); handleApplyPresetNonCombat(guideline.tier3, `${guideline.category} (Tier 3)`); }}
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

      {/* Action Bar - Fixed height at bottom */}
      <div className="flex-none flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-border/60" onClick={(e) => e.stopPropagation()}>
        <div className="text-[10px] sm:text-xs text-muted-foreground text-center sm:text-left">
          Totale Party: <strong className="text-primary font-bold">{(awards.reduce((sum, a) => sum + a.questBaseXp + a.bonusXp, 0)).toLocaleString()} PX</strong>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {onClose && (
            <Button
              type="button"
              variant="outline"
              onClick={(e) => { e.stopPropagation(); onClose(); }}
              className="flex-1 sm:flex-none h-10 text-xs bg-card border-border text-muted-foreground hover:text-foreground"
            >
              Annulla
            </Button>
          )}

          <Button
            type="button"
            onClick={(e) => { e.stopPropagation(); handleSaveAndAssign(); }}
            disabled={isSaving || playerCharacters.length === 0}
            className="flex-[2] sm:flex-none h-10 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-bold flex items-center gap-2 shadow-md"
          >
            {isSaving ? <RefreshCw className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
            Conferma Assegnazione
          </Button>
        </div>
      </div>
    </div>
  );
}
