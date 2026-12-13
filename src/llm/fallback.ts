import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4GenerateResult,
} from '@ai-sdk/provider';
import type { LanguageModel } from 'ai';
import { classifyError, type ErrorKind } from '../core/errors.js';

/** Failures where another provider can help. A bad prompt (400) would fail there too. */
const SWITCH_ON: ErrorKind[] = [
  'llmAuth',
  'llmCredit',
  'llmRateLimit',
  'llmModel',
  'llmDown',
  'network',
];

/** After a switch, skip the primary for this long instead of failing on it every call. */
const COOL_DOWN_MS = 5 * 60_000;

export interface FallbackEvent {
  from: string;
  to: string;
  kind: ErrorKind;
}

/**
 * A model that calls `primary` and, when it fails for a provider-side reason (key, credit,
 * rate limit, retired model, outage, network), repeats the same call on `backup`. Both must
 * be AI SDK provider models (spec v4, as every provider package used here is).
 */
export function withFallback(
  primary: LanguageModel,
  backup: LanguageModel,
  onSwitch: (e: FallbackEvent) => void = (e) =>
    console.warn(`[llm] ${e.from} failed (${e.kind}); using backup ${e.to} for 5 min`),
  now: () => number = Date.now,
): LanguageModel {
  const p = primary as LanguageModelV4;
  const b = backup as LanguageModelV4;
  if (p.specificationVersion !== 'v4' || b.specificationVersion !== 'v4') return primary;
  const name = (m: LanguageModelV4) => `${m.provider}:${m.modelId}`;
  let primaryDownUntil = 0;

  async function call<T>(run: (m: LanguageModelV4) => PromiseLike<T>): Promise<T> {
    if (now() < primaryDownUntil) return run(b);
    try {
      return await run(p);
    } catch (err) {
      const kind = classifyError(err);
      if (!SWITCH_ON.includes(kind)) throw err;
      primaryDownUntil = now() + COOL_DOWN_MS;
      onSwitch({ from: name(p), to: name(b), kind });
      return run(b);
    }
  }

  const wrapped: LanguageModelV4 = {
    specificationVersion: 'v4',
    provider: p.provider,
    modelId: p.modelId,
    supportedUrls: p.supportedUrls,
    doGenerate: (o: LanguageModelV4CallOptions): Promise<LanguageModelV4GenerateResult> =>
      call((m) => m.doGenerate(o)),
    doStream: (o: LanguageModelV4CallOptions) => call((m) => m.doStream(o)),
  };
  return wrapped;
}
