import type { Command } from 'commander';
import pc from 'picocolors';
import type { Channel, IncomingMessage } from '../channels/types.js';
import { createLab, openLabById, recordChannel, saveUpload } from '../core/labs.js';
import { runPipeline } from '../core/pipeline.js';
import { Access } from '../core/access.js';
import { Router } from '../core/router.js';
import { closeState, getState } from '../core/state.js';
import { loadContext } from './context.js';

/** Build adapters for channels that are enabled and have tokens. Imports are lazy. */
async function buildChannels(
  enabled: { telegram: boolean; discord: boolean; slack: boolean },
  s: Awaited<ReturnType<typeof loadContext>>['secrets'],
  only: string[] | undefined,
  guilds: string[],
): Promise<{ channels: Channel[]; skipped: string[] }> {
  const want = (p: keyof typeof enabled) => (only ? only.includes(p) : enabled[p]);
  const channels: Channel[] = [];
  const skipped: string[] = [];
  if (want('telegram')) {
    if (s.telegramBotToken) {
      const { TelegramChannel } = await import('../channels/telegram.js');
      channels.push(new TelegramChannel(s.telegramBotToken));
    } else skipped.push('telegram (TELEGRAM_BOT_TOKEN missing)');
  }
  if (want('discord')) {
    if (s.discordToken) {
      const { DiscordChannel } = await import('../channels/discord.js');
      channels.push(new DiscordChannel(s.discordToken, guilds));
    } else skipped.push('discord (DISCORD_TOKEN missing)');
  }
  if (want('slack')) {
    if (s.slackBotToken && s.slackAppToken) {
      const { SlackChannel } = await import('../channels/slack.js');
      channels.push(new SlackChannel(s.slackBotToken, s.slackAppToken));
    } else skipped.push('slack (SLACK_BOT_TOKEN / SLACK_APP_TOKEN missing)');
  }
  return { channels, skipped };
}

export function registerGateway(program: Command): void {
  program
    .command('gateway')
    .description('Run the chat gateway (Telegram, Discord, Slack) in the foreground')
    .option('--only <platforms>', 'comma-separated subset, e.g. telegram,slack')
    .action(async (opts: { only?: string }) => {
      const ctx = await loadContext();
      // A second gateway next to the service would fight over the Telegram poller.
      if (!process.env.FZ_SERVICE && ctx.config.service) {
        const { BACKENDS } = await import('../service/index.js');
        const st = await BACKENDS[ctx.config.service].status().catch(() => null);
        if (st?.running) {
          throw new Error(
            `The gateway already runs as a ${ctx.config.service} service. Use \`fuenzer-lab logs -f\`, or \`fuenzer-lab stop\` first.`,
          );
        }
      }
      if (!ctx.secrets.archilApiKey)
        throw new Error('ARCHIL_API_KEY is missing. Run `fuenzer-lab onboard`.');
      const only = opts.only?.split(',').map((p) => p.trim().toLowerCase());
      const { channels, skipped } = await buildChannels(
        ctx.config.channels,
        ctx.secrets,
        only,
        ctx.config.access.discordGuilds,
      );
      for (const s of skipped) console.warn(pc.yellow(`! skipped ${s}`));
      if (!channels.length) {
        throw new Error(
          'No channel to start. Enable one with `fuenzer-lab onboard` or pass --only.',
        );
      }

      const state = getState();
      const router = new Router({
        state,
        language: ctx.config.report.language,
        createLab,
        openLab: openLabById,
        presets: Object.entries(ctx.config.llm.presets).map(([name, p]) => ({
          name,
          label: p.label,
        })),
        run: (lab, req, progress) => runPipeline(lab, req, ctx.deps, progress),
        saveUpload,
        recordChannel,
        access: new Access(ctx.config.access, state),
      });
      const acc = ctx.config.access;
      console.log(
        `Access: ${acc.mode} mode, ${acc.admins.length} admin(s), ${state.listLabs().length}/${acc.maxLabs} Labs, ${acc.maxRunsPerLabPerDay} runs per Lab per day`,
      );
      if (acc.mode === 'invite' && !acc.admins.length) {
        console.warn(
          pc.yellow(
            '! No admins yet: send /whoami to the bot, then run `fuenzer-lab access admin add <id>`.',
          ),
        );
      }
      // Fire and forget: adapters must not block on long pipeline runs.
      const onMessage = async (m: IncomingMessage) => {
        console.log(
          `[${m.platform}] ${m.channelId} ${m.command ? '/' + m.command.name : m.files.length ? 'upload' : 'ask'}`,
        );
        void router.handle(m);
      };

      const started: Channel[] = [];
      for (const ch of channels) {
        try {
          await ch.start(onMessage);
          started.push(ch);
        } catch (e) {
          console.error(pc.red(`✗ ${ch.platform}: ${(e as Error).message}`));
        }
      }
      if (!started.length) throw new Error('No channel could connect. Run `fuenzer-lab doctor`.');
      console.log(
        pc.green(
          `Fuenzer Lab gateway running: ${started.map((c) => c.platform).join(', ')}. Ctrl+C to stop.`,
        ),
      );

      let stopping = false;
      const shutdown = async (sig: string) => {
        if (stopping) process.exit(1);
        stopping = true;
        console.log(`\n${sig}: stopping channels, waiting up to 10 s for running requests…`);
        await Promise.allSettled(started.map((c) => c.stop()));
        await router.drain(10_000);
        closeState();
        process.exit(0);
      };
      process.on('SIGINT', () => void shutdown('SIGINT'));
      process.on('SIGTERM', () => void shutdown('SIGTERM'));
    });
}
