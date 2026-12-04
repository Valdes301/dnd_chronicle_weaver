import { NextRequest, NextResponse } from 'next/server';
import { getAppSetting, setAppSetting } from '@/lib/db';
import { updateGenkitActiveModel } from '@/ai/genkit';
import {
  getStoredModelsList,
  isDeprecatedGeminiModel,
  DEFAULT_PRESET_MODELS,
  AI_MODELS_PRESET_VERSION,
  type PresetModelItem,
} from '@/lib/actions/utils';

export const dynamic = 'force-dynamic';

const SERVICES = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'] as const;

function resolveCleanModel(raw: string | null | undefined, fallback = 'gemini-4-hydrogen'): string {
  const clean = raw ? raw.trim() : '';
  const isValid =
    clean &&
    clean.toLowerCase() !== 'default' &&
    !clean.toLowerCase().includes('globale') &&
    !clean.toLowerCase().includes('global') &&
    !isDeprecatedGeminiModel(clean);
  return isValid ? clean : fallback;
}

export async function GET() {
  try {
    const saved = getAppSetting('active_ai_model');
    const cleanSaved = saved ? saved.trim() : '';
    const isValidSaved =
      Boolean(cleanSaved) &&
      cleanSaved.toLowerCase() !== 'default' &&
      !cleanSaved.toLowerCase().includes('globale') &&
      !cleanSaved.toLowerCase().includes('global') &&
      !isDeprecatedGeminiModel(cleanSaved);

    const activeModel = isValidSaved ? cleanSaved : 'gemini-4-hydrogen';
    const models = getStoredModelsList();

    const sectionModels: Record<string, string> = {};
    for (const s of SERVICES) {
      sectionModels[s] = resolveCleanModel(getAppSetting(`model_service_${s}`), activeModel);
    }

    return NextResponse.json({
      success: true,
      data: {
        activeModel,
        isCustom: !models.some((m) => m.id === activeModel),
        source: isValidSaved ? 'database' : 'default',
        models,
        sectionModels,
      },
    });
  } catch (e: any) {
    return NextResponse.json(
      { success: false, error: e?.message || 'Errore lettura configurazione modelli.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'saveActive') {
      const rawName = typeof body?.modelName === 'string' ? body.modelName : '';
      if (!rawName.trim()) {
        return NextResponse.json({ success: false, error: 'Il nome del modello non può essere vuoto.' }, { status: 400 });
      }
      const cleanName = rawName.trim().replace(/^googleai\//i, '');
      if (isDeprecatedGeminiModel(cleanName)) {
        return NextResponse.json({ success: false, error: `Il modello "${cleanName}" è deprecato e non più supportato.` }, { status: 400 });
      }

      setAppSetting('active_ai_model', cleanName);
      process.env.GEMINI_FLASH_MODEL = cleanName;
      updateGenkitActiveModel(cleanName);

      // Propaga automaticamente il modello attivo globale a tutte le 5 sezioni
      const sectionModels: Record<string, string> = {};
      for (const s of SERVICES) {
        setAppSetting(`model_service_${s}`, cleanName);
        sectionModels[s] = cleanName;
      }

      let models = getStoredModelsList();
      if (!models.some((m) => m.id.toLowerCase() === cleanName.toLowerCase())) {
        const newModel: PresetModelItem = {
          id: cleanName,
          label: cleanName,
          name: cleanName,
          category: 'custom',
          description: 'Modello personalizzato aggiunto manualmente.',
          badge: cleanName.includes('gemini-4') ? 'Gemini 4' : 'Personalizzato',
          badgeVariant: 'outline',
        };
        models = [...models, newModel];
        setAppSetting('ai_models_list', JSON.stringify(models));
        setAppSetting('custom_ai_models_list', JSON.stringify(models));
        setAppSetting('ai_models_preset_version', AI_MODELS_PRESET_VERSION);
      }

      return NextResponse.json({ success: true, data: { activeModel: cleanName, sectionModels, models } });
    }

    if (action === 'saveSections') {
      const incoming = body?.sectionModels && typeof body.sectionModels === 'object' ? body.sectionModels : {};
      const activeFallback = resolveCleanModel(getAppSetting('active_ai_model'), 'gemini-4-hydrogen');
      const savedSections: Record<string, string> = {};
      for (const s of SERVICES) {
        const rawVal = typeof incoming[s] === 'string' ? incoming[s] : '';
        const val = resolveCleanModel(rawVal, activeFallback);
        setAppSetting(`model_service_${s}`, val);
        savedSections[s] = val;
      }
      return NextResponse.json({ success: true, data: { sectionModels: savedSections } });
    }

    if (action === 'addCustom') {
      const rawId = typeof body?.modelId === 'string' ? body.modelId : '';
      if (!rawId.trim()) {
        return NextResponse.json({ success: false, error: 'Specificare un identificativo di modello valido.' }, { status: 400 });
      }
      const cleanId = rawId.trim().replace(/^googleai\//i, '');
      if (isDeprecatedGeminiModel(cleanId)) {
        return NextResponse.json({ success: false, error: `Il modello "${cleanId}" è deprecato e non può essere aggiunto.` }, { status: 400 });
      }

      let models = getStoredModelsList();
      const existing = models.find((m) => m.id.toLowerCase() === cleanId.toLowerCase());
      if (existing) {
        return NextResponse.json({ success: true, data: { models, model: existing, alreadyExisted: true } });
      }

      const resolvedLabel = (typeof body?.label === 'string' && body.label.trim()) ? body.label.trim() : cleanId;
      const resolvedDesc = (typeof body?.description === 'string' && body.description.trim())
        ? body.description.trim()
        : 'Modello personalizzato aggiunto manualmente.';

      const newModel: PresetModelItem = {
        id: cleanId,
        label: resolvedLabel,
        name: resolvedLabel,
        category: 'custom',
        description: resolvedDesc,
        badge: cleanId.includes('gemini-4') ? 'Gemini 4' : 'Personalizzato',
        badgeVariant: 'outline',
      };

      models = [...models, newModel];
      setAppSetting('ai_models_list', JSON.stringify(models));
      setAppSetting('custom_ai_models_list', JSON.stringify(models));
      setAppSetting('ai_models_preset_version', AI_MODELS_PRESET_VERSION);

      return NextResponse.json({ success: true, data: { models, model: newModel, alreadyExisted: false } });
    }

    if (action === 'deleteModel') {
      const rawId = typeof body?.modelId === 'string' ? body.modelId : '';
      if (!rawId.trim()) {
        return NextResponse.json({ success: false, error: 'Identificativo modello non valido.' }, { status: 400 });
      }
      const cleanId = rawId.trim();
      const models = getStoredModelsList();
      const filtered = models.filter((m) => m.id.toLowerCase() !== cleanId.toLowerCase());
      if (filtered.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Impossibile eliminare tutti i modelli. Deve rimanere almeno un modello nella lista.' },
          { status: 400 }
        );
      }

      setAppSetting('ai_models_list', JSON.stringify(filtered));
      setAppSetting('custom_ai_models_list', JSON.stringify(filtered));
      setAppSetting('ai_models_preset_version', AI_MODELS_PRESET_VERSION);

      const currentActive = resolveCleanModel(getAppSetting('active_ai_model'), filtered[0].id);
      let newActive = currentActive;
      if (currentActive.toLowerCase() === cleanId.toLowerCase()) {
        newActive = filtered[0].id;
        setAppSetting('active_ai_model', newActive);
        process.env.GEMINI_FLASH_MODEL = newActive;
        updateGenkitActiveModel(newActive);
      }

      const sectionModels: Record<string, string> = {};
      for (const s of SERVICES) {
        const currentSec = getAppSetting(`model_service_${s}`);
        if (currentSec && currentSec.trim().toLowerCase() === cleanId.toLowerCase()) {
          setAppSetting(`model_service_${s}`, newActive);
          sectionModels[s] = newActive;
        } else {
          sectionModels[s] = resolveCleanModel(currentSec, newActive);
        }
      }

      return NextResponse.json({ success: true, data: { models: filtered, activeModel: newActive, sectionModels } });
    }

    if (action === 'reorderModels') {
      const orderedIds = Array.isArray(body?.orderedIds)
        ? body.orderedIds.map((id: any) => String(id).trim()).filter(Boolean)
        : [];
      if (orderedIds.length === 0) {
        return NextResponse.json({ success: false, error: 'Ordine modelli non valido.' }, { status: 400 });
      }

      const currentModels = getStoredModelsList();
      const byIdLower = new Map<string, PresetModelItem>();
      for (const m of currentModels) {
        byIdLower.set(m.id.toLowerCase(), m);
      }

      const reordered: PresetModelItem[] = [];
      const seen = new Set<string>();
      for (const id of orderedIds) {
        const lower = id.toLowerCase();
        const found = byIdLower.get(lower);
        if (found && !seen.has(lower)) {
          reordered.push(found);
          seen.add(lower);
        }
      }
      for (const m of currentModels) {
        const lower = m.id.toLowerCase();
        if (!seen.has(lower)) {
          reordered.push(m);
          seen.add(lower);
        }
      }

      setAppSetting('ai_models_list', JSON.stringify(reordered));
      setAppSetting('custom_ai_models_list', JSON.stringify(reordered));
      setAppSetting('ai_models_preset_version', AI_MODELS_PRESET_VERSION);

      return NextResponse.json({ success: true, data: { models: reordered } });
    }

    if (action === 'resetModels') {
      setAppSetting('ai_models_list', JSON.stringify(DEFAULT_PRESET_MODELS));
      setAppSetting('custom_ai_models_list', JSON.stringify(DEFAULT_PRESET_MODELS));
      setAppSetting('ai_models_preset_version', AI_MODELS_PRESET_VERSION);
      return NextResponse.json({ success: true, data: { models: DEFAULT_PRESET_MODELS } });
    }

    return NextResponse.json({ success: false, error: 'Azione non riconosciuta.' }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json(
      { success: false, error: e?.message || 'Errore interno salvataggio configurazione modelli.' },
      { status: 500 }
    );
  }
}
