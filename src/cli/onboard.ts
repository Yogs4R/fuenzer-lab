import * as p from '@clack/prompts';
import type { Command } from 'commander';
import pc from 'picocolors';
import {
  ARCHIL_REGIONS,
  PROVIDERS,
  type Config,
  type ProviderId,
  type Secrets,
} from '../config/schema.js';
import { loadConfig, loadSecrets, paths, saveConfig, saveSecrets } from '../config/store.js';
import { PROVIDER_INFO } from '../llm/providers.js';
import * as c from './checks.js';
import { runDoctor } from './doctor.js';

function bail<T>(v: T): Exclude<T, symbol> {
  if (p.isCancel(v)) {
    p.cancel('Setup cancelled. Nothing was saved.');
    process.exit(0);
  }
  return v as Exclude<T, symbol>;
}

/** Ask for a secret; empty input keeps the current value. */
async function secret(
  message: string,
  current: string | undefined,
  optional = false,
): Promise<string | undefined> {
  const hint = current
    ? pc.dim(' (Enter keeps the saved one)')
    : optional
      ? pc.dim(' (optional)')
      : '';
  const v = bail(
    await p.password({
      message: message + hint,
      validate: (x) => (!x && !current && !optional ? 'Required' : undefined),
    }),
  );
  return v?.trim() || current;
}

/** Run a check with a spinner; on failure offer to retry by returning false. */
async function verify(label: string, run: () => Promise<c.CheckResult>): Promise<boolean> {
  const s = p.spinner();
  s.start(`Checking ${label}…`);
  const r = await run();
  if (r.ok) {
    s.stop(`${pc.green('✔')} ${label}: ${r.detail}`);
    return true;
  }
  s.error(`${pc.red('✖')} ${label}: ${r.detail}`);
  return !bail(
    await p.confirm({ message: 'Try again? (Enter keeps saved values)', initialValue: true }),
  );
}

export async function runOnboard(): Promise<void> {
  p.intro(pc.bgCyan(pc.black(' Fuenzer Lab setup ')));
  let config: Config;
  try {
    config = await loadConfig();
  } catch {
    config = await (await import('../config/schema.js')).ConfigSchema.parseAsync({});
  }
  const s: Secrets = loadSecrets();
  p.note(
    `Secrets are saved to ${paths.env()} (mode 600).\nNothing is sent anywhere except the service each key belongs to.`,
    'Before you start',
  );

  // Archil
  config.archil.region = bail(
    await p.select({
      message: 'Archil region (exec runs only in AWS regions)',
      options: ARCHIL_REGIONS.map((r) => ({ value: r, label: r })),
      initialValue: config.archil.region,
    }),
  );
  do s.archilApiKey = await secret('Archil API key', s.archilApiKey);
  while (!(await verify('Archil', () => c.checkArchil(s.archilApiKey, config.archil.region))));

  // LLM
  const provider = bail(
    await p.select<ProviderId>({
      message: 'LLM provider',
      options: PROVIDERS.map((id) => ({ value: id, label: PROVIDER_INFO[id].label })),
      initialValue: config.llm.provider,
    }),
  );
  const info = PROVIDER_INFO[provider];
  const changed = provider !== config.llm.provider;
  config.llm.provider = provider;
  if (provider === 'custom' || provider === 'ollama') {
    config.llm.baseUrl = bail(
      await p.text({
        message: 'Base URL (OpenAI-compatible)',
        initialValue: config.llm.baseUrl ?? info.baseUrl ?? '',
        validate: (x) => (/^https?:\/\//.test(x ?? '') ? undefined : 'Must start with http(s)://'),
      }),
    );
  } else config.llm.baseUrl = null;
  // Models and key are asked again together, so a wrong model ID can be fixed too.
  let keyForProvider = changed ? undefined : s.llmApiKey;
  let first = true;
  for (;;) {
    for (const role of ['fast', 'smart'] as const) {
      const key = role === 'fast' ? 'fastModel' : 'smartModel';
      const suggested = info.suggested[role === 'fast' ? 0 : 1];
      config.llm[key] = bail(
        await p.text({
          message: `${role === 'fast' ? 'Fast' : 'Smart'} model ID`,
          initialValue: first && changed ? suggested : config.llm[key],
          validate: (x) => (x?.trim() ? undefined : 'Required'),
        }),
      ).trim();
    }
    first = false;
    if (info.needsKey) keyForProvider = await secret(`${info.label} API key`, keyForProvider);
    s.llmApiKey = keyForProvider;
    const ok =
      (await verify('LLM fast model', () => c.checkLlm(config, s.llmApiKey, 'fast'))) &&
      (config.llm.smartModel === config.llm.fastModel ||
        (await verify('LLM smart model', () => c.checkLlm(config, s.llmApiKey, 'smart'))));
    if (ok) break;
  }

  // Research
  const mailto = bail(
    await p.text({
      message: 'Contact email for Crossref/OpenAlex polite pool (optional)',
      initialValue: config.research.mailto ?? '',
      validate: (x) => (!x || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x) ? undefined : 'Not an email'),
    }),
  );
  config.research.mailto = mailto?.trim() || null;
  s.openalexApiKey = await secret('OpenAlex API key', s.openalexApiKey, true);

  // Channels
  const enabled = bail(
    await p.multiselect({
      message: 'Chat platforms (CLI is always on)',
      options: [
        { value: 'telegram', label: 'Telegram' },
        { value: 'discord', label: 'Discord' },
        { value: 'slack', label: 'Slack (Socket Mode)' },
      ],
      initialValues: (['telegram', 'discord', 'slack'] as const).filter((k) => config.channels[k]),
      required: false,
    }),
  ) as ('telegram' | 'discord' | 'slack')[];
  config.channels = {
    telegram: enabled.includes('telegram'),
    discord: enabled.includes('discord'),
    slack: enabled.includes('slack'),
  };
  if (enabled.length) p.log.info('Bot setup steps: docs/CHANNELS.md');
  if (config.channels.telegram) {
    do s.telegramBotToken = await secret('Telegram bot token (@BotFather)', s.telegramBotToken);
    while (!(await verify('Telegram', () => c.checkTelegram(s.telegramBotToken))));
  }
  if (config.channels.discord) {
    do s.discordToken = await secret('Discord bot token', s.discordToken);
    while (!(await verify('Discord', () => c.checkDiscord(s.discordToken))));
  }
  if (config.channels.slack) {
    do {
      s.slackBotToken = await secret('Slack bot token (xoxb-…)', s.slackBotToken);
      s.slackAppToken = await secret('Slack app-level token (xapp-…)', s.slackAppToken);
    } while (!(await verify('Slack', () => c.checkSlack(s.slackBotToken, s.slackAppToken))));
  }

  config.report.language = bail(
    await p.select({
      message: 'Report language',
      options: [
        { value: 'id', label: 'Bahasa Indonesia' },
        { value: 'en', label: 'English' },
      ],
      initialValue: config.report.language,
    }),
  );

  await saveSecrets(s);
  await saveConfig(config);
  p.log.success(`Saved ${paths.config()} and ${paths.env()}`);

  if (
    bail(
      await p.confirm({
        message: 'Run `doctor` now? (creates and deletes one test disk, 1 exec)',
        initialValue: true,
      }),
    )
  ) {
    await runDoctor();
  }
  p.outro(
    enabled.length
      ? 'Done. Start the bots with: fuenzer-lab gateway'
      : 'Done. Try: fuenzer-lab run "your question" --data data.csv',
  );
}

export function registerOnboard(program: Command): void {
  program
    .command('onboard')
    .description('Interactive setup: keys, model, chat platforms')
    .action(runOnboard);
}
