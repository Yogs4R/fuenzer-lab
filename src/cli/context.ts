import type { Config, Secrets } from '../config/schema.js';
import { loadConfig, loadSecrets } from '../config/store.js';
import { configureArchil } from '../core/archil.js';
import { withFallback } from '../llm/fallback.js';
import { createModel, llmKey } from '../llm/providers.js';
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
  if (fb) {
    const backup = await createModel(fb, llmKey(config, secrets, 'fallback'), 'fallback');
    const same = (a: typeof fb) => a.provider === fb.provider && a.model === fb.model;
    if (!same(config.llm.fast)) fast = withFallback(fast, backup);
    if (!same(config.llm.smart)) smart = withFallback(smart, backup);
  }
  return {
    config,
    secrets,
    deps: { config, models: { fast, smart }, openalexApiKey: secrets.openalexApiKey },
  };
}
