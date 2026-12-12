/**
 * Day-0 spike: answers the open questions in docs/ARCHITECTURE.md §12.
 *
 *   ARCHIL_API_KEY=... ARCHIL_REGION=aws-us-east-1 npm run spike
 *   npm run spike -- --keep        # keep the test disk afterwards
 *   npm run spike -- --skip-llm    # skip the createDiskTools + generateText step
 *
 * LLM step (optional): FZ_LLM_PROVIDER=openrouter|openai-compatible, FZ_LLM_API_KEY,
 * FZ_LLM_FAST_MODEL, and FZ_LLM_BASE_URL for openai-compatible.
 *
 * Uses one Archil disk (deleted at the end unless --keep) and about 12 serverless tool calls.
 * Results are printed and written to .spike/results.json (git-ignored).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as archil from 'disk';
import type { Disk, ExecResult } from 'disk';

const PY_IMAGE = 'python:3.13';
const PY_PKGS = 'pandas matplotlib scipy python-docx openpyxl';
const args = new Set(process.argv.slice(2));

type StepResult = { step: string; ok: boolean; ms: number; detail: unknown };
const results: StepResult[] = [];

async function step<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
  const start = performance.now();
  process.stdout.write(`• ${name} … `);
  try {
    const detail = await fn();
    const ms = Math.round(performance.now() - start);
    results.push({ step: name, ok: true, ms, detail });
    console.log(`ok (${ms} ms)`);
    return detail;
  } catch (err) {
    const ms = Math.round(performance.now() - start);
    const message = err instanceof Error ? err.message : String(err);
    results.push({ step: name, ok: false, ms, detail: message });
    console.log(`FAILED (${ms} ms): ${message}`);
    return undefined;
  }
}

function summarize(r: ExecResult) {
  return {
    exitCode: r.exitCode,
    stdout: r.stdout.slice(-1500),
    stderr: r.stderr.slice(-1500),
    timing: r.timing,
  };
}

/** Throws when the command exits non-zero, so the step is reported as failed. */
async function run(disk: Disk, command: string, baseImage?: string) {
  const r = await disk.exec(command, baseImage ? { baseImage } : undefined);
  const s = summarize(r);
  if (r.exitCode !== 0) throw new Error(`exit ${r.exitCode}: ${JSON.stringify(s)}`);
  return s;
}

/** Like run(), but a non-zero exit is an answer, not a failure. */
async function probe(disk: Disk, command: string, baseImage?: string) {
  return summarize(await disk.exec(command, baseImage ? { baseImage } : undefined));
}

const ANALYSIS_SCRIPT = `
import json, pandas as pd, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy import stats
from docx import Document
from docx.shared import Inches
import os
os.makedirs("analysis/charts", exist_ok=True)
os.makedirs("reports/spike", exist_ok=True)
df = pd.read_csv("inputs/test.csv")
r, p = stats.pearsonr(df["social_media_hours"], df["gpa"])
plt.scatter(df["social_media_hours"], df["gpa"])
plt.xlabel("Social media (h/day)"); plt.ylabel("GPA")
plt.savefig("analysis/charts/spike.png", dpi=120)
doc = Document(); doc.add_heading("Spike report", 1)
doc.add_paragraph(f"n={len(df)}, r={r:.3f}, p={p:.4f}")
doc.add_picture("analysis/charts/spike.png", width=Inches(5))
doc.save("reports/spike/report.docx")
out = {"n": len(df), "missing": int(df.isna().sum().sum()), "r": round(r, 3), "p": float(p)}
json.dump(out, open("analysis/stats.json", "w")); print(json.dumps(out))
`;

async function llmStep(disk: Disk) {
  const provider = process.env.FZ_LLM_PROVIDER;
  const apiKey = process.env.FZ_LLM_API_KEY;
  const modelId = process.env.FZ_LLM_FAST_MODEL;
  if (!provider || !apiKey || !modelId) {
    throw new Error(
      'set FZ_LLM_PROVIDER, FZ_LLM_API_KEY and FZ_LLM_FAST_MODEL (or pass --skip-llm)',
    );
  }
  const { generateText, isStepCount } = await import('ai');
  const { createDiskTools } = await import('@archildata/ai-sdk');

  let model;
  if (provider === 'openrouter') {
    const { createOpenRouter } = await import('@openrouter/ai-sdk-provider');
    model = createOpenRouter({ apiKey })(modelId);
  } else if (provider === 'openai-compatible') {
    const { createOpenAICompatible } = await import('@ai-sdk/openai-compatible');
    const baseURL = process.env.FZ_LLM_BASE_URL;
    if (!baseURL) throw new Error('FZ_LLM_BASE_URL is required for openai-compatible');
    model = createOpenAICompatible({ name: 'custom', apiKey, baseURL })(modelId);
  } else {
    throw new Error(`spike supports openrouter or openai-compatible, got ${provider}`);
  }

  const all = createDiskTools(disk);
  const tools = { list_files: all.list_files, read_file: all.read_file };
  const res = await generateText({
    model,
    tools,
    stopWhen: isStepCount(5),
    prompt:
      'Use the tools: list the files under inputs/, then read inputs/test.csv. ' +
      'Reply with only the CSV column names, comma-separated.',
  });
  return {
    text: res.text,
    steps: res.steps.length,
    toolCalls: res.steps.flatMap((s) => s.toolCalls.map((c) => c.toolName)),
    usage: res.totalUsage,
  };
}

async function main() {
  if (!process.env.ARCHIL_API_KEY) throw new Error('ARCHIL_API_KEY is not set');
  const region = process.env.ARCHIL_REGION ?? 'aws-us-east-1';
  if (!region.startsWith('aws-')) throw new Error(`exec needs an AWS region, got ${region}`);
  console.log(`Archil region: ${region}\n`);

  const created = await step('createDisk', () =>
    archil.createDisk({ name: `fz-spike-${Date.now().toString(36)}` }),
  );
  if (!created) return;
  const disk = created.disk;
  results.at(-1)!.detail = { id: disk.id };

  try {
    await step('getDisk (round trip)', async () => ({ id: (await archil.getDisk(disk.id)).id }));

    // Exec latency: first (cold) and second call on the default image.
    await step('exec echo (default image, 1st)', () => run(disk, 'echo ok && pwd'));
    await step('exec echo (default image, 2nd)', () => run(disk, 'echo ok'));

    // Q1: what does the default image contain?
    await step('default image: python3?', () =>
      probe(disk, 'command -v python3 && python3 --version; cat /etc/os-release | head -2'),
    );

    // Q1: python:3.13 (first use converts the image).
    await step(`${PY_IMAGE}: import packages (expect missing)`, () =>
      probe(disk, 'python3 -c "import pandas, matplotlib, scipy, docx"', PY_IMAGE),
    );
    await step(`${PY_IMAGE}: pip install --target .pylib`, () =>
      run(
        disk,
        `pip install --quiet --disable-pip-version-check --root-user-action=ignore --target .pylib ${PY_PKGS} && du -sh .pylib`,
        PY_IMAGE,
      ),
    );
    await step(`${PY_IMAGE}: import from .pylib`, () =>
      run(
        disk,
        `PYTHONPATH=.pylib python3 -c "import pandas, matplotlib, scipy, docx; print(pandas.__version__, matplotlib.__version__, scipy.__version__)"`,
        PY_IMAGE,
      ),
    );

    // Q2: upload a Buffer, read it back, and see it from exec.
    const csv = await readFile(new URL('../examples/survey.csv', import.meta.url));
    await step('putObject inputs/test.csv', () => disk.putObject('inputs/test.csv', csv));
    await step('getObject round trip', async () => {
      const back = await disk.getObject('inputs/test.csv');
      if (Buffer.compare(Buffer.from(back), csv) !== 0) throw new Error('content differs');
      return { bytes: back.byteLength, type: back.constructor.name };
    });
    await step('exec sees uploaded file', () => run(disk, 'wc -l inputs/test.csv'));

    // End to end: script written as a file, then run (pandas + chart + DOCX).
    await step('putObject analysis script', () =>
      disk.putObject('analysis/scripts/00_spike.py', ANALYSIS_SCRIPT),
    );
    await step('exec analysis (pandas, scipy, matplotlib, python-docx)', () =>
      run(
        disk,
        'PYTHONPATH=.pylib python3 analysis/scripts/00_spike.py && ls -la analysis/charts reports/spike',
        PY_IMAGE,
      ),
    );
    await step('getObject report.docx', async () => {
      const docx = await disk.getObject('reports/spike/report.docx');
      return { bytes: docx.byteLength };
    });

    if (!args.has('--skip-llm')) await step('createDiskTools + generateText', () => llmStep(disk));
  } finally {
    if (args.has('--keep')) {
      console.log(`\nKept disk ${disk.id}`);
    } else {
      await step('delete disk', () => disk.delete());
    }
  }
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
await mkdir(new URL('../.spike/', import.meta.url), { recursive: true });
await writeFile(
  new URL('../.spike/results.json', import.meta.url),
  JSON.stringify(results, null, 2),
);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} steps ok → .spike/results.json`);
if (failed) process.exitCode = 1;
