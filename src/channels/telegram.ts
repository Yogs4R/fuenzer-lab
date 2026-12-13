import { Bot, GrammyError, InputFile, type Context } from 'grammy';
import type { Channel, IncomingFile, IncomingMessage, MessageHandle, Responder } from './types.js';
import { chunkText } from './types.js';

const MAX_TEXT = 4096;

const BOT_COMMANDS = [
  {
    command: 'lab',
    description: 'new "Title" | join FZ-XXXX | status | model | code reset | leave',
  },
  { command: 'ask', description: 'Ask the research team' },
  { command: 'report', description: 'Latest report (DOCX)' },
  { command: 'refs', description: 'DOI-verified references' },
  { command: 'files', description: 'Files in this Lab' },
  { command: 'whoami', description: 'Your user id (for admins)' },
  { command: 'help', description: 'How to use Fuenzer Lab' },
];

function notModified(err: unknown): boolean {
  return err instanceof GrammyError && /message is not modified/i.test(err.description);
}

/** Telegram adapter (grammY, long polling). Needs privacy mode off to see uploads in groups. */
export class TelegramChannel implements Channel {
  readonly platform = 'telegram' as const;
  private bot: Bot;

  constructor(private token: string) {
    this.bot = new Bot(token);
  }

  async start(onMessage: (m: IncomingMessage) => Promise<void>): Promise<void> {
    const bot = this.bot;
    await bot.init();
    const me = bot.botInfo;
    await bot.api.setMyCommands(BOT_COMMANDS).catch(() => undefined);

    bot.on(['message:text', 'message:document', 'message:caption'], async (ctx) => {
      const m = this.toIncoming(ctx, me.id, me.username ?? '');
      if (m) await onMessage(m);
    });
    // The bot was added to a group: the router decides whether it may stay (core/access.ts).
    bot.on('my_chat_member', async (ctx) => {
      const u = ctx.myChatMember;
      const joined =
        ['member', 'administrator'].includes(u.new_chat_member.status) &&
        ['left', 'kicked'].includes(u.old_chat_member.status);
      if (!joined || u.chat.type === 'private') return;
      await onMessage({
        platform: 'telegram',
        channelId: String(u.chat.id),
        userId: String(u.from.id),
        userName: u.from.username ?? u.from.first_name,
        text: '',
        files: [],
        addressedToBot: false,
        event: 'added',
        respond: this.responder(u.chat.id, true),
      });
    });
    bot.catch((err) => console.error('[telegram]', err.message));

    void bot.start({ drop_pending_updates: true, allowed_updates: ['message', 'my_chat_member'] });
    console.log(`[telegram] connected as @${me.username}`);
  }

  async stop(): Promise<void> {
    await this.bot.stop();
  }

  private toIncoming(ctx: Context, botId: number, username: string): IncomingMessage | null {
    const msg = ctx.message;
    if (!msg || !ctx.chat || msg.from?.is_bot) return null;
    let text = (msg.text ?? msg.caption ?? '').trim();

    let command: IncomingMessage['command'];
    const cmd = /^\/(\w+)(?:@(\w+))?(?:\s+([\s\S]*))?$/.exec(text);
    if (cmd) {
      if (cmd[2] && cmd[2].toLowerCase() !== username.toLowerCase()) return null; // other bot
      command = { name: cmd[1]!.toLowerCase(), args: cmd[3] ?? '' };
    }

    const mention = new RegExp(`@${username}\\b`, 'i');
    const addressedToBot =
      ctx.chat.type === 'private' || mention.test(text) || msg.reply_to_message?.from?.id === botId;
    text = text.replace(mention, '').trim();

    const files: IncomingFile[] = [];
    const doc = msg.document;
    if (doc) {
      files.push({
        name: doc.file_name ?? `upload-${doc.file_unique_id}`,
        mime: doc.mime_type ?? 'application/octet-stream',
        size: doc.file_size ?? 0,
        fetch: async () => {
          const file = await this.bot.api.getFile(doc.file_id);
          const res = await fetch(
            `https://api.telegram.org/file/bot${this.token}/${file.file_path}`,
          );
          if (!res.ok) throw new Error(`Telegram download failed (${res.status})`);
          return Buffer.from(await res.arrayBuffer());
        },
      });
    }

    const chatId = ctx.chat.id;
    const respond = this.responder(chatId, ctx.chat.type !== 'private', msg.message_id);

    return {
      platform: 'telegram',
      channelId: String(chatId),
      userId: String(msg.from?.id ?? ''),
      userName: msg.from?.username ?? msg.from?.first_name ?? 'user',
      text: command ? '' : text,
      command,
      files,
      addressedToBot,
      respond,
    };
  }

  private responder(chatId: number, group: boolean, replyTo?: number): Responder {
    const api = this.bot.api;
    return {
      reply: async (t) => {
        let first: MessageHandle | null = null;
        for (const part of chunkText(t, MAX_TEXT)) {
          const sent = await api.sendMessage(chatId, part, {
            reply_parameters:
              first || replyTo === undefined
                ? undefined
                : { message_id: replyTo, allow_sending_without_reply: true },
            link_preview_options: { is_disabled: true },
          });
          first ??= { channelId: String(chatId), messageId: String(sent.message_id) };
        }
        return first!;
      },
      edit: async (h, t) => {
        await api
          .editMessageText(chatId, Number(h.messageId), t.slice(0, MAX_TEXT), {
            link_preview_options: { is_disabled: true },
          })
          .catch((err) => {
            if (!notModified(err)) throw err;
          });
      },
      sendFile: async (f) => {
        await api.sendDocument(chatId, new InputFile(f.data, f.name));
      },
      ...(group ? { leave: async () => void (await api.leaveChat(chatId)) } : {}),
    };
  }
}
