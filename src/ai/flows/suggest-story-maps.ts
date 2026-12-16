import { z, worldAi } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';
import type { StoryMapSuggestion } from '@/components/map-studio/types';

export type SuggestStoryMapsInput = {
  storyTitle?: string;
  storyText: string;
  campaignSetting?: string;
  knownEntities?: Array<{
    name: string;
    type: string;
    role?: string;
  }>;
  selectedModel?: string;
};

export type SuggestStoryMapsOutput = {
  suggestions: StoryMapSuggestion[];
};

const SuggestStoryMapsInputSchema = z.object({
  storyTitle: z.string().optional(),
  storyText: z.string(),
  campaignSetting: z.string().optional(),
  selectedModel: z.string().optional(),
});

const SuggestStoryMapsOutputSchema = z.object({
  suggestions: z.array(
    z.object({
      title: z.string(),
      mapType: z.enum(['Dungeon', 'Città', 'Regionale']),
      complexity: z.enum(['Semplice', 'Dettagliata']),
      reason: z.string(),
      prompt: z.string(),
    })
  ),
});

const suggestStoryMapsPrompt = worldAi.definePrompt({
  name: 'suggestStoryMapsPrompt',
  input: { schema: SuggestStoryMapsInputSchema },
  output: { schema: SuggestStoryMapsOutputSchema },
  prompt: (input: SuggestStoryMapsInput) => {
    const entitiesList =
      input.knownEntities && input.knownEntities.length > 0
        ? `\n**ENTITÀ NOTE DA CITARE NEI PROMPT SE RILEVANTI:**\n${input.knownEntities
            .slice(0, 25)
            .map((e) => `- ${e.name} (${e.type}${e.role ? `, ${e.role}` : ''})`)
            .join('\n')}`
        : '';

    return `Sei un Cartografo e Dungeon Master di D&D 5e.
Analizza la sessione/storia fornita e proponi da 2 a 4 mappe tattiche o esplorative utili per giocare al tavolo i luoghi chiave della trama.

${input.storyTitle ? `**TITOLO STORIA / SESSIONE:** ${input.storyTitle}\n` : ''}
${input.campaignSetting ? `**AMBIENTAZIONE CAMPAGNA:** ${input.campaignSetting}\n` : ''}
${entitiesList}

**TESTO DELLA STORIA:**
${input.storyText}

Per ogni mappa suggerita restituisci:
- "title": Nome chiaro del luogo da mappare
- "mapType": "Dungeon" | "Città" | "Regionale"
- "complexity": "Semplice" | "Dettagliata"
- "reason": Perché questa mappa serve in questa sessione (1 frase)
- "prompt": Prompt descrittivo ricco di dettagli spaziali, stanze, pericoli e punti chiave pronto da inviare al generatore Map Studio.`;
  },
});

export async function suggestStoryMaps(
  input: SuggestStoryMapsInput
): Promise<SuggestStoryMapsOutput> {
  const { output } = await suggestStoryMapsPrompt(input);
  const raw = Array.isArray(output?.suggestions) ? output.suggestions : [];

  return {
    suggestions: raw.map((s: any) => ({
      title: formatTitleOrTag(s?.title || 'Luogo Chiave'),
      mapType: (['Dungeon', 'Città', 'Regionale'].includes(s?.mapType)
        ? s.mapType
        : 'Dungeon') as 'Dungeon' | 'Città' | 'Regionale',
      complexity: (s?.complexity === 'Semplice' ? 'Semplice' : 'Dettagliata') as
        | 'Semplice'
        | 'Dettagliata',
      reason: formatNarrativeText(s?.reason || ''),
      prompt: formatNarrativeText(s?.prompt || ''),
    })),
  };
}
