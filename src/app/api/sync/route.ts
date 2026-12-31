import { NextRequest, NextResponse } from 'next/server';
import { buildCorsHeaders, handleCorsOptions } from '@/lib/sync/server-cors';
import {
  applyClientSyncToServer,
  diagnoseSyncTokenFailure,
  exportServerGeminiApiKeys,
  exportServerSyncPayload,
  extractSyncTokenFromHeaders,
  getServerSyncStatus,
  listServerAssets,
  verifySyncToken,
} from '@/lib/sync/server-sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function OPTIONS(req: NextRequest) {
  return handleCorsOptions(req, 'GET, POST, OPTIONS');
}

export async function GET(req: NextRequest) {
  const headers = buildCorsHeaders(req, 'GET, POST, OPTIONS');
  const token = extractSyncTokenFromHeaders(req.headers);

  if (!verifySyncToken(token)) {
    return NextResponse.json(
      { success: false, error: diagnoseSyncTokenFailure(token) },
      { status: 401, headers }
    );
  }

  try {
    const action = (req.nextUrl.searchParams.get('action') || 'status').trim();

    if (action === 'pull') {
      const tables = exportServerSyncPayload();
      const assets = listServerAssets();
      const includeApiKeysParam = (req.nextUrl.searchParams.get('includeApiKeys') || '').trim().toLowerCase();
      const includeApiKeys = includeApiKeysParam === '1' || includeApiKeysParam === 'true';
      return NextResponse.json(
        {
          success: true,
          serverTime: new Date().toISOString(),
          tables,
          assets,
          ...(includeApiKeys ? { apiKeys: exportServerGeminiApiKeys() } : {}),
        },
        { status: 200, headers }
      );
    }

    const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim();
    const protoRaw = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
    const proto =
      protoRaw === 'https' || protoRaw === 'http'
        ? protoRaw
        : /^(\d{1,3}\.|localhost|127\.|.*\.local)/i.test(host)
          ? 'http'
          : 'https';
    const requestOrigin = host ? `${proto}://${host}` : '';
    const status = getServerSyncStatus(requestOrigin);
    return NextResponse.json({ success: true, ...status }, { status: 200, headers });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore lettura stato sincronizzazione server.' },
      { status: 500, headers }
    );
  }
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req, 'GET, POST, OPTIONS');
  const token = extractSyncTokenFromHeaders(req.headers);

  if (!verifySyncToken(token)) {
    return NextResponse.json(
      { success: false, error: diagnoseSyncTokenFailure(token) },
      { status: 401, headers }
    );
  }

  try {
    const body = await req.json();
    const mode = body?.mode === 'push_overwrite' ? 'push_overwrite' : 'merge';
    const tables = body?.tables;

    if (!tables || typeof tables !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Payload tabelle mancante o non valido.' },
        { status: 400, headers }
      );
    }

    const includeApiKeys = Boolean(body?.includeApiKeys);
    const result = applyClientSyncToServer(tables, mode);
    return NextResponse.json(
      {
        success: true,
        ...result,
        ...(mode !== 'push_overwrite' && includeApiKeys ? { apiKeys: exportServerGeminiApiKeys() } : {}),
      },
      { status: 200, headers }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore sincronizzazione verso il server.' },
      { status: 500, headers }
    );
  }
}
