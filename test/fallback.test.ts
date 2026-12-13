import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { APICallError } from '@ai-sdk/provider';
import type { LanguageModelV4 } from '@ai-sdk/provider';
import { generateText } from 'ai';
import { ConfigSchema } from '../src/config/schema.js';
import { withFallback, type FallbackEvent } from '../src/llm/fallback.js';
import { llmKey } from '../src/llm/providers.js';

function fakeModel(
  id: string,
  behaviour: () => string | Error,
): LanguageModelV4 & { calls: number } {
  const m = {
    calls: 0,
    specificationVersion: 'v4' as const,
    provider: id.split(':')[0]!,
    modelId: id.split(':')[1]!,
    supportedUrls: {},
    async doGenerate() {
      m.calls++;
      const r = behaviour();
      if (r instanceof Error) throw r;
      return {
        content: [{ type: 'text' as const, text: r }],
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      };
    },
    async doStream(): Promise<never> {
      throw new Error('not used');
    },
  };
  return m as never;
}

const http = (statusCode: number) =>
  new APICallError({
    message: `HTTP ${statusCode}`,
    url: 'https://x.test/v1',
    requestBodyValues: {},
    statusCode,
  });

describe('LLM fallback', () => {
  it('uses the backup when the primary fails for a provider reason, then skips the primary', async () => {
    const primary = fakeModel('openrouter:a', () => http(429));
    const backup = fakeModel('fireworks:b', () => 'from backup');
    const events: FallbackEvent[] = [];
    let t = 0;
    const model = withFallback(
      primary,
      backup,
      (e) => events.push(e),
      () => t,
    );

    const r1 = await generateText({ model, prompt: 'hi', maxRetries: 0 });
    assert.equal(r1.text, 'from backup');
    assert.deepEqual(events, [{ from: 'openrouter:a', to: 'fireworks:b', kind: 'llmRateLimit' }]);

    await generateText({ model, prompt: 'hi', maxRetries: 0 });
    assert.equal(primary.calls, 1, 'primary skipped during the cool-down');

    t += 6 * 60_000;
    await generateText({ model, prompt: 'hi', maxRetries: 0 });
    assert.equal(primary.calls, 2, 'primary tried again after the cool-down');
  });

  it('does not switch on errors another provider would not fix', async () => {
    const primary = fakeModel('openrouter:a', () => http(400));
    const backup = fakeModel('fireworks:b', () => 'from backup');
    const model = withFallback(primary, backup, () => undefined);
    await assert.rejects(generateText({ model, prompt: 'hi', maxRetries: 0 }));
    assert.equal(backup.calls, 0);
  });

  it('resolves the backup key: own key, else the key of a role on the same provider', () => {
    const cfg = ConfigSchema.parse({
      llm: {
        smart: { provider: 'anthropic', model: 's' },
        fallback: { provider: 'anthropic', model: 'b' },
      },
    });
    assert.equal(llmKey(cfg, { llmApiKey: 'f', llmSmartApiKey: 's' }, 'fallback'), 's');
    assert.equal(
      llmKey(cfg, { llmApiKey: 'f', llmSmartApiKey: 's', llmFallbackApiKey: 'b' }, 'fallback'),
      'b',
    );
    const none = ConfigSchema.parse({});
    assert.equal(llmKey(none, { llmApiKey: 'f' }, 'fallback'), undefined);
  });
});
