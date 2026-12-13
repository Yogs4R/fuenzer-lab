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
/** Variables that came from the .env file (not from the real environment). */
const fromFile = new Set<string>();

/** Load ~/.fuenzer-lab/.env once. Variables already set in the environment win. */
export function loadEnvFile(): void {
  if (envLoaded) return;
  envLoaded = true;
  const file = paths.env();
  if (!existsSync(file)) return;
  const before = new Set(Object.keys(process.env));
  process.loadEnvFile(file);
  for (const k of Object.keys(process.env)) if (!before.has(k)) fromFile.add(k);
}

/** Forget values read from the old .env and read the file again (after onboard saves it). */
function reloadEnvFile(): void {
  for (const k of fromFile) delete process.env[k];
  fromFile.clear();
  envLoaded = false;
  loadEnvFile();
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

  // Before Dec 13 one provider served both roles: { provider, fastModel, smartModel, baseUrl }.
  if ('provider' in llm || 'fastModel' in llm || 'smartModel' in llm) {
    const { provider, fastModel, smartModel, baseUrl } = llm;
    llm.fast = { provider, model: fastModel, baseUrl };
    llm.smart = { provider, model: smartModel, baseUrl };
    for (const k of ['provider', 'fastModel', 'smartModel', 'baseUrl']) delete llm[k];
  }
  const fast: Record<string, unknown> = { ...((llm.fast as object | undefined) ?? {}) };
  const smart: Record<string, unknown> = { ...((llm.smart as object | undefined) ?? {}) };
  if (env('FZ_LLM_PROVIDER')) fast.provider = smart.provider = env('FZ_LLM_PROVIDER');
  if (env('FZ_LLM_BASE_URL')) fast.baseUrl = smart.baseUrl = env('FZ_LLM_BASE_URL');
  if (env('FZ_LLM_SMART_PROVIDER')) smart.provider = env('FZ_LLM_SMART_PROVIDER');
  if (env('FZ_LLM_SMART_BASE_URL')) smart.baseUrl = env('FZ_LLM_SMART_BASE_URL');
  if (env('FZ_LLM_FAST_MODEL')) fast.model = env('FZ_LLM_FAST_MODEL');
  if (env('FZ_LLM_SMART_MODEL')) smart.model = env('FZ_LLM_SMART_MODEL');
  llm.fast = fast;
  llm.smart = smart;
  if (env('FZ_LLM_FALLBACK_PROVIDER') || env('FZ_LLM_FALLBACK_MODEL')) {
    const fb: Record<string, unknown> = { ...((llm.fallback as object | null | undefined) ?? {}) };
    if (env('FZ_LLM_FALLBACK_PROVIDER')) fb.provider = env('FZ_LLM_FALLBACK_PROVIDER');
    if (env('FZ_LLM_FALLBACK_MODEL')) fb.model = env('FZ_LLM_FALLBACK_MODEL');
    if (env('FZ_LLM_FALLBACK_BASE_URL')) fb.baseUrl = env('FZ_LLM_FALLBACK_BASE_URL');
    llm.fallback = fb;
  }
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

/** Settings that onboarding writes to config.json; an old value in .env would override it. */
const CONFIG_ENV = [
  'FZ_LLM_PROVIDER',
  'FZ_LLM_SMART_PROVIDER',
  'FZ_LLM_FAST_MODEL',
  'FZ_LLM_SMART_MODEL',
  'FZ_LLM_BASE_URL',
  'FZ_LLM_SMART_BASE_URL',
  'FZ_LLM_FALLBACK_PROVIDER',
  'FZ_LLM_FALLBACK_MODEL',
  'FZ_LLM_FALLBACK_BASE_URL',
  'ARCHIL_REGION',
  'CROSSREF_MAILTO',
  'FZ_REPORT_LANGUAGE',
];

/**
 * Write secrets to ~/.fuenzer-lab/.env with mode 600. Empty values are dropped. Other lines
 * the user added are kept, except settings that config.json now holds.
 */
export async function saveSecrets(secrets: Secrets): Promise<void> {
  await ensureDir();
  const managed = new Set([...Object.values(SECRET_ENV), ...CONFIG_ENV]);
  const kept = existsSync(paths.env())
    ? (await readFile(paths.env(), 'utf8')).split('\n').filter(
        (l) =>
          l.trim() &&
          !managed.has(
            l
              .split('=')[0]!
              .replace(/^export\s+/, '')
              .trim(),
          ),
      )
    : [];
  const lines = (Object.entries(secrets) as [keyof Secrets, string | undefined][])
    .filter(([, v]) => v)
    .map(([k, v]) => `${SECRET_ENV[k]}=${JSON.stringify(v)}`);
  lines.push(...kept);
  await writeFile(paths.env(), lines.join('\n') + '\n', { mode: 0o600 });
  await chmod(paths.env(), 0o600);
  // Commands run later in this process (doctor after onboard) must see the new values.
  reloadEnvFile();
}
