import { basename } from 'node:path';
import type { IncomingMessage, MessageHandle, Responder } from '../channels/types.js';
import type { Reference } from '../tools/crossref.js';
import type { Lab } from './labs.js';
import type { PipelineRequest, PipelineResult } from './pipeline.js';
import {
  AGENT_ICON,
  AGENT_LABEL,
  Progress,
  type AgentName,
  type ProgressEvent,
} from './progress.js';
import type { Access } from './access.js';
import { classifyError, errorRef, friendlyError } from './errors.js';
import type { State } from './state.js';

type Lang = 'id' | 'en';

export interface RouterDeps {
  state: State;
  language: Lang;
  createLab(title: string, progress: Progress): Promise<Lab>;
  openLab(id: string, progress: Progress): Promise<Lab>;
  run(lab: Lab, req: PipelineRequest, progress: Progress): Promise<PipelineResult>;
  saveUpload(lab: Lab, name: string, data: Buffer): Promise<string>;
  recordChannel?(lab: Lab, platform: string, channelId: string, by: string): Promise<void>;
  /** Minimum ms between progress edits (platform adapters may throttle further). */
  editIntervalMs?: number;
  /** Access rules; without it every chat may create Labs and run without limits (tests, dev). */
  access?: Access;
  /** Model presets the operator allows for `/lab model` (config.json llm.presets). */
  presets?: { name: string; label: string }[];
}

/** A Lab id + invite code at the end of `/lab new "Title" FZI-XXXXXX`. */
const INVITE_RE = /\s+(FZI-?[23456789A-HJKMNP-Z]{6})\s*$/i;

const T = {
  id: {
    help: [
      'Fuenzer Lab: tim riset AI untuk kelompokmu.',
      '',
      '/lab new "Judul" — buat Lab baru (disk Archil) untuk chat ini',
      '/lab join FZ-XXXX — sambungkan chat ini ke Lab yang sudah ada',
      '/lab status — ringkasan Lab dan kode gabung',
      '/lab code reset — buat kode gabung baru (admin)',
      '/lab model — lihat/ganti model AI Lab ini',
      '/whoami — ID kamu (untuk admin)',
      '/ask <pertanyaan> — atau mention/balas bot',
      '/report — laporan terbaru (DOCX)',
      '/refs — referensi terverifikasi DOI',
      '/files — file di Lab',
      '',
      'Unggah CSV/XLSX ke chat untuk dianalisis.',
    ].join('\n'),
    needLab:
      'Chat ini belum terhubung ke Lab. Ketik /lab new "Judul" FZI-XXXXXX (kode undangan dari dosen/admin) atau /lab join FZ-XXXX.',
    newUsage: 'Format: /lab new "Judul penelitian" FZI-XXXXXX',
    needInvite:
      'Instance Fuenzer Lab ini privat. Membuat Lab butuh kode undangan dari dosen/admin: /lab new "Judul" FZI-XXXXXX',
    badInvite:
      'Kode undangan tidak valid, sudah habis, atau kedaluwarsa. Minta kode baru ke dosen/admin.',
    maxLabs: 'Batas jumlah Lab di instance ini sudah tercapai. Hubungi admin.',
    runLimit: (n: number) =>
      `Batas ${n} permintaan per hari untuk Lab ini sudah tercapai. Coba lagi besok (reset pukul 00.00).`,
    privateNotice: (min: number) =>
      `👋 Halo! Instance Fuenzer Lab ini privat. Dalam ${min} menit, ketik /lab new "Judul" FZI-XXXXXX (kode undangan) atau /lab join FZ-XXXX. Kalau tidak, bot akan keluar dari grup ini.`,
    bye: 'Tidak ada Lab yang dibuat atau disambungkan, jadi bot keluar dari chat ini. Minta kode undangan ke dosen/admin, lalu tambahkan bot lagi.',
    whoami: (id: string) =>
      `ID kamu: ${id}\nAdmin menambahkannya dengan: fuenzer-lab access admin add ${id}`,
    adminOnly: 'Perintah ini hanya untuk admin.',
    inviteUsage: 'Format: /lab invite [jumlah-pakai=10] [hari=14] [label]',
    inviteCreated: (c: string, uses: number, days: number) =>
      `🎟️ Kode undangan: ${c}\nBisa dipakai ${uses}× dalam ${days} hari. Bagikan ke kelompok: /lab new "Judul" ${c}`,
    runsLeft: 'Sisa permintaan hari ini',
    joinUsage: 'Format: /lab join FZ-XXXX',
    creating: (t: string) => `⚙️ Membuat Lab "${t}"… (±30 detik)`,
    created: (t: string, c: string) =>
      `✅ Lab "${t}" siap.\nKode gabung: ${c} (berlaku 7 hari)\nGunakan /lab join ${c} di platform lain untuk melanjutkan Lab yang sama.\n\nUnggah data (CSV/XLSX) lalu tanyakan sesuatu, mis.: /ask cari 10 referensi sejak 2019 dan analisis datanya.`,
    badCode: 'Kode tidak valid atau sudah kedaluwarsa.',
    joined: (t: string) =>
      `🔗 Chat ini sekarang terhubung ke Lab "${t}". Semua memori dan file Lab bisa dipakai di sini.`,
    left: 'Chat ini tidak lagi terhubung ke Lab.',
    saved: (f: string[]) => `📥 Disimpan ke Lab: ${f.join(', ')}`,
    uploadFail: (n: string, e: string) => `⚠️ ${n}: ${e}`,
    busy: 'Lab ini sedang mengerjakan permintaan lain. Coba lagi setelah selesai.',
    working: '⏳ Tim riset mulai bekerja…',
    failed: (e: string) => `❌ Gagal: ${e}`,
    noReport: 'Belum ada laporan. Minta dulu, mis.: /ask tulis laporan.',
    noRefs: 'Belum ada referensi terverifikasi.',
    emptyAsk: 'Tulis pertanyaannya, mis.: /ask cari 10 referensi tentang media sosial dan IPK.',
    currentCode: (c: string) =>
      `Kode gabung Lab ini: ${c}. Admin dapat membuat kode baru dengan /lab code reset.`,
    newCode: (c: string) =>
      `Kode gabung baru: ${c} (berlaku 7 hari). Kode lama tidak berlaku lagi.`,
    noPresets: 'Admin belum menyediakan pilihan model. Lab ini memakai model bawaan.',
    modelList: (cur: string, list: string) =>
      `🤖 Model Lab ini: ${cur}\n\nPilihan:\n${list}\n\nGanti dengan /lab model <nama>, atau /lab model default.`,
    defaultModel: 'bawaan',
    badPreset: (n: string) => `Pilihan model "${n}" tidak ada. Lihat daftarnya dengan /lab model.`,
    modelSet: (n: string) =>
      `✅ Model Lab ini sekarang: ${n}. Berlaku untuk semua platform yang terhubung.`,
    modelLabel: 'Model AI',
  },
  en: {
    help: [
      "Fuenzer Lab: your group's AI research team.",
      '',
      '/lab new "Title" — create a Lab (an Archil disk) for this chat',
      '/lab join FZ-XXXX — link this chat to an existing Lab',
      '/lab status — Lab summary and join code',
      '/lab code reset — new join code (admins)',
      '/lab model — show or change the AI model of this Lab',
      '/whoami — your user id (for admins)',
      '/ask <question> — or mention / reply to the bot',
      '/report — latest report (DOCX)',
      '/refs — DOI-verified references',
      '/files — files in the Lab',
      '',
      'Upload a CSV/XLSX to the chat to analyze it.',
    ].join('\n'),
    needLab:
      'This chat is not linked to a Lab yet. Use /lab new "Title" FZI-XXXXXX (invite code from your lecturer/admin) or /lab join FZ-XXXX.',
    newUsage: 'Usage: /lab new "Research title" FZI-XXXXXX',
    needInvite:
      'This Fuenzer Lab instance is private. Creating a Lab needs an invite code from your lecturer/admin: /lab new "Title" FZI-XXXXXX',
    badInvite:
      'The invite code is invalid, used up, or expired. Ask your lecturer/admin for a new one.',
    maxLabs: 'This instance has reached its Lab limit. Contact the admin.',
    runLimit: (n: number) =>
      `This Lab has used its ${n} requests for today. Try again tomorrow (resets at midnight).`,
    privateNotice: (min: number) =>
      `👋 Hi! This Fuenzer Lab instance is private. Within ${min} minutes, send /lab new "Title" FZI-XXXXXX (invite code) or /lab join FZ-XXXX, or the bot will leave this group.`,
    bye: 'No Lab was created or linked, so the bot is leaving this chat. Ask your lecturer/admin for an invite code, then add the bot again.',
    whoami: (id: string) =>
      `Your id: ${id}\nAn admin adds it with: fuenzer-lab access admin add ${id}`,
    adminOnly: 'This command is for admins only.',
    inviteUsage: 'Usage: /lab invite [uses=10] [days=14] [label]',
    inviteCreated: (c: string, uses: number, days: number) =>
      `🎟️ Invite code: ${c}\nValid for ${uses} Labs within ${days} days. Share with groups: /lab new "Title" ${c}`,
    runsLeft: 'Requests left today',
    joinUsage: 'Usage: /lab join FZ-XXXX',
    creating: (t: string) => `⚙️ Creating Lab "${t}"… (~30 s)`,
    created: (t: string, c: string) =>
      `✅ Lab "${t}" is ready.\nJoin code: ${c} (valid 7 days)\nUse /lab join ${c} on another platform to continue the same Lab.\n\nUpload data (CSV/XLSX), then ask something, e.g. /ask find 10 references since 2019 and analyze the data.`,
    badCode: 'Invalid or expired code.',
    joined: (t: string) =>
      `🔗 This chat is now linked to Lab "${t}". All Lab memory and files are available here.`,
    left: 'This chat is no longer linked to a Lab.',
    saved: (f: string[]) => `📥 Saved to the Lab: ${f.join(', ')}`,
    uploadFail: (n: string, e: string) => `⚠️ ${n}: ${e}`,
    busy: 'This Lab is busy with another request. Try again when it is done.',
    working: '⏳ The research team is starting…',
    failed: (e: string) => `❌ Failed: ${e}`,
    noReport: 'No report yet. Ask for one first, e.g. /ask write the report.',
    noRefs: 'No verified references yet.',
    emptyAsk: 'Add your question, e.g. /ask find 10 references about social media and GPA.',
    currentCode: (c: string) =>
      `This Lab's join code: ${c}. Admins can make a new one with /lab code reset.`,
    newCode: (c: string) => `New join code: ${c} (valid 7 days). The old code no longer works.`,
    noPresets: 'The admin has not set up model choices. This Lab uses the default models.',
    modelList: (cur: string, list: string) =>
      `🤖 This Lab's model: ${cur}\n\nChoices:\n${list}\n\nChange it with /lab model <name>, or /lab model default.`,
    defaultModel: 'default',
    badPreset: (n: string) => `There is no model choice "${n}". See the list with /lab model.`,
    modelSet: (n: string) => `✅ This Lab now uses: ${n}. It applies on every linked platform.`,
    modelLabel: 'AI model',
  },
} as const;

function unquote(s: string): string {
  return s
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();
}

/** Live progress message: one line per agent, edited at most every `interval` ms. */
class ProgressMessage {
  private lines = new Map<AgentName, string>();
  private handle: MessageHandle | null = null;
  private last = 0;
  private timer: NodeJS.Timeout | null = null;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private respond: Responder,
    private header: string,
    private interval: number,
  ) {}

  async open(): Promise<void> {
    this.handle = await this.respond.reply(this.header);
  }

  private render(): string {
    const body = [...this.lines.entries()].map(
      ([a, t]) => `${AGENT_ICON[a]} ${AGENT_LABEL[a]}: ${t}`,
    );
    return [this.header, ...body].join('\n');
  }

  update(e: ProgressEvent): void {
    this.lines.set(e.agent, e.text);
    const wait = this.interval - (Date.now() - this.last);
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), Math.max(0, wait));
  }

  private flush(): void {
    this.timer = null;
    this.last = Date.now();
    const text = this.render();
    const h = this.handle;
    if (!h) return;
    this.chain = this.chain.then(() => this.respond.edit(h, text).catch(() => undefined));
  }

  async finish(header: string): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.header = header;
    await this.chain;
    if (this.handle) await this.respond.edit(this.handle, this.render()).catch(() => undefined);
  }
}

/** Turns chat messages into Lab operations. Platform-agnostic; adapters do the I/O. */
export class Router {
  private busy = new Set<string>();
  private inflight = new Set<Promise<void>>();
  /** Chats that added the bot and must create/join a Lab before the timer fires. */
  private pending = new Map<string, NodeJS.Timeout>();
  /** Failed invite attempts per unbound chat. */
  private badInvites = new Map<string, number>();

  constructor(private deps: RouterDeps) {}

  private get t() {
    return T[this.deps.language];
  }

  /** Resolves when running requests finish (or after `ms`). Used on shutdown. */
  async drain(ms: number): Promise<void> {
    for (const t of this.pending.values()) clearTimeout(t);
    this.pending.clear();
    await Promise.race([
      Promise.allSettled([...this.inflight]),
      new Promise((r) => setTimeout(r, ms)),
    ]);
  }

  async handle(m: IncomingMessage): Promise<void> {
    const task = this.dispatch(m).catch(async (err) => {
      await m.respond.reply(this.t.failed(this.explain(err, m))).catch(() => undefined);
    });
    this.inflight.add(task);
    try {
      await task;
    } finally {
      this.inflight.delete(task);
    }
  }

  private async dispatch(m: IncomingMessage): Promise<void> {
    const name = m.command?.name;
    const args = m.command?.args.trim() ?? '';
    const r = m.respond;

    if (m.event === 'added') return this.onAdded(m);
    if (name === 'whoami') {
      await r.reply(this.t.whoami(`${m.platform}:${m.userId}`));
      return;
    }
    if (name === 'help' || (name === 'lab' && (!args || /^help\b/i.test(args)))) {
      await r.reply(this.t.help);
      return;
    }
    if (name === 'lab') {
      await this.labCommand(m, args);
      return;
    }

    const row = this.deps.state.labFor(m.platform, m.channelId);
    const asking = name === 'ask' || (!name && m.addressedToBot && m.text.trim().length > 0);

    if (m.files.length) {
      if (!row) {
        await r.reply(this.t.needLab);
        return;
      }
      await this.saveFiles(m, row.id);
      if (!asking) return;
    }

    if (!name && !asking) return; // ordinary group chatter
    if (!row) {
      await r.reply(this.t.needLab);
      return;
    }
    if (name === 'report') return this.sendReport(m, row.id);
    if (name === 'refs') return this.sendRefs(m, row.id);
    if (name === 'files') return this.sendFiles(m, row.id);
    if (asking) {
      const text = name === 'ask' ? args : m.text.trim();
      if (!text) {
        await r.reply(this.t.emptyAsk);
        return;
      }
      await this.ask(m, row.id, text);
    }
  }

  private async labCommand(m: IncomingMessage, args: string): Promise<void> {
    const r = m.respond;
    const [sub = '', ...rest] = args.split(/\s+/);
    const tail = args.slice(sub.length).trim();
    const state = this.deps.state;

    switch (sub.toLowerCase()) {
      case 'new': {
        const invite = INVITE_RE.exec(tail)?.[1] ?? null;
        const title = unquote(invite ? tail.replace(INVITE_RE, '') : tail);
        if (!title) {
          await r.reply(this.t.newUsage);
          return;
        }
        const decision = this.deps.access?.canCreate(m.platform, m.userId, invite) ?? {
          ok: true as const,
          invite: null,
        };
        if (!decision.ok) {
          await r.reply(this.t[decision.reason]);
          if (decision.reason === 'badInvite') await this.countBadInvite(m);
          return;
        }
        const msg = await r.reply(this.t.creating(title));
        let lab: Lab;
        try {
          lab = await this.deps.createLab(title, new Progress());
        } catch (err) {
          this.deps.access?.refund(decision.invite);
          throw err;
        }
        this.settled(m);
        state.bind(m.platform, m.channelId, lab.info.id);
        await this.deps.recordChannel?.(lab, m.platform, m.channelId, m.userName);
        const code = state.newJoinCode(lab.info.id);
        await r.edit(msg, this.t.created(title, code));
        return;
      }
      case 'join': {
        const code = rest[0];
        if (!code) {
          await r.reply(this.t.joinUsage);
          return;
        }
        const labId = state.resolveJoinCode(code);
        const row = labId ? state.getLab(labId) : null;
        if (!row) {
          await r.reply(this.t.badCode);
          return;
        }
        this.settled(m);
        state.bind(m.platform, m.channelId, row.id);
        if (this.deps.recordChannel) {
          const lab = await this.deps.openLab(row.id, new Progress());
          await this.deps.recordChannel(lab, m.platform, m.channelId, m.userName);
        }
        await r.reply(this.t.joined(row.title));
        return;
      }
      case 'leave': {
        state.unbind(m.platform, m.channelId);
        await r.reply(this.t.left);
        return;
      }
      case 'code': {
        const row = state.labFor(m.platform, m.channelId);
        if (!row) {
          await r.reply(this.t.needLab);
          return;
        }
        const current = state.activeJoinCode(row.id);
        if (rest[0]?.toLowerCase() !== 'reset' && current) {
          await r.reply(this.t.currentCode(current.code));
          return;
        }
        if (!this.mayManage(m)) {
          await r.reply(this.t.adminOnly);
          return;
        }
        await r.reply(this.t.newCode(state.newJoinCode(row.id)));
        return;
      }
      case 'invite': {
        if (!this.deps.access?.isAdmin(m.platform, m.userId)) {
          await r.reply(this.t.adminOnly);
          return;
        }
        const [usesArg, daysArg, ...label] = rest;
        const uses = usesArg ? Number(usesArg) : 10;
        const days = daysArg ? Number(daysArg) : 14;
        if (!Number.isInteger(uses) || uses < 1 || !Number.isFinite(days) || days <= 0) {
          await r.reply(this.t.inviteUsage);
          return;
        }
        const inv = state.createInvite({ maxUses: uses, days, label: label.join(' ') });
        await r.reply(this.t.inviteCreated(inv.code, uses, days));
        return;
      }
      case 'model': {
        const row = state.labFor(m.platform, m.channelId);
        if (!row) {
          await r.reply(this.t.needLab);
          return;
        }
        const choice = (rest[0] ?? '').toLowerCase();
        if (choice && !this.mayManage(m)) {
          await r.reply(this.t.adminOnly);
          return;
        }
        await r.reply(await this.model(row.id, choice));
        return;
      }
      case 'status': {
        const row = state.labFor(m.platform, m.channelId);
        if (!row) {
          await r.reply(this.t.needLab);
          return;
        }
        await r.reply(await this.status(row.id));
        return;
      }
      default:
        await r.reply(this.t.help);
    }
  }

  /** Log the full error for the operator; give the chat a short, actionable message. */
  private explain(err: unknown, m: IncomingMessage): string {
    const ref = errorRef();
    console.error(
      `[error ${ref}] ${m.platform}:${m.channelId} ${classifyError(err)}:`,
      err instanceof Error ? (err.stack ?? err.message) : err,
    );
    return friendlyError(err, this.deps.language, ref);
  }

  /** Resetting a join code or changing the model affects everyone in a Lab (possibly a public
   * demo Lab), so with access control on only admins may do it. */
  private mayManage(m: IncomingMessage): boolean {
    const access = this.deps.access;
    return !access || access.limits.mode === 'open' || access.isAdmin(m.platform, m.userId);
  }

  private key(m: IncomingMessage): string {
    return `${m.platform}:${m.channelId}`;
  }

  /** The bot was added to a chat. Admins and already-linked chats are welcome; others get a
   * grace period to create or join a Lab, then the bot leaves (it costs the operator money). */
  private async onAdded(m: IncomingMessage): Promise<void> {
    const access = this.deps.access;
    if (!access || access.limits.mode === 'open') return;
    if (access.isAdmin(m.platform, m.userId)) return;
    if (this.deps.state.labFor(m.platform, m.channelId)) return;
    if (!m.respond.leave) return;
    const min = access.limits.graceMinutes;
    await m.respond.reply(this.t.privateNotice(min));
    const k = this.key(m);
    clearTimeout(this.pending.get(k));
    const timer = setTimeout(() => void this.expel(m), min * 60_000);
    timer.unref?.();
    this.pending.set(k, timer);
  }

  private async expel(m: IncomingMessage): Promise<void> {
    const k = this.key(m);
    clearTimeout(this.pending.get(k));
    this.pending.delete(k);
    this.badInvites.delete(k);
    if (this.deps.state.labFor(m.platform, m.channelId)) return;
    await m.respond.reply(this.t.bye).catch(() => undefined);
    await m.respond.leave?.().catch(() => undefined);
  }

  /** A Lab was created or joined: cancel the leave timer. */
  private settled(m: IncomingMessage): void {
    const k = this.key(m);
    clearTimeout(this.pending.get(k));
    this.pending.delete(k);
    this.badInvites.delete(k);
  }

  /** Three wrong invite codes in an unlinked chat: leave (stops code guessing). */
  private async countBadInvite(m: IncomingMessage): Promise<void> {
    if (this.deps.state.labFor(m.platform, m.channelId)) return;
    const k = this.key(m);
    const n = (this.badInvites.get(k) ?? 0) + 1;
    this.badInvites.set(k, n);
    if (n >= 3 && m.respond.leave) await this.expel(m);
  }

  /** `/lab model [name|default]`: the choice lives in lab.json, so every platform shares it. */
  private async model(labId: string, choice: string): Promise<string> {
    const presets = this.deps.presets ?? [];
    if (!presets.length) return this.t.noPresets;
    const lab = await this.deps.openLab(labId, new Progress());
    const meta = (await lab.disk.getJson<Record<string, unknown>>('lab.json')) ?? {};
    const name = (n: string) => {
      const p = presets.find((x) => x.name === n);
      return p?.label ? `${p.name} (${p.label})` : n;
    };
    if (!choice) {
      const cur = typeof meta.model === 'string' ? meta.model : '';
      const list = presets.map((p) => `${p.name === cur ? '•' : '◦'} ${name(p.name)}`).join('\n');
      return this.t.modelList(cur ? name(cur) : this.t.defaultModel, list);
    }
    if (choice === 'default') {
      delete meta.model;
      await lab.disk.putJson('lab.json', meta);
      return this.t.modelSet(this.t.defaultModel);
    }
    if (!presets.some((p) => p.name === choice)) return this.t.badPreset(choice);
    await lab.disk.putJson('lab.json', { ...meta, model: choice });
    return this.t.modelSet(name(choice));
  }

  private async status(labId: string): Promise<string> {
    const state = this.deps.state;
    const row = state.getLab(labId)!;
    const lab = await this.deps.openLab(labId, new Progress());
    const [meta, inputs, refs, reports] = await Promise.all([
      lab.disk.getJson<{ model?: string }>('lab.json'),
      lab.disk.list('inputs/'),
      lab.disk.getJson<Reference[]>('research/refs.json'),
      lab.disk.list('reports/'),
    ]);
    const versions = reports
      .map((o) => /^reports\/v(\d+)\/report\.docx$/.exec(o.key)?.[1])
      .filter(Boolean);
    const code = state.activeJoinCode(labId)?.code ?? state.newJoinCode(labId);
    const platforms = [...new Set(state.bindingsFor(labId).map((b) => b.platform))];
    const id = this.deps.language === 'id';
    return [
      `🧪 Lab "${row.title}" (${row.id})`,
      `${id ? 'Terhubung' : 'Linked'}: ${platforms.join(', ') || '-'}`,
      `${id ? 'File data' : 'Data files'}: ${inputs.map((o) => basename(o.key)).join(', ') || '-'}`,
      `${id ? 'Referensi terverifikasi' : 'Verified references'}: ${refs?.length ?? 0}`,
      `${id ? 'Laporan' : 'Reports'}: ${versions.length ? versions.map((v) => `v${v}`).join(', ') : '-'}`,
      `${id ? 'Kode gabung' : 'Join code'}: ${code}`,
      ...(this.deps.presets?.length
        ? [`${this.t.modelLabel}: ${meta?.model ?? this.t.defaultModel}`]
        : []),
      ...(this.deps.access ? [`${this.t.runsLeft}: ${this.deps.access.runsLeft(labId)}`] : []),
    ].join('\n');
  }

  private async saveFiles(m: IncomingMessage, labId: string): Promise<void> {
    const lab = await this.deps.openLab(labId, new Progress());
    const saved: string[] = [];
    for (const f of m.files) {
      try {
        if (f.size > 20 * 1024 * 1024) throw new Error('> 20 MB');
        saved.push(await this.deps.saveUpload(lab, f.name, await f.fetch()));
      } catch (err) {
        await m.respond.reply(this.t.uploadFail(f.name, this.explain(err, m)));
      }
    }
    if (saved.length) await m.respond.reply(this.t.saved(saved));
  }

  private async ask(m: IncomingMessage, labId: string, text: string): Promise<void> {
    const r = m.respond;
    if (this.busy.has(labId)) {
      await r.reply(this.t.busy);
      return;
    }
    if (this.deps.access && !this.deps.access.takeRun(labId, m.platform, m.userId)) {
      await r.reply(this.t.runLimit(this.deps.access.limits.maxRunsPerLabPerDay));
      return;
    }
    this.busy.add(labId);
    const progress = new Progress();
    const live = new ProgressMessage(r, this.t.working, this.deps.editIntervalMs ?? 1500);
    try {
      await live.open();
      progress.on('event', (e) => live.update(e));
      const lab = await this.deps.openLab(labId, progress);
      const result = await this.deps.run(
        lab,
        { text, user: m.userName, platform: m.platform },
        progress,
      );
      await live.finish(this.deps.language === 'id' ? '✅ Selesai' : '✅ Done');
      await r.reply(result.summary || '✅');
      await this.sendResultFiles(m, lab, result.files);
    } catch (err) {
      await live.finish(this.t.failed(this.explain(err, m)));
    } finally {
      this.busy.delete(labId);
    }
  }

  private async sendResultFiles(m: IncomingMessage, lab: Lab, files: string[]): Promise<void> {
    // DOCX first, then up to 5 charts and the BibTeX file; the Markdown copy stays on the disk.
    const docs = files.filter((f) => f.endsWith('.docx'));
    const charts = files.filter((f) => f.endsWith('.png')).slice(0, 5);
    const other = files.filter((f) => f.endsWith('.bib'));
    for (const path of [...docs, ...charts, ...other]) {
      const data = await lab.disk.getFile(path);
      if (data) await m.respond.sendFile({ name: basename(path), data });
    }
  }

  private async sendReport(m: IncomingMessage, labId: string): Promise<void> {
    const lab = await this.deps.openLab(labId, new Progress());
    const versions = (await lab.disk.list('reports/'))
      .map((o) => Number(/^reports\/v(\d+)\/report\.docx$/.exec(o.key)?.[1]))
      .filter((v) => v > 0);
    if (!versions.length) {
      await m.respond.reply(this.t.noReport);
      return;
    }
    const v = Math.max(...versions);
    const data = await lab.disk.getFile(`reports/v${v}/report.docx`);
    if (data) await m.respond.sendFile({ name: `report-v${v}.docx`, data });
  }

  private async sendRefs(m: IncomingMessage, labId: string): Promise<void> {
    const lab = await this.deps.openLab(labId, new Progress());
    const refs = await lab.disk.getJson<Reference[]>('research/refs.json');
    if (!refs?.length) {
      await m.respond.reply(this.t.noRefs);
      return;
    }
    const plain = refs.map((ref, i) => `${i + 1}. ${ref.apa.replace(/\*/g, '')}`).join('\n\n');
    await m.respond.reply(plain);
    const bib = await lab.disk.getFile('research/references.bib');
    if (bib) await m.respond.sendFile({ name: 'references.bib', data: bib });
  }

  private async sendFiles(m: IncomingMessage, labId: string): Promise<void> {
    const lab = await this.deps.openLab(labId, new Progress());
    const prefixes = ['inputs/', 'research/', 'analysis/charts/', 'reports/'];
    const lists = await Promise.all(prefixes.map((p) => lab.disk.list(p)));
    const lines = lists
      .flat()
      .map((o) => `• ${o.key} (${Math.max(1, Math.round(o.size / 1024))} KB)`);
    await m.respond.reply(lines.length ? lines.join('\n') : '-');
  }
}
