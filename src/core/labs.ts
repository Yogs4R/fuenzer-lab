import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configDir } from '../config/store.js';
import { createLabDisk, getLabDisk, type LabDisk } from './archil.js';
import type { Progress } from './progress.js';

/** Bump when python/ scripts change so existing Labs get the new copies. */
const SCRIPTS_VERSION = 1;

export interface LabInfo {
  id: string;
  title: string;
  diskId: string;
  created: string;
  scriptsVersion: number;
}

export interface Lab {
  info: LabInfo;
  disk: LabDisk;
}

// Local registry of Labs known to this gateway. D2 moves this into state.db together with
// channel bindings and join codes (docs/ARCHITECTURE.md §5.1).
interface Registry {
  labs: LabInfo[];
}

const registryPath = () => join(configDir(), 'labs.json');

async function readRegistry(): Promise<Registry> {
  if (!existsSync(registryPath())) return { labs: [] };
  return JSON.parse(await readFile(registryPath(), 'utf8')) as Registry;
}

async function writeRegistry(reg: Registry): Promise<void> {
  await mkdir(configDir(), { recursive: true, mode: 0o700 });
  await writeFile(registryPath(), JSON.stringify(reg, null, 2) + '\n');
}

export async function listLabs(): Promise<LabInfo[]> {
  return (await readRegistry()).labs;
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
  const reg = await readRegistry();
  reg.labs.push(info);
  await writeRegistry(reg);
  return { info, disk };
}

/** Open a Lab by its short id, disk id, or (case-insensitive) title. */
export async function openLab(ref: string, progress?: Progress): Promise<Lab> {
  const reg = await readRegistry();
  const needle = ref.toLowerCase();
  const info = reg.labs.find(
    (l) =>
      l.id === ref || l.diskId === ref || `lab-${l.id}` === ref || l.title.toLowerCase() === needle,
  );
  if (!info) throw new Error(`No Lab named "${ref}". See \`fuenzer-lab labs list\`.`);
  const disk = await getLabDisk(info.diskId);
  if (info.scriptsVersion !== SCRIPTS_VERSION) {
    await bootstrap(disk, progress);
    info.scriptsVersion = SCRIPTS_VERSION;
    await writeRegistry(reg);
  }
  return { info, disk };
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
  const reg = await readRegistry();
  const entry = reg.labs.find((l) => l.id === lab.info.id);
  if (entry) entry.title = title;
  await writeRegistry(reg);
  lab.info.title = title;
  const meta = (await lab.disk.getJson<Record<string, unknown>>('lab.json')) ?? {};
  await lab.disk.putJson('lab.json', { ...meta, title });
}
