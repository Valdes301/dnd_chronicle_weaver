import { NextRequest, NextResponse } from 'next/server';
import * as systemActions from '@/lib/actions/system';
import * as campaignActions from '@/lib/actions/campaigns';
import * as characterActions from '@/lib/actions/characters';
import * as compendiumActions from '@/lib/actions/compendium';
import * as worldActions from '@/lib/actions/world';
import * as importerActions from '@/lib/actions/importer';
import * as resetActions from '@/lib/actions/system-reset';
import * as assetActions from '@/lib/actions/assets';
import { parsePdfAction as standaloneParsePdfAction } from '@/lib/pdf-actions';
import { buildCorsHeaders, handleCorsOptions } from '@/lib/sync/server-cors';
import { extractSyncTokenFromHeaders, verifySyncToken } from '@/lib/sync/server-sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const HOST_ONLY_ACTIONS = new Set([
  'getSyncPairingInfoAction',
  'regenerateSyncTokenAction',
  'getServerNetworkConfigAction',
  'saveServerNetworkConfigAction',
]);

function isTrustedSameOriginHostRequest(req: NextRequest): boolean {
  const origin = req.headers.get('origin')?.trim();
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').trim();
  if (!origin) return true;
  if (
    origin === 'https://localhost' ||
    origin === 'capacitor://localhost' ||
    origin === 'ionic://localhost'
  ) {
    return false;
  }
  try {
    const parsedOrigin = new URL(origin);
    if (!host) return false;
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

const ACTION_REGISTRY: Record<string, (...args: any[]) => Promise<any>> = {
  // Reset
  resetCampaignSystemAction: resetActions.resetCampaignSystemAction,
  reconstructCompendiumFromCampaignAction: resetActions.reconstructCompendiumFromCampaignAction,

  // System
  getApiUsageStats: systemActions.getApiUsageStats,
  testServiceApiKeyAction: systemActions.testServiceApiKeyAction,
  getApiKeysOverviewAction: systemActions.getApiKeysOverviewAction,
  saveServiceApiKeyAction: systemActions.saveServiceApiKeyAction,
  deleteServiceApiKeyAction: systemActions.deleteServiceApiKeyAction,
  restoreEnvApiKeyAction: systemActions.restoreEnvApiKeyAction,
  clearApiUsageErrorsAction: systemActions.clearApiUsageErrorsAction,
  getSectionAiModelsConfigAction: systemActions.getSectionAiModelsConfigAction,
  saveSectionAiModelsConfigAction: systemActions.saveSectionAiModelsConfigAction,
  getAiModelConfigAction: systemActions.getAiModelConfigAction,
  saveAiModelConfigAction: systemActions.saveAiModelConfigAction,
  setAppSettingAction: systemActions.setAppSettingAction,
  getAppSettingAction: systemActions.getAppSettingAction,
  addCustomAiModelAction: systemActions.addCustomAiModelAction,
  deleteAiModelAction: systemActions.deleteAiModelAction,
  resetAiModelsListAction: systemActions.resetAiModelsListAction,
  testAiModelAction: systemActions.testAiModelAction,
  getAllSystemPrompts: systemActions.getAllSystemPrompts,
  updateSystemPrompt: systemActions.updateSystemPrompt,
  resetSystemPrompt: systemActions.resetSystemPrompt,
  formatAllSavedTextsAction: systemActions.formatAllSavedTextsAction,
  getSystemSettings: systemActions.getSystemSettings,
  saveSystemSetting: systemActions.saveSystemSetting,
  getSystemSettingAction: systemActions.getSystemSettingAction,
  saveSystemSettingAction: systemActions.saveSystemSettingAction,
  getChatMessagesAction: systemActions.getChatMessagesAction,
  saveChatMessageAction: systemActions.saveChatMessageAction,
  askOracoloAi: systemActions.askOracoloAi,
  registerDeviceAction: systemActions.registerDeviceAction,
  getDevicesAction: systemActions.getDevicesAction,
  updateDeviceConfigAction: systemActions.updateDeviceConfigAction,
  setDeviceRoleAction: systemActions.setDeviceRoleAction,
  unlockDeviceToMasterAction: systemActions.unlockDeviceToMasterAction,
  deleteDeviceAction: systemActions.deleteDeviceAction,
  sendWhisperAction: systemActions.sendWhisperAction,
  getWhispersAction: systemActions.getWhispersAction,
  markWhispersReadAction: systemActions.markWhispersReadAction,
  runVacuumAction: systemActions.runVacuumAction,
  getAiLogsAction: systemActions.getAiLogsAction,
  clearAiLogsAction: systemActions.clearAiLogsAction,
  consolidateAllDataToDbAction: systemActions.consolidateAllDataToDbAction,
  getBackupData: systemActions.getBackupData,
  getAssetsBackup: systemActions.getAssetsBackup,
  restoreBackupData: systemActions.restoreBackupData,
  getSystemStatus: systemActions.getSystemStatus,
  reorderModelsAction: systemActions.reorderModelsAction,
  getSyncPairingInfoAction: systemActions.getSyncPairingInfoAction,
  regenerateSyncTokenAction: systemActions.regenerateSyncTokenAction,
  getServerNetworkConfigAction: systemActions.getServerNetworkConfigAction,
  saveServerNetworkConfigAction: systemActions.saveServerNetworkConfigAction,

  // Assets
  listAssetFilesAction: assetActions.listAssetFilesAction,
  deleteAssetFileAction: assetActions.deleteAssetFileAction,
  deleteAllAssetFilesAction: assetActions.deleteAllAssetFilesAction,
  findOrphanAssetsAction: assetActions.findOrphanAssetsAction,
  cleanOrphanAssetsAction: assetActions.cleanOrphanAssetsAction,

  // Campaigns
  createCampaign: campaignActions.createCampaign,
  updateCampaignInfo: campaignActions.updateCampaignInfo,
  deleteCampaign: campaignActions.deleteCampaign,
  getStoryArcs: campaignActions.getStoryArcs,
  updateStoryArc: campaignActions.updateStoryArc,
  deleteStoryArc: campaignActions.deleteStoryArc,
  updateActiveArcInfo: campaignActions.updateActiveArcInfo,
  archiveActiveArc: campaignActions.archiveActiveArc,
  getArchiveSessions: campaignActions.getArchiveSessions,
  confirmSession: campaignActions.confirmSession,
  createSession: campaignActions.createSession,
  importSession: campaignActions.importSession,
  generateNextSession: campaignActions.generateNextSession,
  updateSessionMetadata: campaignActions.updateSessionMetadata,
  updateSessionTitle: campaignActions.updateSessionTitle,
  updateSessionNumber: campaignActions.updateSessionNumber,
  updateSessionNotes: campaignActions.updateSessionNotes,
  updateSessionXp: campaignActions.updateSessionXp,
  toggleSessionReadStatus: campaignActions.toggleSessionReadStatus,
  deleteSession: campaignActions.deleteSession,
  reorderSessions: campaignActions.reorderSessions,
  resyncSessionNumbers: campaignActions.resyncSessionNumbers,
  archiveSingleSession: campaignActions.archiveSingleSession,
  generateGranularQuestAction: campaignActions.generateGranularQuestAction,
  assignQuestXpToCharacters: campaignActions.assignQuestXpToCharacters,
  initializeAiSummary: campaignActions.initializeAiSummary,
  summarizeCampaign: campaignActions.summarizeCampaign,
  generateArcSummaryAction: campaignActions.generateArcSummaryAction,
  scanSessionForLoot: campaignActions.scanSessionForLoot,
  getSessionLoot: campaignActions.getSessionLoot,
  clearSessionLoot: campaignActions.clearSessionLoot,
  quickSaveRewardAction: campaignActions.quickSaveRewardAction,
  updateReward: campaignActions.updateReward,
  deleteReward: campaignActions.deleteReward,
  linkExistingQuestsToEntitiesAction: campaignActions.linkExistingQuestsToEntitiesAction,

  // Characters
  savePlayerCharacter: characterActions.savePlayerCharacter,
  deletePlayerCharacter: characterActions.deletePlayerCharacter,
  getCharacterHistory: characterActions.getCharacterHistory,
  updateCharacterEvent: characterActions.updateCharacterEvent,
  deleteCharacterEvent: characterActions.deleteCharacterEvent,
  reorderCharacterEvents: characterActions.reorderCharacterEvents,
  migrateOldCharacters: characterActions.migrateOldCharacters,
  getCharacterBackpackItems: characterActions.getCharacterBackpackItems,
  saveCharacterBackpackItem: characterActions.saveCharacterBackpackItem,
  deleteCharacterBackpackItem: characterActions.deleteCharacterBackpackItem,
  sendItemToCharacterBackpack: characterActions.sendItemToCharacterBackpack,
  applyStarterKitToCharacter: characterActions.applyStarterKitToCharacter,

  // Compendium
  saveMagicItem: compendiumActions.saveMagicItem,
  deleteMagicItem: compendiumActions.deleteMagicItem,
  saveMonster: compendiumActions.saveMonster,
  checkIfMonsterExists: compendiumActions.checkIfMonsterExists,
  checkIfItemExists: compendiumActions.checkIfItemExists,
  checkIfSpellExists: compendiumActions.checkIfSpellExists,
  checkIfSkillExists: compendiumActions.checkIfSkillExists,
  deleteMonster: compendiumActions.deleteMonster,
  saveSpell: compendiumActions.saveSpell,
  deleteSpell: compendiumActions.deleteSpell,
  saveSkill: compendiumActions.saveSkill,
  deleteSkill: compendiumActions.deleteSkill,
  bulkImportAction: compendiumActions.bulkImportAction,
  getHomebrewRules: compendiumActions.getHomebrewRules,
  saveHomebrewRule: compendiumActions.saveHomebrewRule,
  deleteHomebrewRule: compendiumActions.deleteHomebrewRule,
  toggleHomebrewRule: compendiumActions.toggleHomebrewRule,
  saveCustomMonsterAction: compendiumActions.saveCustomMonsterAction,
  saveWeapon: compendiumActions.saveWeapon,
  saveArmor: compendiumActions.saveArmor,
  getSystemRulesAction: compendiumActions.getSystemRulesAction,
  importSystemRuleAction: compendiumActions.importSystemRuleAction,
  importSystemRulesAction: compendiumActions.importSystemRulesAction,
  importSystemMonsterAction: compendiumActions.importSystemMonsterAction,
  importSystemSpellAction: compendiumActions.importSystemSpellAction,
  importSystemItemAction: compendiumActions.importSystemItemAction,
  bulkSaveImportedContentAction: compendiumActions.bulkSaveImportedContentAction,
  deleteSystemRuleAction: compendiumActions.deleteSystemRuleAction,
  deleteSystemChapterAction: compendiumActions.deleteSystemChapterAction,
  clearSystemRulesAction: compendiumActions.clearSystemRulesAction,

  // World
  getAllWorldLocationsAction: worldActions.getAllWorldLocationsAction,
  saveWorldLocation: worldActions.saveWorldLocation,
  deleteWorldLocation: worldActions.deleteWorldLocation,
  getWorldLocationsAction: worldActions.getWorldLocationsAction,
  generateLocationAction: worldActions.generateLocationAction,
  generateMapAction: worldActions.generateMapAction,
  suggestStoryMapsAction: worldActions.suggestStoryMapsAction,
  getCampaignMapsAction: worldActions.getCampaignMapsAction,
  saveCampaignMapAction: worldActions.saveCampaignMapAction,
  linkCampaignMapToSessionAction: worldActions.linkCampaignMapToSessionAction,
  deleteCampaignMapAction: worldActions.deleteCampaignMapAction,
  generateNpcAction: worldActions.generateNpcAction,
  getNpcSummary: worldActions.getNpcSummary,
  updateNpcIdentityAction: worldActions.updateNpcIdentityAction,
  deepNpcElaborationAction: worldActions.deepNpcElaborationAction,
  saveNpc: worldActions.saveNpc,
  deleteNpc: worldActions.deleteNpc,
  getCampaignNpcsAction: worldActions.getCampaignNpcsAction,
  generateShopAction: worldActions.generateShopAction,
  saveShop: worldActions.saveShop,
  deleteShop: worldActions.deleteShop,
  generateCombatAction: worldActions.generateCombatAction,
  saveCombat: worldActions.saveCombat,
  deleteCombat: worldActions.deleteCombat,
  generateTreasureAction: worldActions.generateTreasureAction,
  quickImprovAction: worldActions.quickImprovAction,
  saveLetterPreset: worldActions.saveLetterPreset,
  deleteLetterPreset: worldActions.deleteLetterPreset,
  recordLoreVersion: worldActions.recordLoreVersion,
  getLoreVersionsAction: worldActions.getLoreVersionsAction,
  rollbackLoreVersionAction: worldActions.rollbackLoreVersionAction,
  consolidateLoreEntryAction: worldActions.consolidateLoreEntryAction,
  createLoreNoteAction: worldActions.createLoreNoteAction,
  deleteLoreNoteAction: worldActions.deleteLoreNoteAction,
  synthesizeInboxAction: worldActions.synthesizeInboxAction,
  extractLoreAction: worldActions.extractLoreAction,
  expandLoreAction: worldActions.expandLoreAction,
  refineLoreDraftAction: worldActions.refineLoreDraftAction,
  saveLoreEntry: worldActions.saveLoreEntry,
  deleteLoreEntry: worldActions.deleteLoreEntry,
  toggleItemPossession: worldActions.toggleItemPossession,

  // Importer & PDF
  catalogHandbookAction: importerActions.catalogHandbookAction,
  catalogHandbookNewAction: importerActions.catalogHandbookNewAction,
  parsePdfAction: importerActions.parsePdfAction || standaloneParsePdfAction,
  uploadGenericImage: importerActions.uploadGenericImage,
  relinkImagesAction: importerActions.relinkImagesAction,
  uploadCardBackground: importerActions.uploadCardBackground,
  uploadBatchImages: importerActions.uploadBatchImages,
  deleteAssetAction: importerActions.deleteAssetAction,
  listAssetsAction: importerActions.listAssetsAction,
  analyzeManualQuestAction: importerActions.analyzeManualQuestAction,
};

export async function OPTIONS(req: NextRequest) {
  return handleCorsOptions(req, 'POST, OPTIONS');
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req, 'POST, OPTIONS');
  try {
    const body = await req.json();
    const actionName = typeof body?.action === 'string' ? body.action.trim() : '';
    const args = Array.isArray(body?.args) ? body.args : [];

    if (!actionName || !Object.prototype.hasOwnProperty.call(ACTION_REGISTRY, actionName)) {
      return NextResponse.json(
        { ok: false, error: `Azione server "${actionName || 'sconosciuta'}" non registrata.` },
        { status: 400, headers }
      );
    }

    if (HOST_ONLY_ACTIONS.has(actionName)) {
      const hasValidSyncToken = verifySyncToken(extractSyncTokenFromHeaders(req.headers));
      const sameOrigin = isTrustedSameOriginHostRequest(req);
      if (!sameOrigin && !hasValidSyncToken) {
        return NextResponse.json(
          { ok: false, error: 'Operazione riservata al pannello locale del Server Host.' },
          { status: 403, headers }
        );
      }
    }

    const handler = ACTION_REGISTRY[actionName];
    const result = await handler(...args);

    return NextResponse.json({ ok: true, result }, { headers });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Errore interno esecuzione azione.' },
      { status: 500, headers }
    );
  }
}
