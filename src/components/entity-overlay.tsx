'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { Save, X } from 'lucide-react';
import { NpcDetailCard, MagicItemDetailCard, MonsterDetailCard } from './ui/entity-detail-cards';
import { isPlayerMode } from '@/lib/pin-storage';
import { SendToBackpackDialog } from './send-to-backpack-dialog';
import type { PlayerCharacter } from '@/lib/types';

export function EntityOverlay({ entity, open, onOpenChange, onSave, campaignId, playerCharacters }: { 
    entity: any; 
    open: boolean; 
    onOpenChange: (open: boolean) => void;
    onSave: (entity: any) => void;
    campaignId?: string;
    playerCharacters?: PlayerCharacter[];
}) {
    const [playerMode, setPlayerMode] = useState(false);

    useEffect(() => {
        setPlayerMode(isPlayerMode());
        const handlePlayerModeChange = (e: any) => {
            setPlayerMode(Boolean(e.detail?.isPlayerMode));
        };
        window.addEventListener('dnd-player-mode-changed', handlePlayerModeChange);
        return () => window.removeEventListener('dnd-player-mode-changed', handlePlayerModeChange);
    }, []);

    if (!entity) return null;

    const isExisting = !!(entity.id || (entity.stats && entity.stats.id));
    const isItemEntity = entity.type === 'MagicItem' || entity.type === 'Weapon' || entity.type === 'Armor';
    const resolvedCampaignId = campaignId || entity.stats?.campaignId || entity.campaignId;
    const sendableItem = isItemEntity
        ? {
            ...(entity.stats || {}),
            name: entity.stats?.name || entity.name,
            type: entity.stats?.type || entity.type,
            rarity: entity.stats?.rarity || entity.rarity,
            cost: entity.stats?.cost || entity.cost,
            damage: entity.stats?.damage || entity.damage,
            armorClass: entity.stats?.armorClass || entity.armorClass,
            properties: entity.stats?.properties || entity.properties,
            attunement: entity.stats?.attunement || entity.attunement,
            description: entity.stats?.description || entity.description || '',
            imageUrl: entity.stats?.imageUrl || entity.imageUrl || null,
          }
        : null;

    const showItemSend = Boolean(isItemEntity && sendableItem && resolvedCampaignId && !playerMode);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="w-[95vw] max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain p-0 border-none bg-background/95 backdrop-blur-md shadow-2xl">
                <DialogTitle className="sr-only">{entity.name || 'Dettagli Entità'}</DialogTitle>
                <DialogDescription className="sr-only">Visualizzazione dettagli ed opzioni dell&apos;entità</DialogDescription>
                <div className="sticky top-0 right-0 z-50 flex justify-end p-2 pointer-events-none">
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => onOpenChange(false)}
                        className="h-8 w-8 rounded-full bg-background/50 hover:bg-background pointer-events-auto shadow-sm border"
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>
                
                <div className="px-6 pb-8 pt-2">
                    {entity.type === 'Npc' && <NpcDetailCard npc={entity} playerMode={playerMode} />}
                    {entity.type === 'MagicItem' && <MagicItemDetailCard item={entity} />}
                    {(entity.type === 'Monster' || entity.type === 'Weapon' || entity.type === 'Armor') && entity.type !== 'MagicItem' && entity.type !== 'Npc' && (
                        entity.type === 'Monster' ? <MonsterDetailCard monster={entity} /> : <MagicItemDetailCard item={entity} />
                    )}
                    
                    {((!isExisting && !playerMode) || showItemSend) && (
                        <div className="mt-8 pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-4 bg-muted/20 -mx-6 px-6 pb-6 rounded-b-lg">
                            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                                {!isExisting
                                    ? 'Questa entità non è ancora presente nel tuo Database permanente.'
                                    : 'Invia questo oggetto direttamente allo Zaino di un Eroe.'}
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                                {showItemSend && sendableItem && (
                                    <SendToBackpackDialog
                                        item={sendableItem}
                                        campaignId={resolvedCampaignId}
                                        playerCharacters={playerCharacters}
                                        variant="button"
                                        label="Invia a PG"
                                        className="w-full sm:w-auto"
                                    />
                                )}
                                {!isExisting && !playerMode && (
                                    <Button onClick={() => onSave(entity)} className="gap-2 w-full sm:w-auto shadow-lg shadow-primary/20">
                                        <Save className="h-4 w-4" /> Salva nel Database
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
