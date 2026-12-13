// Renders og/og.html to src/assets/og-image.png (1200×630) with Playwright.
// Run from site/: node og/render.mjs (needs Playwright and network access for Google Fonts).
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// Playwright is not a site dependency: use a global install (NODE_PATH=$(npm root -g)).
const { chromium } = createRequire(import.meta.url)('playwright');
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
const browser = await chromium.launch({ proxy });
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
  ignoreHTTPSErrors: true,
});
await page.goto(pathToFileURL(join(here, 'og.html')).href, { waitUntil: 'networkidle' });
await page.evaluate('document.fonts.ready');
await page.screenshot({ path: join(here, '..', 'src', 'assets', 'og-image.png'), type: 'png' });
await browser.close();
console.log('Wrote src/assets/og-image.png');
