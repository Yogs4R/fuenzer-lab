import {
  AttachmentBuilder,
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  Partials,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type Guild,
  type Message,
  type RESTOptions,
} from 'discord.js';
import type { Channel, IncomingFile, IncomingMessage, MessageHandle, Responder } from './types.js';
import { chunkText } from './types.js';

const MAX_TEXT = 2000;

const SLASH = [
  new SlashCommandBuilder()
    .setName('lab')
    .setDescription('Create, join, or inspect the Lab for this channel')
    .addStringOption((o) =>
      o
        .setName('args')
        .setDescription('new "Title" | join FZ-XXXX | status | model | code reset | leave'),
    ),
  new SlashCommandBuilder()
    .setName('ask')
    .setDescription('Ask the research team')
    .addStringOption((o) => o.setName('question').setDescription('Your question').setRequired(true))
    .addAttachmentOption((o) => o.setName('data').setDescription('CSV/XLSX to analyse')),
  new SlashCommandBuilder().setName('report').setDescription('Latest report (DOCX)'),
  new SlashCommandBuilder().setName('refs').setDescription('DOI-verified references'),
  new SlashCommandBuilder().setName('files').setDescription('Files in this Lab'),
  new SlashCommandBuilder().setName('whoami').setDescription('Your user id (for admins)'),
  new SlashCommandBuilder().setName('help').setDescription('How to use Fuenzer Lab'),
].map((c) => c.toJSON());

function download(url: string): () => Promise<Buffer> {
  return async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Discord download failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  };
}

/** Discord adapter (discord.js v14). Needs the Message Content intent. */
export class DiscordChannel implements Channel {
  readonly platform = 'discord' as const;
  private client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.DirectMessages,
    ],
    partials: [Partials.Channel],
    // discord.js sends uploads with its own undici 6 `request`, but loading undici 8 (used by
    // the Archil and Slack SDKs) replaces the global dispatcher, which then rejects Node's
    // FormData. Node's fetch serialises the body itself, so file uploads work.
    rest: { makeRequest: fetch as unknown as RESTOptions['makeRequest'] },
  });

  /** @param guilds Discord servers the bot may stay in (empty: any). */
  constructor(
    private token: string,
    private guilds: string[] = [],
  ) {}

  async start(onMessage: (m: IncomingMessage) => Promise<void>): Promise<void> {
    const client = this.client;
    // Guild commands appear immediately; global ones can take a while.
    const register = (g: Guild) =>
      g.commands
        .set(SLASH)
        .catch((e) => console.error(`[discord] commands in ${g.name}:`, e.message));

    // Leave servers that are not on the allowlist: every Lab costs the operator money.
    const allowed = async (g: Guild) => {
      if (!this.guilds.length || this.guilds.includes(g.id)) return true;
      console.warn(`[discord] leaving server ${g.name} (${g.id}): not in access.discordGuilds`);
      await g.systemChannel
        ?.send('This Fuenzer Lab instance is private, so the bot is leaving this server.')
        .catch(() => undefined);
      await g.leave().catch(() => undefined);
      return false;
    };
    const join = async (g: Guild) => {
      if (await allowed(g)) await register(g);
    };

    client.once(Events.ClientReady, async (c) => {
      console.log(`[discord] connected as ${c.user.tag} in ${c.guilds.cache.size} server(s)`);
      await Promise.all(c.guilds.cache.map(join));
    });
    client.on(Events.GuildCreate, join);
    client.on(Events.InteractionCreate, async (i) => {
      if (!i.isChatInputCommand()) return;
      try {
        await i.deferReply();
        await onMessage(this.fromInteraction(i));
      } catch (e) {
        console.error('[discord]', (e as Error).message);
      }
    });
    client.on(Events.MessageCreate, async (msg) => {
      if (msg.author.bot) return;
      const m = this.fromMessage(msg);
      if (m) await onMessage(m).catch((e) => console.error('[discord]', e.message));
    });
    client.on(Events.Error, (e) => console.error('[discord]', e.message));

    await client.login(this.token);
  }

  async stop(): Promise<void> {
    await this.client.destroy();
  }

  private fromInteraction(i: ChatInputCommandInteraction): IncomingMessage {
    const name = i.commandName;
    const args =
      name === 'ask'
        ? (i.options.getString('question') ?? '')
        : (i.options.getString('args') ?? '');
    const files: IncomingFile[] = [];
    const att = name === 'ask' ? i.options.getAttachment('data') : null;
    if (att) {
      files.push({
        name: att.name,
        mime: att.contentType ?? 'application/octet-stream',
        size: att.size,
        fetch: download(att.url),
      });
    }

    let original: string | null = null;
    const respond: Responder = {
      reply: async (t) => {
        let first: MessageHandle | null = null;
        for (const part of chunkText(t, MAX_TEXT)) {
          const sent = original ? await i.followUp(part) : await i.editReply(part);
          original ??= sent.id;
          first ??= { channelId: i.channelId, messageId: sent.id };
        }
        return first!;
      },
      edit: async (h, t) => {
        const content = t.slice(0, MAX_TEXT);
        if (h.messageId === original) await i.editReply(content);
        else await i.webhook.editMessage(h.messageId, { content });
      },
      sendFile: async (f) => {
        const files = [new AttachmentBuilder(f.data, { name: f.name })];
        if (original) await i.followUp({ files });
        else original = (await i.editReply({ files })).id;
      },
    };

    return {
      platform: 'discord',
      channelId: i.channelId,
      userId: i.user.id,
      userName: i.user.username,
      text: '',
      command: { name, args },
      files,
      addressedToBot: true,
      respond,
    };
  }

  private fromMessage(msg: Message): IncomingMessage | null {
    const me = this.client.user;
    if (!me) return null;
    const dm = msg.channel.type === ChannelType.DM;
    const mentioned = msg.mentions.users.has(me.id) && !msg.mentions.everyone;
    const repliedToBot = msg.mentions.repliedUser?.id === me.id;
    let text = msg.content.replace(new RegExp(`<@!?${me.id}>`, 'g'), '').trim();

    let command: IncomingMessage['command'];
    const cmd = /^\/(\w+)(?:\s+([\s\S]*))?$/.exec(text);
    if (cmd && (dm || mentioned)) {
      command = { name: cmd[1]!.toLowerCase(), args: cmd[2] ?? '' };
      text = '';
    }

    const files: IncomingFile[] = [...msg.attachments.values()].map((a) => ({
      name: a.name,
      mime: a.contentType ?? 'application/octet-stream',
      size: a.size,
      fetch: download(a.url),
    }));
    if (!files.length && !command && !(dm || mentioned || repliedToBot)) return null;

    const channel = msg.channel;
    if (!channel.isSendable()) return null;
    const respond: Responder = {
      reply: async (t) => {
        let first: MessageHandle | null = null;
        for (const part of chunkText(t, MAX_TEXT)) {
          const sent: Message = first ? await channel.send(part) : await msg.reply(part);
          first ??= { channelId: channel.id, messageId: sent.id };
        }
        return first!;
      },
      edit: async (h, t) => {
        await channel.messages.edit(h.messageId, t.slice(0, MAX_TEXT));
      },
      sendFile: async (f) => {
        await channel.send({ files: [new AttachmentBuilder(f.data, { name: f.name })] });
      },
    };

    return {
      platform: 'discord',
      channelId: channel.id,
      userId: msg.author.id,
      userName: msg.author.username,
      text,
      command,
      files,
      addressedToBot: dm || mentioned || repliedToBot,
      respond,
    };
  }
}
