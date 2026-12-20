'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Beer,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Crown,
  Eye,
  Flag,
  Home,
  Loader2,
  Mountain,
  RefreshCw,
  Save,
  Shield,
  Ship,
  Sun,
  Swords,
  Trees,
  UserCircle,
  Waves,
  X,
  Zap,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { CampaignWithRelations, Session } from '@/lib/types';
import type {
  QuickQuestDuration,
  QuickQuestInput,
  QuickQuestOutput,
  QuickQuestTone,
  QuickQuestTruthMode,
} from '@/lib/quest-types';
import {
  QUICK_QUEST_DURATIONS,
  QUICK_QUEST_SITUATIONS,
  QUICK_QUEST_TONES,
  QUICK_QUEST_TRUTH_MODES,
  consumeQuickQuestSeed,
  formatQuickQuestToMarkdown,
  getSituationLabel,
  type QuickQuestSeedPayload,
} from '@/lib/quick-quest-presets';
import { createSession, generateQuickQuestAction } from '@/lib/platform/client-actions';

interface QuickQuestGeneratorProps {
  campaign: CampaignWithRelations;
  sessions?: Session[];
  onQuestSaved?: (sessionId: string) => void;
}

const SITUATION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  citta: Building2,
  villaggio: Home,
  taverna: Beer,
  porto: Anchor,
  corte: Crown,
  mare: Ship,
  foresta: Trees,
  montagna: Mountain,
  deserto: Sun,
  palude: Waves,
  strada: Compass,
  sottosuolo: Layers,
};

function getLastQuestStorageKey(campaignId: string) {
  return `dnd_quick_quest_last_${campaignId}`;
}

export function QuickQuestGenerator({
  campaign,
  sessions = [],
  onQuestSaved,
}: QuickQuestGeneratorProps) {
  const { toast } = useToast();

  const inferredPartyDefaults = useMemo(() => {
    const pcs = campaign.playerCharacters || [];
    if (pcs.length === 0) return { size: 4, level: 3 };
    const levels = pcs
      .map((pc: any) => {
        if (typeof pc.level === 'number' && pc.level > 0) return pc.level;
        if (typeof pc.sheetData === 'string') {
          try {
            const parsed = JSON.parse(pc.sheetData);
            const lv = Number(parsed?.header?.level || parsed?.level);
            if (Number.isFinite(lv) && lv > 0) return lv;
          } catch {}
        }
        return 0;
      })
      .filter((n: number) => n > 0);
    const avgLevel =
      levels.length > 0
        ? Math.max(1, Math.min(20, Math.round(levels.reduce((a: number, b: number) => a + b, 0) / levels.length)))
        : 3;
    return { size: Math.max(1, Math.min(10, pcs.length)), level: avgLevel };
  }, [campaign.playerCharacters]);

  const [situation, setSituation] = useState<string>('citta');
  const [customSituation, setCustomSituation] = useState<string>('');
  const [hookText, setHookText] = useState<string>('');
  const [truthMode, setTruthMode] = useState<QuickQuestTruthMode>('normal');
  const [partyLevel, setPartyLevel] = useState<number>(inferredPartyDefaults.level);
  const [partySize, setPartySize] = useState<number>(inferredPartyDefaults.size);
  const [duration, setDuration] = useState<QuickQuestDuration>('mini');
  const [tone, setTone] = useState<QuickQuestTone>('misto');
  const [includeCombat, setIncludeCombat] = useState<boolean>(true);
  const [seedInfo, setSeedInfo] = useState<QuickQuestSeedPayload | null>(null);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quest, setQuest] = useState<QuickQuestOutput | null>(null);
  const [lastInputUsed, setLastInputUsed] = useState<QuickQuestInput | null>(null);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const applySeed = useCallback((seed: QuickQuestSeedPayload) => {
    setHookText(seed.hookText);
    setTruthMode(seed.truthMode);
    if (seed.situation) {
      setSituation(seed.situation);
    }
    setSeedInfo(seed);
    setErrorMsg(null);
    setSavedSessionId(null);
  }, []);

  useEffect(() => {
    // Load previously generated quest for this campaign so switching tabs keeps it handy
    try {
      const raw = localStorage.getItem(getLastQuestStorageKey(campaign.id));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.quest?.title) {
          setQuest(parsed.quest);
          if (parsed.input) setLastInputUsed(parsed.input);
        }
      }
    } catch {}

    // Check if Taverna or another tool queued a rumor seed before opening this view
    const pendingSeed = consumeQuickQuestSeed();
    if (pendingSeed) {
      applySeed(pendingSeed);
    }

    const handleLiveSeed = (e: Event) => {
      const detail = (e as CustomEvent<QuickQuestSeedPayload>).detail;
      if (detail?.hookText) {
        // Also clear sessionStorage copy so it isn't double-consumed
        consumeQuickQuestSeed();
        applySeed(detail);
      }
    };

    window.addEventListener('dnd-quick-quest-seed', handleLiveSeed);
    return () => window.removeEventListener('dnd-quick-quest-seed', handleLiveSeed);
  }, [campaign.id, applySeed]);

  const currentSituationObj = useMemo(
    () => QUICK_QUEST_SITUATIONS.find((s) => s.id === situation) || QUICK_QUEST_SITUATIONS[0],
    [situation]
  );

  const buildPayload = (): QuickQuestInput => ({
    campaignId: campaign.id,
    campaignName: campaign.name,
    campaignSetting: campaign.setting,
    situation,
    customSituation: customSituation.trim() || undefined,
    hookText: hookText.trim() || undefined,
    truthMode,
    partyLevel: Math.max(1, Math.min(20, Number(partyLevel) || 3)),
    partySize: Math.max(1, Math.min(10, Number(partySize) || 4)),
    duration,
    tone,
    includeCombat,
  });

  const handleGenerate = async (overridePayload?: QuickQuestInput) => {
    const payload = overridePayload || buildPayload();
    setIsGenerating(true);
    setErrorMsg(null);
    setSavedSessionId(null);

    try {
      const res = await generateQuickQuestAction(payload);
      if (res?.success && res?.data?.title) {
        const resultQuest = res.data as QuickQuestOutput;
        setQuest(resultQuest);
        setLastInputUsed(payload);
        try {
          localStorage.setItem(
            getLastQuestStorageKey(campaign.id),
            JSON.stringify({ quest: resultQuest, input: payload, savedAt: Date.now() })
          );
        } catch {}
        toast({
          title: 'Quest rapida pronta',
          description: resultQuest.title,
        });
      } else {
        throw new Error(res?.error || 'Impossibile generare la quest. Verifica la chiave API IA.');
      }
    } catch (err: any) {
      const msg = err?.message || 'Errore imprevisto durante la generazione.';
      setErrorMsg(msg);
      toast({ variant: 'destructive', title: 'Errore generazione', description: msg });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!quest) return;
    const md = formatQuickQuestToMarkdown(quest, lastInputUsed || buildPayload());
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      toast({ title: 'Quest copiata in Markdown' });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ variant: 'destructive', title: 'Impossibile copiare negli appunti' });
    }
  };

  const handleSaveAsSession = async () => {
    if (!quest) return;
    setIsSaving(true);
    try {
      const usedInput = lastInputUsed || buildPayload();
      const markdown = formatQuickQuestToMarkdown(quest, usedInput);
      const sourceSessions = sessions.length > 0 ? sessions : campaign.sessions || [];
      const highestNum = sourceSessions.reduce(
        (max, s) => Math.max(max, Number(s?.session_number) || 0),
        0
      );

      const res = await createSession({
        campaignId: campaign.id,
        session_number: highestNum + 1,
        title: quest.title,
        notes: markdown,
        xp_award: quest.encounter?.xpEstimate > 0 ? quest.encounter.xpEstimate : 250,
        source: 'generated',
        is_read: false,
        is_archived: false,
      });

      if (!res?.success || !res?.data?.id) {
        throw new Error(res?.error || 'Salvataggio non riuscito.');
      }

      setSavedSessionId(res.data.id);
      toast({
        title: 'Salvata nelle Cronache',
        description: `Sessione #${highestNum + 1}: ${quest.title}`,
      });
      onQuestSaved?.(res.data.id);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore salvataggio',
        description: err?.message || 'Impossibile salvare la quest.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const activeTruthMeta = QUICK_QUEST_TRUTH_MODES.find((m) => m.id === truthMode) || QUICK_QUEST_TRUTH_MODES[0];

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-8">
      {/* Header */}
      <div className="border-b border-border/70 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-foreground">
            Quest Rapida
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Genera missioni rapide, imboscate, deviazioni di viaggio o false piste partendo dal contesto attuale del gruppo.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
          <span>{campaign.name}</span>
          <span aria-hidden="true">·</span>
          <span>{partySize} PG</span>
          <span aria-hidden="true">·</span>
          <span>Liv. {partyLevel}</span>
        </div>
      </div>

      {/* Rumor Seed Banner (shown when arriving from Taverna) */}
      {seedInfo && (
        <div
          className={cn(
            'rounded-lg border p-3.5 flex items-start justify-between gap-3 text-sm',
            seedInfo.truthMode === 'false_rumor'
              ? 'bg-rose-950/25 border-rose-500/40 text-rose-100'
              : 'bg-emerald-950/25 border-emerald-500/40 text-emerald-100'
          )}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {seedInfo.truthMode === 'false_rumor' ? (
              <AlertTriangle className="h-4 w-4 text-rose-400 mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
            )}
            <div className="space-y-0.5 min-w-0">
              <div className="font-semibold text-xs sm:text-sm">
                Diceria importata dalla Taverna —{' '}
                {seedInfo.truthMode === 'false_rumor'
                  ? 'FALSA (impostata come depistaggio)'
                  : 'VERA (confermata con possibili complicazioni)'}
              </div>
              <p className="text-xs opacity-85 line-clamp-2">{seedInfo.hookText}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 opacity-75 hover:opacity-100"
            onClick={() => setSeedInfo(null)}
            aria-label="Chiudi avviso diceria"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* Main 2-column layout on desktop, stacked on mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Controls */}
        <section className="lg:col-span-5 bg-card border border-border/80 rounded-xl p-4 sm:p-5 space-y-5">
          {/* Situations Grid */}
          <div className="space-y-2.5">
            <Label className="text-xs font-semibold text-muted-foreground">
              1. Dove si trovano i giocatori?
            </Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {QUICK_QUEST_SITUATIONS.map((sit) => {
                const Icon = SITUATION_ICONS[sit.id] || Compass;
                const active = situation === sit.id;
                return (
                  <button
                    key={sit.id}
                    type="button"
                    onClick={() => setSituation(sit.id)}
                    className={cn(
                      'min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'bg-primary/15 border-primary text-foreground font-semibold'
                        : 'bg-background/60 border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted/60'
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'opacity-70')} />
                    <span className="text-xs leading-tight truncate">{sit.label}</span>
                  </button>
                );
              })}
            </div>
            <Input
              value={customSituation}
              onChange={(e) => setCustomSituation(e.target.value)}
              placeholder="Altra situazione o dettaglio (es. su una nave durante una tempesta, mercato coperto...)"
              className="bg-background/70 text-sm h-10"
            />
          </div>

          {/* Hook + Truth Mode */}
          <div className="space-y-2.5 pt-1 border-t border-border/60">
            <Label className="text-xs font-semibold text-muted-foreground">
              2. Spunto o diceria (opzionale)
            </Label>
            <Textarea
              rows={3}
              value={hookText}
              onChange={(e) => setHookText(e.target.value)}
              placeholder={`Lascia vuoto per inventare tutto al volo, oppure incolla una voce o una scena per "${currentSituationObj.label}".`}
              className="bg-background/70 text-sm leading-relaxed resize-y"
            />
            <div className="space-y-1.5">
              <div className="text-[11px] text-muted-foreground">
                Idee rapide per {currentSituationObj.label}:
              </div>
              <div className="space-y-1">
                {currentSituationObj.sampleHooks.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setHookText(sample)}
                    className="w-full text-left text-xs text-muted-foreground hover:text-foreground px-2.5 py-1.5 rounded-md hover:bg-muted/60 transition-colors border border-transparent hover:border-border/60"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            {/* Truth Mode selector */}
            <div className="pt-2 space-y-2">
              <Label className="text-xs font-semibold text-muted-foreground">
                Veridicità dello spunto
              </Label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-muted/60 rounded-lg border border-border/60">
                {QUICK_QUEST_TRUTH_MODES.map((m) => {
                  const active = truthMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTruthMode(m.id)}
                      className={cn(
                        'min-h-[38px] px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? m.id === 'false_rumor'
                            ? 'bg-rose-600 text-white shadow-sm'
                            : m.id === 'true_rumor'
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {m.id === 'false_rumor' ? 'Falsa' : m.id === 'true_rumor' ? 'Vera' : 'Libera'}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground leading-snug">
                {activeTruthMeta.helper}
              </p>
            </div>
          </div>

          {/* Party, Duration & Tone */}
          <div className="space-y-4 pt-1 border-t border-border/60">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qq-party-level" className="text-xs text-muted-foreground">
                  Livello medio party
                </Label>
                <Input
                  id="qq-party-level"
                  type="number"
                  min={1}
                  max={20}
                  value={partyLevel}
                  onChange={(e) => setPartyLevel(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="bg-background/70 font-mono tabular-nums h-10"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qq-party-size" className="text-xs text-muted-foreground">
                  Numero giocatori
                </Label>
                <Input
                  id="qq-party-size"
                  type="number"
                  min={1}
                  max={10}
                  value={partySize}
                  onChange={(e) => setPartySize(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                  className="bg-background/70 font-mono tabular-nums h-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Durata stimata</Label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-muted/60 rounded-lg border border-border/60">
                {QUICK_QUEST_DURATIONS.map((d) => {
                  const active = duration === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDuration(d.id)}
                      className={cn(
                        'min-h-[38px] px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate',
                        active
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                      title={d.detail}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Tono della situazione</Label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_QUEST_TONES.map((t) => {
                  const active = tone === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTone(t.id)}
                      className={cn(
                        'px-3 py-1.5 rounded-md border text-xs transition-colors whitespace-nowrap shrink-0',
                        active
                          ? 'bg-primary/15 border-primary text-foreground font-semibold'
                          : 'bg-background/50 border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted/60'
                      )}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between py-1">
              <div className="space-y-0.5 pr-3">
                <Label htmlFor="qq-combat" className="text-xs font-medium text-foreground">
                  Includi incontro o scontro
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Disattiva per una sfida sociale o di pura esplorazione
                </p>
              </div>
              <Switch
                id="qq-combat"
                checked={includeCombat}
                onCheckedChange={setIncludeCombat}
              />
            </div>
          </div>

          <Button
            type="button"
            onClick={() => handleGenerate()}
            disabled={isGenerating}
            className="w-full h-11 text-sm font-semibold gap-2"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generazione in corso...
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                Genera Quest Rapida
              </>
            )}
          </Button>

          {errorMsg && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive-foreground flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </section>

        {/* Right column: Output */}
        <section className="lg:col-span-7 space-y-4 min-w-0">
          {isGenerating && !quest && (
            <div className="bg-card border border-border/80 rounded-xl p-10 flex flex-col items-center justify-center text-center space-y-3 min-h-[360px]">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">Preparazione dello scenario</p>
                <p className="text-xs text-muted-foreground">
                  Costruzione di aggancio, verità del DM, scene, prove e minaccia per {customSituation.trim() || currentSituationObj.label}...
                </p>
              </div>
            </div>
          )}

          {!isGenerating && !quest && (
            <div className="bg-card/70 border border-dashed border-border rounded-xl p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-3 min-h-[360px]">
              <Compass className="h-10 w-10 text-muted-foreground/60" />
              <div className="space-y-1 max-w-md">
                <h2 className="text-base font-semibold text-foreground">Pronto per l’improvvisazione</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Scegli dove si trova il party (città, villaggio, mare, foresta, deserto o una situazione libera) e premi{' '}
                  <strong className="text-foreground">Genera Quest Rapida</strong>. Puoi anche avviarla direttamente da qualsiasi diceria della Taverna.
                </p>
              </div>
            </div>
          )}

          {quest && (
            <article className="bg-card border border-border/80 rounded-xl overflow-hidden">
              {/* Quest header & actions */}
              <div className="p-4 sm:p-6 border-b border-border/70 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                    <span>{lastInputUsed?.customSituation?.trim() || quest.situationLabel || getSituationLabel(lastInputUsed?.situation || situation)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lastInputUsed?.partySize || partySize} PG Liv. {lastInputUsed?.partyLevel || partyLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={cn(
                        'font-medium',
                        lastInputUsed?.truthMode === 'false_rumor'
                          ? 'text-rose-400'
                          : lastInputUsed?.truthMode === 'true_rumor'
                            ? 'text-emerald-400'
                            : 'text-muted-foreground'
                      )}
                    >
                      {lastInputUsed?.truthMode === 'false_rumor'
                        ? 'Da diceria FALSA'
                        : lastInputUsed?.truthMode === 'true_rumor'
                          ? 'Da diceria VERA'
                          : 'Spunto libero'}
                    </span>
                    {quest.encounter?.xpEstimate > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{quest.encounter.xpEstimate} PX stimati</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold font-headline text-foreground leading-tight">
                    {quest.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveAsSession}
                    disabled={isSaving || Boolean(savedSessionId)}
                    className="h-9 px-3.5 gap-1.5 whitespace-nowrap"
                  >
                    {isSaving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : savedSessionId ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {savedSessionId ? 'Salvata nelle Cronache' : 'Salva nelle Cronache'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyMarkdown}
                    className="h-9 px-3 gap-1.5 whitespace-nowrap"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copiata' : 'Copia'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleGenerate(lastInputUsed || buildPayload())}
                    disabled={isGenerating}
                    className="h-9 px-3 gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', isGenerating && 'animate-spin')} />
                    Nuova variante
                  </Button>
                </div>
              </div>

              <div className={cn('p-4 sm:p-6 space-y-6', isGenerating && 'opacity-60 pointer-events-none transition-opacity')}>
                {/* Read aloud */}
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-primary flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5" />
                    Da leggere ai giocatori
                  </h3>
                  <div className="rounded-lg border border-primary/25 bg-primary/5 p-4 text-sm text-foreground/95 leading-relaxed italic">
                    {quest.readAloudHook}
                  </div>
                </section>

                {/* DM Truth */}
                <section className="space-y-2 pt-4 border-t border-border/60">
                  <h3
                    className={cn(
                      'text-xs font-semibold flex items-center gap-1.5',
                      lastInputUsed?.truthMode === 'false_rumor'
                        ? 'text-rose-400'
                        : lastInputUsed?.truthMode === 'true_rumor'
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                    )}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {lastInputUsed?.truthMode === 'false_rumor'
                      ? 'La vera realtà (la diceria è falsa)'
                      : 'Verità del Dungeon Master'}
                  </h3>
                  <p className="text-sm text-foreground/90 leading-relaxed">{quest.dmTruth}</p>
                  {quest.rumorResolutionNote && (
                    <div
                      className={cn(
                        'rounded-lg border p-3 text-xs leading-relaxed',
                        lastInputUsed?.truthMode === 'false_rumor'
                          ? 'bg-rose-950/20 border-rose-500/35 text-rose-200'
                          : 'bg-emerald-950/20 border-emerald-500/35 text-emerald-200'
                      )}
                    >
                      <span className="font-semibold">Esito diceria: </span>
                      {quest.rumorResolutionNote}
                    </div>
                  )}
                </section>

                {/* Key NPC */}
                <section className="space-y-2 pt-4 border-t border-border/60">
                  <h3 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <UserCircle className="h-3.5 w-3.5 text-primary" />
                    PNG chiave
                  </h3>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold text-foreground">{quest.npc.name}</span>
                      <span className="text-xs text-muted-foreground">{quest.npc.role}</span>
                    </div>
                    <p className="text-sm text-foreground/85 leading-relaxed">
                      <span className="text-muted-foreground font-medium">Come interpretarlo: </span>
                      {quest.npc.trait}
                    </p>
                    <p className="text-sm text-foreground/85 leading-relaxed">
                      <span className="text-muted-foreground font-medium">Segreto: </span>
                      {quest.npc.secret}
                    </p>
                  </div>
                </section>

                {/* Scenes */}
                <section className="space-y-4 pt-4 border-t border-border/60">
                  <h3 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Flag className="h-3.5 w-3.5 text-primary" />
                    Scene e bivi immediati
                  </h3>
                  <div className="space-y-5">
                    {quest.scenes.map((scene, idx) => (
                      <div
                        key={idx}
                        className={cn('space-y-2', idx > 0 && 'pt-4 border-t border-border/40')}
                      >
                        <h4 className="text-sm font-semibold text-foreground tabular-nums">
                          {idx + 1}. {scene.title}
                        </h4>
                        <p className="text-sm text-foreground/85 leading-relaxed">{scene.summary}</p>
                        {scene.skillCheck && (
                          <p className="text-xs text-amber-300/95 tabular-nums">
                            <span className="font-semibold">Prova suggerita: </span>
                            {scene.skillCheck}
                          </p>
                        )}
                        {scene.choices && scene.choices.length > 0 && (
                          <ul className="space-y-1 pl-4 list-disc text-xs sm:text-sm text-muted-foreground">
                            {scene.choices.map((c, cIdx) => (
                              <li key={cIdx}>{c}</li>
                            ))}
                          </ul>
                        )}
                        {scene.twist && (
                          <p className="text-xs text-foreground/80">
                            <span className="font-semibold text-muted-foreground">Imprevisto: </span>
                            {scene.twist}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {/* Encounter */}
                <section className="space-y-2 pt-4 border-t border-border/60">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <Swords className="h-3.5 w-3.5 text-primary" />
                      Incontro o minaccia
                    </h3>
                    {quest.encounter.xpEstimate > 0 && (
                      <span className="text-xs font-mono tabular-nums text-muted-foreground">
                        {quest.encounter.xpEstimate} PX
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 text-sm">
                    <div className="font-semibold text-foreground">{quest.encounter.title}</div>
                    <p className="text-foreground/85 leading-relaxed">
                      <span className="text-muted-foreground font-medium">Minaccia: </span>
                      {quest.encounter.threat}
                    </p>
                    <p className="text-foreground/85 leading-relaxed">
                      <span className="text-muted-foreground font-medium">Tattica rapida: </span>
                      {quest.encounter.tactics}
                    </p>
                    {quest.encounter.escapeOption && (
                      <p className="text-foreground/85 leading-relaxed">
                        <span className="text-muted-foreground font-medium">Alternativa non violenta: </span>
                        {quest.encounter.escapeOption}
                      </p>
                    )}
                  </div>
                </section>

                {/* Rewards & Next Hook */}
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border/60">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                      <Shield className="h-3.5 w-3.5 text-primary" />
                      Ricompense e indizi
                    </h3>
                    <ul className="space-y-1 pl-4 list-disc text-sm text-foreground/85">
                      {quest.rewards.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                  {quest.nextHook && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted-foreground">Aggancio futuro</h3>
                      <p className="text-sm text-foreground/85 leading-relaxed">{quest.nextHook}</p>
                    </div>
                  )}
                </section>
              </div>
            </article>
          )}
        </section>
      </div>
    </div>
  );
}
