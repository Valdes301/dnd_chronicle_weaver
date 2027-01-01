'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  ArchiveRestore,
  Clock,
  Download,
  FileJson,
  HardDriveDownload,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CharacterBackpackItem, PlayerCharacter } from '@/lib/types';
import type { RangerSheetData } from '@/lib/character-sheet-types';
import { saveBase64FileToDevice } from '@/lib/export-utils';
import { notifyExportSuccess } from '@/lib/export-notify';
import { useToast } from '@/hooks/use-toast';

export const CHARACTER_SHEET_BACKUP_FORMAT = 'tessitore-character-sheet-backup-v1';
const MAX_LOCAL_BACKUPS = 12;

export interface CharacterSheetBackupEntry {
  format: string;
  id: string;
  createdAt: string;
  label: string;
  characterName: string;
  className: string;
  level: number;
  characterMeta?: Partial<PlayerCharacter>;
  sheetData: RangerSheetData;
  backpackItems?: CharacterBackpackItem[];
}

function getBackupStorageKey(campaignId: string, characterId?: string | null, fallbackName?: string): string {
  const safeCampaign = (campaignId || 'default').trim();
  const charKey = (characterId || fallbackName || 'nuovo-pg')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_');
  return `dnd_sheet_backups_v1:${safeCampaign}:${charKey}`;
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < chunk.length; j++) {
      binary += String.fromCharCode(chunk[j]);
    }
  }
  return btoa(binary);
}

function formatBackupDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function parseImportedBackup(raw: any): {
  sheetData: Partial<RangerSheetData>;
  characterMeta?: Partial<PlayerCharacter>;
  backpackItems?: CharacterBackpackItem[];
  label?: string;
} | null {
  if (!raw || typeof raw !== 'object') return null;

  // 1. Formato ufficiale CharacterSheetBackupEntry
  if (raw.sheetData && typeof raw.sheetData === 'object' && raw.sheetData.header) {
    return {
      sheetData: raw.sheetData as Partial<RangerSheetData>,
      characterMeta: raw.characterMeta,
      backpackItems: Array.isArray(raw.backpackItems) ? raw.backpackItems : undefined,
      label: typeof raw.label === 'string' ? raw.label : undefined,
    };
  }

  // 2. PlayerCharacter esportato con sheetData stringificata
  if (typeof raw.sheetData === 'string' && raw.sheetData.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw.sheetData);
      if (parsed && typeof parsed === 'object' && parsed.header) {
        return {
          sheetData: parsed as Partial<RangerSheetData>,
          characterMeta: raw,
          backpackItems: Array.isArray(raw.backpackItems) ? raw.backpackItems : undefined,
          label: raw.name ? `Importato (${raw.name})` : undefined,
        };
      }
    } catch {}
  }

  // 3. RangerSheetData diretto
  if (raw.header && typeof raw.header === 'object' && raw.stats) {
    return {
      sheetData: raw as Partial<RangerSheetData>,
      label: raw.header?.characterName ? `Importato (${raw.header.characterName})` : undefined,
    };
  }

  return null;
}

interface SheetBackupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campaignId: string;
  character?: PlayerCharacter | null;
  currentData: RangerSheetData;
  zainoItems: CharacterBackpackItem[];
  onRestoreBackup: (payload: {
    sheetData: Partial<RangerSheetData>;
    characterMeta?: Partial<PlayerCharacter>;
    backpackItems?: CharacterBackpackItem[];
    restoreBackpack: boolean;
  }) => Promise<void> | void;
}

export function SheetBackupModal({
  open,
  onOpenChange,
  campaignId,
  character,
  currentData,
  zainoItems,
  onRestoreBackup,
}: SheetBackupModalProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [backups, setBackups] = useState<CharacterSheetBackupEntry[]>([]);
  const [customLabel, setCustomLabel] = useState('');
  const [restoreBackpackToo, setRestoreBackpackToo] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const charName =
    (currentData.header?.characterName || character?.name || 'Personaggio').trim() || 'Personaggio';
  const charClass =
    (currentData.header?.className || character?.class || 'Avventuriero').trim() || 'Avventuriero';
  const charLevel = Number(currentData.header?.level) || character?.level || 1;

  const storageKey = useMemo(
    () => getBackupStorageKey(campaignId, character?.id, charName),
    [campaignId, character?.id, charName]
  );

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setBackups([]);
        return;
      }
      const parsed = JSON.parse(raw);
      setBackups(Array.isArray(parsed) ? parsed : []);
    } catch {
      setBackups([]);
    }
  }, [open, storageKey]);

  const persistBackupsList = (next: CharacterSheetBackupEntry[]) => {
    const trimmed = next.slice(0, MAX_LOCAL_BACKUPS);
    setBackups(trimmed);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(trimmed));
      } catch {
        toast({
          variant: 'destructive',
          title: 'Spazio locale esaurito',
          description: 'Elimina qualche backup vecchio oppure esportalo su file .json.',
        });
      }
    }
  };

  const buildCurrentEntry = (labelOverride?: string): CharacterSheetBackupEntry => {
    const nowIso = new Date().toISOString();
    const clonedSheet = JSON.parse(JSON.stringify(currentData)) as RangerSheetData;
    const clonedBackpack = Array.isArray(zainoItems)
      ? (JSON.parse(JSON.stringify(zainoItems)) as CharacterBackpackItem[])
      : [];

    return {
      format: CHARACTER_SHEET_BACKUP_FORMAT,
      id: `bak_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: nowIso,
      label:
        (labelOverride || customLabel).trim() ||
        `Snapshot Liv. ${charLevel} • ${new Date().toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
        })}`,
      characterName: charName,
      className: charClass,
      level: charLevel,
      characterMeta: character
        ? {
            name: charName,
            race: currentData.header?.species || character.race,
            class: charClass,
            archetype: currentData.header?.specialization || character.archetype,
            level: charLevel,
            hitPoints: currentData.hp?.max ?? character.hitPoints,
            armorClass: currentData.armorClass ?? character.armorClass,
            background: currentData.header?.background || character.background,
            experiencePoints: parseInt(currentData.header?.xp || '0', 10) || character.experiencePoints,
          }
        : undefined,
      sheetData: clonedSheet,
      backpackItems: clonedBackpack,
    };
  };

  const handleCreateLocalBackup = () => {
    const entry = buildCurrentEntry();
    persistBackupsList([entry, ...backups]);
    setCustomLabel('');
    toast({
      title: 'Backup salvato sul dispositivo!',
      description: `"${entry.label}" per ${charName} (Liv. ${entry.level}).`,
    });
  };

  const handleExportEntryToJson = async (entry: CharacterSheetBackupEntry) => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const dateStr = entry.createdAt.slice(0, 10);
      const safeName = (entry.characterName || 'personaggio').replace(/\s+/g, '_');
      const jsonStr = JSON.stringify(entry, null, 2);
      const base64Data = utf8ToBase64(jsonStr);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const res = await saveBase64FileToDevice({
        filename: `Backup_${safeName}_Liv${entry.level}_${dateStr}.json`,
        mimeType: 'application/json',
        base64Data,
        blob,
      });
      notifyExportSuccess(toast, res, `Backup di ${entry.characterName} esportato!`);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore esportazione backup',
        description: err?.message || 'Impossibile salvare il file JSON.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleApplyRestore = async (
    sheetData: Partial<RangerSheetData>,
    characterMeta?: Partial<PlayerCharacter>,
    backpackItems?: CharacterBackpackItem[],
    sourceLabel?: string
  ) => {
    setIsRestoring(true);
    try {
      // Crea un salvataggio di sicurezza automatico dello stato attuale prima di sovrascrivere
      const preRestoreEntry = buildCurrentEntry(
        `Pre-ripristino (auto ${new Date().toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
        })})`
      );
      persistBackupsList([preRestoreEntry, ...backups]);

      await onRestoreBackup({
        sheetData,
        characterMeta,
        backpackItems,
        restoreBackpack: restoreBackpackToo && Boolean(backpackItems?.length),
      });

      toast({
        title: 'Backup ripristinato nella scheda!',
        description: `${sourceLabel ? `"${sourceLabel}" caricato. ` : ''}Controlla i dati e premi "Salva Scheda" per confermare sul server.`,
      });
      onOpenChange(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore durante il ripristino',
        description: err?.message || 'Impossibile ripristinare questo backup.',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const parsed = parseImportedBackup(json);
      if (!parsed) {
        toast({
          variant: 'destructive',
          title: 'File non valido',
          description: 'Il file selezionato non contiene un backup scheda valido.',
        });
        return;
      }
      await handleApplyRestore(
        parsed.sheetData,
        parsed.characterMeta,
        parsed.backpackItems,
        parsed.label || file.name
      );
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore lettura file JSON',
        description: err?.message || 'File JSON corrotto o illeggibile.',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[90vh] overflow-hidden flex flex-col p-0 bg-stone-950/95 border-amber-500/40 text-stone-100">
        <DialogHeader className="shrink-0 p-4 border-b border-border/60 bg-muted/15">
          <DialogTitle className="flex items-center gap-2 font-headline text-base sm:text-lg text-amber-200">
            <ShieldCheck className="h-5 w-5 text-amber-400 shrink-0" />
            <span>Backup Scheda — {charName}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground text-left">
            Salva snapshot rapidi su questo dispositivo oppure esporta/ripristina la scheda singola come file{' '}
            <code className="text-amber-300">.json</code> ({charClass} • Liv. {charLevel}).
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* AZIONI PRINCIPALI */}
          <div className="rounded-lg border border-amber-500/35 bg-amber-950/15 p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Etichetta opzionale (es. Prima dello scontro, Liv. 6)..."
                className="h-8 text-xs bg-background/80 flex-1"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleCreateLocalBackup}
                className="h-8 px-3 text-xs gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-semibold shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Crea Backup Rapido
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isExporting}
                onClick={() => void handleExportEntryToJson(buildCurrentEntry('Export manuale'))}
                className="h-8 text-xs gap-1.5 border-emerald-500/40 bg-emerald-950/25 text-emerald-200 hover:bg-emerald-900/45"
              >
                {isExporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <HardDriveDownload className="h-3.5 w-3.5" />
                )}
                Esporta Scheda Corrente (.json)
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isRestoring}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 text-xs gap-1.5 border-sky-500/40 bg-sky-950/25 text-sky-200 hover:bg-sky-900/45"
              >
                {isRestoring ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Ripristina da File (.json)
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] text-muted-foreground pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={restoreBackpackToo}
                onChange={(e) => setRestoreBackpackToo(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-500 rounded"
              />
              <span>
                Durante il ripristino prova a ricaricare anche gli oggetti di Zaino &amp; Casse salvati nel backup (se mancanti)
              </span>
            </label>
          </div>

          {/* ELENCO SNAPSHOT LOCALI */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-headline font-bold uppercase text-xs text-primary flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Snapshot salvati su questo dispositivo ({backups.length}/{MAX_LOCAL_BACKUPS})
              </span>
            </div>

            {backups.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border/60 bg-background/40 p-4 text-center text-muted-foreground text-xs">
                Nessuno snapshot locale ancora salvato per {charName}. Premi <strong>Crea Backup Rapido</strong> o esporta un file <code>.json</code>.
              </div>
            ) : (
              <div className="space-y-2">
                {backups.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-border/70 bg-card/60 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <FileJson className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        <span className="font-semibold text-foreground truncate">{entry.label}</span>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-500/40 text-amber-200">
                          Liv. {entry.level}
                        </Badge>
                        {Array.isArray(entry.backpackItems) && entry.backpackItems.length > 0 && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-border/70 text-muted-foreground">
                            {entry.backpackItems.length} in zaino/casse
                          </Badge>
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {formatBackupDate(entry.createdAt)} • {entry.className}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isRestoring}
                        onClick={() =>
                          void handleApplyRestore(
                            entry.sheetData,
                            entry.characterMeta,
                            entry.backpackItems,
                            entry.label
                          )
                        }
                        className="h-7 px-2 text-[11px] gap-1 border-sky-500/40 bg-sky-950/30 text-sky-200 hover:bg-sky-900/50"
                        title="Ripristina questa versione nella scheda"
                      >
                        <ArchiveRestore className="h-3 w-3" /> Ripristina
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isExporting}
                        onClick={() => void handleExportEntryToJson(entry)}
                        className="h-7 px-2 text-[11px] gap-1"
                        title="Scarica questo backup come file .json"
                      >
                        <Download className="h-3 w-3" /> JSON
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          persistBackupsList(backups.filter((b) => b.id !== entry.id));
                        }}
                        className="h-7 w-7 p-0 text-rose-400 hover:text-rose-300"
                        title="Elimina snapshot"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="shrink-0 p-3 border-t border-border/60 bg-muted/15">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="text-xs">
            Chiudi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
