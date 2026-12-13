import { existsSync } from 'node:fs';
import type { Command } from 'commander';
import pc from 'picocolors';
import type { Config, Secrets } from '../config/schema.js';
import { loadConfig, loadSecrets, paths } from '../config/store.js';
import { llmKey, slotKey } from '../llm/providers.js';
import * as c from './checks.js';

const sameSlot = (cfg: Config) => JSON.stringify(cfg.llm.fast) === JSON.stringify(cfg.llm.smart);

interface Row {
  name: string;
  result: c.CheckResult | 'skip';
}

/** Run every check and print a ✔/✖ table. Returns true when nothing failed. */
export async function runDoctor(opts: { quick?: boolean } = {}): Promise<boolean> {
  const rows: Row[] = [];
  const print = (r: Row) => {
    const mark = r.result === 'skip' ? pc.dim('–') : r.result.ok ? pc.green('✔') : pc.red('✖');
    const detail = r.result === 'skip' ? pc.dim('not enabled') : r.result.detail;
    console.log(`${mark} ${r.name.padEnd(14)} ${detail}`);
  };
  const add = (name: string, result: c.CheckResult | 'skip') => {
    const r = { name, result };
    rows.push(r);
    print(r);
  };

  add('Node', c.checkNode());
  let config: Config;
  try {
    config = await loadConfig();
    add('Config', {
      ok: true,
      detail: existsSync(paths.config()) ? paths.config() : 'defaults + env (no config.json)',
    });
  } catch (e) {
    add('Config', { ok: false, detail: (e as Error).message });
    return false;
  }
  const s: Secrets = loadSecrets();

  const acc = config.access;
  add('Access', {
    ok: true,
    detail:
      acc.mode === 'open'
        ? pc.yellow('open: anyone who reaches the bot can create Labs on your Archil account')
        : `invite mode, ${acc.admins.length} admin(s), ≤ ${acc.maxLabs} Labs, ${acc.maxRunsPerLabPerDay} runs/Lab/day` +
          (acc.admins.length ? '' : pc.yellow(' (no admins: see `fuenzer-lab access`)')),
  });

  const archil = await c.checkArchil(s.archilApiKey, config.archil.region);
  add('Archil', archil);
  if (archil.ok && !opts.quick) add('Archil exec', await c.checkArchilExec());

  const [fast, smart, openalex, crossref] = await Promise.all([
    c.checkLlm(config.llm.fast, llmKey(config, s, 'fast'), 'fast'),
    sameSlot(config) && llmKey(config, s, 'smart') === llmKey(config, s, 'fast')
      ? Promise.resolve<'skip'>('skip')
      : c.checkLlm(config.llm.smart, llmKey(config, s, 'smart'), 'smart'),
    c.checkOpenAlex(config.research.mailto, s.openalexApiKey),
    c.checkCrossref(config.research.mailto),
  ]);
  add('LLM (fast)', fast);
  if (smart !== 'skip') add('LLM (smart)', smart);
  const fb = config.llm.fallback;
  if (fb) add('LLM (backup)', await c.checkLlm(fb, llmKey(config, s, 'fallback'), 'fallback'));
  // `/lab model` presets: check each distinct model once (a tool call each).
  const seen = new Set([config.llm.fast, config.llm.smart].map((x) => JSON.stringify(x)));
  for (const [name, p] of Object.entries(config.llm.presets)) {
    for (const [role, slot] of [
      ['fast', p.fast],
      ['smart', p.smart],
    ] as const) {
      if (seen.has(JSON.stringify(slot))) continue;
      seen.add(JSON.stringify(slot));
      add(`Preset ${name} (${role})`, await c.checkLlm(slot, slotKey(config, s, slot), role));
    }
  }
  add('OpenAlex', openalex);
  add('Crossref', crossref);

  const ch = config.channels;
  add('Telegram', ch.telegram ? await c.checkTelegram(s.telegramBotToken) : 'skip');
  add('Discord', ch.discord ? await c.checkDiscord(s.discordToken) : 'skip');
  add('Slack', ch.slack ? await c.checkSlack(s.slackBotToken, s.slackAppToken) : 'skip');

  const failed = rows.filter((r) => r.result !== 'skip' && !r.result.ok).length;
  console.log(failed ? pc.red(`\n${failed} check(s) failed.`) : pc.green('\nAll checks passed.'));
  return failed === 0;
}

export function registerDoctor(program: Command): void {
  program
    .command('doctor')
    .description(
      'Check Node, config, Archil (create → exec → delete a test disk), LLM, research APIs, bots',
    )
    .option('--quick', 'skip the Archil test disk (create → exec → delete)')
    .action(async (opts: { quick?: boolean }) => {
      process.exitCode = (await runDoctor(opts)) ? 0 : 1;
    });
}
