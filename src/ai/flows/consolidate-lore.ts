import { z, worldAi } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

export interface ConsolidateLoreInput {
  title: string;
  category: string;
  subtitle?: string;
  content: string;
  tags?: string;
  instruction?: string;
  systemOverride?: string;
  selectedModel?: string;
}

export interface ConsolidateLoreOutput {
  title: string;
  category: string;
  subtitle: string;
  content: string;
  tags: string;
  era?: string;
  year_dr?: string;
  chronology_order: number;
}

export interface SynthesizeInboxPlanOutput {
  planSummary: string;
  actions: Array<{
    actionType: 'create' | 'update';
    targetEntryId?: string;
    title: string;
    category: string;
    subtitle?: string;
    content: string;
    tags?: string;
    era?: string;
    year_dr?: string;
    chronology_order: number;
    changeSummary: string;
  }>;
}

const ConsolidateLoreInputSchema = z.object({
  title: z.string(),
  category: z.string(),
  subtitle: z.string().optional(),
  content: z.string(),
  tags: z.string().optional(),
  instruction: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const ConsolidateLoreOutputSchema = z.object({
  title: z.string(),
  category: z.string(),
  subtitle: z.string(),
  content: z.string(),
  tags: z.string(),
  era: z.string().optional(),
  year_dr: z.string().optional(),
  chronology_order: z.number(),
});

const consolidateLorePrompt = worldAi.definePrompt({
  name: 'consolidateLorePrompt',
  input: { schema: ConsolidateLoreInputSchema },
  output: { schema: ConsolidateLoreOutputSchema },
  prompt: (input: ConsolidateLoreInput) => `${
    input.systemOverride ||
    'Sei il Maestro Storico e Archivista di D&D 5e. Riorganizzi dossier di lore eliminando ripetizioni/contraddizioni, strutturando chiaramente i paragrafi in Markdown e collocando gli eventi nella cronologia storica (es. Era, Anno CV/DR e indice numerico ordinale).'
  }

**DOSSIER DA CONSOLIDARE:**
- **Titolo:** ${input.title}
- **Categoria:** ${input.category}
- **Sottotitolo:** ${input.subtitle || ''}
- **Tag:** ${input.tags || ''}
${input.instruction ? `- **Istruzioni aggiuntive:** ${input.instruction}\n` : ''}
**CONTENUTO ATTUALE:**
${input.content}

Restituisci un JSON con:
- "title", "category" ('citta' | 'storia' | 'personaggio' | 'fazione' | 'generale'), "subtitle", "content" (deduplicato e ordinato), "tags"
- "era": Nome dell'era storica (opzionale, es. "Era delle Ombre")
- "year_dr": Anno o datazione (opzionale, es. "1492 CV")
- "chronology_order": Numero intero per l'ordinamento cronologico (es. 1492 o 0 se non databile).`,
});

export async function consolidateAndDeduplicateLore(
  input: ConsolidateLoreInput
): Promise<ConsolidateLoreOutput> {
  const { output } = await consolidateLorePrompt(input);
  return {
    title: formatTitleOrTag(output?.title || input.title),
    category: output?.category || input.category || 'generale',
    subtitle: formatTitleOrTag(output?.subtitle ?? input.subtitle ?? ''),
    content: formatNarrativeText(output?.content || input.content),
    tags: formatTitleOrTag(output?.tags ?? input.tags ?? ''),
    era: output?.era ? formatTitleOrTag(output.era) : undefined,
    year_dr: output?.year_dr ? String(output.year_dr).trim() : undefined,
    chronology_order: Number.isFinite(Number(output?.chronology_order))
      ? Number(output.chronology_order)
      : 0,
  };
}

const SynthesizeInboxInputSchema = z.object({
  inboxText: z.string(),
  canonicalText: z.string(),
  selectedModel: z.string().optional(),
});

const SynthesizeInboxOutputSchema = z.object({
  planSummary: z.string(),
  actions: z.array(
    z.object({
      actionType: z.enum(['create', 'update']),
      targetEntryId: z.string().optional(),
      title: z.string(),
      category: z.string(),
      subtitle: z.string().optional(),
      content: z.string(),
      tags: z.string().optional(),
      era: z.string().optional(),
      year_dr: z.string().optional(),
      chronology_order: z.number(),
      changeSummary: z.string(),
    })
  ),
});

const synthesizeInboxPrompt = worldAi.definePrompt({
  name: 'synthesizeInboxPrompt',
  input: { schema: SynthesizeInboxInputSchema },
  output: { schema: SynthesizeInboxOutputSchema },
  prompt: (input: { inboxText: string; canonicalText: string }) => `Sei il Gran Bibliotecario di una campagna D&D 5e.
Hai ricevuto una serie di note grezze nell'Inbox e devi fonderle intelligentemente nei dossier canonici esistenti (actionType: "update" indicando il rispettivo targetEntryId esatto) oppure creare nuovi dossier canonici ordinati (actionType: "create") quando trattano argomenti nuovi.

**DOSSIER CANONICI ESISTENTI:**
${input.canonicalText || 'Nessun dossier canonico esistente.'}

**NOTE GREZZE NELL'INBOX DA PROCESSARE:**
${input.inboxText}

REGOLE:
1. Per "update", scegli SEMPRE uno degli ID esatti elencati nei dossier canonici e produci il contenuto completo unito e deduplicato in "content".
2. Per "create", genera un dossier completo e strutturato in italiano.
3. Compila "changeSummary" spiegando brevemente cosa è stato integrato o creato.

Restituisci JSON con "planSummary" e array "actions".`,
});

export async function synthesizeInboxNotes(
  inboxNotes: Array<{ id: string; content: string }>,
  canonicalEntries: Array<{ id: string; title: string; category: string; content: string }>
): Promise<SynthesizeInboxPlanOutput> {
  const inboxText = inboxNotes
    .map((n, i) => `[Nota ${i + 1} - ID:${n.id}]\n${n.content}`)
    .join('\n\n---\n\n');

  const canonicalText = canonicalEntries
    .map(
      (c) =>
        `[ID:${c.id}] (${c.category}) **${c.title}**\n${String(c.content || '').slice(0, 1200)}`
    )
    .join('\n\n---\n\n');

  const { output } = await synthesizeInboxPrompt({ inboxText, canonicalText });
  const canonicalIds = new Set(canonicalEntries.map((c) => c.id));
  const rawActions = Array.isArray(output?.actions) ? output.actions : [];

  return {
    planSummary: formatNarrativeText(
      output?.planSummary || `Sintetizzate ${inboxNotes.length} note in dossier canonici.`
    ),
    actions: rawActions.map((act: any) => {
      const isValidUpdate = act?.actionType === 'update' && act?.targetEntryId && canonicalIds.has(act.targetEntryId);
      return {
        actionType: isValidUpdate ? 'update' : 'create',
        targetEntryId: isValidUpdate ? act.targetEntryId : undefined,
        title: formatTitleOrTag(act?.title || 'Nuovo Dossier'),
        category: act?.category || 'generale',
        subtitle: act?.subtitle ? formatTitleOrTag(act.subtitle) : undefined,
        content: formatNarrativeText(act?.content || ''),
        tags: act?.tags ? formatTitleOrTag(act.tags) : undefined,
        era: act?.era ? formatTitleOrTag(act.era) : undefined,
        year_dr: act?.year_dr ? String(act.year_dr).trim() : undefined,
        chronology_order: Number.isFinite(Number(act?.chronology_order))
          ? Number(act.chronology_order)
          : 0,
        changeSummary: formatNarrativeText(act?.changeSummary || 'Sintesi automatica note Inbox'),
      };
    }),
  };
}
