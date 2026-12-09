import { NextRequest, NextResponse } from 'next/server';
import { buildCorsHeaders, handleCorsOptions } from '@/lib/sync/server-cors';
import {
  extractSyncTokenFromHeaders,
  listServerAssets,
  readServerAssetAsDataUrl,
  saveServerAssetsFromPayload,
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
      { success: false, error: 'Token di sincronizzazione non valido o mancante.' },
      { status: 401, headers }
    );
  }

  try {
    const name = req.nextUrl.searchParams.get('name');
    if (name) {
      const asset = readServerAssetAsDataUrl(name);
      if (!asset) {
        return NextResponse.json(
          { success: false, error: 'Asset non trovato o nome non valido.' },
          { status: 404, headers }
        );
      }
      return NextResponse.json({ success: true, ...asset }, { status: 200, headers });
    }

    const assets = listServerAssets();
    return NextResponse.json({ success: true, assets }, { status: 200, headers });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore lettura asset di sincronizzazione.' },
      { status: 500, headers }
    );
  }
}

export async function POST(req: NextRequest) {
  const headers = buildCorsHeaders(req, 'GET, POST, OPTIONS');
  const token = extractSyncTokenFromHeaders(req.headers);

  if (!verifySyncToken(token)) {
    return NextResponse.json(
      { success: false, error: 'Token di sincronizzazione non valido o mancante.' },
      { status: 401, headers }
    );
  }

  try {
    const body = await req.json();
    const images = Array.isArray(body?.images) ? body.images : [];
    if (images.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Nessun asset immagine fornito.' },
        { status: 400, headers }
      );
    }

    const result = saveServerAssetsFromPayload(images);
    return NextResponse.json({ success: true, ...result }, { status: 200, headers });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore salvataggio asset su server.' },
      { status: 500, headers }
    );
  }
}
