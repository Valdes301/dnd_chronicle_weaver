import { z, worldAi } from '@/ai/genkit';
import type { NpcDetails } from '@/lib/types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

export interface DeepNpcElaborationInput {
  npcName: string;
  npcRace?: string;
  campaignSetting?: string;
  allSessionsText: string;
  systemOverride?: string;
  selectedModel?: string;
}

export interface DeepNpcElaborationOutput {
  identity: NpcDetails;
  events: Array<{
    sessionNumber: number;
    eventDescription: string;
  }>;
}

const DeepNpcElaborationInputSchema = z.object({
  npcName: z.string(),
  npcRace: z.string().optional(),
  campaignSetting: z.string().optional(),
  allSessionsText: z.string(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const DeepNpcElaborationOutputSchema = z.object({
  identity: z.object({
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
  }),
  events: z.array(
    z.object({
      sessionNumber: z.number(),
      eventDescription: z.string(),
    })
  ),
});

const deepNpcElaborationPrompt = worldAi.definePrompt({
  name: 'deepNpcElaborationPrompt',
  input: { schema: DeepNpcElaborationInputSchema },
  output: { schema: DeepNpcElaborationOutputSchema },
  prompt: (input: DeepNpcElaborationInput) => `${
    input.systemOverride ||
    'Sei un Archivista Supremo di Dungeons & Dragons 5e. Analizzi tutte le sessioni di una campagna per ricostruire identità completa e cronologia esatta di un PNG.'
  }

**PNG DA ANALIZZARE:**
- **Nome:** ${input.npcName}
- **Razza:** ${input.npcRace || 'Umano'}
${input.campaignSetting ? `- **Ambientazione:** ${input.campaignSetting}` : ''}

**TESTI COMPLETI DELLE SESSIONI:**
${input.allSessionsText || 'Nessuna sessione disponibile.'}

Estrai tutti gli eventi rilevanti che riguardano "${input.npcName}" indicandone il "sessionNumber" numerico esatto e ricostruisci la sua identità completa in italiano.`,
});

export async function deepNpcElaboration(
  input: DeepNpcElaborationInput
): Promise<DeepNpcElaborationOutput> {
  const { output } = await deepNpcElaborationPrompt(input);
  const rawIdentity = output?.identity || {};
  const rawEvents = Array.isArray(output?.events) ? output.events : [];

  return {
    identity: {
      name: formatTitleOrTag(rawIdentity.name || input.npcName),
      race: formatTitleOrTag(rawIdentity.race || input.npcRace || 'Umano'),
      gender: rawIdentity.gender || 'Maschio',
      age: rawIdentity.age || 'Adulto',
      status: rawIdentity.status || 'Normale',
      alignment: rawIdentity.alignment || 'Neutrale',
      occupation: formatNarrativeText(rawIdentity.occupation || 'Avventuriero'),
      appearance: formatNarrativeText(rawIdentity.appearance || ''),
      personality: formatNarrativeText(rawIdentity.personality || ''),
      mannerism: formatNarrativeText(rawIdentity.mannerism || ''),
      secret: formatNarrativeText(rawIdentity.secret || ''),
      encounterHook: formatNarrativeText(rawIdentity.encounterHook || ''),
    },
    events: rawEvents
      .map((ev: any) => ({
        sessionNumber: Number(ev?.sessionNumber) || 1,
        eventDescription: formatNarrativeText(String(ev?.eventDescription || '')),
      }))
      .filter((ev) => ev.eventDescription.length > 0),
  };
}
