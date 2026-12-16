import { z, worldAi } from '@/ai/genkit';
import type { GenerateNpcInput, NpcDetails } from '@/lib/types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

const GenerateNpcInputSchema = z.object({
  gender: z.string().optional(),
  age: z.string().optional(),
  status: z.string().optional(),
  alignment: z.string().optional(),
  race: z.string().optional(),
  campaignSummary: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const GenerateNpcOutputSchema = z.object({
  name: z.string(),
  race: z.string(),
  gender: z.string().optional(),
  age: z.string().optional(),
  status: z.string().optional(),
  alignment: z.string().optional(),
  occupation: z.string(),
  appearance: z.string(),
  personality: z.string(),
  mannerism: z.string(),
  secret: z.string(),
  encounterHook: z.string(),
});

const generateNpcPrompt = worldAi.definePrompt({
  name: 'generateNpcPrompt',
  input: { schema: GenerateNpcInputSchema },
  output: { schema: GenerateNpcOutputSchema },
  prompt: (input: GenerateNpcInput) => `${
    input.systemOverride ||
    'Sei un Maestro delle Relazioni e dei PNG per Dungeons & Dragons 5e. Crei personaggi tridimensionali, credibili e ricchi di spunti interpretativi in italiano.'
  }

**SPECIFICHE RICHIESTE:**
- **Genere:** ${input.gender || 'Qualsiasi'}
- **Età:** ${input.age || 'Adulto'}
- **Stato Sociale / Condizione:** ${input.status || 'Normale'}
- **Allineamento:** ${input.alignment || 'Neutrale'}
- **Razza:** ${input.race || 'Scegli una razza coerente con D&D 5e'}
${input.campaignSummary ? `- **Contesto Campagna:** ${input.campaignSummary}` : ''}

Restituisci un JSON con:
- "name", "race", "gender", "age", "status", "alignment", "occupation", "appearance", "personality", "mannerism", "secret", "encounterHook".`,
});

export async function generateNpc(input: GenerateNpcInput): Promise<NpcDetails> {
  const { output } = await generateNpcPrompt(input);
  return {
    name: formatTitleOrTag(output?.name || 'Viandante Senza Nome'),
    race: formatTitleOrTag(output?.race || input.race || 'Umano'),
    gender: output?.gender || input.gender || 'Maschio',
    age: output?.age || input.age || 'Adulto',
    status: output?.status || input.status || 'Normale',
    alignment: output?.alignment || input.alignment || 'Neutrale',
    occupation: formatNarrativeText(output?.occupation || 'Avventuriero'),
    appearance: formatNarrativeText(output?.appearance || ''),
    personality: formatNarrativeText(output?.personality || ''),
    mannerism: formatNarrativeText(output?.mannerism || ''),
    secret: formatNarrativeText(output?.secret || ''),
    encounterHook: formatNarrativeText(output?.encounterHook || ''),
  };
}
