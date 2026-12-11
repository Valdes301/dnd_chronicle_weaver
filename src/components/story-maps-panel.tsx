'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Loader2, Map as MapIcon, Pencil, Plus, Unlink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import type { CampaignMap } from '@/lib/types';
import { MapGenerator } from '@/components/map-generator';

interface StoryMapsPanelProps {
  campaignId: string;
  sessionId?: string | null;
  defaultAiPrompt?: string;
  maps: CampaignMap[];
  onMapsChange: (maps: CampaignMap[]) => void;
  onRefreshParent?: () => void;
}

export function StoryMapsPanel({
  campaignId,
  sessionId,
  defaultAiPrompt,
  maps,
  onMapsChange,
  onRefreshParent,
}: StoryMapsPanelProps) {
  const { toast } = useToast();
  const [studioOpen, setStudioOpen] = useState(false);
  const [editingMap, setEditingMap] = useState<CampaignMap | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [archiveMaps, setArchiveMaps] = useState<CampaignMap[]>([]);
  const [isLoadingArchive, setIsLoadingArchive] = useState(false);

  const loadArchive = useCallback(async () => {
    setIsLoadingArchive(true);
    try {
      const res = await actions.getCampaignMapsAction(campaignId);
      if (res.success && Array.isArray(res.data)) {
        setArchiveMaps(res.data);
      }
    } finally {
      setIsLoadingArchive(false);
    }
  }, [campaignId]);

  useEffect(() => {
    if (pickerOpen) {
      void loadArchive();
    }
  }, [pickerOpen, loadArchive]);

  const handleOpenCreate = () => {
    setEditingMap(null);
    setStudioOpen(true);
  };

  const handleOpenEdit = (map: CampaignMap) => {
    setEditingMap(map);
    setStudioOpen(true);
  };

  const handleMapSavedInStudio = (savedMap: CampaignMap) => {
    const exists = maps.some((m) => m.id === savedMap.id);
    const updated = exists
      ? maps.map((m) => (m.id === savedMap.id ? savedMap : m))
      : [savedMap, ...maps];
    onMapsChange(updated);
    setEditingMap(savedMap);
    onRefreshParent?.();
  };

  const handleLinkExisting = async (map: CampaignMap) => {
    if (sessionId) {
      const res = await actions.linkCampaignMapToSessionAction(map.id, sessionId);
      if (!res.success) {
        toast({
          variant: 'destructive',
          title: 'Errore collegamento',
          description: res.error || 'Impossibile collegare la mappa.',
        });
        return;
      }
    }
    if (!maps.some((m) => m.id === map.id)) {
      onMapsChange([{ ...map, sessionId: sessionId || null }, ...maps]);
    }
    setPickerOpen(false);
    onRefreshParent?.();
    toast({ title: 'Mappa collegata alla storia' });
  };

  const handleUnlink = async (mapId: string) => {
    if (sessionId) {
      const res = await actions.linkCampaignMapToSessionAction(mapId, null);
      if (!res.success) {
        toast({
          variant: 'destructive',
          title: 'Errore',
          description: res.error || 'Impossibile scollegare la mappa.',
        });
        return;
      }
    }
    onMapsChange(maps.filter((m) => m.id !== mapId));
    onRefreshParent?.();
    toast({ title: 'Mappa scollegata dalla storia' });
  };

  const attachedIds = new Set(maps.map((m) => m.id));
  const availableToLink = archiveMaps.filter((m) => !attachedIds.has(m.id));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapIcon className="w-4 h-4 text-primary shrink-0" />
          <h4 className="text-sm font-semibold text-foreground">
            Mappe della Storia ({maps.length})
          </h4>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5 whitespace-nowrap"
            onClick={() => setPickerOpen(true)}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Archivio
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs gap-1.5 whitespace-nowrap"
            onClick={handleOpenCreate}
          >
            <Plus className="w-3.5 h-3.5" />
            Crea Mappa
          </Button>
        </div>
      </div>

      {maps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/70 bg-background/40 p-4 text-center text-xs text-muted-foreground">
          Nessuna mappa collegata a questa storia. Usa <strong>Crea Mappa</strong> per disegnarla o generarla con l&apos;IA, oppure collega una mappa dall&apos;archivio.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {maps.map((m) => (
            <div
              key={m.id}
              className="rounded-lg border border-border/70 bg-card/70 overflow-hidden flex flex-col"
            >
              <div className="relative h-32 bg-slate-950 flex items-center justify-center overflow-hidden">
                {m.thumbnailDataUrl ? (
                  <img
                    src={m.thumbnailDataUrl}
                    alt={m.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <MapIcon className="w-8 h-8 text-muted-foreground/40" />
                )}
                <Badge variant="secondary" className="absolute top-2 left-2 text-[10px]">
                  {m.category}
                </Badge>
              </div>
              <div className="p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{m.title}</p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {m.width}×{m.height} px
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs gap-1"
                    onClick={() => handleOpenEdit(m)}
                  >
                    <Pencil className="w-3 h-3" />
                    Studio
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => void handleUnlink(m.id)}
                    title="Scollega dalla storia"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dialog Studio Mappe Integrato */}
      <Dialog open={studioOpen} onOpenChange={setStudioOpen}>
        <DialogContent className="max-w-[96vw] w-full max-h-[94vh] overflow-y-auto p-3 sm:p-5">
          <DialogHeader className="pb-2">
            <DialogTitle className="text-base sm:text-lg flex items-center gap-2">
              <MapIcon className="w-4 h-4 text-primary" />
              {editingMap ? `Modifica Mappa: ${editingMap.title}` : 'Nuova Mappa per la Storia'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Genera con IA o disegna a mano: al salvataggio la mappa resterà collegata a questa storia.
            </DialogDescription>
          </DialogHeader>
          <MapGenerator
            campaignId={campaignId}
            sessionId={sessionId ?? null}
            initialMap={editingMap}
            initialAiPrompt={!editingMap ? defaultAiPrompt : undefined}
            embedded
            onMapSaved={handleMapSavedInStudio}
          />
        </DialogContent>
      </Dialog>

      {/* Dialog Scelta Mappa dall'Archivio */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-2xl max-h-[82vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Collega Mappa dall&apos;Archivio</DialogTitle>
            <DialogDescription>
              Seleziona una mappa già esistente della campagna per associarla a questa storia.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto py-2">
            {isLoadingArchive ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : availableToLink.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Nessun&apos;altra mappa disponibile in archivio. Usa &quot;Crea Mappa&quot; per crearne una nuova.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availableToLink.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-border/70 bg-background/50 overflow-hidden flex flex-col"
                  >
                    <div className="relative h-28 bg-slate-950 flex items-center justify-center overflow-hidden">
                      {m.thumbnailDataUrl ? (
                        <img
                          src={m.thumbnailDataUrl}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <MapIcon className="w-7 h-7 text-muted-foreground/40" />
                      )}
                      <Badge variant="secondary" className="absolute top-2 left-2 text-[10px]">
                        {m.category}
                      </Badge>
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{m.title}</p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {m.width}×{m.height} px
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 text-xs shrink-0"
                        onClick={() => void handleLinkExisting(m)}
                      >
                        Collega
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
