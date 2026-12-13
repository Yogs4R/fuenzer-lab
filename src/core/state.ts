import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

// Loaded at runtime (not a static import) so the CLI's warning filter is installed first.
const sqlite = () => process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { configDir, paths } from '../config/store.js';

export interface LabRow {
  id: string;
  title: string;
  diskId: string;
  created: string;
  scriptsVersion: number;
}

export interface Invite {
  code: string;
  label: string;
  maxUses: number;
  uses: number;
  expiresAt: string;
  created: string;
  revoked: boolean;
}

/** Accept `fzi-abc234`, `FZIABC234` or `ABC234`. */
export function normalizeInvite(input: string): string {
  return `FZI-${input
    .trim()
    .toUpperCase()
    .replace(/^FZI-?/, '')}`;
}

export interface Binding {
  platform: string;
  channelId: string;
  labId: string;
  created: string;
}

const JOIN_CODE_DAYS = 7;
// No 0/O/1/I/L to keep codes easy to read aloud.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Local gateway state in ~/.fuenzer-lab/state.db: Labs known to this gateway, channel ↔ Lab
 * bindings, and join codes. All Lab content lives on the Lab's Archil disk, not here.
 * Uses Node's built-in SQLite (no native build step); writes are synchronous.
 */
export class State {
  private db: DatabaseSync;

  constructor(path: string = paths.state()) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new (sqlite().DatabaseSync)(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS labs (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, disk_id TEXT NOT NULL UNIQUE,
        created TEXT NOT NULL, scripts_version INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS bindings (
        platform TEXT NOT NULL, channel_id TEXT NOT NULL, lab_id TEXT NOT NULL REFERENCES labs(id),
        created TEXT NOT NULL, PRIMARY KEY (platform, channel_id)
      );
      CREATE TABLE IF NOT EXISTS join_codes (
        code TEXT PRIMARY KEY, lab_id TEXT NOT NULL REFERENCES labs(id),
        expires_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS invites (
        code TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', max_uses INTEGER NOT NULL,
        uses INTEGER NOT NULL DEFAULT 0, expires_at TEXT NOT NULL, created TEXT NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS usage (
        lab_id TEXT NOT NULL, day TEXT NOT NULL, runs INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (lab_id, day)
      );
    `);
    if (path !== ':memory:') this.migrateRegistry();
  }

  /** Import Labs from the D1 labs.json registry once, then rename it. */
  private migrateRegistry(): void {
    const file = join(configDir(), 'labs.json');
    if (!existsSync(file)) return;
    const reg = JSON.parse(readFileSync(file, 'utf8')) as { labs?: LabRow[] };
    for (const l of reg.labs ?? []) {
      if (!this.getLab(l.id)) this.addLab(l);
    }
    renameSync(file, `${file}.migrated`);
  }

  close(): void {
    this.db.close();
  }

  addLab(lab: LabRow): void {
    this.db
      .prepare(
        'INSERT INTO labs (id, title, disk_id, created, scripts_version) VALUES (?, ?, ?, ?, ?)',
      )
      .run(lab.id, lab.title, lab.diskId, lab.created, lab.scriptsVersion);
  }

  private static toLab(r: Record<string, unknown> | undefined): LabRow | null {
    if (!r) return null;
    return {
      id: String(r.id),
      title: String(r.title),
      diskId: String(r.disk_id),
      created: String(r.created),
      scriptsVersion: Number(r.scripts_version),
    };
  }

  getLab(id: string): LabRow | null {
    return State.toLab(this.db.prepare('SELECT * FROM labs WHERE id = ?').get(id));
  }

  /** Lab by short id, `lab-<id>`, disk id, or case-insensitive title (CLI use only). */
  findLab(ref: string): LabRow | null {
    const id = ref.replace(/^lab-/, '');
    return State.toLab(
      this.db
        .prepare(
          'SELECT * FROM labs WHERE id = ? OR disk_id = ? OR lower(title) = lower(?) LIMIT 1',
        )
        .get(id, ref, ref),
    );
  }

  listLabs(): LabRow[] {
    return this.db
      .prepare('SELECT * FROM labs ORDER BY created')
      .all()
      .map((r) => State.toLab(r)!);
  }

  updateLab(id: string, patch: Partial<Pick<LabRow, 'title' | 'scriptsVersion'>>): void {
    if (patch.title !== undefined)
      this.db.prepare('UPDATE labs SET title = ? WHERE id = ?').run(patch.title, id);
    if (patch.scriptsVersion !== undefined) {
      this.db
        .prepare('UPDATE labs SET scripts_version = ? WHERE id = ?')
        .run(patch.scriptsVersion, id);
    }
  }

  deleteLab(id: string): void {
    this.db.prepare('DELETE FROM usage WHERE lab_id = ?').run(id);
    this.db.prepare('DELETE FROM bindings WHERE lab_id = ?').run(id);
    this.db.prepare('DELETE FROM join_codes WHERE lab_id = ?').run(id);
    this.db.prepare('DELETE FROM labs WHERE id = ?').run(id);
  }

  bind(platform: string, channelId: string, labId: string): void {
    this.db
      .prepare(
        `INSERT INTO bindings (platform, channel_id, lab_id, created) VALUES (?, ?, ?, ?)
         ON CONFLICT(platform, channel_id) DO UPDATE SET lab_id = excluded.lab_id, created = excluded.created`,
      )
      .run(platform, channelId, labId, new Date().toISOString());
  }

  unbind(platform: string, channelId: string): void {
    this.db
      .prepare('DELETE FROM bindings WHERE platform = ? AND channel_id = ?')
      .run(platform, channelId);
  }

  /** The Lab bound to a chat. This is the only way a chat message reaches a Lab. */
  labFor(platform: string, channelId: string): LabRow | null {
    return State.toLab(
      this.db
        .prepare(
          'SELECT labs.* FROM bindings JOIN labs ON labs.id = bindings.lab_id WHERE platform = ? AND channel_id = ?',
        )
        .get(platform, channelId),
    );
  }

  bindingsFor(labId: string): Binding[] {
    return this.db
      .prepare('SELECT * FROM bindings WHERE lab_id = ? ORDER BY created')
      .all(labId)
      .map((r) => ({
        platform: String(r.platform),
        channelId: String(r.channel_id),
        labId: String(r.lab_id),
        created: String(r.created),
      }));
  }

  /** New join code for a Lab (earlier codes are revoked). Format: FZ-XXXX. */
  newJoinCode(labId: string, now = new Date()): string {
    this.db.prepare('UPDATE join_codes SET revoked = 1 WHERE lab_id = ?').run(labId);
    let code: string;
    do {
      code =
        'FZ-' +
        Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    } while (this.db.prepare('SELECT 1 FROM join_codes WHERE code = ?').get(code));
    const expires = new Date(now.getTime() + JOIN_CODE_DAYS * 86_400_000).toISOString();
    this.db
      .prepare('INSERT INTO join_codes (code, lab_id, expires_at) VALUES (?, ?, ?)')
      .run(code, labId, expires);
    return code;
  }

  /** Current valid code for a Lab, or null. */
  activeJoinCode(labId: string, now = new Date()): { code: string; expiresAt: string } | null {
    const r = this.db
      .prepare(
        'SELECT code, expires_at FROM join_codes WHERE lab_id = ? AND revoked = 0 AND expires_at > ? ORDER BY expires_at DESC LIMIT 1',
      )
      .get(labId, now.toISOString());
    return r ? { code: String(r.code), expiresAt: String(r.expires_at) } : null;
  }

  /** Lab id for a valid code (case-insensitive, with or without the FZ- prefix). */
  resolveJoinCode(input: string, now = new Date()): string | null {
    const raw = input.trim().toUpperCase().replace(/^FZ-?/, '');
    const r = this.db
      .prepare('SELECT lab_id FROM join_codes WHERE code = ? AND revoked = 0 AND expires_at > ?')
      .get(`FZ-${raw}`, now.toISOString());
    return r ? String(r.lab_id) : null;
  }
  // Invites: let a group create a Lab (and an Archil disk) without an admin (see core/access.ts).

  /** New invite code, format FZI-XXXXXX. */
  createInvite(opts: { maxUses: number; days: number; label?: string }, now = new Date()): Invite {
    let code: string;
    do {
      code =
        'FZI-' +
        Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    } while (this.db.prepare('SELECT 1 FROM invites WHERE code = ?').get(code));
    const expires = new Date(now.getTime() + opts.days * 86_400_000).toISOString();
    this.db
      .prepare(
        'INSERT INTO invites (code, label, max_uses, expires_at, created) VALUES (?, ?, ?, ?, ?)',
      )
      .run(code, opts.label ?? '', opts.maxUses, expires, now.toISOString());
    return this.getInvite(code)!;
  }

  getInvite(code: string): Invite | null {
    const r = this.db.prepare('SELECT * FROM invites WHERE code = ?').get(normalizeInvite(code));
    return r ? State.toInvite(r) : null;
  }

  listInvites(): Invite[] {
    return this.db
      .prepare('SELECT * FROM invites ORDER BY created DESC')
      .all()
      .map((r) => State.toInvite(r));
  }

  revokeInvite(code: string): boolean {
    const r = this.db
      .prepare('UPDATE invites SET revoked = 1 WHERE code = ?')
      .run(normalizeInvite(code));
    return Number(r.changes) > 0;
  }

  /** Use one slot of an invite. Atomic: two groups cannot both take the last use. */
  redeemInvite(code: string, now = new Date()): boolean {
    const r = this.db
      .prepare(
        'UPDATE invites SET uses = uses + 1 WHERE code = ? AND revoked = 0 AND uses < max_uses AND expires_at > ?',
      )
      .run(normalizeInvite(code), now.toISOString());
    return Number(r.changes) > 0;
  }

  /** Give a use back (Lab creation failed after the invite was redeemed). */
  refundInvite(code: string): void {
    this.db
      .prepare('UPDATE invites SET uses = max(uses - 1, 0) WHERE code = ?')
      .run(normalizeInvite(code));
  }

  private static toInvite(r: Record<string, unknown>): Invite {
    return {
      code: String(r.code),
      label: String(r.label),
      maxUses: Number(r.max_uses),
      uses: Number(r.uses),
      expiresAt: String(r.expires_at),
      created: String(r.created),
      revoked: Number(r.revoked) === 1,
    };
  }

  // Usage: pipeline runs per Lab per day (the day is computed by the caller's time zone).

  runsOn(labId: string, day: string): number {
    const r = this.db
      .prepare('SELECT runs FROM usage WHERE lab_id = ? AND day = ?')
      .get(labId, day);
    return r ? Number(r.runs) : 0;
  }

  addRun(labId: string, day: string): number {
    this.db
      .prepare(
        `INSERT INTO usage (lab_id, day, runs) VALUES (?, ?, 1)
         ON CONFLICT(lab_id, day) DO UPDATE SET runs = runs + 1`,
      )
      .run(labId, day);
    return this.runsOn(labId, day);
  }
}

let shared: State | null = null;

export function getState(): State {
  shared ??= new State();
  return shared;
}

export function closeState(): void {
  shared?.close();
  shared = null;
}
