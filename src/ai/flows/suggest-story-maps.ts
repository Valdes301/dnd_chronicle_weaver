'use server';

import { Type } from '@google/genai';
import { getActiveFlashModel, getGenAI, safeGenerateContent } from '@/ai/genai-client';
import type { StoryMapSuggestion } from '@/components/map-studio/types';

export interface SuggestStoryMapsInput {
  storyTitle?: string;
  storyText: string;
  campaignSetting?: string;
}

function normalizeMapType(raw?: string): 'Dungeon' | 'Città' | 'Regionale' {
  const low = (raw || '').toLowerCase();
  if (low.includes('citt') || low.includes('villag') || low.includes('borgo') || low.includes('quartier')) {
    return 'Città';
  }
  if (low.includes('region') || low.includes('mondo') || low.includes('viaggio') || low.includes('foresta')) {
    return 'Regionale';
  }
  return 'Dungeon';
}

function normalizeComplexity(raw?: string): 'Semplice' | 'Dettagliata' {
  return (raw || '').toLowerCase().includes('sempl') ? 'Semplice' : 'Dettagliata';
}

export async function suggestStoryMaps(
  input: SuggestStoryMapsInput
): Promise<{ suggestions: StoryMapSuggestion[] }> {
  const cleanText = (input.storyText || '').trim();
  if (!cleanText) {
    throw new Error('Inserisci o genera prima il testo della storia per proporre le mappe.');
  }

  const ai = getGenAI('SUMMARY');
  const model = getActiveFlashModel('SUMMARY');

  const prompt = `Sei un Architetto Cartografo esperto per D&D 5e.
Analizza la seguente storia/sessione e proponi da 2 a 4 mappe pratiche e distinte che servono davvero al Master per giocare questa avventura (es. una mappa Regionale di viaggio se ci sono spostamenti, una mappa Città/Taverna per le scene urbane, e 1-2 Dungeon/Interni per le scene chiave o combattimenti).

Titolo Storia: ${input.storyTitle || 'Sessione senza titolo'}
Ambientazione: ${input.campaignSetting || 'Fantasy D&D 5e'}

Testo della Storia:
${cleanText.slice(0, 9000)}

Per ogni mappa proposta indica:
- title: titolo chiaro e breve della mappa (in italiano)
- mapType: esattamente uno tra "Dungeon", "Città", "Regionale"
- complexity: "Semplice" oppure "Dettagliata"
- reason: spiegazione breve (1-2 frasi) del perché questa mappa serve in questa storia
- prompt: istruzione dettagliata e visiva in italiano pronta per generare la mappa SVG (stanze, corridoi, elementi chiave, passaggi segreti, punti d'interesse della storia).`;

  const response = await safeGenerateContent(
    ai,
    {
      model,
      contents: prompt,
      config: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  mapType: { type: Type.STRING },
                  complexity: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                },
                required: ['title', 'mapType', 'complexity', 'reason', 'prompt'],
              },
            },
          },
          required: ['suggestions'],
        },
      },
    },
    'SUMMARY'
  );

  const rawText = (response?.text || '').trim();
  if (!rawText) {
    throw new Error("L'IA non ha restituito proposte di mappe.");
  }

  let parsed: any = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    parsed = JSON.parse(cleaned);
  }

  const rawList = Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];
  const suggestions: StoryMapSuggestion[] = rawList
    .slice(0, 5)
    .map((s: any, idx: number) => ({
      title: String(s?.title || `Mappa Storia #${idx + 1}`).trim(),
      mapType: normalizeMapType(s?.mapType),
      complexity: normalizeComplexity(s?.complexity),
      reason: String(s?.reason || 'Scenario chiave individuato nella storia.').trim(),
      prompt: String(s?.prompt || s?.title || cleanText.slice(0, 260)).trim(),
    }))
    .filter((s: StoryMapSuggestion) => s.title.length > 0 && s.prompt.length > 0);

  if (suggestions.length === 0) {
    throw new Error('Nessuna mappa valida suggerita dal testo fornito.');
  }

  return { suggestions };
}
