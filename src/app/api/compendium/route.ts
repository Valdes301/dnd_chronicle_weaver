import { NextRequest, NextResponse } from 'next/server';
import {
  deleteMagicItem,
  deleteMonster,
  deleteSkill,
  deleteSpell,
  saveMagicItem,
  saveMonster,
  saveSkill,
  saveSpell,
} from '@/lib/actions/compendium';
import { deletePlayerCharacter, savePlayerCharacter } from '@/lib/actions/characters';
import { toggleItemPossession } from '@/lib/actions/world';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action;

    let res: any;
    switch (action) {
      case 'savePlayerCharacter':
        res = await savePlayerCharacter(body.pc);
        break;
      case 'deletePlayerCharacter':
        res = await deletePlayerCharacter(body.id);
        break;
      case 'saveSkill':
        res = await saveSkill(body.skill);
        break;
      case 'deleteSkill':
        res = await deleteSkill(body.id);
        break;
      case 'toggleItemPossession':
        res = await toggleItemPossession(body.campaignId, body.itemName);
        break;
      case 'saveMagicItem':
        res = await saveMagicItem(body.item);
        break;
      case 'deleteMagicItem':
        res = await deleteMagicItem(body.id);
        break;
      case 'saveMonster':
        res = await saveMonster(body.monster);
        break;
      case 'deleteMonster':
        res = await deleteMonster(body.idOrName, body.name, body.campaignId);
        break;
      case 'saveSpell':
        res = await saveSpell(body.spell);
        break;
      case 'deleteSpell':
        res = await deleteSpell(body.id);
        break;
      default:
        return NextResponse.json(
          { success: false, data: null, error: 'Azione compendio non valida.' },
          { status: 400 }
        );
    }

    return NextResponse.json(res, { status: res?.success ? 200 : 500 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, data: null, error: err?.message || 'Errore interno API compendio.' },
      { status: 500 }
    );
  }
}
