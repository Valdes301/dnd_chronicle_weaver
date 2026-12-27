import { NextRequest, NextResponse } from 'next/server';
import { buildCorsHeaders, handleCorsOptions } from '@/lib/sync/server-cors';
import { extractSyncTokenFromHeaders, verifySyncToken } from '@/lib/sync/server-sync';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';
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

type ActionFn = (...args: any[]) => Promise<any>;
type ActionLoader = () => Promise<ActionFn>;

const loadDeviceSync = () => import('@/lib/actions/device-sync');
const loadSystem = () => import('@/lib/actions/system');
const loadReset = () => import('@/lib/actions/system-reset');
const loadAssets = () => import('@/lib/actions/assets');
const loadCampaigns = () => import('@/lib/actions/campaigns');
const loadCharacters = () => import('@/lib/actions/characters');
const loadCompendium = () => import('@/lib/actions/compendium');
const loadWorld = () => import('@/lib/actions/world');
const loadImporter = () => import('@/lib/actions/importer');
const loadPdfFallback = () => import('@/lib/pdf-actions');
const loadBastions = () => import('@/lib/actions/bastions');

const ACTION_REGISTRY: Record<string, ActionLoader> = {
  // Pure-SQLite startup & device sync (zero Genkit/AI imports)
  setAppSettingAction: () => loadDeviceSync().then((m) => m.setAppSettingAction),
  getAppSettingAction: () => loadDeviceSync().then((m) => m.getAppSettingAction),
  getSystemSettings: () => loadDeviceSync().then((m) => m.getSystemSettings),
  saveSystemSetting: () => loadDeviceSync().then((m) => m.saveSystemSetting),
  getSystemSettingAction: () => loadDeviceSync().then((m) => m.getSystemSettingAction),
  saveSystemSettingAction: () => loadDeviceSync().then((m) => m.saveSystemSettingAction),
  registerDeviceAction: () => loadDeviceSync().then((m) => m.registerDeviceAction),
  getDevicesAction: () => loadDeviceSync().then((m) => m.getDevicesAction),
  updateDeviceConfigAction: () => loadDeviceSync().then((m) => m.updateDeviceConfigAction),
  setDeviceRoleAction: () => loadDeviceSync().then((m) => m.setDeviceRoleAction),
  unlockDeviceToMasterAction: () => loadDeviceSync().then((m) => m.unlockDeviceToMasterAction),
  deleteDeviceAction: () => loadDeviceSync().then((m) => m.deleteDeviceAction),
  sendWhisperAction: () => loadDeviceSync().then((m) => m.sendWhisperAction),
  getWhispersAction: () => loadDeviceSync().then((m) => m.getWhispersAction),
  markWhispersReadAction: () => loadDeviceSync().then((m) => m.markWhispersReadAction),

  // Reset
  resetCampaignSystemAction: () => loadReset().then((m) => m.resetCampaignSystemAction),
  reconstructCompendiumFromCampaignAction: () => loadReset().then((m) => m.reconstructCompendiumFromCampaignAction),

  // System (lazy-loaded only when actually invoked)
  getApiUsageStats: () => loadSystem().then((m) => m.getApiUsageStats),
  testServiceApiKeyAction: () => loadSystem().then((m) => m.testServiceApiKeyAction),
  getApiKeysOverviewAction: () => loadSystem().then((m) => m.getApiKeysOverviewAction),
  saveServiceApiKeyAction: () => loadSystem().then((m) => m.saveServiceApiKeyAction),
  deleteServiceApiKeyAction: () => loadSystem().then((m) => m.deleteServiceApiKeyAction),
  restoreEnvApiKeyAction: () => loadSystem().then((m) => m.restoreEnvApiKeyAction),
  clearApiUsageErrorsAction: () => loadSystem().then((m) => m.clearApiUsageErrorsAction),
  getSectionAiModelsConfigAction: () => loadSystem().then((m) => m.getSectionAiModelsConfigAction),
  saveSectionAiModelsConfigAction: () => loadSystem().then((m) => m.saveSectionAiModelsConfigAction),
  getAiModelConfigAction: () => loadSystem().then((m) => m.getAiModelConfigAction),
  saveAiModelConfigAction: () => loadSystem().then((m) => m.saveAiModelConfigAction),
  addCustomAiModelAction: () => loadSystem().then((m) => m.addCustomAiModelAction),
  deleteAiModelAction: () => loadSystem().then((m) => m.deleteAiModelAction),
  resetAiModelsListAction: () => loadSystem().then((m) => m.resetAiModelsListAction),
  testAiModelAction: () => loadSystem().then((m) => m.testAiModelAction),
  getAiModelsDiscoveryStateAction: () => loadSystem().then((m) => m.getAiModelsDiscoveryStateAction),
  setAiModelsAutoCheckAction: () => loadSystem().then((m) => m.setAiModelsAutoCheckAction),
  checkNewAiModelsAction: () => loadSystem().then((m) => m.checkNewAiModelsAction),
  integrateDiscoveredAiModelsAction: () => loadSystem().then((m) => m.integrateDiscoveredAiModelsAction),
  dismissDiscoveredAiModelsAction: () => loadSystem().then((m) => m.dismissDiscoveredAiModelsAction),
  getAllSystemPrompts: () => loadSystem().then((m) => m.getAllSystemPrompts),
  updateSystemPrompt: () => loadSystem().then((m) => m.updateSystemPrompt),
  resetSystemPrompt: () => loadSystem().then((m) => m.resetSystemPrompt),
  formatAllSavedTextsAction: () => loadSystem().then((m) => m.formatAllSavedTextsAction),
  getChatMessagesAction: () => loadSystem().then((m) => m.getChatMessagesAction),
  saveChatMessageAction: () => loadSystem().then((m) => m.saveChatMessageAction),
  askOracoloAi: () => loadSystem().then((m) => m.askOracoloAi),
  runVacuumAction: () => loadSystem().then((m) => m.runVacuumAction),
  getAiLogsAction: () => loadSystem().then((m) => m.getAiLogsAction),
  clearAiLogsAction: () => loadSystem().then((m) => m.clearAiLogsAction),
  consolidateAllDataToDbAction: () => loadSystem().then((m) => m.consolidateAllDataToDbAction),
  getBackupData: () => loadSystem().then((m) => m.getBackupData),
  getAssetsBackup: () => loadSystem().then((m) => m.getAssetsBackup),
  restoreBackupData: () => loadSystem().then((m) => m.restoreBackupData),
  getSystemStatus: () => loadSystem().then((m) => m.getSystemStatus),
  reorderModelsAction: () => loadSystem().then((m) => m.reorderModelsAction),
  getSyncPairingInfoAction: () => loadSystem().then((m) => m.getSyncPairingInfoAction),
  regenerateSyncTokenAction: () => loadSystem().then((m) => m.regenerateSyncTokenAction),
  getServerNetworkConfigAction: () => loadSystem().then((m) => m.getServerNetworkConfigAction),
  saveServerNetworkConfigAction: () => loadSystem().then((m) => m.saveServerNetworkConfigAction),

  // Assets
  listAssetFilesAction: () => loadAssets().then((m) => m.listAssetFilesAction),
  deleteAssetFileAction: () => loadAssets().then((m) => m.deleteAssetFileAction),
  deleteAllAssetFilesAction: () => loadAssets().then((m) => m.deleteAllAssetFilesAction),
  findOrphanAssetsAction: () => loadAssets().then((m) => m.findOrphanAssetsAction),
  cleanOrphanAssetsAction: () => loadAssets().then((m) => m.cleanOrphanAssetsAction),

  // Campaigns
  createCampaign: () => loadCampaigns().then((m) => m.createCampaign),
  updateCampaignInfo: () => loadCampaigns().then((m) => m.updateCampaignInfo),
  deleteCampaign: () => loadCampaigns().then((m) => m.deleteCampaign),
  getStoryArcs: () => loadCampaigns().then((m) => m.getStoryArcs),
  updateStoryArc: () => loadCampaigns().then((m) => m.updateStoryArc),
  deleteStoryArc: () => loadCampaigns().then((m) => m.deleteStoryArc),
  updateActiveArcInfo: () => loadCampaigns().then((m) => m.updateActiveArcInfo),
  archiveActiveArc: () => loadCampaigns().then((m) => m.archiveActiveArc),
  getArchiveSessions: () => loadCampaigns().then((m) => m.getArchiveSessions),
  confirmSession: () => loadCampaigns().then((m) => m.confirmSession),
  createSession: () => loadCampaigns().then((m) => m.createSession),
  importSession: () => loadCampaigns().then((m) => m.importSession),
  generateNextSession: () => loadCampaigns().then((m) => m.generateNextSession),
  updateSessionMetadata: () => loadCampaigns().then((m) => m.updateSessionMetadata),
  updateSessionTitle: () => loadCampaigns().then((m) => m.updateSessionTitle),
  updateSessionNumber: () => loadCampaigns().then((m) => m.updateSessionNumber),
  updateSessionNotes: () => loadCampaigns().then((m) => m.updateSessionNotes),
  updateSessionXp: () => loadCampaigns().then((m) => m.updateSessionXp),
  toggleSessionReadStatus: () => loadCampaigns().then((m) => m.toggleSessionReadStatus),
  deleteSession: () => loadCampaigns().then((m) => m.deleteSession),
  reorderSessions: () => loadCampaigns().then((m) => m.reorderSessions),
  resyncSessionNumbers: () => loadCampaigns().then((m) => m.resyncSessionNumbers),
  archiveSingleSession: () => loadCampaigns().then((m) => m.archiveSingleSession),
  generateGranularQuestAction: () => loadCampaigns().then((m) => m.generateGranularQuestAction),
  assignQuestXpToCharacters: () => loadCampaigns().then((m) => m.assignQuestXpToCharacters),
  initializeAiSummary: () => loadCampaigns().then((m) => m.initializeAiSummary),
  summarizeCampaign: () => loadCampaigns().then((m) => m.summarizeCampaign),
  generateArcSummaryAction: () => loadCampaigns().then((m) => m.generateArcSummaryAction),
  scanSessionForLoot: () => loadCampaigns().then((m) => m.scanSessionForLoot),
  getSessionLoot: () => loadCampaigns().then((m) => m.getSessionLoot),
  clearSessionLoot: () => loadCampaigns().then((m) => m.clearSessionLoot),
  quickSaveRewardAction: () => loadCampaigns().then((m) => m.quickSaveRewardAction),
  updateReward: () => loadCampaigns().then((m) => m.updateReward),
  deleteReward: () => loadCampaigns().then((m) => m.deleteReward),
  linkExistingQuestsToEntitiesAction: () => loadCampaigns().then((m) => m.linkExistingQuestsToEntitiesAction),

  // Characters
  savePlayerCharacter: () => loadCharacters().then((m) => m.savePlayerCharacter),
  deletePlayerCharacter: () => loadCharacters().then((m) => m.deletePlayerCharacter),
  getCharacterHistory: () => loadCharacters().then((m) => m.getCharacterHistory),
  updateCharacterEvent: () => loadCharacters().then((m) => m.updateCharacterEvent),
  deleteCharacterEvent: () => loadCharacters().then((m) => m.deleteCharacterEvent),
  reorderCharacterEvents: () => loadCharacters().then((m) => m.reorderCharacterEvents),
  migrateOldCharacters: () => loadCharacters().then((m) => m.migrateOldCharacters),
  getCharacterBackpackItems: () => loadCharacters().then((m) => m.getCharacterBackpackItems),
  saveCharacterBackpackItem: () => loadCharacters().then((m) => m.saveCharacterBackpackItem),
  deleteCharacterBackpackItem: () => loadCharacters().then((m) => m.deleteCharacterBackpackItem),
  sendItemToCharacterBackpack: () => loadCharacters().then((m) => m.sendItemToCharacterBackpack),
  applyStarterKitToCharacter: () => loadCharacters().then((m) => m.applyStarterKitToCharacter),

  // Compendium
  saveMagicItem: () => loadCompendium().then((m) => m.saveMagicItem),
  deleteMagicItem: () => loadCompendium().then((m) => m.deleteMagicItem),
  saveMonster: () => loadCompendium().then((m) => m.saveMonster),
  checkIfMonsterExists: () => loadCompendium().then((m) => m.checkIfMonsterExists),
  checkIfItemExists: () => loadCompendium().then((m) => m.checkIfItemExists),
  checkIfSpellExists: () => loadCompendium().then((m) => m.checkIfSpellExists),
  checkIfSkillExists: () => loadCompendium().then((m) => m.checkIfSkillExists),
  deleteMonster: () => loadCompendium().then((m) => m.deleteMonster),
  saveSpell: () => loadCompendium().then((m) => m.saveSpell),
  deleteSpell: () => loadCompendium().then((m) => m.deleteSpell),
  saveSkill: () => loadCompendium().then((m) => m.saveSkill),
  deleteSkill: () => loadCompendium().then((m) => m.deleteSkill),
  bulkImportAction: () => loadCompendium().then((m) => m.bulkImportAction),
  getHomebrewRules: () => loadCompendium().then((m) => m.getHomebrewRules),
  saveHomebrewRule: () => loadCompendium().then((m) => m.saveHomebrewRule),
  deleteHomebrewRule: () => loadCompendium().then((m) => m.deleteHomebrewRule),
  toggleHomebrewRule: () => loadCompendium().then((m) => m.toggleHomebrewRule),
  saveCustomMonsterAction: () => loadCompendium().then((m) => m.saveCustomMonsterAction),
  saveWeapon: () => loadCompendium().then((m) => m.saveWeapon),
  saveArmor: () => loadCompendium().then((m) => m.saveArmor),
  getSystemRulesAction: () => loadCompendium().then((m) => m.getSystemRulesAction),
  importSystemRuleAction: () => loadCompendium().then((m) => m.importSystemRuleAction),
  importSystemRulesAction: () => loadCompendium().then((m) => m.importSystemRulesAction),
  importSystemMonsterAction: () => loadCompendium().then((m) => m.importSystemMonsterAction),
  importSystemSpellAction: () => loadCompendium().then((m) => m.importSystemSpellAction),
  importSystemItemAction: () => loadCompendium().then((m) => m.importSystemItemAction),
  bulkSaveImportedContentAction: () => loadCompendium().then((m) => m.bulkSaveImportedContentAction),
  deleteSystemRuleAction: () => loadCompendium().then((m) => m.deleteSystemRuleAction),
  deleteSystemChapterAction: () => loadCompendium().then((m) => m.deleteSystemChapterAction),
  clearSystemRulesAction: () => loadCompendium().then((m) => m.clearSystemRulesAction),

  // World
  getAllWorldLocationsAction: () => loadWorld().then((m) => m.getAllWorldLocationsAction),
  saveWorldLocation: () => loadWorld().then((m) => m.saveWorldLocation),
  deleteWorldLocation: () => loadWorld().then((m) => m.deleteWorldLocation),
  getWorldLocationsAction: () => loadWorld().then((m) => m.getWorldLocationsAction),
  generateLocationAction: () => loadWorld().then((m) => m.generateLocationAction),
  generateMapAction: () => loadWorld().then((m) => m.generateMapAction),
  suggestStoryMapsAction: () => loadWorld().then((m) => m.suggestStoryMapsAction),
  getCampaignMapsAction: () => loadWorld().then((m) => m.getCampaignMapsAction),
  saveCampaignMapAction: () => loadWorld().then((m) => m.saveCampaignMapAction),
  linkCampaignMapToSessionAction: () => loadWorld().then((m) => m.linkCampaignMapToSessionAction),
  deleteCampaignMapAction: () => loadWorld().then((m) => m.deleteCampaignMapAction),
  generateNpcAction: () => loadWorld().then((m) => m.generateNpcAction),
  getNpcSummary: () => loadWorld().then((m) => m.getNpcSummary),
  updateNpcIdentityAction: () => loadWorld().then((m) => m.updateNpcIdentityAction),
  deepNpcElaborationAction: () => loadWorld().then((m) => m.deepNpcElaborationAction),
  saveNpc: () => loadWorld().then((m) => m.saveNpc),
  deleteNpc: () => loadWorld().then((m) => m.deleteNpc),
  getCampaignNpcsAction: () => loadWorld().then((m) => m.getCampaignNpcsAction),
  generateShopAction: () => loadWorld().then((m) => m.generateShopAction),
  saveShop: () => loadWorld().then((m) => m.saveShop),
  deleteShop: () => loadWorld().then((m) => m.deleteShop),
  generateCombatAction: () => loadWorld().then((m) => m.generateCombatAction),
  saveCombat: () => loadWorld().then((m) => m.saveCombat),
  deleteCombat: () => loadWorld().then((m) => m.deleteCombat),
  generateTreasureAction: () => loadWorld().then((m) => m.generateTreasureAction),
  quickImprovAction: () => loadWorld().then((m) => m.quickImprovAction),
  generateQuickQuestAction: () => loadWorld().then((m) => m.generateQuickQuestAction),
  saveLetterPreset: () => loadWorld().then((m) => m.saveLetterPreset),
  deleteLetterPreset: () => loadWorld().then((m) => m.deleteLetterPreset),
  recordLoreVersion: () => loadWorld().then((m) => m.recordLoreVersion),
  getLoreVersionsAction: () => loadWorld().then((m) => m.getLoreVersionsAction),
  rollbackLoreVersionAction: () => loadWorld().then((m) => m.rollbackLoreVersionAction),
  consolidateLoreEntryAction: () => loadWorld().then((m) => m.consolidateLoreEntryAction),
  createLoreNoteAction: () => loadWorld().then((m) => m.createLoreNoteAction),
  deleteLoreNoteAction: () => loadWorld().then((m) => m.deleteLoreNoteAction),
  synthesizeInboxAction: () => loadWorld().then((m) => m.synthesizeInboxAction),
  extractLoreAction: () => loadWorld().then((m) => m.extractLoreAction),
  expandLoreAction: () => loadWorld().then((m) => m.expandLoreAction),
  refineLoreDraftAction: () => loadWorld().then((m) => m.refineLoreDraftAction),
  saveLoreEntry: () => loadWorld().then((m) => m.saveLoreEntry),
  deleteLoreEntry: () => loadWorld().then((m) => m.deleteLoreEntry),
  toggleItemPossession: () => loadWorld().then((m) => m.toggleItemPossession),

  // Importer & PDF
  catalogHandbookAction: () => loadImporter().then((m) => m.catalogHandbookAction),
  catalogHandbookNewAction: () => loadImporter().then((m) => m.catalogHandbookNewAction),
  parsePdfAction: async () => {
    const importerMod = await loadImporter();
    if (typeof (importerMod as any).parsePdfAction === 'function') {
      return (importerMod as any).parsePdfAction;
    }
    const fallbackMod = await loadPdfFallback();
    return fallbackMod.parsePdfAction;
  },
  uploadGenericImage: () => loadImporter().then((m) => m.uploadGenericImage),
  relinkImagesAction: () => loadImporter().then((m) => m.relinkImagesAction),
  uploadCardBackground: () => loadImporter().then((m) => m.uploadCardBackground),
  uploadBatchImages: () => loadImporter().then((m) => m.uploadBatchImages),
  deleteAssetAction: () => loadImporter().then((m) => m.deleteAssetAction),
  listAssetsAction: () => loadImporter().then((m) => m.listAssetsAction),
  analyzeManualQuestAction: () => loadImporter().then((m) => m.analyzeManualQuestAction),

  // Bastions (D&D 2024 DMG Chapter 8)
  getBastionsAction: () => loadBastions().then((m) => m.getBastionsAction),
  saveBastionAction: () => loadBastions().then((m) => m.saveBastionAction),
  deleteBastionAction: () => loadBastions().then((m) => m.deleteBastionAction),
  advanceBastionTurnAction: () => loadBastions().then((m) => m.advanceBastionTurnAction),
  generateBastionContentAction: () => loadBastions().then((m) => m.generateBastionContentAction),
};

export async function OPTIONS(req: NextRequest) {
  return handleCorsOptions(req, 'POST, OPTIONS');
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req, 'POST, OPTIONS');
  try {
    const rawText = await req.text();
    let body: any = {};
    if (rawText && rawText.trim().length > 0) {
      try {
        body = JSON.parse(rawText);
      } catch {
        return NextResponse.json(
          { ok: false, error: 'Payload JSON non valido.' },
          { status: 400, headers }
        );
      }
    }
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

    const loadHandler = ACTION_REGISTRY[actionName];
    const handler = await loadHandler();
    if (typeof handler !== 'function') {
      return NextResponse.json(
        { ok: false, error: `Handler azione "${actionName}" non valido.` },
        { status: 500, headers }
      );
    }
    const result = await handler(...args);

    return NextResponse.json({ ok: true, result }, { headers });
  } catch (err: any) {
    console.error('[API /action] Errore esecuzione azione:', err);
    return NextResponse.json(
      { ok: false, error: err?.message || 'Errore interno esecuzione azione.' },
      { status: 500, headers }
    );
  }
}
