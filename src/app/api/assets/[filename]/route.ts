import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { buildCorsHeaders, handleCorsOptions } from '@/lib/sync/server-cors';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
    return handleCorsOptions(req, 'GET, OPTIONS');
}

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ filename: string }> }
) {
    const corsHeaders = buildCorsHeaders(request, 'GET, OPTIONS');
    const params = await context.params;
    const rawFilename = params?.filename || '';
    const filename = decodeURIComponent(rawFilename);

    if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
        return new NextResponse('Richiesta non valida', { status: 400, headers: corsHeaders });
    }

    const baseDir = process.env.DATABASE_URL 
        ? path.dirname(process.env.DATABASE_URL.replace('file:', '')) 
        : path.join(process.cwd(), 'data');

    const candidatePaths = [
        path.join(baseDir, 'assets', filename),
        path.join(process.cwd(), 'data', 'assets', filename),
        path.join(process.cwd(), 'public', 'assets', 'aistudio', filename),
        path.join(process.cwd(), 'public', filename),
        path.resolve('/app', 'data', 'assets', filename),
        path.resolve('/app', 'public', filename),
        path.resolve('./data/assets', filename),
        path.resolve('./public', filename),
        path.resolve('../public', filename),
    ];

    let foundPath: string | null = null;
    for (const p of candidatePaths) {
        if (fs.existsSync(p)) {
            foundPath = p;
            break;
        }
    }

    if (!foundPath) {
        return new NextResponse('File non trovato', {
            status: 404,
            headers: { ...corsHeaders, 'Cache-Control': 'no-store' },
        });
    }

    try {
        const stat = fs.statSync(foundPath);
        const etag = `"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
        const ifNoneMatch = request.headers.get('if-none-match');
        const mimeType = getMimeType(filename);

        if (ifNoneMatch && ifNoneMatch === etag) {
            return new NextResponse(null, {
                status: 304,
                headers: {
                    ...corsHeaders,
                    'ETag': etag,
                    'Cache-Control': 'no-cache, must-revalidate',
                },
            });
        }

        const fileBuffer = fs.readFileSync(foundPath);

        return new NextResponse(new Uint8Array(fileBuffer), {
            headers: {
                ...corsHeaders,
                'Content-Type': mimeType,
                'ETag': etag,
                'Cache-Control': 'no-cache, must-revalidate',
            },
        });
    } catch (error) {
        console.error('[Assets Route] Errore lettura file:', foundPath, error);
        return new NextResponse('Errore server', { status: 500, headers: corsHeaders });
    }
}

function getMimeType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    switch (ext) {
        case '.jpg':
        case '.jpeg':
            return 'image/jpeg';
        case '.png':
            return 'image/png';
        case '.svg':
            return 'image/svg+xml';
        case '.webp':
            return 'image/webp';
        case '.gif':
            return 'image/gif';
        default:
            return 'application/octet-stream';
    }
}
