// Visual review (design-and-voice §11 item 5): screenshots of the main guest screens at 390 and 1440 px,
// in Russian and English, from the Vite dev server with bundled preview data. No Firebase project, no network writes.
// Usage: CHROMIUM_PATH=… npx tsx scripts/screens.mts [outDir]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const out = process.argv[2] || 'screens';
const PORT = Number(process.env.SCREENS_PORT || 5198);
process.env.VITE_CATALOG_PREVIEW = 'true';
const { createServer } = await import('vite');
const server = await createServer({ server: { host: 'localhost', port: PORT, strictPort: true, watch: null, hmr: false } });

// One entry per guest market and help surface. Paths follow src/domain/marketHubs.ts.
export const pages: [string, string][] = [
  ['home', '/'],
  ['stays', '/phuket/real-estate'],
  ['rentals', '/phuket/real-estate/rentals'],
  ['buy', '/phuket/real-estate/sale'],
  ['experiences', '/phuket/experiences'],
  ['tours', '/phuket/experiences/tours'],
  ['services', '/phuket/services'],
  ['transfers', '/phuket/services/transfers'],
  ['help', '/?tab=situations&dest=phuket'],
  ['sos', '/phuket/sos'],
  ['relocation', '/?tab=relocation&dest=phuket'],
  ['partner', '/?tab=become-partner&dest=phuket'],
];
const widths = [390, 1440];
const langs = ['ru', 'en'];

mkdirSync(out, { recursive: true });
let failed = 0;
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
try {
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    for (const lang of langs) {
      for (const [name, path] of pages) {
        const url = `http://localhost:${PORT}${path}${path.includes('?') ? '&' : '?'}lang=${lang}`;
        try {
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
          await page.waitForLoadState('networkidle', { timeout: 3_000 }).catch(() => undefined);
          await page.waitForTimeout(800);
          await page.screenshot({ path: join(out, `${name}-${lang}-${width}.jpg`), quality: 70, fullPage: true, animations: 'disabled' });
        } catch (error) {
          failed++;
          console.error('screens: could not capture', url, String(error).slice(0, 200));
        }
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`screens: ${pages.length * widths.length * langs.length - failed} captured, ${failed} failed, in ${out}`);
process.exit(0);
