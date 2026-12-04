'use server';

import fs from 'fs';
import path from 'path';
import db from '@/lib/db';
import { actionResponse } from '@/lib/utils';
import { logAiError } from '@/lib/ai-logger';

export async function listAssetFilesAction() {
    try {
        const userAssetDir = path.join(process.cwd(), 'public', 'assets', 'aistudio');
        const systemAssetDir = path.join(process.cwd(), 'public');
        const compendiumAssetDir = path.join(process.cwd(), 'data', 'assets');
        
        const fileList: Array<{ filename: string; path: string; size: number; type: 'user' | 'system' | 'compendium' }> = [];
        
        const scanDir = (dir: string, type: 'user' | 'system' | 'compendium') => {
            if (!fs.existsSync(dir)) return;
            const files = fs.readdirSync(dir);
            for (const filename of files) {
                if (filename.endsWith('.jpg') || filename.endsWith('.png') || filename.endsWith('.jpeg') || filename.endsWith('.webp')) {
                    fileList.push({
                        filename,
                        path: type === 'user' ? `/assets/aistudio/${filename}` : type === 'compendium' ? `/api/assets/${filename}` : `/${filename}`,
                        size: fs.statSync(path.join(dir, filename)).size,
                        type
                    });
                }
            }
        };
            
        scanDir(userAssetDir, 'user');
        scanDir(compendiumAssetDir, 'compendium');
        
        const systemImagePatterns = ['hero-dnd-bg.jpg', 'handout-background.jpg', 'tavern-board-bg.jpg', 'card-background.jpg', 'card-back-magie.jpg', 'card-back-oggetti.jpg'];
        if (fs.existsSync(systemAssetDir)) {
            const pubFiles = fs.readdirSync(systemAssetDir);
            for (const filename of pubFiles) {
                if (systemImagePatterns.includes(filename)) {
                    fileList.push({
                        filename,
                        path: `/${filename}`,
                        size: fs.statSync(path.join(systemAssetDir, filename)).size,
                        type: 'system' as const
                    });
                }
            }
        }
            
        return actionResponse(fileList);
    } catch (e: any) {
        logAiError('assets', e, 'assets', { action: 'listAssetFilesAction' });
        return actionResponse(null, e.message);
    }
}

export async function deleteAssetFileAction(filename: string) {
    try {
        const userAssetDir = path.join(process.cwd(), 'public', 'assets', 'aistudio');
        const compendiumAssetDir = path.join(process.cwd(), 'data', 'assets');
        
        const safeFilename = path.basename(filename);
        
        const userFilePath = path.join(userAssetDir, safeFilename);
        if (fs.existsSync(userFilePath)) {
            fs.unlinkSync(userFilePath);
        }
        
        const compendiumFilePath = path.join(compendiumAssetDir, safeFilename);
        if (fs.existsSync(compendiumFilePath)) {
            fs.unlinkSync(compendiumFilePath);
        }

        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function deleteAllAssetFilesAction(type: 'user' | 'compendium' = 'user') {
    try {
        const targetDir = type === 'user' 
            ? path.join(process.cwd(), 'public', 'assets', 'aistudio')
            : path.join(process.cwd(), 'data', 'assets');
            
        if (!fs.existsSync(targetDir)) return actionResponse({ success: true });
        
        const files = fs.readdirSync(targetDir);
        for (const file of files) {
            if (file !== 'dnd_logo.png' && (file.endsWith('.jpg') || file.endsWith('.png') || file.endsWith('.jpeg') || file.endsWith('.webp'))) {
                const filePath = path.join(targetDir, file);
                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
            }
        }
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

/**
 * Scans DB and asset folders to identify orphan asset files (images not referenced anywhere in DB)
 */
export async function findOrphanAssetsAction() {
    try {
        // Collect referenced image URLs/filenames from DB
        const referenced = new Set<string>();
        
        const tablesAndColumns = [
            { table: 'Monster', cols: ['imageUrl'] },
            { table: 'MagicItem', cols: ['imageUrl'] },
            { table: 'PlayerCharacter', cols: ['imageUrl'] },
        ];

        for (const tc of tablesAndColumns) {
            try {
                for (const col of tc.cols) {
                    const rows = db.prepare(`SELECT ${col} FROM ${tc.table} WHERE ${col} IS NOT NULL AND ${col} != ''`).all() as Record<string, string>[];
                    for (const r of rows) {
                        const val = r[col];
                        if (val) {
                            const filename = path.basename(val.split('?')[0]);
                            referenced.add(filename.toLowerCase());
                        }
                    }
                }
            } catch {}
        }

        // Npc details JSON check
        try {
            const npcs = db.prepare("SELECT details FROM Npc WHERE details IS NOT NULL").all() as { details: string }[];
            for (const n of npcs) {
                if (n.details) {
                    try {
                        const d = JSON.parse(n.details);
                        if (d.imageUrl) referenced.add(path.basename(d.imageUrl.split('?')[0]).toLowerCase());
                    } catch {}
                }
            }
        } catch {}

        // LoreEntry check
        try {
            const loreRows = db.prepare("SELECT content FROM LoreEntry WHERE content LIKE '%/api/assets/%' OR content LIKE '%/assets/%'").all() as { content: string }[];
            for (const l of loreRows) {
                const matches = l.content.match(/\/api\/assets\/[^\s"')\]]+/g) || [];
                for (const m of matches) {
                    referenced.add(path.basename(m.split('?')[0]).toLowerCase());
                }
            }
        } catch {}

        const userAssetDir = path.join(process.cwd(), 'public', 'assets', 'aistudio');
        const compendiumAssetDir = path.join(process.cwd(), 'data', 'assets');

        const orphans: Array<{ filename: string; path: string; size: number; type: 'user' | 'compendium' }> = [];

        const checkDir = (dir: string, type: 'user' | 'compendium') => {
            if (!fs.existsSync(dir)) return;
            const files = fs.readdirSync(dir);
            for (const file of files) {
                if (file === 'dnd_logo.png') continue;
                if (file.endsWith('.jpg') || file.endsWith('.png') || file.endsWith('.jpeg') || file.endsWith('.webp')) {
                    if (!referenced.has(file.toLowerCase())) {
                        orphans.push({
                            filename: file,
                            path: type === 'user' ? `/assets/aistudio/${file}` : `/api/assets/${file}`,
                            size: fs.statSync(path.join(dir, file)).size,
                            type
                        });
                    }
                }
            }
        };

        checkDir(userAssetDir, 'user');
        checkDir(compendiumAssetDir, 'compendium');

        return actionResponse(orphans);
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

/**
 * Removes orphan asset files from disk
 */
export async function cleanOrphanAssetsAction(filenames?: string[]) {
    try {
        const userAssetDir = path.join(process.cwd(), 'public', 'assets', 'aistudio');
        const compendiumAssetDir = path.join(process.cwd(), 'data', 'assets');

        let targetFilenames = filenames;
        if (!targetFilenames) {
            const orphansRes = await findOrphanAssetsAction();
            if (orphansRes.success && orphansRes.data) {
                targetFilenames = orphansRes.data.map((o: { filename: string }) => o.filename);
            } else {
                targetFilenames = [];
            }
        }

        let deletedCount = 0;
        for (const fname of (targetFilenames || [])) {
            const safeFname = path.basename(fname);
            const userFile = path.join(userAssetDir, safeFname);
            const compendiumFile = path.join(compendiumAssetDir, safeFname);

            if (fs.existsSync(userFile)) {
                fs.unlinkSync(userFile);
                deletedCount++;
            }
            if (fs.existsSync(compendiumFile)) {
                fs.unlinkSync(compendiumFile);
                deletedCount++;
            }
        }

        return actionResponse({ success: true, deletedCount });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}
