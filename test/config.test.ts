import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ConfigSchema } from '../src/config/schema.js';

// Isolate from the developer's real ~/.fuenzer-lab and environment.
const home = mkdtempSync(join(tmpdir(), 'fz-test-'));
process.env.FZ_HOME = home;
for (const k of Object.keys(process.env))
  if (/^(FZ_LLM_|ARCHIL_|CROSSREF_)/.test(k)) delete process.env[k];

const { loadConfig, saveSecrets } = await import('../src/config/store.js');
const { llmKey, slotKey } = await import('../src/llm/providers.js');

describe('config', () => {
  it('migrates the old single-provider llm block to fast/smart slots', async () => {
    writeFileSync(
      join(home, 'config.json'),
      JSON.stringify({
        llm: { provider: 'fireworks', fastModel: 'a', smartModel: 'b', baseUrl: null },
      }),
    );
    const c = await loadConfig();
    assert.deepEqual(c.llm.fast, { provider: 'fireworks', model: 'a', baseUrl: null });
    assert.deepEqual(c.llm.smart, { provider: 'fireworks', model: 'b', baseUrl: null });
  });

  it('lets the smart role use another provider through env', async () => {
    writeFileSync(join(home, 'config.json'), '{}');
    process.env.FZ_LLM_SMART_PROVIDER = 'anthropic';
    process.env.FZ_LLM_SMART_MODEL = 'claude-sonnet-5-5';
    try {
      const c = await loadConfig();
      assert.equal(c.llm.fast.provider, 'openrouter');
      assert.deepEqual(c.llm.smart, {
        provider: 'anthropic',
        model: 'claude-sonnet-5-5',
        baseUrl: null,
      });
    } finally {
      delete process.env.FZ_LLM_SMART_PROVIDER;
      delete process.env.FZ_LLM_SMART_MODEL;
    }
  });

  it('reuses the fast key for the smart role only on the same provider', () => {
    const same = ConfigSchema.parse({});
    const mixed = ConfigSchema.parse({ llm: { smart: { provider: 'anthropic', model: 'x' } } });
    assert.equal(llmKey(same, { llmApiKey: 'k1' }, 'smart'), 'k1');
    assert.equal(llmKey(mixed, { llmApiKey: 'k1' }, 'smart'), undefined);
    assert.equal(llmKey(mixed, { llmApiKey: 'k1', llmSmartApiKey: 'k2' }, 'smart'), 'k2');
  });

  it('rewrites .env with mode 600, keeps user lines, drops settings config.json now owns', async () => {
    writeFileSync(
      join(home, '.env'),
      'FZ_LLM_PROVIDER=openrouter\nFZ_LLM_API_KEY=old\nMY_NOTE=keep\n',
    );
    await saveSecrets({ llmApiKey: 'new', llmSmartApiKey: 'other' });
    const text = readFileSync(join(home, '.env'), 'utf8');
    assert.match(text, /FZ_LLM_API_KEY="new"/);
    assert.match(text, /FZ_LLM_SMART_API_KEY="other"/);
    assert.match(text, /MY_NOTE=keep/);
    assert.doesNotMatch(text, /FZ_LLM_PROVIDER|old/);
    assert.equal(statSync(join(home, '.env')).mode & 0o777, 0o600);
  });

  it('makes newly saved secrets visible in the same process (doctor after onboard)', async () => {
    const { loadSecrets } = await import('../src/config/store.js');
    writeFileSync(join(home, '.env'), 'FZ_LLM_API_KEY=old-key\nFZ_LLM_PROVIDER=openrouter\n');
    await saveSecrets({ llmApiKey: 'old-key' }); // loads the file once
    writeFileSync(join(home, '.env'), 'FZ_LLM_API_KEY=old-key\nFZ_LLM_PROVIDER=openrouter\n');
    await saveSecrets({ llmApiKey: 'fireworks-key' });
    assert.equal(loadSecrets().llmApiKey, 'fireworks-key');
    assert.equal(process.env.FZ_LLM_PROVIDER, undefined);
  });
});

describe('model presets', () => {
  it('parses presets and reuses the key of a role on the same provider', () => {
    const config = ConfigSchema.parse({
      llm: {
        smart: { provider: 'fireworks', model: 'accounts/fireworks/models/x' },
        presets: {
          hemat: {
            label: 'cheap',
            fast: { model: 'a/b' },
            smart: { provider: 'fireworks', model: 'y' },
          },
        },
      },
    });
    const p = config.llm.presets.hemat!;
    assert.equal(p.fast.provider, 'openrouter');
    const secrets = { llmApiKey: 'or-key', llmSmartApiKey: 'fw-key' };
    assert.equal(slotKey(config, secrets, p.fast), 'or-key');
    assert.equal(slotKey(config, secrets, p.smart), 'fw-key');
    assert.equal(
      slotKey(config, secrets, { provider: 'groq', model: 'z', baseUrl: null }),
      undefined,
    );
    assert.throws(() => ConfigSchema.parse({ llm: { presets: { 'Bad Name': p } } }));
  });
});
