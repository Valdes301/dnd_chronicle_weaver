'use client';

import React, { useEffect, useState } from 'react';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { BrainCircuit, Loader2, Save, Sparkles, Wand2, X } from 'lucide-react';
import * as actions from '@/lib/platform/client-actions';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { useToast } from '@/hooks/use-toast';
import type { Skill, Spell } from '@/lib/types';

export interface AiCompendiumRequest {
  kind: 'spell' | 'skill';
  name: string;
  className?: string;
  spellRowIndex?: number;
  featureId?: string;
  addAsNewFeature?: boolean;
  initialSpell?: {
    level?: string | number;
    school?: string;
    casting_time?: string;
    range?: string;
    components?: string;
    duration?: string;
    classes?: string;
    description?: string;
  };
  initialSkill?: {
    ability?: string;
    badge?: string;
    level?: number;
    description?: string;
  };
}

interface AiCompendiumModalProps {
  request: AiCompendiumRequest | null;
  campaignId: string;
  onClose: () => void;
  onSavedSpell?: (spell: Spell, request: AiCompendiumRequest) => void;
  onSavedSkill?: (skill: Skill & { badge?: string; level?: number }, request: AiCompendiumRequest) => void;
  onCompendiaUpdated?: () => void;
}

async function callGenerateSpellOrSkillAi(payload: {
  kind: 'spell' | 'skill';
  name: string;
  hint?: string;
  className?: string;
  current?: Record<string, any>;
}): Promise<{ success: boolean; data?: any; error?: string }> {
  if (isStandaloneMobileRuntime()) {
    const { mobileGenerateSpellOrSkillAi } = await import('@/lib/platform/mobile-ai-flows');
    return mobileGenerateSpellOrSkillAi(payload);
  }

  const res = await fetch('/api/ai/generate-spell-or-skill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const rawText = await res.text();
  let json: any = null;
  try {
    json = rawText ? JSON.parse(rawText) : null;
  } catch {
    throw new Error(
      `Risposta non valida dal server (HTTP ${res.status}). Verifica la connessione o la configurazione dell’app.`
    );
  }

  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.error || `Errore dal server (HTTP ${res.status}).`);
  }

  return json;
}

export function AiCompendiumModal({
  request,
  campaignId,
  onClose,
  onSavedSpell,
  onSavedSkill,
  onCompendiaUpdated,
}: AiCompendiumModalProps) {
  const { toast } = useToast();
  const { isWebRtcHostActive, isNearbyHostActive, broadcastSnapshotToAll } = useLiveSession();

  const [name, setName] = useState('');
  const [hint, setHint] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Spell fields
  const [level, setLevel] = useState('1');
  const [school, setSchool] = useState('');
  const [castingTime, setCastingTime] = useState('1 azione');
  const [range, setRange] = useState('');
  const [components, setComponents] = useState('V, S');
  const [duration, setDuration] = useState('');
  const [classes, setClasses] = useState('');

  // Skill/feature fields
  const [ability, setAbility] = useState('');
  const [badge, setBadge] = useState('');
  const [featureLevel, setFeatureLevel] = useState('1');

  // Shared description
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!request) return;
    setName(request.name || '');
    setHint('');
    if (request.kind === 'spell') {
      const s = request.initialSpell || {};
      setLevel(s.level !== undefined && String(s.level).trim() !== '' ? String(s.level) : '1');
      setSchool(s.school || '');
      setCastingTime(s.casting_time || '1 azione');
      setRange(s.range || '');
      setComponents(s.components || 'V, S');
      setDuration(s.duration || '');
      setClasses(s.classes || request.className || '');
      setDescription(s.description || '');
    } else {
      const sk = request.initialSkill || {};
      setAbility(sk.ability || 'Privilegio di Classe');
      setBadge(sk.badge || '');
      setFeatureLevel(sk.level ? String(sk.level) : '1');
      setDescription(sk.description || '');
    }
  }, [request]);

  if (!request) return null;

  const isSpell = request.kind === 'spell';
  const sectionLabel = isSpell ? 'Incantesimi' : 'Abilità';

  const handleGenerate = async () => {
    if (!name.trim()) {
      toast({ variant: 'destructive', title: 'Inserisci un nome da generare.' });
      return;
    }
    setIsGenerating(true);
    try {
      const res = await callGenerateSpellOrSkillAi({
        kind: request.kind,
        name: name.trim(),
        hint: hint.trim() || undefined,
        className: request.className || undefined,
        current: isSpell
          ? {
              level,
              school,
              casting_time: castingTime,
              range,
              components,
              duration,
              classes,
              description,
            }
          : {
              ability,
              badge,
              level: featureLevel,
              description,
            },
      });
      if (!res.success || !res.data) {
        throw new Error(res.error || 'Impossibile generare i dati.');
      }
      const d = res.data;
      if (d.name) setName(String(d.name).trim());
      if (isSpell) {
        if (d.level !== undefined) setLevel(String(d.level));
        if (d.school) setSchool(String(d.school));
        if (d.casting_time) setCastingTime(String(d.casting_time));
        if (d.range) setRange(String(d.range));
        if (d.components) setComponents(String(d.components));
        if (d.duration) setDuration(String(d.duration));
        if (d.classes !== undefined) setClasses(String(d.classes));
      } else {
        if (d.ability) setAbility(String(d.ability));
        if (d.badge !== undefined) setBadge(String(d.badge));
        if (d.level !== undefined) setFeatureLevel(String(d.level));
      }
      if (d.description) setDescription(String(d.description));

      toast({
        title: 'Dati completati dall’IA!',
        description: `Controlla i campi e premi "Salva in ${sectionLabel} e aggiorna scheda".`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore IA',
        description: err?.message || 'Impossibile contattare il servizio IA.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      toast({ variant: 'destructive', title: 'Nome obbligatorio' });
      return;
    }

    setIsSaving(true);
    try {
      if (isSpell) {
        const spellPayload: Partial<Spell> & { campaignId: string; target: string } = {
          campaignId: 'system',
          target: 'system',
          name: cleanName,
          level: level.trim() || '0',
          school: school.trim() || 'Invocazione',
          casting_time: castingTime.trim() || '1 azione',
          range: range.trim() || '18m',
          components: components.trim() || 'V, S',
          duration: duration.trim() || 'Istantanea',
          classes: classes.trim() || request.className || '',
          description: description.trim(),
        };
        const res = await actions.saveSpell(spellPayload);
        if (!res?.success) {
          throw new Error(res?.error || 'Salvataggio incantesimo non riuscito.');
        }
        const savedSpell: Spell = {
          id: (res as any)?.data?.id || `spell_${Date.now()}`,
          campaignId: campaignId || 'system',
          name: spellPayload.name!,
          level: spellPayload.level,
          school: spellPayload.school,
          casting_time: spellPayload.casting_time,
          range: spellPayload.range,
          components: spellPayload.components,
          duration: spellPayload.duration,
          classes: spellPayload.classes,
          description: spellPayload.description,
          source: 'created',
        };
        onSavedSpell?.(savedSpell, request);
      } else {
        const parsedLvl = Math.min(20, Math.max(1, parseInt(featureLevel, 10) || 1));
        const skillPayload: Partial<Skill> & { campaignId: string; target: string } = {
          campaignId: 'system',
          target: 'system',
          name: cleanName,
          ability: ability.trim() || 'Privilegio di Classe',
          description: description.trim(),
        };
        const res = await actions.saveSkill(skillPayload);
        if (!res?.success) {
          throw new Error(res?.error || 'Salvataggio abilità non riuscito.');
        }
        const savedSkill: Skill & { badge?: string; level?: number } = {
          id: (res as any)?.data?.id || `skill_${Date.now()}`,
          campaignId: campaignId || 'system',
          name: skillPayload.name!,
          ability: skillPayload.ability,
          description: skillPayload.description,
          source: 'created',
          badge: badge.trim() || skillPayload.ability || 'Abilità',
          level: parsedLvl,
        };
        onSavedSkill?.(savedSkill, request);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { full: true } }));
      }
      onCompendiaUpdated?.();
      if (isWebRtcHostActive || isNearbyHostActive) {
        setTimeout(() => {
          void broadcastSnapshotToAll();
        }, 250);
      }

      toast({
        title: `Salvato in ${sectionLabel} e scheda aggiornata!`,
        description: `"${cleanName}" ora è disponibile nel database della sezione ${sectionLabel}.`,
      });
      onClose();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore salvataggio',
        description: err?.message || 'Impossibile salvare nel database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => !open && !isGenerating && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[92dvh] flex flex-col p-0 overflow-hidden border-amber-500/40">
        <DialogHeader className="shrink-0 p-4 sm:p-5 border-b bg-muted/20 text-left space-y-1.5">
          <div className="flex items-center gap-2 pr-6">
            <Badge variant="outline" className="text-[10px] uppercase gap-1 border-amber-500/40 text-amber-300 bg-amber-950/30">
              {isSpell ? <Wand2 className="h-3 w-3" /> : <BrainCircuit className="h-3 w-3" />}
              {sectionLabel} • IA
            </Badge>
          </div>
          <DialogTitle className="font-headline text-lg sm:text-xl text-foreground">
            {isSpell ? 'Genera Incantesimo con IA' : 'Genera Abilità / Privilegio con IA'}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Completa automaticamente tutti i campi mancanti con l&apos;IA, salva nel database della sezione{' '}
            <strong className="text-foreground">{sectionLabel}</strong> e aggiorna subito la scheda personaggio.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <div className="rounded-lg border border-amber-500/35 bg-amber-950/15 p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Nome</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isSpell ? 'Nome incantesimo...' : 'Nome abilità o privilegio...'}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Contesto / Suggerimento (opzionale)</Label>
                <Input
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder={
                    isSpell
                      ? 'Es. versione 2024, da Ranger, danno perforante...'
                      : 'Es. privilegio di classe, homebrew, uso limitato...'
                  }
                />
              </div>
            </div>
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || isSaving || !name.trim()}
              className="w-full gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generazione dati con IA...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Genera / Completa dati con IA
                </>
              )}
            </Button>
          </div>

          {isSpell ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs">Livello (0 = Trucch.)</Label>
                  <Input value={level} onChange={(e) => setLevel(e.target.value)} className="font-mono" />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Scuola</Label>
                  <Input value={school} onChange={(e) => setSchool(e.target.value)} placeholder="Es. Trasmutazione" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Gittata</Label>
                  <Input value={range} onChange={(e) => setRange(e.target.value)} placeholder="Es. 18m" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs">Tempo di lancio</Label>
                  <Input value={castingTime} onChange={(e) => setCastingTime(e.target.value)} placeholder="1 azione bonus" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Componenti</Label>
                  <Input value={components} onChange={(e) => setComponents(e.target.value)} placeholder="V, S" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Durata</Label>
                  <Input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Concentrazione, fino a 1 minuto" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Classi</Label>
                <Input value={classes} onChange={(e) => setClasses(e.target.value)} placeholder="Es. Ranger, Druido" />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Caratteristica / Categoria</Label>
                <Input
                  value={ability}
                  onChange={(e) => setAbility(e.target.value)}
                  placeholder="Es. Saggezza, Privilegio di Classe"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Etichetta / Azione</Label>
                <Input
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="Es. Azione Bonus, Passivo"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Livello di sblocco</Label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={featureLevel}
                  onChange={(e) => setFeatureLevel(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <Label className="text-xs">Descrizione &amp; Regole</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isSpell
                  ? 'Effetto completo, tiri salvezza, danni e scala a livelli superiori...'
                  : 'Effetto completo, usi, recupero e requisiti...'
              }
              className="min-h-[160px] text-xs leading-relaxed"
            />
          </div>
        </div>

        <DialogFooter className="shrink-0 p-3 sm:p-4 border-t bg-muted/15 flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isGenerating || isSaving}
            className="gap-1 text-xs"
          >
            <X className="h-3.5 w-3.5" /> Annulla
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={isGenerating || isSaving || !name.trim()}
            className="gap-1.5 text-xs font-semibold"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Salva in {sectionLabel} e aggiorna scheda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
