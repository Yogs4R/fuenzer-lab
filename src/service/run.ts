import { spawn, spawnSync } from 'node:child_process';

/** Run a command and capture its output. Never use a shell: arguments are passed as-is. */
export function capture(cmd: string, args: string[]): { code: number; out: string; err: string } {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.error) return { code: 127, out: '', err: r.error.message };
  return { code: r.status ?? 1, out: r.stdout ?? '', err: r.stderr ?? '' };
}

/** Run a command with the terminal attached (sudo prompts, `logs -f`). */
export function interactive(cmd: string, args: string[], cwd?: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: 'inherit', cwd });
    p.on('error', reject);
    p.on('exit', (code) => resolve(code ?? 1));
  });
}

export async function mustRun(cmd: string, args: string[], cwd?: string): Promise<void> {
  const code = await interactive(cmd, args, cwd);
  if (code !== 0) throw new Error(`\`${[cmd, ...args].join(' ')}\` failed (exit ${code}).`);
}

export function isRoot(): boolean {
  return process.getuid?.() === 0;
}

/** Prefix with sudo unless already root. */
export function sudo(cmd: string, args: string[]): [string, string[]] {
  return isRoot() ? [cmd, args] : ['sudo', [cmd, ...args]];
}

export function which(cmd: string): string | null {
  const r = capture('sh', ['-c', `command -v "$0"`, cmd]);
  return r.code === 0 ? r.out.trim() : null;
}
