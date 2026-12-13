import type { Config, Secrets } from '../config/schema.js';
import { loadConfig, loadSecrets } from '../config/store.js';
import { configureArchil } from '../core/archil.js';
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
  const [fast, smart] = await Promise.all([
    createModel(config.llm.fast, llmKey(config, secrets, 'fast'), 'fast'),
    createModel(config.llm.smart, llmKey(config, secrets, 'smart'), 'smart'),
  ]);
  return {
    config,
    secrets,
    deps: { config, models: { fast, smart }, openalexApiKey: secrets.openalexApiKey },
  };
}
