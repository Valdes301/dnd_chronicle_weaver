import { storyAi } from '@/ai/genkit';
import {
  GenerateNextSessionInputSchema,
  GenerateNextSessionOutputSchema,
  type GenerateNextSessionInput,
  type GenerateNextSessionOutput,
} from '@/lib/quest-types';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

const generateNextSessionPrompt = storyAi.definePrompt({
  name: 'generateNextSessionPrompt',
  input: { schema: GenerateNextSessionInputSchema },
  output: { schema: GenerateNextSessionOutputSchema },
  prompt: (input: GenerateNextSessionInput) => {
    const systemHeader =
      input.systemOverride ||
      `Sei un Dungeon Master leggendario e autore esperto per Dungeons & Dragons 5e (edizione 2014/2024). Scrivi sempre in italiano ricco, evocativo e immediatamente giocabile al tavolo.`;

    return `${systemHeader}

**CONTESTO CAMPAGNA:**
- **Nome:** ${input.campaignName || 'Campagna D&D'}
- **Ambientazione:** ${input.campaignSetting || 'Fantasy D&D 5e'}
${input.campaignSummary ? `- **Sinossi Generale:**\n${input.campaignSummary}` : ''}
${input.recentSessionsSummary ? `- **Ultime Sessioni:**\n${input.recentSessionsSummary}` : ''}
${input.loreContext ? `- **Lore & Enciclopedia del Mondo:**\n${input.loreContext}` : ''}
${input.homebrewRules ? `- **Regole Homebrew Attive:**\n${input.homebrewRules}` : ''}

**PERSONAGGI GIOCANTI (PG):**
${input.playerCharacters || 'Gruppo di avventurieri (Livello 3)'}

${input.granularDirectives ? `**DIRETTIVE GRANULARI DEL MASTER:**\n${input.granularDirectives}\n` : ''}
${input.customPrompt ? `**INDICAZIONI PRINCIPALI DEL MASTER:**\n${input.customPrompt}\n` : ''}
${
  input.storyToModify
    ? `**BOZZA DA MODIFICARE:**\n${input.storyToModify}\n\n**ISTRUZIONI DI REVISIONE:**\n${input.modificationRequest || 'Migliora e arricchisci la sessione.'}\n`
    : ''
}

**ISTRUZIONI DI STRUTTURA:**
1. Crea un titolo solenne ed evocativo in "titleProposal".
2. Scrivi la quest completa in Markdown in "sessionOutline" divisa per Scene, includendo:
   - Riquadri descrittivi da leggere ad alta voce ai giocatori (usando blockquote \`> ...\`).
   - Dialoghi realistici con i PNG, indizi sensoriali, bivi narrativi e prove di abilità con CD suggerite.
   - Eventuali scontri tattici o trappole coerenti con il livello del gruppo.
3. Calcola "xpAward" (PX totali realistici 5e) e compila "xpDetails" (combatXp, questMilestoneXp, explorationXp, roleplayDilemmaXp, xpBreakdownNotes).
4. In "entities", elenca PNG, Oggetti Magici ("MagicItem"), Mostri ("Monster") o Luoghi ("Location") nuovi introdotti nella storia (NON inserire i PG tra i PNG).

Restituisci ESCLUSIVAMENTE un JSON valido conforme allo schema.`;
  },
});

export async function generateNextSession(
  input: GenerateNextSessionInput
): Promise<GenerateNextSessionOutput> {
  const { output } = await generateNextSessionPrompt(input);
  const titleProposal = formatTitleOrTag(output?.titleProposal) || 'Nuova Quest';
  const sessionOutline = formatNarrativeText(output?.sessionOutline || '');
  const xpAward = Number.isFinite(Number(output?.xpAward)) ? Math.max(0, Number(output.xpAward)) : 300;
  const entities = Array.isArray(output?.entities)
    ? output.entities.map((ent: any) => ({
        name: formatTitleOrTag(ent?.name || 'Entità'),
        type: String(ent?.type || 'NPC').trim(),
        description: formatNarrativeText(ent?.description || ''),
        stats: ent?.stats,
      }))
    : [];

  return {
    titleProposal,
    sessionOutline,
    xpAward,
    xpDetails: output?.xpDetails,
    entities,
  };
}
