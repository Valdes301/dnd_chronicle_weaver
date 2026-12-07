import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

function getAssetDir() {
  const baseDir = process.env.DATABASE_URL
    ? path.dirname(process.env.DATABASE_URL.replace('file:', ''))
    : path.join(process.cwd(), 'data');
  const assetPath = path.join(baseDir, 'assets');
  if (!fs.existsSync(assetPath)) {
    fs.mkdirSync(assetPath, { recursive: true });
  }
  return assetPath;
}

function sanitizeAssetFilename(rawName?: string, fallbackExt = 'jpg'): string {
  const base = path.basename(String(rawName || '').trim()).replace(/[^\w.\-() ]+/g, '_');
  if (!base || base === '.' || base === '..') {
    return `asset_${Date.now()}_${Math.floor(Math.random() * 1000)}.${fallbackExt}`;
  }
  return base;
}

export async function POST(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  try {
    const body = await req.json();
    const images = Array.isArray(body?.images) ? body.images : [];
    if (images.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Nessun file immagine fornito.' },
        { status: 400, headers }
      );
    }

    const assetDir = getAssetDir();
    const savedPaths: string[] = [];

    for (const img of images) {
      if (!img || typeof img !== 'object') continue;
      const rawContent = img.content ?? img.dataUrl ?? img.data ?? img.Content;
      if (typeof rawContent !== 'string' || !rawContent.trim()) continue;

      let base64Payload = rawContent.trim();
      let detectedExt = 'jpg';

      const dataUrlMatch = base64Payload.match(/^data:([^;]+);base64,(.+)$/i);
      if (dataUrlMatch && dataUrlMatch.length === 3) {
        const extMatch = dataUrlMatch[1].match(/\/(png|jpg|jpeg|webp|svg\+xml|svg|gif)/i);
        if (extMatch) {
          const rawExt = extMatch[1].toLowerCase();
          detectedExt = rawExt === 'svg+xml' ? 'svg' : rawExt;
        }
        base64Payload = dataUrlMatch[2];
      }

      const buffer = Buffer.from(base64Payload, 'base64');
      if (buffer.length === 0) continue;

      const rawName = img.name ?? img.filename ?? img.Name;
      let filename = sanitizeAssetFilename(rawName, detectedExt);
      if (!path.extname(filename)) {
        filename = `${filename}.${detectedExt}`;
      }

      fs.writeFileSync(path.join(assetDir, filename), buffer);
      savedPaths.push(`/api/assets/${filename}`);
    }

    if (savedPaths.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Nessuna immagine valida trovata nel pacchetto di backup.' },
        { status: 400, headers }
      );
    }

    return NextResponse.json(
      { success: true, count: savedPaths.length, paths: savedPaths },
      { status: 200, headers }
    );
  } catch (err: any) {
    console.error('[API /backup/assets] Errore:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore salvataggio asset immagine.' },
      { status: 500, headers }
    );
  }
}
