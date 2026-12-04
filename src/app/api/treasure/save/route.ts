import { NextRequest, NextResponse } from 'next/server';
import db, { ensureSystemCampaignRow } from '@/lib/db';
import { formatTitleOrTag } from '@/lib/formatter';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

function getTableCols(tableName: string): string[] {
  try {
    const cols = db.prepare(`PRAGMA table_info("${tableName}")`).all() as { name: string }[];
    return cols.map((c) => c.name);
  } catch {
    return [];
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

  const first = db
    .prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1")
    .get() as { id: string } | undefined;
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

export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  try {
    const body = await req.json();
    const item = (body?.item && typeof body.item === 'object' ? body.item : {}) as Record<string, any>;
    const campaignId = ensureValidCampaignId(body?.campaignId || item?.campaignId);
    const now = new Date().toISOString();

    const formattedName = formatTitleOrTag(item.name) || 'Oggetto Magico';
    const existing = db
      .prepare('SELECT id FROM MagicItem WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?')
      .get(formattedName, campaignId) as { id: string } | undefined;
    const id = existing?.id || randomUUID();

    upsertBySchema('MagicItem', {
      id,
      campaignId,
      name: formattedName,
      type: String(item.type || 'Oggetto Magico').trim(),
      rarity: String(item.rarity || 'Comune').trim(),
      attunement: 'No',
      description: String(item.description || '').trim(),
      cost: String(item.cost || 'N/D').trim(),
      damage: String(item.damage || '').trim(),
      techType: String(item.techType || 'none').trim(),
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({ success: true, id }, { status: 200, headers });
  } catch (err: any) {
    console.error('[API /treasure/save] Errore:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore interno durante il salvataggio.' },
      { status: 500, headers }
    );
  }
}
