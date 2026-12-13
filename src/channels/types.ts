/** Platform-agnostic channel contract (docs/ARCHITECTURE.md §4). */

export type Platform = 'cli' | 'telegram' | 'discord' | 'slack';

export interface IncomingFile {
  name: string;
  mime: string;
  size: number;
  fetch(): Promise<Buffer>;
}

export interface MessageHandle {
  channelId: string;
  messageId: string;
}

/**
 * How to answer one incoming message. Adapters build it per message, so platform details
 * (Discord interaction replies, Slack threads, Telegram reply-to) stay inside the adapter.
 * Adapters split long text and throttle edits to their platform limits.
 */
export interface Responder {
  reply(text: string): Promise<MessageHandle>;
  edit(handle: MessageHandle, text: string): Promise<void>;
  sendFile(file: { name: string; data: Buffer }): Promise<void>;
  /** Make the bot leave this chat (Telegram groups). Absent where it makes no sense. */
  leave?(): Promise<void>;
}

export interface IncomingMessage {
  platform: Platform;
  /** Chat / group / channel id. */
  channelId: string;
  userId: string;
  userName: string;
  text: string;
  /** Parsed command, e.g. { name: 'lab', args: 'join FZ-7K3Q' }. */
  command?: { name: string; args: string };
  files: IncomingFile[];
  /** Mention of the bot, reply to the bot, or a direct message. */
  addressedToBot: boolean;
  /** `added`: the bot was just added to this chat by `userId` (no text, no command). */
  event?: 'added';
  respond: Responder;
}

export interface Channel {
  readonly platform: Platform;
  start(onMessage: (m: IncomingMessage) => Promise<void>): Promise<void>;
  stop(): Promise<void>;
}

export const COMMANDS = ['lab', 'ask', 'report', 'refs', 'files', 'help', 'whoami'] as const;
export type CommandName = (typeof COMMANDS)[number];

/** Split text into chunks of at most `max` characters, preferring line breaks. */
export function chunkText(text: string, max: number): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(' ', max);
    if (cut <= 0) cut = max;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\s+/, '');
  }
  if (rest) chunks.push(rest);
  return chunks.length ? chunks : [''];
}
