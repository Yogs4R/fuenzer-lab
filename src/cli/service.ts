import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir, userInfo } from 'node:os';
import { dirname, resolve } from 'node:path';
import * as p from '@clack/prompts';
import type { Command } from 'commander';
import pc from 'picocolors';
import { loadConfig, paths, saveConfig } from '../config/store.js';
import type { Config } from '../config/schema.js';
import { BACKENDS, type ServiceBackend, type ServiceName } from '../service/index.js';
import { mustRun } from '../service/run.js';

/** dist/cli.js of the running CLI, resolved through npm's bin symlink. */
export function cliPath(): string {
  const path = realpathSync(resolve(process.argv[1] ?? ''));
  if (!/[/\\]dist[/\\]cli\.js$/.test(path)) {
    throw new Error('Run this from the built CLI (`npm run build`, then `node dist/cli.js …`).');
  }
  if (/[/\\]_npx[/\\]/.test(path)) {
    throw new Error(
      'This copy runs from the npx cache, which can be cleared. Install it first: npm i -g fuenzer-lab',
    );
  }
  return path;
}

/** The package folder, and whether it is a git checkout (updated with git) or an npm install. */
export function installKind(): { root: string; git: boolean } {
  const root = dirname(dirname(cliPath()));
  return { root, git: existsSync(resolve(root, '.git')) };
}

async function saveService(name: ServiceName | null): Promise<void> {
  const raw: Record<string, unknown> = existsSync(paths.config())
    ? JSON.parse(await readFile(paths.config(), 'utf8'))
    : {};
  raw.service = name;
  await saveConfig(raw as Config);
}

async function current(): Promise<ServiceBackend | null> {
  const name = (await loadConfig()).service;
  return name ? BACKENDS[name] : null;
}

async function requireService(): Promise<ServiceBackend> {
  const b = await current();
  if (!b) throw new Error('No service installed. Run `fuenzer-lab service install`.');
  return b;
}

function fmtUptime(s?: number): string {
  if (s === undefined) return '-';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}

/** Install (or switch to) a backend and start the gateway in the background. */
export async function installService(name: ServiceName, boot = true): Promise<void> {
  const backend = BACKENDS[name];
  const why = await backend.unavailable();
  if (why) throw new Error(why);
  const previous = await current();
  if (previous && previous.name !== name) {
    console.log(`Removing the ${previous.name} service first…`);
    await previous.uninstall().catch(() => undefined);
  }
  const user = userInfo().username;
  await backend.install({
    nodePath: process.execPath,
    cliPath: cliPath(),
    boot,
    user,
    home: homedir(),
  });
  await saveService(name);
  await new Promise((r) => setTimeout(r, 2500));
  const st = await backend.status();
  console.log(
    st.running
      ? `${pc.green('✔')} Fuenzer Lab gateway is running as a ${name} service${boot ? ' and starts on boot' : ''}.`
      : `${pc.yellow('!')} The ${name} service was installed but is not running yet. Check \`fuenzer-lab logs\`.`,
  );
  console.log('Manage it with: fuenzer-lab status | logs | restart | stop | update');
}

/** Pick a backend for this machine: systemd if it works, else pm2, else none. */
export async function availableBackends(): Promise<ServiceName[]> {
  const out: ServiceName[] = [];
  for (const name of ['systemd', 'pm2'] as const) {
    if (!(await BACKENDS[name].unavailable())) out.push(name);
  }
  return out;
}

function pkgVersion(root: string): string {
  try {
    return JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version;
  } catch {
    return '?';
  }
}

export function registerService(program: Command): void {
  const service = program
    .command('service')
    .description('Run the gateway in the background (systemd or pm2)');

  service
    .command('install')
    .description('Install and start the background service')
    .option('--systemd', 'use systemd (Linux)')
    .option('--pm2', 'use pm2 (npm i -g pm2)')
    .option('--no-boot', 'do not start on boot')
    .action(async (o: { systemd?: boolean; pm2?: boolean; boot: boolean }) => {
      let name: ServiceName | undefined = o.systemd ? 'systemd' : o.pm2 ? 'pm2' : undefined;
      if (!name) {
        const options = await availableBackends();
        if (!options.length) {
          throw new Error('Neither systemd nor pm2 is available. Install pm2: npm i -g pm2');
        }
        const picked = await p.select({
          message: 'Run Fuenzer Lab as',
          options: options.map((n) => ({
            value: n,
            label:
              n === 'systemd' ? 'systemd (built into Linux, lightest)' : 'pm2 (process manager)',
          })),
        });
        if (p.isCancel(picked)) return;
        name = picked;
      }
      await installService(name, o.boot);
    });

  service
    .command('uninstall')
    .description('Stop and remove the service (config and Labs are kept)')
    .action(async () => {
      const b = await requireService();
      await b.uninstall();
      await saveService(null);
      console.log(`${pc.green('✔')} ${b.name} service removed.`);
    });

  program
    .command('status')
    .description('Service state, PID, memory, uptime')
    .action(async () => {
      const config = await loadConfig();
      const b = await current();
      const channels = Object.entries(config.channels)
        .filter(([, on]) => on)
        .map(([k]) => k);
      const { root, git } = installKind();
      console.log(
        `Version: ${pkgVersion(root)} (${git ? `git checkout at ${root}` : 'npm install'})`,
      );
      console.log(`Channels: ${channels.join(', ') || 'none'}`);
      if (!b) {
        console.log(
          'Service: none (run `fuenzer-lab service install`, or `fuenzer-lab gateway` in the foreground)',
        );
        return;
      }
      const st = await b.status();
      const state = st.running
        ? pc.green('running')
        : st.installed
          ? pc.red('stopped')
          : pc.red('not installed');
      console.log(
        `Service: ${b.name} · ${state}${st.running && st.pid ? ` · PID ${st.pid}` : ''}${st.memoryMB ? ` · ${st.memoryMB} MB` : ''} · up ${fmtUptime(st.uptimeS)}`,
      );
    });

  program
    .command('logs')
    .description('Show gateway logs')
    .option('-f, --follow', 'keep streaming')
    .option('-n, --lines <n>', 'how many lines', '100')
    .action(async (o: { follow?: boolean; lines: string }) => {
      await (await requireService()).logs({ follow: !!o.follow, lines: Number(o.lines) || 100 });
    });

  program
    .command('restart')
    .description('Restart the background gateway (after changing config or keys)')
    .action(async () => {
      await (await requireService()).restart();
      console.log(`${pc.green('✔')} restarted`);
    });

  program
    .command('stop')
    .description('Stop the background gateway (it starts again on boot unless uninstalled)')
    .action(async () => {
      await (await requireService()).stop();
      console.log(`${pc.green('✔')} stopped`);
    });

  program
    .command('update')
    .description('Update Fuenzer Lab (git checkout: pull + build; npm: latest) and restart')
    .option('--no-restart', 'do not restart the service')
    .action(async (o: { restart: boolean }) => {
      const { root, git } = installKind();
      const before = pkgVersion(root);
      if (git) {
        console.log(`Updating the git checkout at ${root}…`);
        await mustRun('git', ['pull', '--ff-only'], root);
        await mustRun('npm', ['ci', '--no-audit', '--no-fund'], root);
        await mustRun('npm', ['run', 'build'], root);
      } else {
        await mustRun('npm', ['install', '-g', 'fuenzer-lab@latest']);
      }
      console.log(`${pc.green('✔')} ${before} → ${pkgVersion(root)}`);
      const b = await current();
      if (b && o.restart) {
        await b.restart();
        console.log(`${pc.green('✔')} ${b.name} service restarted`);
      } else if (!b) {
        console.log('No service installed: restart `fuenzer-lab gateway` yourself.');
      }
    });
}
