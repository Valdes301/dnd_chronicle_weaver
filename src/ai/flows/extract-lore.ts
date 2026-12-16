import { z, worldAi } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';

export type LoreCategory = 'citta' | 'storia' | 'personaggio' | 'fazione' | 'generale';

export interface ExtractLoreInput {
  rawText?: string;
  youtubeUrl?: string;
  promptInstruction?: string;
  campaignId?: string;
  model?: string;
  selectedModel?: string;
}

export interface ExtractLoreOutput {
  title: string;
  category: LoreCategory;
  subtitle: string;
  content: string;
  tags: string;
}

const VALID_CATEGORIES: LoreCategory[] = [
  'citta',
  'storia',
  'personaggio',
  'fazione',
  'generale',
];

function normalizeCategory(raw?: string): LoreCategory {
  const low = (raw || '').toLowerCase().trim();
  if (VALID_CATEGORIES.includes(low as LoreCategory)) {
    return low as LoreCategory;
  }
  if (low.includes('citt') || low.includes('luog') || low.includes('regn')) return 'citta';
  if (low.includes('stori') || low.includes('event') || low.includes('era')) return 'storia';
  if (low.includes('personag') || low.includes('png') || low.includes('eroe') || low.includes('divinit')) return 'personaggio';
  if (low.includes('fazion') || low.includes('gild') || low.includes('ordin')) return 'fazione';
  return 'generale';
}

const ExtractLoreInputSchema = z.object({
  rawText: z.string().optional(),
  youtubeUrl: z.string().optional(),
  promptInstruction: z.string().optional(),
  campaignId: z.string().optional(),
  selectedModel: z.string().optional(),
});

const ExtractLoreOutputSchema = z.object({
  title: z.string(),
  category: z.enum(['citta', 'storia', 'personaggio', 'fazione', 'generale']),
  subtitle: z.string(),
  content: z.string(),
  tags: z.string(),
});

const extractLorePrompt = worldAi.definePrompt({
  name: 'extractLorePrompt',
  input: { schema: ExtractLoreInputSchema },
  output: { schema: ExtractLoreOutputSchema },
  prompt: (input: ExtractLoreInput) => `Sei l'Archivista Supremo di Dungeons & Dragons (Forgotten Realms / D&D 5e).
Analizza il materiale fornito e sintetizzalo in un dossier di lore enciclopedico, ordinato in Markdown e scritto in un italiano evocativo e preciso.

${input.rawText ? `**TESTO GREZZO / APPUNTI FORNITI:**\n${input.rawText}\n` : ''}
${input.youtubeUrl ? `**FONTE VIDEO / URL CITATO:** ${input.youtubeUrl}\n` : ''}
${input.promptInstruction ? `**ISTRUZIONI AGGIUNTIVE DEL DM:** ${input.promptInstruction}\n` : ''}

Restituisci ESCLUSIVAMENTE un JSON con:
- "title": Titolo canonico dell'argomento
- "category": Una tra "citta", "storia", "personaggio", "fazione", "generale"
- "subtitle": Breve sottotitolo descrittivo (es. "Città Portuale sulla Costa della Spada")
- "content": Testo Markdown ben strutturato con paragrafi e sotto-sezioni (es. ### Origini, ### Punti Chiave, ### Segreti e Spunti per il DM)
- "tags": Parole chiave separate da virgola (es. "Costa della Spada, Commercio, Intrighi").`,
});

export async function extractLore(input: ExtractLoreInput): Promise<ExtractLoreOutput> {
  const normalizedInput: ExtractLoreInput = {
    ...input,
    selectedModel: input.selectedModel || input.model,
  };
  const { output } = await extractLorePrompt(normalizedInput);
  return {
    title: formatTitleOrTag(output?.title || 'Nuovo Dossier di Lore'),
    category: normalizeCategory(output?.category),
    subtitle: formatTitleOrTag(output?.subtitle || ''),
    content: formatNarrativeText(output?.content || input.rawText || ''),
    tags: formatTitleOrTag(output?.tags || ''),
  };
}
