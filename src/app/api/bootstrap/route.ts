import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getSystemSettings } from '@/lib/actions/system';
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

async function loadBootstrapData(activeCampaignId?: string, deviceId?: string) {
  let attempts = 0;
  while (attempts < 3) {
    attempts++;
    try {
      const allCampaigns = db.prepare('SELECT * FROM Campaign ORDER BY updatedAt DESC').all() as Campaign[];
      let campaigns = allCampaigns.filter((c) => c.id !== 'system');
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

      let activeCampaignData: Campaign | undefined;
      if (activeCampaignId) {
        activeCampaignData = campaigns.find((c) => c.id === activeCampaignId);
      }
      if (!activeCampaignData && campaigns.length > 0) {
        activeCampaignData = campaigns[0];
      }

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
            .prepare("SELECT * FROM MagicItem WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL ORDER BY CASE WHEN campaignId IS NULL OR campaignId = 'system' THEN 0 ELSE 1 END ASC, updatedAt ASC")
            .all(activeCampaignData.id) as MagicItem[])
        : [];
      const monsters = activeCampaignData
        ? (db
            .prepare("SELECT * FROM Monster WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL ORDER BY CASE WHEN campaignId IS NULL OR campaignId = 'system' THEN 0 ELSE 1 END ASC, updatedAt ASC")
            .all(activeCampaignData.id) as Monster[])
        : [];
      let playerCharacters = activeCampaignData
        ? (db
            .prepare('SELECT * FROM PlayerCharacter WHERE campaignId = ? ORDER BY name ASC')
            .all(activeCampaignData.id) as PlayerCharacter[])
        : [];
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
              `SELECT * FROM CharacterBackpackItem WHERE campaignId = ? AND characterId IN (${placeholders}) ORDER BY createdAt DESC`
            )
            .all(activeCampaignData.id, ...visibleIds) as CharacterBackpackItem[];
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
      const npcs = activeCampaignData
        ? (db.prepare('SELECT * FROM Npc WHERE campaignId = ? ORDER BY updatedAt DESC').all(activeCampaignData.id) as Npc[])
        : [];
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

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req, 'GET, OPTIONS');
  try {
    const campaignId = req.nextUrl.searchParams.get('campaignId') || undefined;
    const deviceId =
      req.nextUrl.searchParams.get('deviceId') ||
      req.headers.get('x-device-id') ||
      undefined;
    const raw = await loadBootstrapData(campaignId, deviceId);
    const dbSettings = sanitizeDbSettingsForBootstrap(await getSystemSettings(), Boolean(raw.callerIsMaster));

    const compendia = getResolvedCompendia({
      createdItems: raw.magicItems,
      createdMonsters: raw.monsters,
      customSpells: raw.customSpells || [],
      customSkills: raw.customSkills || [],
    });

    const activeCampaign: CampaignWithRelations | null = raw.activeCampaign
      ? {
          ...raw.activeCampaign,
          activeArc: raw.activeArc,
          sessions: raw.sessions,
          magicItems: raw.magicItems,
          monsters: raw.monsters,
          playerCharacters: raw.playerCharacters,
          worldLocations: raw.worldLocations,
          npcs: raw.npcs,
          combats: raw.combats,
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
          dbMagicItems: compendia.dbMagicItems,
          dbMonsters: compendia.dbMonsters,
          dbSpells: compendia.dbSpells,
          allArmor: compendia.allArmor,
          allWeapons: compendia.allWeapons,
          magicArmor: compendia.magicArmor,
          magicWeapons: compendia.magicWeapons,
          skills: compendia.skills,
          allItems: compendia.allItems,
        },
        error: null,
      },
      { headers }
    );
  } catch (err: any) {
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
