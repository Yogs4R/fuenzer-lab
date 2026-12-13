import type { LanguageModel } from 'ai';
import type { Progress } from '../core/progress.js';
import type { Reference } from '../tools/crossref.js';
import type { Stats } from './analyst.js';
import { LANG_NAME, WRITER } from './prompts.js';
import { fixRequest, review, unmatchedNumbers } from './reviewer.js';
import { runAgent } from './run-agent.js';

export interface WriteInput {
  title: string;
  topic: string;
  language: 'id' | 'en';
  instructions: string;
  refs: Reference[];
  researchSummary: string;
  stats: Stats | null;
  analysisSummary: string;
  charts: { file: string; caption: string }[];
  facts: string;
  decisions: string;
  previousReport: string | null;
}

const CITE = /\[(@[^\]]+)\]/g;

/** Keys used in [@a; @b] citations. */
export function citedKeys(md: string): string[] {
  const keys: string[] = [];
  for (const m of md.matchAll(CITE)) {
    for (const part of m[1]!.split(/[;,]/)) {
      const k = part.trim().replace(/^@/, '');
      if (k) keys.push(k);
    }
  }
  return keys;
}

/**
 * Turn [@key] citations into APA in-text citations, drop unknown keys and images that do not
 * exist, then append the reference list (only works actually cited) and the honesty footer.
 */
export function finalizeReport(
  md: string,
  refs: Reference[],
  charts: { file: string }[],
  language: 'id' | 'en',
): { markdown: string; cited: Reference[]; dropped: string[] } {
  const byKey = new Map(refs.map((r) => [r.key, r]));
  const used = new Set<string>();
  const dropped: string[] = [];
  let out = md.replace(CITE, (_all, inner: string) => {
    const parts = inner
      .split(/[;,]/)
      .map((p) => p.trim().replace(/^@/, ''))
      .filter(Boolean);
    const known = parts.filter((k) => {
      if (byKey.has(k)) return true;
      dropped.push(k);
      return false;
    });
    known.forEach((k) => used.add(k));
    if (known.length === 0) return '';
    const texts = known.map((k) => byKey.get(k)!.inText.slice(1, -1));
    return `(${texts.join('; ')})`;
  });

  const chartFiles = new Set(charts.map((c) => c.file.replace(/^\/+/, '')));
  out = out.replace(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/gm, (line, _c, path: string) =>
    chartFiles.has(path.trim().replace(/^\/+/, '')) ? line : '',
  );
  // Remove any reference section the model added despite the instructions.
  out = out.replace(
    /\n#{1,3}\s*(References|Daftar Pustaka|Referensi|Bibliography)\b[\s\S]*$/i,
    '\n',
  );
  out = out
    .replace(/ +([.,;])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();

  const cited = refs.filter((r) => used.has(r.key));
  const sorted = [...cited].sort((a, b) => a.apa.localeCompare(b.apa));
  const heading = language === 'id' ? 'Daftar Pustaka' : 'References';
  const footer =
    language === 'id'
      ? '*Draf berbantuan AI (Fuenzer Lab). Tinjau sebelum dikumpulkan. AI-assisted draft. Review before submission.*'
      : '*AI-assisted draft. Review before submission. (Fuenzer Lab)*';
  const markdown = `${out}\n\n## ${heading}\n\n${sorted.map((r) => r.apa).join('\n\n')}\n\n---\n\n${footer}\n`;
  return { markdown, cited, dropped };
}

function context(input: WriteInput): string {
  const refs = input.refs
    .map(
      (r) =>
        `- [@${r.key}] ${r.apa}\n  Note: ${r.note ?? ''}\n  Abstract: ${(r.abstract ?? '').slice(0, 600)}`,
    )
    .join('\n');
  return [
    `Title: ${input.title}`,
    `Topic: ${input.topic}`,
    `Report language: ${LANG_NAME[input.language]}`,
    input.instructions ? `Instructions from the group: ${input.instructions}` : '',
    '',
    '## Lab facts',
    input.facts || '(none)',
    '## Lab decisions',
    input.decisions || '(none)',
    '',
    `## Verified references (cite only these keys)\n${refs || '(none: do not cite anything)'}`,
    '',
    `## Researcher summary\n${input.researchSummary || '(none)'}`,
    '',
    `## stats.json\n${input.stats ? JSON.stringify(input.stats, null, 1).slice(0, 10_000) : '(no analysis)'}`,
    '',
    `## Analyst summary\n${input.analysisSummary || '(none)'}`,
    '',
    `## Charts (path: caption)\n${input.charts.map((c) => `- ${c.file}: ${c.caption}`).join('\n') || '(none)'}`,
    input.previousReport
      ? `\n## Current report (revise it according to the instructions; keep what is not asked to change)\n${input.previousReport}`
      : '',
  ]
    .filter((l) => l !== '')
    .join('\n');
}

export interface WriteResult {
  markdown: string;
  cited: Reference[];
  /** Present when the Reviewer ran: issues fixed in one pass, numbers still unmatched. */
  review?: { fixed: number; unmatched: string[]; issues: string[] };
}

export async function write(
  model: LanguageModel,
  input: WriteInput,
  progress: Progress,
  reviewer?: LanguageModel,
): Promise<WriteResult> {
  progress.report(
    'writer',
    input.previousReport ? 'Revising the report…' : 'Writing the report…',
    'start',
  );
  const prompt = context(input);
  let draft = (
    await runAgent({ agent: 'writer', model, system: WRITER, prompt, maxSteps: 1, progress })
  ).text;

  // Citation post-check: one retry if the draft cites keys that are not verified.
  const allowed = new Set(input.refs.map((r) => r.key));
  const unknown = [...new Set(citedKeys(draft).filter((k) => !allowed.has(k)))];
  if (unknown.length) {
    progress.report('writer', `Fixing ${unknown.length} unknown citation key(s)…`);
    draft = (
      await runAgent({
        agent: 'writer',
        model,
        system: WRITER,
        prompt: `${prompt}\n\n## Your previous draft\n${draft}\n\nThe draft cites keys that are not in the verified list: ${unknown.join(', ')}. Rewrite the full report using only these keys: ${[...allowed].join(', ') || '(none)'}.`,
        maxSteps: 1,
        progress,
      })
    ).text;
  }

  // Reviewer (fast model): numbers vs stats.json, citations vs abstracts, claims; one fix pass.
  let reviewOut: WriteResult['review'];
  if (reviewer) {
    const r = await review(
      reviewer,
      { draft, refs: input.refs, stats: input.stats, language: input.language },
      progress,
    );
    if (r.issues.length) {
      progress.report('writer', `Applying ${r.issues.length} Reviewer fix(es)…`);
      draft = (
        await runAgent({
          agent: 'writer',
          model,
          system: WRITER,
          prompt: `${prompt}\n\n## Your previous draft\n${draft}\n\n## Reviewer findings\n${fixRequest(r.issues)}`,
          maxSteps: 1,
          progress,
        })
      ).text;
    }
    reviewOut = {
      fixed: r.issues.length,
      unmatched: unmatchedNumbers(draft, input.stats, input.refs),
      issues: r.issues.map((i) => `[${i.type}] "${i.quote}": ${i.problem}`),
    };
  }

  const final = finalizeReport(
    draft.replace(/^```(?:markdown)?\n|```\s*$/g, ''),
    input.refs,
    input.charts,
    input.language,
  );
  if (final.dropped.length)
    progress.report('writer', `Removed unverified citations: ${final.dropped.join(', ')}`);
  progress.report('writer', `Report written (${final.cited.length} references cited)`, 'done');
  return { markdown: final.markdown, cited: final.cited, review: reviewOut };
}
