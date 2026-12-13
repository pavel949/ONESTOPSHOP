import { chromium } from 'playwright';
import { preview } from 'vite';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const host = '127.0.0.1',
  port = 5486,
  base = 'http://' + host + ':' + port;
const server = await preview({
  configFile: false,
  preview: { host, port, strictPort: true },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
const results = [],
  errors = [];
try {
  const p = await browser.newPage({ locale: 'ru-RU', serviceWorkers: 'block' });
  await p.route('**/*', (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  p.on('pageerror', (e) => errors.push(e.name));
  for (const tab of [
    'home',
    'stays',
    'services',
    'experiences',
    'investments',
    'relocation',
  ]) {
    await p.goto(base + '/?lang=ru&tab=' + tab, {
      waitUntil: 'domcontentloaded',
    });
    await p.locator('h1').first().waitFor();
    await p.waitForTimeout(500);
    if (process.env.AXE_JS) await p.addScriptTag({ path: process.env.AXE_JS });
    for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await p.setViewportSize({ width, height: width < 768 ? 800 : 950 });
      await p.waitForTimeout(150);
      const row = await p.evaluate(
        async ({ width, tab }) => {
          const issues =
            window.axe && [360, 1440].includes(width)
              ? (
                  await window.axe.run(document, {
                    runOnly: {
                      type: 'tag',
                      values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'],
                    },
                  })
                ).violations.map((x) => ({
                  rule: x.id,
                  count: x.nodes.length,
                  example: x.nodes[0].target,
                }))
              : undefined;
          return {
            tab,
            width,
            overflow: document.documentElement.scrollWidth - width,
            headings: document.querySelectorAll('h1').length,
            issues,
          };
        },
        { width, tab },
      );
      results.push(row);
      if (row.issues?.length || row.overflow || row.headings !== 1)
        console.log(JSON.stringify(row));
    }
  }
  writeFileSync(
    process.env.LAYOUT_REPORT || '/tmp/layout86.json',
    JSON.stringify({ results, errors }, null, 2),
  );
  assert.deepEqual(errors, []);
  assert.ok(results.every((x) => x.overflow === 0 && x.headings === 1));
  console.log('PASS layout', results.length);
  assert.ok(
    results.every((x) => !x.issues?.length),
    'Automated accessibility findings',
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
