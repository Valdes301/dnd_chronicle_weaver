'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Smartphone,
  Trash2,
  Zap,
} from 'lucide-react';
import type { ApiKeySlotId, ApiKeySlotStatus } from '@/lib/ai-services';
import * as actions from '@/lib/platform/client-actions';
import {
  BYOK_KEY_CHANGED_EVENT,
  getPlatformCapabilities,
  type PlatformCapabilities,
} from '@/lib/platform';

interface SlotTestFeedback {
  success: boolean;
  message: string;
  latencyMs?: number;
  model?: string;
}

const SOURCE_META: Record<
  ApiKeySlotStatus['source'],
  { label: string; className: string }
> = {
  database: {
    label: 'Salvata in App',
    className: 'text-emerald-400',
  },
  env: {
    label: 'Rilevata da env / YAML',
    className: 'text-sky-400',
  },
  byok: {
    label: 'Salvata su Dispositivo',
    className: 'text-emerald-400',
  },
  global_fallback: {
    label: 'Usa Chiave Globale',
    className: 'text-amber-300',
  },
  disabled: {
    label: 'Disattivata (env / YAML)',
    className: 'text-amber-400',
  },
  missing: {
    label: 'Non impostata',
    className: 'text-muted-foreground',
  },
};

export function ApiKeysManager({ onKeysChanged }: { onKeysChanged?: () => void }) {
  const { toast } = useToast();
  const [slots, setSlots] = useState<ApiKeySlotStatus[]>([]);
  const [capabilities, setCapabilities] = useState<PlatformCapabilities | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [visibleInputs, setVisibleInputs] = useState<Record<string, boolean>>({});
  const [savingSlot, setSavingSlot] = useState<string | null>(null);
  const [deletingSlot, setDeletingSlot] = useState<string | null>(null);
  const [restoringSlot, setRestoringSlot] = useState<string | null>(null);
  const [testingSlot, setTestingSlot] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, SlotTestFeedback>>({});

  const loadOverview = async () => {
    setIsLoading(true);
    try {
      setCapabilities(getPlatformCapabilities());
      const res = await actions.getApiKeysOverviewAction();
      if (res?.success && Array.isArray(res.data)) {
        setSlots(res.data);
      }
    } catch (e) {
      console.error('Errore caricamento chiavi API:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
    const refresh = () => {
      loadOverview();
    };
    window.addEventListener(BYOK_KEY_CHANGED_EVENT, refresh);
    window.addEventListener('dnd-setting-changed', refresh);
    return () => {
      window.removeEventListener(BYOK_KEY_CHANGED_EVENT, refresh);
      window.removeEventListener('dnd-setting-changed', refresh);
    };
  }, []);

  const handleSave = async (slot: ApiKeySlotId) => {
    const val = (inputs[slot] || '').trim();
    if (!val) return;
    setSavingSlot(slot);
    try {
      const res = await actions.saveServiceApiKeyAction(slot, val);
      if (!res?.success) {
        throw new Error(res?.error || 'Impossibile salvare la chiave API.');
      }
      setInputs((prev) => ({ ...prev, [slot]: '' }));
      setVisibleInputs((prev) => ({ ...prev, [slot]: false }));
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
      toast({
        title: `Chiave ${slot === 'GLOBAL' ? 'Globale' : slot} salvata`,
        description: `Anteprima registrata: ${res.data?.maskedKey || 'attiva'}`,
      });
      await loadOverview();
      onKeysChanged?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Chiave non valida',
        description: err?.message || 'Errore durante il salvataggio.',
      });
    } finally {
      setSavingSlot(null);
    }
  };

  const handleDelete = async (slotItem: ApiKeySlotStatus) => {
    setDeletingSlot(slotItem.slot);
    try {
      const res = await actions.deleteServiceApiKeyAction(slotItem.slot);
      if (!res?.success) {
        throw new Error(res?.error || 'Impossibile rimuovere la chiave.');
      }
      setInputs((prev) => ({ ...prev, [slotItem.slot]: '' }));
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[slotItem.slot];
        return next;
      });
      toast({
        title: slotItem.envDetected
          ? `Chiave env/YAML ${slotItem.slot === 'GLOBAL' ? 'Globale' : slotItem.slot} disattivata`
          : `Chiave ${slotItem.slot === 'GLOBAL' ? 'Globale' : slotItem.slot} rimossa`,
        description: slotItem.envDetected
          ? 'Puoi riattivarla o inserirne una nuova in qualsiasi momento.'
          : 'Lo slot è stato svuotato correttamente.',
      });
      await loadOverview();
      onKeysChanged?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore rimozione',
        description: err?.message || 'Impossibile completare la rimozione.',
      });
    } finally {
      setDeletingSlot(null);
    }
  };

  const handleRestoreEnv = async (slot: ApiKeySlotId) => {
    setRestoringSlot(slot);
    try {
      const res = await actions.restoreEnvApiKeyAction(slot);
      if (!res?.success) {
        throw new Error(res?.error || 'Impossibile ripristinare la chiave da environment / YAML.');
      }
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
      toast({
        title: 'Chiave env / YAML ripristinata',
        description: `Lo slot ${slot} utilizza nuovamente la chiave definita nelle variabili d'ambiente / YAML del server.`,
      });
      await loadOverview();
      onKeysChanged?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore ripristino env / YAML',
        description: err?.message || 'Operazione non riuscita.',
      });
    } finally {
      setRestoringSlot(null);
    }
  };

  const handleTest = async (slotItem: ApiKeySlotStatus) => {
    const typed = (inputs[slotItem.slot] || '').trim();
    setTestingSlot(slotItem.slot);
    try {
      const res = await actions.testServiceApiKeyAction(slotItem.slot, typed || undefined);
      if (res?.success && res?.data) {
        setTestResults((prev) => ({
          ...prev,
          [slotItem.slot]: {
            success: true,
            message: res.data.message || 'Connessione riuscita',
            latencyMs: res.data.latencyMs,
            model: res.data.model,
          },
        }));
        toast({
          title: `Test ${slotItem.slot} riuscito`,
          description: `${res.data.model} · ${res.data.latencyMs}ms`,
        });
      } else {
        const errMsg = res?.error || 'Connessione non riuscita.';
        setTestResults((prev) => ({
          ...prev,
          [slotItem.slot]: {
            success: false,
            message: errMsg,
            model: res?.data?.model || slotItem.activeModel,
          },
        }));
        toast({
          variant: 'destructive',
          title: `Errore test ${slotItem.slot}`,
          description: errMsg,
        });
      }
      onKeysChanged?.();
    } catch (err: any) {
      const errMsg = err?.message || 'Errore imprevisto durante il test.';
      setTestResults((prev) => ({
        ...prev,
        [slotItem.slot]: { success: false, message: errMsg },
      }));
      toast({
        variant: 'destructive',
        title: `Errore test ${slotItem.slot}`,
        description: errMsg,
      });
    } finally {
      setTestingSlot(null);
    }
  };

  const globalSlot = slots.find((s) => s.slot === 'GLOBAL');
  const serviceSlots = slots.filter((s) => s.slot !== 'GLOBAL');
  const configuredCount = slots.filter((s) => s.ownConfigured).length;
  const activeCount = slots.filter((s) => s.configured).length;

  const isMobileNative = capabilities?.target === 'mobile-native';
  const runtimeLabel = isMobileNative
    ? `App Nativa (${capabilities?.os?.toUpperCase() || 'MOBILE'}) · Memoria Locale Dispositivo`
    : capabilities?.target === 'pwa'
      ? 'PWA Installata · Server / Browser'
      : 'Server Docker · Environment / YAML + Override Database';

  const renderSlotCard = (slotItem: ApiKeySlotStatus, isGlobal: boolean) => {
    const typed = inputs[slotItem.slot] || '';
    const hasTyped = typed.trim().length > 0;
    const isVisible = Boolean(visibleInputs[slotItem.slot]);
    const isSaving = savingSlot === slotItem.slot;
    const isDeleting = deletingSlot === slotItem.slot;
    const isRestoring = restoringSlot === slotItem.slot;
    const isTesting = testingSlot === slotItem.slot;
    const isBusy = isSaving || isDeleting || isRestoring || isTesting;
    const meta = SOURCE_META[slotItem.source];
    const feedback = testResults[slotItem.slot];

    const canTest = hasTyped || slotItem.configured;
    const canDelete = slotItem.ownConfigured || slotItem.source === 'env';
    const canRestoreEnv = slotItem.envDetected && (slotItem.source === 'database' || slotItem.source === 'disabled');

    return (
      <Card
        key={slotItem.slot}
        className={cn(
          'flex flex-col justify-between transition-colors',
          isGlobal
            ? 'border-sky-500/30 bg-card/85'
            : slotItem.configured
              ? 'border-border/80 bg-card/75'
              : 'border-border/50 bg-card/60'
        )}
      >
        <CardHeader className="p-4 sm:p-5 pb-3 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-base font-headline text-foreground leading-snug">
                {slotItem.label}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground font-mono">
                <span>{slotItem.envVar}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[200px] sm:max-w-none">{slotItem.activeModel}</span>
              </div>
            </div>

            <div className={cn('flex items-center gap-1.5 text-xs font-semibold shrink-0', meta.className)}>
              {slotItem.configured ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span className="whitespace-nowrap">{meta.label}</span>
            </div>
          </div>

          <CardDescription className="text-xs leading-relaxed text-muted-foreground">
            {slotItem.description}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 pt-0 space-y-3.5">
          {/* Stato chiave rilevata / attiva */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-stone-950/60 border border-border/50 text-xs">
            <div className="min-w-0 flex-1">
              <span className="text-muted-foreground mr-2">Chiave attiva:</span>
              <span
                className={cn(
                  'font-mono tabular-nums break-all',
                  slotItem.configured ? 'text-foreground font-semibold' : 'text-muted-foreground italic'
                )}
              >
                {slotItem.maskedPreview}
              </span>
              {slotItem.envDetected && slotItem.source === 'database' && slotItem.envMaskedPreview && (
                <span className="block sm:inline sm:ml-2 text-[11px] text-sky-400/90 font-mono tabular-nums mt-0.5 sm:mt-0">
                  (env/YAML: {slotItem.envMaskedPreview})
                </span>
              )}
            </div>
          </div>

          {/* Input sostituzione / inserimento chiave */}
          <div className="relative">
            <Input
              id={`api-key-input-${slotItem.slot}`}
              type={isVisible ? 'text' : 'password'}
              value={typed}
              onChange={(e) =>
                setInputs((prev) => ({
                  ...prev,
                  [slotItem.slot]: e.target.value,
                }))
              }
              placeholder={
                slotItem.ownConfigured
                  ? 'Sostituisci chiave (AIzaSy...)'
                  : 'Inserisci chiave API Gemini (AIzaSy...)'
              }
              autoComplete="off"
              spellCheck={false}
              disabled={isBusy}
              className="h-10 pr-10 font-mono text-xs bg-background/70"
            />
            <button
              type="button"
              onClick={() =>
                setVisibleInputs((prev) => ({
                  ...prev,
                  [slotItem.slot]: !prev[slotItem.slot],
                }))
              }
              aria-label={isVisible ? 'Nascondi chiave' : 'Mostra chiave'}
              className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors"
            >
              {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {/* Barra azioni proporzionata e chiara */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleTest(slotItem)}
              disabled={!canTest || isBusy}
              className="flex-1 min-w-[96px] h-10 text-xs font-semibold gap-1.5 whitespace-nowrap"
            >
              {isTesting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>{hasTyped ? 'Testa Nuova' : 'Testa'}</span>
            </Button>

            <Button
              type="button"
              onClick={() => handleSave(slotItem.slot)}
              disabled={!hasTyped || isBusy}
              className="flex-1 min-w-[96px] h-10 text-xs font-semibold gap-1.5 bg-sky-600 hover:bg-sky-500 text-white whitespace-nowrap"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Salva</span>
            </Button>

            {canRestoreEnv && (
              <Button
                type="button"
                variant="outline"
                onClick={() => handleRestoreEnv(slotItem.slot)}
                disabled={isBusy}
                className="h-10 px-3 text-xs font-semibold gap-1.5 border-sky-500/40 text-sky-300 hover:bg-sky-500/10 whitespace-nowrap"
                title="Rimuovi override o riattiva la chiave definita nelle variabili d'ambiente / YAML del server"
              >
                {isRestoring ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                <span>Riattiva env/YAML</span>
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              onClick={() => handleDelete(slotItem)}
              disabled={!canDelete || isBusy}
              className="h-10 px-3 text-xs font-semibold gap-1.5 text-destructive hover:bg-destructive/15 hover:text-destructive whitespace-nowrap"
              title={
                slotItem.source === 'env'
                  ? 'Disattiva la chiave rilevata da environment / YAML'
                  : 'Cancella la chiave salvata per questa sezione'
              }
            >
              {isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              <span>{slotItem.source === 'env' ? 'Disattiva' : 'Cancella'}</span>
            </Button>
          </div>

          {/* Esito test inline */}
          {feedback && (
            <div
              className={cn(
                'px-3 py-2 rounded-lg border text-xs flex items-start gap-2',
                feedback.success
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-destructive/40 bg-destructive/10 text-rose-300'
              )}
            >
              {feedback.success ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-semibold leading-snug">
                  {feedback.success ? 'Connessione operativa' : 'Test fallito'}
                  {feedback.latencyMs !== undefined && (
                    <span className="ml-2 font-mono tabular-nums text-[11px] opacity-85">
                      · {feedback.latencyMs}ms
                    </span>
                  )}
                </p>
                <p className="text-[11px] opacity-90 break-words">{feedback.message}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header sezione */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="space-y-1">
          <h3 className="font-headline text-lg sm:text-xl uppercase tracking-wider flex items-center gap-2 text-foreground">
            <KeyRound className="h-5 w-5 text-sky-400 shrink-0" />
            <span>Chiavi API Gemini (Globale &amp; per Servizio)</span>
          </h3>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 text-sky-300 font-medium">
              {isMobileNative ? (
                <Smartphone className="h-3.5 w-3.5" />
              ) : (
                <Server className="h-3.5 w-3.5" />
              )}
              {runtimeLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {configuredCount} dedicate / {activeCount} su {slots.length || 7} operative
            </span>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={loadOverview}
          disabled={isLoading}
          className="h-9 px-3 text-xs font-semibold gap-1.5 shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
          <span>Aggiorna Stato</span>
        </Button>
      </div>

      {isLoading && slots.length === 0 ? (
        <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
          <span>Lettura configurazione chiavi API...</span>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Slot Globale prominente */}
          {globalSlot && renderSlotCard(globalSlot, true)}

          {/* Griglia 6 Servizi dedicati */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {serviceSlots.map((slotItem) => renderSlotCard(slotItem, false))}
          </div>
        </div>
      )}
    </div>
  );
}
