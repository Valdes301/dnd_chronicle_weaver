'use client';

import { useState, useMemo } from 'react';
import type { CampaignWithRelations, TreasureItem, MagicItem } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Sparkles, Wand2, Trash2, Coins, Gem, Skull, Loader2, Pencil, Check, Package } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { Badge } from './ui/badge';
import { Separator } from './ui/separator';
import { ExperimentalCardGenerator } from './experimental-card-generator';
import { cn } from '@/lib/utils';
import { MarkdownRenderer } from './ui/markdown-renderer';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import * as actions from '@/lib/platform/client-actions';
import { SendToBackpackDialog } from './send-to-backpack-dialog';

type TreasureGeneratorProps = {
  campaign: CampaignWithRelations;
};

const LOOT_TYPES = [
    { id: 'Monete', label: 'Monete', icon: Coins },
    { id: 'Gioielli', label: 'Gioielli', icon: Gem },
    { id: 'Oggetti Magici', label: 'Magici', icon: Sparkles },
    { id: 'Maledetti', label: 'Maledetti', icon: Skull },
];

export function TreasureGenerator({ campaign }: TreasureGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [location, setLocation] = useState('Forziere in un Dungeon');
  const [valueType, setValueType] = useState<'Random (Scarso)' | 'Random (Medio)' | 'Random (Ricco)' | 'Specifico'>('Random (Medio)');
  const [specificGold, setSpecificGold] = useState<number>(500);
  const [allowedTypes, setAllowedTypes] = useState<string[]>(['Monete', 'Gioielli', 'Oggetti Magici']);
  const [quantity, setQuantity] = useState(3);

  const [tempLoot, setTempLoot] = useState<{ title: string; items: TreasureItem[] } | null>(null);
  const [editingIdx, setEditingIndex] = useState<number | null>(null);
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [savedIndices, setSavedIndices] = useState<Record<number, boolean>>({});
  
  const { toast } = useToast();
  const router = useRouter();

  const handleToggleType = (typeId: string) => {
    setAllowedTypes(prev => prev.includes(typeId) ? prev.filter(t => t !== typeId) : [...prev, typeId]);
  };

  const callTreasureApi = async (url: string, payload: Record<string, any>) => {
    if (isStandaloneMobileRuntime()) {
      if (url.includes('/api/treasure/generate')) {
        return actions.generateTreasureAction(payload);
      } else if (url.includes('/api/treasure/save')) {
        return actions.saveMagicItem({ ...payload.item, campaignId: payload.campaignId });
      }
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify(payload),
    });

    const rawText = await res.text();
    let parsed: any = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
      throw new Error(
        `Risposta non valida dal server (HTTP ${res.status})${snippet ? `: ${snippet}` : ''}`
      );
    }

    if (!res.ok || !parsed?.success) {
      throw new Error(parsed?.error || `Errore server (HTTP ${res.status})`);
    }
    return parsed;
  };

  const handleGenerate = async () => {
    if (allowedTypes.length === 0) {
        toast({ variant: 'destructive', title: "Seleziona almeno un tipo" });
        return;
    }

    setIsGenerating(true);
    setEditingIndex(null);
    setSavedIndices({});
    try {
      const result = await callTreasureApi('/api/treasure/generate', {
        location,
        valueType,
        specificGold: valueType === 'Specifico' ? specificGold : undefined,
        allowedTypes,
        quantity,
        campaignId: campaign.id,
        campaignSummary: campaign.summary || undefined,
      });

      if (!result.data) throw new Error(result.error || "Errore IA");

      setTempLoot(result.data);
      toast({ title: "Tesoro Generato!", description: `Ritrovamento: ${result.data.title}` });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Errore", description: error?.message || "Errore durante la generazione del tesoro." });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdateItem = (idx: number, updates: Partial<TreasureItem>) => {
    if (!tempLoot) return;
    const newItems = [...tempLoot.items];
    newItems[idx] = { ...newItems[idx], ...updates };
    setTempLoot({ ...tempLoot, items: newItems });
    setSavedIndices(prev => ({ ...prev, [idx]: false }));
  };

  const handleSaveToObjects = async (item: TreasureItem, idx: number) => {
    setSavingIdx(idx);
    try {
      await callTreasureApi('/api/treasure/save', {
        campaignId: campaign.id,
        item: {
          name: item.name,
          type: item.type,
          rarity: item.rarity,
          description: item.description,
          cost: item.cost,
          techType: item.techType,
        },
      });
      setSavedIndices(prev => ({ ...prev, [idx]: true }));
      toast({ title: "Salvato in Oggetti!", description: `${item.name} aggiunto alla sezione Oggetti.` });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
      }
      router.refresh();
    } catch (error: any) {
      toast({ variant: 'destructive', title: "Errore salvataggio", description: error?.message || "Impossibile salvare nella sezione Oggetti." });
    } finally {
      setSavingIdx(null);
    }
  };

  const itemsForGenerator = useMemo(() => {
    if (!tempLoot) return [];
    return tempLoot.items.map(item => ({
        ...item,
        damage: item.techType === 'reward' ? null : item.cost,
        source: 'created' as const
    })) as any[];
  }, [tempLoot]);

  const initialSelection = useMemo(() => {
    if (!tempLoot) return [];
    return tempLoot.items.map(item => ({
        name: item.name,
        type: 'item' as const
    }));
  }, [tempLoot]);

  return (
    <div className="w-full max-w-full min-w-0 space-y-6 sm:space-y-8 overflow-x-hidden">
      {/* CONFIGURAZIONE */}
      <Card className="border-primary/20 bg-primary/5 overflow-hidden">
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 p-4 sm:p-6">
          <div className="space-y-4 min-w-0">
            <div className="space-y-2">
                <Label>Contesto</Label>
                <Input value={location} onChange={(e) => setLocation(e.target.value)} className="h-10 sm:h-9 w-full" />
            </div>
            <div className="space-y-2">
              <Label>Valore</Label>
              <Select value={valueType} onValueChange={(v: any) => setValueType(v)}>
                <SelectTrigger className="h-10 sm:h-9 w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Random (Scarso)">Scarso (1-4)</SelectItem>
                  <SelectItem value="Random (Medio)">Medio (5-10)</SelectItem>
                  <SelectItem value="Random (Ricco)">Ricco (11-16)</SelectItem>
                  <SelectItem value="Specifico">Specifico (mo)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {valueType === 'Specifico' && (
              <div className="space-y-2">
                <Label>Budget Approssimativo (mo)</Label>
                <Input
                  type="number"
                  min={1}
                  value={specificGold}
                  onChange={(e) => setSpecificGold(Math.max(1, Number(e.target.value) || 1))}
                  className="h-10 sm:h-9 w-full tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="space-y-4 min-w-0">
            <div className="space-y-3">
                <Label className="text-[11px] font-bold uppercase tracking-widest opacity-70 block">Contenuto</Label>
                <div className="grid grid-cols-2 gap-2.5">
                    {LOOT_TYPES.map(type => {
                        const isSelected = allowedTypes.includes(type.id);
                        return (
                          <button
                              key={type.id}
                              type="button"
                              onClick={() => handleToggleType(type.id)}
                              aria-pressed={isSelected}
                              className={cn(
                                  "flex items-center gap-2 px-3 py-2 min-h-[44px] w-full min-w-0 rounded-lg border cursor-pointer transition-all text-left",
                                  isSelected ? "bg-primary/20 border-primary text-foreground" : "bg-muted/20 opacity-65 hover:opacity-90"
                              )}
                          >
                              <type.icon className="h-4 w-4 shrink-0" />
                              <span className="text-xs font-bold uppercase truncate">{type.label}</span>
                          </button>
                        );
                    })}
                </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="bg-muted/20 border-t p-4">
            <Button onClick={handleGenerate} disabled={isGenerating} className="w-full min-h-[44px] h-11 shadow-lg">
                {isGenerating ? <Loader2 className="mr-2 animate-spin h-5 w-5" /> : <Wand2 className="mr-2 h-5 w-5" />}
                Genera Tesoro
            </Button>
        </CardFooter>
      </Card>

      {/* RISULTATO E EDITING */}
      {tempLoot && (
          <div className="space-y-6 min-w-0 animate-in fade-in slide-in-from-bottom-4">
              <h3 className="font-headline text-xl sm:text-2xl text-accent uppercase border-b pb-2 break-words">{tempLoot.title}</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {tempLoot.items.map((item, idx) => (
                      <Card key={idx} className={cn("relative group min-w-0 w-full flex flex-col justify-between overflow-hidden", editingIdx === idx && "border-primary")}>
                          <CardHeader className="p-4 pb-3">
                              <div className="flex justify-between items-start gap-2 min-w-0">
                                  <div className="flex-1 min-w-0">
                                      {editingIdx === idx ? (
                                          <Input value={item.name} onChange={(e) => handleUpdateItem(idx, { name: e.target.value })} className="h-9 text-sm w-full" />
                                      ) : (
                                          <CardTitle className="text-base sm:text-lg leading-snug break-words">{item.name}</CardTitle>
                                      )}
                                  </div>
                                  <div className="flex gap-1 shrink-0">
                                      {editingIdx === idx ? (
                                          <Button variant="ghost" size="icon" className="h-9 w-9 sm:h-8 sm:w-8 text-emerald-500" onClick={() => setEditingIndex(null)} aria-label="Conferma modifica"><Check className="h-4 w-4"/></Button>
                                      ) : (
                                          <Button variant="ghost" size="icon" className="h-9 w-9 sm:h-8 sm:w-8" onClick={() => setEditingIndex(idx)} aria-label="Modifica oggetto"><Pencil className="h-4 w-4"/></Button>
                                      )}
                                      <Button variant="ghost" size="icon" className="h-9 w-9 sm:h-8 sm:w-8 text-destructive" onClick={() => setTempLoot({...tempLoot, items: tempLoot.items.filter((_, i) => i !== idx)})} aria-label="Rimuovi oggetto"><Trash2 className="h-4 w-4"/></Button>
                                  </div>
                              </div>
                          </CardHeader>
                          <CardContent className="px-4 pb-4 space-y-3 min-w-0 flex-1">
                              <div className="text-xs bg-muted/30 px-3 py-2 rounded flex flex-wrap items-center justify-between gap-2 font-bold min-w-0">
                                  <span className="opacity-60 uppercase shrink-0">Valore:</span>
                                  <span className="text-primary break-words text-right tabular-nums">{item.cost}</span>
                              </div>
                              {editingIdx === idx ? (
                                  <Textarea value={item.description} onChange={(e) => handleUpdateItem(idx, { description: e.target.value })} className="text-xs sm:text-sm min-h-[90px] w-full" />
                              ) : (
                                  <div className="min-w-0 overflow-x-auto">
                                      <MarkdownRenderer content={item.description} className="text-xs sm:text-sm text-muted-foreground italic break-words" />
                                  </div>
                              )}
                          </CardContent>
                          <CardFooter className="px-4 pb-4 pt-0 flex flex-col sm:flex-row gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={savingIdx === idx}
                                className={cn(
                                  "min-h-[44px] sm:min-h-[36px] text-xs uppercase w-full sm:flex-1 font-bold transition-colors",
                                  savedIndices[idx]
                                    ? "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/20"
                                    : "bg-primary/10 hover:bg-primary/20 text-primary"
                                )}
                                onClick={() => handleSaveToObjects(item, idx)}
                              >
                                {savingIdx === idx ? (
                                  <Loader2 className="h-3.5 w-3.5 mr-1.5 shrink-0 animate-spin" />
                                ) : savedIndices[idx] ? (
                                  <Check className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                                ) : (
                                  <Package className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {savedIndices[idx] ? "Salvato in Oggetti" : "Salva in Oggetti"}
                                </span>
                              </Button>
                              <SendToBackpackDialog
                                item={item}
                                campaignId={campaign.id}
                                playerCharacters={campaign.playerCharacters}
                                variant="button"
                                label="Invia a PG"
                                className="w-full sm:w-auto sm:flex-1"
                              />
                          </CardFooter>
                      </Card>
                  ))}
              </div>

              <Separator />

              <div className="bg-background border rounded-xl p-2 sm:p-4 w-full min-w-0 overflow-hidden">
                  <ExperimentalCardGenerator allItems={itemsForGenerator} dbSpells={[]} initialSelection={initialSelection} />
              </div>
          </div>
      )}
    </div>
  );
}
