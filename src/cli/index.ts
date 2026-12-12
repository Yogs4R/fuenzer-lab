import { Command } from 'commander';
import pkg from '../../package.json' with { type: 'json' };
import { registerLabs } from './labs.js';
import { registerRun } from './run.js';

const program = new Command();

program.name('fuenzer-lab').description(pkg.description).version(pkg.version, '-v, --version');

registerRun(program);
registerLabs(program);
// onboard, doctor, gateway, service: D2–D3 (docs/PLANNING.md §2).

await program.parseAsync(process.argv);
