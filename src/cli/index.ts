import './warnings.js';
import { Command } from 'commander';
import pc from 'picocolors';
import pkg from '../../package.json' with { type: 'json' };
import { existsSync } from 'node:fs';
import { paths } from '../config/store.js';
import { classifyError, friendlyError } from '../core/errors.js';
import { registerAccess } from './access.js';
import { registerDoctor } from './doctor.js';
import { registerGateway } from './gateway.js';
import { registerLabs } from './labs.js';
import { registerOnboard, runOnboard } from './onboard.js';
import { registerRun } from './run.js';
import { registerService } from './service.js';

const program = new Command();

program.name('fuenzer-lab').description(pkg.description).version(pkg.version, '-v, --version');

registerOnboard(program);
registerDoctor(program);
registerRun(program);
registerLabs(program);
registerGateway(program);
registerAccess(program);
registerService(program);

// No command: first run → wizard, otherwise help.
program.action(async () => {
  if (!existsSync(paths.config()) && process.stdin.isTTY) await runOnboard();
  else program.help();
});

try {
  await program.parseAsync(process.argv);
} catch (e) {
  // The operator sees the real message; a hint is added when the cause is a known one.
  const kind = classifyError(e);
  console.error(pc.red(`✖ ${(e as Error).message}`));
  if (kind !== 'unknown') console.error(pc.yellow(`  ${friendlyError(e, 'en')}`));
  if (process.env.FZ_DEBUG) console.error(e);
  process.exit(1);
}
