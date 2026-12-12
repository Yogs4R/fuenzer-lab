/** Platform-agnostic channel contract (docs/ARCHITECTURE.md §4). */

export type Platform = 'cli' | 'telegram' | 'discord' | 'slack';

export interface IncomingFile {
  name: string;
  mime: string;
  size: number;
  fetch(): Promise<Buffer>;
}

export interface IncomingMessage {
  platform: Platform;
  /** Chat / group / channel id. */
  channelId: string;
  userId: string;
  userName: string;
  text: string;
  command?: { name: string; args: string };
  files: IncomingFile[];
  replyToBot: boolean;
}

export interface MessageHandle {
  channelId: string;
  messageId: string;
}

export interface Channel {
  readonly platform: Platform;
  start(onMessage: (m: IncomingMessage) => Promise<void>): Promise<void>;
  reply(channelId: string, text: string): Promise<MessageHandle>;
  /** Live progress; adapters throttle edits to their platform limits. */
  edit(handle: MessageHandle, text: string): Promise<void>;
  sendFile(channelId: string, file: { name: string; data: Buffer }): Promise<void>;
  stop(): Promise<void>;
}
