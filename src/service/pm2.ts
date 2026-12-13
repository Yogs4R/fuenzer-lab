import { capture, interactive, isRoot, mustRun, which } from './run.js';
import { SERVICE, type InstallOptions, type ServiceBackend, type ServiceStatus } from './types.js';

/** The pm2 CLI on PATH (installed with `npm i -g pm2`); not a dependency of this package. */
function pm2(): string {
  const p = which('pm2');
  if (!p) throw new Error('pm2 is not installed. Run `npm i -g pm2`, or use systemd.');
  return p;
}

export function pm2StartArgs(o: InstallOptions): string[] {
  return [
    'start',
    o.cliPath,
    '--name',
    SERVICE,
    '--interpreter',
    o.nodePath,
    '--max-memory-restart',
    '400M',
    '--kill-timeout',
    '15000',
    '--restart-delay',
    '3000',
    '--time',
    '--',
    'gateway',
  ];
}

interface Pm2Proc {
  name: string;
  pid: number;
  monit?: { memory?: number };
  pm2_env?: { status?: string; pm_uptime?: number };
}

export const pm2Backend: ServiceBackend = {
  name: 'pm2',

  async unavailable() {
    return which('pm2') ? null : 'pm2 is not installed (npm i -g pm2).';
  },

  async install(o) {
    const bin = pm2();
    capture(bin, ['delete', SERVICE]); // replace an older definition
    const env = { ...process.env, FZ_SERVICE: 'pm2' };
    const { spawn } = await import('node:child_process');
    await new Promise<void>((resolve, reject) => {
      const p = spawn(bin, pm2StartArgs(o), { stdio: 'inherit', env });
      p.on('error', reject);
      p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('pm2 start failed'))));
    });
    await mustRun(bin, ['save']);
    if (o.boot) {
      // `pm2 startup` writes a systemd/launchd unit that resurrects the saved list on boot.
      const args = ['startup', '-u', o.user, '--hp', o.home];
      if (isRoot()) await mustRun(bin, args);
      else await mustRun('sudo', ['env', `PATH=${process.env.PATH}`, bin, ...args]);
    }
  },

  async status(): Promise<ServiceStatus> {
    const r = capture(pm2(), ['jlist']);
    let list: Pm2Proc[];
    try {
      list = JSON.parse(r.out.slice(r.out.indexOf('[')));
    } catch {
      list = [];
    }
    const p = list.find((x) => x.name === SERVICE);
    if (!p) return { installed: false, running: false };
    const running = p.pm2_env?.status === 'online';
    return {
      installed: true,
      running,
      pid: p.pid || undefined,
      memoryMB: p.monit?.memory ? Math.round(p.monit.memory / 1e6) : undefined,
      uptimeS:
        running && p.pm2_env?.pm_uptime
          ? Math.round((Date.now() - p.pm2_env.pm_uptime) / 1000)
          : undefined,
    };
  },

  async logs({ follow, lines }) {
    await interactive(pm2(), [
      'logs',
      SERVICE,
      '--lines',
      String(lines),
      ...(follow ? [] : ['--nostream']),
    ]);
  },

  restart: () => mustRun(pm2(), ['restart', SERVICE, '--update-env']),
  stop: () => mustRun(pm2(), ['stop', SERVICE]),

  async uninstall() {
    const bin = pm2();
    await interactive(bin, ['delete', SERVICE]);
    await mustRun(bin, ['save', '--force']);
  },
};
