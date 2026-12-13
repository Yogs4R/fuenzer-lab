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
}

const T = {
  id: {
    help: [
      'Fuenzer Lab: tim riset AI untuk kelompokmu.',
      '',
      '/lab new "Judul" — buat Lab baru (disk Archil) untuk chat ini',
      '/lab join FZ-XXXX — sambungkan chat ini ke Lab yang sudah ada',
      '/lab status — ringkasan Lab dan kode gabung',
      '/lab code reset — buat kode gabung baru',
      '/ask <pertanyaan> — atau mention/balas bot',
      '/report — laporan terbaru (DOCX)',
      '/refs — referensi terverifikasi DOI',
      '/files — file di Lab',
      '',
      'Unggah CSV/XLSX ke chat untuk dianalisis.',
    ].join('\n'),
    needLab: 'Chat ini belum terhubung ke Lab. Ketik /lab new "Judul" atau /lab join FZ-XXXX.',
    newUsage: 'Format: /lab new "Judul penelitian"',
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
    newCode: (c: string) =>
      `Kode gabung baru: ${c} (berlaku 7 hari). Kode lama tidak berlaku lagi.`,
  },
  en: {
    help: [
      "Fuenzer Lab: your group's AI research team.",
      '',
      '/lab new "Title" — create a Lab (an Archil disk) for this chat',
      '/lab join FZ-XXXX — link this chat to an existing Lab',
      '/lab status — Lab summary and join code',
      '/lab code reset — new join code',
      '/ask <question> — or mention / reply to the bot',
      '/report — latest report (DOCX)',
      '/refs — DOI-verified references',
      '/files — files in the Lab',
      '',
      'Upload a CSV/XLSX to the chat to analyze it.',
    ].join('\n'),
    needLab: 'This chat is not linked to a Lab yet. Use /lab new "Title" or /lab join FZ-XXXX.',
    newUsage: 'Usage: /lab new "Research title"',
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
    newCode: (c: string) => `New join code: ${c} (valid 7 days). The old code no longer works.`,
  },
} as const;

function unquote(s: string): string {
  return s
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();
}

function errorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.length > 400 ? `${msg.slice(0, 400)}…` : msg;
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

  constructor(private deps: RouterDeps) {}

  private get t() {
    return T[this.deps.language];
  }

  /** Resolves when running requests finish (or after `ms`). Used on shutdown. */
  async drain(ms: number): Promise<void> {
    await Promise.race([
      Promise.allSettled([...this.inflight]),
      new Promise((r) => setTimeout(r, ms)),
    ]);
  }

  async handle(m: IncomingMessage): Promise<void> {
    const task = this.dispatch(m).catch(async (err) => {
      await m.respond.reply(this.t.failed(errorText(err))).catch(() => undefined);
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
        const title = unquote(tail);
        if (!title) {
          await r.reply(this.t.newUsage);
          return;
        }
        const msg = await r.reply(this.t.creating(title));
        const lab = await this.deps.createLab(title, new Progress());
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
        await r.reply(this.t.newCode(state.newJoinCode(row.id)));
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

  private async status(labId: string): Promise<string> {
    const state = this.deps.state;
    const row = state.getLab(labId)!;
    const lab = await this.deps.openLab(labId, new Progress());
    const [inputs, refs, reports] = await Promise.all([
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
        await m.respond.reply(this.t.uploadFail(f.name, errorText(err)));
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
      await live.finish(this.t.failed(errorText(err)));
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
