import { z, worldAi } from '@/ai/genkit';
import type { GenerateLocationInput, LocationDetails } from '@/lib/types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

const GenerateLocationInputSchema = z.object({
  scale: z.string().optional(),
  style: z.string().optional(),
  atmosphere: z.string().optional(),
  population: z.string().optional(),
  prompt: z.string().optional(),
  campaignSummary: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const GenerateLocationOutputSchema = z.object({
  title: z.string(),
  sight: z.string(),
  sound: z.string(),
  smell: z.string(),
  pointsOfInterest: z.array(z.string()).default([]),
  secret: z.string(),
  mapSvg: z.string().optional(),
});

const generateLocationPrompt = worldAi.definePrompt({
  name: 'generateLocationPrompt',
  input: { schema: GenerateLocationInputSchema },
  output: { schema: GenerateLocationOutputSchema },
  prompt: (input: GenerateLocationInput) => `${
    input.systemOverride ||
    'Sei un Architetto di Mondi per Dungeons & Dragons 5e. Progetti luoghi memorabili con dettagli sensoriali ricchi in italiano.'
  }

**PARAMETRI DEL LUOGO:**
- **Scala:** ${input.scale || 'Medio'}
- **Stile:** ${input.style || 'Fantasy'}
- **Atmosfera:** ${input.atmosphere || 'Misteriosa'}
${input.population ? `- **Popolazione / Frequentazione:** ${input.population}` : ''}
${input.prompt ? `- **Prompt Richiesto:** ${input.prompt}` : ''}
${input.campaignSummary ? `- **Contesto Campagna:** ${input.campaignSummary}` : ''}

Restituisci un oggetto JSON con:
- "title": nome evocativo del luogo.
- "sight": descrizione vivida di ciò che si vede entrando o osservando l'area.
- "sound": suoni ambientali caratteristici.
- "smell": odori o sensazioni nell'aria.
- "pointsOfInterest": array di 3-5 punti di interesse interattivi concreti.
- "secret": segreto nascosto o aggancio per il Dungeon Master.`,
});

export async function generateLocation(input: GenerateLocationInput): Promise<LocationDetails> {
  const { output } = await generateLocationPrompt(input);
  return {
    title: formatTitleOrTag(output?.title || 'Luogo Misterioso'),
    sight: formatNarrativeText(output?.sight || ''),
    sound: formatNarrativeText(output?.sound || ''),
    smell: formatNarrativeText(output?.smell || ''),
    pointsOfInterest: Array.isArray(output?.pointsOfInterest)
      ? output.pointsOfInterest.map((p: any) => formatNarrativeText(String(p || ''))).filter(Boolean)
      : [],
    secret: formatNarrativeText(output?.secret || ''),
    ...(output?.mapSvg ? { mapSvg: output.mapSvg } : {}),
  };
}
