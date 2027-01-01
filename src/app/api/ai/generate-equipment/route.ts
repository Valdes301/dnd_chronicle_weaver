import { NextRequest, NextResponse } from 'next/server';
import {
  formatGeminiErrorMessage,
  getGenAI,
  isTransientGeminiError,
  safeGenerateContent,
} from '@/ai/genai-client';
import { runAiWithRetry } from '@/lib/actions/utils';
import { getAllArmor, getAllWeapons, getBaseItems } from '@/lib/compendium-data';
import { normalizeCompendiumName } from '@/lib/utils';
import { getWeaponMasteryInfo, normalizeWeaponMastery } from '@/lib/weapon-utils';
import type { TechType } from '@/lib/types';

export const dynamic = 'force-dynamic';

const GENERIC_TYPE_PLACEHOLDERS = new Set([
  'arma',
  'armatura',
  'oggetto meraviglioso',
  'oggetto magico',
  'personalizzato',
  'equipaggiamento',
  'oggetto',
]);

function isGenericTypePlaceholder(val: unknown): boolean {
  const s = String(val || '').trim().toLowerCase();
  return !s || s === '—' || s === '-' || s === 'n/d' || GENERIC_TYPE_PLACEHOLDERS.has(s);
}

function findLocalCompendiumEquipment(rawName: string) {
  const key = normalizeCompendiumName(rawName);
  if (!key) return null;

  const weapon = getAllWeapons().find((w) => normalizeCompendiumName(w.name) === key);
  if (weapon) {
    const masteryNorm = normalizeWeaponMastery(weapon.mastery);
    const masteryInfo = getWeaponMasteryInfo(masteryNorm);
    const descParts = [
      weapon.damage ? `Danno: ${weapon.damage}` : null,
      weapon.properties && weapon.properties !== '—' ? `Proprietà: ${weapon.properties}` : null,
      masteryNorm
        ? `Padronanza 5e: ${masteryNorm}${masteryInfo ? ` (${masteryInfo.shortEffect})` : ''}`
        : null,
      weapon.weight ? `Peso: ${weapon.weight}` : null,
      weapon.cost ? `Costo: ${weapon.cost}` : null,
      (weapon as any).description ? `\n${String((weapon as any).description).trim()}` : null,
    ].filter(Boolean);
    return {
      name: weapon.name,
      type: weapon.type || 'Arma',
      rarity: weapon.rarity || 'Comune',
      attunement: 'No',
      cost: weapon.cost || '—',
      damage: weapon.damage && weapon.damage !== '—' ? weapon.damage : '',
      weight: normalizeWeightString(weapon.weight || ''),
      mastery: masteryNorm,
      techType: 'damage' as TechType,
      description: descParts.join('\n'),
    };
  }

  const armor = getAllArmor().find((a) => normalizeCompendiumName(a.name) === key);
  if (armor) {
    const descParts = [
      armor.armorClass ? `Classe Armatura: ${armor.armorClass}` : null,
      armor.strength && armor.strength !== '—' ? `Forza Richiesta: ${armor.strength}` : null,
      armor.stealth && armor.stealth !== '—' ? `Furtività: ${armor.stealth}` : null,
      armor.weight ? `Peso: ${armor.weight}` : null,
      armor.cost ? `Costo: ${armor.cost}` : null,
    ].filter(Boolean);
    return {
      name: armor.name,
      type: armor.type || 'Armatura',
      rarity: armor.rarity || 'Comune',
      attunement: 'No',
      cost: armor.cost || '—',
      damage: armor.armorClass || '',
      weight: normalizeWeightString(armor.weight || ''),
      mastery: '',
      techType: 'defense' as TechType,
      description: descParts.join('\n'),
    };
  }

  const baseItem = getBaseItems().find((it) => normalizeCompendiumName(it.name) === key);
  if (baseItem) {
    return {
      name: baseItem.name,
      type: baseItem.type || 'Equipaggiamento',
      rarity: baseItem.rarity || 'Comune',
      attunement: baseItem.attunement || 'No',
      cost: baseItem.cost || '—',
      damage: baseItem.damage || '',
      weight: normalizeWeightString(baseItem.weight || ''),
      mastery: normalizeWeaponMastery(baseItem.mastery),
      techType: normalizeTechType(baseItem.techType, baseItem.type),
      description: String(baseItem.description || '').trim(),
    };
  }

  return null;
}

async function callGeminiWithDeadline<T>(fn: (signal: AbortSignal) => Promise<T>, timeoutMs = 45000): Promise<T> {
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
    const mode: 'complete' | 'enrich' | 'generate' =
      body?.mode === 'enrich'
        ? 'enrich'
        : body?.mode === 'complete'
          ? 'complete'
          : 'generate';

    if (mode === 'complete') {
      const item = body?.item || {};
      const name = String(item?.name || '').trim();
      if (!name) {
        return NextResponse.json(
          { success: false, error: 'Inserisci almeno il nome prima di completare i dati con l’IA.' },
          { status: 400 }
        );
      }

      const localBaseMatch = findLocalCompendiumEquipment(name);
      const userProvidedDetails =
        !isMissingField(item.description) ||
        !isMissingField(item.damage) ||
        !isMissingField(item.cost) ||
        !isMissingField(item.weight) ||
        !isMissingField(item.mastery);

      if (localBaseMatch && !userProvidedDetails) {
        return NextResponse.json({
          success: true,
          source: 'compendium',
          data: localBaseMatch,
        });
      }

      const ai = getGenAI('SHOPS');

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

      const response = await callGeminiWithDeadline((abortSignal) =>
        runAiWithRetry(
          async (modelName) =>
            safeGenerateContent(
              ai,
              {
                model: modelName,
                contents: completionPrompt,
                config: {
                  responseMimeType: 'application/json',
                  abortSignal,
                },
              },
              'SHOPS'
            ),
          undefined,
          'SHOPS'
        )
      );

      const generated = extractJsonObject(response?.text || '{}');

      const merged = {
        name: localBaseMatch ? localBaseMatch.name : name,
        type: !isGenericTypePlaceholder(item.type)
          ? String(item.type).trim()
          : String(generated.type || localBaseMatch?.type || item.type || 'Equipaggiamento').trim(),
        rarity: !isMissingField(item.rarity)
          ? String(item.rarity).trim()
          : String(generated.rarity || localBaseMatch?.rarity || 'Comune').trim(),
        attunement: !isMissingField(item.attunement)
          ? String(item.attunement).trim()
          : String(generated.attunement || localBaseMatch?.attunement || 'No').trim(),
        cost: !isMissingField(item.cost)
          ? String(item.cost).trim()
          : String(generated.cost || localBaseMatch?.cost || '10 mo').trim(),
        damage: !isMissingField(item.damage)
          ? String(item.damage).trim()
          : String(generated.damage || localBaseMatch?.damage || '').trim(),
        weight: !isMissingField(item.weight)
          ? normalizeWeightString(item.weight)
          : normalizeWeightString(generated.weight || localBaseMatch?.weight || '0,5 kg'),
        mastery: !isMissingField(item.mastery)
          ? normalizeWeaponMastery(item.mastery)
          : normalizeWeaponMastery(generated.mastery || localBaseMatch?.mastery),
        techType:
          item.techType && VALID_TECH_TYPES.has(item.techType) && item.techType !== 'none'
            ? (item.techType as TechType)
            : normalizeTechType(generated.techType || localBaseMatch?.techType, generated.type || item.type),
        description: !isMissingField(item.description)
          ? String(item.description).trim()
          : String(generated.description || localBaseMatch?.description || `${name}: oggetto personalizzato di D&D 5e.`).trim(),
      };

      return NextResponse.json({ success: true, data: merged });
    }

    if (mode === 'enrich') {
      const item = body?.item || {};
      const name = String(item?.name || '').trim();
      const rawDescription = String(item?.description || '').trim();
      if (!name && !rawDescription) {
        return NextResponse.json(
          {
            success: false,
            error: 'Inserisci almeno il nome o una bozza di descrizione da arricchire.',
          },
          { status: 400 }
        );
      }

      const ai = getGenAI('SHOPS');
      const localBaseMatch = name ? findLocalCompendiumEquipment(name) : null;

      const enrichPrompt = `Sei un esperto game designer e Dungeon Master di D&D 5e (edizione italiana 2024).
Il tuo compito è ARRICCHIRE la descrizione e completare eventuali campi mancanti per questo equipaggiamento, MANTENENDO FEDELMENTE tutto ciò che l'utente ha già scritto.

Dati attuali forniti dall'utente:
${JSON.stringify({
  name: name || '',
  type: item.type || '',
  rarity: item.rarity || '',
  attunement: item.attunement || '',
  cost: item.cost || '',
  damage: item.damage || '',
  weight: item.weight || '',
  mastery: item.mastery || '',
  techType: item.techType || '',
  description: rawDescription,
}, null, 2)}

Regole OBBLIGATORIE per il risultato JSON (tutto in ITALIANO):
1. Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
   "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description".
2. REGOLA MASSIMA per "description":
   - Se l'utente ha scritto una descrizione, MANTIENI INTATTI tutti i concetti, nomi, numeri, effetti, dettagli e vincoli già scritti dall'utente: non cancellare, non accorciare e non contraddire nulla!
   - Integra e arricchisci in modo naturale e scorrevole aggiungendo: dettagli pratici/materici, proprietà e meccaniche D&D 5e (2024) coerenti con quanto scritto, eventuale spunto d'uso al tavolo o breve nota descrittiva.
   - NON aggiungere poteri magici, bonus +1/+2/+3 o rarità epiche se l'utente sta descrivendo un oggetto semplice/comune/non magico!
3. Compila anche eventuali campi vuoti ("type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType") in piena coerenza con la descrizione dell'utente.
4. "weight": peso realistico in kg con virgola (es. "1,5 kg", "0,5 kg").
5. "cost": prezzo in monete italiane D&D 5e (es. "25 mo", "15 ma", "50 mo").
6. "rarity": una tra "Comune", "Non comune", "Rara", "Molto rara", "Leggendaria" (usa "Comune" se non risultano proprietà magiche).
7. "mastery": SOLO se è un'arma, una tra "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione"; altrimenti "".
8. "attunement": "No", "Sì" o "Sì (requisito)".
9. "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".`;

      const response = await callGeminiWithDeadline((abortSignal) =>
        runAiWithRetry(
          async (modelName) =>
            safeGenerateContent(
              ai,
              {
                model: modelName,
                contents: enrichPrompt,
                config: {
                  responseMimeType: 'application/json',
                  abortSignal,
                },
              },
              'SHOPS'
            ),
          undefined,
          'SHOPS'
        )
      );

      const generated = extractJsonObject(response?.text || '{}');

      const merged = {
        name: name || String(generated.name || localBaseMatch?.name || 'Equipaggiamento').trim(),
        type: !isGenericTypePlaceholder(item.type)
          ? String(item.type).trim()
          : String(generated.type || localBaseMatch?.type || item.type || 'Equipaggiamento').trim(),
        rarity: !isMissingField(item.rarity)
          ? String(item.rarity).trim()
          : String(generated.rarity || localBaseMatch?.rarity || 'Comune').trim(),
        attunement: !isMissingField(item.attunement)
          ? String(item.attunement).trim()
          : String(generated.attunement || localBaseMatch?.attunement || 'No').trim(),
        cost: !isMissingField(item.cost)
          ? String(item.cost).trim()
          : String(generated.cost || localBaseMatch?.cost || '10 mo').trim(),
        damage: !isMissingField(item.damage)
          ? String(item.damage).trim()
          : String(generated.damage || localBaseMatch?.damage || '').trim(),
        weight: !isMissingField(item.weight)
          ? normalizeWeightString(item.weight)
          : normalizeWeightString(generated.weight || localBaseMatch?.weight || '0,5 kg'),
        mastery: !isMissingField(item.mastery)
          ? normalizeWeaponMastery(item.mastery)
          : normalizeWeaponMastery(generated.mastery || localBaseMatch?.mastery),
        techType:
          item.techType && VALID_TECH_TYPES.has(item.techType) && item.techType !== 'none'
            ? (item.techType as TechType)
            : normalizeTechType(generated.techType || localBaseMatch?.techType, generated.type || item.type),
        description: String(generated.description || rawDescription || localBaseMatch?.description || '').trim(),
      };

      return NextResponse.json({ success: true, data: merged });
    }

    const ai = getGenAI('SHOPS');

    const userPrompt = String(body?.prompt || '').trim();
    const categoryHint = String(body?.categoryHint || 'random').trim().toLowerCase();
    const sectionMode = String(body?.sectionMode || 'all').trim().toLowerCase();
    const styleHint = String(body?.styleHint || 'base').trim().toLowerCase();

    const promptAsksSpecial =
      /\b(magic\w*|incantat\w*|rar[aoie]|molto rar\w*|leggendari\w*|artefatt\w*|maledett\w*|runic\w*|reliquia|reliquie|elfic\w*|nanic\w*|drow|draconic\w*|divin\w*|infernal\w*|celestial\w*|omicid\w*|spettral\w*|fuoco|fiammeggi\w*|gelo|ghiacci\w*|fulmine|tuono|acido|velen\w*|luce|ombra|oscur\w*|radios\w*|necrotic\w*|psichic\w*|portale|carich\w*|volant\w*|invisibil\w*|\+[123]|speciale|particolare|unic[ao]|mistic\w*|alchemic\w*|arcan\w*)\b/i.test(
        userPrompt
      );
    const wantsSpecial = styleHint === 'special' || promptAsksSpecial;

    const categoryInstruction = wantsSpecial
      ? categoryHint === 'weapon'
        ? 'Genera una NUOVA ARMA particolare o magica.'
        : categoryHint === 'armor'
          ? 'Genera una NUOVA ARMATURA o SCUDO particolare o magico.'
          : categoryHint === 'item'
            ? 'Genera un NUOVO OGGETTO MERAVIGLIOSO, POZIONE, ANELLO, BACCHETTA o RELIQUIA.'
            : sectionMode === 'armory'
              ? 'Genera casualmente una NUOVA ARMA o ARMATURA/SCUDO particolare o magico per l’Armeria.'
              : sectionMode === 'magic'
                ? 'Genera casualmente un NUOVO OGGETTO MAGICO, POZIONE o RELIQUIA interessante.'
                : 'Genera casualmente un nuovo equipaggiamento speciale o magico (arma, armatura o oggetto).'
      : categoryHint === 'weapon'
        ? 'Genera un’ARMA BASE/STANDARD di D&D 5e (2024), NON magica, realistica e comune.'
        : categoryHint === 'armor'
          ? 'Genera un’ARMATURA o uno SCUDO BASE/STANDARD di D&D 5e (2024), NON magico, realistico e comune.'
          : categoryHint === 'item'
            ? 'Genera un OGGETTO o ATTREZZATURA BASE/STANDARD di D&D 5e (2024), NON magico, pratico e comune (es. attrezzi, equipaggiamento da viaggio, utensili, lanterna, corda, zaino, kits, ecc.).'
            : sectionMode === 'armory'
              ? 'Genera un’ARMA, ARMATURA o SCUDO BASE/STANDARD di D&D 5e (2024), NON magico, comune e realistico.'
              : 'Genera un pezzo di equipaggiamento BASE/STANDARD di D&D 5e (2024), NON magico, comune e realistico.';

    const randomThemes = [
      'forgiato nelle profondità naniche',
      'intriso di magia silvana elfica',
      'reliquia di un antico ordine cavalleresco',
      'manufatto alchemico o d’artificiere',
      'bottino esotico di un’isola dimenticata',
      'equipaggiamento tattico da esploratore',
    ];
    const pickedTheme = randomThemes[Math.floor(Math.random() * randomThemes.length)];

    const requestLine = userPrompt
      ? wantsSpecial
        ? `Richiesta specifica dell'utente: "${userPrompt}".`
        : `Richiesta dell'utente: "${userPrompt}". Mantieni l'oggetto BASE/STANDARD e non magico se non sono richiesti poteri magici o caratteristiche speciali.`
      : wantsSpecial
        ? `Nessun prompt specifico: crea un elemento originale e particolare ispirato al tema "${pickedTheme}".`
        : `Nessun prompt specifico: scegli un classico equipaggiamento BASE/STANDARD D&D 5e (2024) non magico (rarità "Comune", sintonia "No"), con statistiche fedeli al Manuale del Giocatore.`;

    const genPrompt = `Sei un esperto game designer e Dungeon Master di D&D 5e (edizione italiana 2024).
${categoryInstruction}
${requestLine}

Regole OBBLIGATORIE per il risultato JSON (tutto in ITALIANO):
1. Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
   "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description".
2. "name": ${wantsSpecial ? 'nome evocativo in italiano.' : 'nome semplice e classico in italiano (es. "Scimitarra", "Balestra Leggera", "Giaco di Maglia", "Corda di seta", "Lanterna schermabile").'}
3. "type": es. "Arma da Guerra da Mischia", "Arma Semplice a Distanza", "Armatura Leggera", "Equipaggiamento da avventuriero", "Oggetto meraviglioso", "Pozione", "Anello".
4. "rarity": ${wantsSpecial ? 'una tra "Comune", "Non comune", "Rara", "Molto rara", "Leggendaria".' : '"Comune" (NON magico salvo richiesta esplicita).'}
5. "attunement": ${wantsSpecial ? '"No", "Sì" o "Sì (requisito)".' : '"No".'}
6. "cost": prezzo bilanciato in monete D&D 5e italiane (es. "25 mo", "15 ma", "5 mo"${wantsSpecial ? ', "250 mo"' : ''}).
7. "damage": per armi dado e tipo (es. "1d6 tagliente"), per armature/scudi CA (es. "CA 14 + DES (max 2)" o "CA +2"), per oggetti curativi/a cariche indica il valore sintetico (es. "2d4+2 PF" o "3 cariche"), altrimenti "".
8. "weight": peso realistico in chilogrammi in italiano con la virgola (es. "1,5 kg", "0,5 kg", "6 kg").
9. "mastery": SOLO se è un'arma, scegli la Padronanza 5e (2024) italiana tra:
   "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione".
   Altrimenti "".
10. "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".
11. "description": descrizione completa in italiano con meccaniche chiare di gioco (azioni, bonus, CD, cariche) e breve spunto narrativo.`;

    const response = await callGeminiWithDeadline((abortSignal) =>
      runAiWithRetry(
        async (modelName) =>
          safeGenerateContent(
            ai,
            {
              model: modelName,
              contents: genPrompt,
              config: {
                responseMimeType: 'application/json',
                abortSignal,
              },
            },
            'SHOPS'
          ),
        undefined,
        'SHOPS'
      )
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
