import { configDir } from '../config/store.js';
import { capture, interactive, mustRun, sudo, which } from './run.js';
import { SERVICE, type InstallOptions, type ServiceBackend, type ServiceStatus } from './types.js';

const UNIT_PATH = `/etc/systemd/system/${SERVICE}.service`;

/** The unit file. Secrets are not in it: the gateway reads ~/.fuenzer-lab/.env itself. */
export function renderUnit(o: InstallOptions, workDir = configDir()): string {
  return `[Unit]
Description=Fuenzer Lab gateway (Telegram, Discord, Slack)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${o.user}
Environment=HOME=${o.home}
Environment=NODE_ENV=production
Environment=FZ_SERVICE=systemd
${process.env.FZ_HOME ? `Environment=FZ_HOME=${process.env.FZ_HOME}\n` : ''}WorkingDirectory=${workDir}
ExecStart=${o.nodePath} ${o.cliPath} gateway
Restart=always
RestartSec=3
TimeoutStopSec=15
MemoryMax=400M

[Install]
WantedBy=multi-user.target
`;
}

async function writeUnit(text: string): Promise<void> {
  const [cmd, args] = sudo('tee', [UNIT_PATH]);
  const { spawn } = await import('node:child_process');
  await new Promise<void>((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'inherit'] });
    p.on('error', reject);
    p.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`writing ${UNIT_PATH} failed`)),
    );
    p.stdin.end(text);
  });
}

const ctl = (...args: string[]) => mustRun(...sudo('systemctl', args));

export const systemd: ServiceBackend = {
  name: 'systemd',

  async unavailable() {
    if (process.platform !== 'linux') return 'systemd is Linux-only; use pm2.';
    if (!which('systemctl')) return 'systemctl not found; use pm2.';
    const r = capture('systemctl', ['is-system-running']);
    if (
      /offline|unknown/.test(r.out) ||
      /not been booted with systemd|Failed to connect/i.test(r.err)
    ) {
      return 'systemd is not running on this machine (containers often lack it); use pm2.';
    }
    return null;
  },

  async install(o) {
    await writeUnit(renderUnit(o));
    await ctl('daemon-reload');
    if (o.boot) await ctl('enable', SERVICE);
    await ctl('restart', SERVICE);
  },

  async status(): Promise<ServiceStatus> {
    const r = capture('systemctl', [
      'show',
      SERVICE,
      '--property=LoadState,ActiveState,MainPID,MemoryCurrent,ActiveEnterTimestamp',
    ]);
    const kv = Object.fromEntries(
      r.out
        .trim()
        .split('\n')
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    );
    const installed = kv.LoadState === 'loaded';
    const running = kv.ActiveState === 'active';
    const mem = Number(kv.MemoryCurrent);
    const since = Date.parse(kv.ActiveEnterTimestamp ?? '');
    return {
      installed,
      running,
      pid: Number(kv.MainPID) || undefined,
      memoryMB:
        Number.isFinite(mem) && mem > 0 && mem < 2 ** 50 ? Math.round(mem / 1e6) : undefined,
      uptimeS:
        running && Number.isFinite(since) ? Math.round((Date.now() - since) / 1000) : undefined,
    };
  },

  async logs({ follow, lines }) {
    await interactive('journalctl', [
      '-u',
      SERVICE,
      '-n',
      String(lines),
      '--no-pager',
      ...(follow ? ['-f'] : []),
    ]);
  },

  restart: () => ctl('restart', SERVICE),
  stop: () => ctl('stop', SERVICE),

  async uninstall() {
    await interactive(...sudo('systemctl', ['disable', '--now', SERVICE]));
    await mustRun(...sudo('rm', ['-f', UNIT_PATH]));
    await ctl('daemon-reload');
  },
};
