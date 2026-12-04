import { NextRequest, NextResponse } from 'next/server';
import { testGeminiModel } from '@/ai/genai-client';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const modelName = typeof body?.modelName === 'string' ? body.modelName.trim() : '';

    if (!modelName) {
      return NextResponse.json(
        { success: false, error: 'Nome del modello non valido.' },
        { status: 400 }
      );
    }

    const res = await testGeminiModel(modelName);
    if (!res.success) {
      return NextResponse.json(
        {
          success: false,
          error: res.error || 'Errore sconosciuto durante il test del modello.',
          latencyMs: res.latencyMs,
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        message: res.message,
        latencyMs: res.latencyMs,
      },
    });
  } catch (e: any) {
    return NextResponse.json(
      {
        success: false,
        error: e?.message || 'Errore interno durante il test del modello.',
      },
      { status: 500 }
    );
  }
}
