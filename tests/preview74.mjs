// Run only against local demo-onestop emulators with VITE_CATALOG_PREVIEW=true.
import { mobileRun } from './mobileHarness.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
assert.equal(process.env.VITE_CATALOG_PREVIEW, 'true');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const out = 'docs/commercial-launch-audit/evidence/74/after';
await mkdir(out, { recursive: true });
const pages = {
  'real-estate': ['rentals', 'new-developments', 'resale', 'developers'],
  experiences: ['yachts', 'tours', 'restaurants', 'shows'],
  services: [
    'car-rental',
    'fast-track',
    'flowers',
    'legal',
    'visas',
    'transfers',
  ],
};
await mobileRun(async (mobile, base) => {
  const desktop = await mobile
    .context()
    .browser()
    .newContext({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: 'block',
      locale: 'ru-RU',
    });
  await desktop.route('**/*', (r) =>
    [base, 'http://127.0.0.1:8585', 'http://127.0.0.1:9595'].includes(
      new URL(r.request().url()).origin,
    )
      ? r.continue()
      : r.abort(),
  );
  const results = [];
  await Promise.all(
    [mobile, await desktop.newPage()].map(async (p) => {
      const width = p.viewportSize().width;
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.name));
      for (const [hub, names] of Object.entries(pages))
        for (const name of names) {
          const path = '/phuket/' + hub + '/' + name;
          errors.length = 0;
          await p.goto(base + path + '?lang=ru', {
            waitUntil: 'domcontentloaded',
          });
          await p.locator('main h1').first().waitFor({ timeout: 45000 });
          await p.waitForTimeout(620);
          const report = await p.evaluate(() => ({
            path: location.pathname,
            overflow: document.documentElement.scrollWidth - innerWidth,
            active:
              document.querySelector(
                'main nav[aria-label="Разделы каталога"] [aria-pressed=true]',
              )?.textContent || null,
            h1: document.querySelector('main h1')?.innerText,
            fields: [...document.querySelectorAll('main input,main select')]
              .filter((i) => i.getClientRects().length)
              .map(
                (i) =>
                  i.getAttribute('placeholder') ||
                  i.getAttribute('aria-label') ||
                  i.type,
              ),
          }));
          await p.screenshot({
            path: out + '/' + name + '-' + width + '.jpg',
            quality: 65,
            animations: 'disabled',
          });
          console.log(
            width,
            name,
            report.path,
            report.overflow,
            report.active,
            (await p.locator('main').innerText())
              .replace(/\n/g, ' ')
              .slice(0, 690),
          );
          results.push({
            width,
            requested: path,
            ...report,
            errors: errors.slice(),
          });
        }
    }),
  );
  await writeFile(
    out + '/results.json',
    JSON.stringify(
      results.sort((a, b) => a.width - b.width),
      null,
      2,
    ),
  );
  assert.equal(results.length, 28);
  assert.equal(
    results.filter(
      (x) =>
        x.errors.length || x.overflow || x.requested !== x.path || !x.active,
    ).length,
    0,
  );
});
