import { createHash } from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getResolvedCompendia } from '@/lib/compendium-data';
import { buildCorsHeaders, handleCorsOptions } from '@/lib/sync/server-cors';
import type {
  Campaign,
  CampaignWithRelations,
  CharacterBackpackItem,
  Combat,
  HomebrewRule,
  LetterPreset,
  LoreEntry,
  MagicItem,
  Monster,
  Npc,
  PlayerCharacter,
  Session,
  Shop,
  Skill,
  Spell,
  StoryArc,
  WorldLocation,
} from '@/lib/types';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

const INLINE_IMAGE_OFFLOAD_THRESHOLD = 16384;

function getBootstrapAssetDir(): string {
  const baseDir = process.env.DATABASE_URL
    ? path.dirname(process.env.DATABASE_URL.replace('file:', ''))
    : path.join(process.cwd(), 'data');
  const assetDir = path.join(baseDir, 'assets');
  if (!fs.existsSync(assetDir)) {
    fs.mkdirSync(assetDir, { recursive: true });
  }
  return assetDir;
}

function offloadInlineImage(rawValue: unknown, prefix: string): string | null | undefined {
  if (typeof rawValue !== 'string') return rawValue as null | undefined;
  if (!rawValue.startsWith('data:image/') || rawValue.length <= INLINE_IMAGE_OFFLOAD_THRESHOLD) {
    return rawValue;
  }
  const match = rawValue.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match || match.length !== 3) return rawValue;

  try {
    const rawSubType = match[1].toLowerCase();
    const ext =
      rawSubType === 'jpeg'
        ? 'jpg'
        : rawSubType === 'svg+xml'
          ? 'svg'
          : rawSubType.replace(/[^a-z0-9]/g, '') || 'jpg';
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0) return rawValue;

    const hash = createHash('sha1').update(buffer).digest('hex').slice(0, 12);
    const safePrefix = (prefix || 'img').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28) || 'img';
    const filename = `${safePrefix}_${hash}.${ext}`;
    const assetDir = getBootstrapAssetDir();
    const filePath = path.join(assetDir, filename);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, buffer);
    }
    return `/api/assets/${filename}`;
  } catch (err) {
    console.warn('[API /bootstrap] Impossibile estrarre immagine inline:', err);
    return rawValue;
  }
}

function offloadJsonImageFields(jsonStr: string | null | undefined, prefix: string): { nextJson: string | null | undefined; changed: boolean } {
  if (!jsonStr || typeof jsonStr !== 'string' || !jsonStr.includes('data:image/')) {
    return { nextJson: jsonStr, changed: false };
  }
  try {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object') {
      return { nextJson: jsonStr, changed: false };
    }
    let changed = false;
    const directKeys = ['imageUrl', 'thumbnailUrl', 'portraitUrl', 'avatarUrl', 'tokenUrl', 'mapUrl', 'mapImageUrl'];
    for (const k of directKeys) {
      if (typeof parsed[k] === 'string') {
        const offloaded = offloadInlineImage(parsed[k], `${prefix}_${k}`);
        if (offloaded && offloaded !== parsed[k]) {
          parsed[k] = offloaded;
          changed = true;
        }
      }
    }
    if (parsed.appearance && typeof parsed.appearance === 'object' && typeof parsed.appearance.portraitUrl === 'string') {
      const offloaded = offloadInlineImage(parsed.appearance.portraitUrl, `${prefix}_portrait`);
      if (offloaded && offloaded !== parsed.appearance.portraitUrl) {
        parsed.appearance.portraitUrl = offloaded;
        changed = true;
      }
    }
    if (!changed) {
      return { nextJson: jsonStr, changed: false };
    }
    return { nextJson: JSON.stringify(parsed), changed: true };
  } catch {
    return { nextJson: jsonStr, changed: false };
  }
}

async function loadBootstrapData(activeCampaignId?: string, deviceId?: string) {
  let attempts = 0;
  while (attempts < 3) {
    attempts++;
    try {
      let campaigns = db
        .prepare(
          "SELECT id, name, setting, description, active_arc_label, createdAt, updatedAt FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC"
        )
        .all() as Campaign[];
      const letterPresets = db.prepare('SELECT * FROM LetterPreset ORDER BY createdAt DESC').all() as LetterPreset[];

      // Rimuovi eventuale segnaposto vuoto auto-generato rimasto intatto (0 PG, 0 sessioni, 0 entità)
      if (
        campaigns.length === 1 &&
        campaigns[0].name === 'Cronache del Reame' &&
        campaigns[0].description === 'Campagna principale generata automaticamente.'
      ) {
        const pid = campaigns[0].id;
        try {
          const hasData =
            ((db.prepare('SELECT COUNT(*) as c FROM PlayerCharacter WHERE campaignId = ?').get(pid) as any)?.c || 0) > 0 ||
            ((db.prepare('SELECT COUNT(*) as c FROM Session WHERE campaignId = ?').get(pid) as any)?.c || 0) > 0 ||
            ((db.prepare('SELECT COUNT(*) as c FROM Npc WHERE campaignId = ?').get(pid) as any)?.c || 0) > 0 ||
            ((db.prepare('SELECT COUNT(*) as c FROM WorldLocation WHERE campaignId = ?').get(pid) as any)?.c || 0) > 0 ||
            ((db.prepare('SELECT COUNT(*) as c FROM LoreEntry WHERE campaignId = ?').get(pid) as any)?.c || 0) > 0 ||
            ((db.prepare('SELECT COUNT(*) as c FROM Shop WHERE campaignId = ?').get(pid) as any)?.c || 0) > 0 ||
            ((db.prepare('SELECT COUNT(*) as c FROM Combat WHERE campaignId = ?').get(pid) as any)?.c || 0) > 0;
          if (!hasData) {
            db.prepare('DELETE FROM Campaign WHERE id = ?').run(pid);
            campaigns = [];
          }
        } catch {}
      }

      if (!campaigns || campaigns.length === 0) {
        return {
          callerIsMaster: !deviceId,
          campaigns: [],
          activeCampaign: null,
          activeArc: null,
          sessions: [],
          magicItems: [],
          monsters: [],
          playerCharacters: [],
          backpackItems: [],
          customSpells: [],
          customSkills: [],
          possessedItems: [],
          letterPresets,
          shops: [],
          worldLocations: [],
          npcs: [],
          combats: [],
          loreEntries: [],
          homebrewRules: [],
        };
      }

      let targetCampaignId = campaigns[0].id;
      if (activeCampaignId && campaigns.some((c) => c.id === activeCampaignId)) {
        targetCampaignId = activeCampaignId;
      }

      const activeCampaignData =
        (db
          .prepare(
            'SELECT id, name, setting, description, summary, global_compendium, active_arc_label, createdAt, updatedAt FROM Campaign WHERE id = ?'
          )
          .get(targetCampaignId) as Campaign | undefined) || campaigns[0];

      let activeArc: StoryArc | null = null;
      if (activeCampaignData) {
        try {
          activeArc =
            (db
              .prepare("SELECT * FROM StoryArc WHERE campaignId = ? AND status = 'active'")
              .get(activeCampaignData.id) as StoryArc) || null;
          if (!activeArc) {
            activeArc =
              (db
                .prepare('SELECT * FROM StoryArc WHERE campaignId = ? ORDER BY createdAt DESC LIMIT 1')
                .get(activeCampaignData.id) as StoryArc) || null;
          }
        } catch {
          activeArc = null;
        }
      }

      let sessions: Session[] = [];
      if (activeCampaignData) {
        try {
          if (activeArc) {
            sessions = db
              .prepare(
                'SELECT * FROM Session WHERE campaignId = ? AND arcId = ? AND is_archived = 0 ORDER BY session_number ASC'
              )
              .all(activeCampaignData.id, activeArc.id) as Session[];
          }
          if (sessions.length === 0) {
            sessions = db
              .prepare('SELECT * FROM Session WHERE campaignId = ? AND is_archived = 0 ORDER BY session_number ASC')
              .all(activeCampaignData.id) as Session[];
          }
        } catch {
          sessions = [];
        }
      }

      const magicItems = activeCampaignData
        ? (db
            .prepare(
              "SELECT * FROM MagicItem WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL ORDER BY CASE WHEN campaignId IS NULL OR campaignId = 'system' THEN 0 ELSE 1 END ASC, updatedAt ASC"
            )
            .all(activeCampaignData.id) as MagicItem[])
        : [];
      for (const item of magicItems) {
        const nextImg = offloadInlineImage(item.imageUrl, `item_${item.name || item.id}`);
        const nextThumb = offloadInlineImage(item.thumbnailUrl, `item_thumb_${item.name || item.id}`);
        if (nextImg !== item.imageUrl || nextThumb !== item.thumbnailUrl) {
          item.imageUrl = nextImg ?? null;
          item.thumbnailUrl = nextThumb ?? null;
          try {
            db.prepare('UPDATE MagicItem SET imageUrl = ?, thumbnailUrl = ? WHERE id = ?').run(
              item.imageUrl,
              item.thumbnailUrl,
              item.id
            );
          } catch {}
        }
      }

      const monsters = activeCampaignData
        ? (db
            .prepare(
              "SELECT * FROM Monster WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL ORDER BY CASE WHEN campaignId IS NULL OR campaignId = 'system' THEN 0 ELSE 1 END ASC, updatedAt ASC"
            )
            .all(activeCampaignData.id) as Monster[])
        : [];
      for (const m of monsters) {
        const nextImg = offloadInlineImage(m.imageUrl, `monster_${m.name || m.id}`);
        const nextThumb = offloadInlineImage(m.thumbnailUrl, `monster_thumb_${m.name || m.id}`);
        if (nextImg !== m.imageUrl || nextThumb !== m.thumbnailUrl) {
          m.imageUrl = nextImg ?? null;
          m.thumbnailUrl = nextThumb ?? null;
          try {
            db.prepare('UPDATE Monster SET imageUrl = ?, thumbnailUrl = ? WHERE id = ?').run(
              m.imageUrl,
              m.thumbnailUrl,
              m.id
            );
          } catch {}
        }
      }

      let playerCharacters = activeCampaignData
        ? (db
            .prepare('SELECT * FROM PlayerCharacter WHERE campaignId = ? ORDER BY name ASC')
            .all(activeCampaignData.id) as PlayerCharacter[])
        : [];
      for (const pc of playerCharacters) {
        const nextImg = offloadInlineImage(pc.imageUrl, `pc_${pc.name || pc.id}`);
        const nextThumb = offloadInlineImage(pc.thumbnailUrl, `pc_thumb_${pc.name || pc.id}`);
        const { nextJson, changed: sheetChanged } = offloadJsonImageFields(pc.sheetData, `pc_sheet_${pc.name || pc.id}`);
        if (nextImg !== pc.imageUrl || nextThumb !== pc.thumbnailUrl || sheetChanged) {
          pc.imageUrl = nextImg ?? null;
          pc.thumbnailUrl = nextThumb ?? null;
          if (sheetChanged) pc.sheetData = nextJson ?? null;
          try {
            db.prepare('UPDATE PlayerCharacter SET imageUrl = ?, thumbnailUrl = ?, sheetData = ? WHERE id = ?').run(
              pc.imageUrl,
              pc.thumbnailUrl,
              pc.sheetData,
              pc.id
            );
          } catch {}
        }
      }

      let callerIsMaster = !deviceId;
      if (deviceId) {
        try {
          const callerDevice = db
            .prepare('SELECT id, mode, character_name, assigned_pc_id FROM Device WHERE id = ?')
            .get(deviceId) as
            | { id: string; mode?: string | null; character_name?: string | null; assigned_pc_id?: string | null }
            | undefined;
          callerIsMaster = Boolean(callerDevice && callerDevice.mode === 'master');
          if (callerDevice && callerDevice.mode !== 'master' && playerCharacters.length > 0) {
            const devCharLower = (callerDevice.character_name || '').trim().toLowerCase();
            playerCharacters = playerCharacters.filter((pc) => {
              if (callerDevice.assigned_pc_id && pc.id === callerDevice.assigned_pc_id) return true;
              if (pc.ownerDeviceId && pc.ownerDeviceId === callerDevice.id) return true;
              if (!pc.ownerDeviceId && devCharLower && (pc.name || '').trim().toLowerCase() === devCharLower) {
                return true;
              }
              return false;
            });
          } else if (!callerDevice) {
            callerIsMaster = false;
            playerCharacters = [];
          }
        } catch {
          callerIsMaster = false;
        }
      }

      let backpackItems: CharacterBackpackItem[] = [];
      if (activeCampaignData && playerCharacters.length > 0) {
        try {
          const visibleIds = playerCharacters.map((p) => p.id);
          const placeholders = visibleIds.map(() => '?').join(',');
          backpackItems = db
            .prepare(
              `SELECT * FROM CharacterBackpackItem WHERE campaignId = ? AND characterId IN (${placeholders}) AND COALESCE(quantity, 0) > 0 ORDER BY createdAt DESC`
            )
            .all(activeCampaignData.id, ...visibleIds) as CharacterBackpackItem[];
          for (const bp of backpackItems) {
            const nextImg = offloadInlineImage(bp.imageUrl, `bp_${bp.name || bp.id}`);
            if (nextImg !== bp.imageUrl) {
              bp.imageUrl = nextImg ?? null;
              try {
                db.prepare('UPDATE CharacterBackpackItem SET imageUrl = ? WHERE id = ?').run(bp.imageUrl, bp.id);
              } catch {}
            }
          }
        } catch {
          backpackItems = [];
        }
      }

      const customSpells = activeCampaignData
        ? (db
            .prepare("SELECT * FROM CustomSpell WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL")
            .all(activeCampaignData.id) as Spell[])
        : [];
      const customSkills = activeCampaignData
        ? (db
            .prepare("SELECT * FROM CustomSkill WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL")
            .all(activeCampaignData.id) as Skill[])
        : [];
      const possessedItems = activeCampaignData
        ? (db
            .prepare('SELECT itemName FROM PossessedItems WHERE campaignId = ?')
            .all(activeCampaignData.id) as { itemName: string }[])
        : [];
      const shops = activeCampaignData
        ? (db.prepare('SELECT * FROM Shop WHERE campaignId = ? ORDER BY updatedAt DESC').all(activeCampaignData.id) as Shop[])
        : [];
      const worldLocations = activeCampaignData
        ? (db
            .prepare('SELECT * FROM WorldLocation WHERE campaignId = ? ORDER BY updatedAt DESC')
            .all(activeCampaignData.id) as WorldLocation[])
        : [];
      for (const loc of worldLocations) {
        const { nextJson, changed } = offloadJsonImageFields(loc.details, `loc_${loc.name || loc.id}`);
        if (changed) {
          loc.details = nextJson ?? null;
          try {
            db.prepare('UPDATE WorldLocation SET details = ? WHERE id = ?').run(loc.details, loc.id);
          } catch {}
        }
      }

      const npcs = activeCampaignData
        ? (db.prepare('SELECT * FROM Npc WHERE campaignId = ? ORDER BY updatedAt DESC').all(activeCampaignData.id) as Npc[])
        : [];
      for (const npc of npcs) {
        const { nextJson, changed } = offloadJsonImageFields(npc.details, `npc_${npc.name || npc.id}`);
        if (changed) {
          npc.details = nextJson ?? null;
          try {
            db.prepare('UPDATE Npc SET details = ? WHERE id = ?').run(npc.details, npc.id);
          } catch {}
        }
      }

      const combats = activeCampaignData
        ? (db
            .prepare('SELECT * FROM Combat WHERE campaignId = ? ORDER BY updatedAt DESC')
            .all(activeCampaignData.id) as Combat[])
        : [];
      const loreEntries = activeCampaignData
        ? (db
            .prepare('SELECT * FROM LoreEntry WHERE campaignId = ? ORDER BY updatedAt DESC')
            .all(activeCampaignData.id) as LoreEntry[])
        : [];

      let homebrewRules: HomebrewRule[] = [];
      if (activeCampaignData) {
        try {
          homebrewRules = db
            .prepare('SELECT * FROM HomebrewRule WHERE campaignId = ? ORDER BY updatedAt DESC')
            .all(activeCampaignData.id) as HomebrewRule[];
        } catch {
          homebrewRules = [];
        }
      }

      return {
        callerIsMaster,
        campaigns,
        activeCampaign: activeCampaignData || null,
        activeArc: activeArc || null,
        sessions,
        magicItems,
        monsters,
        playerCharacters,
        backpackItems,
        customSpells,
        customSkills,
        possessedItems: possessedItems.map((i) => i.itemName),
        letterPresets,
        shops,
        worldLocations,
        npcs,
        combats,
        loreEntries,
        homebrewRules,
      };
    } catch (error) {
      if (attempts >= 3) {
        throw error;
      }
      await new Promise((r) => setTimeout(r, 120 * attempts));
    }
  }

  return {
    callerIsMaster: !deviceId,
    campaigns: [],
    activeCampaign: null,
    activeArc: null,
    sessions: [],
    magicItems: [],
    monsters: [],
    playerCharacters: [],
    backpackItems: [],
    customSpells: [],
    customSkills: [],
    possessedItems: [],
    letterPresets: [],
    shops: [],
    worldLocations: [],
    npcs: [],
    combats: [],
    loreEntries: [],
    homebrewRules: [],
  };
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsOptions(req, 'GET, OPTIONS');
}

function sanitizeDbSettingsForBootstrap(
  rawSettings: Record<string, string>,
  callerIsMaster: boolean
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawSettings || {})) {
    const low = key.toLowerCase();
    if (
      low === 'sync_master_secret' ||
      low === 'gemini_api_key' ||
      low.startsWith('api_key_override_')
    ) {
      continue;
    }
    if (
      !callerIsMaster &&
      (low === 'master_pin_hash' ||
        low === 'master_password_hash' ||
        low === 'server_local_url' ||
        low === 'server_external_url')
    ) {
      continue;
    }
    clean[key] = val;
  }
  clean.master_pin_configured = rawSettings?.master_pin_hash ? 'true' : 'false';
  clean.master_password_configured = rawSettings?.master_password_hash ? 'true' : 'false';
  return clean;
}

function readSystemSettingsDirect(): Record<string, string> {
  try {
    const rows = db.prepare('SELECT key, value FROM SystemSetting').all() as { key: string; value: string }[];
    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    return settings;
  } catch (e) {
    console.error('[API /bootstrap] Errore lettura SystemSetting:', e);
    return {};
  }
}

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req, 'GET, OPTIONS');
  try {
    const campaignId = req.nextUrl.searchParams.get('campaignId') || undefined;
    const lite = req.nextUrl.searchParams.get('lite') === '1';
    const deviceId =
      req.nextUrl.searchParams.get('deviceId') ||
      req.headers.get('x-device-id') ||
      undefined;
    const raw = await loadBootstrapData(campaignId, deviceId);
    const dbSettings = sanitizeDbSettingsForBootstrap(readSystemSettingsDirect(), Boolean(raw.callerIsMaster));

    const compendia = lite
      ? null
      : getResolvedCompendia({
          createdItems: raw.magicItems,
          createdMonsters: raw.monsters,
          customSpells: raw.customSpells || [],
          customSkills: raw.customSkills || [],
        });

    const activeCampaign: CampaignWithRelations | null = raw.activeCampaign
      ? {
          ...raw.activeCampaign,
          activeArc: raw.activeArc,
          playerCharacters: raw.playerCharacters,
          loreEntries: raw.loreEntries,
          homebrewRules: raw.homebrewRules,
        }
      : null;

    return NextResponse.json(
      {
        success: true,
        data: {
          campaigns: raw.campaigns,
          activeCampaign,
          sessions: raw.sessions ?? [],
          backpackItems: raw.backpackItems ?? [],
          possessedItems: raw.possessedItems,
          letterPresets: raw.letterPresets,
          shops: raw.shops,
          worldLocations: raw.worldLocations,
          npcs: raw.npcs,
          combats: raw.combats,
          customSpells: raw.customSpells,
          customSkills: raw.customSkills,
          dbSettings,
          ...(compendia
            ? {
                dbMagicItems: compendia.dbMagicItems,
                dbMonsters: compendia.dbMonsters,
                dbSpells: compendia.dbSpells,
                allArmor: compendia.allArmor,
                allWeapons: compendia.allWeapons,
                magicArmor: compendia.magicArmor,
                magicWeapons: compendia.magicWeapons,
                skills: compendia.skills,
              }
            : { compendiaOmitted: true }),
        },
        error: null,
      },
      { headers }
    );
  } catch (err: any) {
    console.error('[API /bootstrap] Errore caricamento iniziale:', err);
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: err?.message || 'Errore durante il caricamento iniziale della campagna.',
      },
      { status: 500, headers }
    );
  }
}
