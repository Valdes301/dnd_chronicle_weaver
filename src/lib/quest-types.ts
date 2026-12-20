import { z } from 'zod';
export type {
  SelectedPcConfig,
  SelectedNpcConfig,
  SelectedItemConfig,
  SelectedLocationConfig,
  SelectedSpellConfig,
  SelectedSkillConfig,
  SelectedPreviousQuestLink,
  NpcQuestRole,
  ItemQuestRole,
  GranularQuestConfig,
} from './types';

export const GenerateNextSessionInputSchema = z.object({
  campaignName: z.string().optional().default('Campagna D&D').describe('Il nome della campagna D&D.'),
  campaignSetting: z.string().optional().default('Ambientazione Fantasy D&D 5e').describe("L'ambientazione della campagna D&D."),
  campaignSummary: z
    .string()
    .optional()
    .describe("Un riassunto generale dell'intera campagna per il contesto a lungo termine."),
  recentSessionsSummary: z
    .string()
    .optional()
    .describe('Riassunto o estratto delle sessioni precedenti selezionate per continuità.'),
  playerCharacters: z
    .string()
    .optional()
    .default('Gruppo di avventurieri (Livello 3)')
    .describe('Dati JSON o formattati dei Personaggi Giocanti (PG) selezionati con ideali, legami, difetti, magie e abilità.'),
  customPrompt: z
    .string()
    .optional()
    .default('')
    .describe("Il prompt / indicazioni principali del Dungeon Master per questa specifica quest."),
  storyToModify: z
    .string()
    .optional()
    .describe('La bozza precedente da raffinare o modificare.'),
  modificationRequest: z
    .string()
    .optional()
    .describe('Istruzioni di modifica specifica fornite dal Master.'),
  homebrewRules: z
    .string()
    .optional()
    .describe('Regole personalizzate di campagna da rispettare.'),
  loreContext: z
    .string()
    .optional()
    .describe('Dossier di lore, città, fazioni ed enciclopedia geografica.'),
  systemOverride: z
    .string()
    .optional()
    .describe('Sovrascrittura facoltativa del System Prompt.'),
  granularDirectives: z
    .string()
    .optional()
    .describe('Direttive granulari dettagliate: ruoli dei PNG, oggetti con contesto, incantesimi, abilità, agganci specifici a vecchie quest, ambientazione e tono narrativo.'),
  selectedModel: z
    .string()
    .optional()
    .describe('Il modello AI selezionato per la generazione o per i fallback.'),
  config: z.any().optional().describe('Configurazione granulare grezza passata come fallback'),
});

export type GenerateNextSessionInput = z.infer<typeof GenerateNextSessionInputSchema>;

export const GenerateNextSessionEntitySchema = z.object({
  name: z.string().describe('Nome del PNG, Oggetto Magico, Mostro o Luogo.'),
  type: z.string().default('NPC').describe('Tipo di entità: NPC, MagicItem, Monster, Location, Lore.'),
  description: z.string().describe('Descrizione dettagliata, aspetto, lore, ruolo narrativo e caratteristiche.'),
  stats: z.any().optional().describe('Statistiche complete di gioco D&D 5e.')
});

export const GenerateNextSessionOutputSchema = z.object({
  titleProposal: z
    .string()
    .optional()
    .default('Nuova Quest')
    .describe('Un titolo evocativo, solenne ed entusiasmante per la sessione o quest.'),
  sessionOutline: z
    .string()
    .optional()
    .default('')
    .describe('La narrazione dettagliata, ricca ed esaustiva della sessione in Markdown con scene, riquadri da leggere ad alta voce (> ...), dialoghi completi dei PNG, bivi morali e prove di abilità.'),
  xpAward: z
    .number()
    .optional()
    .default(300)
    .describe('Punti Esperienza (PX / XP) totali di base per la sessione secondo le regole di D&D 5e.'),
  xpDetails: z
    .object({
      combatXp: z.number().optional().default(0),
      questMilestoneXp: z.number().optional().default(0),
      explorationXp: z.number().optional().default(0),
      roleplayDilemmaXp: z.number().optional().default(0),
      xpBreakdownNotes: z.string().optional().default(''),
    })
    .optional()
    .describe('Scomposizione dettagliata dei PX guadagnati.'),
  entities: z
    .array(GenerateNextSessionEntitySchema)
    .optional()
    .default([])
    .describe('Entità menzionate nella storia che richiedono una scheda dedicata per PNG, Oggetti Magici, Mostri o Luoghi.')
});

export type GenerateNextSessionOutput = z.infer<typeof GenerateNextSessionOutputSchema>;

export const QuickQuestTruthModeSchema = z.enum(['normal', 'true_rumor', 'false_rumor']);
export type QuickQuestTruthMode = z.infer<typeof QuickQuestTruthModeSchema>;

export const QuickQuestDurationSchema = z.enum(['lampo', 'mini', 'sessione']);
export type QuickQuestDuration = z.infer<typeof QuickQuestDurationSchema>;

export const QuickQuestToneSchema = z.enum([
  'misto',
  'mistero',
  'azione',
  'sopravvivenza',
  'intrigo',
  'horror',
]);
export type QuickQuestTone = z.infer<typeof QuickQuestToneSchema>;

export const QuickQuestInputSchema = z.object({
  campaignId: z.string().optional(),
  campaignName: z.string().optional(),
  campaignSetting: z.string().optional(),
  situation: z.string().min(1),
  customSituation: z.string().optional(),
  hookText: z.string().optional(),
  truthMode: QuickQuestTruthModeSchema.optional().default('normal'),
  partyLevel: z.number().int().min(1).max(20).optional().default(3),
  partySize: z.number().int().min(1).max(10).optional().default(4),
  duration: QuickQuestDurationSchema.optional().default('mini'),
  tone: QuickQuestToneSchema.optional().default('misto'),
  includeCombat: z.boolean().optional().default(true),
  homebrewRulesStr: z.string().optional(),
  selectedModel: z.string().optional(),
});
export type QuickQuestInput = z.infer<typeof QuickQuestInputSchema>;

export const QuickQuestSceneSchema = z.object({
  title: z.string(),
  summary: z.string(),
  choices: z.array(z.string()).optional().default([]),
  skillCheck: z.string().optional().default(''),
  twist: z.string().optional().default(''),
});

export const QuickQuestOutputSchema = z.object({
  title: z.string(),
  situationLabel: z.string().optional().default(''),
  readAloudHook: z.string(),
  dmTruth: z.string(),
  rumorResolutionNote: z.string().optional().default(''),
  npc: z.object({
    name: z.string(),
    role: z.string(),
    trait: z.string(),
    secret: z.string(),
  }),
  scenes: z.array(QuickQuestSceneSchema).default([]),
  encounter: z.object({
    title: z.string(),
    threat: z.string(),
    tactics: z.string(),
    escapeOption: z.string().optional().default(''),
    xpEstimate: z.number().optional().default(0),
  }),
  rewards: z.array(z.string()).default([]),
  nextHook: z.string().optional().default(''),
});
export type QuickQuestOutput = z.infer<typeof QuickQuestOutputSchema>;

