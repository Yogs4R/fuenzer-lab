import { tool } from 'ai';
import { z } from 'zod';
import { normalizeDoi, type OpenAlexWork } from './openalex.js';

export interface Author {
  family: string;
  given?: string;
}

/** A DOI-verified reference. `research/refs.json` holds a list of these. */
export interface Reference {
  key: string;
  doi: string;
  title: string;
  authors: Author[];
  year: number | null;
  type: string;
  container: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  publisher: string | null;
  url: string;
  apa: string;
  inText: string;
  abstract?: string;
  citedBy?: number;
  language?: string | null;
  note?: string;
}

interface CrossrefMessage {
  DOI: string;
  title?: string[];
  author?: { family?: string; given?: string; name?: string }[];
  issued?: { 'date-parts'?: (number | null)[][] };
  published?: { 'date-parts'?: (number | null)[][] };
  type?: string;
  'container-title'?: string[];
  volume?: string;
  issue?: string;
  page?: string;
  publisher?: string;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Remove markup tags until none are left, so nested input such as `<<b>i>` cannot leave one. */
function stripTags(s: string, tag: RegExp): string {
  let prev: string;
  do {
    prev = s;
    s = s.replace(tag, '');
  } while (s !== prev);
  return s;
}

/** Strip tags and decode HTML entities that Crossref metadata often contains. Tags that only
 * appear after decoding (`&lt;i&gt;`) are stripped too; a bare `<` or `>` (p < .05) is kept. */
export function clean(s: string): string {
  const decoded = stripTags(s, /<[^>]*>/g).replace(
    /&(#x?[0-9a-f]+|[a-z]+);/gi,
    (all, e: string) => {
      if (e[0] === '#') {
        const code =
          e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : all;
      }
      return ENTITIES[e.toLowerCase()] ?? all;
    },
  );
  return stripTags(decoded, /<\/?[a-z][^<>]*>/gi)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Some records put the whole name in `family` (common in Indonesian journals). Without a comma,
 * treat the last word as the family name; titles such as "Ns." or "S.Kep" are dropped.
 */
export function splitName(family: string, given?: string): Author {
  if (given || !family.includes(' ') || family.includes(',')) return { family, given };
  const words = family.split(' ').filter((w) => !/^(ns|dr|drs|prof|ir|hj?)\.?$/i.test(w));
  if (words.length < 2) return { family: words[0] ?? family };
  return { family: words.at(-1)!, given: words.slice(0, -1).join(' ') };
}

function initials(given?: string): string {
  if (!given) return '';
  return given
    .split(/[\s]+/)
    .filter(Boolean)
    .map((part) =>
      part
        .split('-')
        .map((p) => `${p[0]!.toUpperCase()}.`)
        .join('-'),
    )
    .join(' ');
}

function apaAuthor(a: Author): string {
  const i = initials(a.given);
  return i ? `${a.family}, ${i}` : a.family;
}

/** APA 7 author list: up to 20 names, "&" before the last; 21+ → first 19, …, last. */
export function apaAuthors(authors: Author[]): string {
  const names = authors.map(apaAuthor);
  if (names.length === 0) return '';
  if (names.length === 1) return names[0]!;
  if (names.length > 20) return `${names.slice(0, 19).join(', ')}, … ${names.at(-1)}`;
  return `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}`;
}

export function apaInText(authors: Author[], year: number | null): string {
  const y = year ?? 'n.d.';
  const f = authors.map((a) => a.family);
  if (f.length === 0) return `(${y})`;
  if (f.length === 1) return `(${f[0]}, ${y})`;
  if (f.length === 2) return `(${f[0]} & ${f[1]}, ${y})`;
  return `(${f[0]} et al., ${y})`;
}

/** APA 7 reference entry in Markdown (italics with *…*). */
export function apaReference(r: Omit<Reference, 'apa' | 'inText' | 'key'>): string {
  const authors = apaAuthors(r.authors);
  const year = `(${r.year ?? 'n.d.'})`;
  const title = r.title.replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  const doi = `https://doi.org/${r.doi}`;
  const head = authors ? `${authors} ${year}.` : `${title}. ${year}.`;
  if (r.type === 'journal-article' || (r.container && r.type !== 'book')) {
    let source = r.container ? `*${r.container}*` : '';
    if (r.volume) source += `, *${r.volume}*`;
    if (r.issue) source += `(${r.issue})`;
    if (r.pages) source += `, ${r.pages.replace('-', '–')}`;
    return `${authors ? head + ' ' + title + '.' : head} ${source ? source + '.' : ''} ${doi}`
      .replace(/\s+/g, ' ')
      .trim();
  }
  const pub = r.publisher ? ` ${r.publisher}.` : '';
  return `${authors ? head + ' *' + title + '*.' : head}${pub} ${doi}`.replace(/\s+/g, ' ').trim();
}

function asciiSlug(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

const STOP = new Set([
  'the',
  'a',
  'an',
  'of',
  'on',
  'in',
  'and',
  'for',
  'to',
  'pengaruh',
  'analisis',
]);

export function makeKey(
  authors: Author[],
  year: number | null,
  title: string,
  taken: Set<string>,
): string {
  const family = asciiSlug(authors[0]?.family ?? 'anon') || 'anon';
  const word =
    title
      .split(/\s+/)
      .map(asciiSlug)
      .find((w) => w.length > 2 && !STOP.has(w)) ?? 'work';
  const base = `${family}${year ?? 'nd'}${word}`;
  let key = base;
  for (let n = 0; taken.has(key); n++) key = base + String.fromCharCode(98 + n); // b, c, …
  return key;
}

/** Make a value safe inside a BibTeX `{…}` field: braces are dropped, a backslash becomes
 * \textbackslash{} (before anything adds one), and LaTeX special characters are escaped. */
function bibEscape(s: string): string {
  return s
    .replace(/[{}]/g, '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/[&%$#_]/g, (c) => `\\${c}`);
}

export function toBibtex(r: Reference): string {
  const type = r.type === 'journal-article' ? 'article' : r.type === 'book' ? 'book' : 'misc';
  const fields: [string, string | null | number][] = [
    [
      'author',
      r.authors.map((a) => (a.given ? `${a.family}, ${a.given}` : a.family)).join(' and '),
    ],
    ['title', r.title],
    [type === 'article' ? 'journal' : 'publisher', type === 'article' ? r.container : r.publisher],
    ['year', r.year],
    ['volume', r.volume],
    ['number', r.issue],
    ['pages', r.pages],
    ['doi', r.doi],
  ];
  const body = fields
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => {
      // biblatex reads doi verbatim, so it keeps `_`; double braces keep the title's casing.
      const value = k === 'doi' ? String(v).replace(/[{}\\]/g, '') : bibEscape(String(v));
      return `  ${k} = {${k === 'title' ? `{${value}}` : value}}`;
    })
    .join(',\n');
  return `@${type}{${r.key},\n${body}\n}`;
}

export async function fetchCrossref(
  doi: string,
  mailto?: string | null,
): Promise<CrossrefMessage | null> {
  const url = new URL(`https://api.crossref.org/works/${encodeURIComponent(normalizeDoi(doi))}`);
  if (mailto) url.searchParams.set('mailto', mailto);
  const ua = `FuenzerLab/0.1 (https://github.com/Yogs4R/fuenzer-lab${mailto ? `; mailto:${mailto}` : ''})`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': ua } });
    if (res.status === 404) return null;
    if (res.ok) return ((await res.json()) as { message: CrossrefMessage }).message;
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    throw new Error(`Crossref ${res.status}`);
  }
  throw new Error('Crossref unavailable');
}

/** Collects verified references for one run; the source of truth for citations. */
export class RefStore {
  readonly refs: Reference[] = [];
  /** Verifications in flight; parallel tool calls must not overshoot the limit. */
  private pending = new Set<string>();

  constructor(readonly max: number) {}

  has(doi: string): Reference | undefined {
    const d = normalizeDoi(doi);
    return this.refs.find((r) => r.doi === d);
  }

  async verify(
    doi: string,
    opts: { mailto?: string | null; seen?: OpenAlexWork; note?: string },
  ): Promise<{ ok: true; ref: Reference } | { ok: false; reason: string }> {
    const existing = this.has(doi);
    if (existing) return { ok: true, ref: existing };
    const d = normalizeDoi(doi);
    if (this.pending.has(d)) return { ok: false, reason: 'already being verified' };
    if (this.refs.length + this.pending.size >= this.max)
      return { ok: false, reason: `limit of ${this.max} references reached` };
    this.pending.add(d);
    try {
      return await this.fetchAndAdd(doi, opts);
    } finally {
      this.pending.delete(d);
    }
  }

  private async fetchAndAdd(
    doi: string,
    opts: { mailto?: string | null; seen?: OpenAlexWork; note?: string },
  ): Promise<{ ok: true; ref: Reference } | { ok: false; reason: string }> {
    const m = await fetchCrossref(doi, opts.mailto);
    if (!m) return { ok: false, reason: 'DOI not found in Crossref' };
    const title = clean(m.title?.[0] ?? opts.seen?.title ?? '');
    if (!title) return { ok: false, reason: 'Crossref record has no title' };
    const authors: Author[] = (m.author ?? [])
      .map((a) => splitName(clean(a.family ?? a.name ?? ''), a.given ? clean(a.given) : undefined))
      .filter((a) => a.family);
    const parts = m.issued?.['date-parts']?.[0] ?? m.published?.['date-parts']?.[0];
    const year = parts?.[0] ?? opts.seen?.year ?? null;
    const base = {
      doi: normalizeDoi(m.DOI),
      title,
      authors,
      year,
      type: m.type ?? 'other',
      container: m['container-title']?.[0] ? clean(m['container-title'][0]) : null,
      volume: m.volume ?? null,
      issue: m.issue ?? null,
      pages: m.page ?? null,
      publisher: m.publisher ? clean(m.publisher) : null,
      url: `https://doi.org/${normalizeDoi(m.DOI)}`,
    };
    const ref: Reference = {
      ...base,
      key: makeKey(authors, year, title, new Set(this.refs.map((r) => r.key))),
      apa: apaReference(base),
      inText: apaInText(authors, year),
      abstract: opts.seen?.abstract?.slice(0, 1200),
      citedBy: opts.seen?.citedBy,
      language: opts.seen?.language,
      note: opts.note,
    };
    this.refs.push(ref);
    return { ok: true, ref };
  }
}

export function crossrefVerifyTool(opts: {
  store: RefStore;
  mailto?: string | null;
  seen: Map<string, OpenAlexWork>;
  onVerified?: (count: number, max: number) => void;
}) {
  return tool({
    description:
      'Verify a DOI with Crossref and add the work to the Lab reference list. Only verified works can be cited. Call once per selected work.',
    inputSchema: z.object({
      doi: z.string().min(6),
      relevance_note: z
        .string()
        .max(400)
        .describe('One or two sentences: what the work found and why it matters for this topic'),
    }),
    execute: async ({ doi, relevance_note }) => {
      try {
        const res = await opts.store.verify(doi, {
          mailto: opts.mailto,
          seen: opts.seen.get(normalizeDoi(doi)),
          note: relevance_note,
        });
        if (!res.ok) return { verified: false, reason: res.reason };
        opts.onVerified?.(opts.store.refs.length, opts.store.max);
        return {
          verified: true,
          key: res.ref.key,
          apa: res.ref.apa,
          total: opts.store.refs.length,
        };
      } catch (err) {
        return { verified: false, reason: err instanceof Error ? err.message : String(err) };
      }
    },
  });
}
