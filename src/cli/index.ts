import { Command } from 'commander';
import pkg from '../../package.json' with { type: 'json' };

const program = new Command();

program.name('fuenzer-lab').description(pkg.description).version(pkg.version, '-v, --version');

// Subcommands (onboard, doctor, gateway, run, labs, service) are added in D1–D3.
// See docs/ARCHITECTURE.md §3 and docs/PLANNING.md §2.

await program.parseAsync(process.argv);
