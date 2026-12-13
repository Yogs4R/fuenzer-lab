import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pm2StartArgs } from '../src/service/pm2.js';
import { renderUnit } from '../src/service/systemd.js';

const opts = {
  nodePath: '/root/.local/share/fnm/node',
  cliPath: '/root/fuenzer-lab/dist/cli.js',
  boot: true,
  user: 'root',
  home: '/root',
};

describe('service definitions', () => {
  it('systemd unit runs the gateway with absolute paths, restarts, and holds no secrets', () => {
    const unit = renderUnit(opts, '/root/.fuenzer-lab');
    assert.match(
      unit,
      /^ExecStart=\/root\/\.local\/share\/fnm\/node \/root\/fuenzer-lab\/dist\/cli\.js gateway$/m,
    );
    assert.match(unit, /^Restart=always$/m);
    assert.match(unit, /^User=root$/m);
    assert.match(unit, /^Environment=FZ_SERVICE=systemd$/m);
    assert.match(unit, /^WantedBy=multi-user\.target$/m);
    assert.doesNotMatch(unit, /KEY|TOKEN|SECRET/);
  });

  it('pm2 starts one gateway process with the chosen Node', () => {
    const args = pm2StartArgs(opts);
    assert.deepEqual(args.slice(0, 6), [
      'start',
      opts.cliPath,
      '--name',
      'fuenzer-lab',
      '--interpreter',
      opts.nodePath,
    ]);
    assert.deepEqual(args.slice(-2), ['--', 'gateway']);
  });
});
