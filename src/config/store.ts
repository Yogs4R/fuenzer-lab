import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ConfigSchema, SECRET_ENV, type Config, type Secrets } from './schema.js';

/** `FZ_HOME` overrides the default `~/.fuenzer-lab` (useful for tests). */
export function configDir(): string {
  return process.env.FZ_HOME ?? join(homedir(), '.fuenzer-lab');
}

export const paths = {
  env: () => join(configDir(), '.env'),
  config: () => join(configDir(), 'config.json'),
  state: () => join(configDir(), 'state.db'),
};

let envLoaded = false;

/** Load ~/.fuenzer-lab/.env once. Variables already set in the environment win. */
export function loadEnvFile(): void {
  if (envLoaded) return;
  envLoaded = true;
  const file = paths.env();
  if (existsSync(file)) process.loadEnvFile(file);
}

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

/** Read config.json, then apply environment overrides, then validate. */
export async function loadConfig(): Promise<Config> {
  loadEnvFile();
  let raw: Record<string, unknown> = {};
  if (existsSync(paths.config())) {
    raw = JSON.parse(await readFile(paths.config(), 'utf8')) as Record<string, unknown>;
  }
  const section = (key: string) => ({ ...((raw[key] as object | undefined) ?? {}) });
  const llm: Record<string, unknown> = section('llm');
  const archil: Record<string, unknown> = section('archil');
  const research: Record<string, unknown> = section('research');
  const report: Record<string, unknown> = section('report');

  if (env('FZ_LLM_PROVIDER')) llm.provider = env('FZ_LLM_PROVIDER');
  if (env('FZ_LLM_FAST_MODEL')) llm.fastModel = env('FZ_LLM_FAST_MODEL');
  if (env('FZ_LLM_SMART_MODEL')) llm.smartModel = env('FZ_LLM_SMART_MODEL');
  if (env('FZ_LLM_BASE_URL')) llm.baseUrl = env('FZ_LLM_BASE_URL');
  if (env('ARCHIL_REGION')) archil.region = env('ARCHIL_REGION');
  if (env('CROSSREF_MAILTO')) research.mailto = env('CROSSREF_MAILTO');
  if (env('FZ_REPORT_LANGUAGE')) report.language = env('FZ_REPORT_LANGUAGE');

  const parsed = ConfigSchema.safeParse({ ...raw, llm, archil, research, report });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n  ${issues.join('\n  ')}`);
  }
  return parsed.data;
}

export function loadSecrets(): Secrets {
  loadEnvFile();
  const out: Secrets = {};
  for (const [key, name] of Object.entries(SECRET_ENV) as [keyof Secrets, string][]) {
    const v = env(name);
    if (v) out[key] = v;
  }
  return out;
}

async function ensureDir(): Promise<void> {
  await mkdir(configDir(), { recursive: true, mode: 0o700 });
}

export async function saveConfig(config: Config): Promise<void> {
  await ensureDir();
  await writeFile(paths.config(), JSON.stringify(config, null, 2) + '\n');
}

/** Write secrets to ~/.fuenzer-lab/.env with mode 600. Empty values are dropped. */
export async function saveSecrets(secrets: Secrets): Promise<void> {
  await ensureDir();
  const lines = (Object.entries(secrets) as [keyof Secrets, string | undefined][])
    .filter(([, v]) => v)
    .map(([k, v]) => `${SECRET_ENV[k]}=${JSON.stringify(v)}`);
  await writeFile(paths.env(), lines.join('\n') + '\n', { mode: 0o600 });
  await chmod(paths.env(), 0o600);
}
