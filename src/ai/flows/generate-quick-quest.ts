import { storyAi } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';
import {
  QuickQuestInputSchema,
  QuickQuestOutputSchema,
  type QuickQuestInput,
  type QuickQuestOutput,
} from '@/lib/quest-types';
import { getSituationLabel } from '@/lib/quick-quest-presets';

const DURATION_RULES: Record<string, string> = {
  lampo: 'Incontro lampo da 15–30 minuti: crea esattamente 2 scene essenziali e un esito rapido.',
  mini: 'Mini-quest da 1–2 ore: crea 3 scene dinamiche con un bivio chiaro e un climax.',
  sessione: 'Quest completa da una sessione (3+ ore): crea 4 scene ben ritmate con indagine, complicazione e finale.',
};

const TONE_LABELS: Record<string, string> = {
  misto: 'Avventuroso ed equilibrato (azione, roleplay ed esplorazione)',
  mistero: 'Mistero e indagine con indizi concreti e sospetti',
  azione: 'Azione serrata, urgenza e imboscate dinamiche',
  sopravvivenza: 'Sopravvivenza, clima ostile, risorse e orientamento',
  intrigo: 'Intrigo sociale, segreti, favori e doppi giochi',
  horror: 'Horror e tensione atmosferica con pericolo ignoto',
};

export function buildQuickQuestPrompt(input: QuickQuestInput): string {
  const situationLabel = getSituationLabel(input.situation);
  const fullSituation = input.customSituation?.trim()
    ? `${situationLabel} — dettaglio specifico: ${input.customSituation.trim()}`
    : situationLabel;

  let truthBlock = '';
  if (input.truthMode === 'false_rumor') {
    truthBlock = `**REGOLA OBBLIGATORIA — DICERIA FALSA (DEPISTAGGIO):**
Lo spunto fornito proviene da una diceria FALSA.
- NON rendere MAI letteralmente vera l'affermazione dello spunto!
- In "dmTruth" e "rumorResolutionNote" spiega chiaramente QUAL È LA VERITÀ REALE: chi ha sparso la voce falsa, perché (es. trappola per attirare avventurieri, copertura per un crimine, superstizione locale, errore di testimonianza, manipolazione di un rivale) e quale sorpresa attende il party quando la smaschera.
- Mantieni comunque il conflitto coinvolgente e giocabile, premiando i PG che indagano invece di credere ciecamente alla voce.`;
  } else if (input.truthMode === 'true_rumor') {
    truthBlock = `**REGOLA OBBLIGATORIA — DICERIA VERA:**
Lo spunto fornito proviene da una diceria VERA.
- Conferma la sostanza dello spunto in "dmTruth", eventualmente aggiungendo un dettaglio nascosto o una complicazione inattesa che rende la situazione più interessante (es. chi è coinvolto, un secondo pericolo o un dilemma morale).
- In "rumorResolutionNote" riassumi brevemente cosa nello spunto è confermato e qual è il dettaglio in più che i PG scopriranno.`;
  } else {
    truthBlock = `**VERIDICITÀ:** Spunto libero — scegli la verità narrativa più avvincente per "dmTruth" (puoi lasciare "rumorResolutionNote" vuoto).`;
  }

  const combatRule = input.includeCombat
    ? 'Includi una minaccia o scontro tattico bilanciato su ' + input.partySize + ' PG di livello ' + input.partyLevel + ', sempre con una possibile via alternativa (fuga, inganno o trattativa).'
    : 'Evita combattimenti obbligati: imposta "encounter" come pericolo ambientale, inseguimento, tensione sociale o sfida non letale bilanciata per il gruppo.';

  return `Sei un assistente d'improvvisazione al tavolo per Dungeon Master di D&D 5e.
Genera una quest al volo, concreta, vivida e immediatamente giocabile in italiano, senza preamboli.

**CONTESTO CAMPAGNA:**
- Campagna: ${input.campaignName || 'Campagna D&D'}
- Ambientazione: ${input.campaignSetting || 'Fantasy D&D 5e'}
${input.homebrewRulesStr ? `- Regole Homebrew:\n${input.homebrewRulesStr}` : ''}

**SITUAZIONE ATTUALE:**
- Luogo / Viaggio: ${fullSituation}
- Party: ${input.partySize || 4} PG di Livello medio ${input.partyLevel || 3}
- Durata: ${DURATION_RULES[input.duration || 'mini'] || DURATION_RULES.mini}
- Tono: ${TONE_LABELS[input.tone || 'misto'] || TONE_LABELS.misto}
- Combattimento: ${combatRule}
${input.hookText?.trim() ? `- Spunto / Diceria di partenza: "${input.hookText.trim()}"` : '- Spunto: inventa tu un aggancio immediato e coerente con la situazione.'}

${truthBlock}

**REQUISITI DI QUALITÀ:**
- "title": breve, memorabile ed evocativo.
- "readAloudHook": 2–4 frasi sensoriali pronte da leggere ad alta voce ai giocatori.
- "dmTruth": retroscena chiaro e sintetico solo per il DM (cosa sta succedendo davvero).
- "npc": un PNG memorabile con ruolo, un tratto/tic interpretabile al volo e un segreto utile.
- "scenes": ogni scena deve avere titolo, descrizione operativa rapida, 2–3 opzioni/bivi concreti dei giocatori ("choices"), una prova di abilità D&D 5e con CD realistica ("skillCheck") e un piccolo imprevisto ("twist").
- "encounter": titolo, minaccia concreta (mostri/ostacoli coerenti col livello), tattica rapida, alternativa non violenta e stima PX realistica 5e.
- "rewards": 2–4 ricompense miste tra monete, indizi, oggetti utili o favori.
- "nextHook": 1–2 frasi su come collegare l'esito alla campagna.

Restituisci esclusivamente JSON valido conforme allo schema.`;
}

const generateQuickQuestPrompt = storyAi.definePrompt({
  name: 'generateQuickQuestPrompt',
  input: { schema: QuickQuestInputSchema },
  output: { schema: QuickQuestOutputSchema },
  prompt: (input: QuickQuestInput) => buildQuickQuestPrompt(input),
});

export async function generateQuickQuest(input: QuickQuestInput): Promise<QuickQuestOutput> {
  const { output } = await generateQuickQuestPrompt(input);
  const raw = output || ({} as any);
  const situationLabel = input.customSituation?.trim() || getSituationLabel(input.situation);

  return {
    title: formatTitleOrTag(raw.title) || `Quest: ${situationLabel}`,
    situationLabel,
    readAloudHook: formatNarrativeText(raw.readAloudHook || ''),
    dmTruth: formatNarrativeText(raw.dmTruth || ''),
    rumorResolutionNote: formatNarrativeText(raw.rumorResolutionNote || ''),
    npc: {
      name: formatTitleOrTag(raw.npc?.name) || 'Sconosciuto',
      role: formatTitleOrTag(raw.npc?.role) || 'Contatto locale',
      trait: formatNarrativeText(raw.npc?.trait || ''),
      secret: formatNarrativeText(raw.npc?.secret || ''),
    },
    scenes: Array.isArray(raw.scenes)
      ? raw.scenes
          .map((s: any) => ({
            title: formatTitleOrTag(s?.title) || 'Scena',
            summary: formatNarrativeText(s?.summary || ''),
            choices: Array.isArray(s?.choices)
              ? s.choices.map((c: any) => formatNarrativeText(String(c || ''))).filter(Boolean)
              : [],
            skillCheck: formatNarrativeText(s?.skillCheck || ''),
            twist: formatNarrativeText(s?.twist || ''),
          }))
          .filter((s: any) => s.summary.length > 0)
      : [],
    encounter: {
      title: formatTitleOrTag(raw.encounter?.title) || 'Ostacolo Imprevisto',
      threat: formatNarrativeText(raw.encounter?.threat || ''),
      tactics: formatNarrativeText(raw.encounter?.tactics || ''),
      escapeOption: formatNarrativeText(raw.encounter?.escapeOption || ''),
      xpEstimate: Number.isFinite(Number(raw.encounter?.xpEstimate))
        ? Math.max(0, Math.round(Number(raw.encounter.xpEstimate)))
        : 0,
    },
    rewards: Array.isArray(raw.rewards)
      ? raw.rewards.map((r: any) => formatNarrativeText(String(r || ''))).filter(Boolean)
      : [],
    nextHook: formatNarrativeText(raw.nextHook || ''),
  };
}
