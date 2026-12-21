import { preview } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const server = await preview({
  configFile: false,
  preview: { port: 5366, host: '127.0.0.1', strictPort: true },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
try {
  const base = 'http://127.0.0.1:5366';
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    locale: 'ru-RU',
    serviceWorkers: 'block',
  });
  await p.route('**/*', (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.name));
  for (const [path, section, count] of [
    ['experiences/restaurants', 'dining', 5],
    ['services/flowers', 'flowers', 6],
    ['real-estate/new-developments', 'homes', 8],
  ]) {
    await p.goto(base + '/phuket/' + path + '?lang=ru', {
      waitUntil: 'domcontentloaded',
    });
    const cards = p.locator('[data-guide=' + section + '] > div > button');
    await cards.first().waitFor({ timeout: 12000 });
    assert.equal(await cards.count(), count);
    for (let i = 0; i < count; i++) {
      await cards.nth(i).click();
      await p.locator('dialog img').evaluate((i) => i.decode());
      const dialog = p.locator('dialog');
      assert.ok(
        (await dialog.innerText()).includes('WhatsApp — без регистрации'),
      );
      if (section === 'homes')
        assert.match(await dialog.innerText(), /Застройщик|Оператор/);
      assert.doesNotMatch(
        await p.locator('body').innerText(),
        /доходност|\bROI\b|\byield\b/i,
      );
      await p.keyboard.press('Escape');
    }
    console.log('PASS built', section, count);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
