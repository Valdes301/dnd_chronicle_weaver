'use server';

/**
 * @fileOverview A flow to generate a D&D location with sensory details and an SVG map using AI.
 */

import { worldAi as ai } from '@/ai/genkit';
import { z } from 'genkit';

const GenerateLocationInputSchema = z.object({
  scale: z.enum(['Micro (Stanza, Vicolo)', 'Medio (Quartiere, Piazza, Taverna)', 'Macro (Villaggio, Dungeon, Foresta)']).describe("La scala del luogo da generare."),
  style: z.enum(['Ricco', 'Povero', 'Decadente', 'Sfarzoso', 'Diroccato', 'Incontaminato', 'In costruzione']).describe("Lo stile socio-economico o la condizione del luogo."),
  atmosphere: z.enum(['Sinistro', 'Accogliente', 'Caotico', 'Silenzioso', 'Magico', 'Misterioso']).describe("L'atmosphere generale del luogo."),
  population: z.enum(['Affollato', 'Deserto', 'Abitato da mostri', 'Solo PNG ostili', 'Tranquillo']).describe("Il tipo di popolazione che abita il luogo."),
  campaignSummary: z.string().optional().describe("Il sommario della campagna per coerenza narrativa."),
  homebrewRules: z.string().optional().describe("Regole personalizzate da rispettare."),
  systemOverride: z.string().optional().describe("Sovrascrittura delle istruzioni di sistema."),
});

export type GenerateLocationInput = z.infer<typeof GenerateLocationInputSchema>;

const GenerateLocationOutputSchema = z.object({
  title: z.string().describe("Un nome evocativo per il luogo."),
  sight: z.string().describe("Cosa vedono i giocatori (dettagli visivi)."),
  sound: z.string().describe("Cosa sentono i giocatori (dettagli uditivi)."),
  smell: z.string().describe("Cosa odorano i giocatori (dettagli olfattivi)."),
  pointsOfInterest: z.array(z.string()).describe("2-3 punti di interesse specifici nel luogo."),
  secret: z.string().describe("Un segreto o un imprevisto per il Master (non da leggere subito ai PG)."),
  mapSvg: z.string().nullable().optional().describe("Codice SVG minimale per la planimetria del luogo."),
});

export type GenerateLocationOutput = z.infer<typeof GenerateLocationOutputSchema>;

export async function generateLocation(input: GenerateLocationInput): Promise<GenerateLocationOutput> {
  return generateLocationFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateLocationPrompt',
  input: { schema: GenerateLocationInputSchema },
  output: { schema: GenerateLocationOutputSchema },
  prompt: `{{#if systemOverride}}{{{systemOverride}}}{{else}}Sei un Architetto di Mondi esperto per D&D 5e. Devi generare una scheda dettagliata per un luogo basandoti sui parametri forniti.{{/if}}

**Parametri richiesti:**
- **Scala:** {{{scale}}}
- **Stile:** {{{style}}}
- **Atmosfera:** {{{atmosphere}}}
- **Popolazione:** {{{population}}}

{{#if homebrewRules}}
**REGOLE DELLA CASA / AMBIENTAZIONE:**
{{{homebrewRules}}}
{{/if}}

{{#if campaignSummary}}
**Contesto Campagna:**
{{{campaignSummary}}}
{{/if}}

**Istruzioni (tutti i testi dei valori devono essere in italiano):**
1. **title**: Crea un nome unico e memorabile.
2. **sight / sound / smell**: Fornisci descrizioni brevi ma intense per Vista, Udito e Olfatto. Usa un linguaggio evocativo.
3. **pointsOfInterest**: Elenca 2 o 3 elementi specifici con cui i giocatori possono interagire.
4. **secret**: Fornisci una nota esclusiva per il Dungeon Master. Deve essere un colpo di scena o un pericolo nascosto.
5. **mapSvg**: Genera un codice SVG minimale che rappresenti la pianta o la disposizione del luogo. 
   - Usa viewBox="0 0 400 300".
   - Stile: Tratto nero (stroke="black", stroke-width="2"), riempimento trasparente o bianco (fill="none").
   - Includi i nomi delle stanze o dei punti di interesse usando tag <text> posizionati strategicamente.
   - Sfondo: Un rettangolo bianco come base (<rect width="100%" height="100%" fill="white" />).
   - Non includere commenti o markdown, solo il tag <svg>.

Restituisci esclusivamente un oggetto JSON valido con le chiavi esatte: "title", "sight", "sound", "smell", "pointsOfInterest", "secret", "mapSvg".`
});

const generateLocationFlow = ai.defineFlow(
  {
    name: 'generateLocationFlow',
    inputSchema: GenerateLocationInputSchema,
    outputSchema: GenerateLocationOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    const raw: any = output && typeof output === 'object' ? output : {};
    const normalized: GenerateLocationOutput = {
      title: String(raw.title || raw.titolo || raw.name || raw.nome || '').trim(),
      sight: String(raw.sight || raw.vista || raw.visual || '').trim(),
      sound: String(raw.sound || raw.udito || raw.audio || '').trim(),
      smell: String(raw.smell || raw.olfatto || '').trim(),
      pointsOfInterest: Array.isArray(raw.pointsOfInterest)
        ? raw.pointsOfInterest.map((p: any) => String(p))
        : Array.isArray(raw.puntiDiInteresse || raw.punti_di_interesse)
          ? (raw.puntiDiInteresse || raw.punti_di_interesse).map((p: any) => String(p))
          : [],
      secret: String(raw.secret || raw.segreto || raw.segretoMaster || '').trim(),
      mapSvg: typeof (raw.mapSvg || raw.mappaSvg || raw.mappa_svg) === 'string'
        ? (raw.mapSvg || raw.mappaSvg || raw.mappa_svg)
        : undefined,
    };

    if (!normalized.title && !normalized.sight && !normalized.sound && !normalized.smell) {
      throw new Error('Il modello non ha generato dettagli validi per il luogo.');
    }
    if (!normalized.title) {
      normalized.title = 'Luogo Misterioso';
    }
    return normalized;
  }
);
