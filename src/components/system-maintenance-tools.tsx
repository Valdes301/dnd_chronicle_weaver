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
                    toast({ title: 'Ricostruzione completata', description: res.data.message });
                    setTimeout(() => window.location.reload(), 1800);
                  } else {
                    toast({
                      variant: 'destructive',
                      title: 'Errore ricostruzione',
                      description: res.error || 'Errore sconosciuto.',
                    });
                  }
                } catch (err: any) {
                  toast({ variant: 'destructive', title: 'Errore critico', description: err.message });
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
