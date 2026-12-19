import { NextRequest, NextResponse } from 'next/server';
import db, { ensureEquipmentSchema, ensureSystemCampaignRow } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const TABLE_MAPPING: Record<string, string> = {
  campaigns: 'Campaign',
  campaign: 'Campaign',
  story_arcs: 'StoryArc',
  storyarc: 'StoryArc',
  sessions: 'Session',
  session: 'Session',
  magic_items: 'MagicItem',
  magicitem: 'MagicItem',
  monsters: 'Monster',
  monster: 'Monster',
  rewards: 'Reward',
  reward: 'Reward',
  character_events: 'CharacterEvent',
  characterevent: 'CharacterEvent',
  player_characters: 'PlayerCharacter',
  playercharacter: 'PlayerCharacter',
  characters: 'PlayerCharacter',
  character_backpack_items: 'CharacterBackpackItem',
  characterbackpackitem: 'CharacterBackpackItem',
  custom_spells: 'CustomSpell',
  customspell: 'CustomSpell',
  spells: 'CustomSpell',
  custom_skills: 'CustomSkill',
  customskill: 'CustomSkill',
  skills: 'CustomSkill',
  possessed_items: 'PossessedItems',
  possesseditems: 'PossessedItems',
  letter_presets: 'LetterPreset',
  letterpreset: 'LetterPreset',
  shops: 'Shop',
  shop: 'Shop',
  world_locations: 'WorldLocation',
  worldlocation: 'WorldLocation',
  npcs: 'Npc',
  npc: 'Npc',
  combats: 'Combat',
  combat: 'Combat',
  homebrew_rules: 'HomebrewRule',
  homebrewrule: 'HomebrewRule',
  rules: 'HomebrewRule',
  lore_entries: 'LoreEntry',
  lore_entry: 'LoreEntry',
  loreentries: 'LoreEntry',
  loreentry: 'LoreEntry',
  lore: 'LoreEntry',
  loreentrys: 'LoreEntry',
  lore_versions: 'LoreVersion',
  loreversion: 'LoreVersion',
  devices: 'Device',
  device: 'Device',
  app_settings: 'AppSetting',
  appsetting: 'AppSetting',
  system_settings: 'SystemSetting',
  systemsetting: 'SystemSetting',
  system_prompts: 'SystemPrompt',
  systemprompt: 'SystemPrompt',
  session_loot: 'SessionLoot',
  sessionloot: 'SessionLoot',
  api_usage: 'ApiUsage',
  apiusage: 'ApiUsage',
  master_chat_messages: 'MasterChatMessage',
  masterchatmessage: 'MasterChatMessage',
  player_messages: 'PlayerMessage',
  playermessage: 'PlayerMessage',
};

const COLUMN_MAPPING: Record<string, string> = {
  isArchived: 'is_archived',
  isSummarized: 'is_summarized',
  sessionNumber: 'session_number',
  xpAward: 'xp_award',
  lootScanned: 'loot_scanned',
  isRead: 'is_read',
  activeArcLabel: 'active_arc_label',
  globalCompendium: 'global_compendium',
  imageUrl: 'imageUrl',
  image_url: 'imageUrl',
  thumbnailUrl: 'thumbnailUrl',
  thumbnail_url: 'thumbnailUrl',
  orderIndex: 'order_index',
  sourceUrl: 'sourceUrl',
  source_url: 'sourceUrl',
};

export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  try {
    const body = await req.json();
    const data = body?.data && typeof body.data === 'object' ? body.data : body;
    const clearExisting = body?.clearExisting !== false;
    const restoringDevice = body?.restoringDevice && typeof body.restoringDevice === 'object' ? body.restoringDevice : null;

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return NextResponse.json(
        { success: false, error: 'Formato backup non valido.' },
        { status: 400, headers }
      );
    }

    db.exec('PRAGMA foreign_keys = OFF');
    try {
      db.transaction(() => {
        const existingTables = (
          db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
        ).map((t) => t.name);

        const existingLowerToReal = new Map<string, string>();
        for (const t of existingTables) {
          existingLowerToReal.set(t.toLowerCase(), t);
        }

        const preservedKeyNames = new Set<string>();
        if (existingTables.includes('AppSetting')) {
          const existingKeys = db
            .prepare(`SELECT key FROM "AppSetting" WHERE key = 'gemini_api_key' OR key LIKE 'api_key_override_%'`)
            .all() as { key: string }[];
          for (const k of existingKeys) {
            preservedKeyNames.add(k.key);
          }
        }

        if (clearExisting) {
          for (const table of existingTables) {
            if (table === 'sqlite_sequence' || table.startsWith('sqlite_')) continue;
            if (table === 'AppSetting') {
              db.prepare(`DELETE FROM "AppSetting" WHERE key != 'gemini_api_key' AND key NOT LIKE 'api_key_override_%'`).run();
            } else {
              db.prepare(`DELETE FROM "${table}"`).run();
            }
          }
        }

        const tableColsCache = new Map<string, Map<string, string>>();
        const getValidColsMap = (tableName: string) => {
          let cached = tableColsCache.get(tableName);
          if (!cached) {
            const info = db.prepare(`PRAGMA table_info("${tableName}")`).all() as { name: string }[];
            cached = new Map<string, string>();
            for (const c of info) {
              cached.set(c.name.toLowerCase(), c.name);
            }
            tableColsCache.set(tableName, cached);
          }
          return cached;
        };

        for (const [key, rows] of Object.entries(data)) {
          if (key === 'Assets' || key === 'assets' || key === 'clearExisting' || key === 'restoringDevice') continue;
          if (!Array.isArray(rows) || rows.length === 0) continue;

          const mappedName = TABLE_MAPPING[key.toLowerCase()] || key;
          const targetTable = existingLowerToReal.get(mappedName.toLowerCase());
          if (!targetTable) continue;

          const validColsMap = getValidColsMap(targetTable);
          if (validColsMap.size === 0) continue;

          for (const row of rows) {
            if (!row || typeof row !== 'object') continue;
            if (targetTable === 'AppSetting') {
              const rowKey = String((row as any).key || '');
              if (
                (rowKey === 'gemini_api_key' || rowKey.startsWith('api_key_override_')) &&
                preservedKeyNames.has(rowKey)
              ) {
                continue;
              }
            }
            const mappedRow: Record<string, any> = {};

            for (const [colName, colVal] of Object.entries(row)) {
              const candidateCol = COLUMN_MAPPING[colName] || colName;
              const realCol = validColsMap.get(candidateCol.toLowerCase());
              if (!realCol) continue;

              mappedRow[realCol] =
                colVal !== null && typeof colVal === 'object'
                  ? JSON.stringify(colVal)
                  : colVal;
            }

            const cols = Object.keys(mappedRow);
            if (cols.length === 0) continue;

            const colsSql = cols.map((c) => `"${c}"`).join(', ');
            const placeholders = cols.map(() => '?').join(', ');
            db.prepare(
              `INSERT OR REPLACE INTO "${targetTable}" (${colsSql}) VALUES (${placeholders})`
            ).run(...cols.map((c) => mappedRow[c]));
          }
        }
      })();
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }

    ensureSystemCampaignRow();
    ensureEquipmentSchema();

    const restoredCamp =
      (db
        .prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1")
        .get() as { id: string } | undefined) ||
      (db.prepare('SELECT id FROM Campaign ORDER BY updatedAt DESC LIMIT 1').get() as
        | { id: string }
        | undefined);

    if (restoringDevice && typeof restoringDevice.id === 'string' && restoringDevice.id.trim()) {
      try {
        const devId = restoringDevice.id.trim();
        const devName = typeof restoringDevice.name === 'string' && restoringDevice.name.trim()
          ? restoringDevice.name.trim()
          : 'Dispositivo Master';
        const devUa = typeof restoringDevice.userAgent === 'string' ? restoringDevice.userAgent : '';
        const masterCountRow = db.prepare("SELECT COUNT(*) as cnt FROM Device WHERE mode = 'master'").get() as { cnt: number } | undefined;
        const shouldMakeMaster = Boolean(restoringDevice.preserveMaster) || (masterCountRow?.cnt || 0) === 0;

        if (shouldMakeMaster) {
          const existingDev = db.prepare('SELECT id FROM Device WHERE id = ?').get(devId) as { id: string } | undefined;
          const now = new Date().toISOString();
          const deviceCols = (db.prepare('PRAGMA table_info("Device")').all() as { name: string }[]).map((c) => c.name.toLowerCase());

          if (existingDev) {
            const setParts = ["mode = 'master'", 'is_blocked = 0', 'last_active = ?', 'name = COALESCE(NULLIF(?, \'\'), name)'];
            const params: any[] = [now, devName];
            if (deviceCols.includes('campaignid') && restoredCamp?.id) {
              setParts.push('campaignId = COALESCE(campaignId, ?)');
              params.push(restoredCamp.id);
            }
            if (deviceCols.includes('useragent') && devUa) {
              setParts.push('userAgent = COALESCE(NULLIF(?, \'\'), userAgent)');
              params.push(devUa);
            }
            params.push(devId);
            db.prepare(`UPDATE Device SET ${setParts.join(', ')} WHERE id = ?`).run(...params);
          } else {
            const rowObj: Record<string, any> = {
              id: devId,
              name: devName,
              mode: 'master',
              blocked_views: '[]',
              blocked_npcs: '[]',
              blocked_locations: '[]',
              is_blocked: 0,
              last_active: now,
              campaignId: restoredCamp?.id || null,
              ip_address: '',
              network_name: '',
              userAgent: devUa,
              use_custom_views: 0,
            };
            const realCols = (db.prepare('PRAGMA table_info("Device")').all() as { name: string }[]).map((c) => c.name);
            const insertCols = realCols.filter((c) => c in rowObj || c.toLowerCase() in rowObj);
            if (insertCols.length > 0) {
              const vals = insertCols.map((c) => rowObj[c] ?? rowObj[c.toLowerCase()] ?? null);
              db.prepare(
                `INSERT OR REPLACE INTO Device (${insertCols.map((c) => `"${c}"`).join(', ')}) VALUES (${insertCols.map(() => '?').join(', ')})`
              ).run(...vals);
            }
          }
        }
      } catch (devErr) {
        console.warn('[API /backup/restore] Impossibile preservare dispositivo Master:', devErr);
      }
    }

    try {
      db.pragma('wal_checkpoint(PASSIVE)');
    } catch {}

    return NextResponse.json(
      {
        success: true,
        mode: 'data',
        campaignId: restoredCamp?.id || null,
      },
      { status: 200, headers }
    );
  } catch (err: any) {
    console.error('[API /backup/restore] Errore:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'Errore critico durante il ripristino del backup.',
      },
      { status: 500, headers }
    );
  }
}
