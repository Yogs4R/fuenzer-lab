import { randomBytes } from 'node:crypto';

type Lang = 'id' | 'en';

/** Kinds of failure a chat user can understand and act on. */
export type ErrorKind =
  | 'llmAuth'
  | 'llmCredit'
  | 'llmRateLimit'
  | 'llmModel'
  | 'llmTooLong'
  | 'llmDown'
  | 'archilAuth'
  | 'archilQuota'
  | 'execTimeout'
  | 'execFailed'
  | 'bootstrap'
  | 'docx'
  | 'fileTooBig'
  | 'fileType'
  | 'literature'
  | 'network'
  | 'unknown';

const TEXT: Record<Lang, Record<ErrorKind, string>> = {
  id: {
    llmAuth: 'Kunci API model AI ditolak. Admin: periksa key dengan `fuenzer-lab doctor`.',
    llmCredit: 'Saldo atau kredit penyedia model AI habis. Admin: isi ulang saldo, lalu coba lagi.',
    llmRateLimit:
      'Penyedia model AI sedang membatasi permintaan. Tunggu 1–2 menit, lalu coba lagi.',
    llmModel:
      'Model AI yang dipakai tidak tersedia. Admin: periksa ID model dengan `fuenzer-lab doctor`.',
    llmTooLong:
      'Permintaan terlalu panjang untuk model AI. Coba pecah menjadi permintaan yang lebih kecil.',
    llmDown: 'Penyedia model AI sedang bermasalah. Coba lagi beberapa menit lagi.',
    archilAuth:
      'Kunci API Archil ditolak. Admin: periksa ARCHIL_API_KEY dengan `fuenzer-lab doctor`.',
    archilQuota:
      'Kuota Archil (jumlah disk atau eksekusi) sudah habis. Admin: hapus Lab lama dengan `fuenzer-lab labs delete`.',
    execTimeout:
      'Analisis data melebihi batas waktu 5 menit di Archil. Coba permintaan yang lebih sederhana atau data yang lebih kecil.',
    execFailed:
      'Menjalankan analisis di Archil gagal. Coba lagi; kalau terus gagal, periksa format datanya.',
    bootstrap: 'Gagal menyiapkan disk Lab (instalasi paket Python). Coba lagi sebentar lagi.',
    docx: 'Laporan sudah ditulis, tapi pembuatan file DOCX gagal. Coba /ask buat ulang file DOCX laporan.',
    fileTooBig: 'File lebih dari 20 MB. Kecilkan atau pisahkan datanya, lalu unggah lagi.',
    fileType:
      'Jenis file tidak didukung. Gunakan CSV, TSV, XLSX, XLS, JSON, TXT, MD, PDF atau DOCX.',
    literature:
      'Layanan pencarian literatur (OpenAlex/Crossref) sedang bermasalah. Coba lagi beberapa menit lagi.',
    network: 'Koneksi ke layanan luar terputus. Coba lagi.',
    unknown: 'Terjadi kesalahan yang tidak terduga.',
  },
  en: {
    llmAuth: 'The AI model API key was rejected. Admin: check the key with `fuenzer-lab doctor`.',
    llmCredit: 'The AI provider account is out of credit. Admin: top up, then try again.',
    llmRateLimit: 'The AI provider is rate-limiting requests. Wait 1–2 minutes and try again.',
    llmModel:
      'The configured AI model is not available. Admin: check the model id with `fuenzer-lab doctor`.',
    llmTooLong: 'The request is too long for the AI model. Try splitting it into smaller requests.',
    llmDown: 'The AI provider is having problems. Try again in a few minutes.',
    archilAuth:
      'The Archil API key was rejected. Admin: check ARCHIL_API_KEY with `fuenzer-lab doctor`.',
    archilQuota:
      'The Archil quota (disks or executions) is used up. Admin: remove old Labs with `fuenzer-lab labs delete`.',
    execTimeout:
      'The data analysis hit the 5-minute limit on Archil. Try a simpler request or a smaller dataset.',
    execFailed:
      'Running the analysis on Archil failed. Try again; if it keeps failing, check the data format.',
    bootstrap: 'Preparing the Lab disk (Python packages) failed. Try again shortly.',
    docx: 'The report was written, but creating the DOCX file failed. Try /ask regenerate the report DOCX.',
    fileTooBig: 'The file is larger than 20 MB. Shrink or split the data, then upload again.',
    fileType:
      'This file type is not supported. Use CSV, TSV, XLSX, XLS, JSON, TXT, MD, PDF or DOCX.',
    literature:
      'The literature search service (OpenAlex/Crossref) is having problems. Try again in a few minutes.',
    network: 'The connection to an external service dropped. Try again.',
    unknown: 'Something unexpected went wrong.',
  },
};

interface ErrLike {
  name?: string;
  message?: string;
  url?: string;
  statusCode?: number;
  status?: number;
  code?: string;
  cause?: unknown;
  lastError?: unknown;
  errors?: unknown[];
}

/** The error and everything it wraps (AI SDK RetryError.lastError, `cause`). */
function chain(err: unknown): ErrLike[] {
  const out: ErrLike[] = [];
  let e = err as ErrLike | undefined;
  while (e && typeof e === 'object' && out.length < 6) {
    out.push(e);
    e = (e.lastError ?? e.cause) as ErrLike | undefined;
  }
  if (!out.length) out.push({ message: String(err) });
  return out;
}

/** Provider wording for an unknown or retired model id (OpenRouter answers 400, Fireworks 404). */
const MODEL_MISSING =
  /not a valid model|invalid model|unknown model|model.*(not found|does not exist|not deployed|inaccessible|deprecated|retired)/i;

/** Map any error to a kind. Order matters: the most specific signals come first. */
export function classifyError(err: unknown): ErrorKind {
  const all = chain(err);
  const text = all.map((e) => `${e.name ?? ''} ${e.message ?? ''} ${e.code ?? ''}`).join(' | ');
  const has = (re: RegExp) => re.test(text);

  if (has(/larger than 20 MB|> 20 MB|file is too big/i)) return 'fileTooBig';
  if (has(/File type .* is not supported/i)) return 'fileType';
  if (has(/exec timed out|Exec timed out/i)) return 'execTimeout';
  if (has(/bootstrap failed/i)) return 'bootstrap';
  if (has(/DOCX rendering failed/i)) return 'docx';
  if (has(/Data profiling failed/i)) return 'execFailed';
  if (has(/OpenAlex \d|Crossref (\d|unavailable)/i)) return 'literature';

  // LLM calls (AI SDK APICallError carries the URL and HTTP status).
  const api = all.find((e) => typeof e.url === 'string' && typeof e.statusCode === 'number');
  if (api) {
    const s = api.statusCode!;
    if (s === 401 || s === 403) return 'llmAuth';
    if (s === 402) return 'llmCredit';
    if (s === 429) return has(/quota|credit|balance|insufficient/i) ? 'llmCredit' : 'llmRateLimit';
    if (s === 404 || has(MODEL_MISSING)) return 'llmModel';
    if (s === 400 && has(/context|too long|maximum.*tokens/i)) return 'llmTooLong';
    if (s >= 500) return 'llmDown';
  }
  if (has(/NoSuchModelError/) || has(MODEL_MISSING)) return 'llmModel';
  if (has(/LoadAPIKeyError|FZ_LLM(_SMART)?_API_KEY is not set|API key.*invalid|invalid.*api key/i))
    return 'llmAuth';
  if (has(/RetryError|maxRetriesExceeded/i)) return 'llmDown';

  // Archil (ArchilApiError / ArchilS3Error carry `status`).
  const archil = all.find((e) => /Archil/i.test(e.name ?? '') || /archil/i.test(e.message ?? ''));
  if (archil) {
    const s = archil.status ?? archil.statusCode;
    if (s === 401 || s === 403 || /unauthori[sz]ed|forbidden/i.test(archil.message ?? ''))
      return 'archilAuth';
    if (s === 429 || s === 402 || /quota|limit|exceeded/i.test(archil.message ?? ''))
      return 'archilQuota';
    if (s === 504) return 'execTimeout';
    return 'execFailed';
  }
  if (has(/ARCHIL_API_KEY is not set/)) return 'archilAuth';
  if (has(/fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|UND_ERR/i))
    return 'network';
  return 'unknown';
}

/** Short id that ties a chat message to the gateway log line with the full error. */
export function errorRef(): string {
  return randomBytes(3).toString('hex');
}

/**
 * A message safe to show in chat: no stack traces, URLs, keys or provider payloads.
 * Unknown errors get a reference id; the full error goes to the gateway log under that id.
 */
export function friendlyError(err: unknown, lang: Lang, ref?: string): string {
  const kind = classifyError(err);
  const text = TEXT[lang][kind];
  if (kind !== 'unknown') return text;
  const id = ref ?? errorRef();
  return lang === 'id'
    ? `${text} Admin bisa melihat detailnya di log gateway (ref ${id}).`
    : `${text} The admin can find details in the gateway log (ref ${id}).`;
}
