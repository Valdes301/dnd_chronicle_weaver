import { NextRequest, NextResponse } from 'next/server';
import {
  formatGeminiErrorMessage,
  getGenAI,
  isTransientGeminiError,
  safeGenerateContent,
} from '@/ai/genai-client';
import { runAiWithRetry } from '@/lib/actions/utils';

export const dynamic = 'force-dynamic';

async function callGeminiWithDeadline<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 45000
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            new Error(
              'Tempo scaduto durante la risposta dell’IA (evitato timeout 524). Riprova tra qualche secondo oppure seleziona un modello più veloce in Sistema → Modelli IA.'
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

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

function normalizeSpellLevel(raw: unknown, fallback = '1'): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return fallback;
  if (s.includes('trucchetto') || s.includes('cantrip')) return '0';
  const m = s.match(/([0-9])/);
  return m ? m[1] : fallback;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const kind = body?.kind === 'skill' ? 'skill' : 'spell';
    const name = String(body?.name || '').trim();
    const hint = String(body?.hint || '').trim();
    const className = String(body?.className || '').trim();
    const current = (body?.current && typeof body.current === 'object' ? body.current : {}) as Record<string, any>;

    if (!name) {
      return NextResponse.json(
        { success: false, error: 'Inserisci almeno il nome da generare.' },
        { status: 400 }
      );
    }

    const ai = await getGenAI();

    if (kind === 'spell') {
      const currentDesc = String(current.description || '').trim();
      const prompt = `Sei un esperto Dungeon Master di D&D 5e (edizione 2024 / 2014).
Genera o completa la scheda completa in ITALIANO per l'incantesimo "${name}".
${className ? `Classe di riferimento del personaggio: ${className}.` : ''}
${hint ? `Indicazioni aggiuntive dell'utente: "${hint}".` : ''}
${current.level !== undefined && String(current.level).trim() !== '' ? `Livello attuale (da rispettare se coerente): ${current.level}.` : ''}
${current.school ? `Scuola attuale: ${current.school}.` : ''}
${current.casting_time ? `Tempo di lancio attuale: ${current.casting_time}.` : ''}
${current.range ? `Gittata attuale: ${current.range}.` : ''}
${current.components ? `Componenti attuali: ${current.components}.` : ''}
${current.duration ? `Durata attuale: ${current.duration}.` : ''}
${currentDesc ? `Descrizione/note già inserite dall'utente (MANTIENI i dettagli utili e completa ciò che manca): """${currentDesc}"""` : ''}

Se si tratta di un incantesimo ufficiale di D&D 5e, riporta fedelmente in italiano statistiche, meccaniche, tiri salvezza, danni, condizioni e scala agli slot superiori. Se è homebrew, bilancialo per D&D 5e.

Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
- "name": nome ufficiale o corretto in italiano
- "level": numero come stringa da "0" (trucchetto) a "9"
- "school": scuola di magia in italiano (Abiurazione, Ammaliamento, Divinazione, Evocazione, Illusione, Invocazione, Necromanzia, Trasmutazione)
- "casting_time": es. "1 azione", "1 azione bonus", "1 reazione", "1 minuto"
- "range": es. "Incantatore", "Contatto", "18m", "27m"
- "components": es. "V, S", "V, S, M (descrizione materiale)"
- "duration": es. "Istantanea", "Concentrazione, fino a 1 minuto", "1 ora"
- "classes": elenco classi separate da virgola in italiano (es. "Ranger, Druido")
- "description": descrizione completa in italiano con meccaniche chiare, CD/TS, danni, condizioni e paragrafo "A livelli superiori" se previsto.`;

      const response = await callGeminiWithDeadline((abortSignal) =>
        runAiWithRetry(
          async (modelName) =>
            safeGenerateContent(
              ai,
              {
                model: modelName,
                contents: prompt,
                config: {
                  responseMimeType: 'application/json',
                  abortSignal,
                },
              },
              'SPELLS'
            ),
          undefined,
          'SPELLS'
        )
      );

      const parsed = extractJsonObject(response?.text || '{}');
      const normalized = {
        name: String(parsed.name || name).trim(),
        level: normalizeSpellLevel(parsed.level, normalizeSpellLevel(current.level, '1')),
        school: String(parsed.school || current.school || 'Invocazione').trim(),
        casting_time: String(parsed.casting_time || current.casting_time || '1 azione').trim(),
        range: String(parsed.range || current.range || '18m').trim(),
        components: String(parsed.components || current.components || 'V, S').trim(),
        duration: String(parsed.duration || current.duration || 'Istantanea').trim(),
        classes: String(parsed.classes || className || '').trim(),
        description: String(parsed.description || currentDesc || '').trim(),
      };

      return NextResponse.json({ success: true, data: normalized });
    }

    // kind === 'skill' (abilità, privilegio di classe o talento)
    const currentDesc = String(current.description || '').trim();
    const prompt = `Sei un esperto Dungeon Master di D&D 5e (edizione 2024 / 2014).
Genera o completa la scheda completa in ITALIANO per l'abilità, talento o privilegio di classe "${name}".
${className ? `Classe di riferimento del personaggio: ${className}.` : ''}
${hint ? `Indicazioni aggiuntive dell'utente: "${hint}".` : ''}
${current.ability ? `Caratteristica/tipo attuale: ${current.ability}.` : ''}
${current.level !== undefined && String(current.level).trim() !== '' ? `Livello attuale: ${current.level}.` : ''}
${currentDesc ? `Descrizione/note già inserite dall'utente (MANTIENI i dettagli utili e completa ciò che manca): """${currentDesc}"""` : ''}

Se si tratta di un'abilità, talento o privilegio ufficiale di D&D 5e, riporta fedelmente in italiano tutte le regole, requisiti, usi per riposo, economia d'azione ed effetti meccanici. Se è homebrew, bilancialo per D&D 5e.

Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
- "name": nome ufficiale o corretto in italiano
- "ability": caratteristica associata (es. "Saggezza", "Destrezza", "Forza") oppure categoria sintetica se è un privilegio di classe (es. "Privilegio di Classe", "Talento", "Specie")
- "badge": etichetta brevissima per la scheda (es. "Azione", "Azione Bonus", "Reazione", "Passivo", "Uso Limitato")
- "level": numero intero da 1 a 20 (livello tipico di acquisizione; 1 se generale)
- "description": descrizione completa in italiano con regole precise, condizioni, dadi, recupero (riposo breve/lungo) e benefici ai livelli superiori se presenti.`;

    const response = await callGeminiWithDeadline((abortSignal) =>
      runAiWithRetry(
        async (modelName) =>
          safeGenerateContent(
            ai,
            {
              model: modelName,
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                abortSignal,
              },
            },
            'SKILLS'
          ),
        undefined,
        'SKILLS'
      )
    );

    const parsed = extractJsonObject(response?.text || '{}');
    const parsedLevel = parseInt(String(parsed.level ?? current.level ?? '1'), 10);
    const normalized = {
      name: String(parsed.name || name).trim(),
      ability: String(parsed.ability || current.ability || 'Privilegio di Classe').trim(),
      badge: String(parsed.badge || current.badge || '').trim(),
      level: Number.isFinite(parsedLevel) ? Math.min(20, Math.max(1, parsedLevel)) : 1,
      description: String(parsed.description || currentDesc || '').trim(),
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
