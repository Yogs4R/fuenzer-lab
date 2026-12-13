import { z } from 'zod';

export const PROVIDERS = [
  'openrouter',
  'google',
  'anthropic',
  'openai',
  'fireworks',
  'aimlapi',
  'groq',
  'deepseek',
  'mistral',
  'togetherai',
  'xai',
  'ollama',
  'custom',
] as const;
export type ProviderId = (typeof PROVIDERS)[number];

/** Regions where Archil serverless exec is available (docs/ARCHITECTURE.md §8.1). */
export const ARCHIL_REGIONS = ['aws-us-east-1', 'aws-us-west-2', 'aws-eu-west-1'] as const;

export const DEFAULT_MODEL = 'deepseek/deepseek-v4.1-flash-1017';

/** One model: the fast role (Orchestrator, Researcher) or the smart role (Analyst, Writer). */
export const ModelSlotSchema = z.object({
  provider: z.enum(PROVIDERS).default('openrouter'),
  model: z.string().min(1).default(DEFAULT_MODEL),
  /** Only for OpenAI-compatible providers (custom, Ollama, AI/ML API presets). */
  baseUrl: z.url().nullable().default(null),
});
export type ModelSlot = z.infer<typeof ModelSlotSchema>;
export type ModelRole = 'fast' | 'smart' | 'fallback';

/** A named model pair the operator allows chat users to pick per Lab (`/lab model <name>`). */
export const PresetSchema = z.object({
  label: z.string().max(80).default(''),
  fast: ModelSlotSchema,
  smart: ModelSlotSchema,
});
export type Preset = z.infer<typeof PresetSchema>;
export const PRESET_NAME = /^[a-z0-9][a-z0-9-]{0,19}$/;

export const ConfigSchema = z.object({
  /** Each role has its own provider, so they can come from different providers. */
  llm: z
    .object({
      fast: ModelSlotSchema.prefault({}),
      smart: ModelSlotSchema.prefault({}),
      /** Backup model for both roles when a provider fails (key, credit, rate limit, outage). */
      fallback: ModelSlotSchema.nullable().default(null),
      /** Optional presets for `/lab model`; keys reuse the fast/smart/backup provider keys. */
      presets: z.record(z.string().regex(PRESET_NAME), PresetSchema).default({}),
    })
    .prefault({}),
  archil: z.object({ region: z.enum(ARCHIL_REGIONS).default('aws-us-east-1') }).prefault({}),
  research: z
    .object({
      /** Sent to Crossref and OpenAlex as `mailto` (polite pool). */
      mailto: z.email().nullable().default(null),
      defaultFromYear: z.number().int().min(1900).default(2019),
      maxRefs: z.number().int().min(1).max(30).default(10),
    })
    .prefault({}),
  channels: z
    .object({
      telegram: z.boolean().default(false),
      discord: z.boolean().default(false),
      slack: z.boolean().default(false),
    })
    .prefault({}),
  report: z
    .object({
      language: z.enum(['id', 'en']).default('id'),
      citationStyle: z.literal('apa7').default('apa7'),
      formats: z.array(z.enum(['md', 'docx'])).default(['md', 'docx']),
      /** Reviewer agent: checks numbers and citations, then one Writer fix pass. */
      review: z.boolean().default(true),
    })
    .prefault({}),
  /** Who may create Labs (Archil disks on the operator's account) and how much they may run. */
  access: z
    .object({
      /** invite: only admins or holders of an invite code may run /lab new. open: anyone. */
      mode: z.enum(['invite', 'open']).default('invite'),
      /** Admin user ids as `platform:id`, e.g. `telegram:12345` (find yours with /whoami). */
      admins: z.array(z.string().regex(/^(telegram|discord|slack):\S+$/)).default([]),
      /** Discord servers the bot may stay in; empty = any server it was added to. */
      discordGuilds: z.array(z.string()).default([]),
      maxLabs: z.number().int().min(1).default(20),
      maxRunsPerLabPerDay: z.number().int().min(1).default(15),
      /** Time zone for the daily run limit. */
      timezone: z.string().default('Asia/Jakarta'),
      /** Minutes a chat that added the bot has to run /lab new or /lab join before it leaves. */
      graceMinutes: z.number().min(1).default(10),
    })
    .prefault({}),
  service: z.enum(['pm2', 'systemd']).nullable().default(null),
});

export type Config = z.infer<typeof ConfigSchema>;

/** Secrets come only from the environment or ~/.fuenzer-lab/.env, never from config.json. */
export interface Secrets {
  archilApiKey?: string;
  /** Key for the fast model's provider. */
  llmApiKey?: string;
  /** Key for the smart model's provider; falls back to llmApiKey when both use the same provider. */
  llmSmartApiKey?: string;
  /** Key for the fallback model's provider; reuses the fast or smart key on the same provider. */
  llmFallbackApiKey?: string;
  openalexApiKey?: string;
  telegramBotToken?: string;
  discordToken?: string;
  discordAppId?: string;
  slackBotToken?: string;
  slackAppToken?: string;
}

export const SECRET_ENV: Record<keyof Secrets, string> = {
  archilApiKey: 'ARCHIL_API_KEY',
  llmApiKey: 'FZ_LLM_API_KEY',
  llmSmartApiKey: 'FZ_LLM_SMART_API_KEY',
  llmFallbackApiKey: 'FZ_LLM_FALLBACK_API_KEY',
  openalexApiKey: 'OPENALEX_API_KEY',
  telegramBotToken: 'TELEGRAM_BOT_TOKEN',
  discordToken: 'DISCORD_TOKEN',
  discordAppId: 'DISCORD_APP_ID',
  slackBotToken: 'SLACK_BOT_TOKEN',
  slackAppToken: 'SLACK_APP_TOKEN',
};
