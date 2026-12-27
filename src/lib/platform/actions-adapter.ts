'use client';

import { safeApiFetch } from './data-bridge';
import { isStandaloneMobileRuntime } from './runtime';

export const BOOTSTRAP_RELOAD_EVENT = 'dnd-bootstrap-reload';

export function triggerBootstrapReload(options?: { full?: boolean }) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BOOTSTRAP_RELOAD_EVENT, { detail: options }));
}

async function runMobileAction(payload: Record<string, any>) {
  const clientActions = await import('./client-actions');
  switch (payload.action) {
    // Campaigns
    case 'createCampaign':
      return clientActions.createCampaign(payload.data);
    case 'updateCampaignInfo':
      return clientActions.updateCampaignInfo(payload.campaignId, payload.name, payload.setting);

    // Sessions
    case 'importSession':
      return clientActions.importSession(payload.notes, payload.title, payload.campaignId, payload.sessionNumber);
    case 'summarizeCampaign':
      return clientActions.summarizeCampaign(payload.campaignId);
    case 'updateSessionTitle':
      return clientActions.updateSessionTitle(payload.sessionId, payload.title);
    case 'updateSessionNumber':
      return clientActions.updateSessionNumber(payload.sessionId, payload.sessionNumber);
    case 'updateSessionNotes':
      return clientActions.updateSessionNotes(payload.sessionId, payload.notes);
    case 'deleteSession':
      return clientActions.deleteSession(payload.sessionId);
    case 'reorderSessions':
      return clientActions.reorderSessions(payload.orderedIds);
    case 'updateSessionXp':
      return clientActions.updateSessionXp(payload.sessionId, payload.xp);
    case 'toggleSessionReadStatus':
      return clientActions.toggleSessionReadStatus(payload.sessionId);
    case 'clearSessionLoot':
      return clientActions.clearSessionLoot(payload.sessionId);

    // Compendium & Characters
    case 'savePlayerCharacter':
      return clientActions.savePlayerCharacter(payload.pc);
    case 'deletePlayerCharacter':
      return clientActions.deletePlayerCharacter(payload.id);
    case 'saveSkill':
      return clientActions.saveSkill(payload.skill);
    case 'deleteSkill':
      return clientActions.deleteSkill(payload.id);
    case 'toggleItemPossession':
      return clientActions.toggleItemPossession(payload.campaignId, payload.itemName);
    case 'saveMagicItem':
      return clientActions.saveMagicItem(payload.item);
    case 'deleteMagicItem':
      return clientActions.deleteMagicItem(payload.id);
    case 'saveMonster':
      return clientActions.saveMonster(payload.monster);
    case 'deleteMonster':
      return clientActions.deleteMonster(payload.idOrName, payload.name, payload.campaignId);
    case 'saveSpell':
      return clientActions.saveSpell(payload.spell);
    case 'deleteSpell':
      return clientActions.deleteSpell(payload.id);

    default:
      return {
        success: false,
        data: null,
        error: `Azione "${payload.action || 'sconosciuta'}" non collegata al motore SQLite locale.`,
      };
  }
}

async function postPlatformAction(endpoint: string, payload: Record<string, any>) {
  if (isStandaloneMobileRuntime()) {
    return runMobileAction(payload);
  }
  const res = await safeApiFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return {
    success: res.success,
    data: res.data,
    error: res.error,
  };
}

export function hydrateBootstrapPayload<T = any>(rawData: T): T {
  if (!rawData || typeof rawData !== 'object') return rawData;
  const data = rawData as Record<string, any>;
  if (!data.activeCampaign || typeof data.activeCampaign !== 'object') {
    return rawData;
  }

  const ac = data.activeCampaign;
  const magicItems = Array.isArray(ac.magicItems)
    ? ac.magicItems
    : Array.isArray(data.dbMagicItems)
      ? data.dbMagicItems.filter((i: any) => i?.source === 'created')
      : [];
  const monsters = Array.isArray(ac.monsters)
    ? ac.monsters
    : Array.isArray(data.dbMonsters)
      ? data.dbMonsters.filter((m: any) => m?.source === 'created')
      : [];

  return {
    ...data,
    allItems: data.allItems || data.dbMagicItems || [],
    activeCampaign: {
      ...ac,
      sessions: Array.isArray(ac.sessions) ? ac.sessions : data.sessions || [],
      worldLocations: Array.isArray(ac.worldLocations) ? ac.worldLocations : data.worldLocations || [],
      npcs: Array.isArray(ac.npcs) ? ac.npcs : data.npcs || [],
      combats: Array.isArray(ac.combats) ? ac.combats : data.combats || [],
      magicItems,
      monsters,
    },
  } as T;
}

export async function fetchBootstrapData(campaignId?: string, options?: { lite?: boolean }) {
  if (isStandaloneMobileRuntime()) {
    const { fetchMobileBootstrapData } = await import('./mobile-sqlite');
    const mobileRes = await fetchMobileBootstrapData(campaignId);
    return {
      ...mobileRes,
      data: mobileRes?.data ? hydrateBootstrapPayload(mobileRes.data) : mobileRes?.data ?? null,
    };
  }
  const params = new URLSearchParams();
  if (campaignId) params.set('campaignId', campaignId);
  if (options?.lite) params.set('lite', '1');
  if (typeof localStorage !== 'undefined') {
    const devId = localStorage.getItem('dnd_device_id');
    if (devId) params.set('deviceId', devId);
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await safeApiFetch(`/api/bootstrap${qs}`, { method: 'GET', timeoutMs: 35000 });
  return {
    success: res.success,
    data: res.data
      ? res.data.compendiaOmitted
        ? res.data
        : hydrateBootstrapPayload(res.data)
      : null,
    error: res.error,
  };
}

// --- Campaigns ---
export async function createCampaignAdapter(data: { name: string; setting: string; description?: string | null }) {
  return postPlatformAction('/api/campaigns', { action: 'createCampaign', data });
}

export async function updateCampaignInfoAdapter(campaignId: string, name: string, setting: string) {
  return postPlatformAction('/api/campaigns', { action: 'updateCampaignInfo', campaignId, name, setting });
}

// --- Sessions ---
export async function importSessionAdapter(notes: string, title: string, campaignId: string, sessionNumber: number) {
  return postPlatformAction('/api/sessions', { action: 'importSession', notes, title, campaignId, sessionNumber });
}

export async function summarizeCampaignAdapter(campaignId: string) {
  return postPlatformAction('/api/sessions', { action: 'summarizeCampaign', campaignId });
}

export async function updateSessionTitleAdapter(sessionId: string, title: string) {
  return postPlatformAction('/api/sessions', { action: 'updateSessionTitle', sessionId, title });
}

export async function updateSessionNumberAdapter(sessionId: string, sessionNumber: number) {
  return postPlatformAction('/api/sessions', { action: 'updateSessionNumber', sessionId, sessionNumber });
}

export async function updateSessionNotesAdapter(sessionId: string, notes: string) {
  return postPlatformAction('/api/sessions', { action: 'updateSessionNotes', sessionId, notes });
}

export async function deleteSessionAdapter(sessionId: string) {
  return postPlatformAction('/api/sessions', { action: 'deleteSession', sessionId });
}

export async function reorderSessionsAdapter(orderedIds: string[]) {
  return postPlatformAction('/api/sessions', { action: 'reorderSessions', orderedIds });
}

export async function updateSessionXpAdapter(sessionId: string, xp: number) {
  return postPlatformAction('/api/sessions', { action: 'updateSessionXp', sessionId, xp });
}

export async function toggleSessionReadStatusAdapter(sessionId: string) {
  return postPlatformAction('/api/sessions', { action: 'toggleSessionReadStatus', sessionId });
}

export async function clearSessionLootAdapter(sessionId: string) {
  return postPlatformAction('/api/sessions', { action: 'clearSessionLoot', sessionId });
}

// --- Compendium & Characters ---
export async function savePlayerCharacterAdapter(pc: any) {
  return postPlatformAction('/api/compendium', { action: 'savePlayerCharacter', pc });
}

export async function deletePlayerCharacterAdapter(id: string) {
  return postPlatformAction('/api/compendium', { action: 'deletePlayerCharacter', id });
}

function notifyCompendiumUpdated<T extends { success?: boolean }>(res: T, full = true): T {
  if (typeof window !== 'undefined' && res?.success) {
    window.dispatchEvent(new CustomEvent('dnd-data-updated', full ? { detail: { full: true } } : undefined));
  }
  return res;
}

export async function saveSkillAdapter(skill: any) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'saveSkill', skill }));
}

export async function deleteSkillAdapter(id: string) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'deleteSkill', id }));
}

export async function toggleItemPossessionAdapter(campaignId: string, itemName: string) {
  return notifyCompendiumUpdated(
    await postPlatformAction('/api/compendium', { action: 'toggleItemPossession', campaignId, itemName }),
    false
  );
}

export async function saveMagicItemAdapter(item: any) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'saveMagicItem', item }));
}

export async function deleteMagicItemAdapter(id: string) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'deleteMagicItem', id }));
}

export async function saveMonsterAdapter(monster: any) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'saveMonster', monster }));
}

export async function deleteMonsterAdapter(idOrName: string, name?: string, campaignId?: string) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'deleteMonster', idOrName, name, campaignId }));
}

export async function saveSpellAdapter(spell: any) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'saveSpell', spell }));
}

export async function deleteSpellAdapter(id: string) {
  return notifyCompendiumUpdated(await postPlatformAction('/api/compendium', { action: 'deleteSpell', id }));
}
