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

export const ConfigSchema = z.object({
  llm: z
    .object({
      provider: z.enum(PROVIDERS).default('openrouter'),
      fastModel: z.string().min(1).default(DEFAULT_MODEL),
      smartModel: z.string().min(1).default(DEFAULT_MODEL),
      baseUrl: z.url().nullable().default(null),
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
    })
    .prefault({}),
  service: z.enum(['pm2', 'systemd']).nullable().default(null),
});

export type Config = z.infer<typeof ConfigSchema>;

/** Secrets come only from the environment or ~/.fuenzer-lab/.env, never from config.json. */
export interface Secrets {
  archilApiKey?: string;
  llmApiKey?: string;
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
  openalexApiKey: 'OPENALEX_API_KEY',
  telegramBotToken: 'TELEGRAM_BOT_TOKEN',
  discordToken: 'DISCORD_TOKEN',
  discordAppId: 'DISCORD_APP_ID',
  slackBotToken: 'SLACK_BOT_TOKEN',
  slackAppToken: 'SLACK_APP_TOKEN',
};
