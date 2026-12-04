import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import db from '@/lib/db';
import { getGenAI, safeGenerateContent, getActiveFlashModel } from '@/ai/genai-client';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const ALLOWED_TECH_TYPES = new Set([
  'damage',
  'defense',
  'cure',
  'alchemy',
  'charges',
  'reward',
  'none',
]);

function getSystemOverride(slug: string): string | undefined {
  try {
    const row = db.prepare('SELECT content FROM SystemPrompt WHERE slug = ?').get(slug) as
      | { content: string }
      | undefined;
    return row?.content?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function getActiveHomebrewRules(campaignId?: string): string {
  if (!campaignId) return '';
  try {
    const rules = db
      .prepare('SELECT title, content FROM HomebrewRule WHERE campaignId = ? AND isActive = 1')
      .all(campaignId) as { title: string; content: string }[];
    if (!rules || rules.length === 0) return '';
    return rules.map((r) => `- ${r.title}: ${r.content}`).join('\n');
  } catch {
    return '';
  }
}

function extractJsonPayload(rawText: string): any {
  const cleaned = rawText
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {}

  const objStart = cleaned.indexOf('{');
  const arrStart = cleaned.indexOf('[');
  const start =
    objStart === -1 ? arrStart : arrStart === -1 ? objStart : Math.min(objStart, arrStart);

  if (start !== -1) {
    const openChar = cleaned[start];
    const closeChar = openChar === '[' ? ']' : '}';
    const end = cleaned.lastIndexOf(closeChar);
    if (end > start) {
      const slice = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(slice);
      } catch {}
    }
  }

  return undefined;
}

function normalizeTechType(raw: any, typeHint: string): string {
  const candidate = String(raw || '').trim().toLowerCase();
  if (ALLOWED_TECH_TYPES.has(candidate)) {
    return candidate;
  }
  const lowerType = String(typeHint || '').toLowerCase();
  if (lowerType.includes('arma') || lowerType.includes('weapon')) return 'damage';
  if (lowerType.includes('armat') || lowerType.includes('scud') || lowerType.includes('armor')) return 'defense';
  if (lowerType.includes('cur')) return 'cure';
  if (lowerType.includes('pozion') || lowerType.includes('pergam')) return 'alchemy';
  if (lowerType.includes('bacchett') || lowerType.includes('wand')) return 'charges';
  if (lowerType.includes('monet') || lowerType.includes('gioiell')) return 'reward';
  return 'none';
}

function normalizeTreasurePayload(raw: any, fallbackTitle: string) {
  let obj = raw;
  if (Array.isArray(obj)) {
    obj = obj.length > 0 && typeof obj[0] === 'object' && !('name' in obj[0]) ? obj[0] : { items: obj };
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('La risposta IA non contiene un oggetto tesoro valido.');
  }

  const rawItems = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.tesori)
      ? obj.tesori
      : Array.isArray(obj.elementi)
        ? obj.elementi
        : [];

  const items = rawItems
    .filter((item: any) => item && typeof item === 'object')
    .map((item: any, idx: number) => {
      const type = String(item.type || item.categoria || 'Oggetto').trim() || 'Oggetto';
      return {
        name: String(item.name || item.nome || `Elemento ${idx + 1}`).trim(),
        type,
        rarity: String(item.rarity || item.rarita || 'Comune').trim(),
        description: String(item.description || item.descrizione || 'Nessuna descrizione disponibile.').trim(),
        cost: String(item.cost || item.valore || 'N/D').trim(),
        isCursed: Boolean(item.isCursed ?? item.maledetto ?? false),
        techType: normalizeTechType(item.techType, type),
      };
    });

  if (items.length === 0) {
    throw new Error("L'IA ha restituito un tesoro vuoto. Riprova.");
  }

  return {
    title: String(obj.title || obj.titolo || fallbackTitle || 'Tesoro Ritrovato').trim(),
    items,
  };
}

export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  try {
    const body = await req.json();
    const location = String(body?.location || 'Forziere in un Dungeon').trim();
    const valueType = String(body?.valueType || 'Random (Medio)').trim();
    const specificGold =
      body?.specificGold !== undefined && body?.specificGold !== null
        ? Number(body.specificGold)
        : undefined;
    const allowedTypes = Array.isArray(body?.allowedTypes)
      ? body.allowedTypes.map((t: any) => String(t).trim()).filter(Boolean)
      : ['Monete', 'Gioielli', 'Oggetti Magici'];
    const quantity = Math.min(10, Math.max(1, Number(body?.quantity) || 3));
    const campaignSummary = body?.campaignSummary ? String(body.campaignSummary).trim() : '';
    const campaignId = body?.campaignId ? String(body.campaignId).trim() : undefined;
    const homebrewRules =
      (body?.homebrewRules ? String(body.homebrewRules).trim() : '') ||
      getActiveHomebrewRules(campaignId);
    const systemOverride = getSystemOverride('treasure-gen');

    if (allowedTypes.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Seleziona almeno un tipo di contenuto.' },
        { status: 400, headers }
      );
    }

    const promptText = `${systemOverride || 'Sei un Maestro dei Tesori per D&D 5e. Devi generare un bottino memorabile e coerente.'}

**Parametri del Ritrovamento:**
- **Luogo:** ${location}
- **Valore Richiesto:** ${valueType}${valueType === 'Specifico' && specificGold ? ` (${specificGold} mo)` : ''}
- **Tipi ammessi:** ${allowedTypes.join(', ')}
- **Quantità elementi:** ${quantity}
${homebrewRules ? `\n**REGOLE DELLA CASA / VALORI PERSONALIZZATI:**\n${homebrewRules}\n` : ''}${campaignSummary ? `\n**Contesto Campagna:**\n${campaignSummary}\n` : ''}
**Istruzioni:**
1. **Coerenza**: Se il tesoro è in un sacchetto, non generare una corazza di piastre. Se è su un cadavere, gli oggetti dovrebbero avere senso per quella creatura.
2. **Monete e Gioielli**: Se permessi, descrivili in modo evocativo (es. "Una borsa di seta contenente 50 mo con l'effigie del Re"). Rispetta eventuali valori monetari homebrew.
3. **Oggetti Magici**: Includi statistiche D&D 5e chiare (es. **+1 ai tiri per colpire**).
4. **Oggetti Maledetti**: Se inclusi tra i tipi ammessi, rendi la maledizione interessante senza rompere il gioco, scrivendola alla fine della descrizione tra parentesi quadre [MALEDIZIONE: ...].
5. **techType**: usa esclusivamente uno di: 'damage' (armi), 'defense' (armature/scudi), 'cure' (pozioni cura), 'alchemy' (altre pozioni/pergamene), 'reward' (monete/gioielli/preziosi), 'charges' (bacchette/bastoni), 'none'.

Restituisci ESCLUSIVAMENTE un oggetto JSON valido in italiano con chiavi:
- "title" (stringa)
- "items" (array di esattamente ${quantity} oggetti con chiavi "name", "type", "rarity", "description", "cost", "isCursed", "techType").`;

    const ai = getGenAI('GEMINI_API_KEY_SHOPS');
    const activeModel = getActiveFlashModel('SHOPS');

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              type: { type: Type.STRING },
              rarity: { type: Type.STRING },
              description: { type: Type.STRING },
              cost: { type: Type.STRING },
              isCursed: { type: Type.BOOLEAN },
              techType: {
                type: Type.STRING,
                enum: ['damage', 'defense', 'cure', 'alchemy', 'charges', 'reward', 'none'],
              },
            },
            required: ['name', 'type', 'rarity', 'description', 'cost', 'isCursed', 'techType'],
          },
        },
      },
      required: ['title', 'items'],
    };

    const reqConfig: any = {
      model: activeModel,
      contents: promptText,
      config: {
        responseMimeType: 'application/json',
        responseSchema,
      },
    };

    let res: any;
    try {
      res = await safeGenerateContent(ai, reqConfig, 'SHOPS');
    } catch (err: any) {
      const msg = String(err?.message || err).toLowerCase();
      if (msg.includes('schema') || msg.includes('400') || msg.includes('invalid')) {
        res = await safeGenerateContent(
          ai,
          {
            model: activeModel,
            contents: promptText,
            config: { responseMimeType: 'application/json' },
          },
          'SHOPS'
        );
      } else {
        throw err;
      }
    }

    const rawText = res?.text || '';
    const rawJson = extractJsonPayload(rawText);
    if (!rawJson) {
      throw new Error('La risposta del modello non contiene un blocco JSON valido.');
    }

    const normalized = normalizeTreasurePayload(rawJson, `Tesoro: ${location}`);
    return NextResponse.json({ success: true, data: normalized }, { status: 200, headers });
  } catch (err: any) {
    console.error('[API /treasure/generate] Errore:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Errore durante la generazione del tesoro.',
      },
      { status: 500, headers }
    );
  }
}
