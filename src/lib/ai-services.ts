export type AiServiceId = 'STORY' | 'SUMMARY' | 'WORLD' | 'SHOPS' | 'EXTRACTION' | 'IMPORT';
export type ApiKeySlotId = 'GLOBAL' | AiServiceId;

export type ApiKeySource =
  | 'database'
  | 'env'
  | 'byok'
  | 'global_fallback'
  | 'disabled'
  | 'missing';

export interface AiServiceDefinition {
  id: AiServiceId;
  envVar: string;
  label: string;
  shortLabel: string;
  description: string;
}

export const GLOBAL_API_KEY_SLOT = {
  id: 'GLOBAL' as const,
  envVar: 'GEMINI_API_KEY_MASTER',
  label: 'Chiave API Globale (Master)',
  description:
    'Usata automaticamente dalle sezioni che non hanno una chiave dedicata. Su server legge GEMINI_API_KEY_MASTER dal container/environment salvo sostituzione o disattivazione.',
};

export const AI_SERVICE_DEFINITIONS: AiServiceDefinition[] = [
  {
    id: 'STORY',
    envVar: 'GEMINI_API_KEY_STORY',
    label: 'Narrazione, Quest & Oracolo',
    shortLabel: 'STORY',
    description: 'Generazione nuove sessioni/quest, Oracolo del DM, combattimenti, tesori e spunti.',
  },
  {
    id: 'SUMMARY',
    envVar: 'GEMINI_API_KEY_SUMMARY',
    label: 'Riassunti & Archi Narrativi',
    shortLabel: 'SUMMARY',
    description: 'Sinossi iniziale campagna, aggiornamento cronaca e sintesi degli archi narrativi.',
  },
  {
    id: 'WORLD',
    envVar: 'GEMINI_API_KEY_WORLD',
    label: 'Architetto Mondo, PNG & Mappe',
    shortLabel: 'WORLD',
    description: 'Creazione ed elaborazione PNG, luoghi, atmosfere e generazione mappe SVG.',
  },
  {
    id: 'SHOPS',
    envVar: 'GEMINI_API_KEY_SHOPS',
    label: 'Botteghe & Mercanti',
    shortLabel: 'SHOPS',
    description: 'Generazione inventari empori, locande, mercanti speciali ed equipaggiamenti.',
  },
  {
    id: 'EXTRACTION',
    envVar: 'GEMINI_API_KEY_EXTRACTION',
    label: 'Estrazione Entità & Scan',
    shortLabel: 'EXTRACTION',
    description: 'Analisi quest manuali, estrazione bottini/PNG/mostri e ricostruzione compendio.',
  },
  {
    id: 'IMPORT',
    envVar: 'GEMINI_API_KEY_IMPORT',
    label: 'Importatore Manuali, PDF & Lore',
    shortLabel: 'IMPORT',
    description: 'Catalogazione OCR da PDF/immagini, dossier di Lore, sintesi inbox ed espansione testi.',
  },
];

export const AI_SERVICE_ENV_MAP: Record<AiServiceId, string> = {
  STORY: 'GEMINI_API_KEY_STORY',
  EXTRACTION: 'GEMINI_API_KEY_EXTRACTION',
  WORLD: 'GEMINI_API_KEY_WORLD',
  SHOPS: 'GEMINI_API_KEY_SHOPS',
  SUMMARY: 'GEMINI_API_KEY_SUMMARY',
  IMPORT: 'GEMINI_API_KEY_IMPORT',
};

export interface ApiKeySlotStatus {
  slot: ApiKeySlotId;
  envVar: string;
  label: string;
  description: string;
  configured: boolean;
  ownConfigured: boolean;
  source: ApiKeySource;
  maskedPreview: string;
  envDetected: boolean;
  envMaskedPreview: string | null;
  activeModel: string;
}
