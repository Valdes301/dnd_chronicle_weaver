'use server';

/**
 * @fileOverview A flow to extract new entities (magic items, monsters, rewards) and character events from story text.
 */

import {extractionAi as ai} from '@/ai/genkit';
import {z} from 'genkit';

const MagicItemSchema = z.object({
  name: z.string().describe('Il nome univoco dell\'oggetto o arma.'),
  type: z.string().describe('Il tipo di oggetto (es. "Arma", "Pergamena", "Pozione", "Equipaggiamento").'),
  rarity: z.string().describe('La rarità (es. Comune, Non comune, Rara). Se mondano, usa "Comune".'),
  attunement: z.string().optional().describe('Indica se richiede sintonia (es. "Sì", "No").'),
  description: z.string().describe('Descrizione delle statistiche e dell\'aspetto.'),
  cost: z.string().optional().describe('Valore stimato in monete.'),
  damage: z.string().optional().describe('Danno (es. 1d8) o CA (es. +1) se applicabile.'),
});

const MonsterSchema = z.object({
  name: z.string().describe('Il nome della creatura o mostro.'),
  type: z.string().describe('Tipo (es. Bestia, Umanoide).'),
  armorClass: z.string().describe('Classe Armatura stimata.'),
  hitPoints: z.string().describe('Punti Ferita stimati.'),
  challenge: z.string().describe('Grado di sfida (GS).'),
  description: z.string().describe('Breve descrizione fisica e comportamento.'),
});

const RewardSchema = z.object({
  name: z.string().describe("Il nome della ricompensa (es. '100 monete d'oro', 'Mappa del tesoro')."),
  description: z.string().describe("Cosa rappresenta la ricompensa.")
});

const CharacterEventSchema = z.object({
  name: z.string().describe("Il nome del personaggio (PG o PNG) rilevato nella scena."),
  event: z.string().describe("Un riassunto dettagliato di cosa ha fatto, come si è comportato o cosa gli è successo."),
  isNew: z.boolean().describe("Vero se il personaggio sembra apparire per la prima volta nella campagna."),
});

const ExtractEntitiesInputSchema = z.object({
  storyText: z.string().describe('Il testo di una sessione di D&D da cui estrarre entità.'),
  existingCharacters: z.array(z.string()).optional().describe('Nomi di personaggi (PG e PNG) già noti nella campagna.'),
  systemOverride: z.string().optional().describe('Sovrascrittura delle istruzioni di sistema.'),
  selectedModel: z.string().optional().describe('Modello IA selezionato.'),
});

export type ExtractEntitiesInput = z.infer<typeof ExtractEntitiesInputSchema>;

const ExtractEntitiesOutputSchema = z.object({
  newMagicItems: z.array(MagicItemSchema).optional().describe("Armi, pergamene, pozioni e oggetti fisici trovati."),
  newMonsters: z.array(MonsterSchema).optional().describe("Mostri, animali o nemici incontrati."),
  rewards: z.array(RewardSchema).optional().describe("Tesori monetari o ricompense materiali (oro, gemme, chiavi)."),
  characterEvents: z.array(CharacterEventSchema).optional().describe("Eventi legati ai personaggi presenti nella scena."),
});
export type ExtractEntitiesOutput = z.infer<typeof ExtractEntitiesOutputSchema>;

export async function extractEntities(
  input: ExtractEntitiesInput
): Promise<ExtractEntitiesOutput> {
  return extractEntitiesFlow(input);
}


const prompt = ai.definePrompt({
    name: 'extractEntitiesPrompt',
    input: { schema: ExtractEntitiesInputSchema },
    output: { schema: ExtractEntitiesOutputSchema },
    prompt: `{{#if systemOverride}}{{{systemOverride}}}{{else}}Sei un estrattore di dati per D&D 5e. Leggi il testo ed identifica OGNI entità presente (PNG, Mostri, Oggetti).
NON tralasciare nulla, anche se il testo è brevissimo o composto da una sola frase.{{/if}}

**IL TUO COMPITO:**

1. **OGGETTI (newMagicItems / rewards):**
- Identifica OGNI oggetto citato (es. "spada +1", "pozione del gigante", "100 monete d'oro").
- Usa 'newMagicItems' per oggetti con proprietà o bonus (+1, +2, ecc). Usa 'rewards' per tesori e oggetti comuni.

2. **PERSONAGGI E CREATURE (characterEvents / newMonsters):**
- Identifica OGNI nome proprio di persona (PNG) o tipo di mostro citato (es. "Adalberto Steiner").
- Per ogni persona trovata, aggiungi una voce in 'characterEvents' con 'name' pari al nome e 'isNew: true'.

**REGOLE DI RISPOSTA:**
- Rispondi ESCLUSIVAMENTE in JSON.
- Lingua: Italiano.
- Sii estremamente meticoloso: ogni sostantivo che rappresenta un oggetto tecnico o un nome proprio deve essere estratto.

Testo da analizzare:
"""
{{{storyText}}}
"""

Esempio di output JSON atteso:
{
  "newMagicItems": [
    {
      "name": "Spada +1",
      "type": "Arma",
      "rarity": "Non comune",
      "description": "Una spada magica.",
      "damage": "1d8 + 1"
    }
  ],
  "newMonsters": [],
  "rewards": [
    {
      "name": "Pozione del gigante",
      "description": "Una pozione."
    }
  ],
  "characterEvents": [
    {
      "name": "Adalberto Steiner",
      "event": "Incontra il gruppo e consegna gli oggetti.",
      "isNew": true
    }
  ]
}

Risultato JSON:
`
});

const extractEntitiesFlow = ai.defineFlow(
  {
    name: 'extractEntitiesFlow',
    inputSchema: ExtractEntitiesInputSchema,
    outputSchema: ExtractEntitiesOutputSchema,
  },
  async (input) => {
    console.log(`[extractEntitiesFlow] Input ricevuto (lunghezza testo: ${input.storyText?.length || 0}):`, input.storyText);
    if (!input.storyText || !input.storyText.trim()) {
        console.log(`[extractEntitiesFlow] Testo vuoto, ritorno array vuoti.`);
        return { newMagicItems: [], newMonsters: [], rewards: [], characterEvents: [] };
    }
    try {
        const res = await prompt(input);
        console.log(`[extractEntitiesFlow] Risposta grezza IA (text):`, res.text);
        console.log(`[extractEntitiesFlow] Output parsato:`, JSON.stringify(res.output, null, 2));
        const out = res.output || {};
        return {
            newMagicItems: Array.isArray(out.newMagicItems) ? out.newMagicItems : [],
            newMonsters: Array.isArray(out.newMonsters) ? out.newMonsters : [],
            rewards: Array.isArray(out.rewards) ? out.rewards : [],
            characterEvents: Array.isArray(out.characterEvents) ? out.characterEvents : [],
        };
    } catch (e: any) {
        console.error(`[extractEntitiesFlow] Errore durante prompt/parsing:`, e?.message || e);
        return { newMagicItems: [], newMonsters: [], rewards: [], characterEvents: [] };
    }
  }
);
