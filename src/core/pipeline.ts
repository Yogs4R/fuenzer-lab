import { randomBytes } from 'node:crypto';
import type { LanguageModel } from 'ai';
import { analyze, type AnalysisOutput, type Stats } from '../agents/analyst.js';
import { plan, type Plan } from '../agents/orchestrator.js';
import { research, type ResearchOutput } from '../agents/researcher.js';
import { reviewLine } from '../agents/reviewer.js';
import { write, type WriteResult } from '../agents/writer.js';
import type { Config } from '../config/schema.js';
import { toBibtex, type Reference } from '../tools/crossref.js';
import type { Lab } from './labs.js';
import { logConversation, readMemory, updateMemory } from './memory.js';
import type { Progress } from './progress.js';

export interface PipelineRequest {
  text: string;
  user: string;
  platform: string;
}

export interface PipelineResult {
  runId: string;
  plan: Plan;
  /** Short message for the channel. */
  summary: string;
  /** Disk paths of files to send back (report, charts, bib). */
  files: string[];
  reportVersion: number | null;
  refs: number;
  execCount: number;
  tokens: { input: number; output: number };
}

export interface PipelineDeps {
  config: Config;
  models: { fast: LanguageModel; smart: LanguageModel };
  /** Models of a `/lab model` preset; null when the preset no longer exists in config.json. */
  modelsFor?(preset: string): Promise<{ fast: LanguageModel; smart: LanguageModel }> | null;
  openalexApiKey?: string;
}

const DATA_EXT = /\.(csv|tsv|xlsx|xls)$/i;

async function latestReportVersion(lab: Lab): Promise<number> {
  const keys = (await lab.disk.list('reports/')).map((o) => o.key);
  const versions = keys
    .map((k) => /^reports\/v(\d+)\/report\.md$/.exec(k)?.[1])
    .filter(Boolean)
    .map(Number);
  return versions.length ? Math.max(...versions) : 0;
}

function newRunId(): string {
  return `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}-${randomBytes(2).toString('hex')}`;
}

async function saveResearch(lab: Lab, out: ResearchOutput): Promise<void> {
  const notes = [
    '# Research notes',
    '',
    out.summary,
    '',
    '## Verified references',
    '',
    ...out.refs.map((r) => `- **[@${r.key}]** ${r.apa}\n  ${r.note ?? ''}`),
    '',
  ].join('\n');
  await Promise.all([
    lab.disk.putJson('research/refs.json', out.refs),
    lab.disk.putFile('research/references.bib', out.refs.map(toBibtex).join('\n\n') + '\n'),
    lab.disk.putFile('research/notes.md', notes),
  ]);
}

/** Run one request against a Lab: plan → (research ‖ analysis) → report → memory. */
export async function runPipeline(
  lab: Lab,
  req: PipelineRequest,
  deps: PipelineDeps,
  progress: Progress,
): Promise<PipelineResult> {
  const runId = newRunId();
  const { config } = deps;
  const startExec = lab.disk.execCount;

  const [meta, memory, inputs, existingRefs, existingStats, version] = await Promise.all([
    lab.disk.getJson<{ model?: string }>('lab.json'),
    readMemory(lab.disk),
    lab.disk.list('inputs/'),
    lab.disk.getJson<Reference[]>('research/refs.json'),
    lab.disk.getJson<Stats>('analysis/stats.json'),
    latestReportVersion(lab),
  ]);
  const preset = meta?.model ? (deps.modelsFor?.(meta.model) ?? null) : null;
  if (meta?.model && !preset)
    progress.report('system', `Model preset "${meta.model}" is gone; using the default models`);
  const models = preset ? await preset : deps.models;
  const inputFiles = inputs.map((o) => o.key);
  const dataFiles = inputFiles.filter((k) => DATA_EXT.test(k));

  const p = await plan(
    models.fast,
    {
      title: lab.info.title,
      memory,
      dataFiles,
      otherFiles: inputFiles.filter((k) => !DATA_EXT.test(k)),
      refCount: existingRefs?.length ?? 0,
      hasStats: Boolean(existingStats),
      latestReport: version ? `reports/v${version}/report.md` : null,
      defaultLanguage: config.report.language,
    },
    req.text,
    req.user,
    progress,
  );
  await lab.disk.putJson(`runs/${runId}/plan.json`, { request: req, plan: p });

  let summary: string;
  let refs = existingRefs ?? [];
  let researchSummary: string;
  let analysis: AnalysisOutput | null = null;
  const files: string[] = [];
  let reportVersion: number | null = null;
  let reviewed: WriteResult['review'];

  try {
    if (p.intent === 'ask-memory') {
      summary = p.answer || '(no answer)';
    } else {
      const fromYear = p.fromYear ?? config.research.defaultFromYear;
      const [r, a] = await Promise.all([
        p.needResearch
          ? research(
              models.fast,
              {
                topic: p.topic,
                queriesEn: p.queriesEn,
                queriesId: p.queriesId,
                fromYear,
                maxRefs: p.maxRefs ?? config.research.maxRefs,
                language: p.language,
                existing: p.intent === 'research' ? refs : [],
                mailto: config.research.mailto,
                openalexApiKey: deps.openalexApiKey,
              },
              progress,
            )
          : null,
        p.needAnalysis
          ? analyze(
              models.smart,
              lab.disk,
              { goal: p.analysisGoal, topic: p.topic, dataFiles, language: p.language },
              progress,
            )
          : null,
      ]);

      if (r) {
        refs = r.refs;
        researchSummary = r.summary;
        await saveResearch(lab, r);
        files.push('research/references.bib');
      } else {
        researchSummary = (await lab.disk.getText('research/notes.md')) ?? '';
      }

      if (a) {
        analysis = a;
        await lab.disk.putFile('analysis/summary.md', a.summary + '\n');
      } else if (existingStats) {
        const charts = existingStats.charts ?? [];
        analysis = {
          stats: existingStats,
          charts,
          summary: (await lab.disk.getText('analysis/summary.md')) ?? '',
        };
      }

      if (p.needReport) {
        const previous =
          p.intent === 'revise' && version
            ? await lab.disk.getText(`reports/v${version}/report.md`)
            : null;
        const report = await write(
          models.smart,
          {
            title: p.title,
            topic: p.topic,
            language: p.language,
            instructions: p.writerInstructions,
            refs,
            researchSummary,
            stats: analysis?.stats ?? null,
            analysisSummary: analysis?.summary ?? '',
            charts: analysis?.charts ?? [],
            facts: memory.facts,
            decisions: memory.decisions,
            previousReport: previous,
          },
          progress,
          config.report.review ? models.fast : undefined,
        );
        reviewed = report.review;
        reportVersion = version + 1;
        const dir = `reports/v${reportVersion}`;
        await lab.disk.putFile(`${dir}/report.md`, report.markdown);
        if (report.review) await lab.disk.putJson(`${dir}/review.json`, report.review);
        progress.report('writer', 'Rendering DOCX in Archil…');
        const render = await lab.disk.exec(
          `python3 .fuenzer/render_docx.py ${dir}/report.md ${dir}/report.docx`,
          {
            python: true,
          },
        );
        progress.record({
          agent: 'writer',
          type: 'exec',
          tool: 'render_docx',
          ms: render.ms,
          exitCode: render.exitCode,
        });
        if (render.exitCode !== 0)
          throw new Error(`DOCX rendering failed: ${render.stderr.slice(-400)}`);
        files.unshift(`${dir}/report.docx`, `${dir}/report.md`);
      }
      if (analysis && (p.needAnalysis || p.intent === 'analyze'))
        files.push(...analysis.charts.map((c) => c.file));

      summary = buildSummary(p, refs.length, analysis, reportVersion, researchSummary, {
        missingData: dataFiles.length === 0 && wantsAnalysis(req.text, p),
        review: reviewed,
      });
    }

    await updateMemory(lab.disk, { facts: p.memoryFacts, decisions: p.memoryDecisions });
  } finally {
    await logConversation(lab.disk, {
      platform: req.platform,
      user: req.user,
      text: req.text,
      intent: p.intent,
      runId,
    });
    await lab.disk.putFile(
      `runs/${runId}/trace.jsonl`,
      progress.trace.map((t) => JSON.stringify(t)).join('\n') + '\n',
    );
  }

  return {
    runId,
    plan: p,
    summary,
    files: [...new Set(files)],
    reportVersion,
    refs: refs.length,
    execCount: lab.disk.execCount - startExec,
    tokens: { input: progress.inputTokens, output: progress.outputTokens },
  };
}

/** The user asked for data analysis (in words or via the plan), whether or not data exists. */
export function wantsAnalysis(text: string, p: Pick<Plan, 'intent'>): boolean {
  return (
    p.intent === 'analyze' ||
    p.intent === 'full' ||
    /analis|analy[sz]|statisti|regres|korelasi|correlat|dataset|\bdata\b/i.test(text)
  );
}

export function buildSummary(
  p: Plan,
  refCount: number,
  analysis: AnalysisOutput | null,
  version: number | null,
  researchSummary: string,
  opts: { missingData?: boolean; review?: { fixed: number; unmatched: string[] } } = {},
): string {
  const id = p.language === 'id';
  const lines: string[] = [];
  if (version)
    lines.push(
      id
        ? `📄 Laporan v${version} siap: "${p.title}"`
        : `📄 Report v${version} ready: "${p.title}"`,
    );
  if (p.needResearch)
    lines.push(
      id ? `🔎 ${refCount} referensi terverifikasi DOI` : `🔎 ${refCount} DOI-verified references`,
    );
  if (analysis && p.needAnalysis) {
    lines.push(
      id
        ? `📊 ${analysis.charts.length} grafik dari analisis data`
        : `📊 ${analysis.charts.length} charts from the data analysis`,
    );
  }
  if (version && opts.review) lines.push(reviewLine(opts.review, p.language));
  if (!version && p.needAnalysis && analysis?.summary) lines.push('', analysis.summary);
  if (!version && p.intent === 'research' && researchSummary) lines.push('', researchSummary);
  if (opts.missingData) {
    lines.push(
      '',
      id
        ? '⚠️ Belum ada data di Lab ini, jadi analisis data dilewati. Unggah CSV/XLSX ke chat (sebagai file), lalu minta lagi, mis.: /ask analisis datanya.'
        : '⚠️ This Lab has no data yet, so the data analysis was skipped. Upload a CSV/XLSX to the chat (as a file), then ask again, e.g. /ask analyse the data.',
    );
  }
  return lines.join('\n');
}
