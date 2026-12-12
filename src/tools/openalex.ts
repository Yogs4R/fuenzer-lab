import { tool } from 'ai';
import { z } from 'zod';

export interface OpenAlexWork {
  openalexId: string;
  doi: string | null;
  title: string;
  year: number | null;
  authors: string[];
  venue: string | null;
  citedBy: number;
  language: string | null;
  abstract: string;
}

interface RawWork {
  id: string;
  doi: string | null;
  title: string | null;
  publication_year: number | null;
  language: string | null;
  cited_by_count: number;
  authorships?: { author?: { display_name?: string } }[];
  primary_location?: { source?: { display_name?: string } | null } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
}

/** OpenAlex stores abstracts as word → positions; rebuild the plain text. */
export function rebuildAbstract(index: Record<string, number[]> | null | undefined): string {
  if (!index) return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const p of positions) words[p] = word;
  }
  return words.filter(Boolean).join(' ');
}

export function normalizeDoi(doi: string): string {
  return doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .toLowerCase();
}

export interface OpenAlexOptions {
  mailto?: string | null;
  apiKey?: string;
}

export async function searchWorks(
  params: { query: string; fromYear?: number; language?: string; limit?: number },
  opts: OpenAlexOptions = {},
): Promise<OpenAlexWork[]> {
  const filters = ['has_doi:true', 'type:article|review|book-chapter|book'];
  if (params.fromYear) filters.push(`from_publication_date:${params.fromYear}-01-01`);
  if (params.language) filters.push(`language:${params.language}`);
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('search', params.query);
  url.searchParams.set('filter', filters.join(','));
  url.searchParams.set('per_page', String(Math.min(params.limit ?? 10, 25)));
  url.searchParams.set(
    'select',
    'id,doi,title,publication_year,language,cited_by_count,authorships,primary_location,abstract_inverted_index',
  );
  if (opts.mailto) url.searchParams.set('mailto', opts.mailto);
  if (opts.apiKey) url.searchParams.set('api_key', opts.apiKey);

  const res = await fetch(url, {
    headers: { 'User-Agent': 'FuenzerLab (+https://github.com/Yogs4R/fuenzer-lab)' },
  });
  if (!res.ok) throw new Error(`OpenAlex ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { results: RawWork[] };
  return body.results.map((w) => ({
    openalexId: w.id,
    doi: w.doi ? normalizeDoi(w.doi) : null,
    title: w.title ?? '(untitled)',
    year: w.publication_year,
    authors: (w.authorships ?? []).map((a) => a.author?.display_name ?? '').filter(Boolean),
    venue: w.primary_location?.source?.display_name ?? null,
    citedBy: w.cited_by_count,
    language: w.language,
    abstract: rebuildAbstract(w.abstract_inverted_index),
  }));
}

/** AI SDK tool for the Researcher. Full results are kept in `seen` for later use. */
export function openalexSearchTool(
  opts: OpenAlexOptions & {
    defaultFromYear: number;
    seen: Map<string, OpenAlexWork>;
    onSearch?: (q: string, n: number) => void;
  },
) {
  return tool({
    description:
      'Search scholarly works on OpenAlex. Returns works that have a DOI. Run separate queries in English and in Indonesian (lang "id") to include Indonesian journals.',
    inputSchema: z.object({
      query: z
        .string()
        .min(2)
        .describe('Search terms, e.g. "social media use academic performance"'),
      from_year: z.number().int().optional().describe('Earliest publication year'),
      lang: z
        .string()
        .length(2)
        .optional()
        .describe('ISO 639-1 language filter, e.g. "id" or "en"'),
      limit: z.number().int().min(1).max(25).default(10),
    }),
    execute: async ({ query, from_year, lang, limit }) => {
      try {
        const works = await searchWorks(
          { query, fromYear: from_year ?? opts.defaultFromYear, language: lang, limit },
          opts,
        );
        for (const w of works) if (w.doi) opts.seen.set(w.doi, w);
        opts.onSearch?.(query, works.length);
        return works.map((w) => ({
          doi: w.doi,
          title: w.title,
          year: w.year,
          authors: w.authors.slice(0, 3).join('; ') + (w.authors.length > 3 ? ' et al.' : ''),
          venue: w.venue,
          cited_by: w.citedBy,
          language: w.language,
          abstract: w.abstract.slice(0, 500),
        }));
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  });
}
