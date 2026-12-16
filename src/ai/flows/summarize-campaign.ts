import { z, summaryAi } from '@/ai/genkit';
import { formatNarrativeText } from '@/lib/formatter';

const SummarizeCampaignInputSchema = z.object({
  campaignHistory: z.string(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const SummarizeCampaignOutputSchema = z.object({
  summary: z.string(),
});

export type SummarizeCampaignInput = z.infer<typeof SummarizeCampaignInputSchema>;
export type SummarizeCampaignOutput = z.infer<typeof SummarizeCampaignOutputSchema>;

const summarizeCampaignPrompt = summaryAi.definePrompt({
  name: 'summarizeCampaignPrompt',
  input: { schema: SummarizeCampaignInputSchema },
  output: { schema: SummarizeCampaignOutputSchema },
  prompt: (input: SummarizeCampaignInput) => `${
    input.systemOverride ||
    'Sei il Grande Cronista di D&D 5e. Distilla le sessioni giocate in una sinossi epica, chiara e cronologicamente coerente in italiano.'
  }

**CRONACA DELLE SESSIONI:**
${input.campaignHistory}

Produci una sinossi aggiornata e ben organizzata che evidenzi trama principale, scelte cruciali del party, alleanze e minacce aperte.
Restituisci un oggetto JSON con la chiave "summary".`,
});

export async function summarizeCampaign(
  input: SummarizeCampaignInput
): Promise<SummarizeCampaignOutput> {
  const { output } = await summarizeCampaignPrompt(input);
  return {
    summary: formatNarrativeText(output?.summary || ''),
  };
}
