'use client';

import {
  getNativePlatformName,
  getPlatformTarget,
  isCapacitorNative,
  isPwaStandalone,
  isStandaloneMobileRuntime,
  type NativeDeviceOs,
  type PlatformTarget,
} from './runtime';
import { getUserGeminiApiKey, hasUserGeminiApiKey, maskGeminiApiKey } from './secure-key-store';

export interface PlatformCapabilities {
  target: PlatformTarget;
  os: NativeDeviceOs;
  isNative: boolean;
  isPwa: boolean;
  isStandaloneMobile: boolean;
  storageMode: 'server-sqlite' | 'device-sqlite';
  aiMode: 'server-env' | 'device-byok';
}

export function getPlatformCapabilities(): PlatformCapabilities {
  const standalone = isStandaloneMobileRuntime();
  return {
    target: getPlatformTarget(),
    os: getNativePlatformName(),
    isNative: isCapacitorNative(),
    isPwa: isPwaStandalone(),
    isStandaloneMobile: standalone,
    storageMode: standalone ? 'device-sqlite' : 'server-sqlite',
    aiMode: standalone ? 'device-byok' : 'server-env',
  };
}

export async function getByokStatusSummary(): Promise<{
  configured: boolean;
  maskedKey: string;
}> {
  const key = await getUserGeminiApiKey();
  const configured = await hasUserGeminiApiKey();
  return {
    configured,
    maskedKey: maskGeminiApiKey(key),
  };
}

/**
 * Wrapper fetch resiliente per tutte le chiamate /api/* su Docker/Web/PWA.
 * Garantisce parsing sicuro evitando eccezioni opache su risposte HTML o troncate.
 */
export async function safeApiFetch<T = any>(
  url: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<{ success: boolean; data: T | null; error: string | null; status: number }> {
  const timeoutMs = init?.timeoutMs ?? 20000;
  const controller = new AbortController();
  const externalSignal = init?.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let didTimeout = false;
  const timer = timeoutMs > 0
    ? setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, timeoutMs)
    : null;

  try {
    const { timeoutMs: _ignored, signal: _extSig, ...restInit } = init || {};
    const res = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...restInit,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(restInit?.headers || {}),
      },
    });

    const rawText = await res.text();
    let parsed: any = null;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const msg =
        parsed?.error ||
        parsed?.message ||
        (rawText && !rawText.trim().startsWith('<') ? rawText.slice(0, 220) : '') ||
        `Errore HTTP ${res.status}`;
      return { success: false, data: null, error: msg, status: res.status };
    }

    if (parsed && typeof parsed === 'object' && 'success' in parsed) {
      return {
        success: Boolean(parsed.success),
        data: (parsed.data ?? null) as T | null,
        error: parsed.error || null,
        status: res.status,
      };
    }

    return {
      success: true,
      data: parsed as T,
      error: null,
      status: res.status,
    };
  } catch (err: any) {
    if (didTimeout || err?.name === 'AbortError') {
      return {
        success: false,
        data: null,
        error: didTimeout
          ? 'Timeout di connessione al server. Riprova tra qualche secondo.'
          : 'Richiesta annullata.',
        status: 0,
      };
    }
    return {
      success: false,
      data: null,
      error: err?.message || 'Errore di rete durante la comunicazione con il server.',
      status: 0,
    };
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Download portabile compatibile con Desktop, Android e iOS Safari.
 */
export function triggerPlatformFileDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 1500);
}
