// Start Vite on port 24945, then run node tests/calendarLayout.mjs chromium firefox webkit.
import { chromium, webkit, firefox } from 'playwright';
import assert from 'node:assert/strict';
const base = process.env.TEST_ORIGIN || 'http://localhost:24945';
const engines = process.argv.slice(2);
for (const name of engines.length ? engines : ['chromium']) {
  const b = await { chromium, webkit, firefox }[name].launch(
    name === 'chromium'
      ? { executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' }
      : {},
  );
  try {
    for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
      const p = await b.newPage({
        viewport: { width, height: 850 },
        hasTouch: width <= 768,
        isMobile: name !== 'firefox' && width <= 430,
        locale: 'ru-RU',
      });
      await p.route('**/*', (r) =>
        r
          .request()
          .url()
          .startsWith(base + '/')
          ? r.continue()
          : r.abort(),
      );
      p.setDefaultTimeout(20000);
      for (const mode of ['host', 'guest']) {
        await p.goto(base + '/tests/calendar101.html?lang=ru&' + mode);
        await p.getByRole('button', { name: 'Следующий месяц' }).click();
        const cells = p.locator('button[aria-pressed][title]');
        await cells.nth(2).click();
        await cells.nth(5).click();
        await p.evaluate(() => document.fonts.ready);
        const result = await p.evaluate(() => [
          document.documentElement.scrollWidth,
          document.fonts.check('600 16px "Golos Text Variable"', 'Календарь'),
          document.querySelectorAll('button[aria-pressed=true][title]').length,
          [...document.querySelectorAll('.calendar-rate')].filter(
            (el) => el.scrollWidth > el.clientWidth + 1,
          ).length,
        ]);
        console.log(name, width, mode, ...result);
        assert.deepEqual(result, [width, true, 4, 0]);
        if (process.env.SHOTS)
          await p.screenshot({
            animations: 'disabled',
            path: process.env.SHOTS + '/' + name + width + mode + '.png',
          });
      }
      await p.close();
    }
  } finally {
    await b.close();
  }
}
