'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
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
  CheckCircle2,
  FileText,
  FileUp,
  Image as ImageIcon,
  Link2,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { triggerBootstrapReload } from '@/lib/platform/actions-adapter';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';

export function SystemAssetsTools({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();
  const [isRestoringImages, setIsRestoringImages] = useState(false);
  const [isRelinking, setIsRelinking] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [imageRestoreProgress, setImageRestoreProgress] = useState<{
    current: number;
    total: number;
    message: string;
  } | null>(null);

  const notifyAssetsAndDataUpdated = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dnd-assets-updated'));
      window.dispatchEvent(new CustomEvent('dnd-data-updated'));
    }
    triggerBootstrapReload();
    onChanged?.();
  };

  const uploadAssetChunk = async (chunk: { name: string; content: string }[]): Promise<number> => {
    if (isStandaloneMobileRuntime()) {
      const res: any = await actions.uploadBatchImages(chunk);
      if (!res?.success) {
        throw new Error(res?.error || 'Errore caricamento immagini su dispositivo.');
      }
      const savedCount =
        Number(res?.data?.count ?? res?.data?.paths?.length ?? res?.count ?? res?.paths?.length ?? 0);
      if (chunk.length > 0 && savedCount === 0) {
        throw new Error('Nessuna immagine valida salvata dal blocco.');
      }
      return savedCount;
    }

    const res = await fetch('/api/backup/assets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify({ images: chunk }),
    });

    const rawText = await res.text();
    let parsed: any = null;
    try {
      parsed = rawText && rawText.trim() ? JSON.parse(rawText) : null;
    } catch {
      const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
      throw new Error(`Risposta non valida dal server (HTTP ${res.status})${snippet ? `: ${snippet}` : ''}`);
    }
    if (!res.ok || !parsed?.success) {
      throw new Error(parsed?.error || `Errore caricamento immagini (HTTP ${res.status}).`);
    }
    const savedCount = Number(parsed?.count ?? parsed?.paths?.length ?? parsed?.data?.count ?? parsed?.data?.paths?.length ?? 0);
    if (chunk.length > 0 && savedCount === 0) {
      throw new Error('Il server non ha salvato alcuna immagine valida dal pacchetto.');
    }
    return savedCount;
  };

  const handleLargeJsonAssetsRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsRestoringImages(true);
    setImageRestoreProgress({ current: 0, total: 100, message: 'Lettura file JSON di backup...' });

    try {
      const text = await file.text();
      setImageRestoreProgress({ current: 10, total: 100, message: 'Analisi dati JSON...' });
      const data = JSON.parse(text);
      const rawAssetsList = data?.Assets || data?.assets || [];
      if (!Array.isArray(rawAssetsList) || rawAssetsList.length === 0) {
        throw new Error('Nessun asset trovato nel file JSON o formato non valido.');
      }

      const assetsList = rawAssetsList
        .map((item: any) => ({
          name: String(item?.name ?? item?.filename ?? item?.Name ?? '').trim(),
          content: String(item?.content ?? item?.dataUrl ?? item?.data ?? item?.Content ?? '').trim(),
        }))
        .filter((item) => item.name && item.content);

      if (assetsList.length === 0) {
        throw new Error('Il file JSON non contiene immagini con nome e contenuto validi.');
      }

      const chunkSize = 2;
      let uploaded = 0;
      const total = assetsList.length;

      for (let i = 0; i < assetsList.length; i += chunkSize) {
        const chunk = assetsList.slice(i, i + chunkSize);
        setImageRestoreProgress({
          current: Math.round(10 + (i / total) * 80),
          total: 100,
          message: `Caricamento immagini (${Math.min(i + chunkSize, total)}/${total})...`,
        });
        uploaded += await uploadAssetChunk(chunk);
      }

      if (uploaded === 0) {
        throw new Error('Nessuna immagine salvata dal backup.');
      }

      setImageRestoreProgress({ current: 94, total: 100, message: 'Ricollegamento immagini alle schede...' });
      let relinkedCount = 0;
      try {
        const relinkRes = await actions.relinkImagesAction();
        if (relinkRes?.success) {
          relinkedCount = Number(relinkRes?.data?.relinkedCount || 0);
        }
      } catch {}

      setImageRestoreProgress({ current: 100, total: 100, message: 'Ripristino immagini completato!' });
      toast({
        title: 'Backup Immagini Ripristinato',
        description:
          relinkedCount > 0
            ? `Caricate con successo ${uploaded} immagini e aggiornati ${relinkedCount} collegamenti.`
            : `Caricate con successo ${uploaded} immagini.`,
      });
      notifyAssetsAndDataUpdated();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Errore Ripristino Immagini', description: err.message });
    } finally {
      setIsRestoringImages(false);
      setTimeout(() => setImageRestoreProgress(null), 3000);
      e.target.value = '';
    }
  };

  const handleMultiFileImagesRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsRestoringImages(true);
    setImageRestoreProgress({ current: 0, total: 100, message: 'Preparazione file immagine...' });

    try {
      const fileArray = Array.from(files);
      const batchSize = 5;
      const total = fileArray.length;
      let uploaded = 0;

      for (let i = 0; i < total; i += batchSize) {
        const currentFiles = fileArray.slice(i, i + batchSize);
        setImageRestoreProgress({
          current: Math.round((i / total) * 85),
          total: 100,
          message: `Elaborazione file (${Math.min(i + batchSize, total)}/${total})...`,
        });

        const batchPayload: { name: string; content: string }[] = [];
        for (const file of currentFiles) {
          const base64Content = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error || new Error('Errore lettura file immagine.'));
            reader.readAsDataURL(file);
          });
          batchPayload.push({ name: file.name, content: base64Content });
        }

        uploaded += await uploadAssetChunk(batchPayload);
      }

      setImageRestoreProgress({ current: 94, total: 100, message: 'Ricollegamento immagini alle schede...' });
      try {
        await actions.relinkImagesAction();
      } catch {}

      setImageRestoreProgress({ current: 100, total: 100, message: 'Caricamento multiplo completato!' });
      toast({
        title: 'Immagini Caricate',
        description: `Caricati con successo ${uploaded} file immagine.`,
      });
      notifyAssetsAndDataUpdated();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Errore Caricamento', description: err.message });
    } finally {
      setIsRestoringImages(false);
      setTimeout(() => setImageRestoreProgress(null), 3000);
      e.target.value = '';
    }
  };

  const handleRelink = async () => {
    setIsRelinking(true);
    try {
      const res = await actions.relinkImagesAction();
      if (res.success) {
        toast({
          title: 'Scansione Completata',
          description: `Ricollegate ${res.data?.relinkedCount || 0} immagini alle schede.`,
        });
        notifyAssetsAndDataUpdated();
      } else {
        throw new Error(res.error || 'Errore sconosciuto.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore Ricollegamento', description: e.message });
    } finally {
      setIsRelinking(false);
    }
  };

  const handleDeleteAllImages = async () => {
    setIsDeletingAll(true);
    try {
      const res = await actions.deleteAllAssetFilesAction();
      if (res?.success) {
        toast({ title: 'Tutte le immagini rimosse (eccetto logo)' });
        notifyAssetsAndDataUpdated();
      } else {
        throw new Error(res?.error || 'Impossibile eliminare le immagini.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore Eliminazione', description: e.message });
    } finally {
      setIsDeletingAll(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="bg-card/75 border-border/80">
        <CardHeader className="p-4 sm:p-5 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-headline flex items-center gap-2 text-foreground">
                <ImageIcon className="h-5 w-5 text-sky-400 shrink-0" />
                <span>Caricamento, Ripristino &amp; Collegamento Immagini</span>
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Ripristina pacchetti JSON di backup a blocchi, carica più immagini in batch oppure ricollega automaticamente gli asset ai personaggi ed entità.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={handleRelink}
                disabled={isRelinking}
                className="h-9 px-3 text-xs font-semibold gap-1.5 border-amber-500/40 text-amber-300 hover:bg-amber-500/10"
              >
                {isRelinking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>Ricollega Dispersi</span>
              </Button>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isDeletingAll}
                    className="h-9 px-3 text-xs font-semibold gap-1.5"
                  >
                    {isDeletingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    <span>Elimina Tutto</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="w-[95vw] max-w-md">
                  <AlertDialogHeader>
                    <AlertDialogTitle>Eliminare tutte le immagini?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Rimuove tutte le immagini salvate dall&apos;utente nella cartella degli asset (eccetto le risorse protette di sistema). Azione irreversibile.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annulla</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteAllImages} className="bg-destructive text-destructive-foreground">
                      Conferma Eliminazione
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 pt-0 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg border border-border/60 bg-background/50 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="font-semibold text-sm flex items-center gap-2 text-foreground">
                  <FileText className="h-4 w-4 text-primary shrink-0" />
                  <span>Ripristina da JSON Backup Immagini</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Carica un file <code className="text-[11px] bg-muted px-1 py-0.5 rounded font-mono">dnd_backup-immagini-*.json</code> a blocchi evitando limiti di memoria o timeout.
                </p>
              </div>
              <div>
                <input
                  type="file"
                  id="json-assets-restore"
                  accept=".json"
                  className="hidden"
                  onChange={handleLargeJsonAssetsRestore}
                  disabled={isRestoringImages}
                />
                <Button asChild variant="outline" className="w-full h-10 text-xs font-semibold gap-2 border-primary/40 hover:bg-primary/10">
                  <label htmlFor="json-assets-restore" className="cursor-pointer">
                    {isRestoringImages ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    <span>Seleziona JSON Immagini</span>
                  </label>
                </Button>
              </div>
            </div>

            <div className="p-4 rounded-lg border border-border/60 bg-background/50 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="font-semibold text-sm flex items-center gap-2 text-foreground">
                  <ImageIcon className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>Caricamento Multiplo File (Batch)</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Seleziona più immagini dal dispositivo o PC (<code className="text-[11px] bg-muted px-1 py-0.5 rounded font-mono">.jpg, .png, .webp</code>) da importare insieme.
                </p>
              </div>
              <div>
                <input
                  type="file"
                  id="multifile-assets-restore"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleMultiFileImagesRestore}
                  disabled={isRestoringImages}
                />
                <Button asChild variant="outline" className="w-full h-10 text-xs font-semibold gap-2 border-sky-500/40 hover:bg-sky-500/10">
                  <label htmlFor="multifile-assets-restore" className="cursor-pointer">
                    {isRestoringImages ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                    <span>Seleziona File Immagine</span>
                  </label>
                </Button>
              </div>
            </div>
          </div>

          {imageRestoreProgress && (
            <div className="p-3.5 rounded-lg border border-primary/30 bg-primary/10 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-primary">
                  {isRestoringImages ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  )}
                  {imageRestoreProgress.message}
                </span>
                <span className="font-mono tabular-nums">{imageRestoreProgress.current}%</span>
              </div>
              <Progress value={imageRestoreProgress.current} className="h-2" />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
