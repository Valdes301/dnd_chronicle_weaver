'use server';

import * as systemActions from './actions/system';
import * as campaignActions from './actions/campaigns';
import * as characterActions from './actions/characters';
import * as compendiumActions from './actions/compendium';
import * as worldActions from './actions/world';
import * as importerActions from './actions/importer';
import * as resetActions from './actions/system-reset';
import * as assetActions from './actions/assets';

export type { CatalogRouterInput as CatalogHandbookNewInput } from '@/lib/types';
export type { ResetTargets } from './actions/system-reset';

// Reset Actions
export async function resetCampaignSystemAction(...args: Parameters<typeof resetActions.resetCampaignSystemAction>) { return resetActions.resetCampaignSystemAction(...args); }
export async function reconstructCompendiumFromCampaignAction(...args: Parameters<typeof resetActions.reconstructCompendiumFromCampaignAction>) { return resetActions.reconstructCompendiumFromCampaignAction(...args); }

// System Actions
export async function getApiUsageStats(...args: Parameters<typeof systemActions.getApiUsageStats>) { return systemActions.getApiUsageStats(...args); }
export async function testServiceApiKeyAction(...args: Parameters<typeof systemActions.testServiceApiKeyAction>) { return systemActions.testServiceApiKeyAction(...args); }
export async function getApiKeysOverviewAction(...args: Parameters<typeof systemActions.getApiKeysOverviewAction>) { return systemActions.getApiKeysOverviewAction(...args); }
export async function saveServiceApiKeyAction(...args: Parameters<typeof systemActions.saveServiceApiKeyAction>) { return systemActions.saveServiceApiKeyAction(...args); }
export async function deleteServiceApiKeyAction(...args: Parameters<typeof systemActions.deleteServiceApiKeyAction>) { return systemActions.deleteServiceApiKeyAction(...args); }
export async function restoreEnvApiKeyAction(...args: Parameters<typeof systemActions.restoreEnvApiKeyAction>) { return systemActions.restoreEnvApiKeyAction(...args); }
export async function clearApiUsageErrorsAction(...args: Parameters<typeof systemActions.clearApiUsageErrorsAction>) { return systemActions.clearApiUsageErrorsAction(...args); }
export async function getSectionAiModelsConfigAction(...args: Parameters<typeof systemActions.getSectionAiModelsConfigAction>) { return systemActions.getSectionAiModelsConfigAction(...args); }
export async function saveSectionAiModelsConfigAction(...args: Parameters<typeof systemActions.saveSectionAiModelsConfigAction>) { return systemActions.saveSectionAiModelsConfigAction(...args); }
export async function getAiModelConfigAction(...args: Parameters<typeof systemActions.getAiModelConfigAction>) { return systemActions.getAiModelConfigAction(...args); }
export async function saveAiModelConfigAction(...args: Parameters<typeof systemActions.saveAiModelConfigAction>) { return systemActions.saveAiModelConfigAction(...args); }
export async function setAppSettingAction(...args: Parameters<typeof systemActions.setAppSettingAction>) { return systemActions.setAppSettingAction(...args); }
export async function getAppSettingAction(...args: Parameters<typeof systemActions.getAppSettingAction>) { return systemActions.getAppSettingAction(...args); }
export async function addCustomAiModelAction(...args: Parameters<typeof systemActions.addCustomAiModelAction>) { return systemActions.addCustomAiModelAction(...args); }
export async function deleteAiModelAction(...args: Parameters<typeof systemActions.deleteAiModelAction>) { return systemActions.deleteAiModelAction(...args); }
export async function resetAiModelsListAction(...args: Parameters<typeof systemActions.resetAiModelsListAction>) { return systemActions.resetAiModelsListAction(...args); }
export async function testAiModelAction(...args: Parameters<typeof systemActions.testAiModelAction>) { return systemActions.testAiModelAction(...args); }
export async function getAllSystemPrompts(...args: Parameters<typeof systemActions.getAllSystemPrompts>) { return systemActions.getAllSystemPrompts(...args); }
export async function updateSystemPrompt(...args: Parameters<typeof systemActions.updateSystemPrompt>) { return systemActions.updateSystemPrompt(...args); }
export async function resetSystemPrompt(...args: Parameters<typeof systemActions.resetSystemPrompt>) { return systemActions.resetSystemPrompt(...args); }
export async function formatAllSavedTextsAction(...args: Parameters<typeof systemActions.formatAllSavedTextsAction>) { return systemActions.formatAllSavedTextsAction(...args); }
export async function getSystemSettings(...args: Parameters<typeof systemActions.getSystemSettings>) { return systemActions.getSystemSettings(...args); }
export async function saveSystemSetting(...args: Parameters<typeof systemActions.saveSystemSetting>) { return systemActions.saveSystemSetting(...args); }
export async function getSystemSettingAction(...args: Parameters<typeof systemActions.getSystemSettingAction>) { return systemActions.getSystemSettingAction(...args); }
export async function saveSystemSettingAction(...args: Parameters<typeof systemActions.saveSystemSettingAction>) { return systemActions.saveSystemSettingAction(...args); }
export async function getChatMessagesAction(...args: Parameters<typeof systemActions.getChatMessagesAction>) { return systemActions.getChatMessagesAction(...args); }
export async function saveChatMessageAction(...args: Parameters<typeof systemActions.saveChatMessageAction>) { return systemActions.saveChatMessageAction(...args); }
export async function askOracoloAi(...args: Parameters<typeof systemActions.askOracoloAi>) { return systemActions.askOracoloAi(...args); }
export async function registerDeviceAction(...args: Parameters<typeof systemActions.registerDeviceAction>) { return systemActions.registerDeviceAction(...args); }
export async function getDevicesAction(...args: Parameters<typeof systemActions.getDevicesAction>) { return systemActions.getDevicesAction(...args); }
export async function updateDeviceConfigAction(...args: Parameters<typeof systemActions.updateDeviceConfigAction>) { return systemActions.updateDeviceConfigAction(...args); }
export async function setDeviceRoleAction(...args: Parameters<typeof systemActions.setDeviceRoleAction>) { return systemActions.setDeviceRoleAction(...args); }
export async function unlockDeviceToMasterAction(...args: Parameters<typeof systemActions.unlockDeviceToMasterAction>) { return systemActions.unlockDeviceToMasterAction(...args); }
export async function deleteDeviceAction(...args: Parameters<typeof systemActions.deleteDeviceAction>) { return systemActions.deleteDeviceAction(...args); }
export async function runVacuumAction(...args: Parameters<typeof systemActions.runVacuumAction>) { return systemActions.runVacuumAction(...args); }
export async function getAiLogsAction(...args: Parameters<typeof systemActions.getAiLogsAction>) { return systemActions.getAiLogsAction(...args); }
export async function clearAiLogsAction(...args: Parameters<typeof systemActions.clearAiLogsAction>) { return systemActions.clearAiLogsAction(...args); }
export async function consolidateAllDataToDbAction(...args: Parameters<typeof systemActions.consolidateAllDataToDbAction>) { return systemActions.consolidateAllDataToDbAction(...args); }
export async function getBackupData(...args: Parameters<typeof systemActions.getBackupData>) { return systemActions.getBackupData(...args); }
export async function getAssetsBackup(...args: Parameters<typeof systemActions.getAssetsBackup>) { return systemActions.getAssetsBackup(...args); }
export async function restoreBackupData(...args: Parameters<typeof systemActions.restoreBackupData>) { return systemActions.restoreBackupData(...args); }
export async function getSystemStatus(...args: Parameters<typeof systemActions.getSystemStatus>) { return systemActions.getSystemStatus(...args); }

// Asset Actions
export async function listAssetFilesAction(...args: Parameters<typeof assetActions.listAssetFilesAction>) { return assetActions.listAssetFilesAction(...args); }
export async function deleteAssetFileAction(...args: Parameters<typeof assetActions.deleteAssetFileAction>) { return assetActions.deleteAssetFileAction(...args); }
export async function deleteAllAssetFilesAction(...args: Parameters<typeof assetActions.deleteAllAssetFilesAction>) { return assetActions.deleteAllAssetFilesAction(...args); }
export async function findOrphanAssetsAction(...args: Parameters<typeof assetActions.findOrphanAssetsAction>) { return assetActions.findOrphanAssetsAction(...args); }
export async function cleanOrphanAssetsAction(...args: Parameters<typeof assetActions.cleanOrphanAssetsAction>) { return assetActions.cleanOrphanAssetsAction(...args); }

// Campaign Actions
export async function createCampaign(...args: Parameters<typeof campaignActions.createCampaign>) { return campaignActions.createCampaign(...args); }
export async function updateCampaignInfo(...args: Parameters<typeof campaignActions.updateCampaignInfo>) { return campaignActions.updateCampaignInfo(...args); }
export async function deleteCampaign(...args: Parameters<typeof campaignActions.deleteCampaign>) { return campaignActions.deleteCampaign(...args); }
export async function getStoryArcs(...args: Parameters<typeof campaignActions.getStoryArcs>) { return campaignActions.getStoryArcs(...args); }
export async function updateStoryArc(...args: Parameters<typeof campaignActions.updateStoryArc>) { return campaignActions.updateStoryArc(...args); }
export async function deleteStoryArc(...args: Parameters<typeof campaignActions.deleteStoryArc>) { return campaignActions.deleteStoryArc(...args); }
export async function updateActiveArcInfo(...args: Parameters<typeof campaignActions.updateActiveArcInfo>) { return campaignActions.updateActiveArcInfo(...args); }
export async function archiveActiveArc(...args: Parameters<typeof campaignActions.archiveActiveArc>) { return campaignActions.archiveActiveArc(...args); }
export async function getArchiveSessions(...args: Parameters<typeof campaignActions.getArchiveSessions>) { return campaignActions.getArchiveSessions(...args); }
export async function confirmSession(...args: Parameters<typeof campaignActions.confirmSession>) { return campaignActions.confirmSession(...args); }
export async function createSession(...args: Parameters<typeof campaignActions.createSession>) { return campaignActions.createSession(...args); }
export async function importSession(...args: Parameters<typeof campaignActions.importSession>) { return campaignActions.importSession(...args); }
export async function generateNextSession(...args: Parameters<typeof campaignActions.generateNextSession>) { return campaignActions.generateNextSession(...args); }
export async function updateSessionMetadata(...args: Parameters<typeof campaignActions.updateSessionMetadata>) { return campaignActions.updateSessionMetadata(...args); }
export async function updateSessionTitle(...args: Parameters<typeof campaignActions.updateSessionTitle>) { return campaignActions.updateSessionTitle(...args); }
export async function updateSessionNumber(...args: Parameters<typeof campaignActions.updateSessionNumber>) { return campaignActions.updateSessionNumber(...args); }
export async function updateSessionNotes(...args: Parameters<typeof campaignActions.updateSessionNotes>) { return campaignActions.updateSessionNotes(...args); }
export async function updateSessionXp(...args: Parameters<typeof campaignActions.updateSessionXp>) { return campaignActions.updateSessionXp(...args); }
export async function toggleSessionReadStatus(...args: Parameters<typeof campaignActions.toggleSessionReadStatus>) { return campaignActions.toggleSessionReadStatus(...args); }
export async function deleteSession(...args: Parameters<typeof campaignActions.deleteSession>) { return campaignActions.deleteSession(...args); }
export async function reorderSessions(...args: Parameters<typeof campaignActions.reorderSessions>) { return campaignActions.reorderSessions(...args); }
export async function resyncSessionNumbers(...args: Parameters<typeof campaignActions.resyncSessionNumbers>) { return campaignActions.resyncSessionNumbers(...args); }
export async function archiveSingleSession(...args: Parameters<typeof campaignActions.archiveSingleSession>) { return campaignActions.archiveSingleSession(...args); }
export async function generateGranularQuestAction(...args: Parameters<typeof campaignActions.generateGranularQuestAction>) { return campaignActions.generateGranularQuestAction(...args); }
export async function assignQuestXpToCharacters(...args: Parameters<typeof campaignActions.assignQuestXpToCharacters>) { return campaignActions.assignQuestXpToCharacters(...args); }
export async function initializeAiSummary(...args: Parameters<typeof campaignActions.initializeAiSummary>) { return campaignActions.initializeAiSummary(...args); }
export async function summarizeCampaign(...args: Parameters<typeof campaignActions.summarizeCampaign>) { return campaignActions.summarizeCampaign(...args); }
export async function generateArcSummaryAction(...args: Parameters<typeof campaignActions.generateArcSummaryAction>) { return campaignActions.generateArcSummaryAction(...args); }
export async function scanSessionForLoot(...args: Parameters<typeof campaignActions.scanSessionForLoot>) { return campaignActions.scanSessionForLoot(...args); }
export async function getSessionLoot(...args: Parameters<typeof campaignActions.getSessionLoot>) { return campaignActions.getSessionLoot(...args); }
export async function clearSessionLoot(...args: Parameters<typeof campaignActions.clearSessionLoot>) { return campaignActions.clearSessionLoot(...args); }
export async function quickSaveRewardAction(...args: Parameters<typeof campaignActions.quickSaveRewardAction>) { return campaignActions.quickSaveRewardAction(...args); }
export async function updateReward(...args: Parameters<typeof campaignActions.updateReward>) { return campaignActions.updateReward(...args); }
export async function deleteReward(...args: Parameters<typeof campaignActions.deleteReward>) { return campaignActions.deleteReward(...args); }
export async function linkExistingQuestsToEntitiesAction(...args: Parameters<typeof campaignActions.linkExistingQuestsToEntitiesAction>) { return campaignActions.linkExistingQuestsToEntitiesAction(...args); }

// Character Actions
export async function savePlayerCharacter(...args: Parameters<typeof characterActions.savePlayerCharacter>) { return characterActions.savePlayerCharacter(...args); }
export async function deletePlayerCharacter(...args: Parameters<typeof characterActions.deletePlayerCharacter>) { return characterActions.deletePlayerCharacter(...args); }
export async function getCharacterHistory(...args: Parameters<typeof characterActions.getCharacterHistory>) { return characterActions.getCharacterHistory(...args); }
export async function updateCharacterEvent(...args: Parameters<typeof characterActions.updateCharacterEvent>) { return characterActions.updateCharacterEvent(...args); }
export async function deleteCharacterEvent(...args: Parameters<typeof characterActions.deleteCharacterEvent>) { return characterActions.deleteCharacterEvent(...args); }
export async function reorderCharacterEvents(...args: Parameters<typeof characterActions.reorderCharacterEvents>) { return characterActions.reorderCharacterEvents(...args); }
export async function migrateOldCharacters(...args: Parameters<typeof characterActions.migrateOldCharacters>) { return characterActions.migrateOldCharacters(...args); }
export async function getCharacterBackpackItems(...args: Parameters<typeof characterActions.getCharacterBackpackItems>) { return characterActions.getCharacterBackpackItems(...args); }
export async function saveCharacterBackpackItem(...args: Parameters<typeof characterActions.saveCharacterBackpackItem>) { return characterActions.saveCharacterBackpackItem(...args); }
export async function deleteCharacterBackpackItem(...args: Parameters<typeof characterActions.deleteCharacterBackpackItem>) { return characterActions.deleteCharacterBackpackItem(...args); }
export async function sendItemToCharacterBackpack(...args: Parameters<typeof characterActions.sendItemToCharacterBackpack>) { return characterActions.sendItemToCharacterBackpack(...args); }
export async function applyStarterKitToCharacter(...args: Parameters<typeof characterActions.applyStarterKitToCharacter>) { return characterActions.applyStarterKitToCharacter(...args); }

// Compendium Actions
export async function saveMagicItem(...args: Parameters<typeof compendiumActions.saveMagicItem>) { return compendiumActions.saveMagicItem(...args); }
export async function deleteMagicItem(...args: Parameters<typeof compendiumActions.deleteMagicItem>) { return compendiumActions.deleteMagicItem(...args); }
export async function saveMonster(...args: Parameters<typeof compendiumActions.saveMonster>) { return compendiumActions.saveMonster(...args); }
export async function checkIfMonsterExists(...args: Parameters<typeof compendiumActions.checkIfMonsterExists>) { return compendiumActions.checkIfMonsterExists(...args); }
export async function checkIfItemExists(...args: Parameters<typeof compendiumActions.checkIfItemExists>) { return compendiumActions.checkIfItemExists(...args); }
export async function checkIfSpellExists(...args: Parameters<typeof compendiumActions.checkIfSpellExists>) { return compendiumActions.checkIfSpellExists(...args); }
export async function checkIfSkillExists(...args: Parameters<typeof compendiumActions.checkIfSkillExists>) { return compendiumActions.checkIfSkillExists(...args); }
export async function deleteMonster(...args: Parameters<typeof compendiumActions.deleteMonster>) { return compendiumActions.deleteMonster(...args); }
export async function saveSpell(...args: Parameters<typeof compendiumActions.saveSpell>) { return compendiumActions.saveSpell(...args); }
export async function deleteSpell(...args: Parameters<typeof compendiumActions.deleteSpell>) { return compendiumActions.deleteSpell(...args); }
export async function saveSkill(...args: Parameters<typeof compendiumActions.saveSkill>) { return compendiumActions.saveSkill(...args); }
export async function deleteSkill(...args: Parameters<typeof compendiumActions.deleteSkill>) { return compendiumActions.deleteSkill(...args); }
export async function bulkImportAction(...args: Parameters<typeof compendiumActions.bulkImportAction>) { return compendiumActions.bulkImportAction(...args); }
export async function getHomebrewRules(...args: Parameters<typeof compendiumActions.getHomebrewRules>) { return compendiumActions.getHomebrewRules(...args); }
export async function saveHomebrewRule(...args: Parameters<typeof compendiumActions.saveHomebrewRule>) { return compendiumActions.saveHomebrewRule(...args); }
export async function deleteHomebrewRule(...args: Parameters<typeof compendiumActions.deleteHomebrewRule>) { return compendiumActions.deleteHomebrewRule(...args); }
export async function toggleHomebrewRule(...args: Parameters<typeof compendiumActions.toggleHomebrewRule>) { return compendiumActions.toggleHomebrewRule(...args); }
export async function saveCustomMonsterAction(...args: Parameters<typeof compendiumActions.saveCustomMonsterAction>) { return compendiumActions.saveCustomMonsterAction(...args); }
export async function saveWeapon(...args: Parameters<typeof compendiumActions.saveWeapon>) { return compendiumActions.saveWeapon(...args); }
export async function saveArmor(...args: Parameters<typeof compendiumActions.saveArmor>) { return compendiumActions.saveArmor(...args); }
export async function getSystemRulesAction(...args: Parameters<typeof compendiumActions.getSystemRulesAction>) { return compendiumActions.getSystemRulesAction(...args); }
export async function importSystemRuleAction(...args: Parameters<typeof compendiumActions.importSystemRuleAction>) { return compendiumActions.importSystemRuleAction(...args); }
export async function importSystemRulesAction(...args: Parameters<typeof compendiumActions.importSystemRulesAction>) { return compendiumActions.importSystemRulesAction(...args); }
export async function importSystemMonsterAction(...args: Parameters<typeof compendiumActions.importSystemMonsterAction>) { return compendiumActions.importSystemMonsterAction(...args); }
export async function importSystemSpellAction(...args: Parameters<typeof compendiumActions.importSystemSpellAction>) { return compendiumActions.importSystemSpellAction(...args); }
export async function importSystemItemAction(...args: Parameters<typeof compendiumActions.importSystemItemAction>) { return compendiumActions.importSystemItemAction(...args); }
export async function bulkSaveImportedContentAction(...args: Parameters<typeof compendiumActions.bulkSaveImportedContentAction>) { return compendiumActions.bulkSaveImportedContentAction(...args); }
export async function deleteSystemRuleAction(...args: Parameters<typeof compendiumActions.deleteSystemRuleAction>) { return compendiumActions.deleteSystemRuleAction(...args); }
export async function deleteSystemChapterAction(...args: Parameters<typeof compendiumActions.deleteSystemChapterAction>) { return compendiumActions.deleteSystemChapterAction(...args); }
export async function clearSystemRulesAction(...args: Parameters<typeof compendiumActions.clearSystemRulesAction>) { return compendiumActions.clearSystemRulesAction(...args); }

// World Actions
export async function getAllWorldLocationsAction(...args: Parameters<typeof worldActions.getAllWorldLocationsAction>) { return worldActions.getAllWorldLocationsAction(...args); }
export async function saveWorldLocation(...args: Parameters<typeof worldActions.saveWorldLocation>) { return worldActions.saveWorldLocation(...args); }
export async function deleteWorldLocation(...args: Parameters<typeof worldActions.deleteWorldLocation>) { return worldActions.deleteWorldLocation(...args); }
export async function getWorldLocationsAction(...args: Parameters<typeof worldActions.getWorldLocationsAction>) { return worldActions.getWorldLocationsAction(...args); }
export async function generateLocationAction(...args: Parameters<typeof worldActions.generateLocationAction>) { return worldActions.generateLocationAction(...args); }
export async function generateMapAction(...args: Parameters<typeof worldActions.generateMapAction>) { return worldActions.generateMapAction(...args); }
export async function generateNpcAction(...args: Parameters<typeof worldActions.generateNpcAction>) { return worldActions.generateNpcAction(...args); }
export async function getNpcSummary(...args: Parameters<typeof worldActions.getNpcSummary>) { return worldActions.getNpcSummary(...args); }
export async function updateNpcIdentityAction(...args: Parameters<typeof worldActions.updateNpcIdentityAction>) { return worldActions.updateNpcIdentityAction(...args); }
export async function deepNpcElaborationAction(...args: Parameters<typeof worldActions.deepNpcElaborationAction>) { return worldActions.deepNpcElaborationAction(...args); }
export async function saveNpc(...args: Parameters<typeof worldActions.saveNpc>) { return worldActions.saveNpc(...args); }
export async function deleteNpc(...args: Parameters<typeof worldActions.deleteNpc>) { return worldActions.deleteNpc(...args); }
export async function getCampaignNpcsAction(...args: Parameters<typeof worldActions.getCampaignNpcsAction>) { return worldActions.getCampaignNpcsAction(...args); }
export async function generateShopAction(...args: Parameters<typeof worldActions.generateShopAction>) { return worldActions.generateShopAction(...args); }
export async function saveShop(...args: Parameters<typeof worldActions.saveShop>) { return worldActions.saveShop(...args); }
export async function deleteShop(...args: Parameters<typeof worldActions.deleteShop>) { return worldActions.deleteShop(...args); }
export async function generateCombatAction(...args: Parameters<typeof worldActions.generateCombatAction>) { return worldActions.generateCombatAction(...args); }
export async function saveCombat(...args: Parameters<typeof worldActions.saveCombat>) { return worldActions.saveCombat(...args); }
export async function deleteCombat(...args: Parameters<typeof worldActions.deleteCombat>) { return worldActions.deleteCombat(...args); }
export async function generateTreasureAction(...args: Parameters<typeof worldActions.generateTreasureAction>) { return worldActions.generateTreasureAction(...args); }
export async function quickImprovAction(...args: Parameters<typeof worldActions.quickImprovAction>) { return worldActions.quickImprovAction(...args); }
export async function generateQuickQuestAction(...args: Parameters<typeof worldActions.generateQuickQuestAction>) { return worldActions.generateQuickQuestAction(...args); }
export async function saveLetterPreset(...args: Parameters<typeof worldActions.saveLetterPreset>) { return worldActions.saveLetterPreset(...args); }
export async function deleteLetterPreset(...args: Parameters<typeof worldActions.deleteLetterPreset>) { return worldActions.deleteLetterPreset(...args); }
export async function recordLoreVersion(...args: Parameters<typeof worldActions.recordLoreVersion>) { return worldActions.recordLoreVersion(...args); }
export async function getLoreVersionsAction(...args: Parameters<typeof worldActions.getLoreVersionsAction>) { return worldActions.getLoreVersionsAction(...args); }
export async function rollbackLoreVersionAction(...args: Parameters<typeof worldActions.rollbackLoreVersionAction>) { return worldActions.rollbackLoreVersionAction(...args); }
export async function consolidateLoreEntryAction(...args: Parameters<typeof worldActions.consolidateLoreEntryAction>) { return worldActions.consolidateLoreEntryAction(...args); }
export async function createLoreNoteAction(...args: Parameters<typeof worldActions.createLoreNoteAction>) { return worldActions.createLoreNoteAction(...args); }
export async function deleteLoreNoteAction(...args: Parameters<typeof worldActions.deleteLoreNoteAction>) { return worldActions.deleteLoreNoteAction(...args); }
export async function synthesizeInboxAction(...args: Parameters<typeof worldActions.synthesizeInboxAction>) { return worldActions.synthesizeInboxAction(...args); }
export async function extractLoreAction(...args: Parameters<typeof worldActions.extractLoreAction>) { return worldActions.extractLoreAction(...args); }
export async function expandLoreAction(...args: Parameters<typeof worldActions.expandLoreAction>) { return worldActions.expandLoreAction(...args); }
export async function refineLoreDraftAction(...args: Parameters<typeof worldActions.refineLoreDraftAction>) { return worldActions.refineLoreDraftAction(...args); }
export async function saveLoreEntry(...args: Parameters<typeof worldActions.saveLoreEntry>) { return worldActions.saveLoreEntry(...args); }
export async function deleteLoreEntry(...args: Parameters<typeof worldActions.deleteLoreEntry>) { return worldActions.deleteLoreEntry(...args); }
export async function toggleItemPossession(...args: Parameters<typeof worldActions.toggleItemPossession>) { return worldActions.toggleItemPossession(...args); }

// Importer Actions
export async function catalogHandbookAction(...args: Parameters<typeof importerActions.catalogHandbookAction>) { return importerActions.catalogHandbookAction(...args); }
export async function catalogHandbookNewAction(...args: Parameters<typeof importerActions.catalogHandbookNewAction>) { return importerActions.catalogHandbookNewAction(...args); }
export async function parsePdfAction(...args: Parameters<typeof importerActions.parsePdfAction>) { return importerActions.parsePdfAction(...args); }
export async function uploadGenericImage(...args: Parameters<typeof importerActions.uploadGenericImage>) { return importerActions.uploadGenericImage(...args); }
export async function relinkImagesAction(...args: Parameters<typeof importerActions.relinkImagesAction>) { return importerActions.relinkImagesAction(...args); }
export async function uploadCardBackground(...args: Parameters<typeof importerActions.uploadCardBackground>) { return importerActions.uploadCardBackground(...args); }
export async function uploadBatchImages(...args: Parameters<typeof importerActions.uploadBatchImages>) { return importerActions.uploadBatchImages(...args); }
export async function deleteAssetAction(...args: Parameters<typeof importerActions.deleteAssetAction>) { return importerActions.deleteAssetAction(...args); }
export async function listAssetsAction(...args: Parameters<typeof importerActions.listAssetsAction>) { return importerActions.listAssetsAction(...args); }
export async function analyzeManualQuestAction(...args: Parameters<typeof importerActions.analyzeManualQuestAction>) { return importerActions.analyzeManualQuestAction(...args); }
