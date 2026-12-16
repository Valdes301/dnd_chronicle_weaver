import { z, worldAi } from '@/ai/genkit';
import type { CombatDetails, GenerateCombatInput } from '@/lib/types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

const GenerateCombatInputSchema = z.object({
  difficulty: z.string(),
  units: z.array(
    z.object({
      quantity: z.number(),
      race: z.string(),
      role: z.string(),
    })
  ),
  environment: z.string().optional(),
  campaignSummary: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const GenerateCombatOutputSchema = z.object({
  title: z.string(),
  scenario: z.string(),
  enemies: z.array(
    z.object({
      name: z.string(),
      quantity: z.number(),
      stats: z.string(),
      description: z.string(),
    })
  ),
  strategy: z.string(),
  xpTotal: z.number(),
});

const generateCombatPrompt = worldAi.definePrompt({
  name: 'generateCombatPrompt',
  input: { schema: GenerateCombatInputSchema },
  output: { schema: GenerateCombatOutputSchema },
  prompt: (input: GenerateCombatInput) => {
    const unitsDesc = (input.units || [])
      .map((u) => `- ${u.quantity}x ${u.race} (${u.role})`)
      .join('\n');

    return `${
      input.systemOverride ||
      'Sei uno Stratega di Combattimento e Dungeon Master esperto di D&D 5e. Progetti scontri tattici bilanciati, memorabili e con statistiche complete in italiano.'
    }

**PARAMETRI SCONTRO:**
- **Difficoltà Target:** ${input.difficulty}
- **Ambiente / Terreno:** ${input.environment || 'Qualsiasi ambiente adatto'}
- **Unità / Nemici richiesti:**
${unitsDesc || '- 3x Predoni generici'}
${input.campaignSummary ? `\n- **Contesto Campagna:** ${input.campaignSummary}` : ''}

Restituisci un JSON con:
- "title": Titolo evocativo dello scontro
- "scenario": Descrizione tattica del campo di battaglia, pericoli ambientali e posizionamento iniziale
- "enemies": Array di nemici corrispondenti alle unità richieste con:
  - "name": Nome dell'unità
  - "quantity": Numero esemplari
  - "stats": Statblock sintetico ma completo (CA, PF, Velocità, attacchi principali con tiri per colpire e danni)
  - "description": Aspetto e abilità peculiari
- "strategy": Tattica intelligente usata dai nemici e possibili sviluppi/ritirate
- "xpTotal": Punti Esperienza totali numerici dell'incontro.`;
  },
});

export async function generateCombat(input: GenerateCombatInput): Promise<CombatDetails> {
  const { output } = await generateCombatPrompt(input);
  const rawEnemies = Array.isArray(output?.enemies) ? output.enemies : [];
  return {
    title: formatTitleOrTag(output?.title || `Scontro (${input.difficulty})`),
    scenario: formatNarrativeText(output?.scenario || ''),
    enemies: rawEnemies.map((e: any) => ({
      name: formatTitleOrTag(e?.name || 'Avversario'),
      quantity: Math.max(1, Number(e?.quantity) || 1),
      stats: formatNarrativeText(e?.stats || 'CA 12, PF 15'),
      description: formatNarrativeText(e?.description || ''),
    })),
    strategy: formatNarrativeText(output?.strategy || ''),
    xpTotal: Math.max(0, Number(output?.xpTotal) || 100),
  };
}
