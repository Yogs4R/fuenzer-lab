import * as p from '@clack/prompts';
import type { Command } from 'commander';
import pc from 'picocolors';
import {
  ARCHIL_REGIONS,
  PROVIDERS,
  type Config,
  type ModelRole,
  type ModelSlot,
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

/**
 * Ask for one model slot (provider, base URL, model ID, key) and check it with a tool call.
 * On failure everything is asked again with the values just entered as defaults.
 */
async function askModel(
  role: ModelRole,
  current: ModelSlot,
  currentKey: string | undefined,
  opts: { fixedProvider?: boolean; skipCheckIf?: (slot: ModelSlot) => boolean } = {},
): Promise<{ slot: ModelSlot; key: string | undefined }> {
  const label = { fast: 'Fast', smart: 'Smart', fallback: 'Backup' }[role];
  let slot: ModelSlot = { ...current };
  let key = currentKey;
  for (;;) {
    if (!opts.fixedProvider) {
      const provider = bail(
        await p.select<ProviderId>({
          message: `${label} model: provider`,
          options: PROVIDERS.map((id) => ({ value: id, label: PROVIDER_INFO[id].label })),
          initialValue: slot.provider,
        }),
      );
      if (provider !== slot.provider) {
        const info = PROVIDER_INFO[provider];
        slot = {
          provider,
          model: info.suggested[role === 'fast' ? 0 : 1],
          baseUrl: null,
        };
        key = undefined; // a key belongs to one provider
      }
    }
    const info = PROVIDER_INFO[slot.provider];
    if (!opts.fixedProvider) {
      if (slot.provider === 'custom' || slot.provider === 'ollama') {
        slot.baseUrl = bail(
          await p.text({
            message: 'Base URL (OpenAI-compatible)',
            initialValue: slot.baseUrl ?? info.baseUrl ?? '',
            validate: (x) =>
              /^https?:\/\//.test(x ?? '') ? undefined : 'Must start with http(s)://',
          }),
        );
      } else slot.baseUrl = null;
    }
    slot.model = bail(
      await p.text({
        message: `${label} model ID (${info.label})`,
        initialValue: slot.model,
        validate: (x) => (x?.trim() ? undefined : 'Required'),
      }),
    ).trim();
    if (info.needsKey && !opts.fixedProvider) key = await secret(`${info.label} API key`, key);
    if (opts.skipCheckIf?.(slot)) return { slot, key };
    if (await verify(`${label} model`, () => c.checkLlm(slot, key, role))) return { slot, key };
  }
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

  // LLM: the fast model (Orchestrator, Researcher) and the smart model (Analyst, Writer)
  // each have a provider, so they can come from different providers.
  p.log.info(
    'Fast model: planning and literature search. Smart model: data analysis and report writing.',
  );
  const fastKey = await askModel('fast', config.llm.fast, s.llmApiKey);
  config.llm.fast = fastKey.slot;
  s.llmApiKey = fastKey.key;

  const sameProvider = bail(
    await p.confirm({
      message: `Use ${PROVIDER_INFO[config.llm.fast.provider].label} for the smart model too?`,
      initialValue: config.llm.smart.provider === config.llm.fast.provider,
    }),
  );
  const smartCurrent: ModelSlot = sameProvider
    ? {
        ...config.llm.fast,
        model:
          config.llm.smart.provider === config.llm.fast.provider
            ? config.llm.smart.model
            : PROVIDER_INFO[config.llm.fast.provider].suggested[1] || config.llm.fast.model,
      }
    : config.llm.smart;
  const smartKey = await askModel(
    'smart',
    smartCurrent,
    sameProvider ? s.llmApiKey : s.llmSmartApiKey,
    {
      fixedProvider: sameProvider,
      skipCheckIf: (slot) => JSON.stringify(slot) === JSON.stringify(config.llm.fast),
    },
  );
  config.llm.smart = smartKey.slot;
  // A separate smart key is stored only when it differs from the fast one.
  s.llmSmartApiKey = smartKey.key && smartKey.key !== s.llmApiKey ? smartKey.key : undefined;

  // Optional backup model, used for both roles when a provider fails.
  const wantBackup = bail(
    await p.confirm({
      message:
        'Add a backup model from another provider? (used when a provider fails: key, credit, rate limit, outage)',
      initialValue: config.llm.fallback !== null,
    }),
  );
  if (wantBackup) {
    const current = config.llm.fallback ?? {
      provider: 'fireworks' as const,
      model: PROVIDER_INFO.fireworks.suggested[1],
      baseUrl: null,
    };
    const sameAs = (prov: string) =>
      prov === config.llm.fast.provider
        ? s.llmApiKey
        : prov === config.llm.smart.provider
          ? (s.llmSmartApiKey ?? s.llmApiKey)
          : undefined;
    const fb = await askModel('fallback', current, s.llmFallbackApiKey ?? sameAs(current.provider));
    config.llm.fallback = fb.slot;
    s.llmFallbackApiKey = fb.key && fb.key !== sameAs(fb.slot.provider) ? fb.key : undefined;
  } else {
    config.llm.fallback = null;
    s.llmFallbackApiKey = undefined;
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

  // Background service, so the bots survive logouts and reboots (ARCHITECTURE §13.3).
  if (enabled.length) {
    const svc = await import('./service.js');
    let canInstall = true;
    try {
      svc.cliPath();
    } catch (e) {
      canInstall = false;
      p.log.warn((e as Error).message);
    }
    const backends = canInstall ? await svc.availableBackends() : [];
    const how = bail(
      await p.select<string>({
        message: 'How should the bots run?',
        options: [
          ...backends.map((n) => ({
            value: n,
            label:
              n === 'systemd'
                ? 'Background service: systemd (starts on boot, lightest)'
                : 'Background service: pm2 (starts on boot)',
          })),
          {
            value: 'later',
            label: 'Later (run `fuenzer-lab gateway` or `fuenzer-lab service install`)',
          },
        ],
        initialValue: config.service ?? backends[0] ?? 'later',
      }),
    );
    if (how === 'systemd' || how === 'pm2') {
      await svc.installService(how);
      p.outro('Done. The bots are running. Check them with: fuenzer-lab status');
      return;
    }
  }
  p.outro(
    enabled.length
      ? 'Done. Start the bots with: fuenzer-lab gateway (or fuenzer-lab service install)'
      : 'Done. Try: fuenzer-lab run "your question" --data data.csv',
  );
}

export function registerOnboard(program: Command): void {
  program
    .command('onboard')
    .description('Interactive setup: keys, model, chat platforms')
    .action(runOnboard);
}
