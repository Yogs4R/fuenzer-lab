import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { Progress } from '../core/progress.js';
import type { Reference } from '../tools/crossref.js';
import type { Stats } from './analyst.js';
import { extractJson } from './orchestrator.js';
import { LANG_NAME, REVIEWER } from './prompts.js';

export const IssueSchema = z.object({
  type: z.enum(['number', 'citation', 'claim']),
  /** Short exact quote from the draft. */
  quote: z.string(),
  problem: z.string(),
  fix: z.string(),
});
export type Issue = z.infer<typeof IssueSchema>;
const ReviewSchema = z.object({ issues: z.array(IssueSchema).max(12) });

export interface ReviewInput {
  draft: string;
  refs: Reference[];
  stats: Stats | null;
  language: 'id' | 'en';
}

export interface ReviewResult {
  issues: Issue[];
  /** Numbers in the draft found neither in stats.json nor in a reference abstract. */
  unmatched: string[];
  checkedNumbers: number;
  checkedCitations: number;
}

// ── Deterministic number check ────────────────────────────────────────────

const YEAR = /^(19|20)\d\d$/;

/** Every finite number inside stats.json (results, n, nested tables). */
export function statNumbers(value: unknown, out: number[] = []): number[] {
  if (typeof value === 'number' && Number.isFinite(value)) out.push(value);
  else if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim()))
    out.push(Number(value));
  else if (Array.isArray(value)) value.forEach((v) => statNumbers(v, out));
  else if (value && typeof value === 'object')
    Object.values(value).forEach((v) => statNumbers(v, out));
  return out;
}

/**
 * Numbers in the prose worth checking: decimals, percentages and integers above 10,
 * minus years, thresholds (p < 0.05), figure/table labels, citations, image lines and headings.
 */
export function numbersInText(md: string): string[] {
  const body = md
    .split('\n')
    .filter((l) => !/^\s*(#|!\[)/.test(l))
    .join('\n')
    .replace(/\[@[^\]]+\]/g, ' ')
    // Thresholds such as p < 0.05 are conventions, not results.
    .replace(/[<>≤≥]\s*=?\s*[-−]?\d+(?:[.,]\d+)?/g, ' ')
    .replace(/\b(Gambar|Figure|Tabel|Table|Bab|Chapter|Hipotesis|Hypothesis|H)\s*\d+/gi, ' ');
  const found: string[] = [];
  for (const m of body.matchAll(/(?<![\w.,])[-−]?\d+(?:[.,]\d+)*%?(?![\w])/g)) {
    const t = m[0].replace('−', '-');
    const digits = t.replace(/[-%]/g, '');
    const isDecimal = /[.,]\d/.test(digits);
    if (!isDecimal && !t.endsWith('%')) {
      const n = Number(digits);
      if (n <= 10 || YEAR.test(digits)) continue;
    }
    found.push(t);
  }
  return [...new Set(found)];
}

/** Possible values of a token, for both 0.42 / 0,42 decimal styles and 1.200 / 1,200 thousands. */
function readings(token: string): { value: number; decimals: number; percent: boolean }[] {
  const percent = token.endsWith('%');
  const sign = token.startsWith('-') ? -1 : 1;
  const raw = token.replace(/[-%]/g, '');
  const out: { value: number; decimals: number; percent: boolean }[] = [];
  const add = (s: string) => {
    const v = Number(s);
    if (!Number.isFinite(v)) return;
    const decimals = s.includes('.') ? s.split('.')[1]!.length : 0;
    out.push({ value: sign * v, decimals, percent });
  };
  const seps = raw.match(/[.,]/g) ?? [];
  if (seps.length === 0) add(raw);
  else if (seps.length === 1) {
    add(raw.replace(',', '.')); // decimal comma or point
    if (/^\d{1,3}[.,]\d{3}$/.test(raw)) add(raw.replace(/[.,]/, '')); // thousands
  } else {
    const last = raw.search(/[.,](?=\d+$)/);
    add(raw.slice(0, last).replace(/[.,]/g, '') + '.' + raw.slice(last + 1));
    add(raw.replace(/[.,]/g, ''));
  }
  return out;
}

function close(a: number, b: number, decimals: number): boolean {
  return Math.abs(a - b) <= 0.5 * 10 ** -decimals + 1e-9;
}

/** Whether a number from the prose matches some value in stats.json (after rounding). */
export function matchesStats(token: string, stats: number[]): boolean {
  for (const r of readings(token)) {
    for (const s of stats) {
      if (close(r.value, s, r.decimals)) return true;
      if (r.decimals > 0 && close(Math.abs(r.value), Math.abs(s), r.decimals)) return true;
      if (r.percent && (close(r.value / 100, s, r.decimals + 2) || close(r.value, s, r.decimals)))
        return true;
      if (!r.percent && close(r.value, s * 100, r.decimals) && r.decimals > 0) return true;
    }
  }
  return false;
}

/** Numbers that come from neither stats.json nor the text of a verified reference. */
export function unmatchedNumbers(md: string, stats: Stats | null, refs: Reference[]): string[] {
  const values = statNumbers(stats ?? {});
  const literature = refs.map((r) => `${r.title ?? ''} ${r.abstract ?? ''}`).join(' ');
  return numbersInText(md).filter(
    (t) => !matchesStats(t, values) && !literature.includes(t.replace('%', '')),
  );
}

// ── LLM review ────────────────────────────────────────────────────────────

function context(input: ReviewInput, unmatched: string[]): string {
  const refs = input.refs
    .map((r) => `- [@${r.key}] ${r.apa}\n  Abstract: ${(r.abstract ?? '').slice(0, 500)}`)
    .join('\n');
  return [
    `Report language: ${LANG_NAME[input.language]}`,
    '',
    `## Verified references\n${refs || '(none)'}`,
    '',
    `## stats.json\n${input.stats ? JSON.stringify(input.stats, null, 1).slice(0, 8_000) : '(no analysis)'}`,
    '',
    `## Numbers not found in stats.json or the abstracts (check each)\n${unmatched.join(', ') || '(none)'}`,
    '',
    `## Draft\n${input.draft}`,
  ].join('\n');
}

/** Review a draft: deterministic number check, then one fast-model pass over claims and citations. */
export async function review(
  model: LanguageModel,
  input: ReviewInput,
  progress: Progress,
): Promise<ReviewResult> {
  progress.report('reviewer', 'Checking citations and numbers…', 'start');
  const unmatched = unmatchedNumbers(input.draft, input.stats, input.refs);
  const prompt = context(input, unmatched);
  let issues: Issue[];
  try {
    const r = await generateText({
      model,
      system: REVIEWER,
      prompt,
      output: Output.object({ schema: ReviewSchema }),
      maxRetries: 2,
    });
    progress.record({
      agent: 'reviewer',
      type: 'step',
      inputTokens: r.usage.inputTokens ?? 0,
      outputTokens: r.usage.outputTokens ?? 0,
    });
    issues = r.output.issues;
  } catch {
    const r = await generateText({
      model,
      system: `${REVIEWER}\n\nReply with only a JSON object: {"issues": [{"type", "quote", "problem", "fix"}]}.`,
      prompt,
      maxRetries: 2,
    });
    progress.record({
      agent: 'reviewer',
      type: 'step',
      inputTokens: r.usage.inputTokens ?? 0,
      outputTokens: r.usage.outputTokens ?? 0,
      detail: 'json-fallback',
    });
    const parsed = ReviewSchema.safeParse(extractJson(r.text));
    issues = parsed.success ? parsed.data.issues : [];
  }
  // Keep only issues that quote the draft, so the fix pass cannot chase invented problems.
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  const draft = norm(input.draft);
  issues = issues.filter((i) => i.quote.trim().length > 3 && draft.includes(norm(i.quote)));
  progress.report(
    'reviewer',
    issues.length ? `${issues.length} issue(s) found` : 'No issues found',
    'done',
  );
  return {
    issues,
    unmatched,
    checkedNumbers: numbersInText(input.draft).length,
    checkedCitations: (input.draft.match(/\[@[^\]]+\]/g) ?? []).length,
  };
}

/** Instructions for the Writer's single fix pass. */
export function fixRequest(issues: Issue[]): string {
  return [
    'The Reviewer found these problems in your draft. Rewrite the FULL report and fix each one.',
    'Remove or correct any number that is not in stats.json, and soften or remove claims the cited reference does not support.',
    '',
    ...issues.map((i, n) => `${n + 1}. [${i.type}] "${i.quote}": ${i.problem} → Fix: ${i.fix}`),
  ].join('\n');
}

/** Chat line about the review, in the report language. */
export function reviewLine(r: { fixed: number; unmatched: string[] }, lang: 'id' | 'en'): string {
  const id = lang === 'id';
  const head = r.fixed
    ? id
      ? `🧐 Reviewer: ${r.fixed} masalah diperbaiki`
      : `🧐 Reviewer: ${r.fixed} issue(s) fixed`
    : id
      ? '🧐 Reviewer: sitasi dan angka sudah dicek'
      : '🧐 Reviewer: citations and numbers checked';
  if (!r.unmatched.length) return head;
  const list = r.unmatched.slice(0, 5).join(', ');
  return id
    ? `${head}; periksa angka ini (tidak ada di stats.json): ${list}`
    : `${head}; check these numbers (not in stats.json): ${list}`;
}
