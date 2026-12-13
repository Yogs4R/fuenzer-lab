import type { LanguageModel } from 'ai';
import type { Config, ModelRole, ModelSlot, ProviderId, Secrets } from '../config/schema.js';

export interface ProviderInfo {
  label: string;
  needsKey: boolean;
  /** Fixed base URL for OpenAI-compatible presets. */
  baseUrl?: string;
  /** Suggested [fast, smart] model IDs; onboarding may offer others. */
  suggested: [string, string];
}

export const PROVIDER_INFO: Record<ProviderId, ProviderInfo> = {
  openrouter: {
    label: 'OpenRouter',
    needsKey: true,
    suggested: ['deepseek/deepseek-v4.1-flash-1017', 'deepseek/deepseek-v4.1-flash-1017'],
  },
  google: {
    label: 'Google AI Studio (Gemini)',
    needsKey: true,
    suggested: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    needsKey: true,
    suggested: ['claude-haiku-5-5', 'claude-sonnet-5-5'],
  },
  openai: { label: 'OpenAI', needsKey: true, suggested: ['gpt-6-luna', 'gpt-6-luna-pro'] },
  fireworks: {
    label: 'Fireworks AI',
    needsKey: true,
    suggested: [
      'accounts/fireworks/models/deepseek-v4p1-flash-1017',
      'accounts/fireworks/models/deepseek-v4p1-flash-1017',
    ],
  },
  aimlapi: {
    label: 'AI/ML API',
    needsKey: true,
    baseUrl: 'https://api.aimlapi.com/v1',
    suggested: ['deepseek/deepseek-v4-flash', 'deepseek/deepseek-v4-flash'],
  },
  groq: { label: 'Groq', needsKey: true, suggested: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'] },
  deepseek: { label: 'DeepSeek', needsKey: true, suggested: ['deepseek-chat', 'deepseek-chat'] },
  mistral: {
    label: 'Mistral',
    needsKey: true,
    suggested: ['mistral-small-latest', 'mistral-medium-latest'],
  },
  togetherai: {
    label: 'Together AI',
    needsKey: true,
    suggested: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
  },
  xai: { label: 'xAI (Grok)', needsKey: true, suggested: ['grok-4-fast', 'grok-4'] },
  ollama: {
    label: 'Ollama (local)',
    needsKey: false,
    baseUrl: 'http://localhost:11434/v1',
    suggested: ['qwen3:8b', 'qwen3:14b'],
  },
  custom: { label: 'Custom OpenAI-compatible', needsKey: false, suggested: ['', ''] },
};

export const KEY_ENV: Record<ModelRole, string> = {
  fast: 'FZ_LLM_API_KEY',
  smart: 'FZ_LLM_SMART_API_KEY',
  fallback: 'FZ_LLM_FALLBACK_API_KEY',
};

/** The API key for a role. The smart role reuses the fast key when both use one provider. */
export function llmKey(config: Config, secrets: Secrets, role: ModelRole): string | undefined {
  if (role === 'fast') return secrets.llmApiKey;
  if (role === 'smart') {
    const sameProvider = config.llm.smart.provider === config.llm.fast.provider;
    return secrets.llmSmartApiKey ?? (sameProvider ? secrets.llmApiKey : undefined);
  }
  const fb = config.llm.fallback;
  if (!fb) return undefined;
  if (secrets.llmFallbackApiKey) return secrets.llmFallbackApiKey;
  if (fb.provider === config.llm.fast.provider) return secrets.llmApiKey;
  if (fb.provider === config.llm.smart.provider) return llmKey(config, secrets, 'smart');
  return undefined;
}

/** The key for any slot (e.g. a preset): reuse the key of a role on the same provider. */
export function slotKey(config: Config, secrets: Secrets, slot: ModelSlot): string | undefined {
  for (const role of ['fast', 'smart', 'fallback'] as const) {
    const s = role === 'fallback' ? config.llm.fallback : config.llm[role];
    if (s?.provider === slot.provider) {
      const key = llmKey(config, secrets, role);
      if (key) return key;
    }
  }
  return undefined;
}

/**
 * Create the AI SDK model for one slot. Provider packages are imported lazily so the CLI
 * starts fast and only the chosen providers are loaded.
 */
export async function createModel(
  slot: ModelSlot,
  apiKey: string | undefined,
  role: ModelRole = 'fast',
): Promise<LanguageModel> {
  const { provider, baseUrl, model: modelId } = slot;
  const info = PROVIDER_INFO[provider];
  if (info.needsKey && !apiKey) {
    throw new Error(`${KEY_ENV[role]} is not set (needed for ${info.label}, ${role} model).`);
  }
  const key = apiKey ?? '';

  switch (provider) {
    case 'openrouter': {
      const { createOpenRouter } = await import('@openrouter/ai-sdk-provider');
      return createOpenRouter({ apiKey: key })(modelId);
    }
    case 'google': {
      const { createGoogleGenerativeAI } = await import('@ai-sdk/google');
      return createGoogleGenerativeAI({ apiKey: key })(modelId);
    }
    case 'anthropic': {
      const { createAnthropic } = await import('@ai-sdk/anthropic');
      return createAnthropic({ apiKey: key })(modelId);
    }
    case 'openai': {
      const { createOpenAI } = await import('@ai-sdk/openai');
      return createOpenAI({ apiKey: key })(modelId);
    }
    case 'fireworks': {
      const { createFireworks } = await import('@ai-sdk/fireworks');
      return createFireworks({ apiKey: key })(modelId);
    }
    case 'groq': {
      const { createGroq } = await import('@ai-sdk/groq');
      return createGroq({ apiKey: key })(modelId);
    }
    case 'deepseek': {
      const { createDeepSeek } = await import('@ai-sdk/deepseek');
      return createDeepSeek({ apiKey: key })(modelId);
    }
    case 'mistral': {
      const { createMistral } = await import('@ai-sdk/mistral');
      return createMistral({ apiKey: key })(modelId);
    }
    case 'togetherai': {
      const { createTogetherAI } = await import('@ai-sdk/togetherai');
      return createTogetherAI({ apiKey: key })(modelId);
    }
    case 'xai': {
      const { createXai } = await import('@ai-sdk/xai');
      return createXai({ apiKey: key })(modelId);
    }
    case 'aimlapi':
    case 'ollama':
    case 'custom': {
      const url = baseUrl ?? info.baseUrl;
      if (!url)
        throw new Error('FZ_LLM_BASE_URL is required for a custom OpenAI-compatible provider.');
      const { createOpenAICompatible } = await import('@ai-sdk/openai-compatible');
      return createOpenAICompatible({ name: provider, baseURL: url, apiKey: key || undefined })(
        modelId,
      );
    }
  }
}
