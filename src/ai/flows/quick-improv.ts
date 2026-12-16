import { z, worldAi } from '@/ai/genkit';
import { formatNarrativeText } from '@/lib/formatter';

export interface QuickImprovInput {
  campaignId?: string;
  question: string;
  numPlot: number;
  numWorld: number;
  numFalse: number;
  category?: string;
  homebrewRulesStr?: string;
  model?: string;
  selectedModel?: string;
}

export interface QuickImprovOutput {
  items: Array<{
    text: string;
    focus: 'trama' | 'mondo';
    isFalse: boolean;
  }>;
}

const QuickImprovInputSchema = z.object({
  campaignId: z.string().optional(),
  question: z.string(),
  numPlot: z.number(),
  numWorld: z.number(),
  numFalse: z.number(),
  category: z.string().optional(),
  homebrewRulesStr: z.string().optional(),
  selectedModel: z.string().optional(),
});

const QuickImprovOutputSchema = z.object({
  items: z.array(
    z.object({
      text: z.string(),
      focus: z.enum(['trama', 'mondo']),
      isFalse: z.boolean(),
    })
  ),
});

const quickImprovPrompt = worldAi.definePrompt({
  name: 'quickImprovPrompt',
  input: { schema: QuickImprovInputSchema },
  output: { schema: QuickImprovOutputSchema },
  prompt: (input: QuickImprovInput) => `Sei un Assistente d'Improvvisazione al Tavolo per Dungeon Master di D&D 5e.
Rispondi rapidamente alla domanda/situazione del DM creando spunti, dicerie o colpi di scena immediati e utilizzabili al volo in italiano.

**RICHIESTA DEL DM:**
- **Domanda / Spunto:** ${input.question}
${input.category ? `- **Categoria:** ${input.category}` : ''}
- **Spunti orientati alla TRAMA (focus: "trama"):** ${input.numPlot}
- **Spunti orientati al MONDO / AMBIENTAZIONE (focus: "mondo"):** ${input.numWorld}
- **Voci FALSE / Depistaggi da mescolare (isFalse: true):** ${input.numFalse}
${input.homebrewRulesStr ? `- **Regole Homebrew Campagna:** ${input.homebrewRulesStr}` : ''}

Genera esattamente ${Math.max(1, (input.numPlot || 0) + (input.numWorld || 0))} elementi totali in "items", di cui esatti ${Math.max(0, input.numFalse || 0)} marcati con "isFalse": true e i restanti con "isFalse": false. Rispetta il numero richiesto per focus "trama" e "mondo".`,
});

export async function quickImprov(input: QuickImprovInput): Promise<QuickImprovOutput> {
  const normalizedInput: QuickImprovInput = {
    ...input,
    selectedModel: input.selectedModel || input.model,
  };
  const { output } = await quickImprovPrompt(normalizedInput);
  const rawItems = Array.isArray(output?.items) ? output.items : [];
  return {
    items: rawItems
      .map((it: any) => ({
        text: formatNarrativeText(String(it?.text || '')),
        focus: (it?.focus === 'mondo' ? 'mondo' : 'trama') as 'trama' | 'mondo',
        isFalse: Boolean(it?.isFalse),
      }))
      .filter((it) => it.text.length > 0),
  };
}
