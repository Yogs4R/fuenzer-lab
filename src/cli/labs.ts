import type { Command } from 'commander';
import pc from 'picocolors';
import { listLabs } from '../core/labs.js';

export function registerLabs(program: Command): void {
  const labs = program.command('labs').description('Manage Labs');
  labs
    .command('list')
    .description('List Labs known to this machine')
    .action(async () => {
      const all = await listLabs();
      if (all.length === 0) {
        console.log('No Labs yet. Create one with `fuenzer-lab run "<question>"`.');
        return;
      }
      for (const l of all) {
        console.log(
          `${pc.bold(l.id)}  ${l.title}  ${pc.dim(`${l.diskId} · ${l.created.slice(0, 10)}`)}`,
        );
      }
    });
}
