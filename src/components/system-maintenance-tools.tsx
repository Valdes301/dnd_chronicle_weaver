'use client';

import { useState } from 'react';
import type { CampaignWithRelations } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  AlertCircle,
  BookMarked,
  BrainCircuit,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Hammer,
  Library,
  Link2,
  Loader2,
  MapPin,
  Scale,
  ShieldCheck,
  Skull,
  Sparkles,
  Store,
  Sword,
  Terminal,
  Trash2,
  UserCircle,
  Wand,
  Wand2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { triggerBootstrapReload } from '@/lib/platform/actions-adapter';
import type { ResetTargets } from '@/lib/platform/client-actions';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function SystemMaintenanceTools({ campaign }: { campaign: CampaignWithRelations }) {
  const { toast } = useToast();

  // VACUUM
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationResult, setOptimizationResult] = useState<{
    sizeBefore: number;
    sizeAfter: number;
    spaceSaved: number;
    optimizedAt: string;
  } | null>(null);

  // Formatting
  const [isFormatting, setIsFormatting] = useState(false);
  const [formatStats, setFormatStats] = useState<{
    totalUpdated: number;
    totalScanned: number;
    loreUpdated: number;
    sessionsUpdated: number;
    arcsUpdated: number;
    rulesUpdated: number;
  } | null>(null);

  // Consolidation / Linking / Reconstruction
  const [migrationLogs, setMigrationLogs] = useState('');
  const [isMigrating, setIsMigrating] = useState(false);
  const [isReconstructing, setIsReconstructing] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);

  // Selective reset & Delete campaign
  const [resetTargets, setResetTargets] = useState<ResetTargets>({});
  const [isDeletingCampaign, setIsDeletingCampaign] = useState(false);

  // Bulk Missing Equipment Populator (DB + Schede PG)
  const [isPopulatingEquip, setIsPopulatingEquip] = useState(false);
  const [equipCategoryFilter, setEquipCategoryFilter] = useState<'Tutte' | 'Armi' | 'Armature' | 'Oggetti'>('Tutte');
  const [showEquipDetails, setShowEquipDetails] = useState(true);
  const [equipProgress, setEquipProgress] = useState<{
    phase: 'idle' | 'scanning' | 'ai' | 'done' | 'error';
    totalDbItems: number;
    alreadyComplete: number;
    totalAi: number;
    doneAi: number;
    deterministicUpdated: number;
    createdFromSheets: number;
    aiUpdated: number;
    sheetsUpdated: number;
    backpackItemsUpdated: number;
    message?: string;
    byCategory?: {
      Armi: { total: number; manual: number; aiDone: number; pendingAi: number };
      Armature: { total: number; manual: number; aiDone: number; pendingAi: number };
      Oggetti: { total: number; manual: number; aiDone: number; pendingAi: number };
    };
    missingFieldsCount?: {
      weight: number;
      mastery: number;
      damage: number;
      cost: number;
      description: number;
    };
    trackedItems?: Array<{
      id: string;
      name: string;
      category: 'Armi' | 'Armature' | 'Oggetti';
      status: 'manual' | 'ai' | 'pending';
      detail: string;
    }>;
  }>({
    phase: 'idle',
    totalDbItems: 0,
    alreadyComplete: 0,
    totalAi: 0,
    doneAi: 0,
    deterministicUpdated: 0,
    createdFromSheets: 0,
    aiUpdated: 0,
    sheetsUpdated: 0,
    backpackItemsUpdated: 0,
  });

  const parseApiJsonSafe = async (res: Response): Promise<any> => {
    const rawText = await res.text().catch(() => '');
    if (!rawText) {
      return { success: false, error: `Risposta vuota dal server (HTTP ${res.status})` };
    }
    try {
      return JSON.parse(rawText);
    } catch {
      const compact = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
      return {
        success: false,
        error: `Risposta non JSON dal server (HTTP ${res.status}): ${compact || 'errore interno'}`,
      };
    }
  };

  const appendDiagLog = (line: string) => {
    const ts = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const entry = `[${ts}] ${line}`;
    setMigrationLogs((prev) => (prev ? `${prev}\n${entry}` : entry));
  };

  const handlePopulateMissingEquipment = async (runAiBatches = true) => {
    setIsPopulatingEquip(true);
    setEquipProgress({
      phase: 'scanning',
      totalDbItems: 0,
      alreadyComplete: 0,
      totalAi: 0,
      doneAi: 0,
      deterministicUpdated: 0,
      createdFromSheets: 0,
      aiUpdated: 0,
      sheetsUpdated: 0,
      backpackItemsUpdated: 0,
      message: 'Scansione database, backup e schede personaggio in corso...',
    });

    try {
      const scanRes = await fetch('/api/ai/populate-missing-equipment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'scan',
          campaignId: campaign.id,
          includeSystem: true,
        }),
      });
      const scanJson = await parseApiJsonSafe(scanRes);
      if (!scanRes.ok || !scanJson?.success || !scanJson?.data) {
        throw new Error(
          scanJson?.error || `Errore durante la scansione dell’equipaggiamento (HTTP ${scanRes.status}).`
        );
      }

      const {
        totalDbItems = 0,
        alreadyComplete = 0,
        deterministicUpdated = 0,
        createdFromSheets = 0,
        sheetsUpdated: initialSheetsUpdated = 0,
        backpackItemsUpdated: initialBpUpdated = 0,
        incompleteIds = [],
        breakdown,
      } = scanJson.data as {
        totalDbItems: number;
        alreadyComplete: number;
        deterministicUpdated: number;
        createdFromSheets: number;
        sheetsUpdated: number;
        backpackItemsUpdated: number;
        incompleteIds: string[];
        breakdown?: {
          byCategory: {
            Armi: { total: number; manual: number; pendingAi: number };
            Armature: { total: number; manual: number; pendingAi: number };
            Oggetti: { total: number; manual: number; pendingAi: number };
          };
          missingFieldsCount: {
            weight: number;
            mastery: number;
            damage: number;
            cost: number;
            description: number;
          };
          updatedManualItems: Array<{
            id: string;
            name: string;
            category: 'Armi' | 'Armature' | 'Oggetti';
            filledFields: string[];
          }>;
          pendingItems: Array<{
            id: string;
            name: string;
            category: 'Armi' | 'Armature' | 'Oggetti';
            missingFields: string[];
          }>;
        };
      };

      const FIELD_LABELS: Record<string, string> = {
        weight: 'Peso (Kg)',
        mastery: 'Padronanza 5e',
        damage: 'Danno/CA',
        cost: 'Costo',
        description: 'Descrizione',
        type: 'Tipo',
      };

      const trackedItems: Array<{
        id: string;
        name: string;
        category: 'Armi' | 'Armature' | 'Oggetti';
        status: 'manual' | 'ai' | 'pending';
        detail: string;
      }> = [
        ...(breakdown?.updatedManualItems || []).map((u) => ({
          id: u.id,
          name: u.name,
          category: u.category,
          status: 'manual' as const,
          detail: u.filledFields.join(' · '),
        })),
        ...(breakdown?.pendingItems || []).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          status: 'pending' as const,
          detail: `Mancano: ${p.missingFields.map((f) => FIELD_LABELS[f] || f).join(', ')}`,
        })),
      ];

      let currentByCategory = breakdown?.byCategory
        ? {
            Armi: { ...breakdown.byCategory.Armi, aiDone: 0 },
            Armature: { ...breakdown.byCategory.Armature, aiDone: 0 },
            Oggetti: { ...breakdown.byCategory.Oggetti, aiDone: 0 },
          }
        : undefined;

      let totalAiUpdated = 0;
      let totalSheetsUpdated = initialSheetsUpdated;
      let totalBpUpdated = initialBpUpdated;

      if (!runAiBatches) {
        setEquipProgress({
          phase: 'done',
          totalDbItems,
          alreadyComplete,
          totalAi: incompleteIds.length,
          doneAi: 0,
          deterministicUpdated,
          createdFromSheets,
          aiUpdated: 0,
          sheetsUpdated: totalSheetsUpdated,
          backpackItemsUpdated: totalBpUpdated,
          byCategory: currentByCategory,
          missingFieldsCount: breakdown?.missingFieldsCount,
          trackedItems,
          message:
            incompleteIds.length > 0
              ? `Scansione completata: ${deterministicUpdated} da Manuali, ${incompleteIds.length} elementi pronti per l'IA.`
              : 'Tutti gli elementi del database sono già completi!',
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        }
        triggerBootstrapReload();
        toast({
          title: 'Analisi & Manuali Completati',
          description: `${deterministicUpdated} aggiornati da Manuali, ${incompleteIds.length} ancora incompleti.`,
        });
        return;
      }

      const batchErrors: Array<{
        batchIndex: number;
        status: number;
        errorCode?: string;
        itemNames?: string[];
        error: string;
      }> = [];
      let totalBatches = 0;

      if (incompleteIds.length > 0) {
        setEquipProgress({
          phase: 'ai',
          totalDbItems,
          alreadyComplete,
          totalAi: incompleteIds.length,
          doneAi: 0,
          deterministicUpdated,
          createdFromSheets,
          aiUpdated: 0,
          sheetsUpdated: totalSheetsUpdated,
          backpackItemsUpdated: totalBpUpdated,
          byCategory: currentByCategory,
          missingFieldsCount: breakdown?.missingFieldsCount,
          trackedItems,
          message: `Popolamento IA di ${incompleteIds.length} elementi incompleti...`,
        });

        const batchSize = 4;
        const batchDelayMs = 2500;
        totalBatches = Math.ceil(incompleteIds.length / batchSize);

        for (let i = 0; i < incompleteIds.length; i += batchSize) {
          const batchIndex = Math.floor(i / batchSize) + 1;
          if (i > 0) {
            setEquipProgress((prev) => ({
              ...prev,
              message: `Pausa di sicurezza tra i lotti per evitare limiti API (lotto ${batchIndex}/${totalBatches})...`,
            }));
            await new Promise((resolve) => setTimeout(resolve, batchDelayMs));
          }

          const chunk = incompleteIds.slice(i, i + batchSize);
          let batchJson: any = null;
          let lastErrorMsg = 'Errore durante il popolamento IA del lotto.';
          let lastStatus = 0;
          let lastErrorCode: string | undefined;
          let lastItemNames: string[] | undefined;

          for (let retry = 0; retry < 3; retry++) {
            let batchRes: Response;
            try {
              batchRes = await fetch('/api/ai/populate-missing-equipment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'process-batch',
                  campaignId: campaign.id,
                  itemIds: chunk,
                }),
              });
            } catch (netErr: any) {
              lastStatus = 0;
              lastErrorCode = 'NETWORK_ERROR';
              lastErrorMsg = `Errore di rete durante il lotto ${batchIndex}/${totalBatches}: ${netErr?.message || String(netErr)}`;
              if (retry === 2) break;
              const waitSec = retry === 0 ? 5 : 10;
              setEquipProgress((prev) => ({
                ...prev,
                message: `Errore di rete nel lotto ${batchIndex}/${totalBatches}, nuovo tentativo tra ${waitSec}s...`,
              }));
              await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
              continue;
            }

            lastStatus = batchRes.status;
            const parsedJson = await parseApiJsonSafe(batchRes);
            if (batchRes.ok && parsedJson?.success && parsedJson?.data) {
              batchJson = parsedJson;
              break;
            }

            lastErrorCode = parsedJson?.errorCode ? String(parsedJson.errorCode) : undefined;
            lastItemNames = Array.isArray(parsedJson?.itemNames) ? parsedJson.itemNames.map(String) : undefined;
            lastErrorMsg = String(
              parsedJson?.error || `Errore durante il popolamento IA del lotto (HTTP ${batchRes.status}).`
            );

            const lowerErr = lastErrorMsg.toLowerCase();
            const isRateLimited =
              batchRes.status === 429 ||
              Boolean(parsedJson?.rateLimited) ||
              lastErrorCode === 'RATE_LIMIT_429' ||
              lowerErr.includes('429') ||
              lowerErr.includes('quota') ||
              lowerErr.includes('rate');

            const isTransient =
              isRateLimited ||
              batchRes.status === 503 ||
              Boolean(parsedJson?.transient) ||
              lastErrorCode === 'OVERLOAD_503' ||
              lastErrorCode === 'INVALID_JSON' ||
              lowerErr.includes('503') ||
              lowerErr.includes('sovraccarico') ||
              lowerErr.includes('high demand');

            if (!isTransient || retry === 2) {
              break;
            }

            const waitSec = isRateLimited ? (retry === 0 ? 15 : 30) : (retry === 0 ? 5 : 10);
            setEquipProgress((prev) => ({
              ...prev,
              message: isRateLimited
                ? `Limite richieste (429) sul lotto ${batchIndex}/${totalBatches}: attesa ${waitSec}s (tentativo ${retry + 2}/3)...`
                : `Errore temporaneo (${lastErrorCode || `HTTP ${batchRes.status}`}) sul lotto ${batchIndex}/${totalBatches}: riprovo tra ${waitSec}s...`,
            }));
            await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
          }

          const doneCount = Math.min(i + chunk.length, incompleteIds.length);
          if (!batchJson) {
            const fallbackNames =
              lastItemNames && lastItemNames.length > 0
                ? lastItemNames
                : chunk
                    .map((id) => trackedItems.find((t) => t.id === id)?.name)
                    .filter((n): n is string => Boolean(n));
            batchErrors.push({
              batchIndex,
              status: lastStatus,
              errorCode: lastErrorCode,
              itemNames: fallbackNames,
              error: lastErrorMsg,
            });
            const namesSuffix = fallbackNames.length > 0 ? ` [${fallbackNames.join(', ')}]` : '';
            appendDiagLog(
              `POPOLA-EQUIP ERRORE lotto ${batchIndex}/${totalBatches}${namesSuffix} (HTTP ${lastStatus || 'n/d'}${lastErrorCode ? `, ${lastErrorCode}` : ''}): ${lastErrorMsg}`
            );
            setEquipProgress({
              phase: 'ai',
              totalDbItems,
              alreadyComplete: alreadyComplete + totalAiUpdated,
              totalAi: incompleteIds.length,
              doneAi: doneCount,
              deterministicUpdated,
              createdFromSheets,
              aiUpdated: totalAiUpdated,
              sheetsUpdated: totalSheetsUpdated,
              backpackItemsUpdated: totalBpUpdated,
              byCategory: currentByCategory ? { ...currentByCategory } : undefined,
              missingFieldsCount: breakdown?.missingFieldsCount,
              trackedItems: [...trackedItems],
              message: `Lotto ${batchIndex}/${totalBatches} saltato per errore (${batchErrors.length} lotti falliti finora). Proseguo...`,
            });
            continue;
          }

          const batchUpdatedItems: Array<{
            id: string;
            name: string;
            category: 'Armi' | 'Armature' | 'Oggetti';
            filledFields: string[];
          }> = Array.isArray(batchJson.data.updatedItems) ? batchJson.data.updatedItems : [];

          const updatedMap = new Map(batchUpdatedItems.map((u) => [u.id, u]));
          for (let tIdx = 0; tIdx < trackedItems.length; tIdx++) {
            const hit = updatedMap.get(trackedItems[tIdx].id);
            if (hit) {
              trackedItems[tIdx] = {
                ...trackedItems[tIdx],
                status: 'ai',
                detail: hit.filledFields.join(' · '),
              };
            }
          }
          if (currentByCategory) {
            for (const hit of batchUpdatedItems) {
              const bucket = currentByCategory[hit.category];
              if (bucket) {
                bucket.aiDone += 1;
                bucket.pendingAi = Math.max(0, bucket.pendingAi - 1);
              }
            }
          }

          totalAiUpdated += Number(batchJson.data.updatedCount || 0);
          if (Number(batchJson.data.sheetsUpdated || 0) > 0) {
            totalSheetsUpdated = Math.max(totalSheetsUpdated, Number(batchJson.data.sheetsUpdated || 0));
          }
          if (Number(batchJson.data.backpackItemsUpdated || 0) > 0) {
            totalBpUpdated += Number(batchJson.data.backpackItemsUpdated || 0);
          }

          setEquipProgress({
            phase: 'ai',
            totalDbItems,
            alreadyComplete: alreadyComplete + totalAiUpdated,
            totalAi: incompleteIds.length,
            doneAi: doneCount,
            deterministicUpdated,
            createdFromSheets,
            aiUpdated: totalAiUpdated,
            sheetsUpdated: totalSheetsUpdated,
            backpackItemsUpdated: totalBpUpdated,
            byCategory: currentByCategory ? { ...currentByCategory } : undefined,
            missingFieldsCount: breakdown?.missingFieldsCount,
            trackedItems: [...trackedItems],
            message: `Elaborati ${doneCount} / ${incompleteIds.length} elementi${batchErrors.length > 0 ? ` (${batchErrors.length} lotti in errore)` : ''}...`,
          });
        }
      }

      const failedCount = batchErrors.length;
      const allBatchesFailed = totalBatches > 0 && failedCount === totalBatches;

      setEquipProgress({
        phase: allBatchesFailed ? 'error' : 'done',
        totalDbItems,
        alreadyComplete: alreadyComplete + totalAiUpdated,
        totalAi: incompleteIds.length,
        doneAi: incompleteIds.length,
        deterministicUpdated,
        createdFromSheets,
        aiUpdated: totalAiUpdated,
        sheetsUpdated: totalSheetsUpdated,
        backpackItemsUpdated: totalBpUpdated,
        byCategory: currentByCategory ? { ...currentByCategory } : undefined,
        missingFieldsCount: breakdown?.missingFieldsCount,
        trackedItems: [...trackedItems],
        message:
          failedCount === 0
            ? 'Popolamento e sincronizzazione schede completati!'
            : allBatchesFailed
              ? `Tutti i ${totalBatches} lotti IA hanno restituito errore. Controlla Output Diagnostico qui sotto.`
              : `Completato con ${failedCount} ${failedCount === 1 ? 'lotto in errore' : 'lotti in errore'} su ${totalBatches}. Controlla Output Diagnostico.`,
      });

      if (failedCount > 0) {
        appendDiagLog(
          `POPOLA-EQUIP RIEPILOGO: ${totalAiUpdated} aggiornati via IA, ${deterministicUpdated} da manuali, ${failedCount}/${totalBatches} lotti in errore.`
        );
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
      }
      triggerBootstrapReload();

      if (failedCount === 0) {
        toast({
          title: 'Dati Equipaggiamento Popolati!',
          description: `Aggiornati ${deterministicUpdated + totalAiUpdated} elementi nel DB e sincronizzate ${totalSheetsUpdated} schede PG.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: allBatchesFailed ? 'Popolamento IA fallito' : 'Popolamento completato con errori',
          description: `${deterministicUpdated + totalAiUpdated} aggiornati, ${failedCount}/${totalBatches} lotti in errore. Dettagli salvati in Output Diagnostico.`,
        });
      }
    } catch (err: any) {
      const msg = err?.message || 'Errore durante il popolamento dei dati.';
      appendDiagLog(`POPOLA-EQUIP ERRORE CRITICO: ${msg}`);
      setEquipProgress((prev) => ({
        ...prev,
        phase: 'error',
        message: msg,
      }));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
      }
      triggerBootstrapReload();
      toast({
        variant: 'destructive',
        title: 'Popolamento interrotto',
        description: `${msg} (Dettagli in Output Diagnostico)`,
      });
    } finally {
      setIsPopulatingEquip(false);
    }
  };

  const handleOptimizeDatabase = async () => {
    setIsOptimizing(true);
    try {
      const res = await actions.runVacuumAction();
      if (res.success && res.data) {
        setOptimizationResult(res.data);
        toast({
          title: 'Database Ottimizzato',
          description: 'Operazione VACUUM & ANALYZE completata con successo.',
        });
      } else {
        throw new Error(res.error || 'Impossibile ottimizzare il database.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore Ottimizzazione', description: e.message });
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleFormatAllTexts = async (onlyThisCampaign: boolean) => {
    setIsFormatting(true);
    try {
      const res = await actions.formatAllSavedTextsAction(onlyThisCampaign ? campaign.id : undefined);
      if (res.success && res.data) {
        setFormatStats(res.data);
        toast({
          title: 'Formattazione Completata',
          description: `Aggiornati ${res.data.totalUpdated} elementi su ${res.data.totalScanned} analizzati.`,
        });
      } else {
        throw new Error(res.error || 'Impossibile formattare i testi.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore Formattazione', description: e.message });
    } finally {
      setIsFormatting(false);
    }
  };

  const handleDeleteCampaign = async () => {
    setIsDeletingCampaign(true);
    try {
      const res = await actions.deleteCampaign(campaign.id);
      if (res.success) {
        toast({ title: 'Campagna Eliminata', description: 'Reindirizzamento alla pagina iniziale...' });
        window.location.href = '/';
      } else {
        throw new Error(res.error || 'Errore sconosciuto.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore', description: e.message });
    } finally {
      setIsDeletingCampaign(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Riga 1: Ottimizzazione DB + Formattazione Testi (2 colonne su desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <Card className="bg-card/75 border-amber-500/25 flex flex-col justify-between">
          <CardHeader className="p-4 sm:p-5 pb-3">
            <CardTitle className="text-base font-headline flex items-center gap-2 text-amber-300">
              <Database className="h-5 w-5 text-amber-400 shrink-0" />
              <span>Ottimizzazione SQLite (VACUUM &amp; ANALYZE)</span>
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Deframmenta il database SQLite, riordina gli indici e libera lo spazio residuo dopo eliminazioni o backup.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
            <Button
              type="button"
              onClick={handleOptimizeDatabase}
              disabled={isOptimizing}
              className="w-full h-10 text-xs font-semibold gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950"
            >
              {isOptimizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
              <span>Esegui VACUUM &amp; ANALYZE</span>
            </Button>

            {optimizationResult && (
              <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold text-amber-300">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Completata
                  </span>
                  <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                    {new Date(optimizationResult.optimizedAt).toLocaleTimeString('it-IT')}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-background/50 p-2 rounded border border-border/40">
                    <div className="text-[10px] text-muted-foreground uppercase">Prima</div>
                    <div className="font-mono tabular-nums font-bold mt-0.5">
                      {formatBytes(optimizationResult.sizeBefore)}
                    </div>
                  </div>
                  <div className="bg-background/50 p-2 rounded border border-border/40">
                    <div className="text-[10px] text-muted-foreground uppercase">Dopo</div>
                    <div className="font-mono tabular-nums font-bold mt-0.5">
                      {formatBytes(optimizationResult.sizeAfter)}
                    </div>
                  </div>
                  <div className="bg-background/50 p-2 rounded border border-border/40">
                    <div className="text-[10px] text-muted-foreground uppercase">Liberato</div>
                    <div className="font-mono tabular-nums font-bold text-emerald-400 mt-0.5">
                      {formatBytes(optimizationResult.spaceSaved)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-border/80 flex flex-col justify-between">
          <CardHeader className="p-4 sm:p-5 pb-3">
            <CardTitle className="text-base font-headline flex items-center gap-2 text-foreground">
              <Wand2 className="h-5 w-5 text-primary shrink-0" />
              <span>Formattazione Automatica Testi</span>
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Standardizza Markdown, spaziature, dialoghi narrativi (—) e punteggiatura su cronache, lore, archi e regole già salvati.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                type="button"
                onClick={() => handleFormatAllTexts(true)}
                disabled={isFormatting}
                className="flex-1 h-10 text-xs font-semibold gap-1.5"
              >
                {isFormatting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                <span>Solo Campagna Attuale</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleFormatAllTexts(false)}
                disabled={isFormatting}
                className="flex-1 h-10 text-xs font-semibold gap-1.5"
              >
                {isFormatting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>Tutto il Database</span>
              </Button>
            </div>

            {formatStats && (
              <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold text-emerald-300">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" /> Formattazione completata
                  </span>
                  <span className="font-mono tabular-nums text-[11px]">
                    {formatStats.totalUpdated} / {formatStats.totalScanned}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-muted-foreground font-mono tabular-nums">
                  <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                    Lore: <strong className="text-foreground">{formatStats.loreUpdated}</strong>
                  </div>
                  <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                    Quest: <strong className="text-foreground">{formatStats.sessionsUpdated}</strong>
                  </div>
                  <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                    Archi: <strong className="text-foreground">{formatStats.arcsUpdated}</strong>
                  </div>
                  <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                    Regole: <strong className="text-foreground">{formatStats.rulesUpdated}</strong>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Riga 1.5: Popolamento Massivo Dati Mancanti Equipaggiamento (Kg, Padronanze 5e & Sync Schede) */}
      <Card className="bg-card/75 border-emerald-500/30">
        <CardHeader className="p-4 sm:p-5 pb-3">
          <CardTitle className="text-base font-headline flex items-center gap-2 text-emerald-300">
            <Scale className="h-5 w-5 text-emerald-400 shrink-0" />
            <span>Popola Dati Mancanti Equipaggiamento (Kg, Padronanze 5e &amp; Schede)</span>
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            Completa automaticamente pesi in Kg, Padronanze delle armi 5e (2024), costi, danni/CA e descrizioni mancanti su tutti gli oggetti, armi e armature salvati (inclusi quelli importati da un backup) e li sincronizza subito con Zaini e Schede Personaggio.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              onClick={() => handlePopulateMissingEquipment(true)}
              disabled={isPopulatingEquip || isMigrating || isReconstructing}
              className="w-full sm:w-auto h-10 px-5 text-xs font-semibold gap-2 bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              {isPopulatingEquip ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>
                {isPopulatingEquip
                  ? 'Popolamento in corso...'
                  : equipProgress.phase === 'error'
                    ? 'Riprendi Popolamento Rimanenti (DB + Schede)'
                    : 'Popola Tutti i Dati Mancanti (DB + Schede)'}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => handlePopulateMissingEquipment(false)}
              disabled={isPopulatingEquip || isMigrating || isReconstructing}
              className="w-full sm:w-auto h-10 px-4 text-xs font-semibold gap-2 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
            >
              <BookMarked className="h-4 w-4" />
              <span>Solo Analisi &amp; Manuali (Senza IA)</span>
            </Button>
          </div>

          {equipProgress.phase !== 'idle' && (
            <div
              className={`p-3 rounded-lg border space-y-3 text-xs ${
                equipProgress.phase === 'error'
                  ? 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                <span className="flex items-center gap-1.5">
                  {equipProgress.phase === 'done' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : equipProgress.phase === 'error' ? (
                    <AlertCircle className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  )}
                  {equipProgress.message}
                </span>
                {equipProgress.totalAi > 0 && (
                  <span className="font-mono tabular-nums text-[11px]">
                    Coda IA: {equipProgress.doneAi} / {equipProgress.totalAi}
                  </span>
                )}
              </div>

              {equipProgress.totalAi > 0 && (
                <div className="w-full h-1.5 rounded bg-background/60 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((equipProgress.doneAi / Math.max(1, equipProgress.totalAi)) * 100))}%`,
                    }}
                  />
                </div>
              )}

              {equipProgress.totalDbItems > 0 && (
                <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 bg-background/40 px-2.5 py-1.5 rounded border border-border/30">
                  <span>
                    Totale nel DB: <strong className="text-foreground">{equipProgress.totalDbItems}</strong>
                  </span>
                  <span>
                    Già completi: <strong className="text-emerald-300">{equipProgress.alreadyComplete}</strong>
                  </span>
                  <span>
                    Da completare con IA: <strong className="text-amber-300">{equipProgress.totalAi}</strong>
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono tabular-nums">
                <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                  Da Manuali: <strong className="text-foreground">{equipProgress.deterministicUpdated}</strong>
                </div>
                <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                  Da IA: <strong className="text-foreground">{equipProgress.aiUpdated}</strong>
                </div>
                <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                  Nuovi da Schede: <strong className="text-foreground">{equipProgress.createdFromSheets}</strong>
                </div>
                <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                  Zaini Sync: <strong className="text-foreground">{equipProgress.backpackItemsUpdated}</strong>
                </div>
                <div className="bg-background/50 px-2 py-1 rounded border border-border/30">
                  Schede PG Sync: <strong className="text-foreground">{equipProgress.sheetsUpdated}</strong>
                </div>
              </div>

              {equipProgress.byCategory && (
                <div className="space-y-2 pt-1 border-t border-border/30">
                  <div className="text-[11px] font-semibold text-foreground/90">
                    Suddivisione per Categoria
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    {(['Armi', 'Armature', 'Oggetti'] as const).map((cat) => {
                      const stats = equipProgress.byCategory![cat];
                      return (
                        <div
                          key={cat}
                          className="bg-background/60 px-2.5 py-2 rounded border border-border/40 flex flex-col gap-0.5"
                        >
                          <div className="flex items-center justify-between font-semibold text-foreground">
                            <span>{cat}</span>
                            <span className="font-mono">{stats.total} tot.</span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                            <span className="text-emerald-300">
                              Manuali: {stats.manual} · IA: {stats.aiDone}
                            </span>
                            <span className={stats.pendingAi > 0 ? 'text-amber-300' : 'text-emerald-400'}>
                              In coda: {stats.pendingAi}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {equipProgress.missingFieldsCount && (
                <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                  <span className="bg-background/50 px-2 py-0.5 rounded border border-border/30">
                    Pesi Kg mancanti: <strong>{equipProgress.missingFieldsCount.weight}</strong>
                  </span>
                  <span className="bg-background/50 px-2 py-0.5 rounded border border-border/30">
                    Padronanze 5e: <strong>{equipProgress.missingFieldsCount.mastery}</strong>
                  </span>
                  <span className="bg-background/50 px-2 py-0.5 rounded border border-border/30">
                    Danni/CA: <strong>{equipProgress.missingFieldsCount.damage}</strong>
                  </span>
                  <span className="bg-background/50 px-2 py-0.5 rounded border border-border/30">
                    Costi: <strong>{equipProgress.missingFieldsCount.cost}</strong>
                  </span>
                  <span className="bg-background/50 px-2 py-0.5 rounded border border-border/30">
                    Descrizioni: <strong>{equipProgress.missingFieldsCount.description}</strong>
                  </span>
                </div>
              )}

              {equipProgress.trackedItems && equipProgress.trackedItems.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-border/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEquipDetails((v) => !v)}
                      className="text-[11px] font-semibold underline underline-offset-2 text-emerald-300 hover:text-emerald-200"
                    >
                      {showEquipDetails
                        ? `Nascondi elenco elementi (${equipProgress.trackedItems.length})`
                        : `Mostra elenco elementi (${equipProgress.trackedItems.length})`}
                    </button>

                    {showEquipDetails && (
                      <div className="flex flex-wrap gap-1">
                        {(['Tutte', 'Armi', 'Armature', 'Oggetti'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setEquipCategoryFilter(tab)}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                              equipCategoryFilter === tab
                                ? 'bg-emerald-600 text-white border-emerald-500'
                                : 'bg-background/60 text-muted-foreground border-border/40 hover:text-foreground'
                            }`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {showEquipDetails && (
                    <div className="max-h-64 overflow-y-auto space-y-1 pr-1 bg-background/50 p-2 rounded border border-border/30">
                      {equipProgress.trackedItems
                        .filter(
                          (item) => equipCategoryFilter === 'Tutte' || item.category === equipCategoryFilter
                        )
                        .slice(0, 120)
                        .map((item) => (
                          <div
                            key={`${item.status}-${item.id}`}
                            className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded bg-background/70 border border-border/20 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                  item.status === 'manual'
                                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                                    : item.status === 'ai'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {item.status === 'manual'
                                  ? 'Manuale'
                                  : item.status === 'ai'
                                    ? 'IA'
                                    : 'In coda'}
                              </span>
                              <span className="text-[10px] text-muted-foreground shrink-0">
                                [{item.category}]
                              </span>
                              <span className="font-semibold text-foreground truncate">{item.name}</span>
                            </div>
                            <span className="text-[10px] text-muted-foreground truncate max-w-xs">
                              {item.detail}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Riga 2: Consolidamento Unificato + Azioni Collegamento & Ricostruzione IA */}
      <Card className="bg-card/75 border-border/80">
        <CardHeader className="p-4 sm:p-5 pb-3">
          <CardTitle className="text-base font-headline flex items-center gap-2 text-foreground">
            <Database className="h-5 w-5 text-rose-400 shrink-0" />
            <span>Consolidamento &amp; Riparazione Compendio</span>
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            Migra i dati dai file JSON di sistema nel database unificato, collega automaticamente le entità alle sessioni esistenti o ricostruisci elementi mancanti tramite IA.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isMigrating || isReconstructing}
                  className="h-11 text-xs font-semibold gap-2 border-rose-500/40 text-rose-300 hover:bg-rose-500/10"
                >
                  {isMigrating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
                  <span>Consolidamento Dati JSON</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="w-[95vw] max-w-md">
                <AlertDialogHeader>
                  <AlertDialogTitle>Consolidare tutti i dati nel database?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Copia mostri, oggetti, magie e abilità dai file JSON di sistema nel database SQLite evitando duplicati per nome.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annulla</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={async () => {
                      setIsMigrating(true);
                      setMigrationLogs('Esecuzione migrazione in corso...\nAttendere prego...');
                      try {
                        const res = await actions.consolidateAllDataToDbAction();
                        setMigrationLogs(res.data?.logOutput || res.error || 'Operazione completata.');
                        if (res.success) {
                          toast({ title: 'Migrazione completata!', description: res.data?.message });
                        } else {
                          toast({
                            variant: 'destructive',
                            title: 'Errore migrazione',
                            description: res.error || 'Errore sconosciuto.',
                          });
                        }
                      } catch (err: any) {
                        setMigrationLogs(`[ERRORE]: ${err.message}`);
                        toast({ variant: 'destructive', title: 'Errore', description: err.message });
                      } finally {
                        setIsMigrating(false);
                      }
                    }}
                  >
                    Procedi con la Migrazione
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <Button
              type="button"
              variant="outline"
              disabled={isMigrating || isReconstructing}
              className="h-11 text-xs font-semibold gap-2 border-amber-500/40 text-amber-300 hover:bg-amber-500/10"
              onClick={async () => {
                setIsMigrating(true);
                setMigrationLogs('Analisi sessioni e collegamento entità in corso...');
                try {
                  const res = await actions.linkExistingQuestsToEntitiesAction(campaign.id);
                  if (res.success) {
                    toast({ title: 'Collegamento completato', description: res.data?.message });
                    setMigrationLogs(res.data?.message || 'Operazione completata.');
                  } else {
                    toast({
                      variant: 'destructive',
                      title: 'Errore collegamento',
                      description: res.error || 'Errore sconosciuto.',
                    });
                    setMigrationLogs(`Errore: ${res.error}`);
                  }
                } catch (err: any) {
                  setMigrationLogs(`[ERRORE]: ${err.message}`);
                  toast({ variant: 'destructive', title: 'Errore', description: err.message });
                } finally {
                  setIsMigrating(false);
                }
              }}
            >
              {isMigrating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
              <span>Collega Quest alle Entità</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={isMigrating || isReconstructing}
              className="h-11 text-xs font-semibold gap-2 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
              onClick={async () => {
                setIsReconstructing(true);
                toast({
                  title: 'Analisi IA in corso...',
                  description: 'Scansione testi e ricostruzione compendio.',
                });
                try {
                  const res = await actions.reconstructCompendiumFromCampaignAction(campaign.id);
                  if (res.success && res.data) {
                    appendDiagLog(`RICOSTRUISCI-COMPENDIO OK: ${res.data.message}`);
                    toast({ title: 'Ricostruzione completata', description: res.data.message });
                    setTimeout(() => window.location.reload(), 1800);
                  } else {
                    const errMsg = res.error || 'Errore sconosciuto.';
                    appendDiagLog(`RICOSTRUISCI-COMPENDIO ERRORE: ${errMsg}`);
                    toast({
                      variant: 'destructive',
                      title: 'Errore ricostruzione',
                      description: `${errMsg} (Dettagli in Output Diagnostico)`,
                    });
                  }
                } catch (err: any) {
                  const errMsg = err?.message || String(err);
                  appendDiagLog(`RICOSTRUISCI-COMPENDIO ERRORE CRITICO: ${errMsg}`);
                  toast({
                    variant: 'destructive',
                    title: 'Errore critico',
                    description: `${errMsg} (Dettagli in Output Diagnostico)`,
                  });
                } finally {
                  setIsReconstructing(false);
                }
              }}
            >
              {isReconstructing ? <Loader2 className="h-4 w-4 animate-spin" /> : <BrainCircuit className="h-4 w-4" />}
              <span>Ricostruisci Compendio (IA)</span>
            </Button>
          </div>

          {migrationLogs && (
            <div className="space-y-2 border-t border-border/50 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5 font-mono">
                  <Terminal className="h-3.5 w-3.5 text-amber-400" /> Output Diagnostico
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs gap-1.5"
                  onClick={() => {
                    navigator.clipboard.writeText(migrationLogs);
                    setCopiedLogs(true);
                    toast({ title: 'Log copiato negli appunti' });
                    setTimeout(() => setCopiedLogs(false), 2500);
                  }}
                >
                  {copiedLogs ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedLogs ? 'Copiato' : 'Copia Log'}</span>
                </Button>
              </div>
              <textarea
                readOnly
                value={migrationLogs}
                className="w-full h-44 p-3 bg-stone-950 font-mono text-[11px] text-emerald-400 border border-stone-800 rounded-lg resize-y focus:outline-none select-all leading-relaxed"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Riga 3: Zona Pericolo (Ripristino selettivo + Eliminazione Campagna) */}
      <Card className="bg-rose-950/10 border border-rose-900/40">
        <CardHeader className="p-4 sm:p-5 pb-3">
          <CardTitle className="text-base font-headline flex items-center gap-2 text-rose-200">
            <AlertCircle className="h-5 w-5 text-rose-500 shrink-0" />
            <span>Zona Pericolo: Ripristino Selettivo &amp; Eliminazione Campagna</span>
          </CardTitle>
          <CardDescription className="text-xs text-rose-300/75">
            Seleziona specifiche categorie da svuotare oppure elimina definitivamente l&apos;intera campagna attiva. Operazioni irreversibili.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 pt-0 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {[
              { id: 'magicItems', label: 'Armeria & Oggetti', icon: Sword },
              { id: 'monsters', label: 'Bestiario', icon: Skull },
              { id: 'npcs', label: 'Anagrafe PNG', icon: UserCircle },
              { id: 'spells', label: 'Incantesimi', icon: Wand },
              { id: 'skills', label: 'Abilità', icon: BrainCircuit },
              { id: 'players', label: 'Eroi & Personaggi', icon: ShieldCheck },
              { id: 'shops', label: 'Botteghe', icon: Store },
              { id: 'locations', label: 'Luoghi', icon: MapPin },
              { id: 'combats', label: 'Arena (Scontri)', icon: Sword },
              { id: 'lore', label: 'Lore & Archivio', icon: BookMarked },
              { id: 'rules', label: 'Regole Homebrew', icon: Hammer },
              { id: 'sessions', label: 'Sessioni & Cronache', icon: Library },
            ].map((target) => (
              <div
                key={target.id}
                className="flex items-center space-x-2.5 bg-rose-950/20 px-3 py-2.5 rounded-lg border border-rose-900/25 hover:bg-rose-950/35 transition-colors"
              >
                <Checkbox
                  id={`reset-${target.id}`}
                  checked={!!resetTargets[target.id as keyof ResetTargets]}
                  onCheckedChange={(checked) =>
                    setResetTargets((prev) => ({ ...prev, [target.id]: !!checked }))
                  }
                  className="border-rose-500/50 data-[state=checked]:bg-rose-500 data-[state=checked]:text-white"
                />
                <Label
                  htmlFor={`reset-${target.id}`}
                  className="flex items-center gap-2 cursor-pointer text-xs font-medium text-rose-100/90 flex-1"
                >
                  <target.icon className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  <span className="truncate">{target.label}</span>
                </Label>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-rose-900/30">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="destructive"
                  className="h-10 text-xs font-semibold gap-2 bg-rose-600 hover:bg-rose-700 text-white"
                  disabled={Object.values(resetTargets).every((v) => !v) || isMigrating}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Svuota Categorie Selezionate</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="w-[95vw] max-w-md border-rose-900/50 bg-stone-950">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-rose-400">Conferma Svuotamento Selettivo</AlertDialogTitle>
                  <AlertDialogDescription className="text-stone-300">
                    Eliminerai definitivamente tutte le categorie selezionate per{' '}
                    <span className="font-bold text-white">&quot;{campaign.name}&quot;</span>. Procedere?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="bg-stone-900 border-stone-800 text-stone-400">Annulla</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-rose-600 hover:bg-rose-700 text-white"
                    onClick={async () => {
                      setIsMigrating(true);
                      try {
                        const res = await actions.resetCampaignSystemAction(campaign.id, resetTargets);
                        if (res.success) {
                          const counts = (res.data?.counts || {}) as Record<string, number>;
                          const details = Object.entries(counts)
                            .filter(([, v]) => Number(v) > 0)
                            .map(([k, v]) => `${v} ${k}`)
                            .join(', ');
                          toast({
                            title: 'Ripulitura completata',
                            description: details ? `Rimossi: ${details}` : 'Dati selezionati rimossi.',
                          });
                          setResetTargets({});
                          window.location.reload();
                        } else {
                          toast({
                            variant: 'destructive',
                            title: 'Errore ripulitura',
                            description: res.error || 'Errore sconosciuto.',
                          });
                        }
                      } catch (err: any) {
                        toast({ variant: 'destructive', title: 'Errore critico', description: err.message });
                      } finally {
                        setIsMigrating(false);
                      }
                    }}
                  >
                    Sì, Elimina Categorie
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isDeletingCampaign}
                  className="h-10 text-xs font-semibold gap-2 border-destructive/50 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                >
                  {isDeletingCampaign ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  <span>Elimina Intera Campagna</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="w-[95vw] max-w-md">
                <AlertDialogHeader>
                  <AlertDialogTitle>Eliminare definitivamente questa campagna?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Tutti i progressi, mappe, PNG e cronache di <strong className="text-foreground">{campaign.name}</strong> andranno persi per sempre.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annulla</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteCampaign} className="bg-destructive text-destructive-foreground">
                    Elimina Definitivamente
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
