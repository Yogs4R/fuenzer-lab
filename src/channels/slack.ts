import { App, LogLevel } from '@slack/bolt';
import type { Channel, IncomingFile, IncomingMessage, MessageHandle, Responder } from './types.js';
import { chunkText } from './types.js';

const MAX_TEXT = 3500;
const SLASH = ['lab', 'ask', 'report', 'refs', 'files', 'help', 'whoami'];

interface SlackFile {
  name?: string;
  mimetype?: string;
  size?: number;
  url_private_download?: string;
}

/** Slack adapter (Bolt, Socket Mode, so no public URL is needed). */
export class SlackChannel implements Channel {
  readonly platform = 'slack' as const;
  private app: App;
  private botUserId = '';

  constructor(
    private botToken: string,
    appToken: string,
  ) {
    this.app = new App({ token: botToken, appToken, socketMode: true, logLevel: LogLevel.WARN });
  }

  async start(onMessage: (m: IncomingMessage) => Promise<void>): Promise<void> {
    const app = this.app;
    const auth = await app.client.auth.test();
    this.botUserId = auth.user_id ?? '';

    for (const name of SLASH) {
      app.command(`/${name}`, async ({ command, ack, respond }) => {
        await ack();
        const r = this.responder(command.channel_id, undefined);
        const guarded: Responder = {
          ...r,
          reply: (t) =>
            r.reply(t).catch(async (e) => {
              if (/not_in_channel|channel_not_found/.test(String(e?.data?.error ?? e.message))) {
                await respond({
                  response_type: 'ephemeral',
                  text: 'Invite me first: /invite @Fuenzer Lab',
                });
              }
              throw e;
            }),
        };
        await onMessage({
          platform: 'slack',
          channelId: command.channel_id,
          userId: command.user_id,
          userName: command.user_name,
          text: '',
          command: { name, args: command.text ?? '' },
          files: [],
          addressedToBot: true,
          respond: guarded,
        });
      });
    }

    // One `message` handler covers mentions, DMs and file uploads (avoids app_mention duplicates).
    app.event('message', async ({ event }) => {
      const e = event as {
        subtype?: string;
        bot_id?: string;
        user?: string;
        text?: string;
        channel: string;
        channel_type?: string;
        ts: string;
        thread_ts?: string;
        files?: SlackFile[];
      };
      if (e.bot_id || !e.user || (e.subtype && e.subtype !== 'file_share')) return;
      const m = await this.fromEvent(e);
      if (m) await onMessage(m);
    });
    app.error(async (err) => console.error('[slack]', err.message));

    await app.start();
    console.log(`[slack] connected as ${auth.user ?? 'bot'} in ${auth.team ?? 'workspace'}`);
  }

  async stop(): Promise<void> {
    await this.app.stop();
  }

  private async fromEvent(e: {
    user?: string;
    text?: string;
    channel: string;
    channel_type?: string;
    ts: string;
    thread_ts?: string;
    files?: SlackFile[];
  }): Promise<IncomingMessage | null> {
    const mention = `<@${this.botUserId}>`;
    const raw = e.text ?? '';
    const addressedToBot = e.channel_type === 'im' || raw.includes(mention);
    let text = raw.replaceAll(mention, '').trim();

    let command: IncomingMessage['command'];
    const cmd = /^\/(\w+)(?:\s+([\s\S]*))?$/.exec(text);
    if (cmd && addressedToBot) {
      command = { name: cmd[1]!.toLowerCase(), args: cmd[2] ?? '' };
      text = '';
    }

    const files: IncomingFile[] = (e.files ?? [])
      .filter((f) => f.url_private_download)
      .map((f) => ({
        name: f.name ?? 'upload',
        mime: f.mimetype ?? 'application/octet-stream',
        size: f.size ?? 0,
        fetch: async () => {
          const res = await fetch(f.url_private_download!, {
            headers: { Authorization: `Bearer ${this.botToken}` },
          });
          if (!res.ok) throw new Error(`Slack download failed (${res.status})`);
          return Buffer.from(await res.arrayBuffer());
        },
      }));
    if (!files.length && !addressedToBot) return null;

    const name = await this.app.client.users
      .info({ user: e.user! })
      .then((u) => u.user?.profile?.display_name || u.user?.real_name || u.user?.name)
      .catch(() => undefined);

    return {
      platform: 'slack',
      channelId: e.channel,
      userId: e.user!,
      userName: name || e.user!,
      text,
      command,
      files,
      addressedToBot,
      respond: this.responder(e.channel, e.thread_ts ?? (addressedToBot ? e.ts : undefined)),
    };
  }

  private responder(channel: string, threadTs: string | undefined): Responder {
    const client = this.app.client;
    return {
      reply: async (t) => {
        let first: MessageHandle | null = null;
        for (const part of chunkText(t, MAX_TEXT)) {
          const sent = await client.chat.postMessage({ channel, text: part, thread_ts: threadTs });
          first ??= { channelId: channel, messageId: sent.ts! };
        }
        return first!;
      },
      edit: async (h, t) => {
        await client.chat.update({ channel, ts: h.messageId, text: t.slice(0, MAX_TEXT) });
      },
      sendFile: async (f) => {
        const base = { channel_id: channel, file: f.data, filename: f.name };
        await client.files.uploadV2(threadTs ? { ...base, thread_ts: threadTs } : base);
      },
    };
  }
}
