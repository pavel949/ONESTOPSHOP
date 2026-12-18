import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({
  cacheDir: '/tmp/oss-phuket-78-cache',
  server: { host: '127.0.0.1', port: 5408, strictPort: true, hmr: false },
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
try {
  const base = 'http://127.0.0.1:5408';
  const page = await browser.newPage({
    locale: 'ru-RU',
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  });
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort(),
  );
  page.on('pageerror', (e) => console.error(e.message));
  const cards = page.locator('[data-service-reference]');
  for (const [path, count] of [
    ['car-rental', 3],
    ['fast-track', 2],
    ['legal', 2],
    ['flowers', 2],
    ['visas', 2],
    ['transfers', 2],
  ]) {
    await page.goto(base + '/phuket/services/' + path + '?lang=ru', {
      waitUntil: 'domcontentloaded',
    });
    await cards.first().waitFor({ timeout: 30000 });
    assert.equal(await cards.count(), count, path);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.doesNotMatch(
      await page.locator('[data-phuket-directory]').innerText(),
      /https?:|@|\+66/,
    );
    console.log('PASS', path, count);
  }
  await page.getByLabel('Поиск услуг', { exact: true }).fill('Bang Tao');
  const row = page.locator('[data-service-reference=hkt_ref_airport]');
  await row.waitFor();
  assert.equal(await cards.count(), 1);
  await row.getByText('Уточнить условия').click();
  await page.getByText('Заявка консьержу', { exact: true }).first().waitFor();
  assert.ok(
    await page
      .locator('input')
      .evaluateAll((inputs) =>
        inputs.some((i) => i.value.includes('пляж Банг-Тао')),
      ),
  );
  console.log('PASS search and selected enquiry');
} finally {
  await browser.close();
  await server.close();
}
