import * as archil from 'disk';
import type { Disk, ExecResult } from 'disk';

/** Image used for every Python exec. Packages live in `.pylib/` on the disk (bootstrap.sh). */
export const PY_IMAGE = 'python:3.13';
/** Archil answers a blocking exec after 4.5 min; stay below it and below the 5-min cap. */
const DEFAULT_EXEC_TIMEOUT_S = 240;

let configured = false;

export function configureArchil(apiKey: string | undefined, region: string): void {
  if (!apiKey) throw new Error('ARCHIL_API_KEY is not set. Run `fuenzer-lab onboard`.');
  archil.configure({ apiKey, region });
  configured = true;
}

function assertConfigured(): void {
  if (!configured) throw new Error('Archil client is not configured (call configureArchil first).');
}

export interface ExecOutcome {
  exitCode: number;
  stdout: string;
  stderr: string;
  ms: number;
}

/** Keep the head and the tail of long output: errors are usually at the end. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.floor(max * 0.3);
  const tail = max - head;
  return `${text.slice(0, head)}\n…[${text.length - max} chars truncated]…\n${text.slice(-tail)}`;
}

function isNotFound(err: unknown): boolean {
  const e = err as { statusCode?: number; code?: string; message?: string };
  return e?.statusCode === 404 || e?.code === 'NoSuchKey' || /404|NoSuchKey/.test(e?.message ?? '');
}

/** A Lab's Archil disk: file access through the S3 API and code execution in microVMs. */
export class LabDisk {
  /** Number of serverless tool calls (execs) made through this object. */
  execCount = 0;

  constructor(readonly disk: Disk) {}

  get id(): string {
    return this.disk.id;
  }

  async putFile(path: string, data: string | Uint8Array): Promise<void> {
    await this.disk.putObject(path.replace(/^\/+/, ''), data);
  }

  async getFile(path: string): Promise<Buffer | null> {
    try {
      return Buffer.from(await this.disk.getObject(path.replace(/^\/+/, '')));
    } catch (err) {
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  async getText(path: string): Promise<string | null> {
    return (await this.getFile(path))?.toString('utf8') ?? null;
  }

  async getJson<T>(path: string): Promise<T | null> {
    const text = await this.getText(path);
    if (text === null) return null;
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  async putJson(path: string, value: unknown): Promise<void> {
    await this.putFile(path, JSON.stringify(value, null, 2) + '\n');
  }

  async appendText(path: string, text: string): Promise<void> {
    const current = (await this.getText(path)) ?? '';
    await this.putFile(path, current + text);
  }

  /** Object keys under a prefix (recursive), e.g. `list('analysis/charts/')`. */
  async list(prefix: string): Promise<{ key: string; size: number }[]> {
    const res = await this.disk.listObjects(prefix.replace(/^\/+/, ''), { recursive: true });
    return res.objects.map((o) => ({ key: o.key, size: o.size }));
  }

  /**
   * Run a shell command in a fresh microVM with this disk mounted at /mnt/archil (the working
   * directory). `python: true` uses the Python image with `.pylib` on PYTHONPATH.
   */
  async exec(
    command: string,
    opts: { python?: boolean; timeoutS?: number } = {},
  ): Promise<ExecOutcome> {
    const timeoutS = Math.min(opts.timeoutS ?? DEFAULT_EXEC_TIMEOUT_S, 270);
    const cmd = opts.python ? `export PYTHONPATH=/mnt/archil/.pylib; ${command}` : command;
    const start = performance.now();
    this.execCount++;
    let timer: NodeJS.Timeout | undefined;
    try {
      const result = await Promise.race<ExecResult>([
        this.disk.exec(cmd, opts.python ? { baseImage: PY_IMAGE } : undefined),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`exec timed out after ${timeoutS}s`)),
            timeoutS * 1000,
          );
        }),
      ]);
      return {
        exitCode: result.exitCode,
        stdout: result.stdout,
        stderr: result.stderr,
        ms: Math.round(performance.now() - start),
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export async function createLabDisk(name: string): Promise<LabDisk> {
  assertConfigured();
  const { disk } = await archil.createDisk({ name });
  return new LabDisk(disk);
}

export async function getLabDisk(diskId: string): Promise<LabDisk> {
  assertConfigured();
  return new LabDisk(await archil.getDisk(diskId));
}

export async function listDiskIds(): Promise<{ id: string; name: string }[]> {
  assertConfigured();
  const disks = await archil.listDisks();
  return disks.map((d) => ({ id: d.id, name: d.name }));
}
