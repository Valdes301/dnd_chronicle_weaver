import { z, summaryAi } from '@/ai/genkit';
import { formatNarrativeText } from '@/lib/formatter';

const InitializeCampaignInputSchema = z.object({
  campaignName: z.string(),
  setting: z.string(),
  description: z.string().optional(),
  selectedModel: z.string().optional(),
});

const InitializeCampaignOutputSchema = z.object({
  initial_summary: z.string(),
});

export type InitializeCampaignInput = z.infer<typeof InitializeCampaignInputSchema>;
export type InitializeCampaignOutput = z.infer<typeof InitializeCampaignOutputSchema>;

const initializePrompt = summaryAi.definePrompt({
  name: 'initializeCampaignPrompt',
  input: { schema: InitializeCampaignInputSchema },
  output: { schema: InitializeCampaignOutputSchema },
  prompt: (input: InitializeCampaignInput) => `Sei un esperto Dungeon Master e narratore di Dungeons & Dragons 5e.
Genera una sinossi iniziale epica, evocativa e ben strutturata in italiano per la seguente campagna.

- **Nome Campagna:** ${input.campaignName}
- **Ambientazione:** ${input.setting}
- **Premessa / Descrizione:** ${input.description || 'Avventura fantasy classica ricca di misteri, fazioni e pericoli.'}

Scrivi una sinossi chiara che introduca l'atmosfera del mondo, le tensioni principali e gli spunti iniziali per il gruppo di avventurieri.
Restituisci un oggetto JSON con la chiave "initial_summary".`,
});

export async function initializeCampaign(
  input: InitializeCampaignInput
): Promise<InitializeCampaignOutput> {
  const { output } = await initializePrompt(input);
  return {
    initial_summary: formatNarrativeText(
      output?.initial_summary || `Campagna "${input.campaignName}" ambientata in ${input.setting}.`
    ),
  };
}
