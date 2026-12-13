import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { IncomingMessage, MessageHandle, Platform } from '../src/channels/types.js';
import type { Lab } from '../src/core/labs.js';
import type { PipelineResult } from '../src/core/pipeline.js';
import { Router } from '../src/core/router.js';
import { State } from '../src/core/state.js';

/** In-memory Lab disk with the methods the router uses. */
function fakeLab(id: string): Lab {
  const files = new Map<string, Buffer>();
  const disk = {
    execCount: 0,
    list: async (prefix: string) =>
      [...files.entries()]
        .filter(([k]) => k.startsWith(prefix))
        .map(([key, d]) => ({ key, size: d.length })),
    getFile: async (p: string) => files.get(p) ?? null,
    getJson: async (p: string) => (files.has(p) ? JSON.parse(files.get(p)!.toString()) : null),
    putFile: async (p: string, d: string | Uint8Array) => void files.set(p, Buffer.from(d)),
    putJson: async (p: string, v: unknown) => void files.set(p, Buffer.from(JSON.stringify(v))),
  };
  return {
    info: { id, title: `Lab ${id}`, diskId: `dsk-${id}`, created: '', scriptsVersion: 1 },
    disk,
  } as unknown as Lab;
}

interface Sent {
  replies: string[];
  edits: string[];
  files: string[];
}

function chat(platform: Platform, channelId: string, sent: Sent) {
  let n = 0;
  return (text: string, extra: Partial<IncomingMessage> = {}): IncomingMessage => {
    const cmd = /^\/(\w+)\s*(.*)$/s.exec(text);
    return {
      platform,
      channelId,
      userId: 'u1',
      userName: 'Ana',
      text,
      command: cmd ? { name: cmd[1]!, args: cmd[2]! } : undefined,
      files: [],
      addressedToBot: false,
      respond: {
        reply: async (t: string): Promise<MessageHandle> => {
          sent.replies.push(t);
          return { channelId, messageId: String(++n) };
        },
        edit: async (_h, t) => void sent.edits.push(t),
        sendFile: async (f) => void sent.files.push(f.name),
      },
      ...extra,
    };
  };
}

describe('Router', () => {
  let state: State;
  let labs: Map<string, Lab>;
  let runs: string[];
  let router: Router;
  const empty = (): Sent => ({ replies: [], edits: [], files: [] });

  beforeEach(() => {
    state = new State(':memory:');
    labs = new Map();
    runs = [];
    router = new Router({
      state,
      language: 'en',
      editIntervalMs: 0,
      createLab: async (title) => {
        const lab = fakeLab(`l${labs.size + 1}`);
        lab.info.title = title;
        labs.set(lab.info.id, lab);
        state.addLab(lab.info);
        return lab;
      },
      openLab: async (id) => labs.get(id)!,
      saveUpload: async (lab, name, data) => {
        await lab.disk.putFile(`inputs/${name}`, data);
        return `inputs/${name}`;
      },
      run: async (lab, req, progress) => {
        runs.push(`${lab.info.id}:${req.platform}:${req.text}`);
        progress.report('researcher', '3/10 references verified');
        await lab.disk.putFile('reports/v1/report.docx', 'docx');
        return {
          summary: 'Report v1 ready',
          files: ['reports/v1/report.docx'],
        } as PipelineResult;
      },
    });
  });

  it('lets a Lab pick an operator-approved model preset, shared across platforms', async () => {
    const deps = (router as unknown as { deps: ConstructorParameters<typeof Router>[0] }).deps;
    const s = empty();
    const tg = chat('telegram', 'g1', s);
    await router.handle(tg('/lab new "Presets"'));
    await router.handle(tg('/lab model'));
    assert.match(s.replies.at(-1)!, /has not set up model choices/);

    router = new Router({
      ...deps,
      presets: [
        { name: 'hemat', label: 'cheap' },
        { name: 'kuat', label: '' },
      ],
    });
    await router.handle(tg('/lab model'));
    assert.match(s.replies.at(-1)!, /model: default[\s\S]*◦ hemat \(cheap\)[\s\S]*◦ kuat/);
    await router.handle(tg('/lab model mahal'));
    assert.match(s.replies.at(-1)!, /no model choice "mahal"/);
    await router.handle(tg('/lab model KUAT'));
    assert.match(s.replies.at(-1)!, /now uses: kuat/);
    const lab = labs.get(state.labFor('telegram', 'g1')!.id)!;
    assert.equal((await lab.disk.getJson<{ model?: string }>('lab.json'))?.model, 'kuat');
    await router.handle(tg('/lab model'));
    assert.match(s.replies.at(-1)!, /model: kuat[\s\S]*• kuat/);
    await router.handle(tg('/lab model default'));
    assert.equal((await lab.disk.getJson<{ model?: string }>('lab.json'))?.model, undefined);
  });

  it('asks unlinked chats to create or join a Lab', async () => {
    const s = empty();
    await router.handle(chat('telegram', 'g1', s)('/ask hello'));
    assert.match(s.replies[0]!, /not linked/);
  });

  it('ignores ordinary group chatter', async () => {
    const s = empty();
    await router.handle(chat('telegram', 'g1', s)('just chatting'));
    assert.equal(s.replies.length, 0);
  });

  it('creates a Lab, joins it from another platform, and continues there', async () => {
    const tg = empty();
    const say = chat('telegram', 'g1', tg);
    await router.handle(say('/lab new "Social media & GPA"'));
    const code = /FZ-[A-Z0-9]{4}/.exec(tg.edits.at(-1)!)?.[0];
    assert.ok(code, 'join code in the reply');
    assert.equal(state.labFor('telegram', 'g1')?.title, 'Social media & GPA');

    await router.handle(
      say('', {
        files: [
          {
            name: 'survey.csv',
            mime: 'text/csv',
            size: 4,
            fetch: async () => Buffer.from('a,b\n'),
          },
        ],
      }),
    );
    assert.match(tg.replies.at(-1)!, /inputs\/survey\.csv/);

    const dc = empty();
    const dsay = chat('discord', 'c9', dc);
    await router.handle(dsay(`/lab join ${code!.toLowerCase()}`));
    assert.match(dc.replies[0]!, /linked to Lab "Social media & GPA"/);

    await router.handle(dsay('revise section 2 in English', { addressedToBot: true }));
    assert.deepEqual(runs, ['l1:discord:revise section 2 in English']);
    assert.ok(
      dc.edits.some((e) => e.includes('3/10 references verified')),
      'progress edit',
    );
    assert.ok(dc.replies.includes('Report v1 ready'));
    assert.deepEqual(dc.files, ['report.docx']);

    await router.handle(dsay('/report'));
    assert.deepEqual(dc.files, ['report.docx', 'report-v1.docx']);
  });

  it('rejects unknown and revoked join codes', async () => {
    const s = empty();
    const say = chat('slack', 'C1', s);
    await router.handle(say('/lab join FZ-ZZZZ'));
    assert.match(s.replies[0]!, /Invalid or expired/);

    await router.handle(chat('telegram', 'g1', empty())('/lab new Test'));
    const lab = state.labFor('telegram', 'g1')!;
    const old = state.activeJoinCode(lab.id)!.code;
    state.newJoinCode(lab.id);
    await router.handle(say(`/lab join ${old}`));
    assert.match(s.replies.at(-1)!, /Invalid or expired/);
  });

  it('runs one request per Lab at a time', async () => {
    await router.handle(chat('telegram', 'g1', empty())('/lab new Busy'));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const deps = (router as unknown as { deps: { run: unknown } }).deps;
    deps.run = async () => {
      await gate;
      return { summary: 'ok', files: [] };
    };
    const s = empty();
    const say = chat('telegram', 'g1', s);
    const first = router.handle(say('/ask one'));
    await new Promise((r) => setTimeout(r, 10));
    await router.handle(say('/ask two'));
    assert.ok(s.replies.some((r) => /busy/.test(r)));
    release();
    await first;
  });
});
