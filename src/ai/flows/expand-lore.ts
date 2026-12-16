import { z, worldAi } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';
import type { LoreCategory } from './extract-lore';

export interface ExpandLoreInput {
  title: string;
  category: string;
  currentContent: string;
  instruction: string;
  sourceUrl?: string;
  systemOverride?: string;
  selectedModel?: string;
}

export interface ExpandLoreOutput {
  content: string;
}

export interface RefineLoreDraftInput {
  title: string;
  subtitle?: string;
  category: LoreCategory;
  content: string;
  tags?: string;
  instruction: string;
  sourceUrl?: string;
  campaignId?: string;
  model?: string;
  selectedModel?: string;
}

export interface RefineLoreDraftOutput {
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
  if (low.includes('citt') || low.includes('luog')) return 'citta';
  if (low.includes('stori') || low.includes('event')) return 'storia';
  if (low.includes('personag')) return 'personaggio';
  if (low.includes('fazion')) return 'fazione';
  return 'generale';
}

const ExpandLoreInputSchema = z.object({
  title: z.string(),
  category: z.string(),
  currentContent: z.string(),
  instruction: z.string(),
  sourceUrl: z.string().optional(),
  systemOverride: z.string().optional(),
  selectedModel: z.string().optional(),
});

const ExpandLoreOutputSchema = z.object({
  content: z.string(),
});

const expandLorePrompt = worldAi.definePrompt({
  name: 'expandLorePrompt',
  input: { schema: ExpandLoreInputSchema },
  output: { schema: ExpandLoreOutputSchema },
  prompt: (input: ExpandLoreInput) => `${
    input.systemOverride ||
    'Sei l\'Archivista Esperto di Dungeons & Dragons 5e. Espandi e arricchisci i dossier di lore mantenendo coerenza canonica, tono letterario e formattazione Markdown impeccabile in italiano.'
  }

**DOSSIER ESISTENTE:**
- **Titolo:** ${input.title}
- **Categoria:** ${input.category}
${input.sourceUrl ? `- **Fonte collegata:** ${input.sourceUrl}\n` : ''}
**CONTENUTO ATTUALE:**
${input.currentContent || '(Vuoto)'}

**COMANDO / DIRETTIVA DEL DM:**
${input.instruction}

Restituisci un JSON con il solo campo "content" contenente l'intero testo del dossier aggiornato ed espanso in Markdown (preservando le informazioni valide già presenti e integrando le nuove sezioni richieste).`,
});

export async function expandLore(input: ExpandLoreInput): Promise<ExpandLoreOutput> {
  const { output } = await expandLorePrompt(input);
  return {
    content: formatNarrativeText(output?.content || input.currentContent),
  };
}

const RefineLoreDraftInputSchema = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  category: z.enum(['citta', 'storia', 'personaggio', 'fazione', 'generale']),
  content: z.string(),
  tags: z.string().optional(),
  instruction: z.string(),
  sourceUrl: z.string().optional(),
  campaignId: z.string().optional(),
  selectedModel: z.string().optional(),
});

const RefineLoreDraftOutputSchema = z.object({
  title: z.string(),
  category: z.enum(['citta', 'storia', 'personaggio', 'fazione', 'generale']),
  subtitle: z.string(),
  content: z.string(),
  tags: z.string(),
});

const refineLoreDraftPrompt = worldAi.definePrompt({
  name: 'refineLoreDraftPrompt',
  input: { schema: RefineLoreDraftInputSchema },
  output: { schema: RefineLoreDraftOutputSchema },
  prompt: (input: RefineLoreDraftInput) => `Sei l'Archivista Esperto di Dungeons & Dragons 5e. Rielabora, correggi o arricchisci la bozza di dossier in italiano seguendo esattamente le istruzioni del Dungeon Master.

**BOZZA ATTUALE:**
- **Titolo:** ${input.title}
- **Categoria:** ${input.category}
- **Sottotitolo:** ${input.subtitle || '(nessuno)'}
- **Tag:** ${input.tags || '(nessuno)'}
${input.sourceUrl ? `- **Fonte URL:** ${input.sourceUrl}\n` : ''}
**CONTENUTO:**
${input.content || '(Bozza vuota)'}

**COMANDO DEL DM:**
${input.instruction}

Restituisci un JSON con "title", "category" ("citta" | "storia" | "personaggio" | "fazione" | "generale"), "subtitle", "content", "tags".`,
});

export async function refineLoreDraft(
  input: RefineLoreDraftInput
): Promise<RefineLoreDraftOutput> {
  const normalizedInput: RefineLoreDraftInput = {
    ...input,
    selectedModel: input.selectedModel || input.model,
  };
  const { output } = await refineLoreDraftPrompt(normalizedInput);
  return {
    title: formatTitleOrTag(output?.title || input.title),
    category: normalizeCategory(output?.category || input.category),
    subtitle: formatTitleOrTag(output?.subtitle ?? input.subtitle ?? ''),
    content: formatNarrativeText(output?.content || input.content),
    tags: formatTitleOrTag(output?.tags ?? input.tags ?? ''),
  };
}
