import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getLabDisk, createLabDisk, type LabDisk } from './archil.js';
import type { Progress } from './progress.js';
import { getState, type LabRow } from './state.js';

/** Bump when python/ scripts change so existing Labs get the new copies. */
const SCRIPTS_VERSION = 1;

export type LabInfo = LabRow;

export interface Lab {
  info: LabInfo;
  disk: LabDisk;
}

export async function listLabs(): Promise<LabInfo[]> {
  return getState().listLabs();
}

/** Find the python/ folder both from src/ (tsx) and from dist/ (published bundle). */
function pythonDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const candidate of [resolve(here, '../python'), resolve(here, '../../python')]) {
    if (existsSync(join(candidate, 'bootstrap.sh'))) return candidate;
  }
  throw new Error('python/ scripts not found next to the CLI');
}

/** Upload helper scripts to .fuenzer/ and run bootstrap.sh (folders + Python packages). */
async function bootstrap(disk: LabDisk, progress?: Progress): Promise<void> {
  const dir = pythonDir();
  for (const name of ['bootstrap.sh', 'profile_data.py', 'render_docx.py']) {
    await disk.putFile(`.fuenzer/${name}`, await readFile(join(dir, name)));
  }
  progress?.report('system', 'Preparing the Lab disk (first time takes ~20 s)…');
  const r = await disk.exec('bash .fuenzer/bootstrap.sh', { python: true, timeoutS: 240 });
  if (r.exitCode !== 0 || !r.stdout.includes('bootstrap-ok')) {
    throw new Error(`Lab bootstrap failed (exit ${r.exitCode}): ${r.stderr.slice(-500)}`);
  }
}

function shortId(): string {
  return randomBytes(4).toString('hex').slice(0, 6);
}

export async function createLab(title: string, progress?: Progress): Promise<Lab> {
  const id = shortId();
  progress?.report('system', `Creating Lab "${title}" (Archil disk lab-${id})…`);
  const disk = await createLabDisk(`lab-${id}`);
  const info: LabInfo = {
    id,
    title,
    diskId: disk.id,
    created: new Date().toISOString(),
    scriptsVersion: SCRIPTS_VERSION,
  };
  await bootstrap(disk, progress);
  await disk.putJson('lab.json', { ...info, members: [], channels: [] });
  getState().addLab(info);
  return { info, disk };
}

async function open(info: LabInfo, progress?: Progress): Promise<Lab> {
  const disk = await getLabDisk(info.diskId);
  if (info.scriptsVersion !== SCRIPTS_VERSION) {
    await bootstrap(disk, progress);
    info.scriptsVersion = SCRIPTS_VERSION;
    getState().updateLab(info.id, { scriptsVersion: SCRIPTS_VERSION });
  }
  return { info, disk };
}

/** Open a Lab by its id (chat path: the id comes from a channel binding). */
export async function openLabById(id: string, progress?: Progress): Promise<Lab> {
  const info = getState().getLab(id);
  if (!info) throw new Error(`Lab ${id} not found`);
  return open(info, progress);
}

/** Open a Lab by its short id, disk id, or (case-insensitive) title. CLI use only. */
export async function openLab(ref: string, progress?: Progress): Promise<Lab> {
  const info = getState().findLab(ref);
  if (!info) throw new Error(`No Lab named "${ref}". See \`fuenzer-lab labs list\`.`);
  return open(info, progress);
}

/**
 * Open a Lab only to read or delete it: no bootstrap, so no exec call (CLI `labs pull`/`delete`).
 */
export async function openLabForRead(ref: string): Promise<Lab> {
  const info = getState().findLab(ref);
  if (!info) throw new Error(`No Lab named "${ref}". See \`fuenzer-lab labs list\`.`);
  return { info, disk: await getLabDisk(info.diskId) };
}

/**
 * Delete a Lab's Archil disk and forget it locally (bindings, join codes, usage). A disk that is
 * already gone (deleted in the Archil console) is not an error.
 * @returns false when the disk no longer existed.
 */
export async function deleteLab(info: LabInfo): Promise<boolean> {
  let existed = true;
  try {
    const disk = await getLabDisk(info.diskId);
    await disk.disk.delete();
  } catch (err) {
    if (!/404|not ?found/i.test(String((err as Error)?.message ?? err))) throw err;
    existed = false;
  }
  getState().deleteLab(info.id);
  return existed;
}

/** Record a linked chat in lab.json (human-readable; the binding itself lives in state.db). */
export async function recordChannel(
  lab: Lab,
  platform: string,
  channelId: string,
  by: string,
): Promise<void> {
  const meta = (await lab.disk.getJson<Record<string, unknown>>('lab.json')) ?? {};
  const channels = (meta.channels as { platform: string; channelId: string }[] | undefined) ?? [];
  if (!channels.some((c) => c.platform === platform && c.channelId === channelId)) {
    channels.push({
      platform,
      channelId,
      linkedBy: by,
      linkedAt: new Date().toISOString(),
    } as never);
  }
  await lab.disk.putJson('lab.json', { ...meta, channels });
}

export const UPLOAD_EXTENSIONS = [
  '.csv',
  '.tsv',
  '.xlsx',
  '.xls',
  '.pdf',
  '.docx',
  '.txt',
  '.md',
  '.json',
];
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Keep only safe characters; no folders, no leading dots (no path traversal). */
export function sanitizeFilename(name: string): string {
  const ext = extname(name).toLowerCase();
  const stem = basename(name, extname(name))
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^[._]+/, '')
    .slice(0, 80);
  return `${stem || 'file'}${ext}`;
}

/** Save an uploaded file to inputs/ on the Lab disk. Returns the disk path. */
export async function saveUpload(lab: Lab, name: string, data: Buffer): Promise<string> {
  const ext = extname(name).toLowerCase();
  if (!UPLOAD_EXTENSIONS.includes(ext)) {
    throw new Error(
      `File type ${ext || '(none)'} is not supported. Allowed: ${UPLOAD_EXTENSIONS.join(', ')}`,
    );
  }
  if (data.byteLength > MAX_UPLOAD_BYTES) throw new Error(`${name} is larger than 20 MB.`);
  const path = `inputs/${sanitizeFilename(name)}`;
  await lab.disk.putFile(path, data);
  return path;
}

/** Rename a Lab (registry and lab.json), e.g. to the report title after the first run. */
export async function renameLab(lab: Lab, title: string): Promise<void> {
  getState().updateLab(lab.info.id, { title });
  lab.info.title = title;
  const meta = (await lab.disk.getJson<Record<string, unknown>>('lab.json')) ?? {};
  await lab.disk.putJson('lab.json', { ...meta, title });
}
