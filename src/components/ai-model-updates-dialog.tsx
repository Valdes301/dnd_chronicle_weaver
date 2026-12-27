'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  EyeOff,
  Loader2,
  Radar,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import * as actions from '@/lib/platform/client-actions';
import { getIsLocked } from '@/lib/pin-storage';
import type { DiscoveredAiModel } from '@/lib/ai-model-discovery';

export const AI_MODELS_UPDATED_EVENT = 'dnd-ai-models-updated';

function formatTokenLimit(val?: number): string | null {
  if (!val || val <= 0) return null;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(val);
}

export interface AiModelUpdatesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  discoveredModels: DiscoveredAiModel[];
  selectedIds: string[];
  includePreview: boolean;
  includeDismissed: boolean;
  dismissedCount: number;
  hiddenPreviewCount: number;
  totalRemoteModels: number | null;
  isChecking: boolean;
  isIntegrating: boolean;
  isDismissing: boolean;
  error: string | null;
  onToggleIncludePreview: (checked: boolean) => void;
  onToggleIncludeDismissed: (checked: boolean) => void;
  onRecheck: () => void;
  onToggleSelect: (modelId: string) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onDismissSelected: () => void;
  onRestoreDismissed: () => void;
  onIntegrateSelected: () => void;
}

export function AiModelUpdatesDialog({
  open,
  onOpenChange,
  discoveredModels,
  selectedIds,
  includePreview,
  includeDismissed,
  dismissedCount,
  hiddenPreviewCount,
  totalRemoteModels,
  isChecking,
  isIntegrating,
  isDismissing,
  error,
  onToggleIncludePreview,
  onToggleIncludeDismissed,
  onRecheck,
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  onDismissSelected,
  onRestoreDismissed,
  onIntegrateSelected,
}: AiModelUpdatesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-card border-border/80">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-headline uppercase tracking-wider text-amber-300">
            <Radar className="h-5 w-5 text-amber-400" />
            Nuove Versioni AI Rilevate
          </DialogTitle>
          <DialogDescription className="text-xs">
            Seleziona quali nuovi modelli Google Gemini vuoi integrare nella tua lista{' '}
            <strong>Modelli AI</strong>. I modelli deprecati o solo audio/embedding vengono esclusi
            automaticamente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Opzioni filtro */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-background/50 border border-border/60">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Switch
                  id="switch-include-preview-models"
                  checked={includePreview}
                  disabled={isChecking}
                  onCheckedChange={onToggleIncludePreview}
                />
                <label
                  htmlFor="switch-include-preview-models"
                  className="text-xs text-foreground cursor-pointer select-none"
                >
                  Includi preview / sperimentali
                  {hiddenPreviewCount > 0 && !includePreview && (
                    <span className="text-muted-foreground ml-1">({hiddenPreviewCount})</span>
                  )}
                </label>
              </div>

              {dismissedCount > 0 && (
                <div className="flex items-center gap-2">
                  <Switch
                    id="switch-include-dismissed-models"
                    checked={includeDismissed}
                    disabled={isChecking}
                    onCheckedChange={onToggleIncludeDismissed}
                  />
                  <label
                    htmlFor="switch-include-dismissed-models"
                    className="text-xs text-foreground cursor-pointer select-none"
                  >
                    Mostra ignorati ({dismissedCount})
                  </label>
                </div>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRecheck}
              disabled={isChecking}
              className="h-7 px-2 text-xs gap-1"
            >
              <RefreshCw className={cn('h-3 w-3', isChecking && 'animate-spin')} />
              Ricontrolla
            </Button>
          </div>

          {isChecking ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
              <p className="text-xs">Interrogazione catalogo ufficiale Google Gemini in corso...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg border border-destructive/40 bg-destructive/10 text-xs flex items-start gap-2.5 text-destructive-foreground">
              <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">Impossibile completare la verifica</div>
                <div className="opacity-90">{error}</div>
              </div>
            </div>
          ) : discoveredModels.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-lg border border-emerald-500/30 bg-emerald-500/5 space-y-2">
              <CheckCircle2 className="h-7 w-7 text-emerald-400 mx-auto" />
              <div className="text-sm font-semibold text-foreground">
                Tutti i modelli compatibili sono già integrati
              </div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {totalRemoteModels !== null
                  ? `Controllati ${totalRemoteModels} modelli sul catalogo Gemini. `
                  : ''}
                {hiddenPreviewCount > 0 && !includePreview
                  ? `Attiva "Includi preview / sperimentali" per vedere anche ${hiddenPreviewCount} versioni in anteprima.`
                  : 'Non ci sono nuove versioni stabili da aggiungere al momento.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">
                  {selectedIds.length} di {discoveredModels.length} selezionati
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onSelectAll}
                    className="h-7 px-2 text-xs text-amber-300 hover:text-amber-200"
                  >
                    Seleziona tutti
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onDeselectAll}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Deseleziona
                  </Button>
                </div>
              </div>

              <div className="max-h-[46vh] overflow-y-auto pr-1 space-y-2">
                {discoveredModels.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  const inLim = formatTokenLimit(item.inputTokenLimit);
                  const outLim = formatTokenLimit(item.outputTokenLimit);
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onToggleSelect(item.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onToggleSelect(item.id);
                        }
                      }}
                      className={cn(
                        'p-3 rounded-lg border transition-all cursor-pointer flex items-start gap-3',
                        checked
                          ? 'border-amber-500/60 bg-amber-500/10'
                          : 'border-border/60 bg-background/40 hover:border-amber-500/30 hover:bg-background/70',
                        item.isDismissed && 'opacity-75'
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => onToggleSelect(item.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-0.5"
                        aria-label={`Seleziona ${item.displayName}`}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate">
                              {item.displayName}
                            </div>
                            <div className="font-mono text-[11px] text-primary/90 truncate">
                              {item.id}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 shrink-0">
                            <Badge
                              variant={item.badgeVariant}
                              className="text-[9px] px-1.5 py-0.5 h-auto"
                            >
                              {item.badge}
                            </Badge>
                            {item.isNewerThanCurrent && (
                              <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[9px] px-1.5 py-0.5 h-auto">
                                Più recente
                              </Badge>
                            )}
                            {item.isDismissed && (
                              <Badge
                                variant="outline"
                                className="text-[9px] px-1.5 py-0.5 h-auto text-muted-foreground"
                              >
                                Ignorato
                              </Badge>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                          {item.description}
                        </p>
                        {(inLim || outLim) && (
                          <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-muted-foreground/80">
                            {inLim && <span>Input: {inLim} token</span>}
                            {outLim && <span>Output: {outLim} token</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <DialogFooter className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-2">
            {dismissedCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRestoreDismissed}
                disabled={isDismissing || isChecking}
                className="h-9 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ripristina ignorati
              </Button>
            )}
            {discoveredModels.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onDismissSelected}
                disabled={selectedIds.length === 0 || isDismissing || isIntegrating}
                className="h-9 text-xs gap-1.5 border-border/80"
              >
                {isDismissing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                Ignora selezionati
              </Button>
            )}
          </div>

          <Button
            type="button"
            onClick={onIntegrateSelected}
            disabled={selectedIds.length === 0 || isIntegrating || isChecking}
            className="h-9 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-stone-950 gap-1.5"
          >
            {isIntegrating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Integra selezionati ({selectedIds.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function isMasterSessionReadyForAiCheck(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  if (localStorage.getItem('dnd_live_client_active') === 'true') return false;
  if (localStorage.getItem('dnd_master_is_player_mode') === 'true') return false;
  if (localStorage.getItem('dnd_role_onboarding_done') !== '1') return false;
  if (getIsLocked()) return false;
  return true;
}

export function StartupAiModelUpdateWatcher({ ready }: { ready: boolean }) {
  const [open, setOpen] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredAiModel[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [includePreview, setIncludePreview] = useState(false);
  const [includeDismissed, setIncludeDismissed] = useState(false);
  const [dismissedCount, setDismissedCount] = useState(0);
  const [hiddenPreviewCount, setHiddenPreviewCount] = useState(0);
  const [totalRemoteModels, setTotalRemoteModels] = useState<number | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isIntegrating, setIsIntegrating] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasRunStartupCheckRef = useRef(false);
  const isCheckingRef = useRef(false);
  const { toast } = useToast();

  const runCheck = useCallback(
    async (opts?: {
      silent?: boolean;
      openOnFind?: boolean;
      nextIncludePreview?: boolean;
      nextIncludeDismissed?: boolean;
    }) => {
      if (isCheckingRef.current) return;
      isCheckingRef.current = true;
      const usePreview = opts?.nextIncludePreview ?? includePreview;
      const useDismissed = opts?.nextIncludeDismissed ?? includeDismissed;
      setIsChecking(true);
      setError(null);

      try {
        const res = await actions.checkNewAiModelsAction({
          includePreview: usePreview,
          includeDismissed: useDismissed,
        });
        if (res && res.success && res.data) {
          const list: DiscoveredAiModel[] = Array.isArray(res.data.newModels)
            ? res.data.newModels
            : [];
          setDiscoveredModels(list);
          setDismissedCount(Number(res.data.dismissedCount || 0));
          setHiddenPreviewCount(Number(res.data.hiddenPreviewCount || 0));
          setTotalRemoteModels(
            typeof res.data.totalRemoteModels === 'number' ? res.data.totalRemoteModels : null
          );
          const freshIds = list.filter((m) => !m.isDismissed).map((m) => m.id);
          setSelectedIds(freshIds);

          if (freshIds.length > 0 && opts?.openOnFind) {
            setOpen(true);
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(AI_MODELS_UPDATED_EVENT));
          }
        } else if (!opts?.silent) {
          setError(res?.error || 'Impossibile controllare le nuove versioni AI.');
        }
      } catch (err: any) {
        if (!opts?.silent) {
          setError(err?.message || 'Errore di rete durante il controllo modelli AI.');
        }
      } finally {
        isCheckingRef.current = false;
        setIsChecking(false);
      }
    },
    [includeDismissed, includePreview]
  );

  const attemptStartupCheck = useCallback(async () => {
    if (hasRunStartupCheckRef.current) return;
    if (!ready) return;
    if (!isMasterSessionReadyForAiCheck()) return;

    hasRunStartupCheckRef.current = true;
    try {
      const stateRes = await actions.getAiModelsDiscoveryStateAction();
      if (!stateRes?.success || !stateRes.data) return;
      if (stateRes.data.autoCheckEnabled === false) return;
      setDismissedCount(Number(stateRes.data.dismissedCount || 0));

      // Esegue il controllo silenzioso una volta all'apertura dell'app e apre la schermata solo se trova nuovi modelli
      await runCheck({ silent: true, openOnFind: true });
    } catch {
      // Silenzioso all'avvio se la rete o la chiave API non sono ancora pronte
    }
  }, [ready, runCheck]);

  useEffect(() => {
    if (!ready || hasRunStartupCheckRef.current) return;

    const timer = setTimeout(() => {
      void attemptStartupCheck();
    }, 1500);

    const handleUnlock = (e: Event) => {
      const isLockedNow = Boolean((e as CustomEvent)?.detail?.isLocked);
      if (!isLockedNow) {
        setTimeout(() => void attemptStartupCheck(), 800);
      }
    };
    const handleOnboardingDone = () => {
      setTimeout(() => void attemptStartupCheck(), 1000);
    };

    window.addEventListener('dnd-lock-state-changed', handleUnlock);
    window.addEventListener('dnd-master-pin-onboarding-saved', handleOnboardingDone);
    window.addEventListener('dnd-role-onboarding-completed', handleOnboardingDone);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('dnd-lock-state-changed', handleUnlock);
      window.removeEventListener('dnd-master-pin-onboarding-saved', handleOnboardingDone);
      window.removeEventListener('dnd-role-onboarding-completed', handleOnboardingDone);
    };
  }, [ready, attemptStartupCheck]);

  const handleToggleSelect = (modelId: string) => {
    setSelectedIds((prev) =>
      prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId]
    );
  };

  const handleIntegrateSelected = async () => {
    const toIntegrate = discoveredModels.filter((m) => selectedIds.includes(m.id));
    if (toIntegrate.length === 0) return;

    setIsIntegrating(true);
    try {
      const res = await actions.integrateDiscoveredAiModelsAction(
        toIntegrate.map((m) => ({
          id: m.id,
          label: m.displayName,
          description: m.description,
          badge: m.badge,
          badgeVariant: m.badgeVariant,
          category: m.category,
        }))
      );
      if (res && res.success && res.data) {
        const addedIds: string[] = res.data.addedIds || [];
        const addedLower = new Set(addedIds.map((id) => id.toLowerCase()));
        if (typeof res.data.dismissedCount === 'number') {
          setDismissedCount(res.data.dismissedCount);
        }
        const remaining = discoveredModels.filter((m) => !addedLower.has(m.id.toLowerCase()));
        setDiscoveredModels(remaining);
        setSelectedIds((prev) => prev.filter((id) => !addedLower.has(id.toLowerCase())));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent(AI_MODELS_UPDATED_EVENT, {
              detail: { models: res.data.models, addedIds },
            })
          );
        }
        toast({
          title: `${addedIds.length} ${addedIds.length === 1 ? 'modello integrato' : 'modelli integrati'}!`,
          description: 'Puoi selezionarli e testarli in Sistema → IA & Chiavi API.',
        });
        if (remaining.length === 0) {
          setOpen(false);
        }
      } else {
        throw new Error(res?.error || 'Impossibile integrare i modelli selezionati.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Integrazione',
        description: err?.message || 'Impossibile integrare i modelli selezionati.',
      });
    } finally {
      setIsIntegrating(false);
    }
  };

  const handleDismissSelected = async () => {
    if (selectedIds.length === 0) return;
    setIsDismissing(true);
    try {
      const res = await actions.dismissDiscoveredAiModelsAction(selectedIds, 'dismiss');
      if (res && res.success && res.data) {
        const dismissedSet = new Set(selectedIds.map((id) => id.toLowerCase()));
        setDismissedCount(Number(res.data.dismissedCount ?? dismissedCount));
        if (includeDismissed) {
          setDiscoveredModels((prev) =>
            prev.map((m) => (dismissedSet.has(m.id.toLowerCase()) ? { ...m, isDismissed: true } : m))
          );
        } else {
          const remaining = discoveredModels.filter(
            (m) => !dismissedSet.has(m.id.toLowerCase())
          );
          setDiscoveredModels(remaining);
          if (remaining.length === 0) {
            setOpen(false);
          }
        }
        setSelectedIds([]);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(AI_MODELS_UPDATED_EVENT));
        }
        toast({
          title: 'Modelli ignorati',
          description: 'Non ti verranno più segnalati finché non li ripristini in Sistema.',
        });
      } else {
        throw new Error(res?.error || 'Impossibile ignorare i modelli selezionati.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore',
        description: err?.message || 'Impossibile aggiornare la lista ignorati.',
      });
    } finally {
      setIsDismissing(false);
    }
  };

  const handleRestoreDismissed = async () => {
    setIsDismissing(true);
    try {
      const res = await actions.dismissDiscoveredAiModelsAction([], 'restore_all');
      if (res && res.success) {
        setDismissedCount(0);
        setIncludeDismissed(false);
        await runCheck({ silent: false, openOnFind: false, nextIncludeDismissed: false });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(AI_MODELS_UPDATED_EVENT));
        }
      } else {
        throw new Error(res?.error || 'Impossibile ripristinare i modelli ignorati.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore',
        description: err?.message || 'Impossibile ripristinare i modelli ignorati.',
      });
    } finally {
      setIsDismissing(false);
    }
  };

  if (!open) return null;

  return (
    <AiModelUpdatesDialog
      open={open}
      onOpenChange={setOpen}
      discoveredModels={discoveredModels}
      selectedIds={selectedIds}
      includePreview={includePreview}
      includeDismissed={includeDismissed}
      dismissedCount={dismissedCount}
      hiddenPreviewCount={hiddenPreviewCount}
      totalRemoteModels={totalRemoteModels}
      isChecking={isChecking}
      isIntegrating={isIntegrating}
      isDismissing={isDismissing}
      error={error}
      onToggleIncludePreview={(checked) => {
        setIncludePreview(checked);
        void runCheck({ silent: false, openOnFind: false, nextIncludePreview: checked });
      }}
      onToggleIncludeDismissed={(checked) => {
        setIncludeDismissed(checked);
        void runCheck({ silent: false, openOnFind: false, nextIncludeDismissed: checked });
      }}
      onRecheck={() => void runCheck({ silent: false, openOnFind: false })}
      onToggleSelect={handleToggleSelect}
      onSelectAll={() => setSelectedIds(discoveredModels.map((m) => m.id))}
      onDeselectAll={() => setSelectedIds([])}
      onDismissSelected={() => void handleDismissSelected()}
      onRestoreDismissed={() => void handleRestoreDismissed()}
      onIntegrateSelected={() => void handleIntegrateSelected()}
    />
  );
}
