import { randomBytes } from 'node:crypto';
import { generateText, isStepCount, tool } from 'ai';
import * as archil from 'disk';
import { z } from 'zod';
import type { ModelRole, ModelSlot } from '../config/schema.js';
import { configureArchil, listDiskIds, PY_IMAGE } from '../core/archil.js';
import { createModel, PROVIDER_INFO } from '../llm/providers.js';
import { fetchCrossref } from '../tools/crossref.js';

/** Result of one check. Messages never contain secrets. */
export interface CheckResult {
  ok: boolean;
  detail: string;
}

const ok = (detail: string): CheckResult => ({ ok: true, detail });
const fail = (detail: string): CheckResult => ({ ok: false, detail });

async function guard(fn: () => Promise<CheckResult>): Promise<CheckResult> {
  try {
    return await fn();
  } catch (e) {
    return fail((e as Error).message.split('\n')[0] ?? 'failed');
  }
}

// Loosely typed JSON from third-party APIs; only a few fields are read.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function getJson(url: string, init?: RequestInit): Promise<{ status: number; body: Json }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

export function checkNode(): CheckResult {
  const [maj = 0, min = 0] = process.versions.node.split('.').map(Number);
  const good = maj > 22 || (maj === 22 && min >= 19);
  return good
    ? ok(`Node ${process.versions.node}`)
    : fail(`Node ${process.versions.node} (need ≥ 22.19)`);
}

export function checkArchil(apiKey: string | undefined, region: string): Promise<CheckResult> {
  return guard(async () => {
    configureArchil(apiKey, region);
    const disks = await listDiskIds();
    return ok(`${region}, ${disks.length} disk(s)`);
  });
}

/** Create a throwaway disk, run `echo` with the Python image, delete the disk. 1 exec. */
export function checkArchilExec(): Promise<CheckResult> {
  return guard(async () => {
    const started = Date.now();
    const { disk } = await archil.createDisk({
      name: `fz-doctor-${randomBytes(3).toString('hex')}`,
    });
    try {
      const r = await disk.exec('python -c "print(6*7)"', { baseImage: PY_IMAGE });
      if (r.exitCode !== 0 || r.stdout.trim() !== '42')
        return fail(`exec returned ${r.exitCode}: ${r.stderr.slice(0, 200)}`);
      return ok(`create → exec → delete in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    } finally {
      await disk.delete().catch(() => undefined);
    }
  });
}

/** One short call that must use a tool: the agents depend on tool calling. */
export function checkLlm(
  slot: ModelSlot,
  apiKey: string | undefined,
  role: ModelRole = 'fast',
): Promise<CheckResult> {
  return guard(async () => {
    const model = await createModel(slot, apiKey, role);
    let called = false;
    const res = await generateText({
      model,
      prompt: 'Use the add tool to add 19 and 23, then reply with the number only.',
      tools: {
        add: tool({
          description: 'Add two numbers',
          inputSchema: z.object({ a: z.number(), b: z.number() }),
          execute: async ({ a, b }) => {
            called = true;
            return a + b;
          },
        }),
      },
      stopWhen: isStepCount(3),
      maxOutputTokens: 200,
      maxRetries: 1,
    });
    const id = `${PROVIDER_INFO[slot.provider].label} ${slot.model}`;
    if (!called) return fail(`${id}: no tool call (agents need tool calling)`);
    return ok(`${id}: tool call ok${res.text.includes('42') ? '' : ' (answer unclear)'}`);
  });
}

export function checkOpenAlex(mailto: string | null, apiKey?: string): Promise<CheckResult> {
  return guard(async () => {
    const url = new URL('https://api.openalex.org/works');
    url.searchParams.set('search', 'student sleep');
    url.searchParams.set('per_page', '1');
    if (mailto) url.searchParams.set('mailto', mailto);
    if (apiKey) url.searchParams.set('api_key', apiKey);
    const { status, body } = await getJson(url.toString());
    return status === 200
      ? ok(`${body?.meta?.count ?? '?'} works match a test query`)
      : fail(`HTTP ${status}`);
  });
}

export function checkCrossref(mailto: string | null): Promise<CheckResult> {
  return guard(async () => {
    const m = await fetchCrossref('10.1037/0003-066X.59.1.29', mailto);
    if (!m) return fail('test DOI not found');
    return ok(mailto ? `polite pool (mailto set)` : 'ok (set research.mailto for the polite pool)');
  });
}

export function checkTelegram(token: string | undefined): Promise<CheckResult> {
  return guard(async () => {
    if (!token) return fail('TELEGRAM_BOT_TOKEN missing');
    let r: { status: number; body: Json };
    try {
      r = await getJson(`https://api.telegram.org/bot${token}/getMe`);
    } catch {
      throw new Error('cannot reach api.telegram.org'); // never echo the URL: it holds the token
    }
    if (!r.body?.ok) return fail(`token rejected (HTTP ${r.status})`);
    const me = r.body.result;
    const privacy = me.can_read_all_group_messages
      ? ''
      : ' (privacy mode ON: uploads in groups are not seen)';
    return { ok: true, detail: `@${me.username}${privacy}` };
  });
}

export function checkDiscord(token: string | undefined): Promise<CheckResult> {
  return guard(async () => {
    if (!token) return fail('DISCORD_TOKEN missing');
    const headers = { Authorization: `Bot ${token}` };
    const me = await getJson('https://discord.com/api/v10/users/@me', { headers });
    if (me.status !== 200) return fail(`token rejected (HTTP ${me.status})`);
    const app = await getJson('https://discord.com/api/v10/applications/@me', { headers });
    // flags: GATEWAY_MESSAGE_CONTENT (1<<19) or _LIMITED (1<<18)
    const flags = Number(app.body?.flags ?? 0);
    const content = (flags & ((1 << 19) | (1 << 18))) !== 0;
    const notes = [
      content ? '' : 'enable Message Content Intent',
      app.body?.bot_public ? 'Public Bot is ON: anyone can add it (Developer Portal → Bot)' : '',
    ].filter(Boolean);
    return ok(`${me.body.username}${notes.length ? ` (${notes.join('; ')})` : ''}`);
  });
}

export function checkSlack(
  botToken: string | undefined,
  appToken: string | undefined,
): Promise<CheckResult> {
  return guard(async () => {
    if (!botToken || !appToken) return fail('SLACK_BOT_TOKEN or SLACK_APP_TOKEN missing');
    const post = (method: string, token: string) =>
      getJson(`https://slack.com/api/${method}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    const auth = await post('auth.test', botToken);
    if (!auth.body?.ok) return fail(`bot token: ${auth.body?.error ?? `HTTP ${auth.status}`}`);
    const conn = await post('apps.connections.open', appToken);
    if (!conn.body?.ok)
      return fail(
        `app token: ${conn.body?.error ?? `HTTP ${conn.status}`} (needs connections:write)`,
      );
    return ok(`${auth.body.user} in ${auth.body.team}, Socket Mode ok`);
  });
}
