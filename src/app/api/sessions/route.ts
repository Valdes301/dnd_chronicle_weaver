import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionLoot,
  deleteSession,
  importSession,
  reorderSessions,
  summarizeCampaign,
  toggleSessionReadStatus,
  updateSessionNotes,
  updateSessionNumber,
  updateSessionTitle,
  updateSessionXp,
} from '@/lib/actions/campaigns';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action;

    let res: any;
    switch (action) {
      case 'importSession':
        res = await importSession(body.notes, body.title, body.campaignId, body.sessionNumber);
        break;
      case 'summarizeCampaign':
        res = await summarizeCampaign(body.campaignId);
        break;
      case 'updateSessionTitle':
        res = await updateSessionTitle(body.sessionId, body.title);
        break;
      case 'updateSessionNumber':
        res = await updateSessionNumber(body.sessionId, body.sessionNumber);
        break;
      case 'updateSessionNotes':
        res = await updateSessionNotes(body.sessionId, body.notes);
        break;
      case 'deleteSession':
        res = await deleteSession(body.sessionId);
        break;
      case 'reorderSessions':
        res = await reorderSessions(body.orderedIds);
        break;
      case 'updateSessionXp':
        res = await updateSessionXp(body.sessionId, body.xp);
        break;
      case 'toggleSessionReadStatus':
        res = await toggleSessionReadStatus(body.sessionId);
        break;
      case 'clearSessionLoot':
        res = await clearSessionLoot(body.sessionId);
        break;
      default:
        return NextResponse.json(
          { success: false, data: null, error: 'Azione sessione non valida.' },
          { status: 400 }
        );
    }

    return NextResponse.json(res, { status: res?.success ? 200 : 500 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, data: null, error: err?.message || 'Errore interno API sessioni.' },
      { status: 500 }
    );
  }
}
