import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isPrivateLanHostname(hostname: string): boolean {
  if (!hostname) return false;
  const h = hostname.toLowerCase();
  if (ALLOWED_LOCAL_HOSTS.has(h) || h.endsWith('.local')) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  const m172 = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (m172) {
    const oct = Number(m172[1]);
    if (oct >= 16 && oct <= 31) return true;
  }
  return false;
}

export function resolveAllowedCorsOrigin(req: NextRequest): string | null {
  const origin = req.headers.get('origin')?.trim();
  if (!origin) return null;

  // Permetti origin di Capacitor Android/iOS (WebView locale)
  if (
    origin === 'https://localhost' ||
    origin === 'http://localhost' ||
    origin === 'capacitor://localhost' ||
    origin === 'ionic://localhost'
  ) {
    return origin;
  }

  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'capacitor:') {
      return null;
    }

    const reqHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(':')[0].toLowerCase();
    if (reqHost && parsed.hostname.toLowerCase() === reqHost) {
      return origin;
    }

    if (isPrivateLanHostname(parsed.hostname)) {
      return origin;
    }

    if (
      parsed.hostname.endsWith('.trycloudflare.com') ||
      parsed.hostname.endsWith('.run.app')
    ) {
      return origin;
    }
  } catch {
    return null;
  }

  return null;
}

export function buildCorsHeaders(
  req: NextRequest,
  methods = 'GET, POST, OPTIONS'
): Record<string, string> {
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };

  const allowedOrigin = resolveAllowedCorsOrigin(req);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Access-Control-Allow-Methods'] = methods;
    headers['Access-Control-Allow-Headers'] =
      'Content-Type, Authorization, X-Sync-Token, X-Device-Id, CF-Access-Client-Id, CF-Access-Client-Secret';
    headers['Access-Control-Max-Age'] = '3600';
  }

  return headers;
}

export function handleCorsOptions(req: NextRequest, methods = 'GET, POST, OPTIONS') {
  const headers = buildCorsHeaders(req, methods);
  return new NextResponse(null, { status: 204, headers });
}
