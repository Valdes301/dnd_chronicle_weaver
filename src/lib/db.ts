import Database from 'better-sqlite3';
import path from 'path';
import fs from 'node:fs';

export const dbPath = process.env.DATABASE_URL
  ? process.env.DATABASE_URL.replace('file:', '')
  : path.join(process.cwd(), 'data', 'dev.db');

const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  try {
    fs.mkdirSync(dbDir, { recursive: true });
  } catch {
    console.error(`[DB] ERRORE CRITICO: Impossibile creare la directory ${dbDir}.`);
  }
}

let db: Database.Database;
try {
  db = new Database(dbPath);
} catch (err: any) {
  const uid = typeof process.getuid === 'function' ? process.getuid() : 'n/a';
  const gid = typeof process.getgid === 'function' ? process.getgid() : 'n/a';
  console.error(
    `[DB] ERRORE CRITICO apertura database SQLite "${dbPath}" (dir: "${dbDir}", uid: ${uid}, gid: ${gid}):`,
    err?.message || err
  );
  throw err;
}

try {
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
} catch (err) {
  console.warn('[DB] Avviso configurazione pragma SQLite:', err);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS Campaign (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    setting TEXT NOT NULL,
    description TEXT,
    summary TEXT,
    global_compendium TEXT,
    active_arc_label TEXT DEFAULT 'Arco Narrativo Attivo',
    player_characters TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS StoryArc (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT,
    world_impact TEXT,
    status TEXT DEFAULT 'active',
    order_index INTEGER DEFAULT 0,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS Session (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    arcId TEXT,
    session_number INTEGER DEFAULT 1,
    title TEXT NOT NULL,
    notes TEXT,
    xp_award INTEGER DEFAULT 0,
    source TEXT,
    is_read INTEGER DEFAULT 0,
    loot_scanned INTEGER DEFAULT 0,
    is_archived INTEGER DEFAULT 0,
    is_summarized INTEGER DEFAULT 0,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS MagicItem (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT,
    rarity TEXT,
    attunement TEXT,
    description TEXT,
    cost TEXT,
    damage TEXT,
    weight TEXT,
    mastery TEXT,
    techType TEXT,
    imageUrl TEXT,
    thumbnailUrl TEXT,
    source TEXT DEFAULT 'created',
    campaignId TEXT NOT NULL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
    UNIQUE(name, campaignId)
  );

  CREATE TABLE IF NOT EXISTS Monster (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    size TEXT,
    type TEXT,
    alignment TEXT,
    armorClass TEXT,
    hitPoints TEXT,
    speed TEXT,
    stats TEXT,
    challenge TEXT,
    challengeRating TEXT,
    description TEXT,
    actions TEXT,
    traits TEXT,
    source TEXT DEFAULT 'created',
    imageUrl TEXT,
    thumbnailUrl TEXT,
    campaignId TEXT NOT NULL,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaignId) REFERENCES Campaign (id) ON DELETE CASCADE,
    UNIQUE(name, campaignId)
  );

  CREATE TABLE IF NOT EXISTS Weapon (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT,
    type TEXT,
    damage TEXT,
    damageType TEXT,
    properties TEXT,
    mastery TEXT,
    cost TEXT,
    weight TEXT,
    rarity TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS CustomSpell (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    level TEXT,
    school TEXT,
    casting_time TEXT,
    range TEXT,
    components TEXT,
    duration TEXT,
    description TEXT,
    classes TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS CustomSkill (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    ability TEXT,
    abilityScore TEXT,
    description TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS PossessedItems (
    campaignId TEXT NOT NULL,
    itemName TEXT NOT NULL,
    PRIMARY KEY (campaignId, itemName)
  );

  CREATE TABLE IF NOT EXISTS SessionLoot (
    sessionId TEXT NOT NULL,
    entityId TEXT NOT NULL,
    entityType TEXT NOT NULL,
    PRIMARY KEY (sessionId, entityId, entityType)
  );

  CREATE TABLE IF NOT EXISTS Reward (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    sessionId TEXT,
    name TEXT NOT NULL,
    description TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS CharacterEvent (
    id TEXT PRIMARY KEY,
    characterId TEXT NOT NULL,
    characterType TEXT DEFAULT 'npc',
    sessionId TEXT NOT NULL,
    campaignId TEXT,
    eventDescription TEXT NOT NULL,
    order_index INTEGER DEFAULT 0,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS PlayerCharacter (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    race TEXT,
    class TEXT,
    archetype TEXT,
    level INTEGER DEFAULT 1,
    hitPoints TEXT,
    armorClass TEXT,
    strength INTEGER,
    dexterity INTEGER,
    constitution INTEGER,
    intelligence INTEGER,
    wisdom INTEGER,
    charisma INTEGER,
    background TEXT,
    imageUrl TEXT,
    thumbnailUrl TEXT,
    spells TEXT,
    skills TEXT,
    traits TEXT,
    ideals TEXT,
    bonds TEXT,
    flaws TEXT,
    xp INTEGER DEFAULT 0,
    experiencePoints INTEGER DEFAULT 0,
    sheetData TEXT,
    ownerDeviceId TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS CharacterBackpackItem (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    characterId TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'gear',
    rarity TEXT,
    quantity INTEGER DEFAULT 1,
    charges TEXT,
    cost TEXT,
    damage TEXT,
    properties TEXT,
    weight TEXT,
    mastery TEXT,
    description TEXT,
    imageUrl TEXT,
    isEquipped INTEGER DEFAULT 0,
    slot TEXT,
    storageLocation TEXT DEFAULT 'zaino',
    source TEXT DEFAULT 'player_added',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS Shop (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    owner TEXT,
    description TEXT,
    inventory TEXT,
    type TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS WorldLocation (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    scale TEXT,
    style TEXT,
    atmosphere TEXT,
    details TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS Bastion (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    playerCharacterId TEXT NOT NULL,
    name TEXT NOT NULL,
    locationId TEXT,
    description TEXT,
    imageUrl TEXT,
    characterLevel INTEGER NOT NULL DEFAULT 5,
    hasDefensiveWalls BOOLEAN DEFAULT 0,
    wallSquares INTEGER DEFAULT 0,
    armoryStocked BOOLEAN DEFAULT 0,
    defendersCount INTEGER DEFAULT 0,
    facilitiesJson TEXT DEFAULT '[]',
    basicFacilitiesJson TEXT DEFAULT '[]',
    productionQueueJson TEXT DEFAULT '[]',
    completedItemsJson TEXT DEFAULT '[]',
    treasuryGp INTEGER DEFAULT 0,
    currentDay INTEGER DEFAULT 0,
    currentTurn INTEGER DEFAULT 0,
    missedTurns INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active',
    eventLogJson TEXT DEFAULT '[]',
    notes TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (campaignId, playerCharacterId)
  );

  CREATE TABLE IF NOT EXISTS CampaignMap (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    sessionId TEXT,
    title TEXT NOT NULL,
    category TEXT DEFAULT 'Dungeon',
    width INTEGER DEFAULT 1600,
    height INTEGER DEFAULT 1120,
    projectData TEXT NOT NULL,
    thumbnailDataUrl TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS Npc (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    race TEXT,
    gender TEXT,
    age TEXT,
    status TEXT,
    alignment TEXT,
    details TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS Combat (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    name TEXT NOT NULL,
    difficulty TEXT,
    details TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS HomebrewRule (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT,
    category TEXT DEFAULT 'Generale',
    isActive INTEGER DEFAULT 1,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS LoreEntry (
    id TEXT PRIMARY KEY,
    campaignId TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT,
    category TEXT DEFAULT 'generale',
    content TEXT,
    tags TEXT,
    sourceUrl TEXT,
    era TEXT,
    year_dr TEXT,
    chronology_order INTEGER DEFAULT 0,
    status TEXT DEFAULT 'canonical',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS LoreVersion (
    id TEXT PRIMARY KEY,
    entryId TEXT NOT NULL,
    campaignId TEXT,
    versionNumber INTEGER NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT,
    category TEXT,
    content TEXT,
    tags TEXT,
    era TEXT,
    year_dr TEXT,
    changeSummary TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS LetterPreset (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    settings TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS Device (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mode TEXT DEFAULT 'player',
    blocked_views TEXT DEFAULT '[]',
    blocked_npcs TEXT DEFAULT '[]',
    blocked_locations TEXT DEFAULT '[]',
    is_blocked INTEGER DEFAULT 0,
    last_active TEXT,
    campaignId TEXT,
    ip_address TEXT,
    network_name TEXT,
    userAgent TEXT,
    use_custom_views INTEGER DEFAULT 0,
    character_name TEXT,
    assigned_pc_id TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS PlayerMessage (
    id TEXT PRIMARY KEY,
    campaignId TEXT,
    targetDeviceId TEXT,
    targetPcName TEXT,
    senderDeviceId TEXT,
    senderRole TEXT DEFAULT 'master',
    senderName TEXT,
    content TEXT NOT NULL,
    isRead INTEGER DEFAULT 0,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS MasterChatMessage (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    sender TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS AppSetting (
    key TEXT PRIMARY KEY,
    value TEXT,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS SystemSetting (
    key TEXT PRIMARY KEY,
    value TEXT,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS SystemPrompt (
    slug TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    defaultContent TEXT NOT NULL,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ApiUsage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service TEXT NOT NULL,
    status TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

function ensureColumn(tableName: string, columnName: string, columnDef: string) {
  try {
    const cols = db.prepare(`PRAGMA table_info("${tableName}")`).all() as { name: string }[];
    const hasCol = cols.some((c) => c.name.toLowerCase() === columnName.toLowerCase());
    if (!hasCol) {
      db.exec(`ALTER TABLE "${tableName}" ADD COLUMN ${columnName} ${columnDef}`);
    }
  } catch {}
}

export function ensureEquipmentSchema() {
  // Colonne MagicItem (compatibilità con DB creati da versioni/backup precedenti)
  ensureColumn('MagicItem', 'type', 'TEXT');
  ensureColumn('MagicItem', 'rarity', 'TEXT');
  ensureColumn('MagicItem', 'attunement', 'TEXT');
  ensureColumn('MagicItem', 'description', 'TEXT');
  ensureColumn('MagicItem', 'cost', 'TEXT');
  ensureColumn('MagicItem', 'damage', 'TEXT');
  ensureColumn('MagicItem', 'weight', 'TEXT');
  ensureColumn('MagicItem', 'mastery', 'TEXT');
  ensureColumn('MagicItem', 'techType', 'TEXT');
  ensureColumn('MagicItem', 'imageUrl', 'TEXT');
  ensureColumn('MagicItem', 'thumbnailUrl', 'TEXT');
  ensureColumn('MagicItem', 'source', "TEXT DEFAULT 'created'");
  ensureColumn('MagicItem', 'updatedAt', 'DATETIME');

  // Colonne CharacterBackpackItem (mancavano del tutto nelle migrazioni incrementali)
  ensureColumn('CharacterBackpackItem', 'category', "TEXT DEFAULT 'gear'");
  ensureColumn('CharacterBackpackItem', 'rarity', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'quantity', 'INTEGER DEFAULT 1');
  ensureColumn('CharacterBackpackItem', 'charges', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'cost', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'damage', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'properties', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'weight', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'mastery', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'description', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'imageUrl', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'isEquipped', 'INTEGER DEFAULT 0');
  ensureColumn('CharacterBackpackItem', 'slot', 'TEXT');
  ensureColumn('CharacterBackpackItem', 'storageLocation', "TEXT DEFAULT 'zaino'");
  ensureColumn('CharacterBackpackItem', 'source', "TEXT DEFAULT 'player_added'");
}

// Migrazioni incrementali sicure per database esistenti
ensureEquipmentSchema();
ensureColumn('Monster', 'thumbnailUrl', 'TEXT');
ensureColumn('Monster', 'source', "TEXT DEFAULT 'created'");
ensureColumn('Monster', 'challengeRating', 'TEXT');
ensureColumn('PlayerCharacter', 'thumbnailUrl', 'TEXT');
ensureColumn('PlayerCharacter', 'experiencePoints', 'INTEGER DEFAULT 0');
ensureColumn('PlayerCharacter', 'sheetData', 'TEXT');
ensureColumn('PlayerCharacter', 'ownerDeviceId', 'TEXT');
ensureColumn('PlayerCharacter', 'skills', 'TEXT');
ensureColumn('Device', 'character_name', 'TEXT');
ensureColumn('Device', 'assigned_pc_id', 'TEXT');
ensureColumn('Device', 'use_custom_views', 'INTEGER DEFAULT 0');
ensureColumn('Device', 'ip_address', 'TEXT');
ensureColumn('Device', 'network_name', 'TEXT');
ensureColumn('Device', 'userAgent', 'TEXT');
ensureColumn('PlayerMessage', 'senderDeviceId', 'TEXT');
ensureColumn('PlayerMessage', 'senderRole', "TEXT DEFAULT 'master'");
ensureColumn('PlayerMessage', 'senderName', 'TEXT');
ensureColumn('CampaignMap', 'sessionId', 'TEXT');
ensureColumn('LoreEntry', 'era', 'TEXT');
ensureColumn('LoreEntry', 'year_dr', 'TEXT');
ensureColumn('LoreEntry', 'chronology_order', 'INTEGER DEFAULT 0');
ensureColumn('LoreEntry', 'status', "TEXT DEFAULT 'canonical'");
ensureColumn('AppSetting', 'updatedAt', 'DATETIME');

function ensurePresetBackgrounds() {
  try {
    const baseDir = process.env.DATABASE_URL 
      ? path.dirname(process.env.DATABASE_URL.replace('file:', '')) 
      : path.join(process.cwd(), 'data');
    const assetPath = path.join(baseDir, 'assets');
    if (!fs.existsSync(assetPath)) {
      fs.mkdirSync(assetPath, { recursive: true });
    }
    const presetFiles = [
      'hero-dnd-bg.jpg',
      'handout-background.jpg',
      'ancient-grimoire-bg.jpg',
      'tavern-board-bg.jpg',
      'card-background.jpg',
      'card-back-magie.jpg',
      'card-back-oggetti.jpg'
    ];
    const candidateSourceDirs = [
      path.join(process.cwd(), 'public'),
      path.resolve('/app', 'public'),
      path.resolve('./public'),
    ];
    for (const pf of presetFiles) {
      const dest = path.join(assetPath, pf);
      if (!fs.existsSync(dest)) {
        for (const sd of candidateSourceDirs) {
          const src = path.join(sd, pf);
          if (fs.existsSync(src)) {
            try {
              fs.copyFileSync(src, dest);
              break;
            } catch {}
          }
        }
      }
    }
  } catch {}
}

export function ensureSystemCampaignRow() {
  ensurePresetBackgrounds();
  try {
    db.prepare(`
      INSERT OR IGNORE INTO Campaign (id, name, setting, description, createdAt, updatedAt)
      VALUES ('system', 'Compendio di Sistema', 'D&D 5e', 'Archivio globale di sistema per entità condivise.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `).run();
  } catch (e) {
    console.warn('[DB] Impossibile garantire riga campagna system:', e);
  }
}

ensureSystemCampaignRow();

export function getAppSetting(key: string, defaultValue?: string): string | null {
  try {
    const row = db.prepare('SELECT value FROM AppSetting WHERE key = ?').get(key) as { value: string } | undefined;
    if (row && row.value !== undefined && row.value !== null) {
      return row.value;
    }
    return defaultValue ?? null;
  } catch (err) {
    console.error(`[DB] Errore lettura AppSetting "${key}":`, err);
    return defaultValue ?? null;
  }
}

export function setAppSetting(key: string, value: string) {
  try {
    db.prepare(
      'INSERT INTO AppSetting (key, value, updatedAt) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = CURRENT_TIMESTAMP'
    ).run(key, value);
  } catch (err) {
    console.error(`[DB] Errore scrittura AppSetting "${key}":`, err);
  }
}

export function setAppSettingStrict(key: string, value: string) {
  db.prepare(
    'INSERT INTO AppSetting (key, value, updatedAt) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = CURRENT_TIMESTAMP'
  ).run(key, value);
}

export function logApiUsage(service: string, status: string) {
  try {
    db.prepare('INSERT INTO ApiUsage (service, status, timestamp) VALUES (?, ?, CURRENT_TIMESTAMP)').run(
      service,
      status
    );
  } catch {}
}

export default db;
