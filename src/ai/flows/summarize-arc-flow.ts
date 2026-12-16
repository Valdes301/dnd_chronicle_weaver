import { z, summaryAi } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

const SummarizeArcInputSchema = z.object({
  arcTitle: z.string(),
  existingSummary: z.string().optional(),
  sessions: z.array(
    z.object({
      sessionNumber: z.number(),
      title: z.string(),
      notes: z.string(),
    })
  ),
  campaignContext: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const SummarizeArcOutputSchema = z.object({
  newTitle: z.string(),
  summary: z.string(),
  worldImpact: z.string(),
});

export type SummarizeArcInput = z.infer<typeof SummarizeArcInputSchema>;
export type SummarizeArcOutput = z.infer<typeof SummarizeArcOutputSchema>;

const summarizeArcPrompt = summaryAi.definePrompt({
  name: 'summarizeArcPrompt',
  input: { schema: SummarizeArcInputSchema },
  output: { schema: SummarizeArcOutputSchema },
  prompt: (input: SummarizeArcInput) => {
    const sessionsText = input.sessions
      .map((s) => `### Sessione ${s.sessionNumber}: ${s.title}\n${s.notes}`)
      .join('\n\n---\n\n');

    return `${
      input.systemOverride ||
      'Sei il Grande Cronista degli Archi Narrativi per D&D 5e. Sintetizza gli eventi in italiano.'
    }

**Titolo Attuale dell'Arco:** ${input.arcTitle}
${input.existingSummary ? `**Riassunto Precedente:** ${input.existingSummary}\n` : ''}
${input.campaignContext ? `**Contesto Compendio Globale:**\n${input.campaignContext}\n` : ''}

**SESSIONI DELL'ARCO:**
${sessionsText}

Genera un oggetto JSON con:
- "newTitle": titolo epico aggiornato per l'arco (mantieni o migliora quello esistente).
- "summary": riassunto completo, fluido e leggibile degli eventi dell'arco.
- "worldImpact": conseguenze durature sul mondo, fazioni, PNG e minacce future.`;
  },
});

export async function summarizeArc(input: SummarizeArcInput): Promise<SummarizeArcOutput> {
  const { output } = await summarizeArcPrompt(input);
  return {
    newTitle: formatTitleOrTag(output?.newTitle || input.arcTitle),
    summary: formatNarrativeText(output?.summary || input.existingSummary || ''),
    worldImpact: formatNarrativeText(output?.worldImpact || 'Nessuna conseguenza registrata.'),
  };
}
