import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { Command } from 'commander';
import pc from 'picocolors';
import { attachTerminalProgress } from '../channels/cli.js';
import { createLab, openLab, renameLab, saveUpload } from '../core/labs.js';
import { runPipeline } from '../core/pipeline.js';
import { Progress } from '../core/progress.js';
import { loadContext } from './context.js';

interface RunOptions {
  data?: string[];
  lab?: string;
  out: string;
}

function titleFrom(question: string): string {
  const t = question.replace(/\s+/g, ' ').trim();
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
}

export function registerRun(program: Command): void {
  program
    .command('run')
    .description('Run the research team from the terminal (plan → research ‖ analysis → report)')
    .argument('<question>', 'research question or request, e.g. "Hubungan media sosial dan IPK"')
    .option('-d, --data <files...>', 'data files to upload to the Lab (CSV, XLSX, …)')
    .option('-l, --lab <name>', 'existing Lab (id or title); default: create a new Lab')
    .option('-o, --out <dir>', 'folder for downloaded results', 'fuenzer-output')
    .action(async (question: string, opts: RunOptions) => {
      const ctx = await loadContext();
      const progress = new Progress();
      const detach = attachTerminalProgress(progress);
      const started = Date.now();
      try {
        const isNew = !opts.lab;
        const lab = opts.lab
          ? await openLab(opts.lab, progress)
          : await createLab(titleFrom(question), progress);
        for (const file of opts.data ?? []) {
          const path = await saveUpload(lab, basename(file), await readFile(file));
          progress.report('system', `Uploaded ${file} → ${path}`);
        }
        const result = await runPipeline(
          lab,
          { text: question, user: process.env.USER ?? 'cli', platform: 'cli' },
          ctx.deps,
          progress,
        );
        detach();
        if (isNew && result.plan.title) await renameLab(lab, result.plan.title);

        const outDir = resolve(
          opts.out,
          `lab-${lab.info.id}`,
          result.reportVersion ? `v${result.reportVersion}` : result.runId,
        );
        await mkdir(outDir, { recursive: true });
        const saved: string[] = [];
        for (const path of result.files) {
          const data = await lab.disk.getFile(path);
          if (!data) continue;
          const target = join(outDir, basename(path));
          await writeFile(target, data);
          saved.push(target);
        }

        console.log('\n' + result.summary);
        if (saved.length) {
          console.log(pc.dim('\nSaved:'));
          for (const s of saved) console.log(`  ${s}`);
        }
        const secs = Math.round((Date.now() - started) / 1000);
        console.log(
          pc.dim(
            `\nLab ${lab.info.id} ("${lab.info.title}") · run ${result.runId} · ${secs}s · ` +
              `${result.execCount} Archil execs · ${result.tokens.input + result.tokens.output} LLM tokens`,
          ),
        );
        console.log(pc.dim(`Continue with: fuenzer-lab run "<request>" --lab ${lab.info.id}`));
      } catch (err) {
        detach();
        console.error(pc.red(`\n✖ ${err instanceof Error ? err.message : String(err)}`));
        process.exitCode = 1;
      }
    });
}
