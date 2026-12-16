import { NextRequest, NextResponse } from 'next/server';
import {
  formatGeminiErrorMessage,
  getGenAI,
  isTransientGeminiError,
  safeGenerateContent,
} from '@/ai/genai-client';
import { runAiWithRetry } from '@/lib/actions/utils';
import { normalizeWeaponMastery } from '@/lib/weapon-utils';
import type { TechType } from '@/lib/types';

export const dynamic = 'force-dynamic';

const VALID_TECH_TYPES = new Set<TechType>([
  'damage',
  'defense',
  'cure',
  'alchemy',
  'charges',
  'reward',
  'none',
]);

function extractJsonObject(rawText: string): Record<string, any> {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('La risposta IA non contiene un oggetto JSON valido.');
  }
}

function isMissingField(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  return !s || s === '—' || s === '-' || s.toLowerCase() === 'n/d';
}

function normalizeTechType(raw: unknown, typeHint?: string): TechType {
  const s = String(raw || '').trim().toLowerCase() as TechType;
  if (VALID_TECH_TYPES.has(s)) return s;
  const t = String(typeHint || '').toLowerCase();
  if (t.includes('armatura') || t.includes('scudo')) return 'defense';
  if (t.includes('pozion') || t.includes('alchim') || t.includes('velen')) return 'alchemy';
  if (t.includes('arma') || t.includes('spada') || t.includes('arco')) return 'damage';
  return 'charges';
}

function normalizeWeightString(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s || s === '—' || s === '-' || s.toLowerCase() === 'n/d') return '';
  if (s.toLowerCase().includes('kg')) return s;
  if (/^\d+(?:[.,]\d+)?$/.test(s)) return `${s.replace('.', ',')} kg`;
  return s;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const mode = body?.mode === 'complete' ? 'complete' : 'generate';

    const ai = getGenAI('SHOPS');

    if (mode === 'complete') {
      const item = body?.item || {};
      const name = String(item?.name || '').trim();
      if (!name) {
        return NextResponse.json(
          { success: false, error: 'Inserisci almeno il nome prima di completare i dati con l’IA.' },
          { status: 400 }
        );
      }

      const completionPrompt = `Sei un esperto game designer e Dungeon Master di D&D 5e (edizione italiana 2024).
Devi completare i campi mancanti o vuoti per il seguente equipaggiamento di D&D 5e, mantenendo coerenti i campi già presenti.

Dati attuali forniti dall'utente:
${JSON.stringify({
  name: item.name || '',
  type: item.type || '',
  rarity: item.rarity || '',
  attunement: item.attunement || '',
  cost: item.cost || '',
  damage: item.damage || '',
  weight: item.weight || '',
  mastery: item.mastery || '',
  techType: item.techType || '',
  description: item.description || '',
}, null, 2)}

Regole OBBLIGATORIE per il risultato JSON (tutto in ITALIANO):
1. Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
   "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description".
2. "weight": peso realistico in chilogrammi secondo il sistema metrico D&D 5e italiano (es. "1,5 kg", "0,5 kg", "9 kg", "0,25 kg"). Usa sempre l'unità "kg" e la virgola per i decimali. Se un oggetto è privo di peso significativo usa comunque una stima realistica (es. "0,1 kg" per anelli/pergamene, "0,5 kg" per pozioni).
3. "cost": prezzo in monete italiane D&D 5e (es. "50 mo", "15 ma", "500 mo").
4. "rarity": una tra "Comune", "Non comune", "Rara", "Molto rara", "Leggendaria".
5. "damage": per armi indica dado e tipo danno (es. "1d8 tagliente"); per armature/scudi indica la CA (es. "CA 16" o "CA +2"); per oggetti a cariche o curativi indica effetto sintetico (es. "2d4+2 PF" o "3 cariche"); altrimenti "".
6. "mastery": SOLO se è un'arma, scegli la Padronanza D&D 5e (2024) italiana più adatta tra:
   "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione".
   Se NON è un'arma lascia "".
7. "attunement": "No", "Sì" o "Sì (requisito)".
8. "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".
9. "description": descrizione completa in italiano con meccaniche, tiri salvezza/CD, proprietà e lore breve (non svuotare o accorciare la descrizione se è già ricca).`;

      const response = await runAiWithRetry(
        async (modelName) =>
          safeGenerateContent(
            ai,
            {
              model: modelName,
              contents: completionPrompt,
              config: {
                responseMimeType: 'application/json',
              },
            },
            'SHOPS'
          ),
        undefined,
        'SHOPS'
      );

      const generated = extractJsonObject(response?.text || '{}');

      const merged = {
        name,
        type: !isMissingField(item.type) ? String(item.type).trim() : String(generated.type || 'Equipaggiamento').trim(),
        rarity: !isMissingField(item.rarity) ? String(item.rarity).trim() : String(generated.rarity || 'Comune').trim(),
        attunement: !isMissingField(item.attunement)
          ? String(item.attunement).trim()
          : String(generated.attunement || 'No').trim(),
        cost: !isMissingField(item.cost) ? String(item.cost).trim() : String(generated.cost || '10 mo').trim(),
        damage: !isMissingField(item.damage) ? String(item.damage).trim() : String(generated.damage || '').trim(),
        weight: !isMissingField(item.weight)
          ? normalizeWeightString(item.weight)
          : normalizeWeightString(generated.weight || '0,5 kg'),
        mastery: !isMissingField(item.mastery)
          ? normalizeWeaponMastery(item.mastery)
          : normalizeWeaponMastery(generated.mastery),
        techType:
          item.techType && VALID_TECH_TYPES.has(item.techType) && item.techType !== 'none'
            ? (item.techType as TechType)
            : normalizeTechType(generated.techType, generated.type || item.type),
        description: !isMissingField(item.description)
          ? String(item.description).trim()
          : String(generated.description || `${name}: oggetto personalizzato di D&D 5e.`).trim(),
      };

      return NextResponse.json({ success: true, data: merged });
    }

    const userPrompt = String(body?.prompt || '').trim();
    const categoryHint = String(body?.categoryHint || 'random').trim().toLowerCase();
    const sectionMode = String(body?.sectionMode || 'all').trim().toLowerCase();

    const categoryInstruction =
      categoryHint === 'weapon'
        ? 'Genera una NUOVA ARMA (semplice, da guerra o magica).'
        : categoryHint === 'armor'
          ? 'Genera una NUOVA ARMATURA o SCUDO (comune o magica).'
          : categoryHint === 'item'
            ? 'Genera un NUOVO OGGETTO MERAVIGLIOSO, POZIONE, ANELLO, BACCHETTA o ATTREZZATURA.'
            : sectionMode === 'armory'
              ? 'Genera casualmente una NUOVA ARMA o ARMATURA/SCUDO interessante per l’Armeria.'
              : sectionMode === 'magic'
                ? 'Genera casualmente un NUOVO OGGETTO MAGICO, POZIONE o RELIQUIA interessante.'
                : 'Genera casualmente un nuovo pezzo di equipaggiamento (arma, armatura o oggetto magico/comune).';

    const randomThemes = [
      'forgiato nelle profondità naniche',
      'intriso di magia silvana elfica',
      'reliquia di un antico ordine cavalleresco',
      'manufatto alchemico o d’artificiere',
      'bottino esotico di un’isola dimenticata',
      'equipaggiamento tattico da esploratore',
    ];
    const pickedTheme = randomThemes[Math.floor(Math.random() * randomThemes.length)];

    const genPrompt = `Sei un esperto game designer e Dungeon Master di D&D 5e (edizione italiana 2024).
${categoryInstruction}
${userPrompt ? `Richiesta specifica dell'utente: "${userPrompt}"` : `Nessun prompt specifico: crea un elemento originale ispirato al tema "${pickedTheme}".`}

Regole OBBLIGATORIE per il risultato JSON (tutto in ITALIANO):
1. Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
   "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description".
2. "name": nome evocativo in italiano.
3. "type": es. "Arma (spada lunga)", "Armatura (cuoio borchiato)", "Pozione", "Oggetto meraviglioso", "Anello", "Equipaggiamento".
4. "rarity": una tra "Comune", "Non comune", "Rara", "Molto rara", "Leggendaria".
5. "attunement": "No", "Sì" o "Sì (requisito)".
6. "cost": prezzo bilanciato in monete D&D 5e italiane (es. "250 mo", "50 mo").
7. "damage": per armi dado e tipo (es. "1d8 tagliente"), per armature/scudi CA (es. "CA 14 + DES (max 2)" o "CA +2"), per oggetti curativi/a cariche indica il valore sintetico (es. "2d4+2 PF" o "3 cariche"), altrimenti "".
8. "weight": peso realistico in chilogrammi in italiano con la virgola (es. "1,5 kg", "0,5 kg", "6 kg").
9. "mastery": SOLO se è un'arma, scegli la Padronanza 5e (2024) italiana tra:
   "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione".
   Altrimenti "".
10. "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".
11. "description": descrizione completa in italiano con meccaniche chiare di gioco (azioni, bonus, CD, cariche) e breve spunto narrativo.`;

    const response = await runAiWithRetry(
      async (modelName) =>
        safeGenerateContent(
          ai,
          {
            model: modelName,
            contents: genPrompt,
            config: {
              responseMimeType: 'application/json',
            },
          },
          'SHOPS'
        ),
      undefined,
      'SHOPS'
    );

    const parsed = extractJsonObject(response?.text || '{}');
    const itemType = String(parsed.type || 'Equipaggiamento').trim();

    const normalized = {
      name: String(parsed.name || 'Oggetto Misterioso').trim(),
      type: itemType,
      rarity: String(parsed.rarity || 'Comune').trim(),
      attunement: String(parsed.attunement || 'No').trim(),
      cost: String(parsed.cost || '25 mo').trim(),
      damage: String(parsed.damage || '').trim(),
      weight: normalizeWeightString(parsed.weight || '0,5 kg'),
      mastery: normalizeWeaponMastery(parsed.mastery),
      techType: normalizeTechType(parsed.techType, itemType),
      description: String(parsed.description || 'Equipaggiamento creato con l’aiuto dell’IA.').trim(),
    };

    return NextResponse.json({ success: true, data: normalized });
  } catch (err: any) {
    const isTransient = isTransientGeminiError(err);
    return NextResponse.json(
      {
        success: false,
        transient: isTransient,
        error: formatGeminiErrorMessage(err),
      },
      { status: isTransient ? 503 : 500 }
    );
  }
}
