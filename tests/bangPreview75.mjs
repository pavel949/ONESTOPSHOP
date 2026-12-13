import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const dir = resolve(process.argv[2]);
const html = readFileSync(dir + '/Bang-Tao.html', 'utf8');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
try {
  for (const width of [390, 1440]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 1050 },
      locale: 'ru-RU',
    });
    const errors = [];
    p.on('pageerror', (e) => {
      console.error(e.message.slice(0, 100));
      errors.push(e.name);
    });
    await p.context().setOffline(true);
    p.setDefaultTimeout(6000);
    await p.setContent(html, {timeout:60000});
    let total = 0;
    for (const [i, name, count] of [
      [0, 'homes', 8],
      [1, 'dining', 5],
      [2, 'flowers', 6],
    ]) {
      await p.locator('nav button').nth(i).click();
      const cards = p.locator('[data-guide] > div > button');
      assert.equal(await cards.count(), count);
      await p.locator('[data-guide] img').evaluateAll((list) =>
        Promise.all(
          list.map((img) => {
            img.loading = 'eager';
            return img.decode();
          }),
        ),
      );
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await p.screenshot({
        path: dir + '/' + name + '-' + width + '.jpg',
        quality: 85,
        fullPage: true,
      });
      for (let j = 0; j < count; j++) {
        await cards.nth(j).click();
        const modal = p.locator('dialog');
        await modal.waitFor();
        const n = Number(
          (await modal.locator('[aria-live]').allTextContents())[0]?.split(
            '/',
          )[1] || 1,
        );
        for (let k = 0; k < n; k++) {
          await modal.locator('img').evaluate((img) => img.decode());
          total++;
          if (k + 1 < n) await p.keyboard.press('ArrowRight');
        }
        assert.ok(
          await modal.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
        );
        await p.keyboard.press('Escape');
      }
      console.log(width, name, count, total);
    }
    assert.equal(total, 98);
    await p.locator('input[type=search]').fill('Andromeda');
    assert.equal(await p.locator('[data-guide] > div > button').count(), 1);
    for (let index = 1; index <= 8; index++) {
      await p.locator('select').selectOption({ index });
      assert.match(await p.locator('textarea').inputValue(), /Phuket/);
    }
    await p.getByRole('button', { name: 'EN', exact: true }).click();
    assert.equal(await p.locator('html').getAttribute('lang'), 'en');
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}
