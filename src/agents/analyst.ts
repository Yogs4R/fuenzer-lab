import type { LanguageModel } from 'ai';
import type { LabDisk } from '../core/archil.js';
import type { Progress } from '../core/progress.js';
import { runPythonTool } from '../tools/exec.js';
import { ANALYST, LANG_NAME } from './prompts.js';
import { runAgent } from './run-agent.js';

export interface Stats {
  method?: string;
  n?: number;
  missing?: string;
  results?: Record<string, unknown>;
  charts?: { file: string; caption: string }[];
  [k: string]: unknown;
}

export interface AnalysisOutput {
  stats: Stats | null;
  charts: { file: string; caption: string }[];
  summary: string;
}

export async function analyze(
  model: LanguageModel,
  lab: LabDisk,
  input: { goal: string; topic: string; dataFiles: string[]; language: 'id' | 'en' },
  progress: Progress,
): Promise<AnalysisOutput> {
  progress.report('analyst', 'Profiling the data in Archil…', 'start');
  const files = input.dataFiles.map((f) => `'${f.replace(/'/g, '')}'`).join(' ');
  const profile = await lab.exec(`python3 .fuenzer/profile_data.py ${files}`, { python: true });
  progress.record({
    agent: 'analyst',
    type: 'exec',
    tool: 'profile_data',
    ms: profile.ms,
    exitCode: profile.exitCode,
  });
  if (profile.exitCode !== 0)
    throw new Error(`Data profiling failed: ${profile.stderr.slice(-400)}`);

  const tool = await runPythonTool({
    lab,
    maxRuns: 8,
    onRun: (script, exitCode, ms) => {
      progress.record({
        agent: 'analyst',
        type: 'exec',
        tool: 'run_python',
        ms,
        exitCode,
        detail: script,
      });
      progress.report(
        'analyst',
        `${exitCode === 0 ? 'Ran' : 'Fixing'} ${script.split('/').pop()} (${(ms / 1000).toFixed(1)} s)`,
      );
    },
  });

  const result = await runAgent({
    agent: 'analyst',
    model,
    system: ANALYST,
    prompt: [
      `Research topic: ${input.topic}`,
      `Analysis goal: ${input.goal || 'Describe the data and test the relationships relevant to the topic.'}`,
      `Data profile (from analysis/profile.json):`,
      profile.stdout.slice(0, 12_000),
      `Write the final summary in ${LANG_NAME[input.language]}.`,
    ].join('\n'),
    tools: { run_python: tool },
    maxSteps: 14,
    progress,
  });

  const stats = await lab.getJson<Stats>('analysis/stats.json');
  const pngs = (await lab.list('analysis/charts/'))
    .filter((o) => o.key.endsWith('.png'))
    .map((o) => o.key);
  const declared = (stats?.charts ?? []).filter((c) => pngs.includes(c.file.replace(/^\/+/, '')));
  const charts = declared.length
    ? declared
    : pngs.map((file) => ({
        file,
        caption: file
          .split('/')
          .pop()!
          .replace(/\.png$/, '')
          .replace(/_/g, ' '),
      }));
  progress.report(
    'analyst',
    `Done: ${charts.length} charts, stats.json ${stats ? 'saved' : 'missing'}`,
    'done',
  );
  return { stats, charts, summary: result.text.trim() };
}
