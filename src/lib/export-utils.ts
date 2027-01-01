'use client';

import type { jsPDF } from 'jspdf';
import { getCapacitorPlugin, isCapacitorNative, isStandaloneMobileRuntime } from './platform/runtime';
import { resolveCachedMobileAsset } from './platform/mobile-assets';

export const DEFAULT_EXPORT_SUBFOLDER = 'TessitoreDiCronache';

export interface SavedExportResult {
  success: boolean;
  isNative: boolean;
  filename: string;
  folderPath: string;
  displayPath: string;
  uri?: string;
  mimeType: string;
  systemNotificationPosted?: boolean;
  openFile?: () => Promise<void>;
}

interface DeviceExportPluginInterface {
  saveFile(options: {
    filename: string;
    mimeType: string;
    base64Data: string;
    subfolder?: string;
  }): Promise<{
    success: boolean;
    filename: string;
    folderPath: string;
    displayPath: string;
    uri?: string;
    systemNotificationPosted?: boolean;
  }>;
  openSavedFile?(options: { uri: string; mimeType?: string }): Promise<{ success: boolean }>;
}

export function sanitizeExportFilename(rawName: string, defaultExt = 'pdf'): string {
  const trimmed = (rawName || '').trim();
  const safeBase = (trimmed || `documento_${Date.now()}`)
    .replace(/[^\w.\-() ]+/g, '_')
    .replace(/\s+/g, '_');
  if (!safeBase.toLowerCase().endsWith(`.${defaultExt.toLowerCase()}`)) {
    return `${safeBase}.${defaultExt}`;
  }
  return safeBase;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < chunk.length; j++) {
      binary += String.fromCharCode(chunk[j]);
    }
  }
  return btoa(binary);
}

export function getOptimalPdfCaptureScale(): number {
  return isCapacitorNative() ? 2.2 : 3.0;
}

export function resolveCardAssetBackground(
  assetFileName: string,
  fallbackPublicPath?: string
): string {
  const cached = resolveCachedMobileAsset(`/api/assets/${assetFileName}`);
  if (cached && cached !== `/api/assets/${assetFileName}`) {
    return cached;
  }
  if (isStandaloneMobileRuntime()) {
    return fallbackPublicPath || `/${assetFileName}`;
  }
  return `/api/assets/${assetFileName}`;
}

export async function saveBase64FileToDevice(options: {
  filename: string;
  mimeType: string;
  base64Data: string;
  blob?: Blob;
  subfolder?: string;
}): Promise<SavedExportResult> {
  const filename = sanitizeExportFilename(
    options.filename,
    options.mimeType.includes('pdf')
      ? 'pdf'
      : options.mimeType.includes('json')
        ? 'json'
        : options.mimeType.includes('png')
          ? 'png'
          : options.mimeType.includes('svg')
            ? 'svg'
            : 'bin'
  );
  const subfolder = options.subfolder || DEFAULT_EXPORT_SUBFOLDER;

  if (isCapacitorNative()) {
    const deviceExport = getCapacitorPlugin<DeviceExportPluginInterface>('DeviceExport');
    if (deviceExport && typeof deviceExport.saveFile === 'function') {
      const res = await deviceExport.saveFile({
        filename,
        mimeType: options.mimeType,
        base64Data: options.base64Data,
        subfolder,
      });
      const uri = res?.uri || '';
      const displayPath = res?.displayPath || `Download/${subfolder}/${res?.filename || filename}`;
      const folderPath = res?.folderPath || `Download/${subfolder}`;
      return {
        success: Boolean(res?.success ?? true),
        isNative: true,
        filename: res?.filename || filename,
        folderPath,
        displayPath,
        uri: uri || undefined,
        mimeType: options.mimeType,
        systemNotificationPosted: Boolean(res?.systemNotificationPosted),
        openFile:
          uri && typeof deviceExport.openSavedFile === 'function'
            ? async () => {
                await deviceExport.openSavedFile?.({ uri, mimeType: options.mimeType });
              }
            : undefined,
      };
    }

    const fsPlugin = getCapacitorPlugin<any>('Filesystem');
    if (fsPlugin && typeof fsPlugin.writeFile === 'function') {
      const cleanBase64 = options.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
      const targetPath = `${subfolder}/${filename}`;
      await fsPlugin.writeFile({
        path: targetPath,
        data: cleanBase64,
        directory: 'DOCUMENTS',
        recursive: true,
      });
      let uri: string | undefined;
      try {
        const uriRes = await fsPlugin.getUri?.({ path: targetPath, directory: 'DOCUMENTS' });
        uri = uriRes?.uri;
      } catch {}
      return {
        success: true,
        isNative: true,
        filename,
        folderPath: `Documents/${subfolder}`,
        displayPath: `Documents/${targetPath}`,
        uri,
        mimeType: options.mimeType,
        systemNotificationPosted: false,
      };
    }
  }

  let blob = options.blob;
  if (!blob) {
    const clean = options.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    blob = new Blob([bytes], { type: options.mimeType });
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    if (document.body.contains(link)) {
      document.body.removeChild(link);
    }
    URL.revokeObjectURL(url);
  }, 1500);

  return {
    success: true,
    isNative: false,
    filename,
    folderPath: 'Cartella Download del browser',
    displayPath: `Download/${filename}`,
    mimeType: options.mimeType,
    systemNotificationPosted: false,
  };
}

export async function savePdfDocument(
  doc: jsPDF,
  rawFilename: string,
  subfolder = DEFAULT_EXPORT_SUBFOLDER
): Promise<SavedExportResult> {
  const filename = sanitizeExportFilename(rawFilename, 'pdf');
  const buffer = doc.output('arraybuffer');
  const base64Data = arrayBufferToBase64(buffer);
  const blob = new Blob([buffer], { type: 'application/pdf' });

  return saveBase64FileToDevice({
    filename,
    mimeType: 'application/pdf',
    base64Data,
    blob,
    subfolder,
  });
}

export async function exportCanvasesToPdf(
  canvases: HTMLCanvasElement[],
  options: {
    filename: string;
    orientation?: 'portrait' | 'landscape';
    subfolder?: string;
    jpegQuality?: number;
  }
): Promise<SavedExportResult> {
  if (!canvases.length) {
    throw new Error('Nessuna pagina da esportare in PDF.');
  }

  const { jsPDF } = await import('jspdf');
  const orientation = options.orientation || 'landscape';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const quality = options.jpegQuality ?? 0.94;

  canvases.forEach((canvas, idx) => {
    if (idx > 0) {
      doc.addPage('a4', orientation);
    }
    const imgData = canvas.toDataURL('image/jpeg', quality);
    doc.addImage(imgData, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
  });

  return savePdfDocument(doc, options.filename, options.subfolder);
}
