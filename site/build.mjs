// Builds the static site into dist/ for Cloudflare Pages:
// Tailwind CSS (minified), the page, its scripts and assets, plus /install.sh from the repo root.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const dist = join(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

execFileSync(
  process.execPath,
  [
    join(root, 'node_modules', 'tailwindcss', 'lib', 'cli.js'),
    '-c',
    join(root, 'tailwind.config.cjs'),
    '-i',
    join(src, 'input.css'),
    '-o',
    join(dist, 'styles.css'),
    '--minify',
  ],
  { stdio: 'inherit', cwd: root },
);

for (const file of ['index.html', 'privacy.html', 'tos.html', 'main.js', 'i18n.js'])
  cpSync(join(src, file), join(dist, file));
cpSync(join(src, 'assets'), join(dist, 'assets'), { recursive: true });

const installer = join(root, '..', 'install.sh');
if (!existsSync(installer)) throw new Error('install.sh not found at the repo root');
cpSync(installer, join(dist, 'install.sh'));

writeFileSync(
  join(dist, '_headers'),
  `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/install.sh
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=300

/assets/*
  Cache-Control: public, max-age=604800
`,
);
writeFileSync(join(dist, '_redirects'), '/install /install.sh 302\n');

console.log('Built site/dist');
