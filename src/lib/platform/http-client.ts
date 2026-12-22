'use client';

import { getCapacitorPlugin, isCapacitorNative } from './runtime';

export interface HttpJsonResponse<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  cloudflareAuthRequired?: boolean;
  cloudflareAuthUrl?: string;
}

const CF_COOKIES_STORAGE_KEY = 'dnd_cf_cookies_v1';
const CF_SERVICE_TOKEN_STORAGE_KEY = 'dnd_cf_service_token_v1';

export function normalizeServerBaseUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const portSlashMatch = trimmed.match(/^(https?:\/\/)(\d{1,3}(?:\.\d{1,3}){3}|localhost|[^/:?#]+\.local)\/(\d{2,5})$/i);
  if (portSlashMatch) {
    const portNum = Number(portSlashMatch[3]);
    if (Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535) {
      return `${portSlashMatch[1]}${portSlashMatch[2]}:${portNum}`;
    }
  }
  return trimmed;
}

export function getOriginSafe(rawUrl: string): string {
  const normalized = normalizeServerBaseUrl(rawUrl);
  if (!normalized) return '';
  try {
    return new URL(normalized).origin;
  } catch {
    return normalized;
  }
}

export function isPrivateLanOrLocalUrl(rawUrl: string): boolean {
  const normalized = normalizeServerBaseUrl(rawUrl);
  if (!normalized) return false;
  try {
    const u = new URL(normalized);
    const h = u.hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h === '[::1]' ||
      h.endsWith('.local') ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(h) ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(h)
    );
  } catch {
    return false;
  }
}

export function isPublicHttpsUrl(rawUrl: string): boolean {
  const normalized = normalizeServerBaseUrl(rawUrl);
  if (!/^https:\/\//i.test(normalized)) return false;
  return !isPrivateLanOrLocalUrl(normalized);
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

export interface CloudflareServiceToken {
  clientId: string;
  clientSecret: string;
}

export function getCloudflareServiceToken(): CloudflareServiceToken {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { clientId: '', clientSecret: '' };
  }
  try {
    const raw = localStorage.getItem(CF_SERVICE_TOKEN_STORAGE_KEY);
    if (!raw) return { clientId: '', clientSecret: '' };
    const parsed = JSON.parse(raw);
    return {
      clientId: String(parsed?.clientId || '').trim(),
      clientSecret: String(parsed?.clientSecret || '').trim(),
    };
  } catch {
    return { clientId: '', clientSecret: '' };
  }
}

export function saveCloudflareServiceToken(clientId: string, clientSecret: string): CloudflareServiceToken {
  const next = {
    clientId: String(clientId || '').trim(),
    clientSecret: String(clientSecret || '').trim(),
  };
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    if (!next.clientId && !next.clientSecret) {
      localStorage.removeItem(CF_SERVICE_TOKEN_STORAGE_KEY);
    } else {
      localStorage.setItem(CF_SERVICE_TOKEN_STORAGE_KEY, JSON.stringify(next));
    }
    window.dispatchEvent(new CustomEvent('dnd-cloudflare-auth-changed'));
  }
  return next;
}

function readStoredCfCookiesMap(): Record<string, string> {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CF_COOKIES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStoredCfCookiesMap(map: Record<string, string>): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(CF_COOKIES_STORAGE_KEY);
    } else {
      localStorage.setItem(CF_COOKIES_STORAGE_KEY, JSON.stringify(map));
    }
    window.dispatchEvent(new CustomEvent('dnd-cloudflare-auth-changed'));
  } catch {}
}

export function getStoredCloudflareCookieForUrl(url?: string): string {
  if (!url) return '';
  const origin = getOriginSafe(url);
  if (!origin) return '';
  const map = readStoredCfCookiesMap();
  return String(map[origin] || '').trim();
}

export function saveStoredCloudflareCookieForUrl(url: string, cfAuthorizationOrCookieHeader: string): void {
  const origin = getOriginSafe(url);
  const val = String(cfAuthorizationOrCookieHeader || '').trim();
  if (!origin || !val) return;
  const normalizedCookie = val.includes('CF_Authorization=')
    ? val
    : `CF_Authorization=${val}`;
  const map = readStoredCfCookiesMap();
  map[origin] = normalizedCookie;
  writeStoredCfCookiesMap(map);
}

export async function getCloudflareCookieStatus(url?: string): Promise<{
  supported: boolean;
  hasCookie: boolean;
  origin: string;
}> {
  const origin = url ? getOriginSafe(url) : '';
  const cached = origin ? getStoredCloudflareCookieForUrl(origin) : '';
  const nativeSupported = isCapacitorNative() && Boolean(getCapacitorPlugin<any>('CloudflareAuth')?.authenticate);

  if (nativeSupported && origin) {
    try {
      const cf = getCapacitorPlugin<any>('CloudflareAuth');
      const res = await cf.getCookies?.({ url: origin });
      if (res?.hasCfAuthorization && res?.cfAuthorization) {
        saveStoredCloudflareCookieForUrl(origin, String(res.cookieHeader || `CF_Authorization=${res.cfAuthorization}`));
        return { supported: true, hasCookie: true, origin };
      }
    } catch {}
  }

  return {
    supported: nativeSupported,
    hasCookie: Boolean(cached),
    origin,
  };
}

export async function clearCloudflareAuth(url?: string): Promise<void> {
  const map = readStoredCfCookiesMap();
  const origin = url ? getOriginSafe(url) : '';
  if (origin) {
    delete map[origin];
    writeStoredCfCookiesMap(map);
  } else {
    writeStoredCfCookiesMap({});
  }

  if (isCapacitorNative()) {
    const cf = getCapacitorPlugin<any>('CloudflareAuth');
    try {
      await cf?.clearCookies?.(origin ? { url: origin } : {});
    } catch {}
  }
}

export async function authenticateCloudflareAccess(
  rawUrl: string,
  options?: { forceReauth?: boolean }
): Promise<{
  authenticated: boolean;
  cancelled?: boolean;
  cfAuthorization?: string;
  origin?: string;
  error?: string;
}> {
  const normalized = normalizeServerBaseUrl(rawUrl);
  if (!normalized || !/^https?:\/\//i.test(normalized)) {
    return { authenticated: false, error: 'Inserisci prima un indirizzo HTTPS valido del server.' };
  }
  const origin = getOriginSafe(normalized);
  if (!isPublicHttpsUrl(normalized)) {
    return {
      authenticated: false,
      origin,
      error: `Cloudflare Access (OTP) richiede l’indirizzo pubblico HTTPS del server (es. https://cronache.tuodominio.it), non un indirizzo locale come ${origin}.`,
    };
  }

  if (!isCapacitorNative()) {
    return {
      authenticated: false,
      origin,
      error: 'Apri l’indirizzo HTTPS del server nel browser per completare l’accesso Cloudflare OTP, oppure usa un Service Token.',
    };
  }

  const cf = getCapacitorPlugin<any>('CloudflareAuth');
  if (!cf?.authenticate) {
    return {
      authenticated: false,
      origin,
      error: 'Plugin nativo CloudflareAuth non incluso in questa build APK. Ricompila l’APK per abilitare il login Cloudflare OTP.',
    };
  }

  try {
    const res = await cf.authenticate({
      url: origin,
      forceReauth: Boolean(options?.forceReauth),
    });
    if (res?.authenticated && res?.cfAuthorization) {
      saveStoredCloudflareCookieForUrl(
        origin,
        String(res.cookieHeader || `CF_Authorization=${res.cfAuthorization}`)
      );
      return {
        authenticated: true,
        cfAuthorization: String(res.cfAuthorization),
        origin,
      };
    }
    return {
      authenticated: false,
      cancelled: Boolean(res?.cancelled),
      origin,
      error: res?.cancelled ? 'Autenticazione Cloudflare annullata.' : 'Cookie CF_Authorization non ottenuto.',
    };
  } catch (err: any) {
    return {
      authenticated: false,
      origin,
      error: err?.message || 'Impossibile completare il login Cloudflare Access.',
    };
  }
}

function getHeaderCaseInsensitive(headers: Record<string, any> | Headers | null | undefined, name: string): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  if (typeof (headers as Headers).get === 'function') {
    return String((headers as Headers).get(name) || '');
  }
  for (const [k, v] of Object.entries(headers as Record<string, any>)) {
    if (k.toLowerCase() === target && v != null) {
      return Array.isArray(v) ? String(v[0] ?? '') : String(v);
    }
  }
  return '';
}

function mergeCookieHeaders(existingCookie: string | undefined, extraCookie: string): string {
  const map = new Map<string, string>();
  for (const header of [existingCookie || '', extraCookie || '']) {
    for (const part of header.split(';')) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (key && val) {
        map.set(key, val);
      }
    }
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function formatHostPath(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    const u = new URL(rawUrl);
    return `${u.host}${u.pathname}`;
  } catch {
    return rawUrl;
  }
}

function buildHtmlResponseError(requestUrl: string, finalUrl?: string, status?: number): string {
  const effectiveUrl = finalUrl || requestUrl;
  const targetLabel = formatHostPath(effectiveUrl) || formatHostPath(requestUrl);
  const reqHost = formatHostPath(requestUrl);
  const reqIsPublicHttps = isPublicHttpsUrl(requestUrl);
  const finalIsPrivateLan = Boolean(finalUrl && isPrivateLanOrLocalUrl(finalUrl));
  const targetIsPrivateLan = isPrivateLanOrLocalUrl(effectiveUrl);

  if (reqIsPublicHttps && finalIsPrivateLan) {
    return `Il Proxy HTTPS (${reqHost}) ha reindirizzato alla pagina HTML locale ${targetLabel} invece dei dati JSON. Verifica che il Tunnel/Proxy punti alla porta di Tessitore di Cronache (es. :3000) e non a OpenMediaVault (:80).`;
  }
  if (targetIsPrivateLan) {
    return `Ricevuta una pagina HTML (HTTP ${status || 200}) da ${targetLabel} invece dei dati JSON dell’app. Verifica che l’URL Locale includa la porta corretta (es. :3000) e non punti a OpenMediaVault (:80).`;
  }
  return `Il server ha restituito una pagina HTML (HTTP ${status || 200}) da ${targetLabel} invece dei dati JSON. Verifica che l’indirizzo punti a Tessitore di Cronache (es. :3000) e non a un altro pannello web.`;
}

function detectCloudflareAccessChallenge(params: {
  requestUrl: string;
  finalUrl?: string;
  status: number;
  headers?: Record<string, any> | Headers | null;
  rawText?: string;
  parsedJson: any;
  sentCfCookie?: boolean;
  usedMtls?: boolean;
}): { required: boolean; authUrl: string; message: string } {
  const origin = getOriginSafe(params.requestUrl);
  const requestIsPublicHttps = isPublicHttpsUrl(params.requestUrl);
  const finalIsPrivateLan = Boolean(params.finalUrl && isPrivateLanOrLocalUrl(params.finalUrl));
  const finalLow = String(params.finalUrl || '').toLowerCase();
  const cfMitigated = getHeaderCaseInsensitive(params.headers, 'cf-mitigated').toLowerCase();
  const cfRay = getHeaderCaseInsensitive(params.headers, 'cf-ray');
  const contentType = getHeaderCaseInsensitive(params.headers, 'content-type').toLowerCase();
  const text = typeof params.rawText === 'string' ? params.rawText : '';
  const textLow = text.toLowerCase();

  const looksHtml =
    contentType.includes('text/html') ||
    textLow.trimStart().startsWith('<!doctype html') ||
    textLow.trimStart().startsWith('<html');

  const isCfUrl =
    finalLow.includes('/cdn-cgi/access') || finalLow.includes('cloudflareaccess.com');

  const isWafChallenge =
    cfMitigated === 'challenge' ||
    textLow.includes('just a moment') ||
    textLow.includes('cf-challenge') ||
    textLow.includes('turnstile');

  const isCfAccessBody =
    textLow.includes('cloudflareaccess.com') ||
    textLow.includes('/cdn-cgi/access') ||
    textLow.includes('cloudflare access') ||
    textLow.includes('cf-access') ||
    (looksHtml &&
      textLow.includes('cloudflare') &&
      (textLow.includes('sign in') || textLow.includes('access') || textLow.includes('code') || textLow.includes('email')));

  const isApiPath = /\/api\/(sync|bootstrap|action)/i.test(params.requestUrl);

  const looksExplicitCloudflare =
    isWafChallenge ||
    cfMitigated === 'access' ||
    isCfUrl ||
    isCfAccessBody;

  const looksPublicHttpsApiGate =
    requestIsPublicHttps &&
    params.parsedJson === null &&
    looksHtml &&
    isApiPath &&
    (params.status === 302 ||
      params.status === 401 ||
      params.status === 403 ||
      (params.status === 200 && Boolean(cfRay)));

  const required =
    !finalIsPrivateLan && (looksExplicitCloudflare || looksPublicHttpsApiGate);

  const diagParts = [
    `HTTP ${params.status || 0}`,
    `cookie=${params.sentCfCookie ? 'inviato' : 'assente'}`,
    `mTLS=${params.usedMtls ? 'attivo' : 'no'}`,
    cfRay ? `ray=${cfRay}` : '',
  ].filter(Boolean);
  const targetLabel = formatHostPath(params.finalUrl);
  const targetHint = targetLabel ? ` → ${targetLabel}` : '';

  const diagSummary = `${diagParts.join(', ')}${targetHint}`;
  let message =
    `Richiesta autenticazione Cloudflare Access (Email + Codice OTP) (${diagSummary}). Premi "Autentica Cloudflare (OTP)" o configura un Service Token.`;
  if (isWafChallenge && !isCfUrl) {
    message = `Cloudflare WAF/Bot Challenge ha bloccato la richiesta API (${diagSummary}). Crea una regola WAF Skip/Allow per /api/* su Cloudflare oppure usa un Service Token.`;
  } else if (params.sentCfCookie) {
    message = `Cloudflare ha comunque rifiutato il cookie OTP inviato (${diagSummary}). Premi "Riautentica OTP" (rigenera il cookie) oppure verifica che su Cloudflare Access non ci sia un secondo blocco/policy su /api/*.`;
  }

  return {
    required,
    authUrl: requestIsPublicHttps ? origin : '',
    message,
  };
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

  const isExternal = isCrossOriginExternalUrl(url);
  if (isExternal || /^https:\/\//i.test(url)) {
    const svcToken = getCloudflareServiceToken();
    if (svcToken.clientId && svcToken.clientSecret) {
      if (!reqHeaders['CF-Access-Client-Id']) {
        reqHeaders['CF-Access-Client-Id'] = svcToken.clientId;
      }
      if (!reqHeaders['CF-Access-Client-Secret']) {
        reqHeaders['CF-Access-Client-Secret'] = svcToken.clientSecret;
      }
    }
  }

  // Su App Android/iOS nativa usa MtlsHttp (se configurato certificato .p12 su HTTPS) o CapacitorHttp
  if (isCapacitorNative() && isExternal) {
    let cfCookie = '';
    if (/^https:\/\//i.test(url)) {
      try {
        const cfPlugin = getCapacitorPlugin<any>('CloudflareAuth');
        const cRes = await cfPlugin?.getCookies?.({ url: getOriginSafe(url) });
        if (cRes?.hasCfAuthorization && cRes?.cfAuthorization) {
          cfCookie = String(cRes.cookieHeader || `CF_Authorization=${cRes.cfAuthorization}`);
          saveStoredCloudflareCookieForUrl(url, cfCookie);
        }
      } catch {}
    }
    if (!cfCookie) {
      cfCookie = getStoredCloudflareCookieForUrl(url);
    }
    const sentCfCookie = cfCookie.includes('CF_Authorization=');
    if (cfCookie) {
      reqHeaders['Cookie'] = mergeCookieHeaders(reqHeaders['Cookie'], cfCookie);
    }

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
          const rawText = typeof mRes?.data === 'string' ? mRes.data : '';
          let parsed: any = mRes?.data ?? null;
          if (typeof parsed === 'string') {
            try {
              parsed = parsed.trim() ? JSON.parse(parsed) : null;
            } catch {
              parsed = null;
            }
          }

          const cfCheck = detectCloudflareAccessChallenge({
            requestUrl: url,
            finalUrl: mRes?.finalUrl,
            status,
            headers: mRes?.headers,
            rawText,
            parsedJson: parsed,
            sentCfCookie,
            usedMtls: true,
          });
          if (cfCheck.required) {
            return {
              ok: false,
              status: status || 401,
              data: null,
              cloudflareAuthRequired: true,
              cloudflareAuthUrl: cfCheck.authUrl,
              error: cfCheck.message,
            };
          }

          const isHtmlResponse = parsed === null && rawText.trimStart().startsWith('<');
          const ok = status >= 200 && status < 300 && !isHtmlResponse;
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
                    (isHtmlResponse
                      ? buildHtmlResponseError(url, mRes?.finalUrl, status)
                      : `Errore HTTP ${status || 'di rete'} dal server mTLS.`),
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
        const rawText = typeof res?.data === 'string' ? res.data : '';
        let parsed: any = res?.data ?? null;
        if (typeof parsed === 'string') {
          try {
            parsed = parsed.trim() ? JSON.parse(parsed) : null;
          } catch {
            parsed = null;
          }
        }

        const cfCheck = detectCloudflareAccessChallenge({
          requestUrl: url,
          finalUrl: res?.url,
          status,
          headers: res?.headers,
          rawText,
          parsedJson: parsed,
          sentCfCookie,
          usedMtls: false,
        });
        if (cfCheck.required) {
          return {
            ok: false,
            status: status || 401,
            data: null,
            cloudflareAuthRequired: true,
            cloudflareAuthUrl: cfCheck.authUrl,
            error: cfCheck.message,
          };
        }

        const isHtmlResponse = parsed === null && rawText.trimStart().startsWith('<');
        const ok = status >= 200 && status < 300 && !isHtmlResponse;
        const rawErrMsg =
          parsed?.error ||
          parsed?.message ||
          (isHtmlResponse
            ? buildHtmlResponseError(url, res?.url, status)
            : `Errore HTTP ${status || 'di rete'} dal server.`);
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
      credentials: isExternal ? 'include' : 'same-origin',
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

    const cfCheck = detectCloudflareAccessChallenge({
      requestUrl: url,
      finalUrl: res.url,
      status: res.status,
      headers: res.headers,
      rawText,
      parsedJson: parsed,
      sentCfCookie: false,
      usedMtls: false,
    });
    if (cfCheck.required) {
      return {
        ok: false,
        status: res.status || 401,
        data: null,
        cloudflareAuthRequired: true,
        cloudflareAuthUrl: cfCheck.authUrl,
        error: cfCheck.message,
      };
    }

    const isHtmlResponse = parsed === null && rawText.trimStart().startsWith('<');
    const ok = res.ok && !isHtmlResponse;
    return {
      ok,
      status: res.status,
      data: parsed as T | null,
      ...(ok
        ? {}
        : {
            error:
              parsed?.error ||
              parsed?.message ||
              (isHtmlResponse
                ? buildHtmlResponseError(url, res.url, res.status)
                : rawText
                  ? rawText.slice(0, 140)
                  : `Errore HTTP ${res.status}`),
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
