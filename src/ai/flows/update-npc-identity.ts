import { z, worldAi } from '@/ai/genkit';
import type { NpcDetails } from '@/lib/types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

export interface UpdateNpcIdentityInput {
  npcName: string;
  npcRace?: string;
  history: string;
  campaignSummary?: string;
  systemOverride?: string;
  selectedModel?: string;
}

const UpdateNpcIdentityInputSchema = z.object({
  npcName: z.string(),
  npcRace: z.string().optional(),
  history: z.string(),
  campaignSummary: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const UpdateNpcIdentityOutputSchema = z.object({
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

const updateNpcIdentityPrompt = worldAi.definePrompt({
  name: 'updateNpcIdentityPrompt',
  input: { schema: UpdateNpcIdentityInputSchema },
  output: { schema: UpdateNpcIdentityOutputSchema },
  prompt: (input: UpdateNpcIdentityInput) => `${
    input.systemOverride ||
    'Sei un Maestro delle Relazioni e dei PNG per Dungeons & Dragons 5e. Aggiorni e completi le schede dei personaggi non giocanti in italiano basandoti rigorosamente sugli eventi reali delle sessioni.'
  }

**PNG DA AGGIORNARE:**
- **Nome:** ${input.npcName}
- **Razza:** ${input.npcRace || 'Umano'}
${input.campaignSummary ? `\n**RIASSUNTO CAMPAGNA:**\n${input.campaignSummary}` : ''}

**STORIA ED EVENTI REGISTRATI NELLE SESSIONI:**
${input.history || 'Nessuna azione registrata finora.'}

Aggiorna e completa l'identità del PNG in modo coerente con la sua storia. Restituisci un JSON con:
"name", "race", "gender", "age", "status", "alignment", "occupation", "appearance", "personality", "mannerism", "secret", "encounterHook".`,
});

export async function updateNpcIdentity(input: UpdateNpcIdentityInput): Promise<NpcDetails> {
  const { output } = await updateNpcIdentityPrompt(input);
  return {
    name: formatTitleOrTag(output?.name || input.npcName),
    race: formatTitleOrTag(output?.race || input.npcRace || 'Umano'),
    gender: output?.gender || 'Maschio',
    age: output?.age || 'Adulto',
    status: output?.status || 'Normale',
    alignment: output?.alignment || 'Neutrale',
    occupation: formatNarrativeText(output?.occupation || 'Avventuriero'),
    appearance: formatNarrativeText(output?.appearance || ''),
    personality: formatNarrativeText(output?.personality || ''),
    mannerism: formatNarrativeText(output?.mannerism || ''),
    secret: formatNarrativeText(output?.secret || ''),
    encounterHook: formatNarrativeText(output?.encounterHook || ''),
  };
}
