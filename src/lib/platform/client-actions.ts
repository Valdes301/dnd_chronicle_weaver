'use client';

import { isStandaloneMobileRuntime } from './runtime';
import { actionResponse } from '@/lib/utils';

export type CatalogHandbookNewInput = {
  content?: string;
  photoDataUri?: string;
  campaignId?: string;
  target?: 'campaign' | 'system';
  selectedModel?: string;
  [key: string]: any;
};

export type ResetTargets = {
  npcs?: boolean;
  magicItems?: boolean;
  monsters?: boolean;
  spells?: boolean;
  skills?: boolean;
  shops?: boolean;
  locations?: boolean;
  combats?: boolean;
  lore?: boolean;
  rules?: boolean;
  sessions?: boolean;
  players?: boolean;
};

const MUTATING_ACTIONS_THAT_REFRESH_BOOTSTRAP = new Set<string>([
  'createCampaign',
  'updateCampaignInfo',
  'deleteCampaign',
  'updateStoryArc',
  'deleteStoryArc',
  'updateActiveArcInfo',
  'archiveActiveArc',
  'confirmSession',
  'createSession',
  'importSession',
  'updateSessionMetadata',
  'updateSessionTitle',
  'updateSessionNumber',
  'updateSessionNotes',
  'updateSessionXp',
  'toggleSessionReadStatus',
  'deleteSession',
  'reorderSessions',
  'resyncSessionNumbers',
  'archiveSingleSession',
  'assignQuestXpToCharacters',
  'initializeAiSummary',
  'summarizeCampaign',
  'generateArcSummaryAction',
  'scanSessionForLoot',
  'clearSessionLoot',
  'quickSaveRewardAction',
  'updateReward',
  'deleteReward',
  'savePlayerCharacter',
  'deletePlayerCharacter',
  'saveCharacterBackpackItem',
  'deleteCharacterBackpackItem',
  'sendItemToCharacterBackpack',
  'applyStarterKitToCharacter',
  'saveMagicItem',
  'deleteMagicItem',
  'saveMonster',
  'deleteMonster',
  'saveSpell',
  'deleteSpell',
  'saveSkill',
  'deleteSkill',
  'bulkImportAction',
  'saveHomebrewRule',
  'deleteHomebrewRule',
  'toggleHomebrewRule',
  'saveCustomMonsterAction',
  'saveWeapon',
  'saveArmor',
  'bulkSaveImportedContentAction',
  'saveWorldLocation',
  'deleteWorldLocation',
  'saveCampaignMapAction',
  'linkCampaignMapToSessionAction',
  'deleteCampaignMapAction',
  'saveNpc',
  'deleteNpc',
  'saveShop',
  'deleteShop',
  'saveCombat',
  'deleteCombat',
  'saveLetterPreset',
  'deleteLetterPreset',
  'rollbackLoreVersionAction',
  'consolidateLoreEntryAction',
  'createLoreNoteAction',
  'deleteLoreNoteAction',
  'synthesizeInboxAction',
  'saveLoreEntry',
  'deleteLoreEntry',
  'toggleItemPossession',
  'formatAllSavedTextsAction',
  'resetCampaignSystemAction',
  'reconstructCompendiumFromCampaignAction',
]);

const COMPENDIUM_MUTATING_ACTIONS = new Set<string>([
  'saveMagicItem',
  'deleteMagicItem',
  'saveMonster',
  'deleteMonster',
  'saveSpell',
  'deleteSpell',
  'saveSkill',
  'deleteSkill',
  'bulkImportAction',
  'saveCustomMonsterAction',
  'saveWeapon',
  'saveArmor',
  'bulkSaveImportedContentAction',
  'resetCampaignSystemAction',
  'reconstructCompendiumFromCampaignAction',
]);

async function callServerRpc<T = any>(action: string, ...args: any[]): Promise<T> {
  if (isStandaloneMobileRuntime()) {
    try {
      const [mobileSql, mobileAi, mobileAssets] = await Promise.all([
        import('./mobile-sqlite'),
        import('./mobile-ai-flows'),
        import('./mobile-assets'),
      ]);
      let res: any = null;
      switch (action) {
        // System & AI Config
        case 'getApiUsageStats': res = await mobileSql.mobileGetApiUsageStats(); break;
        case 'testServiceApiKeyAction': res = await mobileAi.mobileTestServiceApiKey(args[0], args[1]); break;
        case 'getApiKeysOverviewAction': res = await mobileSql.mobileGetApiKeysOverviewAction(); break;
        case 'saveServiceApiKeyAction': res = await mobileSql.mobileSaveServiceApiKeyAction(args[0], args[1]); break;
        case 'deleteServiceApiKeyAction': res = await mobileSql.mobileDeleteServiceApiKeyAction(args[0]); break;
        case 'restoreEnvApiKeyAction': res = await mobileSql.mobileRestoreEnvApiKeyAction(args[0]); break;
        case 'clearApiUsageErrorsAction': res = await mobileSql.mobileClearApiUsageErrors(args[0]); break;
        case 'getSectionAiModelsConfigAction': res = await mobileSql.mobileGetSectionAiModelsConfig(); break;
        case 'saveSectionAiModelsConfigAction': res = await mobileSql.mobileSaveSectionAiModelsConfig(args[0]); break;
        case 'getAiModelConfigAction': res = await mobileSql.mobileGetAiModelConfig(); break;
        case 'saveAiModelConfigAction': res = await mobileSql.mobileSaveAiModelConfig(args[0]); break;
        case 'setAppSettingAction': res = await mobileSql.mobileSetAppSetting(args[0], args[1]); break;
        case 'getAppSettingAction': res = actionResponse(await mobileSql.mobileGetAppSetting(args[0], args[1])); break;
        case 'addCustomAiModelAction': res = await mobileSql.mobileAddCustomAiModel(args[0], args[1], args[2]); break;
        case 'deleteAiModelAction': res = await mobileSql.mobileDeleteAiModel(args[0]); break;
        case 'resetAiModelsListAction': res = await mobileSql.mobileResetAiModelsList(); break;
        case 'testAiModelAction': res = await mobileAi.mobileTestAiModel(args[0]); break;
        case 'getAiModelsDiscoveryStateAction': {
          const { parseDismissedModelIds } = await import('@/lib/ai-model-discovery');
          const autoRaw = await mobileSql.mobileGetAppSetting('ai_models_auto_check', '');
          const autoCheckEnabled = autoRaw === '' ? true : autoRaw !== 'false';
          const lastCheckedAt = (await mobileSql.mobileGetAppSetting('ai_models_last_check_at', '')) || null;
          const dismissedIds = parseDismissedModelIds(
            await mobileSql.mobileGetAppSetting('dismissed_discovered_ai_models', '[]')
          );
          const lastDetectedRaw = parseInt(
            await mobileSql.mobileGetAppSetting('ai_models_last_detected_count', '0'),
            10
          );
          res = actionResponse({
            autoCheckEnabled,
            lastCheckedAt,
            dismissedCount: dismissedIds.length,
            lastDetectedCount: Number.isFinite(lastDetectedRaw) ? Math.max(0, lastDetectedRaw) : 0,
          });
          break;
        }
        case 'setAiModelsAutoCheckAction': {
          const enabled = Boolean(args[0]);
          await mobileSql.mobileSetAppSetting('ai_models_auto_check', enabled ? 'true' : 'false');
          res = actionResponse({ success: true, autoCheckEnabled: enabled });
          break;
        }
        case 'checkNewAiModelsAction': {
          const [discoveryMod, mobileGemini] = await Promise.all([
            import('@/lib/ai-model-discovery'),
            import('./mobile-gemini-client'),
          ]);
          const opts = args[0] || {};
          const rawModels = await mobileGemini.listAvailableGeminiModelsWithUserKey();
          const existingModels = await mobileSql.getMobileStoredModelsList();
          const dismissedIds = discoveryMod.parseDismissedModelIds(
            await mobileSql.mobileGetAppSetting('dismissed_discovered_ai_models', '[]')
          );
          const discovery = discoveryMod.buildDiscoveredModelsList(
            rawModels,
            existingModels.map((m: any) => m.id),
            dismissedIds,
            opts
          );
          const checkedAt = new Date().toISOString();
          await mobileSql.mobileSetAppSetting('ai_models_last_check_at', checkedAt);
          if (!opts?.includeDismissed) {
            const visibleCount = discovery.newModels.filter((m) => !m.isDismissed).length;
            await mobileSql.mobileSetAppSetting('ai_models_last_detected_count', String(visibleCount));
          }
          const autoRaw = await mobileSql.mobileGetAppSetting('ai_models_auto_check', '');
          const autoCheckEnabled = autoRaw === '' ? true : autoRaw !== 'false';
          res = actionResponse({
            ...discovery,
            checkedAt,
            autoCheckEnabled,
            source: 'device-byok',
          });
          break;
        }
        case 'integrateDiscoveredAiModelsAction': {
          const discoveryMod = await import('@/lib/ai-model-discovery');
          const selected = Array.isArray(args[0]) ? args[0] : [];
          if (selected.length === 0) {
            res = actionResponse(null, 'Seleziona almeno un modello AI da integrare.');
            break;
          }
          const current = await mobileSql.getMobileStoredModelsList();
          const existingLower = new Set(current.map((m: any) => String(m.id || '').toLowerCase()));
          const addedItems: any[] = [];
          for (const item of selected) {
            const cleanId = discoveryMod.cleanGeminiModelId(item?.id);
            if (!cleanId || discoveryMod.isDeprecatedOrExcludedGeminiId(cleanId)) continue;
            if (existingLower.has(cleanId.toLowerCase())) continue;
            addedItems.push(discoveryMod.normalizeIntegratedModel({ ...item, id: cleanId }));
            existingLower.add(cleanId.toLowerCase());
          }
          if (addedItems.length === 0) {
            res = actionResponse({ success: true, addedCount: 0, addedIds: [], models: current });
            break;
          }
          const updatedModels = [...addedItems, ...current];
          await mobileSql.mobileSetAppSetting('ai_models_list', JSON.stringify(updatedModels));
          await mobileSql.mobileSetAppSetting('custom_ai_models_list', JSON.stringify(updatedModels));
          const addedLowerSet = new Set(addedItems.map((m) => m.id.toLowerCase()));
          const currentDismissed = discoveryMod.parseDismissedModelIds(
            await mobileSql.mobileGetAppSetting('dismissed_discovered_ai_models', '[]')
          );
          const nextDismissed = currentDismissed.filter((id) => !addedLowerSet.has(id));
          await mobileSql.mobileSetAppSetting('dismissed_discovered_ai_models', JSON.stringify(nextDismissed));
          const prevDetected = parseInt(
            await mobileSql.mobileGetAppSetting('ai_models_last_detected_count', '0'),
            10
          );
          if (Number.isFinite(prevDetected) && prevDetected > 0) {
            await mobileSql.mobileSetAppSetting(
              'ai_models_last_detected_count',
              String(Math.max(0, prevDetected - addedItems.length))
            );
          }
          res = actionResponse({
            success: true,
            addedCount: addedItems.length,
            addedIds: addedItems.map((m) => m.id),
            models: updatedModels,
            dismissedCount: nextDismissed.length,
          });
          break;
        }
        case 'dismissDiscoveredAiModelsAction': {
          const discoveryMod = await import('@/lib/ai-model-discovery');
          const ids = Array.isArray(args[0]) ? args[0] : [];
          const mode = args[1] === 'restore_all' ? 'restore_all' : 'dismiss';
          if (mode === 'restore_all') {
            await mobileSql.mobileSetAppSetting('dismissed_discovered_ai_models', '[]');
            res = actionResponse({ success: true, dismissedIds: [], dismissedCount: 0 });
            break;
          }
          const currentDismissed = discoveryMod.parseDismissedModelIds(
            await mobileSql.mobileGetAppSetting('dismissed_discovered_ai_models', '[]')
          );
          const nextSet = new Set(currentDismissed);
          let newlyDismissed = 0;
          for (const rawId of ids) {
            const cleanLower = discoveryMod.cleanGeminiModelId(rawId).toLowerCase();
            if (!cleanLower) continue;
            if (!nextSet.has(cleanLower)) {
              nextSet.add(cleanLower);
              newlyDismissed++;
            }
          }
          const nextList = Array.from(nextSet);
          await mobileSql.mobileSetAppSetting('dismissed_discovered_ai_models', JSON.stringify(nextList));
          const prevDetected = parseInt(
            await mobileSql.mobileGetAppSetting('ai_models_last_detected_count', '0'),
            10
          );
          if (Number.isFinite(prevDetected) && prevDetected > 0 && newlyDismissed > 0) {
            await mobileSql.mobileSetAppSetting(
              'ai_models_last_detected_count',
              String(Math.max(0, prevDetected - newlyDismissed))
            );
          }
          res = actionResponse({
            success: true,
            dismissedIds: nextList,
            dismissedCount: nextList.length,
          });
          break;
        }
        case 'getAllSystemPrompts': res = await mobileSql.mobileGetAllSystemPrompts(); break;
        case 'updateSystemPrompt': res = await mobileSql.mobileUpdateSystemPrompt(args[0], args[1]); break;
        case 'resetSystemPrompt': res = await mobileSql.mobileResetSystemPrompt(args[0]); break;
        case 'formatAllSavedTextsAction': res = await mobileSql.mobileFormatAllSavedTexts(args[0]); break;
        case 'getSystemSettings': res = await mobileSql.mobileGetSystemSettings(); break;
        case 'saveSystemSetting': res = await mobileSql.mobileSaveSystemSetting(args[0], args[1]); break;
        case 'getSystemSettingAction': res = await mobileSql.mobileGetSystemSettingAction(args[0]); break;
        case 'saveSystemSettingAction': res = await mobileSql.mobileSaveSystemSettingAction(args[0], args[1]); break;
        case 'getChatMessagesAction': res = await mobileSql.mobileGetChatMessages(); break;
        case 'saveChatMessageAction': res = await mobileSql.mobileSaveChatMessage(args[0], args[1]); break;
        case 'askOracoloAi': res = await mobileAi.mobileAskOracoloAi(args[0], args[1], args[2]); break;
        case 'registerDeviceAction': res = await mobileSql.mobileRegisterDevice(args[0], args[1], args[2], args[3], args[4], args[5], args[6], args[7]); break;
        case 'getDevicesAction': res = await mobileSql.mobileGetDevices(); break;
        case 'updateDeviceConfigAction': res = await mobileSql.mobileUpdateDeviceConfig(args[0], args[1]); break;
        case 'setDeviceRoleAction': res = await mobileSql.mobileSetDeviceRole(args[0], args[1]); break;
        case 'unlockDeviceToMasterAction': res = await mobileSql.mobileUnlockDeviceToMaster(args[0], args[1]); break;
        case 'deleteDeviceAction': res = await mobileSql.mobileDeleteDevice(args[0]); break;
        case 'sendWhisperAction': res = await mobileSql.mobileSendWhisper(args[0]); break;
        case 'getWhispersAction': res = await mobileSql.mobileGetWhispers(args[0], args[1], args[2]); break;
        case 'markWhispersReadAction': res = await mobileSql.mobileMarkWhispersRead(args[0], args[1], args[2]); break;
        case 'runVacuumAction': res = await mobileSql.mobileRunVacuum(); break;
        case 'getAiLogsAction': res = await mobileSql.mobileGetAiLogs(); break;
        case 'clearAiLogsAction': res = await mobileSql.mobileClearAiLogs(); break;
        case 'consolidateAllDataToDbAction': res = await mobileSql.mobileConsolidateAllDataToDb(); break;
        case 'getBackupData': res = await mobileSql.mobileGetBackupData(); break;
        case 'getAssetsBackup': res = await mobileAssets.mobileGetAssetsBackup(); break;
        case 'restoreBackupData': res = await mobileSql.mobileRestoreBackupData(args[0]); break;
        case 'getSystemStatus': res = await mobileSql.mobileGetSystemStatus(); break;
        case 'getSyncPairingInfoAction':
          res = actionResponse(null, 'Il pairing token del Server va letto dal pannello del Server PC/Docker.');
          break;
        case 'regenerateSyncTokenAction':
          res = actionResponse(null, 'La rigenerazione del token Server va eseguita dal pannello del Server PC/Docker.');
          break;
        case 'getServerNetworkConfigAction':
          res = actionResponse({ localUrl: '', externalUrl: '', detectedLanUrls: [] });
          break;
        case 'saveServerNetworkConfigAction':
          res = actionResponse(null, 'Gli indirizzi LAN/Cloudflare del Server si configurano dal pannello del Server PC/Docker.');
          break;

        // Assets
        case 'listAssetFilesAction': res = await mobileAssets.mobileListAssetFilesAction(); break;
        case 'deleteAssetFileAction': res = await mobileAssets.mobileDeleteAssetFileAction(args[0]); break;
        case 'deleteAllAssetFilesAction': res = await mobileAssets.mobileDeleteAllAssetFilesAction(args[0]); break;
        case 'findOrphanAssetsAction': res = await mobileAssets.mobileFindOrphanAssetsAction(); break;
        case 'cleanOrphanAssetsAction': res = await mobileAssets.mobileCleanOrphanAssetsAction(); break;
        case 'uploadGenericImage': res = await mobileAssets.mobileUploadGenericImage(args[0], args[1]); break;
        case 'relinkImagesAction': res = await mobileSql.mobileRelinkImages(); break;
        case 'uploadCardBackground': res = await mobileAssets.mobileUploadCardBackground(args[0], args[1]); break;
        case 'uploadBatchImages': res = await mobileAssets.mobileUploadBatchImages(args[0]); break;
        case 'deleteAssetAction': res = await mobileAssets.mobileDeleteAssetAction(args[0]); break;
        case 'listAssetsAction': res = await mobileAssets.mobileListAssetsAction(); break;

        // Campaign & Sessions
        case 'createCampaign': res = await mobileSql.mobileCreateCampaign(args[0]); break;
        case 'updateCampaignInfo': res = await mobileSql.mobileUpdateCampaignInfo(args[0], args[1], args[2]); break;
        case 'deleteCampaign': res = await mobileSql.mobileDeleteCampaign(args[0]); break;
        case 'getStoryArcs': res = await mobileSql.mobileGetStoryArcs(args[0]); break;
        case 'updateStoryArc': res = await mobileSql.mobileUpdateStoryArc(args[0], args[1], args[2], args[3]); break;
        case 'deleteStoryArc': res = await mobileSql.mobileDeleteStoryArc(args[0]); break;
        case 'updateActiveArcInfo': res = await mobileSql.mobileUpdateActiveArcInfo(args[0], args[1], args[2], args[3]); break;
        case 'archiveActiveArc': res = await mobileSql.mobileArchiveActiveArc(args[0], args[1]); break;
        case 'getArchiveSessions': res = await mobileSql.mobileGetArchiveSessions(args[0]); break;
        case 'confirmSession': res = await mobileSql.mobileConfirmSession(args[0], args[1]); break;
        case 'createSession': res = await mobileSql.mobileCreateSession(args[0]); break;
        case 'importSession': res = await mobileSql.mobileImportSession(args[0], args[1], args[2], args[3]); break;
        case 'generateNextSession': res = await mobileAi.mobileGenerateNextSession(args[0], args[1], args[2], args[3]); break;
        case 'updateSessionMetadata': res = await mobileSql.mobileUpdateSessionMetadata(args[0], args[1], args[2]); break;
        case 'updateSessionTitle': res = await mobileSql.mobileUpdateSessionTitle(args[0], args[1]); break;
        case 'updateSessionNumber': res = await mobileSql.mobileUpdateSessionNumber(args[0], args[1]); break;
        case 'updateSessionNotes': res = await mobileSql.mobileUpdateSessionNotes(args[0], args[1]); break;
        case 'updateSessionXp': res = await mobileSql.mobileUpdateSessionXp(args[0], args[1]); break;
        case 'toggleSessionReadStatus': res = await mobileSql.mobileToggleSessionReadStatus(args[0]); break;
        case 'deleteSession': res = await mobileSql.mobileDeleteSession(args[0]); break;
        case 'reorderSessions': res = await mobileSql.mobileReorderSessions(args[0]); break;
        case 'resyncSessionNumbers': res = await mobileSql.mobileResyncSessionNumbers(args[0]); break;
        case 'archiveSingleSession': res = await mobileSql.mobileArchiveSingleSession(args[0]); break;
        case 'generateGranularQuestAction': res = await mobileAi.mobileGenerateGranularQuest(args[0], args[1]); break;
        case 'assignQuestXpToCharacters': res = await mobileSql.mobileAssignQuestXpToCharacters(args[0], args[1]); break;
        case 'initializeAiSummary': res = await mobileAi.mobileInitializeAiSummary(args[0]); break;
        case 'summarizeCampaign': res = await mobileAi.mobileSummarizeCampaign(args[0]); break;
        case 'generateArcSummaryAction': res = await mobileAi.mobileGenerateArcSummary(args[0], args[1]); break;
        case 'scanSessionForLoot': res = await mobileAi.mobileScanSessionForLoot(args[0]); break;
        case 'getSessionLoot': res = await mobileSql.mobileGetSessionLoot(args[0]); break;
        case 'clearSessionLoot': res = await mobileSql.mobileClearSessionLoot(args[0]); break;
        case 'quickSaveRewardAction': res = await mobileSql.mobileQuickSaveRewardAction(args[0], args[1], args[2], args[3]); break;
        case 'updateReward': res = await mobileSql.mobileUpdateReward(args[0], args[1], args[2]); break;
        case 'deleteReward': res = await mobileSql.mobileDeleteReward(args[0]); break;
        case 'linkExistingQuestsToEntitiesAction': res = await mobileSql.mobileLinkExistingQuestsToEntitiesAction(args[0], args[1]); break;

        // Characters
        case 'savePlayerCharacter': res = await mobileSql.mobileSavePlayerCharacter(args[0]); break;
        case 'deletePlayerCharacter': res = await mobileSql.mobileDeletePlayerCharacter(args[0]); break;
        case 'getCharacterHistory': res = await mobileSql.mobileGetCharacterHistory(args[0]); break;
        case 'updateCharacterEvent': res = await mobileSql.mobileUpdateCharacterEvent(args[0], args[1]); break;
        case 'deleteCharacterEvent': res = await mobileSql.mobileDeleteCharacterEvent(args[0]); break;
        case 'reorderCharacterEvents': res = await mobileSql.mobileReorderCharacterEvents(args[0]); break;
        case 'migrateOldCharacters': res = await mobileSql.mobileMigrateOldCharacters(args[0], args[1]); break;
        case 'getCharacterBackpackItems': res = await mobileSql.mobileGetCharacterBackpackItems(args[0]); break;
        case 'saveCharacterBackpackItem': res = await mobileSql.mobileSaveCharacterBackpackItem(args[0]); break;
        case 'deleteCharacterBackpackItem': res = await mobileSql.mobileDeleteCharacterBackpackItem(args[0]); break;
        case 'sendItemToCharacterBackpack': res = await mobileSql.mobileSendItemToCharacterBackpack(args[0], args[1], args[2]); break;
        case 'applyStarterKitToCharacter': res = await mobileSql.mobileApplyStarterKitToCharacter(args[0], args[1], args[2]); break;

        // Compendium
        case 'saveMagicItem': res = await mobileSql.mobileSaveMagicItem(args[0]); break;
        case 'deleteMagicItem': res = await mobileSql.mobileDeleteMagicItem(args[0]); break;
        case 'saveMonster': res = await mobileSql.mobileSaveMonster(args[0]); break;
        case 'checkIfMonsterExists': res = await mobileSql.mobileCheckIfMonsterExists(args[0], args[1]); break;
        case 'checkIfItemExists': res = await mobileSql.mobileCheckIfItemExists(args[0], args[1]); break;
        case 'checkIfSpellExists': res = await mobileSql.mobileCheckIfSpellExists(args[0], args[1]); break;
        case 'checkIfSkillExists': res = await mobileSql.mobileCheckIfSkillExists(args[0], args[1]); break;
        case 'deleteMonster': res = await mobileSql.mobileDeleteMonster(args[0], args[1]); break;
        case 'saveSpell': res = await mobileSql.mobileSaveSpell(args[0]); break;
        case 'deleteSpell': res = await mobileSql.mobileDeleteSpell(args[0]); break;
        case 'saveSkill': res = await mobileSql.mobileSaveSkill(args[0]); break;
        case 'deleteSkill': res = await mobileSql.mobileDeleteSkill(args[0]); break;
        case 'bulkImportAction': res = await mobileSql.mobileBulkImport(args[0], args[1]); break;
        case 'getHomebrewRules': res = await mobileSql.mobileGetHomebrewRules(args[0]); break;
        case 'saveHomebrewRule': res = await mobileSql.mobileSaveHomebrewRule(args[0]); break;
        case 'deleteHomebrewRule': res = await mobileSql.mobileDeleteHomebrewRule(args[0]); break;
        case 'toggleHomebrewRule': res = await mobileSql.mobileToggleHomebrewRule(args[0], args[1]); break;
        case 'saveCustomMonsterAction': res = await mobileSql.mobileSaveCustomMonster(args[0]); break;
        case 'saveWeapon': res = await mobileSql.mobileSaveWeapon(args[0]); break;
        case 'saveArmor': res = await mobileSql.mobileSaveArmor(args[0]); break;
        case 'getSystemRulesAction': res = await mobileSql.mobileGetSystemRulesAction(args[0]); break;
        case 'importSystemRuleAction': res = await mobileSql.mobileImportSystemRuleAction(args[0]); break;
        case 'importSystemRulesAction': res = await mobileSql.mobileImportSystemRulesAction(args[0]); break;
        case 'importSystemMonsterAction': res = await mobileSql.mobileImportSystemMonsterAction(args[0]); break;
        case 'importSystemSpellAction': res = await mobileSql.mobileImportSystemSpellAction(args[0]); break;
        case 'importSystemItemAction': res = await mobileSql.mobileImportSystemItemAction(args[0]); break;
        case 'bulkSaveImportedContentAction': res = await mobileSql.mobileBulkSaveImportedContent(args[0]); break;
        case 'deleteSystemRuleAction': res = await mobileSql.mobileDeleteSystemRuleAction(args[0]); break;
        case 'deleteSystemChapterAction': res = await mobileSql.mobileDeleteSystemChapterAction(args[0], args[1]); break;
        case 'clearSystemRulesAction': res = await mobileSql.mobileClearSystemRulesAction(args[0]); break;

        // World & AI Generators
        case 'getAllWorldLocationsAction': res = await mobileSql.mobileGetAllWorldLocationsAction(args[0]); break;
        case 'saveWorldLocation': res = await mobileSql.mobileSaveWorldLocation(args[0]); break;
        case 'deleteWorldLocation': res = await mobileSql.mobileDeleteWorldLocation(args[0]); break;
        case 'getWorldLocationsAction': res = await mobileSql.mobileGetWorldLocationsAction(args[0]); break;
        case 'generateLocationAction': res = await mobileAi.mobileGenerateLocation(args[0]); break;
        case 'generateMapAction': res = await mobileAi.mobileGenerateMap(args[0]); break;
        case 'suggestStoryMapsAction': res = await mobileAi.mobileSuggestStoryMaps(args[0]); break;
        case 'getCampaignMapsAction': res = await mobileSql.mobileGetCampaignMapsAction(args[0], args[1]); break;
        case 'saveCampaignMapAction': res = await mobileSql.mobileSaveCampaignMapAction(args[0]); break;
        case 'linkCampaignMapToSessionAction': res = await mobileSql.mobileLinkCampaignMapToSessionAction(args[0], args[1]); break;
        case 'deleteCampaignMapAction': res = await mobileSql.mobileDeleteCampaignMapAction(args[0]); break;
        case 'generateNpcAction': res = await mobileAi.mobileGenerateNpc(args[0]); break;
        case 'getNpcSummary': res = await mobileSql.mobileGetNpcSummary(args[0]); break;
        case 'updateNpcIdentityAction': res = await mobileAi.mobileUpdateNpcIdentity(args[0], args[1]); break;
        case 'deepNpcElaborationAction': res = await mobileAi.mobileDeepNpcElaboration(args[0], args[1]); break;
        case 'saveNpc': res = await mobileSql.mobileSaveNpc(args[0]); break;
        case 'deleteNpc': res = await mobileSql.mobileDeleteNpc(args[0]); break;
        case 'getCampaignNpcsAction': res = await mobileSql.mobileGetCampaignNpcsAction(args[0]); break;
        case 'generateShopAction': res = await mobileAi.mobileGenerateShop(args[0]); break;
        case 'saveShop': res = await mobileSql.mobileSaveShop(args[0]); break;
        case 'deleteShop': res = await mobileSql.mobileDeleteShop(args[0]); break;
        case 'generateCombatAction': res = await mobileAi.mobileGenerateCombat(args[0]); break;
        case 'saveCombat': res = await mobileSql.mobileSaveCombat(args[0]); break;
        case 'deleteCombat': res = await mobileSql.mobileDeleteCombat(args[0]); break;
        case 'generateTreasureAction': res = await mobileAi.mobileGenerateTreasure(args[0]); break;
        case 'quickImprovAction': res = await mobileAi.mobileQuickImprov(args[0]); break;
        case 'generateQuickQuestAction': res = await mobileAi.mobileGenerateQuickQuest(args[0]); break;
        case 'saveLetterPreset': res = await mobileSql.mobileSaveLetterPreset(args[0], args[1], args[2]); break;
        case 'deleteLetterPreset': res = await mobileSql.mobileDeleteLetterPreset(args[0]); break;
        case 'recordLoreVersion': res = await mobileSql.mobileRecordLoreVersion(args[0], args[1]); break;
        case 'getLoreVersionsAction': res = await mobileSql.mobileGetLoreVersionsAction(args[0]); break;
        case 'rollbackLoreVersionAction': res = await mobileSql.mobileRollbackLoreVersionAction(args[0]); break;
        case 'consolidateLoreEntryAction': res = await mobileAi.mobileConsolidateLoreEntry(args[0]); break;
        case 'createLoreNoteAction': res = await mobileSql.mobileCreateLoreNote(args[0], args[1], args[2]); break;
        case 'deleteLoreNoteAction': res = await mobileSql.mobileDeleteLoreNote(args[0]); break;
        case 'synthesizeInboxAction': res = await mobileAi.mobileSynthesizeInbox(args[0]); break;
        case 'extractLoreAction': res = await mobileAi.mobileExtractLore(args[0]); break;
        case 'expandLoreAction': res = await mobileAi.mobileExpandLore(args[0], args[1]); break;
        case 'refineLoreDraftAction': res = await mobileAi.mobileRefineLoreDraft(args[0], args[1]); break;
        case 'saveLoreEntry': res = await mobileSql.mobileSaveLoreEntry(args[0]); break;
        case 'deleteLoreEntry': res = await mobileSql.mobileDeleteLoreEntry(args[0]); break;
        case 'toggleItemPossession': res = await mobileSql.mobileToggleItemPossession(args[0], args[1]); break;

        // Importer & AI Catalog
        case 'catalogHandbookAction': res = await mobileAi.mobileCatalogHandbook(args[0]); break;
        case 'catalogHandbookNewAction': res = await mobileAi.mobileCatalogHandbookNew(args[0]); break;
        case 'parsePdfAction': res = await mobileAi.mobileParsePdf(args[0], args[1]); break;
        case 'analyzeManualQuestAction': res = await mobileAi.mobileAnalyzeManualQuest(args[0], args[1]); break;
        case 'resetCampaignSystemAction': res = await mobileSql.mobileResetCampaignSystem(args[0], args[1]); break;
        case 'reconstructCompendiumFromCampaignAction': res = await mobileAi.mobileReconstructCompendiumFromCampaign(args[0]); break;

        // Bastions (D&D 2024 DMG Chapter 8)
        case 'getBastionsAction': res = await mobileSql.mobileGetBastions(args[0]); break;
        case 'saveBastionAction': res = await mobileSql.mobileSaveBastion(args[0]); break;
        case 'deleteBastionAction': res = await mobileSql.mobileDeleteBastion(args[0]); break;
        case 'advanceBastionTurnAction': res = await mobileSql.mobileAdvanceBastionTurn(args[0], args[1], args[2]); break;
        case 'generateBastionContentAction': res = await mobileAi.mobileGenerateBastionContent(args[0]); break;

        default:
          return {
            success: false,
            data: null,
            error: `Azione "${action}" non implementata nel motore offline mobile.`,
          } as unknown as T;
      }

      if (
        typeof window !== 'undefined' &&
        MUTATING_ACTIONS_THAT_REFRESH_BOOTSTRAP.has(action)
      ) {
        const isFull = COMPENDIUM_MUTATING_ACTIONS.has(action);
        window.dispatchEvent(new CustomEvent('dnd-data-updated', isFull ? { detail: { full: true } } : undefined));
      }

      return res as unknown as T;
    } catch (err: any) {
      return {
        success: false,
        data: null,
        error: err?.message || `Errore esecuzione locale per "${action}".`,
      } as unknown as T;
    }
  }

  try {
    const postAction = () =>
      fetch('/api/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ action, args }),
      });

    let res = await postAction();
    let rawText = await res.text();
    let parsed: any = null;

    const tryParseJson = (txt: string) => {
      if (!txt || !txt.trim()) return null;
      try {
        return JSON.parse(txt);
      } catch {
        return null;
      }
    };

    parsed = tryParseJson(rawText);

    // Se il dev server o il proxy Cloud Run era in riavvio e ha restituito una pagina HTML, riprova 1 volta dopo 1.2s
    if (!parsed && rawText.trim().startsWith('<')) {
      await new Promise((r) => setTimeout(r, 1200));
      res = await postAction();
      rawText = await res.text();
      parsed = tryParseJson(rawText);
    }

    if (!parsed) {
      const trimmed = rawText.trim();
      const isHtml = trimmed.startsWith('<');
      const snippet = isHtml ? '' : rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
      return {
        success: false,
        data: null,
        error: isHtml
          ? `Il server ha restituito una pagina HTML invece di JSON (HTTP ${res.status}): possibile timeout della richiesta o riavvio del server in corso. Riprova tra qualche secondo.`
          : `Risposta non valida dal server (HTTP ${res.status})${snippet ? `: ${snippet}` : ''}`,
      } as unknown as T;
    }

    if (!res.ok || !parsed?.ok) {
      return {
        success: false,
        data: null,
        error: parsed?.error || `Errore server (HTTP ${res.status})`,
      } as unknown as T;
    }

    const result = parsed.result as T;

    if (
      typeof window !== 'undefined' &&
      MUTATING_ACTIONS_THAT_REFRESH_BOOTSTRAP.has(action) &&
      (result as any)?.success
    ) {
      const isFull = COMPENDIUM_MUTATING_ACTIONS.has(action);
      window.dispatchEvent(new CustomEvent('dnd-data-updated', isFull ? { detail: { full: true } } : undefined));
    }

    return result;
  } catch (err: any) {
    return {
      success: false,
      data: null,
      error: err?.message || 'Errore di rete durante la chiamata al server.',
    } as unknown as T;
  }
}

// Reset Actions
export const resetCampaignSystemAction = (campaignId: string, targets: ResetTargets) =>
  callServerRpc('resetCampaignSystemAction', campaignId, targets);
export const reconstructCompendiumFromCampaignAction = (campaignId: string) =>
  callServerRpc('reconstructCompendiumFromCampaignAction', campaignId);

// System Actions
export const getApiUsageStats = () => callServerRpc('getApiUsageStats');
export const testServiceApiKeyAction = (serviceName: string, candidateKey?: string) =>
  callServerRpc('testServiceApiKeyAction', serviceName, candidateKey);
export const getApiKeysOverviewAction = () => callServerRpc('getApiKeysOverviewAction');
export const saveServiceApiKeyAction = (slot: string, apiKey: string) =>
  callServerRpc('saveServiceApiKeyAction', slot, apiKey);
export const deleteServiceApiKeyAction = (slot: string) =>
  callServerRpc('deleteServiceApiKeyAction', slot);
export const restoreEnvApiKeyAction = (slot: string) =>
  callServerRpc('restoreEnvApiKeyAction', slot);
export const clearApiUsageErrorsAction = (serviceName?: string) =>
  callServerRpc('clearApiUsageErrorsAction', serviceName);
export const getSectionAiModelsConfigAction = () =>
  callServerRpc('getSectionAiModelsConfigAction');
export const saveSectionAiModelsConfigAction = (sectionModels: Record<string, string>) =>
  callServerRpc('saveSectionAiModelsConfigAction', sectionModels);
export const getAiModelConfigAction = () => callServerRpc('getAiModelConfigAction');
export const saveAiModelConfigAction = (modelName: string) =>
  callServerRpc('saveAiModelConfigAction', modelName);
export const setAppSettingAction = (key: string, value: string) =>
  callServerRpc('setAppSettingAction', key, value);
export const getAppSettingAction = (key: string, defaultValue: string = '') =>
  callServerRpc('getAppSettingAction', key, defaultValue);
export const addCustomAiModelAction = (modelId: string, label?: string, description?: string) =>
  callServerRpc('addCustomAiModelAction', modelId, label, description);
export const deleteAiModelAction = (modelId: string) =>
  callServerRpc('deleteAiModelAction', modelId);
export const resetAiModelsListAction = () => callServerRpc('resetAiModelsListAction');
export const testAiModelAction = (modelName: string) =>
  callServerRpc('testAiModelAction', modelName);
export const getAiModelsDiscoveryStateAction = () =>
  callServerRpc('getAiModelsDiscoveryStateAction');
export const setAiModelsAutoCheckAction = (enabled: boolean) =>
  callServerRpc('setAiModelsAutoCheckAction', enabled);
export const checkNewAiModelsAction = (options?: {
  includePreview?: boolean;
  includeDismissed?: boolean;
}) => callServerRpc('checkNewAiModelsAction', options);
export const integrateDiscoveredAiModelsAction = (
  selectedModels: Array<{
    id: string;
    label?: string;
    description?: string;
    badge?: string;
    badgeVariant?: 'default' | 'secondary' | 'outline' | 'destructive';
    category?: 'recommended' | 'current' | 'pointer' | 'legacy' | 'custom' | 'text' | 'vision' | 'fast' | 'pro';
  }>
) => callServerRpc('integrateDiscoveredAiModelsAction', selectedModels);
export const dismissDiscoveredAiModelsAction = (
  modelIds: string[],
  mode: 'dismiss' | 'restore_all' = 'dismiss'
) => callServerRpc('dismissDiscoveredAiModelsAction', modelIds, mode);
export const getAllSystemPrompts = () => callServerRpc('getAllSystemPrompts');
export const updateSystemPrompt = (slug: string, content: string) =>
  callServerRpc('updateSystemPrompt', slug, content);
export const resetSystemPrompt = (slug: string) =>
  callServerRpc('resetSystemPrompt', slug);
export const formatAllSavedTextsAction = (campaignId?: string) =>
  callServerRpc('formatAllSavedTextsAction', campaignId);
export const getSystemSettings = (): Promise<Record<string, string>> =>
  callServerRpc('getSystemSettings');
export const saveSystemSetting = (key: string, value: string) =>
  callServerRpc('saveSystemSetting', key, value);
export const getSystemSettingAction = (key: string) =>
  callServerRpc('getSystemSettingAction', key);
export const saveSystemSettingAction = (key: string, value: any) =>
  callServerRpc('saveSystemSettingAction', key, value);
export const getChatMessagesAction = () => callServerRpc('getChatMessagesAction');
export const saveChatMessageAction = (content: string, sender: string) =>
  callServerRpc('saveChatMessageAction', content, sender);
export const askOracoloAi = (prompt: string, history: { role: 'user' | 'model'; text: any }[], campaignId?: string) =>
  callServerRpc('askOracoloAi', prompt, history, campaignId);
export const registerDeviceAction = (
  id: string,
  name: string,
  campaignId?: string,
  clientIp?: string,
  clientNetwork?: string,
  mode?: 'master' | 'player' | 'isola',
  characterName?: string,
  assignedPcId?: string
) =>
  callServerRpc('registerDeviceAction', id, name, campaignId, clientIp, clientNetwork, mode, characterName, assignedPcId);
export const getDevicesAction = () => callServerRpc('getDevicesAction');
export const updateDeviceConfigAction = (id: string, config: any) =>
  callServerRpc('updateDeviceConfigAction', id, config);
export const setDeviceRoleAction = (id: string, role: 'master' | 'player' | 'isola') =>
  callServerRpc('setDeviceRoleAction', id, role);
export const unlockDeviceToMasterAction = (id: string, pin?: string) =>
  callServerRpc('unlockDeviceToMasterAction', id, pin);
export const deleteDeviceAction = (id: string) =>
  callServerRpc('deleteDeviceAction', id);
export const sendWhisperAction = (params: {
  id?: string;
  campaignId?: string | null;
  targetDeviceId?: string | null;
  targetDeviceIds?: string[];
  targetPcName?: string | null;
  senderDeviceId?: string | null;
  senderRole?: 'master' | 'player';
  senderName?: string;
  content: string;
}) => callServerRpc('sendWhisperAction', params);
export const getWhispersAction = (deviceId: string, campaignId?: string, role?: 'master' | 'player') =>
  callServerRpc('getWhispersAction', deviceId, campaignId, role);
export const markWhispersReadAction = (deviceId: string, messageIds?: string[], peerDeviceId?: string) =>
  callServerRpc('markWhispersReadAction', deviceId, messageIds, peerDeviceId);
export const runVacuumAction = () => callServerRpc('runVacuumAction');
export const getAiLogsAction = () => callServerRpc('getAiLogsAction');
export const clearAiLogsAction = () => callServerRpc('clearAiLogsAction');
export const consolidateAllDataToDbAction = () =>
  callServerRpc('consolidateAllDataToDbAction');
export const getBackupData = () => callServerRpc('getBackupData');
export const getAssetsBackup = () => callServerRpc('getAssetsBackup');
export const restoreBackupData = (backupData: any) =>
  callServerRpc('restoreBackupData', backupData);
export const getSystemStatus = () => callServerRpc('getSystemStatus');
export const reorderModelsAction = (orderedIds: string[]) => callServerRpc('reorderModelsAction', orderedIds);
export const getSyncPairingInfoAction = () => callServerRpc('getSyncPairingInfoAction');
export const regenerateSyncTokenAction = () => callServerRpc('regenerateSyncTokenAction');
export const getServerNetworkConfigAction = () => callServerRpc('getServerNetworkConfigAction');
export const saveServerNetworkConfigAction = (localUrl: string, externalUrl: string) =>
  callServerRpc('saveServerNetworkConfigAction', localUrl, externalUrl);

// Asset Actions
export const listAssetFilesAction = () => callServerRpc('listAssetFilesAction');
export const deleteAssetFileAction = (fileName: string) =>
  callServerRpc('deleteAssetFileAction', fileName);
export const deleteAllAssetFilesAction = (type?: 'user' | 'compendium') =>
  callServerRpc('deleteAllAssetFilesAction', type);
export const findOrphanAssetsAction = () => callServerRpc('findOrphanAssetsAction');
export const cleanOrphanAssetsAction = () => callServerRpc('cleanOrphanAssetsAction');

// Campaign Actions
export const createCampaign = (data: { name: string; setting: string; description?: string | null }) =>
  callServerRpc('createCampaign', data);
export const updateCampaignInfo = (campaignId: string, name: string, setting: string) =>
  callServerRpc('updateCampaignInfo', campaignId, name, setting);
export const deleteCampaign = (campaignId: string) =>
  callServerRpc('deleteCampaign', campaignId);
export const getStoryArcs = (campaignId: string) =>
  callServerRpc('getStoryArcs', campaignId);
export const updateStoryArc = (arcId: string, title: string, summary: string, worldImpact: string) =>
  callServerRpc('updateStoryArc', arcId, title, summary, worldImpact);
export const deleteStoryArc = (arcId: string) =>
  callServerRpc('deleteStoryArc', arcId);
export const updateActiveArcInfo = (campaignId: string, arcId: string, title: string, label: string) =>
  callServerRpc('updateActiveArcInfo', campaignId, arcId, title, label);
export const archiveActiveArc = (campaignId: string, arcId: string) =>
  callServerRpc('archiveActiveArc', campaignId, arcId);
export const getArchiveSessions = (arcId: string) =>
  callServerRpc('getArchiveSessions', arcId);
export const confirmSession = (sessionData: any, campaignId: string) =>
  callServerRpc('confirmSession', sessionData, campaignId);
export const createSession = (sessionData: any) =>
  callServerRpc('createSession', sessionData);
export const importSession = (notes: string, title: string, campaignId: string, sessionNumber: number) =>
  callServerRpc('importSession', notes, title, campaignId, sessionNumber);
export const generateNextSession = (...args: any[]) =>
  callServerRpc('generateNextSession', ...args);
export const updateSessionMetadata = (sessionId: string, title: string, num: number) =>
  callServerRpc('updateSessionMetadata', sessionId, title, num);
export const updateSessionTitle = (sessionId: string, title: string) =>
  callServerRpc('updateSessionTitle', sessionId, title);
export const updateSessionNumber = (sessionId: string, num: number) =>
  callServerRpc('updateSessionNumber', sessionId, num);
export const updateSessionNotes = (sessionId: string, newNotes: string) =>
  callServerRpc('updateSessionNotes', sessionId, newNotes);
export const updateSessionXp = (sessionId: string, xp: number) =>
  callServerRpc('updateSessionXp', sessionId, xp);
export const toggleSessionReadStatus = (sessionId: string) =>
  callServerRpc('toggleSessionReadStatus', sessionId);
export const deleteSession = (sessionId: string) =>
  callServerRpc('deleteSession', sessionId);
export const reorderSessions = (orderedIds: string[]) =>
  callServerRpc('reorderSessions', orderedIds);
export const resyncSessionNumbers = (campaignId: string) =>
  callServerRpc('resyncSessionNumbers', campaignId);
export const archiveSingleSession = (sessionId: string) =>
  callServerRpc('archiveSingleSession', sessionId);
export const generateGranularQuestAction = (...args: any[]) =>
  callServerRpc('generateGranularQuestAction', ...args);
export const assignQuestXpToCharacters = (campaignId: string, awards: any[]) =>
  callServerRpc('assignQuestXpToCharacters', campaignId, awards);
export const initializeAiSummary = (campaignId: string) =>
  callServerRpc('initializeAiSummary', campaignId);
export const summarizeCampaign = (campaignId: string) =>
  callServerRpc('summarizeCampaign', campaignId);
export const generateArcSummaryAction = (arcId: string, sessionIds: string[]) =>
  callServerRpc('generateArcSummaryAction', arcId, sessionIds);
export const scanSessionForLoot = (sessionId: string) =>
  callServerRpc('scanSessionForLoot', sessionId);
export const getSessionLoot = (sessionId: string) =>
  callServerRpc('getSessionLoot', sessionId);
export const clearSessionLoot = (sessionId: string) =>
  callServerRpc('clearSessionLoot', sessionId);
export const quickSaveRewardAction = (...args: any[]) =>
  callServerRpc('quickSaveRewardAction', ...args);
export const updateReward = (...args: any[]) => callServerRpc('updateReward', ...args);
export const deleteReward = (id: string) => callServerRpc('deleteReward', id);
export const linkExistingQuestsToEntitiesAction = (campaignId: string, sessionId?: string) =>
  callServerRpc('linkExistingQuestsToEntitiesAction', campaignId, sessionId);

// Character Actions
export const savePlayerCharacter = (pc: any) =>
  callServerRpc('savePlayerCharacter', pc);
export const deletePlayerCharacter = (id: string) =>
  callServerRpc('deletePlayerCharacter', id);
export const getCharacterHistory = (charId: string) =>
  callServerRpc('getCharacterHistory', charId);
export const updateCharacterEvent = (eventId: string, description: string) =>
  callServerRpc('updateCharacterEvent', eventId, description);
export const deleteCharacterEvent = (eventId: string) =>
  callServerRpc('deleteCharacterEvent', eventId);
export const reorderCharacterEvents = (orderedIds: string[]) =>
  callServerRpc('reorderCharacterEvents', orderedIds);
export const migrateOldCharacters = (campaignId: string, oldData: string) =>
  callServerRpc('migrateOldCharacters', campaignId, oldData);
export const getCharacterBackpackItems = (characterId: string) =>
  callServerRpc('getCharacterBackpackItems', characterId);
export const saveCharacterBackpackItem = (item: any) =>
  callServerRpc('saveCharacterBackpackItem', item);
export const deleteCharacterBackpackItem = (itemId: string) =>
  callServerRpc('deleteCharacterBackpackItem', itemId);
export const sendItemToCharacterBackpack = (campaignId: string, characterId: string, item: any) =>
  callServerRpc('sendItemToCharacterBackpack', campaignId, characterId, item);
export const applyStarterKitToCharacter = (campaignId: string, characterId: string, customItems?: any[]) =>
  callServerRpc('applyStarterKitToCharacter', campaignId, characterId, customItems);

// Compendium Actions
export const saveMagicItem = (item: any) => callServerRpc('saveMagicItem', item);
export const deleteMagicItem = (id: string) => callServerRpc('deleteMagicItem', id);
export const saveMonster = (monster: any) => callServerRpc('saveMonster', monster);
export const checkIfMonsterExists = (name: string, campaignId: string) =>
  callServerRpc('checkIfMonsterExists', name, campaignId);
export const checkIfItemExists = (name: string, campaignId: string) =>
  callServerRpc('checkIfItemExists', name, campaignId);
export const checkIfSpellExists = (name: string, campaignId: string) =>
  callServerRpc('checkIfSpellExists', name, campaignId);
export const checkIfSkillExists = (name: string, campaignId: string) =>
  callServerRpc('checkIfSkillExists', name, campaignId);
export const deleteMonster = (idOrName: string, monsterName?: string, campaignId?: string) =>
  callServerRpc('deleteMonster', idOrName, monsterName, campaignId);
export const saveSpell = (spell: any) => callServerRpc('saveSpell', spell);
export const deleteSpell = (id: string) => callServerRpc('deleteSpell', id);
export const saveSkill = (skill: any) => callServerRpc('saveSkill', skill);
export const deleteSkill = (id: string) => callServerRpc('deleteSkill', id);
export const bulkImportAction = (campaignId: string, data: any) =>
  callServerRpc('bulkImportAction', campaignId, data);
export const getHomebrewRules = (campaignId: string) =>
  callServerRpc('getHomebrewRules', campaignId);
export const saveHomebrewRule = (rule: any) => callServerRpc('saveHomebrewRule', rule);
export const deleteHomebrewRule = (id: string) => callServerRpc('deleteHomebrewRule', id);
export const toggleHomebrewRule = (id: string, isActive?: boolean) =>
  callServerRpc('toggleHomebrewRule', id, isActive);
export const saveCustomMonsterAction = (monster: any) =>
  callServerRpc('saveCustomMonsterAction', monster);
export const saveWeapon = (weapon: any) => callServerRpc('saveWeapon', weapon);
export const saveArmor = (armor: any) => callServerRpc('saveArmor', armor);
export const getSystemRulesAction = (...args: any[]) =>
  callServerRpc('getSystemRulesAction', ...args);
export const importSystemRuleAction = (...args: any[]) =>
  callServerRpc('importSystemRuleAction', ...args);
export const importSystemRulesAction = (...args: any[]) =>
  callServerRpc('importSystemRulesAction', ...args);
export const importSystemMonsterAction = (...args: any[]) =>
  callServerRpc('importSystemMonsterAction', ...args);
export const importSystemSpellAction = (...args: any[]) =>
  callServerRpc('importSystemSpellAction', ...args);
export const importSystemItemAction = (...args: any[]) =>
  callServerRpc('importSystemItemAction', ...args);
export const bulkSaveImportedContentAction = (...args: any[]) =>
  callServerRpc('bulkSaveImportedContentAction', ...args);
export const deleteSystemRuleAction = (...args: any[]) =>
  callServerRpc('deleteSystemRuleAction', ...args);
export const deleteSystemChapterAction = (...args: any[]) =>
  callServerRpc('deleteSystemChapterAction', ...args);
export const clearSystemRulesAction = (...args: any[]) =>
  callServerRpc('clearSystemRulesAction', ...args);

// World Actions
export const getAllWorldLocationsAction = (campaignId?: string) =>
  callServerRpc('getAllWorldLocationsAction', campaignId);
export const saveWorldLocation = (...args: any[]) =>
  callServerRpc('saveWorldLocation', ...args);
export const deleteWorldLocation = (id: string) =>
  callServerRpc('deleteWorldLocation', id);
export const getWorldLocationsAction = (campaignId?: string) =>
  callServerRpc('getWorldLocationsAction', campaignId);
export const generateLocationAction = (...args: any[]) =>
  callServerRpc('generateLocationAction', ...args);
export const generateMapAction = (...args: any[]) =>
  callServerRpc('generateMapAction', ...args);
export const suggestStoryMapsAction = (...args: any[]) =>
  callServerRpc('suggestStoryMapsAction', ...args);
export const getCampaignMapsAction = (campaignId?: string, sessionId?: string) =>
  callServerRpc('getCampaignMapsAction', campaignId, sessionId);
export const saveCampaignMapAction = (data: any) =>
  callServerRpc('saveCampaignMapAction', data);
export const linkCampaignMapToSessionAction = (mapId: string, sessionId: string | null) =>
  callServerRpc('linkCampaignMapToSessionAction', mapId, sessionId);
export const deleteCampaignMapAction = (id: string) =>
  callServerRpc('deleteCampaignMapAction', id);
export const generateNpcAction = (...args: any[]) =>
  callServerRpc('generateNpcAction', ...args);
export const getNpcSummary = (campaignId: string) =>
  callServerRpc('getNpcSummary', campaignId);
export const updateNpcIdentityAction = (...args: any[]) =>
  callServerRpc('updateNpcIdentityAction', ...args);
export const deepNpcElaborationAction = (...args: any[]) =>
  callServerRpc('deepNpcElaborationAction', ...args);
export const saveNpc = (...args: any[]) => callServerRpc('saveNpc', ...args);
export const deleteNpc = (id: string) => callServerRpc('deleteNpc', id);
export const getCampaignNpcsAction = (campaignId: string) =>
  callServerRpc('getCampaignNpcsAction', campaignId);
export const generateShopAction = (...args: any[]) =>
  callServerRpc('generateShopAction', ...args);
export const saveShop = (...args: any[]) => callServerRpc('saveShop', ...args);
export const deleteShop = (id: string) => callServerRpc('deleteShop', id);
export const generateCombatAction = (...args: any[]) =>
  callServerRpc('generateCombatAction', ...args);
export const saveCombat = (...args: any[]) => callServerRpc('saveCombat', ...args);
export const deleteCombat = (id: string) => callServerRpc('deleteCombat', id);
export const generateTreasureAction = (...args: any[]) =>
  callServerRpc('generateTreasureAction', ...args);
export const quickImprovAction = (...args: any[]) =>
  callServerRpc('quickImprovAction', ...args);
export const generateQuickQuestAction = (...args: any[]) =>
  callServerRpc('generateQuickQuestAction', ...args);
export const saveLetterPreset = (...args: any[]) =>
  callServerRpc('saveLetterPreset', ...args);
export const deleteLetterPreset = (id: string) =>
  callServerRpc('deleteLetterPreset', id);
export const recordLoreVersion = (...args: any[]) =>
  callServerRpc('recordLoreVersion', ...args);
export const getLoreVersionsAction = (entryId: string) =>
  callServerRpc('getLoreVersionsAction', entryId);
export const rollbackLoreVersionAction = (versionId: string) =>
  callServerRpc('rollbackLoreVersionAction', versionId);
export const consolidateLoreEntryAction = (...args: any[]) =>
  callServerRpc('consolidateLoreEntryAction', ...args);
export const createLoreNoteAction = (...args: any[]) =>
  callServerRpc('createLoreNoteAction', ...args);
export const deleteLoreNoteAction = (noteId: string) =>
  callServerRpc('deleteLoreNoteAction', noteId);
export const synthesizeInboxAction = (...args: any[]) =>
  callServerRpc('synthesizeInboxAction', ...args);
export const extractLoreAction = (...args: any[]) =>
  callServerRpc('extractLoreAction', ...args);
export const expandLoreAction = (...args: any[]) =>
  callServerRpc('expandLoreAction', ...args);
export const refineLoreDraftAction = (...args: any[]) =>
  callServerRpc('refineLoreDraftAction', ...args);
export const saveLoreEntry = (...args: any[]) =>
  callServerRpc('saveLoreEntry', ...args);
export const deleteLoreEntry = (id: string) => callServerRpc('deleteLoreEntry', id);
export const toggleItemPossession = (campaignId: string, itemName: string) =>
  callServerRpc('toggleItemPossession', campaignId, itemName);

// Importer & PDF Actions
export const catalogHandbookAction = (...args: any[]) =>
  callServerRpc('catalogHandbookAction', ...args);
export const catalogHandbookNewAction = (...args: any[]) =>
  callServerRpc('catalogHandbookNewAction', ...args);
export const parsePdfAction = (base64Data: string, mimeType: string = 'application/pdf') =>
  callServerRpc('parsePdfAction', base64Data, mimeType);
export const uploadGenericImage = (base64Data: string, prefix?: string) =>
  callServerRpc('uploadGenericImage', base64Data, prefix);
export const relinkImagesAction = () => callServerRpc('relinkImagesAction');
export const uploadCardBackground = (...args: any[]) =>
  callServerRpc('uploadCardBackground', ...args);
export const uploadBatchImages = (images: any[]) =>
  callServerRpc('uploadBatchImages', images);
export const deleteAssetAction = (fileName: string) =>
  callServerRpc('deleteAssetAction', fileName);
export const listAssetsAction = () => callServerRpc('listAssetsAction');
export const analyzeManualQuestAction = (...args: any[]) =>
  callServerRpc('analyzeManualQuestAction', ...args);

// Bastions (D&D 2024 DMG Chapter 8)
export const getBastionsAction = (campaignId: string) =>
  callServerRpc('getBastionsAction', campaignId);
export const saveBastionAction = (input: any) =>
  callServerRpc('saveBastionAction', input);
export const deleteBastionAction = (id: string) =>
  callServerRpc('deleteBastionAction', id);
export const advanceBastionTurnAction = (
  bastionId: string,
  mode: 'orders' | 'maintain',
  options?: { customRoll?: number; ordersByInstance?: Record<string, { order: string; notes?: string }> }
) => callServerRpc('advanceBastionTurnAction', bastionId, mode, options);
export const generateBastionContentAction = (input: {
  campaignId?: string;
  mode: 'event' | 'facility' | 'overview';
  bastionName: string;
  ownerName: string;
  characterLevel?: number;
  locationName?: string;
  facilityName?: string;
  eventTitle?: string;
  eventMechanics?: string;
  customPrompt?: string;
  selectedModel?: string;
}) => callServerRpc('generateBastionContentAction', input);



