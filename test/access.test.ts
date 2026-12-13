import assert from 'node:assert/strict';
import { beforeEach, describe, it, mock } from 'node:test';
import type { IncomingMessage, MessageHandle } from '../src/channels/types.js';
import { ConfigSchema } from '../src/config/schema.js';
import { Access } from '../src/core/access.js';
import type { Lab } from '../src/core/labs.js';
import type { PipelineResult } from '../src/core/pipeline.js';
import { Router } from '../src/core/router.js';
import { State } from '../src/core/state.js';

interface Chat {
  replies: string[];
  left: boolean;
  send(text: string, extra?: Partial<IncomingMessage>): IncomingMessage;
}

function chat(platform: 'telegram' | 'discord', channelId: string, userId: string): Chat {
  const c: Chat = {
    replies: [],
    left: false,
    send(text, extra = {}) {
      const cmd = /^\/(\w+)\s*(.*)$/s.exec(text);
      return {
        platform,
        channelId,
        userId,
        userName: userId,
        text,
        command: cmd ? { name: cmd[1]!, args: cmd[2]! } : undefined,
        files: [],
        addressedToBot: false,
        respond: {
          reply: async (t: string): Promise<MessageHandle> => {
            c.replies.push(t);
            return { channelId, messageId: String(c.replies.length) };
          },
          edit: async (_h, t) => void c.replies.push(t),
          sendFile: async () => undefined,
          leave: async () => void (c.left = true),
        },
        ...extra,
      };
    },
  };
  return c;
}

function fakeLab(id: string, title: string): Lab {
  const disk = {
    execCount: 0,
    list: async () => [],
    getJson: async () => null,
    putFile: async () => undefined,
  };
  return {
    info: { id, title, diskId: `dsk-${id}`, created: '', scriptsVersion: 1 },
    disk,
  } as unknown as Lab;
}

describe('access control', () => {
  let state: State;
  let router: Router;
  let created: number;
  const cfg = ConfigSchema.parse({
    access: { admins: ['telegram:admin'], maxLabs: 2, maxRunsPerLabPerDay: 2, graceMinutes: 10 },
  }).access;

  beforeEach(() => {
    state = new State(':memory:');
    created = 0;
    const labs = new Map<string, Lab>();
    router = new Router({
      state,
      language: 'en',
      editIntervalMs: 0,
      access: new Access(cfg, state),
      createLab: async (title) => {
        const lab = fakeLab(`l${++created}`, title);
        labs.set(lab.info.id, lab);
        state.addLab(lab.info);
        return lab;
      },
      openLab: async (id) => labs.get(id)!,
      saveUpload: async () => 'inputs/x.csv',
      run: async () => ({ summary: 'done', files: [] }) as unknown as PipelineResult,
    });
  });

  it('needs an invite code for /lab new unless the user is an admin', async () => {
    const student = chat('telegram', 'g1', 'u1');
    await router.handle(student.send('/lab new "Kelompok 1"'));
    assert.match(student.replies.at(-1)!, /private/);
    assert.equal(created, 0);

    const admin = chat('telegram', 'g2', 'admin');
    await router.handle(admin.send('/lab new "Admin Lab"'));
    assert.equal(created, 1);
  });

  it('redeems invite codes up to their limit, case-insensitively', async () => {
    const inv = state.createInvite({ maxUses: 1, days: 14, label: 'Kelas A' });
    const g1 = chat('telegram', 'g1', 'u1');
    await router.handle(g1.send(`/lab new "Kelompok 1" ${inv.code.toLowerCase()}`));
    assert.equal(state.labFor('telegram', 'g1')?.title, 'Kelompok 1');
    assert.equal(state.getInvite(inv.code)?.uses, 1);

    const g2 = chat('telegram', 'g2', 'u2');
    await router.handle(g2.send(`/lab new "Kelompok 2" ${inv.code}`));
    assert.match(g2.replies.at(-1)!, /invalid, used up, or expired/);
    assert.equal(created, 1);
  });

  it('only admins create invites from chat', async () => {
    const student = chat('telegram', 'g1', 'u1');
    await router.handle(student.send('/lab invite 5 7 Kelas B'));
    assert.match(student.replies.at(-1)!, /admins only/);
    const admin = chat('telegram', 'dm', 'admin');
    await router.handle(admin.send('/lab invite 5 7 Kelas B'));
    const code = /FZI-[A-Z0-9]{6}/.exec(admin.replies.at(-1)!)?.[0];
    assert.ok(code);
    assert.equal(state.getInvite(code!)?.label, 'Kelas B');
  });

  it('lets only admins reset the join code or change the model of a Lab', async () => {
    const admin = chat('telegram', 'g1', 'admin');
    await router.handle(admin.send('/lab new "Demo Lab"'));
    const lab = state.labFor('telegram', 'g1')!;
    const code = state.activeJoinCode(lab.id)!.code;

    const student = chat('telegram', 'g1', 'u1');
    await router.handle(student.send('/lab code'));
    assert.match(student.replies.at(-1)!, new RegExp(code));
    await router.handle(student.send('/lab code reset'));
    assert.match(student.replies.at(-1)!, /admins only/);
    assert.equal(state.activeJoinCode(lab.id)!.code, code);
    await router.handle(student.send('/lab model kuat'));
    assert.match(student.replies.at(-1)!, /admins only/);
    await router.handle(student.send('/lab model'));
    assert.doesNotMatch(student.replies.at(-1)!, /admins only/);

    await router.handle(admin.send('/lab code reset'));
    assert.match(admin.replies.at(-1)!, /New join code/);
    assert.notEqual(state.activeJoinCode(lab.id)!.code, code);
  });

  it('enforces the Lab limit', async () => {
    const admin = chat('telegram', 'g1', 'admin');
    await router.handle(admin.send('/lab new A'));
    await router.handle(admin.send('/lab new B'));
    await router.handle(admin.send('/lab new C'));
    assert.equal(created, 2);
    assert.match(admin.replies.at(-1)!, /Lab limit/);
  });

  it('caps runs per Lab per day, but not for admins', async () => {
    const inv = state.createInvite({ maxUses: 5, days: 14 });
    const g = chat('telegram', 'g1', 'u1');
    await router.handle(g.send(`/lab new Lab ${inv.code}`));
    await router.handle(g.send('/ask one'));
    await router.handle(g.send('/ask two'));
    await router.handle(g.send('/ask three'));
    assert.match(g.replies.at(-1)!, /used its 2 requests/);
    const admin = chat('telegram', 'g1', 'admin');
    await router.handle(admin.send('/ask four'));
    assert.equal(admin.replies.at(-1), 'done');
  });

  it("does not count admin requests against the group's daily limit", async () => {
    const inv = state.createInvite({ maxUses: 5, days: 14 });
    const g = chat('telegram', 'g1', 'u1');
    await router.handle(g.send(`/lab new Lab ${inv.code}`));
    const admin = chat('telegram', 'g1', 'admin');
    for (let i = 0; i < 3; i++) await router.handle(admin.send(`/ask check ${i}`));
    await router.handle(g.send('/ask one'));
    await router.handle(g.send('/ask two'));
    assert.equal(g.replies.at(-1), 'done');
    await router.handle(g.send('/ask three'));
    assert.match(g.replies.at(-1)!, /used its 2 requests/);
  });

  it('leaves a group that added the bot but never created or joined a Lab', async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const g = chat('telegram', 'g9', 'stranger');
      await router.handle(g.send('', { event: 'added' }));
      assert.match(g.replies[0]!, /private.*10 minutes/s);
      mock.timers.tick(10 * 60_000);
      await new Promise((r) => setImmediate(r));
      assert.ok(g.left, 'bot left the chat');
    } finally {
      mock.timers.reset();
    }
  });

  it('stays when the group creates a Lab in time, and after three wrong codes it leaves', async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const inv = state.createInvite({ maxUses: 5, days: 14 });
      const ok = chat('telegram', 'g1', 'u1');
      await router.handle(ok.send('', { event: 'added' }));
      await router.handle(ok.send(`/lab new "Kelompok 1" ${inv.code}`));
      mock.timers.tick(10 * 60_000);
      await new Promise((r) => setImmediate(r));
      assert.equal(ok.left, false);

      const bad = chat('telegram', 'g2', 'u2');
      for (let i = 0; i < 3; i++) await router.handle(bad.send('/lab new X FZI-ZZZZZZ'));
      assert.ok(bad.left);
    } finally {
      mock.timers.reset();
    }
  });

  it('tells users their id with /whoami', async () => {
    const g = chat('discord', 'c1', '42');
    await router.handle(g.send('/whoami'));
    assert.match(g.replies[0]!, /discord:42/);
  });
});
