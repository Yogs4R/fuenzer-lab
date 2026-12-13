import type { Config, ModelSlot, Secrets } from '../config/schema.js';
import { loadConfig, loadSecrets } from '../config/store.js';
import { configureArchil } from '../core/archil.js';
import { withFallback } from '../llm/fallback.js';
import type { LanguageModel } from 'ai';
import { createModel, llmKey, slotKey } from '../llm/providers.js';
import type { PipelineDeps } from '../core/pipeline.js';

export interface AppContext {
  config: Config;
  secrets: Secrets;
  deps: PipelineDeps;
}

/** Load config + secrets, configure Archil, and create the fast/smart models. */
export async function loadContext(): Promise<AppContext> {
  const config = await loadConfig();
  const secrets = loadSecrets();
  configureArchil(secrets.archilApiKey, config.archil.region);
  let [fast, smart] = await Promise.all([
    createModel(config.llm.fast, llmKey(config, secrets, 'fast'), 'fast'),
    createModel(config.llm.smart, llmKey(config, secrets, 'smart'), 'smart'),
  ]);
  const fb = config.llm.fallback;
  const backup = fb ? await createModel(fb, llmKey(config, secrets, 'fallback'), 'fallback') : null;
  const guard = (m: LanguageModel, slot: ModelSlot): LanguageModel =>
    backup && fb && !(slot.provider === fb.provider && slot.model === fb.model)
      ? withFallback(m, backup)
      : m;
  fast = guard(fast, config.llm.fast);
  smart = guard(smart, config.llm.smart);

  // Presets for `/lab model`, created on first use and cached.
  const cache = new Map<string, Promise<{ fast: LanguageModel; smart: LanguageModel }>>();
  const modelsFor = (name: string) => {
    const preset = config.llm.presets[name];
    if (!preset) return null;
    if (!cache.has(name)) {
      const make = async (slot: ModelSlot, role: 'fast' | 'smart') =>
        guard(await createModel(slot, slotKey(config, secrets, slot), role), slot);
      const p = Promise.all([make(preset.fast, 'fast'), make(preset.smart, 'smart')]).then(
        ([f, s]) => ({ fast: f, smart: s }),
      );
      p.catch(() => cache.delete(name));
      cache.set(name, p);
    }
    return cache.get(name)!;
  };

  return {
    config,
    secrets,
    deps: { config, models: { fast, smart }, modelsFor, openalexApiKey: secrets.openalexApiKey },
  };
}
