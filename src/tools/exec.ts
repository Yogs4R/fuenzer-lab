import { tool } from 'ai';
import { z } from 'zod';
import { truncate, type LabDisk } from '../core/archil.js';

export interface RunPythonOptions {
  lab: LabDisk;
  /** Upper bound on executions per agent run, to cap Archil tool calls. */
  maxRuns: number;
  onRun?: (script: string, exitCode: number, ms: number) => void;
}

/**
 * `run_python`: save the code as analysis/scripts/NN_<name>.py on the Lab disk, then run it
 * in an Archil microVM (python:3.13 + .pylib). The script file stays for reproducibility.
 */
export async function runPythonTool(opts: RunPythonOptions) {
  const existing = await opts.lab.list('analysis/scripts/');
  let seq = existing.filter((o) => o.key.endsWith('.py')).length;
  let runs = 0;

  return tool({
    description:
      'Run a Python 3.13 script on the Lab disk (cwd = disk root). pandas, numpy, scipy, matplotlib (use the Agg backend), python-docx and openpyxl are installed. Data files are under inputs/. Returns exit code, stdout and stderr.',
    inputSchema: z.object({
      script_name: z
        .string()
        .regex(/^[a-z0-9_]{2,40}$/)
        .describe('Short snake_case name, e.g. "correlations"'),
      code: z.string().min(1).max(60_000).describe('Complete, self-contained Python script'),
      timeout_s: z.number().int().min(10).max(240).default(180),
    }),
    execute: async ({ script_name, code, timeout_s }) => {
      if (runs >= opts.maxRuns) {
        return { error: `run limit (${opts.maxRuns}) reached; finish with what you have` };
      }
      runs++;
      seq++;
      const path = `analysis/scripts/${String(seq).padStart(2, '0')}_${script_name}.py`;
      await opts.lab.putFile(path, code);
      try {
        const r = await opts.lab.exec(`python3 ${path}`, { python: true, timeoutS: timeout_s });
        opts.onRun?.(path, r.exitCode, r.ms);
        return {
          script: path,
          exitCode: r.exitCode,
          stdout: truncate(r.stdout, 8000),
          stderr: truncate(r.stderr, 4000),
        };
      } catch (err) {
        opts.onRun?.(path, -1, 0);
        return {
          script: path,
          exitCode: -1,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  });
}
