'use client';

import { getCapacitorPlugin, isCapacitorNative } from './runtime';

export interface HttpJsonResponse<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export function normalizeServerBaseUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed;
}

export function isCrossOriginExternalUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (typeof window === 'undefined') return true;
  try {
    const parsed = new URL(url);
    return parsed.origin !== window.location.origin;
  } catch {
    return true;
  }
}

export interface MtlsCertStatus {
  supported: boolean;
  hasAlias: boolean;
  alias: string | null;
}

export async function getMtlsCertificateStatus(): Promise<MtlsCertStatus> {
  if (!isCapacitorNative()) {
    return { supported: false, hasAlias: false, alias: null };
  }
  const mtls = getCapacitorPlugin<any>('MtlsHttp');
  if (!mtls?.getSelectedAlias) {
    return { supported: false, hasAlias: false, alias: null };
  }
  try {
    const res = await mtls.getSelectedAlias();
    return {
      supported: true,
      hasAlias: Boolean(res?.hasAlias),
      alias: res?.alias ? String(res.alias) : null,
    };
  } catch {
    return { supported: true, hasAlias: false, alias: null };
  }
}

export async function selectMtlsClientCertificate(hostOrUrl?: string): Promise<{
  selected: boolean;
  alias: string | null;
  error?: string;
}> {
  if (!isCapacitorNative()) {
    return { selected: false, alias: null, error: 'Disponibile solo dentro l’App Android (APK).' };
  }
  const mtls = getCapacitorPlugin<any>('MtlsHttp');
  if (!mtls?.selectClientCertificate) {
    return {
      selected: false,
      alias: null,
      error: 'Plugin nativo MtlsHttp non trovato in questa build APK (ricompila l’APK per includerlo).',
    };
  }
  try {
    const res = await mtls.selectClientCertificate({
      ...(hostOrUrl ? { host: hostOrUrl } : {}),
    });
    return {
      selected: Boolean(res?.selected),
      alias: res?.alias ? String(res.alias) : null,
    };
  } catch (err: any) {
    return {
      selected: false,
      alias: null,
      error: err?.message || 'Impossibile selezionare il certificato mTLS.',
    };
  }
}

export async function clearMtlsClientCertificate(): Promise<void> {
  if (!isCapacitorNative()) return;
  const mtls = getCapacitorPlugin<any>('MtlsHttp');
  try {
    await mtls?.clearSelectedAlias?.();
  } catch {}
}

export async function platformHttpJson<T = any>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    headers?: Record<string, string>;
    body?: any;
    timeoutMs?: number;
  } = {}
): Promise<HttpJsonResponse<T>> {
  const method = options.method || 'GET';
  const timeoutMs = options.timeoutMs ?? 25000;
  const reqHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers || {}),
  };

  if (options.body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  // Su App Android/iOS nativa usa MtlsHttp (se configurato certificato .p12 su HTTPS) o CapacitorHttp
  if (isCapacitorNative() && isCrossOriginExternalUrl(url)) {
    const mtls = getCapacitorPlugin<any>('MtlsHttp');
    if (mtls?.request && /^https:\/\//i.test(url)) {
      try {
        const aliasState = await mtls.getSelectedAlias?.();
        if (aliasState?.hasAlias) {
          const mRes = await mtls.request({
            url,
            method,
            headers: reqHeaders,
            ...(options.body !== undefined ? { data: options.body } : {}),
            timeoutMs,
          });
          const status = Number(mRes?.status || 0);
          let parsed: any = mRes?.data ?? null;
          if (typeof parsed === 'string') {
            try {
              parsed = parsed.trim() ? JSON.parse(parsed) : null;
            } catch {
              parsed = null;
            }
          }
          const ok = status >= 200 && status < 300;
          return {
            ok,
            status,
            data: parsed as T | null,
            ...(ok
              ? {}
              : {
                  error:
                    parsed?.error ||
                    parsed?.message ||
                    `Errore HTTP ${status || 'di rete'} dal server mTLS.`,
                }),
          };
        }
      } catch (err: any) {
        return {
          ok: false,
          status: 0,
          data: null,
          error: err?.message || 'Errore certificato mTLS o connessione HTTPS non riuscita.',
        };
      }
    }

    const capHttp = getCapacitorPlugin<any>('CapacitorHttp');
    if (capHttp?.request) {
      try {
        const res = await capHttp.request({
          url,
          method,
          headers: reqHeaders,
          ...(options.body !== undefined ? { data: options.body } : {}),
          connectTimeout: timeoutMs,
          readTimeout: timeoutMs,
        });
        const status = Number(res?.status || 0);
        let parsed: any = res?.data ?? null;
        if (typeof parsed === 'string') {
          try {
            parsed = parsed.trim() ? JSON.parse(parsed) : null;
          } catch {
            parsed = null;
          }
        }
        const ok = status >= 200 && status < 300;
        const rawErrMsg =
          parsed?.error ||
          parsed?.message ||
          `Errore HTTP ${status || 'di rete'} dal server.`;
        const mtlsHint =
          !ok && /^https:\/\//i.test(url) && (status === 400 || status === 403)
            ? ' (Se il Proxy (HTTPS) usa mTLS, seleziona il certificato .p12 del dispositivo)'
            : '';
        return {
          ok,
          status,
          data: parsed as T | null,
          ...(ok ? {} : { error: `${rawErrMsg}${mtlsHint}` }),
        };
      } catch (err: any) {
        return {
          ok: false,
          status: 0,
          data: null,
          error: err?.message || 'Impossibile raggiungere il server tramite rete locale (LAN) o Proxy (HTTPS).',
        };
      }
    }
  }

  // Fallback browser standard fetch con AbortController timeout
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      ...(options.body !== undefined
        ? { body: typeof options.body === 'string' ? options.body : JSON.stringify(options.body) }
        : {}),
      cache: 'no-store',
      signal: controller.signal,
    });
    const rawText = await res.text();
    let parsed: any = null;
    try {
      parsed = rawText && rawText.trim() ? JSON.parse(rawText) : null;
    } catch {
      parsed = null;
    }
    return {
      ok: res.ok,
      status: res.status,
      data: parsed as T | null,
      ...(res.ok
        ? {}
        : {
            error:
              parsed?.error ||
              parsed?.message ||
              (rawText ? rawText.slice(0, 140) : `Errore HTTP ${res.status}`),
          }),
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      data: null,
      error: isAbort
        ? 'Timeout di connessione verso il server.'
        : err?.message || 'Errore di rete durante la chiamata al server.',
    };
  } finally {
    clearTimeout(timer);
  }
}
