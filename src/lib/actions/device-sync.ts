'use server';

import { randomUUID } from 'crypto';
import db, { getAppSetting, setAppSetting } from '@/lib/db';
import { actionResponse, safeJsonParse } from '@/lib/utils';
import { logAiError } from '@/lib/ai-logger';

function getTableCols(tableName: string): string[] {
  try {
    const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as { name: string }[];
    return cols.map((c) => c.name.toLowerCase());
  } catch {
    return [];
  }
}

export async function setAppSettingAction(key: string, value: string) {
  try {
    setAppSetting(key, value);
    return actionResponse({ success: true });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function getAppSettingAction(key: string, defaultValue: string = '') {
  try {
    return actionResponse(getAppSetting(key, defaultValue));
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function getSystemSettings(): Promise<Record<string, string>> {
  try {
    const rows = db.prepare('SELECT key, value FROM SystemSetting').all() as { key: string; value: string }[];
    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    return settings;
  } catch (e) {
    console.error('Errore nel recupero dei SystemSetting:', e);
    return {};
  }
}

export async function saveSystemSetting(key: string, value: string) {
  try {
    db.prepare(
      'INSERT INTO SystemSetting (key, value, updatedAt) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = CURRENT_TIMESTAMP'
    ).run(key, value);
    return actionResponse({ success: true });
  } catch (e: any) {
    console.error(`Errore nel salvataggio di SystemSetting ${key}:`, e);
    return actionResponse(null, e.message);
  }
}

export async function getSystemSettingAction(key: string) {
  try {
    const row = db.prepare('SELECT value FROM SystemSetting WHERE key = ?').get(key) as { value: string } | undefined;
    if (!row || !row.value) return actionResponse(null);
    return actionResponse(safeJsonParse(row.value, row.value));
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function saveSystemSettingAction(key: string, value: any) {
  try {
    const strVal = JSON.stringify(value);
    db.prepare(`
      INSERT INTO SystemSetting (key, value, updatedAt)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = CURRENT_TIMESTAMP
    `).run(key, strVal);
    return actionResponse({ success: true });
  } catch (e: any) {
    logAiError('system', e, 'system', { action: 'saveSystemSettingAction', details: `Key: ${key}` });
    return actionResponse(null, e.message);
  }
}

export async function registerDeviceAction(
  id: string,
  name: string,
  campaignId?: string,
  clientIp?: string,
  clientNetwork?: string,
  mode?: 'master' | 'player',
  characterName?: string,
  assignedPcId?: string
) {
  try {
    let ip = clientIp || '';
    let ua = '';
    try {
      const { headers } = await import('next/headers');
      const headerList = await headers();
      const forwarded = headerList.get('x-forwarded-for');
      if (forwarded) {
        ip = forwarded.split(',')[0].trim();
      } else {
        ip = headerList.get('x-real-ip') || clientIp || '';
      }
      ua = headerList.get('user-agent') || '';
    } catch {
      // Fallback se headers() non è disponibile in determinati contesti di caricamento
    }

    let validCampaignId = campaignId || null;
    if (validCampaignId) {
      const camp = db.prepare('SELECT id FROM Campaign WHERE id = ?').get(validCampaignId);
      if (!camp) {
        validCampaignId = null;
      }
    }

    const cleanCharName = typeof characterName === 'string' ? characterName.trim() : '';
    const cleanAssignedPcId = typeof assignedPcId === 'string' ? assignedPcId.trim() : '';

    const existing = db.prepare('SELECT * FROM Device WHERE id = ?').get(id) as any;
    const now = new Date().toISOString();
    if (existing) {
      const lastActiveMs = existing.last_active ? Date.parse(existing.last_active) : 0;
      const nowMs = Date.parse(now);
      const isFresh = Number.isFinite(lastActiveMs) && nowMs - lastActiveMs < 20000;
      const nextCampaignId = validCampaignId ?? existing.campaignId ?? null;
      const nextIp = ip || existing.ip_address || null;
      const nextNetwork = clientNetwork || existing.network_name || null;
      const nextUa = ua || existing.userAgent || null;
      const nextMode = mode ?? existing.mode ?? null;
      const nextCharName = cleanCharName || existing.character_name || null;
      const nextAssignedPcId = cleanAssignedPcId || existing.assigned_pc_id || null;

      const hasChanges =
        existing.name !== name ||
        (existing.campaignId ?? null) !== nextCampaignId ||
        (existing.ip_address ?? null) !== nextIp ||
        (existing.network_name ?? null) !== nextNetwork ||
        (existing.userAgent ?? null) !== nextUa ||
        (existing.mode ?? null) !== nextMode ||
        (existing.character_name ?? null) !== nextCharName ||
        (existing.assigned_pc_id ?? null) !== nextAssignedPcId;

      if (!isFresh || hasChanges) {
        db.prepare(`
          UPDATE Device
          SET name = ?, last_active = ?, campaignId = COALESCE(?, campaignId),
              ip_address = COALESCE(NULLIF(?, ''), ip_address),
              network_name = COALESCE(NULLIF(?, ''), network_name),
              userAgent = COALESCE(NULLIF(?, ''), userAgent),
              mode = COALESCE(?, mode),
              character_name = COALESCE(NULLIF(?, ''), character_name),
              assigned_pc_id = COALESCE(NULLIF(?, ''), assigned_pc_id)
          WHERE id = ?
        `).run(
          name,
          now,
          validCampaignId,
          ip || null,
          clientNetwork || null,
          ua || null,
          mode || null,
          cleanCharName || null,
          cleanAssignedPcId || null,
          id
        );
      }
    } else {
      db.prepare(`
        INSERT INTO Device (id, name, mode, blocked_views, blocked_npcs, blocked_locations, is_blocked, last_active, campaignId, ip_address, network_name, userAgent, use_custom_views, character_name, assigned_pc_id)
        VALUES (?, ?, COALESCE(?, 'player'), '[]', '[]', '[]', 0, ?, ?, ?, ?, ?, 0, ?, ?)
      `).run(
        id,
        name,
        mode || null,
        now,
        validCampaignId,
        ip || null,
        clientNetwork || null,
        ua || null,
        cleanCharName || null,
        cleanAssignedPcId || null
      );
    }

    let device = db.prepare('SELECT * FROM Device WHERE id = ?').get(id) as any;
    let targetCampId = validCampaignId || null;
    if (!targetCampId && device?.campaignId) {
      const devCamp = db
        .prepare("SELECT id FROM Campaign WHERE id = ? AND id != 'system'")
        .get(device.campaignId) as { id: string } | undefined;
      if (devCamp?.id) {
        targetCampId = devCamp.id;
      }
    }
    if (!targetCampId) {
      const latestCamp = db
        .prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1")
        .get() as { id: string } | undefined;
      if (latestCamp?.id) {
        targetCampId = latestCamp.id;
      }
    }
    if (targetCampId && device && device.campaignId !== targetCampId) {
      try {
        db.prepare('UPDATE Device SET campaignId = ? WHERE id = ?').run(targetCampId, id);
        device = db.prepare('SELECT * FROM Device WHERE id = ?').get(id) as any;
      } catch {}
    }

    if (device && device.mode !== 'master' && targetCampId && !device.assigned_pc_id) {
      try {
        let matchedPc = db
          .prepare('SELECT id, name FROM PlayerCharacter WHERE campaignId = ? AND ownerDeviceId = ? LIMIT 1')
          .get(targetCampId, id) as { id: string; name: string } | undefined;
        if (!matchedPc && device.character_name) {
          const lowerTarget = String(device.character_name).trim().toLowerCase();
          const pcs = db
            .prepare('SELECT id, name, ownerDeviceId FROM PlayerCharacter WHERE campaignId = ?')
            .all(targetCampId) as any[];
          matchedPc = pcs.find(
            (p) => (!p.ownerDeviceId || p.ownerDeviceId === id) && String(p.name || '').trim().toLowerCase() === lowerTarget
          );
        }
        if (matchedPc?.id) {
          db.prepare('UPDATE Device SET assigned_pc_id = ? WHERE id = ?').run(matchedPc.id, id);
          device = db.prepare('SELECT * FROM Device WHERE id = ?').get(id) as any;
        }
      } catch {}
    }

    const systemSettings = await getSystemSettings();

    let effectiveBlockedViews: string[] = [];
    if (device.mode === 'master') {
      effectiveBlockedViews = [];
    } else if (Boolean(device.use_custom_views)) {
      try {
        effectiveBlockedViews = JSON.parse(device.blocked_views || '[]');
      } catch {
        effectiveBlockedViews = [];
      }
    } else {
      try {
        const globalViews = systemSettings.blocked_views;
        if (globalViews) {
          effectiveBlockedViews = JSON.parse(globalViews);
        } else {
          effectiveBlockedViews = [
            'storia',
            'quest-creator',
            'party-xp',
            'combattimenti',
            'anagrafe',
            'tesori',
            'manuale-importa',
            'bestiario',
            'impostazioni',
            'sistema',
          ];
        }
      } catch {
        effectiveBlockedViews = [];
      }
    }

    let latestPcStamp = `${targetCampId || 'none'}|0|`;
    if (targetCampId) {
      try {
        const pcStats = db
          .prepare("SELECT COUNT(*) as cnt, MAX(COALESCE(updatedAt, createdAt, '')) as maxTs FROM PlayerCharacter WHERE campaignId = ?")
          .get(targetCampId) as { cnt: number; maxTs: string } | undefined;
        latestPcStamp = `${targetCampId}|${pcStats?.cnt || 0}|${pcStats?.maxTs || ''}`;
      } catch {}
    }

    const commsPermissions = {
      allowPlayerToMaster: systemSettings.comms_allow_player_to_master !== 'false',
      allowPlayerToPlayer: systemSettings.comms_allow_player_to_player === 'true',
    };

    let tableRoster: Array<{
      deviceId: string;
      deviceName: string;
      characterName?: string | null;
      assignedPcId?: string | null;
      isOnline?: boolean;
    }> = [];
    if (device?.mode === 'master' || commsPermissions.allowPlayerToPlayer) {
      try {
        const rosterRows = db
          .prepare(`
            SELECT id, name, character_name, assigned_pc_id, last_active
            FROM Device
            WHERE COALESCE(is_blocked, 0) = 0
              AND COALESCE(mode, 'player') != 'master'
              AND (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
            ORDER BY last_active DESC
          `)
          .all(targetCampId || '', targetCampId || '') as any[];
        const nowMs = Date.now();
        tableRoster = rosterRows.map((r) => {
          const lastMs = r.last_active ? new Date(r.last_active).getTime() : 0;
          return {
            deviceId: r.id,
            deviceName: r.name || 'Giocatore',
            characterName: r.character_name || null,
            assignedPcId: r.assigned_pc_id || null,
            isOnline: Number.isFinite(lastMs) && nowMs - lastMs < 90000,
          };
        });
      } catch {}
    }

    let whispers: any[] = [];
    try {
      if (device?.mode === 'master') {
        whispers = db
          .prepare(`
            SELECT * FROM PlayerMessage
            WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
              AND (
                senderRole = 'master'
                OR senderRole IS NULL
                OR targetDeviceId = 'MASTER'
                OR targetDeviceId = 'ALL'
                OR senderDeviceId = ?
                OR targetDeviceId = ?
              )
            ORDER BY createdAt DESC
            LIMIT 150
          `)
          .all(targetCampId || '', targetCampId || '', id, id) as any[];
      } else {
        whispers = db
          .prepare(`
            SELECT * FROM PlayerMessage
            WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
              AND (
                targetDeviceId = ?
                OR targetDeviceId IS NULL
                OR targetDeviceId = 'ALL'
                OR senderDeviceId = ?
              )
            ORDER BY createdAt DESC
            LIMIT 100
          `)
          .all(targetCampId || '', targetCampId || '', id, id) as any[];
      }
    } catch {}

    return actionResponse({
      device,
      systemSettings,
      effective_blocked_views: effectiveBlockedViews,
      latest_pc_stamp: latestPcStamp,
      whispers,
      commsPermissions,
      tableRoster,
    });
  } catch (e: any) {
    console.error('Errore in registerDeviceAction:', e);
    return actionResponse(null, e.message);
  }
}

export async function getDevicesAction() {
  try {
    const devices = db.prepare('SELECT * FROM Device ORDER BY last_active DESC').all();
    return actionResponse(devices);
  } catch (e: any) {
    console.error('Errore in getDevicesAction:', e);
    return actionResponse(null, e.message);
  }
}

export async function updateDeviceConfigAction(
  deviceId: string,
  data: {
    name?: string;
    mode?: 'master' | 'player';
    blocked_views?: string[] | string;
    blocked_npcs?: string[] | string;
    blocked_locations?: string[] | string;
    use_custom_views?: number | boolean;
    is_blocked?: number | boolean;
    character_name?: string | null;
    assigned_pc_id?: string | null;
    campaignId?: string | null;
  }
) {
  try {
    const cols = getTableCols('Device');
    const now = new Date().toISOString();
    const setClauses: string[] = [];
    const params: any[] = [];

    if (data.name !== undefined && cols.includes('name')) {
      setClauses.push('name = ?');
      params.push(data.name);
    }
    if (data.mode !== undefined && cols.includes('mode')) {
      setClauses.push('mode = ?');
      params.push(data.mode);
    }
    if (data.blocked_views !== undefined && cols.includes('blocked_views')) {
      setClauses.push('blocked_views = ?');
      params.push(typeof data.blocked_views === 'string' ? data.blocked_views : JSON.stringify(data.blocked_views));
    }
    if (data.blocked_npcs !== undefined && cols.includes('blocked_npcs')) {
      setClauses.push('blocked_npcs = ?');
      params.push(typeof data.blocked_npcs === 'string' ? data.blocked_npcs : JSON.stringify(data.blocked_npcs));
    }
    if (data.blocked_locations !== undefined && cols.includes('blocked_locations')) {
      setClauses.push('blocked_locations = ?');
      params.push(
        typeof data.blocked_locations === 'string' ? data.blocked_locations : JSON.stringify(data.blocked_locations)
      );
    }
    if (data.use_custom_views !== undefined && cols.includes('use_custom_views')) {
      setClauses.push('use_custom_views = ?');
      params.push(data.use_custom_views ? 1 : 0);
    }
    if (data.is_blocked !== undefined && cols.includes('is_blocked')) {
      setClauses.push('is_blocked = ?');
      params.push(data.is_blocked ? 1 : 0);
    }
    if (data.character_name !== undefined && cols.includes('character_name')) {
      setClauses.push('character_name = ?');
      params.push(data.character_name);
    }
    if (data.assigned_pc_id !== undefined && cols.includes('assigned_pc_id')) {
      setClauses.push('assigned_pc_id = ?');
      params.push(data.assigned_pc_id);
    }
    if (data.campaignId !== undefined && cols.includes('campaignid')) {
      setClauses.push('campaignId = ?');
      params.push(data.campaignId);
    }

    if (setClauses.length === 0) return actionResponse(true, { deviceId });
    if (cols.includes('updatedat')) {
      setClauses.push('updatedAt = ?');
      params.push(now);
    }
    params.push(deviceId);

    db.prepare(`UPDATE Device SET ${setClauses.join(', ')} WHERE id = ?`).run(...params);

    if (data.assigned_pc_id) {
      try {
        db.prepare('UPDATE PlayerCharacter SET ownerDeviceId = ? WHERE id = ?').run(deviceId, data.assigned_pc_id);
      } catch {}
    }

    return actionResponse(true, { deviceId });
  } catch (e: any) {
    return actionResponse(false, null, e?.message || 'Errore aggiornamento configurazione dispositivo');
  }
}

export async function sendWhisperAction(params: {
  id?: string;
  campaignId?: string | null;
  targetDeviceId?: string | null;
  targetDeviceIds?: string[];
  targetPcName?: string | null;
  senderDeviceId?: string | null;
  senderRole?: 'master' | 'player';
  senderName?: string;
  content: string;
}) {
  try {
    const cleanContent = (params?.content || '').trim();
    if (!cleanContent) {
      return actionResponse(null, 'Il messaggio del sussurro non può essere vuoto.');
    }
    const now = new Date().toISOString();
    const senderRole: 'master' | 'player' = params.senderRole === 'player' ? 'player' : 'master';
    const senderDeviceId = params.senderDeviceId || null;
    const campaignId = params.campaignId || null;
    let sender = (params.senderName || (senderRole === 'master' ? 'Dungeon Master' : 'Giocatore')).trim();

    if (senderRole === 'player') {
      if (!senderDeviceId) {
        return actionResponse(null, 'Identificativo dispositivo mittente mancante.');
      }
      const senderDev = db
        .prepare('SELECT is_blocked, name, character_name FROM Device WHERE id = ?')
        .get(senderDeviceId) as any;
      if (senderDev?.is_blocked) {
        return actionResponse(null, 'Il tuo dispositivo è attualmente isolato dal Master.');
      }
      if (!params.senderName && senderDev) {
        sender = (senderDev.character_name || senderDev.name || 'Giocatore').trim();
      }

      const sys = await getSystemSettings();
      const allowP2M = sys.comms_allow_player_to_master !== 'false';
      const allowP2P = sys.comms_allow_player_to_player === 'true';

      const targetId = (params.targetDeviceId || '').trim();
      if (!targetId || targetId === 'ALL') {
        return actionResponse(null, 'I giocatori non possono inviare annunci a tutto il tavolo.');
      }
      if (targetId === 'MASTER') {
        if (!allowP2M) {
          return actionResponse(null, 'Il Dungeon Master ha disabilitato i messaggi dai giocatori.');
        }
      } else {
        if (!allowP2P) {
          return actionResponse(null, 'Il Dungeon Master ha disabilitato i messaggi tra giocatori.');
        }
        if (targetId === senderDeviceId) {
          return actionResponse(null, 'Non puoi inviare un messaggio a te stesso.');
        }
      }
    }

    const targets: Array<{ deviceId: string | null; pcName: string | null }> =
      senderRole === 'master' && Array.isArray(params.targetDeviceIds) && params.targetDeviceIds.length > 0
        ? params.targetDeviceIds.map((did) => {
            const dev = db.prepare('SELECT character_name, name FROM Device WHERE id = ?').get(did) as any;
            return { deviceId: did, pcName: dev?.character_name || dev?.name || params.targetPcName || null };
          })
        : (() => {
            const resolvedId = params.targetDeviceId || 'ALL';
            let pcName = params.targetPcName || null;
            if (!pcName) {
              if (resolvedId === 'MASTER') {
                pcName = 'Dungeon Master';
              } else if (resolvedId !== 'ALL') {
                const dev = db.prepare('SELECT character_name, name FROM Device WHERE id = ?').get(resolvedId) as any;
                pcName = dev?.character_name || dev?.name || null;
              }
            }
            return [{ deviceId: resolvedId, pcName }];
          })();

    const inserted: any[] = [];
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO PlayerMessage (id, campaignId, targetDeviceId, targetPcName, senderDeviceId, senderRole, senderName, content, isRead, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);

    for (const t of targets) {
      const msgId = targets.length === 1 && params.id ? params.id : randomUUID();
      stmt.run(msgId, campaignId, t.deviceId, t.pcName, senderDeviceId, senderRole, sender, cleanContent, now);
      inserted.push({
        id: msgId,
        campaignId,
        targetDeviceId: t.deviceId,
        targetPcName: t.pcName,
        senderDeviceId,
        senderRole,
        senderName: sender,
        content: cleanContent,
        isRead: false,
        createdAt: now,
      });
    }

    return actionResponse(inserted.length === 1 ? inserted[0] : inserted);
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore invio sussurro.');
  }
}

export async function getWhispersAction(deviceId: string, campaignId?: string, role?: 'master' | 'player') {
  try {
    let effectiveRole = role;
    if (!effectiveRole && deviceId) {
      const dev = db.prepare('SELECT mode FROM Device WHERE id = ?').get(deviceId) as { mode?: string } | undefined;
      if (dev?.mode === 'master') effectiveRole = 'master';
    }
    const camp = campaignId || '';
    const rows =
      effectiveRole === 'master'
        ? (db
            .prepare(`
              SELECT * FROM PlayerMessage
              WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
                AND (
                  senderRole = 'master'
                  OR senderRole IS NULL
                  OR targetDeviceId = 'MASTER'
                  OR targetDeviceId = 'ALL'
                  OR senderDeviceId = ?
                  OR targetDeviceId = ?
                )
              ORDER BY createdAt DESC
              LIMIT 200
            `)
            .all(camp, camp, deviceId, deviceId) as any[])
        : (db
            .prepare(`
              SELECT * FROM PlayerMessage
              WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
                AND (
                  targetDeviceId = ?
                  OR targetDeviceId IS NULL
                  OR targetDeviceId = 'ALL'
                  OR senderDeviceId = ?
                )
              ORDER BY createdAt DESC
              LIMIT 100
            `)
            .all(camp, camp, deviceId, deviceId) as any[]);
    return actionResponse(rows);
  } catch (e: any) {
    return actionResponse([], e?.message);
  }
}

export async function markWhispersReadAction(deviceId: string, messageIds?: string[], peerDeviceId?: string) {
  try {
    if (Array.isArray(messageIds) && messageIds.length > 0) {
      const placeholders = messageIds.map(() => '?').join(',');
      db.prepare(
        `UPDATE PlayerMessage SET isRead = 1 WHERE id IN (${placeholders}) AND (targetDeviceId = ? OR targetDeviceId = 'MASTER')`
      ).run(...messageIds, deviceId);
    } else if (peerDeviceId) {
      db.prepare(`UPDATE PlayerMessage SET isRead = 1 WHERE targetDeviceId = 'MASTER' AND senderDeviceId = ?`).run(
        peerDeviceId
      );
    } else {
      db.prepare(`UPDATE PlayerMessage SET isRead = 1 WHERE targetDeviceId = ?`).run(deviceId);
    }
    return actionResponse({ success: true });
  } catch (e: any) {
    return actionResponse(null, e?.message);
  }
}

export async function setDeviceRoleAction(deviceId: string, role: 'master' | 'player' | 'isola') {
  try {
    const now = new Date().toISOString();
    if (role === 'master') {
      db.prepare("UPDATE Device SET mode = 'master', is_blocked = 0, last_active = ? WHERE id = ?").run(now, deviceId);
    } else if (role === 'player') {
      db.prepare("UPDATE Device SET mode = 'player', is_blocked = 0, last_active = ? WHERE id = ?").run(now, deviceId);
    } else if (role === 'isola') {
      db.prepare('UPDATE Device SET is_blocked = 1, last_active = ? WHERE id = ?').run(now, deviceId);
    }
    return actionResponse({ success: true });
  } catch (e: any) {
    console.error('Errore in setDeviceRoleAction:', e);
    return actionResponse(null, e.message);
  }
}

export async function unlockDeviceToMasterAction(deviceId: string, secret?: string) {
  try {
    const pinRow = db.prepare("SELECT value FROM SystemSetting WHERE key = 'master_pin_hash'").get() as
      | { value: string }
      | undefined;
    const pwdRow = db.prepare("SELECT value FROM SystemSetting WHERE key = 'master_password_hash'").get() as
      | { value: string }
      | undefined;

    if (secret) {
      const normalized = secret.trim();
      let h1 = 0x811c9dc5;
      for (let i = 0; i < normalized.length; i++) {
        h1 ^= normalized.charCodeAt(i);
        h1 += (h1 << 1) + (h1 << 4) + (h1 << 7) + (h1 << 8) + (h1 << 24);
      }
      const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
      let h2 = 0x55555555;
      for (let i = normalized.length - 1; i >= 0; i--) {
        h2 ^= normalized.charCodeAt(i) * 37;
        h2 = (h2 << 5) - h2;
      }
      const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
      const computedHash = `sigil_${part1}_${part2}`;

      const isPinValid = Boolean(pinRow?.value && computedHash === pinRow.value);
      const isPwdValid = Boolean(pwdRow?.value && computedHash === pwdRow.value);

      if ((pinRow?.value || pwdRow?.value) && !isPinValid && !isPwdValid) {
        return actionResponse(null, 'PIN o Password errati. Accesso negato.');
      }
    }

    const now = new Date().toISOString();
    const existingDev = db.prepare('SELECT id FROM Device WHERE id = ?').get(deviceId) as { id: string } | undefined;
    if (existingDev) {
      db.prepare("UPDATE Device SET mode = 'master', is_blocked = 0, last_active = ? WHERE id = ?").run(now, deviceId);
    } else {
      const latestCamp = db
        .prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1")
        .get() as { id: string } | undefined;
      db.prepare(`
        INSERT INTO Device (id, name, mode, blocked_views, blocked_npcs, blocked_locations, is_blocked, last_active, campaignId, use_custom_views)
        VALUES (?, 'Master', 'master', '[]', '[]', '[]', 0, ?, ?, 0)
      `).run(deviceId, now, latestCamp?.id || null);
    }
    return actionResponse({ success: true });
  } catch (e: any) {
    console.error('Errore in unlockDeviceToMasterAction:', e);
    return actionResponse(null, e.message);
  }
}

export async function deleteDeviceAction(deviceId: string) {
  try {
    db.prepare('DELETE FROM Device WHERE id = ?').run(deviceId);
    return actionResponse({ success: true });
  } catch (e: any) {
    console.error('Errore in deleteDeviceAction:', e);
    return actionResponse(null, e.message);
  }
}
