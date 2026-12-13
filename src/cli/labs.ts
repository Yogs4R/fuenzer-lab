import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import * as p from '@clack/prompts';
import type { Command } from 'commander';
import pc from 'picocolors';
import { deleteLab, listLabs, openLabForRead } from '../core/labs.js';
import { closeState, getState } from '../core/state.js';
import { loadContext } from './context.js';

/** Disk folders that belong to the runtime, not to the group's work. */
const SKIP = /^(\.pylib|\.fuenzer)\//;

export function registerLabs(program: Command): void {
  const labs = program.command('labs').description('Manage Labs (one Archil disk each)');

  labs
    .command('list')
    .description('List Labs known to this machine and the chats linked to them')
    .action(async () => {
      const all = await listLabs();
      if (all.length === 0) {
        console.log('No Labs yet. Create one in chat with /lab new, or with `fuenzer-lab run`.');
        return;
      }
      const state = getState();
      for (const l of all) {
        const chats = [...new Set(state.bindingsFor(l.id).map((b) => b.platform))];
        console.log(
          `${pc.bold(l.id)}  ${l.title}  ${pc.dim(`${l.diskId} · ${l.created.slice(0, 10)} · ${chats.join(', ') || 'no chats'}`)}`,
        );
      }
      closeState();
    });

  labs
    .command('pull')
    .description('Download a Lab (reports, references, analysis, inputs, memory) to a folder')
    .argument('<lab>', 'Lab id, disk id, or title')
    .option('-o, --out <dir>', 'target folder', 'fuenzer-output')
    .action(async (ref: string, opts: { out: string }) => {
      await loadContext();
      const lab = await openLabForRead(ref);
      const target = resolve(opts.out, `lab-${lab.info.id}`);
      const objects = (await lab.disk.list('')).filter(
        (o) => !o.key.endsWith('/') && !SKIP.test(o.key),
      );
      const s = p.spinner();
      s.start(`Downloading ${objects.length} files from "${lab.info.title}"…`);
      let bytes = 0;
      for (const o of objects) {
        const data = await lab.disk.getFile(o.key);
        if (!data) continue;
        const file = join(target, o.key);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, data);
        bytes += data.length;
      }
      s.stop(
        `${pc.green('✔')} ${objects.length} files (${(bytes / 1e6).toFixed(1)} MB) → ${target}`,
      );
      closeState();
    });

  labs
    .command('delete')
    .description('Delete a Lab: its Archil disk, files and memory, and every chat link')
    .argument('<lab>', 'Lab id, disk id, or title')
    .option('-y, --yes', 'do not ask for confirmation')
    .action(async (ref: string, opts: { yes?: boolean }) => {
      await loadContext();
      const state = getState();
      const info = state.findLab(ref);
      if (!info) throw new Error(`No Lab named "${ref}". See \`fuenzer-lab labs list\`.`);
      const chats = state.bindingsFor(info.id);
      if (!opts.yes) {
        const ok = await p.confirm({
          message: `Delete Lab "${info.title}" (${info.diskId})? All files and memory on the disk are lost${chats.length ? `, and ${chats.length} chat(s) are unlinked` : ''}. Tip: \`fuenzer-lab labs pull ${info.id}\` first.`,
          initialValue: false,
        });
        if (p.isCancel(ok) || !ok) {
          console.log('Nothing deleted.');
          return;
        }
      }
      const existed = await deleteLab(info);
      console.log(
        existed
          ? `${pc.green('✔')} Deleted Lab ${info.id} and its Archil disk ${info.diskId}.`
          : `${pc.green('✔')} Forgot Lab ${info.id}; its disk ${info.diskId} was already gone.`,
      );
      closeState();
    });
}
