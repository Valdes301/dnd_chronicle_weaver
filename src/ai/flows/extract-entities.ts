import { z, extractionAi } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag, sanitizeMonsterType } from '@/lib/formatter';

const ExtractEntitiesInputSchema = z.object({
  storyText: z.string(),
  existingCharacters: z.array(z.string()).optional().default([]),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const ExtractEntitiesOutputSchema = z.object({
  newMagicItems: z
    .array(
      z.object({
        name: z.string(),
        type: z.string().default('Oggetto meraviglioso'),
        rarity: z.string().default('Comune'),
        attunement: z.string().optional().default('No'),
        description: z.string().default(''),
        cost: z.string().optional().default('N/D'),
        damage: z.string().optional().default(''),
        weight: z.string().optional().default(''),
      })
    )
    .default([]),
  newMonsters: z
    .array(
      z.object({
        name: z.string(),
        type: z.string().default('Mostro'),
        armorClass: z.string().default('12'),
        hitPoints: z.string().default('20'),
        challenge: z.string().default('1'),
        description: z.string().default(''),
      })
    )
    .default([]),
  rewards: z
    .array(
      z.object({
        name: z.string(),
        description: z.string().default(''),
      })
    )
    .default([]),
  characterEvents: z
    .array(
      z.object({
        name: z.string(),
        event: z.string(),
        isNew: z.boolean().default(true),
      })
    )
    .default([]),
});

export type ExtractEntitiesInput = z.infer<typeof ExtractEntitiesInputSchema>;
export type ExtractEntitiesOutput = z.infer<typeof ExtractEntitiesOutputSchema>;

const extractEntitiesPrompt = extractionAi.definePrompt({
  name: 'extractEntitiesPrompt',
  input: { schema: ExtractEntitiesInputSchema },
  output: { schema: ExtractEntitiesOutputSchema },
  prompt: (input: ExtractEntitiesInput) => `${
    input.systemOverride ||
    'Sei un analista ed archivista esperto di D&D 5e. Estrai con precisione tutte le entità narrative dal testo della sessione in italiano.'
  }

**PERSONAGGI GIÀ NOTI (per impostare isNew = false se già presenti, altrimenti isNew = true):**
${input.existingCharacters.length > 0 ? input.existingCharacters.join(', ') : 'Nessuno specificato'}

**TESTO DELLA SESSIONE:**
${input.storyText}

Estrai rigorosamente in JSON:
- "newMagicItems": armi, armature o oggetti magici/unici trovati o citati (includi peso stimato in kg in "weight" se applicabile, costo in "cost", danno in "damage").
- "newMonsters": nemici, creature o mostri incontrati con statistiche stimate 5e (armorClass, hitPoints, challenge, type, description).
- "rewards": ricompense non magiche, monete, favori politici o tesori descrittivi (name, description).
- "characterEvents": eventi chiave relativi a PNG incontrati o coinvolti ("name", "event", "isNew").`,
});

export async function extractEntities(
  input: ExtractEntitiesInput
): Promise<ExtractEntitiesOutput> {
  const { output } = await extractEntitiesPrompt(input);
  const existingSet = new Set(
    (input.existingCharacters || []).map((c) => c.trim().toLowerCase()).filter(Boolean)
  );

  return {
    newMagicItems: Array.isArray(output?.newMagicItems)
      ? output.newMagicItems
          .filter((i: any) => i && i.name)
          .map((i: any) => ({
            name: formatTitleOrTag(i.name),
            type: i.type || 'Oggetto meraviglioso',
            rarity: i.rarity || 'Comune',
            attunement: i.attunement || 'No',
            description: formatNarrativeText(i.description || ''),
            cost: i.cost || 'N/D',
            damage: i.damage || '',
            weight: i.weight || '',
          }))
      : [],
    newMonsters: Array.isArray(output?.newMonsters)
      ? output.newMonsters
          .filter((m: any) => m && m.name)
          .map((m: any) => ({
            name: formatTitleOrTag(m.name),
            type: sanitizeMonsterType(m.type || 'Mostro'),
            armorClass: String(m.armorClass || '12'),
            hitPoints: String(m.hitPoints || '20'),
            challenge: String(m.challenge || '1'),
            description: formatNarrativeText(m.description || ''),
          }))
      : [],
    rewards: Array.isArray(output?.rewards)
      ? output.rewards
          .filter((r: any) => r && r.name)
          .map((r: any) => ({
            name: formatTitleOrTag(r.name),
            description: formatNarrativeText(r.description || ''),
          }))
      : [],
    characterEvents: Array.isArray(output?.characterEvents)
      ? output.characterEvents
          .filter((e: any) => e && e.name && e.event)
          .map((e: any) => ({
            name: formatTitleOrTag(e.name),
            event: formatNarrativeText(e.event),
            isNew: existingSet.has(String(e.name).trim().toLowerCase()) ? false : Boolean(e.isNew ?? true),
          }))
      : [],
  };
}
