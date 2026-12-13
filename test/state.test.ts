import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { State } from '../src/core/state.js';

describe('State', () => {
  const lab = {
    id: 'abc123',
    title: 'Test',
    diskId: 'dsk-1',
    created: '2026-12-13',
    scriptsVersion: 1,
  };

  it('binds channels and resolves Labs only through bindings', () => {
    const s = new State(':memory:');
    s.addLab(lab);
    assert.equal(s.labFor('telegram', '1'), null);
    s.bind('telegram', '1', lab.id);
    s.bind('discord', '2', lab.id);
    assert.equal(s.labFor('telegram', '1')?.id, lab.id);
    assert.deepEqual(
      s.bindingsFor(lab.id).map((b) => b.platform),
      ['telegram', 'discord'],
    );
    s.unbind('telegram', '1');
    assert.equal(s.labFor('telegram', '1'), null);
  });

  it('issues FZ-XXXX codes that expire after 7 days and can be reset', () => {
    const s = new State(':memory:');
    s.addLab(lab);
    const now = new Date('2026-12-13T00:00:00Z');
    const code = s.newJoinCode(lab.id, now);
    assert.match(code, /^FZ-[2-9A-HJKMNP-Z]{4}$/);
    assert.equal(s.resolveJoinCode(code.toLowerCase(), now), lab.id);
    assert.equal(s.resolveJoinCode(code.slice(3), now), lab.id);
    assert.equal(s.resolveJoinCode(code, new Date('2026-12-21T00:00:00Z')), null);
    const next = s.newJoinCode(lab.id, now);
    assert.equal(s.resolveJoinCode(code, now), null);
    assert.equal(s.activeJoinCode(lab.id, now)?.code, next);
  });

  it('finds Labs by id, lab-id, disk id or title', () => {
    const s = new State(':memory:');
    s.addLab(lab);
    for (const ref of ['abc123', 'lab-abc123', 'dsk-1', 'test'])
      assert.equal(s.findLab(ref)?.id, lab.id);
  });
});
