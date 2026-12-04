import { NextRequest, NextResponse } from 'next/server';
import {
  createCampaign,
  updateCampaignInfo,
  deleteCampaign,
} from '@/lib/actions/campaigns';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action;

    if (action === 'createCampaign') {
      const payload = body?.data || {};
      const res = await createCampaign(payload);
      if (!res?.success) {
        return NextResponse.json(
          { success: false, data: null, error: res?.error || 'Errore creazione campagna.' },
          { status: 500 }
        );
      }
      const created = res.data || {};
      return NextResponse.json({
        success: true,
        data: {
          ...created,
          campaign: created.campaign || created,
          progress: created.progress || 'Campagna creata con successo.',
        },
        error: null,
      });
    }

    if (action === 'updateCampaignInfo') {
      const res = await updateCampaignInfo(body.campaignId, body.name, body.setting);
      return NextResponse.json(res, { status: res?.success ? 200 : 500 });
    }

    if (action === 'deleteCampaign') {
      const res = await deleteCampaign(body.campaignId);
      return NextResponse.json(res, { status: res?.success ? 200 : 500 });
    }

    return NextResponse.json(
      { success: false, data: null, error: 'Azione campagna non valida.' },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, data: null, error: err?.message || 'Errore interno API campagne.' },
      { status: 500 }
    );
  }
}
