import { z, shopAi } from '@/ai/genkit';
import type { GenerateTreasureInput, TreasureItem } from '@/lib/types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

export interface GenerateTreasureOutput {
  title: string;
  items: TreasureItem[];
}

const GenerateTreasureInputSchema = z.object({
  location: z.string(),
  valueType: z.string(),
  specificGold: z.number().optional(),
  allowedTypes: z.array(z.string()),
  quantity: z.number(),
  campaignSummary: z.string().optional(),
  homebrewRules: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const TreasureItemSchema = z.object({
  name: z.string(),
  type: z.string(),
  rarity: z.string(),
  description: z.string(),
  cost: z.string(),
  weight: z.string().optional(),
  isCursed: z.boolean().optional(),
  techType: z.enum(['damage', 'defense', 'cure', 'alchemy', 'charges', 'reward', 'none']).optional(),
});

const GenerateTreasureOutputSchema = z.object({
  title: z.string(),
  items: z.array(TreasureItemSchema),
});

const generateTreasurePrompt = shopAi.definePrompt({
  name: 'generateTreasurePrompt',
  input: { schema: GenerateTreasureInputSchema },
  output: { schema: GenerateTreasureOutputSchema },
  prompt: (input: GenerateTreasureInput) => `${
    input.systemOverride ||
    'Sei il Maestro dei Tesori di Dungeons & Dragons 5e. Generi bottini coerenti, evocativi e bilanciati in italiano, includendo sempre pesi realistici in Kg (es. "0.5 kg", "1.5 kg").'
  }

**SPECIFICHE BOTTINO:**
- **Luogo / Contenitore / Mostro:** ${input.location}
- **Fascia di Valore / Tier:** ${input.valueType}${input.specificGold ? ` (Budget target circa ${input.specificGold} mo)` : ''}
- **Tipologie Consentite:** ${(input.allowedTypes || []).join(', ') || 'Tutte'}
- **Quantità Esatta Oggetti:** ${Math.max(1, input.quantity || 3)}
${input.campaignSummary ? `- **Contesto Campagna:** ${input.campaignSummary}` : ''}
${input.homebrewRules ? `- **Regole Homebrew Attive:** ${input.homebrewRules}` : ''}

Restituisci un JSON con:
- "title": Titolo del bottino
- "items": Array esatto di ${Math.max(1, input.quantity || 3)} oggetti con "name", "type", "rarity", "cost" (in mo), "weight" (in kg, es. "0.5 kg"), "techType", "isCursed", "description".`,
});

export async function generateTreasure(input: GenerateTreasureInput): Promise<GenerateTreasureOutput> {
  const { output } = await generateTreasurePrompt(input);
  const rawItems = Array.isArray(output?.items) ? output.items : [];
  return {
    title: formatTitleOrTag(output?.title || `Tesoro: ${input.location}`),
    items: rawItems.map((item: any) => ({
      name: formatTitleOrTag(item?.name || 'Oggetto Prezioso'),
      type: formatTitleOrTag(item?.type || 'Tesoro'),
      rarity: formatTitleOrTag(item?.rarity || 'Comune'),
      description: formatNarrativeText(item?.description || ''),
      cost: String(item?.cost || '25 mo').trim(),
      weight: item?.weight ? String(item.weight).trim() : '0.5 kg',
      isCursed: Boolean(item?.isCursed),
      techType: item?.techType || 'none',
    })),
  };
}
