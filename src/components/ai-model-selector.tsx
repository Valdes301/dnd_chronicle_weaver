'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { 
  Bot, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Loader2, 
  Zap, 
  Server, 
  Check, 
  Clock, 
  Send,
  Trash2,
  Plus,
  Sliders,
  GripVertical,
  ArrowUpDown,
  Radar,
  EyeOff,
  Download
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import * as actions from '@/lib/platform/client-actions';
import type { DiscoveredAiModel } from '@/lib/ai-model-discovery';
import { AI_MODELS_UPDATED_EVENT, AiModelUpdatesDialog } from '@/components/ai-model-updates-dialog';


interface PresetModel {
  id: string;
  label?: string;
  name?: string;
  category?: 'recommended' | 'current' | 'pointer' | 'legacy' | 'custom' | string;
  description: string;
  badge?: string;
  badgeVariant?: 'default' | 'secondary' | 'outline' | 'destructive';
}

const DEFAULT_MODELS: PresetModel[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    category: 'recommended',
    description: 'Modello principale Gemini 4 ad alte prestazioni (supporta Free Tier e Paid Tier).',
    badge: '4 Hydrogen',
    badgeVariant: 'secondary'
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    category: 'current',
    description: 'Modello serie 3.8 ad alte prestazioni.',
    badge: '3.8 Flash',
    badgeVariant: 'secondary'
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    category: 'current',
    description: 'Modello Flash 3.6 bilanciato e veloce.',
    badge: '3.6 Flash',
    badgeVariant: 'secondary'
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    category: 'current',
    description: 'Versione ultra-veloce a bassa latenza.',
    badge: '3.5 Lite',
    badgeVariant: 'outline'
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    category: 'current',
    description: 'Modello Flash 3.1 ottimizzato per efficienza e bassa latenza.',
    badge: '3.1 Lite',
    badgeVariant: 'outline'
  },
  {
    id: 'gemini-3-flash-preview',
    label: 'Gemini 3 Flash Preview',
    category: 'pointer',
    description: 'Anteprima tecnologica del modello di generazione 3.',
    badge: '3 Preview',
    badgeVariant: 'secondary'
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    category: 'legacy',
    description: 'Modello stabile e affidabile per generazione generale e supporto DM.',
    badge: '2.5 Flash',
    badgeVariant: 'outline'
  }
];

export function AiModelSelector() {
  const [models, setModels] = useState<PresetModel[]>(DEFAULT_MODELS);
  const [activeModel, setActiveModel] = useState<string>('gemini-3.8-flash');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-3.8-flash');
  const [customModelInput, setCustomModelInput] = useState<string>('');
  const [source, setSource] = useState<string>('default');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [deletingModelId, setDeletingModelId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    success?: boolean;
    message?: string;
    error?: string;
    latencyMs?: number;
    testedModel?: string;
  } | null>(null);

  const { toast } = useToast();

  const [sectionModels, setSectionModels] = useState<Record<string, string>>({
    STORY: 'gemini-3.8-flash',
    WORLD: 'gemini-3.8-flash',
    SHOPS: 'gemini-3.8-flash',
    IMPORT: 'gemini-3.8-flash',
    EXTRACTION: 'gemini-3.8-flash',
  });
  const [isSavingSections, setIsSavingSections] = useState<boolean>(false);
  const [draggingModelId, setDraggingModelId] = useState<string | null>(null);
  const [dragOverModelId, setDragOverModelId] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState<boolean>(false);
  const modelsRef = useRef<PresetModel[]>(models);

  // Stato rilevamento nuove versioni AI
  const [autoCheckEnabled, setAutoCheckEnabled] = useState<boolean>(true);
  const [isTogglingAutoCheck, setIsTogglingAutoCheck] = useState<boolean>(false);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState<boolean>(false);
  const [isIntegratingModels, setIsIntegratingModels] = useState<boolean>(false);
  const [isDismissingModels, setIsDismissingModels] = useState<boolean>(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [dismissedCount, setDismissedCount] = useState<number>(0);
  const [hiddenPreviewCount, setHiddenPreviewCount] = useState<number>(0);
  const [totalRemoteModels, setTotalRemoteModels] = useState<number | null>(null);
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredAiModel[]>([]);
  const [selectedDiscoveredIds, setSelectedDiscoveredIds] = useState<string[]>([]);
  const [includePreview, setIncludePreview] = useState<boolean>(false);
  const [includeDismissed, setIncludeDismissed] = useState<boolean>(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);
  const [isDiscoveryDialogOpen, setIsDiscoveryDialogOpen] = useState<boolean>(false);
  const [hasCheckedThisSession, setHasCheckedThisSession] = useState<boolean>(false);

  useEffect(() => {
    modelsRef.current = models;
  }, [models]);

  const loadConfig = async () => {
    setIsLoading(true);
    try {
      const [configRes, sectionRes] = await Promise.all([
        actions.getAiModelConfigAction(),
        actions.getSectionAiModelsConfigAction()
      ]);
      if (configRes && configRes.success && configRes.data) {
        const currentActive = configRes.data.activeModel || 'gemini-3.8-flash';
        setActiveModel(currentActive);
        setSelectedModel(currentActive);
        setSource(configRes.data.source || 'default');
        
        const rawModels: PresetModel[] = configRes.data.models || DEFAULT_MODELS;
        const normalizedModels = rawModels
          .filter((p) => p && p.id && !p.id.includes('2.0') && !p.id.includes('1.5') && !p.id.includes('1.0'))
          .map((p) => ({
            ...p,
            label: p.label || p.name || p.id,
          }));
        const finalModels = normalizedModels.length > 0 ? normalizedModels : DEFAULT_MODELS;
        setModels(finalModels);
        
        const isKnown = finalModels.some((p) => p.id === currentActive);
        if (!isKnown) {
          setCustomModelInput(currentActive);
        } else {
          setCustomModelInput('');
        }
      }
      if (sectionRes && sectionRes.success && sectionRes.data?.sectionModels) {
        setSectionModels(sectionRes.data.sectionModels);
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Caricamento Modello',
        description: err?.message || 'Impossibile recuperare la configurazione del modello IA.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSectionModelChange = (serviceKey: string, modelId: string) => {
    setSectionModels(prev => ({ ...prev, [serviceKey]: modelId }));
  };

  const handleSaveSectionModels = async () => {
    setIsSavingSections(true);
    try {
      const res = await actions.saveSectionAiModelsConfigAction(sectionModels);
      if (res && res.success && res.data) {
        if (res.data.sectionModels) {
          setSectionModels(res.data.sectionModels);
        }
        toast({
          title: 'Configurazione Sezioni Salvata!',
          description: 'I modelli per ciascuna sezione dell\'app sono stati aggiornati.',
        });
      } else {
        throw new Error(res?.error || 'Errore durante il salvataggio.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Salvataggio',
        description: err?.message || 'Impossibile salvare i modelli per sezione.',
      });
    } finally {
      setIsSavingSections(false);
    }
  };

  const formatLastCheckedIt = (iso?: string | null) => {
    if (!iso) return 'Mai controllato';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Data non disponibile';
    return d.toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const runModelDiscovery = async (opts?: {
    silent?: boolean;
    openDialogOnFind?: boolean;
    openDialogAlways?: boolean;
    nextIncludePreview?: boolean;
    nextIncludeDismissed?: boolean;
  }) => {
    const usePreview = opts?.nextIncludePreview ?? includePreview;
    const useDismissed = opts?.nextIncludeDismissed ?? includeDismissed;
    setIsCheckingUpdates(true);
    setDiscoveryError(null);
    if (opts?.openDialogAlways) {
      setIsDiscoveryDialogOpen(true);
    }

    try {
      const res = await actions.checkNewAiModelsAction({
        includePreview: usePreview,
        includeDismissed: useDismissed,
      });
      if (res && res.success && res.data) {
        const list: DiscoveredAiModel[] = Array.isArray(res.data.newModels) ? res.data.newModels : [];
        setDiscoveredModels(list);
        setDismissedCount(Number(res.data.dismissedCount || 0));
        setHiddenPreviewCount(Number(res.data.hiddenPreviewCount || 0));
        setTotalRemoteModels(
          typeof res.data.totalRemoteModels === 'number' ? res.data.totalRemoteModels : null
        );
        if (res.data.checkedAt) setLastCheckedAt(res.data.checkedAt);
        setHasCheckedThisSession(true);

        const defaultSelectable = list
          .filter((m) => !m.isDismissed)
          .map((m) => m.id);
        setSelectedDiscoveredIds(defaultSelectable);

        const freshCount = defaultSelectable.length;
        if (freshCount > 0 && opts?.openDialogOnFind) {
          setIsDiscoveryDialogOpen(true);
        }

        if (!opts?.silent) {
          if (freshCount > 0) {
            toast({
              title: `${freshCount} ${freshCount === 1 ? 'nuovo modello AI rilevato' : 'nuovi modelli AI rilevati'}!`,
              description: 'Scegli quali versioni integrare nella tua lista.',
            });
          } else {
            toast({
              title: 'Lista Modelli Aggiornata',
              description: 'Nessuna nuova versione Gemini mancante rispetto alla tua lista attuale.',
            });
          }
        } else if (freshCount > 0) {
          toast({
            title: 'Nuove versioni AI disponibili',
            description: `Rilevati ${freshCount} nuovi modelli Gemini. Scegli quali integrare.`,
          });
        }
      } else {
        const msg = res?.error || 'Impossibile controllare le nuove versioni AI.';
        setDiscoveryError(msg);
        if (!opts?.silent) {
          toast({
            variant: 'destructive',
            title: 'Verifica Modelli Fallita',
            description: msg,
          });
        }
      }
    } catch (err: any) {
      const msg = err?.message || 'Errore di rete durante il controllo modelli AI.';
      setDiscoveryError(msg);
      if (!opts?.silent) {
        toast({
          variant: 'destructive',
          title: 'Verifica Modelli Fallita',
          description: msg,
        });
      }
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  const handleToggleAutoCheck = async (checked: boolean) => {
    setAutoCheckEnabled(checked);
    setIsTogglingAutoCheck(true);
    try {
      const res = await actions.setAiModelsAutoCheckAction(checked);
      if (!res?.success) {
        setAutoCheckEnabled(!checked);
        throw new Error(res?.error || 'Impossibile salvare la preferenza.');
      }
      toast({
        title: checked ? 'Controllo Automatico Attivato' : 'Controllo Automatico Disattivato',
        description: checked
          ? 'All\'apertura dell\'app, dopo il caricamento, verrà verificata la presenza di nuovi modelli Gemini.'
          : 'Potrai comunque controllare i nuovi modelli manualmente in qualsiasi momento.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Preferenza',
        description: err?.message || 'Impossibile aggiornare il controllo automatico.',
      });
    } finally {
      setIsTogglingAutoCheck(false);
    }
  };

  const toggleDiscoveredSelection = (modelId: string) => {
    setSelectedDiscoveredIds((prev) =>
      prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId]
    );
  };

  const handleSelectAllDiscovered = () => {
    setSelectedDiscoveredIds(discoveredModels.map((m) => m.id));
  };

  const handleDeselectAllDiscovered = () => {
    setSelectedDiscoveredIds([]);
  };

  const handleIntegrateSelectedModels = async () => {
    const toIntegrate = discoveredModels.filter((m) => selectedDiscoveredIds.includes(m.id));
    if (toIntegrate.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Nessun modello selezionato',
        description: 'Seleziona almeno una versione AI da integrare.',
      });
      return;
    }

    setIsIntegratingModels(true);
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
        if (Array.isArray(res.data.models)) {
          setModels(res.data.models);
        }
        if (typeof res.data.dismissedCount === 'number') {
          setDismissedCount(res.data.dismissedCount);
        }
        const addedLower = new Set(addedIds.map((id) => id.toLowerCase()));
        setDiscoveredModels((prev) => prev.filter((m) => !addedLower.has(m.id.toLowerCase())));
        setSelectedDiscoveredIds((prev) => prev.filter((id) => !addedLower.has(id.toLowerCase())));
        if (addedIds[0]) {
          setSelectedModel(addedIds[0]);
        }
        toast({
          title: `${addedIds.length} ${addedIds.length === 1 ? 'modello integrato' : 'modelli integrati'}!`,
          description: `Aggiunti alla lista Modelli AI. Puoi testarli e attivarli quando vuoi.`,
        });
        const remaining = discoveredModels.filter((m) => !addedLower.has(m.id.toLowerCase()));
        if (remaining.length === 0) {
          setIsDiscoveryDialogOpen(false);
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
      setIsIntegratingModels(false);
    }
  };

  const handleDismissSelectedModels = async () => {
    if (selectedDiscoveredIds.length === 0) return;
    setIsDismissingModels(true);
    try {
      const res = await actions.dismissDiscoveredAiModelsAction(selectedDiscoveredIds, 'dismiss');
      if (res && res.success && res.data) {
        const dismissedSet = new Set(selectedDiscoveredIds.map((id) => id.toLowerCase()));
        setDismissedCount(Number(res.data.dismissedCount ?? dismissedCount));
        if (includeDismissed) {
          setDiscoveredModels((prev) =>
            prev.map((m) => (dismissedSet.has(m.id.toLowerCase()) ? { ...m, isDismissed: true } : m))
          );
        } else {
          setDiscoveredModels((prev) => prev.filter((m) => !dismissedSet.has(m.id.toLowerCase())));
        }
        setSelectedDiscoveredIds([]);
        toast({
          title: 'Modelli ignorati',
          description: 'Non ti verranno più segnalati nei prossimi controlli finché non li ripristini.',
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
      setIsDismissingModels(false);
    }
  };

  const handleRestoreDismissedModels = async () => {
    setIsDismissingModels(true);
    try {
      const res = await actions.dismissDiscoveredAiModelsAction([], 'restore_all');
      if (res && res.success) {
        setDismissedCount(0);
        toast({
          title: 'Ignorati ripristinati',
          description: 'Ricontrollo dei modelli disponibili in corso...',
        });
        await runModelDiscovery({
          silent: true,
          openDialogAlways: true,
          nextIncludeDismissed: false,
        });
        setIncludeDismissed(false);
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
      setIsDismissingModels(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadConfig();
    const syncDiscoveryState = () => {
      actions.getAiModelsDiscoveryStateAction().then((res) => {
        if (cancelled || !res?.success || !res.data) return;
        setAutoCheckEnabled(res.data.autoCheckEnabled !== false);
        setLastCheckedAt(res.data.lastCheckedAt || null);
        setDismissedCount(Number(res.data.dismissedCount || 0));
      }).catch(() => {});
    };
    syncDiscoveryState();

    const handleModelsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (Array.isArray(detail?.models)) {
        setModels(detail.models);
      } else {
        void loadConfig();
      }
      syncDiscoveryState();
    };
    window.addEventListener(AI_MODELS_UPDATED_EVENT, handleModelsUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener(AI_MODELS_UPDATED_EVENT, handleModelsUpdated);
    };
  }, []);

  const handleSelectPreset = (modelId: string) => {
    setSelectedModel(modelId);
    setCustomModelInput('');
    setTestResult(null);
  };

  const handleCustomInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCustomModelInput(val);
    if (val.trim()) {
      setSelectedModel(val.trim());
    } else {
      setSelectedModel(activeModel);
    }
    setTestResult(null);
  };

  const handleAddCustomModel = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const rawInput = customModelInput.trim();
    if (!rawInput) {
      toast({
        variant: 'destructive',
        title: 'Nome mancante',
        description: 'Digita il nome o identificativo del modello prima di aggiungerlo.',
      });
      return;
    }

    setIsAdding(true);
    try {
      const res = await actions.addCustomAiModelAction(rawInput);
      if (res && res.success && res.data) {
        setModels(res.data.models);
        setSelectedModel(res.data.model.id);
        setCustomModelInput('');
        toast({
          title: res.data.alreadyExisted ? 'Modello già presente' : 'Modello Aggiunto a Modelli AI',
          description: `Il modello "${res.data.model.id}" è ora selezionabile nella lista.`,
        });
      } else {
        throw new Error(res?.error || 'Impossibile aggiungere il modello.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Aggiunta Modello',
        description: err?.message || 'Si è verificato un errore.',
      });
    } finally {
      setIsAdding(false);
    }
  };

  const handleDeleteModel = async (modelId: string, label: string) => {
    setDeletingModelId(modelId);
    try {
      const res = await actions.deleteAiModelAction(modelId);
      if (res && res.success && res.data) {
        setModels(res.data.models);
        if (res.data.activeModel) {
          setActiveModel(res.data.activeModel);
        }
        if (res.data.sectionModels) {
          setSectionModels(res.data.sectionModels);
        }
        if (selectedModel === modelId) {
          setSelectedModel(res.data.activeModel || res.data.models[0]?.id || 'gemini-4-hydrogen');
        }
        toast({
          title: 'Modello Rimosso',
          description: `Il modello "${label}" è stato eliminato dalla lista.`,
        });
      } else {
        throw new Error(res?.error || 'Impossibile eliminare il modello.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Eliminazione',
        description: err?.message || 'Non è stato possibile eliminare il modello.',
      });
    } finally {
      setDeletingModelId(null);
    }
  };

  const persistModelsOrder = async (nextModels: PresetModel[], successMessage?: string) => {
    const previousModels = modelsRef.current;
    setModels(nextModels);
    setIsReordering(true);
    try {
      const res = await actions.reorderModelsAction(nextModels.map((m) => m.id));
      if (res && res.success && res.data?.models) {
        setModels(res.data.models);
        if (successMessage) {
          toast({
            title: successMessage,
            description: 'Il nuovo ordine dei modelli è stato salvato.',
          });
        }
      } else {
        throw new Error(res?.error || 'Impossibile salvare il nuovo ordine dei modelli.');
      }
    } catch (err: any) {
      setModels(previousModels);
      toast({
        variant: 'destructive',
        title: 'Errore Riordino',
        description: err?.message || 'Impossibile salvare il nuovo ordine dei modelli.',
      });
    } finally {
      setIsReordering(false);
    }
  };

  const moveModelCard = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const current = [...modelsRef.current];
    const fromIndex = current.findIndex((m) => m.id === sourceId);
    const toIndex = current.findIndex((m) => m.id === targetId);
    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

    const [moved] = current.splice(fromIndex, 1);
    current.splice(toIndex, 0, moved);
    persistModelsOrder(current);
  };

  const getVersionRank = (modelId: string) => {
    const lower = modelId.toLowerCase();
    const versionMatch = lower.match(/(\d+)(?:\.(\d+))?/);
    const major = versionMatch ? parseInt(versionMatch[1], 10) : 0;
    const minor = versionMatch && versionMatch[2] ? parseInt(versionMatch[2], 10) : 0;

    let tier = 2;
    if (lower.includes('hydrogen') || lower.includes('ultra') || lower.includes('pro')) tier = 4;
    else if (lower.includes('flash') && !lower.includes('lite') && !lower.includes('preview')) tier = 3;
    else if (lower.includes('lite')) tier = 1;
    else if (lower.includes('preview')) tier = 0;

    return { major, minor, tier };
  };

  const handleSortByVersion = () => {
    const sorted = [...models].sort((a, b) => {
      const ra = getVersionRank(a.id);
      const rb = getVersionRank(b.id);
      if (rb.major !== ra.major) return rb.major - ra.major;
      if (rb.minor !== ra.minor) return rb.minor - ra.minor;
      if (rb.tier !== ra.tier) return rb.tier - ra.tier;
      return a.id.localeCompare(b.id);
    });
    persistModelsOrder(sorted, 'Modelli Ordinati per Versione');
  };

  const handleGripPointerDown = (e: React.PointerEvent, sourceId: string) => {
    if (e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();
    let currentOverId: string | null = sourceId;
    setDraggingModelId(sourceId);
    setDragOverModelId(sourceId);

    const handlePointerMove = (moveEv: PointerEvent) => {
      const el = document.elementFromPoint(moveEv.clientX, moveEv.clientY);
      const cardEl = el?.closest('[data-model-id]') as HTMLElement | null;
      const hitId = cardEl?.getAttribute('data-model-id') || null;
      if (hitId && hitId !== currentOverId) {
        currentOverId = hitId;
        setDragOverModelId(hitId);
      }
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      setDraggingModelId(null);
      setDragOverModelId(null);
      if (currentOverId && currentOverId !== sourceId) {
        moveModelCard(sourceId, currentOverId);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  const handleResetModelsList = async () => {
    setIsLoading(true);
    try {
      const res = await actions.resetAiModelsListAction();
      if (res && res.success && res.data?.models) {
        setModels(res.data.models);
        toast({
          title: 'Lista Modelli Ripristinata',
          description: 'Tutti i modelli predefiniti (Gemini 4, serie 3 e 2.5) sono stati caricati.',
        });
      } else {
        throw new Error(res?.error || 'Impossibile ripristinare la lista dei modelli.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Ripristino',
        description: err?.message || 'Impossibile ripristinare la lista dei modelli.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestModel = async () => {
    const modelToTest = selectedModel.trim();
    if (!modelToTest) {
      toast({
        variant: 'destructive',
        title: 'Modello non valido',
        description: 'Inserisci o seleziona un identificativo di modello da testare.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await actions.testAiModelAction(modelToTest);
      if (res && res.success && res.data) {
        setTestResult({
          success: true,
          message: res.data.message || 'Risposta ricevuta con successo!',
          latencyMs: res.data.latencyMs,
          testedModel: modelToTest,
        });
        toast({
          title: 'Test Modello Riuscito!',
          description: `Il modello ${modelToTest} ha risposto in ${res.data.latencyMs || 0}ms.`,
        });
      } else {
        const errMsg = res?.error || 'Nessuna risposta dal modello.';
        setTestResult({
          success: false,
          error: errMsg,
          latencyMs: res?.data?.latencyMs,
          testedModel: modelToTest,
        });
        toast({
          variant: 'destructive',
          title: 'Test Fallito',
          description: errMsg,
        });
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Errore di rete o connessione.';
      setTestResult({
        success: false,
        error: errMsg,
        testedModel: modelToTest,
      });
      toast({
        variant: 'destructive',
        title: 'Test Fallito',
        description: errMsg,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveModel = async () => {
    const modelToSave = selectedModel.trim();
    if (!modelToSave) {
      toast({
        variant: 'destructive',
        title: 'Nome mancante',
        description: 'Specifica un modello valido prima di salvare.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await actions.saveAiModelConfigAction(modelToSave);
      if (res && res.success && res.data) {
        const nextActive = res.data.activeModel;
        setActiveModel(nextActive);
        setSelectedModel(nextActive);
        setSource('database');
        if (res.data.models) {
          setModels(res.data.models);
        }
        if (res.data.sectionModels) {
          setSectionModels(res.data.sectionModels);
        } else {
          setSectionModels({
            STORY: nextActive,
            WORLD: nextActive,
            SHOPS: nextActive,
            IMPORT: nextActive,
            EXTRACTION: nextActive,
          });
        }
        setCustomModelInput('');
        toast({
          title: 'Modello IA Aggiornato!',
          description: `Ora il motore attivo e tutte le 5 sezioni usano ${nextActive}.`,
        });
      } else {
        throw new Error(res?.error || 'Impossibile salvare il modello.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Salvataggio',
        description: err?.message || 'Non è stato possibile salvare la configurazione.',
      });
    } finally {
      setIsSaving(false);
    }
  };


  return (
    <div className="space-y-6">
      {/* Box di Stato Attuale */}
      <Card className="border-border/80 bg-card/75 backdrop-blur-md overflow-hidden relative shadow-md">
        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <CardHeader className="pb-3 border-b border-border/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-primary" />
                <CardTitle className="text-base font-headline uppercase tracking-wider text-foreground">
                  Motore IA Attivo
                </CardTitle>
                <Badge variant="outline" className="text-[10px] font-mono border-primary/40 text-primary bg-primary/10">
                  {source === 'database' ? 'Persistito (DB)' : source === 'env' ? 'Da ENV' : 'Standard (Fabbrica)'}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Modello impiegato per narrazione, NPC, combattimenti, negozi, lore enciclopedica e analisi cronache.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Button 
                id="btn-refresh-model-config"
                variant="outline" 
                size="sm" 
                onClick={loadConfig} 
                disabled={isLoading}
                className="h-8 gap-1.5 text-xs border-border hover:bg-muted text-foreground"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
                Ricarica
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-card/90 border border-border/80">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-md bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                <Zap className="h-4 w-4 text-primary" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Modello In Uso</div>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="text-sm sm:text-base font-mono font-bold text-primary break-all">
                    {activeModel}
                  </span>
                  {activeModel.includes('2.5') && (
                    <Badge variant="secondary" className="text-[10px] px-2 py-0.5 h-auto whitespace-nowrap shrink-0">
                      Stabile 2.5
                    </Badge>
                  )}
                  {activeModel.includes('3.8') && (
                    <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] px-2 py-0.5 h-auto whitespace-nowrap shrink-0 font-sans shadow-sm font-medium">
                      Nuova Generazione
                    </Badge>
                  )}
                  {activeModel.includes('gemini-4') && (
                    <Badge className="bg-amber-600 hover:bg-amber-600 text-white text-[10px] px-2 py-0.5 h-auto whitespace-nowrap shrink-0 font-sans shadow-sm font-medium">
                      Gemini 4 Custom
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="text-left sm:text-right text-[11px] text-muted-foreground shrink-0">
              Fallback automatico integrato contro errori 503
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Rilevamento Nuove Versioni AI */}
      <Card className="border-amber-500/30 bg-card/75 backdrop-blur-md shadow-md">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-9 w-9 rounded-md bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Radar className={cn("h-4 w-4 text-amber-400", isCheckingUpdates && "animate-pulse")} />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-headline uppercase tracking-wider text-foreground">
                    Rilevamento Nuove Versioni AI
                  </h3>
                  {discoveredModels.filter((m) => !m.isDismissed).length > 0 && (
                    <Badge className="bg-amber-600 hover:bg-amber-600 text-white text-[10px] px-2 py-0.5 h-auto">
                      {discoveredModels.filter((m) => !m.isDismissed).length} nuovi disponibili
                    </Badge>
                  )}
                  {hasCheckedThisSession && discoveredModels.filter((m) => !m.isDismissed).length === 0 && !discoveryError && (
                    <Badge variant="outline" className="border-emerald-500/40 text-emerald-300 bg-emerald-500/10 text-[10px] px-2 py-0.5 h-auto">
                      Aggiornato
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground leading-snug">
                  Interroga l&apos;API ufficiale Gemini per individuare nuovi modelli compatibili non ancora in lista e farti scegliere quali integrare.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground/80 pt-0.5">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Ultimo controllo: {formatLastCheckedIt(lastCheckedAt)}
                  </span>
                  {dismissedCount > 0 && (
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <EyeOff className="h-3 w-3" />
                      {dismissedCount} {dismissedCount === 1 ? 'modello ignorato' : 'modelli ignorati'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-background/50 border border-border/60">
                <Switch
                  id="switch-auto-check-ai-models"
                  checked={autoCheckEnabled}
                  onCheckedChange={handleToggleAutoCheck}
                  disabled={isTogglingAutoCheck}
                />
                <label
                  htmlFor="switch-auto-check-ai-models"
                  className="text-[11px] text-foreground cursor-pointer select-none whitespace-nowrap"
                >
                  Auto-verifica all&apos;avvio
                </label>
              </div>
              <Button
                id="btn-check-new-ai-models"
                type="button"
                variant="outline"
                size="sm"
                onClick={() => runModelDiscovery({ openDialogAlways: true })}
                disabled={isCheckingUpdates}
                className="h-9 gap-1.5 text-xs font-semibold border-amber-500/40 text-amber-200 hover:bg-amber-500/15 hover:text-amber-100"
              >
                {isCheckingUpdates ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Radar className="h-3.5 w-3.5" />
                )}
                Rileva Nuovi Modelli
              </Button>
            </div>
          </div>

          {discoveredModels.filter((m) => !m.isDismissed).length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg border border-amber-500/40 bg-amber-500/10">
              <div className="text-xs text-amber-100">
                Trovati <strong>{discoveredModels.filter((m) => !m.isDismissed).length}</strong> nuovi modelli Gemini non ancora presenti nella tua lista.
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setIsDiscoveryDialogOpen(true)}
                className="h-8 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-stone-950 gap-1.5 shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Scegli Quali Integrare
              </Button>
            </div>
          )}

          {discoveryError && !isDiscoveryDialogOpen && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-xs text-destructive-foreground">
              <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <span>{discoveryError}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selezione Modelli AI */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-headline text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <Server className="h-4 w-4 text-primary" /> Modelli AI
            </h3>
            <span className="text-[11px] text-muted-foreground/80">
              (trascina le box per riordinare)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted-foreground">
              {models.length} {models.length === 1 ? 'modello disponibile' : 'modelli disponibili'}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSortByVersion}
              disabled={isLoading || isReordering || models.length <= 1}
              className="h-7 px-2 text-[11px] text-amber-300 hover:text-amber-200 hover:bg-amber-500/10 gap-1"
              title="Riordina le box in ordine numerico di versione decrescente"
            >
              <ArrowUpDown className="h-3 w-3" />
              Ordina per Versione
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetModelsList}
              disabled={isLoading || isReordering}
              className="h-7 px-2 text-[11px] text-primary hover:text-primary hover:bg-primary/10 gap-1"
            >
              <RefreshCw className="h-3 w-3" />
              Ripristina Tutti
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {models.map((preset) => {
            const displayLabel = preset.label || preset.name || preset.id;
            const isSelected = selectedModel === preset.id;
            const isCurrentlyActive = activeModel === preset.id;
            const isDeleting = deletingModelId === preset.id;
            const isDragging = draggingModelId === preset.id;
            const isDragOver = dragOverModelId === preset.id && draggingModelId !== preset.id;

            return (
              <div
                key={preset.id}
                id={`preset-${preset.id}`}
                data-model-id={preset.id}
                draggable={!isDeleting && models.length > 1}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', preset.id);
                  setDraggingModelId(preset.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverModelId !== preset.id) {
                    setDragOverModelId(preset.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverModelId === preset.id) {
                    setDragOverModelId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sourceId = e.dataTransfer.getData('text/plain') || draggingModelId;
                  setDraggingModelId(null);
                  setDragOverModelId(null);
                  if (sourceId && sourceId !== preset.id) {
                    moveModelCard(sourceId, preset.id);
                  }
                }}
                onDragEnd={() => {
                  setDraggingModelId(null);
                  setDragOverModelId(null);
                }}
                onClick={() => handleSelectPreset(preset.id)}
                className={cn(
                  "p-3.5 rounded-lg border transition-all cursor-pointer flex flex-col justify-between relative group select-none",
                  isDragging && "opacity-45 scale-[0.98] border-dashed border-primary",
                  isDragOver && "ring-2 ring-amber-400 border-amber-400 bg-amber-500/10 scale-[1.01]",
                  !isDragging && !isDragOver && (isSelected 
                    ? "border-primary bg-primary/10 shadow-sm shadow-primary/10 ring-1 ring-primary/40" 
                    : "border-border/60 bg-card/75 hover:border-primary/40 hover:bg-card/90")
                )}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onPointerDown={(e) => handleGripPointerDown(e, preset.id)}
                        onClick={(e) => e.stopPropagation()}
                        title="Trascina per spostare"
                        aria-label={`Trascina ${displayLabel}`}
                        className="mt-0.5 p-1 -ml-1 rounded text-muted-foreground/60 hover:text-primary hover:bg-primary/10 cursor-grab active:cursor-grabbing touch-none shrink-0"
                      >
                        <GripVertical className="h-4 w-4" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="font-sans text-xs font-bold tracking-tight text-foreground truncate" title={displayLabel}>
                          {displayLabel}
                        </div>
                        <div className="font-mono text-[11px] text-primary/90 truncate mt-0.5" title={preset.id}>
                          {preset.id}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {preset.badge && (
                        <Badge variant={preset.badgeVariant || 'outline'} className="text-[9px] px-1.5 py-0.5 h-auto whitespace-nowrap">
                          {preset.badge}
                        </Badge>
                      )}
                      <button
                        type="button"
                        id={`btn-delete-model-${preset.id}`}
                        title={`Elimina ${displayLabel} dalla lista`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteModel(preset.id, displayLabel);
                        }}
                        disabled={isDeleting || models.length <= 1}
                        className="opacity-60 group-hover:opacity-100 hover:text-red-400 p-1 rounded hover:bg-red-500/10 transition-all disabled:opacity-30"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3 w-3 animate-spin text-red-400" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug line-clamp-3">
                    {preset.description}
                  </p>
                </div>

                <div className="pt-3 flex items-center justify-between text-[10px]">
                  {isCurrentlyActive ? (
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" /> Attivo in questo momento
                    </span>
                  ) : isSelected ? (
                    <span className="text-primary font-bold flex items-center gap-1">
                      <Check className="h-3 w-3" /> Selezionato (da salvare)
                    </span>
                  ) : (
                    <span className="text-muted-foreground group-hover:text-primary transition-colors">
                      Clicca per scegliere
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Inserimento Nome Modello Personalizzato */}
      <Card className="border-border/80 bg-card/75 backdrop-blur-md shadow-md">
        <CardHeader className="p-4 pb-2 border-b border-border/60">
          <CardTitle className="text-sm uppercase tracking-wider flex items-center gap-2 text-foreground font-headline">
            <Sparkles className="h-4 w-4 text-primary" />
            Inserisci Nome Modello Personalizzato
          </CardTitle>
          <CardDescription className="text-xs">
            Digita qualsiasi identificativo valido di Google Gemini (es. <code className="text-primary font-mono">gemini-3.8-flash</code>, <code className="text-primary font-mono">gemini-2.5-flash</code>, oppure <code className="text-primary font-mono">gemini-4-hydrogen</code> / <code className="text-primary font-mono">gemini-4-carbon</code> per testare la serie 4). Verrà aggiunto alla lista dei <strong>Modelli AI</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          <form onSubmit={handleAddCustomModel} className="flex flex-col sm:flex-row gap-2">
            <Input
              id="input-custom-ai-model"
              placeholder="es. gemini-4-hydrogen o gemini-3.8-flash"
              value={customModelInput}
              onChange={handleCustomInputChange}
              className="font-mono text-xs h-10 border-input bg-background/60 focus-visible:ring-primary flex-1"
            />
            <Button
              id="btn-add-ai-model"
              type="submit"
              variant="secondary"
              disabled={isAdding || !customModelInput.trim()}
              className="h-10 text-xs uppercase font-bold gap-1.5 shrink-0"
            >
              {isAdding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Aggiungi alla Lista
            </Button>
            <Button
              id="btn-test-ai-model"
              type="button"
              variant="outline"
              onClick={handleTestModel}
              disabled={isTesting || !selectedModel.trim()}
              className="h-10 text-xs uppercase font-bold border-border hover:bg-muted gap-2 shrink-0 text-foreground"
            >
              {isTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Testa Connessione
            </Button>
            <Button
              id="btn-save-ai-model"
              type="button"
              onClick={handleSaveModel}
              disabled={isSaving || selectedModel === activeModel || !selectedModel.trim()}
              className="h-10 text-xs uppercase font-bold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shrink-0 shadow-md font-semibold"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Salva ed Applica
            </Button>
          </form>

          {/* Risultato del Test Connessione */}
          {testResult && (
            <div className={cn(
              "p-3 rounded-lg border text-xs flex items-start gap-2.5 transition-all",
              testResult.success 
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" 
                : "border-destructive/30 bg-destructive/10 text-destructive-foreground"
            )}>
              {testResult.success ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <div className="font-bold flex items-center gap-2">
                  <span>{testResult.success ? 'Connessione Riuscita!' : 'Test Fallito'}</span>
                  {testResult.latencyMs !== undefined && (
                    <Badge variant="outline" className="text-[10px] h-4">
                      {testResult.latencyMs} ms
                    </Badge>
                  )}
                </div>
                <div className="text-[11px] opacity-90">
                  {testResult.success ? testResult.message : testResult.error}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-[11px] text-muted-foreground gap-2 pt-1">
            <span>
              Modello pronto da applicare: <strong className="font-mono text-amber-200">{selectedModel}</strong>
            </span>
            {selectedModel !== activeModel && (
              <span className="text-amber-400 font-semibold flex items-center gap-1">
                <Clock className="h-3 w-3" /> Modifiche non ancora salvate
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Configurazione Modello per Singole Sezioni dell'App */}
      <Card className="border-amber-500/30 bg-card/60 backdrop-blur-sm">
        <CardHeader className="p-4 pb-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-headline uppercase tracking-wider text-amber-300 flex items-center gap-2">
                <Sliders className="h-4 w-4 text-amber-400" />
                Assegnazione Modelli IA per Singole Sezioni
              </CardTitle>
              <CardDescription className="text-xs">
                Scegli quale modello Gemini utilizzare per ogni specifica funzionalità dell&apos;applicazione.
              </CardDescription>
            </div>
            <Button
              id="btn-save-section-models"
              size="sm"
              onClick={handleSaveSectionModels}
              disabled={isSavingSections}
              className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs gap-1.5 shrink-0"
            >
              {isSavingSections ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Salva Assegnazione Sezioni
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-3 pt-2">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                key: 'STORY',
                label: 'Narrazione & Sessioni',
                description: 'Generazione riassunti sessioni, sinossi narrative, archi narrativi e idee plot.',
                badge: 'Storyteller'
              },
              {
                key: 'WORLD',
                label: 'Mondo, PNG & Incontri',
                description: 'Identità PNG, schede luoghi, generatori combattimento e spunti veloci.',
                badge: 'World Architect'
              },
              {
                key: 'SHOPS',
                label: 'Negozi & Tesori',
                description: 'Generazione inventari negozi, tesori, ricompense ed oggetti magici.',
                badge: 'Economy'
              },
              {
                key: 'IMPORT',
                label: 'Importatore & OCR Manuali',
                description: 'Catalogazione ed estrazione strutturata da foto di manuali, PDF ed immagini.',
                badge: 'Vision & Parser'
              },
              {
                key: 'EXTRACTION',
                label: 'Estrazione Testo Grezzo',
                description: 'Trascrizione OCR di file immagine grezzi e scansioni.',
                badge: 'OCR Base'
              }
            ].map(sec => {
              const currentVal = sectionModels[sec.key] || activeModel || 'gemini-4-hydrogen';

              return (
                <div key={sec.key} className="p-3 rounded-lg bg-neutral-950/50 border border-border/50 flex flex-col justify-between space-y-2">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-xs text-amber-200">{sec.label}</span>
                      <Badge variant="outline" className="text-[9px] py-0 h-4 border-amber-500/30 text-amber-400">
                        {sec.badge}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-2 mb-2">
                      {sec.description}
                    </p>
                  </div>

                  <select
                    id={`select-section-model-${sec.key}`}
                    value={currentVal}
                    onChange={(e) => handleSectionModelChange(sec.key, e.target.value)}
                    className="flex h-8 w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 font-mono"
                  >
                    {models.map(m => {
                      const optLabel = m.label || m.name || m.id;
                      return (
                        <option key={m.id} value={m.id}>
                          ⚡ {optLabel !== m.id ? `${optLabel} (${m.id})` : m.id}
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Dialog Selezione Nuovi Modelli AI */}
      <AiModelUpdatesDialog
        open={isDiscoveryDialogOpen}
        onOpenChange={setIsDiscoveryDialogOpen}
        discoveredModels={discoveredModels}
        selectedIds={selectedDiscoveredIds}
        includePreview={includePreview}
        includeDismissed={includeDismissed}
        dismissedCount={dismissedCount}
        hiddenPreviewCount={hiddenPreviewCount}
        totalRemoteModels={totalRemoteModels}
        isChecking={isCheckingUpdates}
        isIntegrating={isIntegratingModels}
        isDismissing={isDismissingModels}
        error={discoveryError}
        onToggleIncludePreview={(checked) => {
          setIncludePreview(checked);
          void runModelDiscovery({
            silent: true,
            openDialogAlways: true,
            nextIncludePreview: checked,
          });
        }}
        onToggleIncludeDismissed={(checked) => {
          setIncludeDismissed(checked);
          void runModelDiscovery({
            silent: true,
            openDialogAlways: true,
            nextIncludeDismissed: checked,
          });
        }}
        onRecheck={() => void runModelDiscovery({ openDialogAlways: true })}
        onToggleSelect={toggleDiscoveredSelection}
        onSelectAll={handleSelectAllDiscovered}
        onDeselectAll={handleDeselectAllDiscovered}
        onDismissSelected={() => void handleDismissSelectedModels()}
        onRestoreDismissed={() => void handleRestoreDismissedModels()}
        onIntegrateSelected={() => void handleIntegrateSelectedModels()}
      />
    </div>
  );
}
