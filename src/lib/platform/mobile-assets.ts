'use client';

import { actionResponse } from '@/lib/utils';
import { getCapacitorPlugin, isCapacitorNative } from './runtime';

export interface MobileAssetRecord {
  name: string;
  dataUrl: string;
  size: number;
  createdAt: string;
  type: 'user' | 'compendium';
}

const ASSET_IDB_NAME = 'tessitore_assets_idb';
const ASSET_STORE_NAME = 'assets';
const ASSET_CACHE = new Map<string, string>();

const SYSTEM_PRESET_ASSETS = [
  { filename: 'hero-dnd-bg.jpg', path: '/hero-dnd-bg.jpg', size: 0, type: 'system' as const },
  { filename: 'handout-background.jpg', path: '/handout-background.jpg', size: 0, type: 'system' as const },
  { filename: 'ancient-grimoire-bg.jpg', path: '/ancient-grimoire-bg.jpg', size: 0, type: 'system' as const },
  { filename: 'tavern-board-bg.jpg', path: '/tavern-board-bg.jpg', size: 0, type: 'system' as const },
  { filename: 'card-background.jpg', path: '/card-background.jpg', size: 0, type: 'system' as const },
  { filename: 'card-back-magie.jpg', path: '/card-back-magie.jpg', size: 0, type: 'system' as const },
  { filename: 'card-back-oggetti.jpg', path: '/card-back-oggetti.jpg', size: 0, type: 'system' as const },
];

function openAssetIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponibile su questo dispositivo.'));
      return;
    }
    const req = indexedDB.open(ASSET_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ASSET_STORE_NAME)) {
        db.createObjectStore(ASSET_STORE_NAME, { keyPath: 'name' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Errore apertura IndexedDB asset.'));
  });
}

async function idbGetAllAssets(): Promise<MobileAssetRecord[]> {
  try {
    const db = await openAssetIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(ASSET_STORE_NAME, 'readonly');
      const store = tx.objectStore(ASSET_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as MobileAssetRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function idbPutAsset(record: MobileAssetRecord): Promise<void> {
  const db = await openAssetIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ASSET_STORE_NAME, 'readwrite');
    tx.objectStore(ASSET_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDeleteAsset(name: string): Promise<void> {
  const db = await openAssetIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ASSET_STORE_NAME, 'readwrite');
    tx.objectStore(ASSET_STORE_NAME).delete(name);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function normalizeDataUrl(raw: string, fallbackMime = 'image/jpeg'): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) return trimmed;
  return `data:${fallbackMime};base64,${trimmed}`;
}

function stripBase64Prefix(raw: string): string {
  return (raw || '').replace(/^data:[^;]+;base64,/, '').trim();
}

function estimateBase64Bytes(b64: string): number {
  return Math.floor((stripBase64Prefix(b64).length * 3) / 4);
}

async function writeToCapacitorFilesystem(fileName: string, base64Data: string): Promise<string | null> {
  if (!isCapacitorNative()) return null;
  const fsPlugin = getCapacitorPlugin<any>('Filesystem');
  if (!fsPlugin?.writeFile) return null;

  try {
    await fsPlugin.writeFile({
      path: `assets/${fileName}`,
      data: stripBase64Prefix(base64Data),
      directory: 'DATA',
      recursive: true,
    });
    if (typeof fsPlugin.getUri === 'function') {
      const uriRes = await fsPlugin.getUri({
        path: `assets/${fileName}`,
        directory: 'DATA',
      });
      const cap = (window as any)?.Capacitor;
      if (uriRes?.uri && typeof cap?.convertFileSrc === 'function') {
        return cap.convertFileSrc(uriRes.uri);
      }
      return uriRes?.uri || null;
    }
  } catch {
    return null;
  }
  return null;
}

async function deleteFromCapacitorFilesystem(fileName: string): Promise<void> {
  if (!isCapacitorNative()) return;
  const fsPlugin = getCapacitorPlugin<any>('Filesystem');
  if (!fsPlugin?.deleteFile) return;
  try {
    await fsPlugin.deleteFile({
      path: `assets/${fileName}`,
      directory: 'DATA',
    });
  } catch {
    // ignore missing file
  }
}

export async function warmMobileAssetCache(): Promise<void> {
  const records = await idbGetAllAssets();
  for (const r of records) {
    ASSET_CACHE.set(r.name, r.dataUrl);
  }
}

export function resolveCachedMobileAsset(rawUrl?: string | null): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const cleanPath = trimmed.split('?')[0];
  const fileName = decodeURIComponent(cleanPath.split('/').pop() || '');
  if (fileName && ASSET_CACHE.has(fileName)) {
    return ASSET_CACHE.get(fileName) || trimmed;
  }
  return trimmed;
}

export async function saveMobileBase64Asset(
  imageData: string,
  entityName?: string,
  explicitFileName?: string
): Promise<{ url: string; fileName: string; dataUrl: string } | null> {
  const dataUrl = normalizeDataUrl(imageData);
  if (!dataUrl) return null;

  const fileName =
    explicitFileName ||
    `${(entityName || 'img').trim().replace(/\s+/g, '_').replace(/[^\w\d_-]/g, '') || 'img'}_${Date.now()}.jpg`;

  const nativeSrc = await writeToCapacitorFilesystem(fileName, dataUrl);
  const resolvedUrl = nativeSrc || dataUrl;

  const record: MobileAssetRecord = {
    name: fileName,
    dataUrl,
    size: estimateBase64Bytes(dataUrl),
    createdAt: new Date().toISOString(),
    type: 'compendium',
  };

  try {
    await idbPutAsset(record);
  } catch {
    // Even if IDB quota is tight, keep in-memory cache
  }
  ASSET_CACHE.set(fileName, resolvedUrl);

  return { url: resolvedUrl, fileName, dataUrl };
}

export async function mobileUploadGenericImage(imageData: string, entityName?: string) {
  try {
    const saved = await saveMobileBase64Asset(imageData, entityName);
    if (!saved) return actionResponse(null, 'Dati immagine non validi.');
    return actionResponse({ url: saved.url });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore salvataggio immagine locale.');
  }
}

export async function mobileUploadCardBackground(imageData: string, target: string) {
  try {
    const safeTarget = target.split('/').pop() || `card_${Date.now()}.jpg`;
    const saved = await saveMobileBase64Asset(imageData, undefined, safeTarget);
    if (!saved) return actionResponse(null, 'Dati immagine non validi.');
    return actionResponse({ success: true, url: saved.url, filename: safeTarget });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore salvataggio sfondo locale.');
  }
}

export async function mobileUploadBatchImages(images: { name: string; content: string }[]) {
  try {
    const savedPaths: string[] = [];
    for (const img of images || []) {
      const saved = await saveMobileBase64Asset(img.content, img.name);
      if (saved) savedPaths.push(saved.url);
    }
    return actionResponse(true, { paths: savedPaths });
  } catch (e: any) {
    return actionResponse(false, null, e?.message || 'Errore caricamento immagini batch locale.');
  }
}

export async function mobileDeleteAssetByUrlOrName(urlOrName?: string | null) {
  try {
    if (!urlOrName) return actionResponse({ success: true });
    if (urlOrName.startsWith('data:')) return actionResponse({ success: true });
    const fileName = decodeURIComponent(urlOrName.split('?')[0].split('/').pop() || '');
    if (!fileName) return actionResponse({ success: true });
    ASSET_CACHE.delete(fileName);
    await deleteFromCapacitorFilesystem(fileName);
    await idbDeleteAsset(fileName);
    return actionResponse({ success: true });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore eliminazione asset locale.');
  }
}

export async function mobileListAssetFilesAction() {
  try {
    const records = await idbGetAllAssets();
    const mapped = records.map((r) => ({
      filename: r.name,
      path: ASSET_CACHE.get(r.name) || r.dataUrl,
      size: r.size,
      type: r.type || ('compendium' as const),
    }));
    return actionResponse([...mapped, ...SYSTEM_PRESET_ASSETS]);
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore lettura asset locali.');
  }
}

export async function mobileListAssetsAction() {
  try {
    const records = await idbGetAllAssets();
    const stats = records
      .map((r) => ({
        name: r.name,
        size: r.size,
        createdAt: r.createdAt,
        url: ASSET_CACHE.get(r.name) || r.dataUrl,
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return actionResponse(stats);
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore lettura lista asset locali.');
  }
}

export async function mobileDeleteAllAssetFilesAction(type: 'user' | 'compendium' = 'user') {
  try {
    const records = await idbGetAllAssets();
    for (const r of records) {
      if (r.type === type || type === 'compendium') {
        ASSET_CACHE.delete(r.name);
        await deleteFromCapacitorFilesystem(r.name);
        await idbDeleteAsset(r.name);
      }
    }
    return actionResponse({ success: true });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore pulizia asset locali.');
  }
}

export async function mobileGetAssetsBackup() {
  try {
    const records = await idbGetAllAssets();
    const assets = records.map((r) => ({
      name: r.name,
      content: stripBase64Prefix(r.dataUrl),
    }));
    return actionResponse({ Assets: assets });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore backup asset locali.');
  }
}

export async function mobileFindOrphanAssets(referencedUrls: string[]) {
  try {
    const referencedNames = new Set(
      referencedUrls
        .filter(Boolean)
        .map((u) => decodeURIComponent(u.split('?')[0].split('/').pop() || '').toLowerCase())
    );
    const records = await idbGetAllAssets();
    const orphans = records
      .filter((r) => !referencedNames.has(r.name.toLowerCase()))
      .map((r) => ({
        filename: r.name,
        path: ASSET_CACHE.get(r.name) || r.dataUrl,
        size: r.size,
        type: r.type || ('compendium' as const),
      }));
    return actionResponse(orphans);
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore ricerca asset orfani.');
  }
}

export async function mobileCleanOrphanAssets(referencedUrls: string[], filenames?: string[]) {
  try {
    let targetNames = filenames;
    if (!targetNames) {
      const res = await mobileFindOrphanAssets(referencedUrls);
      targetNames = res.success && res.data ? res.data.map((o: any) => o.filename) : [];
    }
    let deletedCount = 0;
    for (const fname of targetNames || []) {
      await mobileDeleteAssetByUrlOrName(fname);
      deletedCount++;
    }
    return actionResponse({ success: true, deletedCount });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore pulizia asset orfani.');
  }
}

export const mobileDeleteAssetFileAction = mobileDeleteAssetByUrlOrName;
export const mobileFindOrphanAssetsAction = () => mobileFindOrphanAssets([]);
export const mobileCleanOrphanAssetsAction = () => mobileCleanOrphanAssets([]);
export const mobileDeleteAssetAction = mobileDeleteAssetByUrlOrName;

