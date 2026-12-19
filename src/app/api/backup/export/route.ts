import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const EXPORT_TABLES = [
  'Campaign',
  'StoryArc',
  'Session',
  'MagicItem',
  'Monster',
  'SessionLoot',
  'Reward',
  'CharacterEvent',
  'PlayerCharacter',
  'CharacterBackpackItem',
  'CustomSpell',
  'CustomSkill',
  'PossessedItems',
  'LetterPreset',
  'Shop',
  'WorldLocation',
  'Npc',
  'Combat',
  'HomebrewRule',
  'LoreEntry',
  'LoreVersion',
  'SystemPrompt',
  'ApiUsage',
  'Device',
  'PlayerMessage',
  'AppSetting',
  'SystemSetting',
];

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

export async function GET(req: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  try {
    const type = req.nextUrl.searchParams.get('type') || 'data';

    if (type === 'assets') {
      const assets: { name: string; content: string }[] = [];
      const dir = getAssetDir();
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir);
        for (const file of files) {
          const filePath = path.join(dir, file);
          const stat = fs.statSync(filePath);
          if (!stat.isFile()) continue;
          const content = fs.readFileSync(filePath, { encoding: 'base64' });
          assets.push({ name: file, content });
        }
      }
      return NextResponse.json({ success: true, data: { Assets: assets } }, { status: 200, headers });
    }

    const backup: Record<string, any[]> = {};
    for (const table of EXPORT_TABLES) {
      try {
        if (table === 'AppSetting') {
          backup[table] = db
            .prepare(`SELECT * FROM "AppSetting" WHERE key != 'gemini_api_key' AND key NOT LIKE 'api_key_override_%'`)
            .all();
        } else {
          backup[table] = db.prepare(`SELECT * FROM "${table}"`).all();
        }
      } catch {
        backup[table] = [];
      }
    }

    return NextResponse.json({ success: true, data: backup }, { status: 200, headers });
  } catch (err: any) {
    console.error('[API /backup/export] Errore:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Errore durante esportazione backup.' },
      { status: 500, headers }
    );
  }
}
