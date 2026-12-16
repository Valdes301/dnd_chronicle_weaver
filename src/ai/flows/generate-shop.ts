import { z, shopAi } from '@/ai/genkit';
import type { GenerateShopInput, ShopItem } from '@/lib/types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

export interface GenerateShopOutput {
  shopName: string;
  ownerName: string;
  ownerDescription: string;
  customItems: ShopItem[];
}

const GenerateShopInputSchema = z.object({
  shopType: z.string(),
  campaignSummary: z.string().optional(),
  numAiItems: z.number().optional(),
  generateCursed: z.boolean().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const ShopItemSchema = z.object({
  name: z.string(),
  type: z.string(),
  rarity: z.string(),
  cost: z.string(),
  description: z.string(),
  damage: z.string().optional(),
  weight: z.string().optional(),
  techType: z.enum(['damage', 'defense', 'cure', 'alchemy', 'charges', 'reward', 'none']).optional(),
  isCursed: z.boolean().optional(),
});

const GenerateShopOutputSchema = z.object({
  shopName: z.string(),
  ownerName: z.string(),
  ownerDescription: z.string(),
  customItems: z.array(ShopItemSchema),
});

const generateShopPrompt = shopAi.definePrompt({
  name: 'generateShopPrompt',
  input: { schema: GenerateShopInputSchema },
  output: { schema: GenerateShopOutputSchema },
  prompt: (input: GenerateShopInput) => {
    const isBernard = input.shopType === 'Bernard';
    const itemCount = typeof input.numAiItems === 'number' ? Math.max(0, input.numAiItems) : 3;
    const cursedAllowed = !isBernard && Boolean(input.generateCursed);

    return `${
      input.systemOverride ||
      'Sei un Negoziante Creativo e Maestro d’Armi ed Oggetti Magici per Dungeons & Dragons 5e. Generi botteghe memorabili e inventari dettagliati in italiano con pesi realistici in Kg (es. "1.5 kg", "0.5 kg").'
    }

**SPECIFICHE BOTTEGA:**
- **Tipologia / Stile:** ${input.shopType}
${isBernard ? '- **NOTA SPECIALE BERNARD:** Questo è "Il magnifico emporio di Bernard". Il nome del negozio DEVE essere esattamente "Il magnifico emporio di Bernard". Bernard è un eccentrico mercante errante appassionato di pozioni e reliquie sicure: NON vende MAI oggetti maledetti ("isCursed": false). Includi almeno una pozione alchemica/curativa nell\'inventario se generi oggetti.' : ''}
- **Numero di oggetti unici IA da creare:** ${itemCount}${itemCount === 0 ? ' (restituisci array "customItems" vuoto [])' : ''}
- **Oggetti Maledetti Consentiti:** ${cursedAllowed ? 'Sì (puoi includere 1-2 oggetti intriganti con isCursed: true)' : 'No (tutti gli oggetti con isCursed: false)'}
${input.campaignSummary ? `- **Contesto Campagna:** ${input.campaignSummary}` : ''}

Restituisci un JSON con:
- "shopName": Nome evocativo della bottega${isBernard ? ' ("Il magnifico emporio di Bernard")' : ''}
- "ownerName": Nome e razza/titolo del proprietario
- "ownerDescription": Aspetto, personalità e modi di fare del proprietario
- "customItems": Array di ${itemCount} oggetti con "name", "type", "rarity", "cost", "weight" (sempre espresso in kg, es. "0.5 kg", "2 kg"), "damage" (se applicabile), "techType" ('damage' | 'defense' | 'cure' | 'alchemy' | 'charges' | 'reward' | 'none'), "isCursed", "description".`;
  },
});

export async function generateShop(input: GenerateShopInput): Promise<GenerateShopOutput> {
  const isBernard = input.shopType === 'Bernard';
  const requestedCount = typeof input.numAiItems === 'number' ? Math.max(0, input.numAiItems) : 3;
  const { output } = await generateShopPrompt(input);

  const rawItems = requestedCount === 0 ? [] : Array.isArray(output?.customItems) ? output.customItems : [];

  return {
    shopName: isBernard
      ? 'Il magnifico emporio di Bernard'
      : formatTitleOrTag(output?.shopName || `Bottega (${input.shopType})`),
    ownerName: formatTitleOrTag(
      output?.ownerName || (isBernard ? 'Bernard l\'Eccentrico' : 'Mercante Locale')
    ),
    ownerDescription: formatNarrativeText(output?.ownerDescription || ''),
    customItems: rawItems.slice(0, requestedCount || rawItems.length).map((item: any) => ({
      name: formatTitleOrTag(item?.name || 'Oggetto Misterioso'),
      type: formatTitleOrTag(item?.type || 'Oggetto Meraviglioso'),
      rarity: formatTitleOrTag(item?.rarity || 'Comune'),
      cost: String(item?.cost || '50 mo').trim(),
      weight: item?.weight ? String(item.weight).trim() : '0.5 kg',
      damage: item?.damage || undefined,
      techType: item?.techType || 'none',
      source: 'ai',
      isCursed: isBernard ? false : Boolean(item?.isCursed),
      description: formatNarrativeText(item?.description || ''),
    })),
  };
}
