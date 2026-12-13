import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'src/cli/index.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  clean: true,
  sourcemap: true,
  // Keep `node:` imports: `node:sqlite` has no bare `sqlite` alias.
  removeNodeProtocol: false,
  banner: { js: '#!/usr/bin/env node' },
});
