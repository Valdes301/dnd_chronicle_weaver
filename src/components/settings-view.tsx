'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  CircleDashed,
  History,
  Loader2,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import * as actions from '@/lib/platform/client-actions';
import { useToast } from '@/hooks/use-toast';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { AiModelSelector } from './ai-model-selector';
import { ApiKeysManager } from './api-keys-manager';

const SERVICE_STATUS_LABEL: Record<string, { label: string; className: string }> = {
  success: { label: 'Operativa', className: 'text-emerald-400' },
  error: { label: 'Errore', className: 'text-rose-400' },
  missing: { label: 'Chiave Assente', className: 'text-amber-400' },
  ready: { label: 'Pronta', className: 'text-sky-400' },
};

export function SettingsView({ campaignId: _campaignId }: { campaignId: string }) {
  const [apiStats, setApiStats] = useState<any[]>([]);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [testingService, setTestingService] = useState<string | null>(null);
  const [isClearingErrors, setIsClearingErrors] = useState(false);
  const { toast } = useToast();

  const loadStats = useCallback(async () => {
    setIsLoadingStats(true);
    try {
      const statsRes = await actions.getApiUsageStats();
      if (statsRes?.success && Array.isArray(statsRes.data)) {
        setApiStats(statsRes.data);
      }
    } catch (e) {
      console.error('Errore caricamento statistiche API:', e);
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleTestService = async (serviceName: string) => {
    setTestingService(serviceName);
    try {
      const res = await actions.testServiceApiKeyAction(serviceName);
      if (res.success && res.data) {
        toast({
          title: `Servizio ${serviceName} operativo`,
          description: `${res.data.message || 'Connessione OK'} · ${res.data.latencyMs}ms (${res.data.model})`,
        });
      } else {
        throw new Error(res.error || 'Impossibile completare il test del servizio.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: `Errore Test ${serviceName}`,
        description: err.message,
      });
    } finally {
      await loadStats();
      setTestingService(null);
    }
  };

  const handleClearApiErrors = async () => {
    setIsClearingErrors(true);
    try {
      const res = await actions.clearApiUsageErrorsAction();
      if (res.success) {
        toast({
          title: 'Storico Errori Azzerato',
          description: 'Gli errori registrati in cronologia sono stati ripuliti.',
        });
        await loadStats();
      } else {
        throw new Error(res.error || 'Impossibile azzerare gli errori.');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Errore Reset', description: err.message });
    } finally {
      setIsClearingErrors(false);
    }
  };

  return (
    <div className="space-y-10 pb-12">
      {/* 1. Gestione Chiavi API Gemini (Globale + 6 Sezioni) */}
      <ApiKeysManager onKeysChanged={loadStats} />

      {/* 2. Analitica Risorse IA (Quote RPM / RPD compatte) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border/60 pb-3 gap-3">
          <div>
            <h3 className="font-headline text-lg sm:text-xl uppercase tracking-wider flex items-center gap-2 text-foreground">
              <BarChart3 className="h-5 w-5 text-primary shrink-0" />
              <span>Analitica Risorse &amp; Quote IA</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Monitoraggio richieste al minuto (RPM) e giornaliere (RPD) per ciascuna sezione dell&apos;app.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={loadStats}
              disabled={isLoadingStats}
              className="h-9 px-3 text-xs font-semibold gap-1.5"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isLoadingStats && 'animate-spin')} />
              <span>Aggiorna</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isClearingErrors}
              onClick={handleClearApiErrors}
              className="h-9 px-3 text-xs font-semibold gap-1.5"
            >
              {isClearingErrors ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              )}
              <span>Azzera Errori</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {apiStats.map((stat, idx) => {
            const isMaster = String(stat.service || '').toUpperCase() === 'MASTER';
            const rpm = Number(stat.rpm) || 0;
            const rpd = Number(stat.rpd) || 0;
            const rpmPerc = Math.min(100, (rpm / 15) * 100);
            const rpdPerc = Math.min(100, (rpd / 1500) * 100);
            const isHighUsage = rpmPerc > 80 || rpdPerc > 80;
            const isTesting = testingService === stat.service;
            const statusMeta = SERVICE_STATUS_LABEL[stat.status] || SERVICE_STATUS_LABEL.ready;

            return (
              <Card
                key={`${stat.service}-${idx}`}
                className={cn(
                  'bg-card/70 border-border/70',
                  isMaster && 'sm:col-span-2 lg:col-span-3 border-sky-500/40 bg-sky-950/15',
                  isHighUsage && 'border-amber-500/40 bg-amber-500/5'
                )}
              >
                <CardHeader className="p-3.5 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <CardTitle className={cn('text-xs font-mono font-bold uppercase tracking-wider', isMaster ? 'text-sky-300' : 'text-foreground')}>
                        {isMaster ? 'MASTER (Globale)' : stat.service}
                      </CardTitle>
                      {isMaster && (
                        <span className="text-[10px] font-mono text-sky-400/80 truncate">
                          GEMINI_API_KEY_MASTER
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold', statusMeta.className)}>
                        {stat.status === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {stat.status === 'error' && <AlertTriangle className="h-3.5 w-3.5" />}
                        {stat.status === 'missing' && <CircleDashed className="h-3.5 w-3.5" />}
                        {stat.status === 'ready' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        <span>{statusMeta.label}</span>
                      </span>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isTesting}
                        onClick={() => handleTestService(stat.service)}
                        className="h-7 px-2 text-[11px] gap-1 font-semibold hover:bg-primary/15"
                        title={`Invia un test rapido per ${stat.service}`}
                      >
                        {isTesting ? (
                          <Loader2 className="h-3 w-3 animate-spin text-primary" />
                        ) : (
                          <Zap className="h-3 w-3 text-amber-400" />
                        )}
                        <span>Test</span>
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-3.5 pt-1 space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-medium">
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <Activity className="h-3 w-3" /> RPM (Minuto)
                      </span>
                      <span className={cn('font-mono tabular-nums font-semibold', rpmPerc > 80 ? 'text-destructive' : 'text-foreground')}>
                        {rpm} / 15
                      </span>
                    </div>
                    <Progress value={rpmPerc} className="h-1.5" />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-medium">
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <History className="h-3 w-3" /> RPD (Giorno)
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-foreground">
                        {rpd} / 1500
                      </span>
                    </div>
                    <Progress value={rpdPerc} className="h-1.5 bg-muted/30" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3. Modelli Gemini (Globale e per Sezione) */}
      <section className="space-y-4">
        <div className="border-b border-border/60 pb-3">
          <h3 className="font-headline text-lg sm:text-xl uppercase tracking-wider flex items-center gap-2 text-foreground">
            <Bot className="h-5 w-5 text-primary shrink-0" />
            <span>Modelli Gemini &amp; Motore Generativo</span>
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Seleziona il modello globale o assegna modelli dedicati per ogni sezione di generazione.
          </p>
        </div>
        <AiModelSelector />
      </section>
    </div>
  );
}
