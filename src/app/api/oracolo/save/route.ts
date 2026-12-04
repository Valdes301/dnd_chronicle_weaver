import { NextRequest, NextResponse } from 'next/server';
import db, { ensureSystemCampaignRow } from '@/lib/db';
import { formatTitleOrTag } from '@/lib/formatter';
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

type OracoloSaveCategory = 'spell' | 'item' | 'monster' | 'npc' | 'location' | 'rule';

function getTableCols(tableName: string): string[] {
  try {
    const cols = db.prepare(`PRAGMA table_info("${tableName}")`).all() as { name: string }[];
    return cols.map((c) => c.name);
  } catch {
    return [];
  }
}

function getAssetDir() {
  const baseDir = process.env.DATABASE_URL
    ? path.dirname(process.env.DATABASE_URL.replace('file:', ''))
    : path.join(process.cwd(), 'data');
  const assetPath = path.join(baseDir, 'assets');
  if (!fs.existsSync(assetPath)) {
    fs.mkdirSync(assetPath, { recursive: true });
  }
  return assetPath;
}

function saveBase64ImageDirectly(imageData?: string | null, entityName?: string): string | null {
  if (!imageData) return null;
  if (imageData.startsWith('/api/assets/') || imageData.startsWith('/uploads/') || imageData.startsWith('http')) {
    return imageData;
  }
  try {
    const matches = imageData.match(/^data:(.+);base64,(.+)$/);
    if (!matches || matches.length !== 3) return null;
    const extMatch = matches[1].match(/\/(png|jpg|jpeg|webp)/i);
    const ext = extMatch ? extMatch[1] : 'jpg';
    const buffer = Buffer.from(matches[2], 'base64');
    const sanitizeName = (entityName || 'img').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30);
    const filename = `${sanitizeName}_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;
    const assetDir = getAssetDir();
    fs.writeFileSync(path.join(assetDir, filename), buffer);
    return `/api/assets/${filename}`;
  } catch (e) {
    console.error('[OracoloSave] Errore salvataggio immagine:', e);
    return null;
  }
}

function ensureValidCampaignId(campaignId?: string): string {
  const trimmed = typeof campaignId === 'string' ? campaignId.trim() : '';
  if (trimmed) {
    if (trimmed === 'system') {
      ensureSystemCampaignRow();
      return 'system';
    }
    const existing = db.prepare('SELECT id FROM Campaign WHERE id = ?').get(trimmed) as { id: string } | undefined;
    if (existing?.id) return existing.id;
  }

  const first = db.prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1").get() as { id: string } | undefined;
  if (first?.id) return first.id;

  const fallbackId = trimmed || randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO Campaign (id, name, setting, description, summary, createdAt, updatedAt)
     VALUES (?, ?, 'Forgotten Realms', ?, ?, ?, ?)`
  ).run(fallbackId, 'Campagna Principale', 'Campagna predefinita', 'Creata automaticamente', now, now);
  return fallbackId;
}

function upsertBySchema(
  tableName: string,
  valuesByCol: Record<string, any>,
  immutableCols: string[] = ['id', 'campaignid', 'createdat']
) {
  const actualCols = getTableCols(tableName);
  const actualLowerToReal = new Map<string, string>();
  for (const col of actualCols) {
    actualLowerToReal.set(col.toLowerCase(), col);
  }

  const mappedEntries: Array<{ col: string; lower: string; value: any }> = [];
  for (const [key, val] of Object.entries(valuesByCol)) {
    const realCol = actualLowerToReal.get(key.toLowerCase());
    if (realCol) {
      mappedEntries.push({ col: realCol, lower: key.toLowerCase(), value: val });
    }
  }

  if (mappedEntries.length === 0) {
    throw new Error(`Nessuna colonna valida trovata per ${tableName}`);
  }

  const colsSql = mappedEntries.map((e) => `"${e.col}"`).join(', ');
  const placeholders = mappedEntries.map(() => '?').join(', ');
  const immutableSet = new Set(immutableCols.map((c) => c.toLowerCase()));
  const updateSet = mappedEntries
    .filter((e) => !immutableSet.has(e.lower))
    .map((e) => `"${e.col}" = excluded."${e.col}"`)
    .join(', ');

  const sql = updateSet
    ? `INSERT INTO "${tableName}" (${colsSql}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`
    : `INSERT OR IGNORE INTO "${tableName}" (${colsSql}) VALUES (${placeholders})`;

  db.prepare(sql).run(...mappedEntries.map((e) => e.value));
}

function saveSpellDirect(spell: Record<string, any>) {
  const now = new Date().toISOString();
  const campaignId =
    spell.target === 'system'
      ? (ensureSystemCampaignRow(), 'system')
      : ensureValidCampaignId(spell.campaignId);
  const formattedName = formatTitleOrTag(spell.name) || 'Incantesimo';
  const existing = spell.id
    ? (db.prepare('SELECT id FROM CustomSpell WHERE id = ?').get(spell.id) as { id: string } | undefined)
    : (db.prepare('SELECT id FROM CustomSpell WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?').get(formattedName, campaignId) as { id: string } | undefined);
  const id = existing?.id || spell.id || randomUUID();

  upsertBySchema('CustomSpell', {
    id,
    campaignId,
    name: formattedName,
    level: String(spell.level ?? '0'),
    school: spell.school || 'Invocazione',
    casting_time: spell.casting_time || spell.castingTime || '1 azione',
    range: spell.range || '18 metri',
    components: spell.components || 'V, S',
    duration: spell.duration || 'Istantanea',
    description: spell.description || '',
    classes: spell.classes || '',
    createdAt: spell.createdAt || now,
    updatedAt: now,
  });

  return id;
}

function saveMagicItemDirect(item: Record<string, any>) {
  const now = new Date().toISOString();
  const campaignId =
    item.target === 'system'
      ? (ensureSystemCampaignRow(), 'system')
      : ensureValidCampaignId(item.campaignId);
  const formattedName = formatTitleOrTag(item.name) || 'Oggetto Magico';
  const existing = item.id
    ? (db.prepare('SELECT id FROM MagicItem WHERE id = ?').get(item.id) as { id: string } | undefined)
    : (db.prepare('SELECT id FROM MagicItem WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?').get(formattedName, campaignId) as { id: string } | undefined);
  const id = existing?.id || item.id || randomUUID();

  let savedImageUrl = item.imageUrl || null;
  if (!savedImageUrl && item.imageData) {
    savedImageUrl = saveBase64ImageDirectly(item.imageData, formattedName);
  } else if (typeof savedImageUrl === 'string' && savedImageUrl.startsWith('data:image/')) {
    savedImageUrl = saveBase64ImageDirectly(savedImageUrl, formattedName);
  }
  const thumbnailUrl = item.thumbnailUrl || savedImageUrl || null;

  const attunementVal =
    typeof item.attunement === 'boolean'
      ? item.attunement
        ? 'Sì'
        : 'No'
      : item.attunement
        ? String(item.attunement).trim()
        : 'No';

  upsertBySchema('MagicItem', {
    id,
    campaignId,
    name: formattedName,
    type: item.type || 'Oggetto Magico',
    rarity: item.rarity || 'Comune',
    attunement: attunementVal,
    description: item.description || '',
    cost: item.cost || 'N/D',
    damage: item.damage || '',
    techType: item.techType || 'none',
    imageUrl: savedImageUrl,
    thumbnailUrl,
    createdAt: item.createdAt || now,
    updatedAt: now,
  });

  return id;
}

function saveMonsterDirect(monster: Record<string, any>) {
  const now = new Date().toISOString();
  const campaignId =
    monster.target === 'system'
      ? (ensureSystemCampaignRow(), 'system')
      : ensureValidCampaignId(monster.campaignId);
  const formattedName = formatTitleOrTag(monster.name) || 'Creatura';
  const existing = monster.id
    ? (db.prepare('SELECT id FROM Monster WHERE id = ?').get(monster.id) as { id: string } | undefined)
    : (db.prepare('SELECT id FROM Monster WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?').get(formattedName, campaignId) as { id: string } | undefined);
  const id = existing?.id || monster.id || randomUUID();

  let savedImageUrl = monster.imageUrl || null;
  if (!savedImageUrl && monster.imageData) {
    savedImageUrl = saveBase64ImageDirectly(monster.imageData, formattedName);
  } else if (typeof savedImageUrl === 'string' && savedImageUrl.startsWith('data:image/')) {
    savedImageUrl = saveBase64ImageDirectly(savedImageUrl, formattedName);
  }
  const thumbnailUrl = monster.thumbnailUrl || savedImageUrl || null;

  upsertBySchema('Monster', {
    id,
    campaignId,
    name: formattedName,
    type: monster.type || 'Bestia',
    armorClass: String(monster.armorClass ?? '10'),
    hitPoints: String(monster.hitPoints ?? '10'),
    challenge: String(monster.challenge ?? '0'),
    description: monster.description || '',
    imageUrl: savedImageUrl,
    thumbnailUrl,
    createdAt: monster.createdAt || now,
    updatedAt: now,
  });

  return id;
}

function saveNpcDirect(data: Record<string, any>) {
  const now = new Date().toISOString();
  const campaignId = ensureValidCampaignId(data.campaignId);
  const id = data.id || randomUUID();
  const cleanName = (data.name || 'Nuovo PNG').trim();

  let detailsStr = '{}';
  if (typeof data.details === 'string') {
    try {
      const parsed = JSON.parse(data.details);
      detailsStr = JSON.stringify(parsed && typeof parsed === 'object' ? parsed : { personality: data.details });
    } catch {
      detailsStr = JSON.stringify({
        name: cleanName,
        race: data.race || 'Umano',
        gender: data.gender || 'Uomo',
        age: String(data.age || 'Adulto'),
        status: data.status || 'Normale',
        alignment: data.alignment || 'Neutrale',
        personality: data.details,
        personalityTraits: data.details,
      });
    }
  } else if (data.details && typeof data.details === 'object') {
    detailsStr = JSON.stringify(data.details);
  }

  upsertBySchema('Npc', {
    id,
    campaignId,
    name: cleanName,
    race: data.race || 'Umano',
    gender: data.gender || 'Uomo',
    age: data.age !== undefined && data.age !== null ? String(data.age) : 'Adulto',
    status: data.status || 'Normale',
    alignment: data.alignment || 'Neutrale',
    details: detailsStr,
    createdAt: data.createdAt || now,
    updatedAt: now,
  });

  return id;
}

function saveLocationDirect(data: Record<string, any>) {
  const now = new Date().toISOString();
  const campaignId = ensureValidCampaignId(data.campaignId);
  const id = data.id || randomUUID();
  const cleanName = (data.name || 'Nuovo Luogo').trim();

  let normalizedDetails: string;
  if (typeof data.details === 'string') {
    try {
      const parsed = JSON.parse(data.details);
      if (parsed && typeof parsed === 'object') {
        normalizedDetails = JSON.stringify({
          title: parsed.title || cleanName,
          sight: parsed.sight || '',
          sound: parsed.sound || '',
          smell: parsed.smell || '',
          pointsOfInterest: Array.isArray(parsed.pointsOfInterest) ? parsed.pointsOfInterest : [],
          secret: parsed.secret || '',
          ...(parsed.mapSvg ? { mapSvg: parsed.mapSvg } : {}),
        });
      } else {
        throw new Error('Not an object');
      }
    } catch {
      normalizedDetails = JSON.stringify({
        title: cleanName,
        sight: data.details || data.atmosphere || '',
        sound: '',
        smell: '',
        pointsOfInterest: [],
        secret: '',
      });
    }
  } else if (data.details && typeof data.details === 'object') {
    normalizedDetails = JSON.stringify({
      title: data.details.title || cleanName,
      sight: data.details.sight || '',
      sound: data.details.sound || '',
      smell: data.details.smell || '',
      pointsOfInterest: Array.isArray(data.details.pointsOfInterest) ? data.details.pointsOfInterest : [],
      secret: data.details.secret || '',
      ...(data.details.mapSvg ? { mapSvg: data.details.mapSvg } : {}),
    });
  } else {
    normalizedDetails = JSON.stringify({
      title: cleanName,
      sight: data.atmosphere || '',
      sound: '',
      smell: '',
      pointsOfInterest: [],
      secret: '',
    });
  }

  upsertBySchema('WorldLocation', {
    id,
    campaignId,
    name: cleanName,
    scale: data.scale || 'Locale',
    style: data.style || 'Fantasy',
    atmosphere: data.atmosphere || 'Misteriosa',
    details: normalizedDetails,
    createdAt: data.createdAt || now,
    updatedAt: now,
  });

  return id;
}

function saveHomebrewRuleDirect(data: Record<string, any>) {
  const now = new Date().toISOString();
  const campaignId = ensureValidCampaignId(data.campaignId);
  const id = data.id || randomUUID();

  upsertBySchema('HomebrewRule', {
    id,
    campaignId,
    title: (data.title || 'Regola Homebrew').trim(),
    content: (data.content || 'Regola personalizzata.').trim(),
    category: (data.category || 'Generale').trim(),
    isActive: data.isActive === undefined ? 1 : data.isActive ? 1 : 0,
    createdAt: data.createdAt || now,
    updatedAt: now,
  });

  return id;
}

export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const body = await req.json();
    const category = body?.category as OracoloSaveCategory | undefined;
    const payload = (body?.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, any>;

    if (!category) {
      return NextResponse.json({ success: false, error: 'Categoria mancante' }, { status: 400, headers });
    }

    let id: string;
    switch (category) {
      case 'spell':
        id = saveSpellDirect(payload);
        break;
      case 'item':
        id = saveMagicItemDirect(payload);
        break;
      case 'monster':
        id = saveMonsterDirect(payload);
        break;
      case 'npc':
        id = saveNpcDirect(payload);
        break;
      case 'location':
        id = saveLocationDirect(payload);
        break;
      case 'rule':
        id = saveHomebrewRuleDirect(payload);
        break;
      default:
        return NextResponse.json({ success: false, error: 'Categoria non valida' }, { status: 400, headers });
    }

    return NextResponse.json({ success: true, id }, { status: 200, headers });
  } catch (err: any) {
    console.error('[API /oracolo/save] Errore:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore interno del server' },
      { status: 500, headers }
    );
  }
}
