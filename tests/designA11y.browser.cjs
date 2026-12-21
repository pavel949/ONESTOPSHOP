// Design-and-voice §10 / §12 items 7, 17, 31: skip link, focus and scroll on level change, no horizontal overflow.
const assert = require('node:assert/strict');
const app = require('express')(), {chromium} = require('playwright');
app.use(require('express').static('dist'));
app.use((req, res) => req.url.startsWith('/api/') ? res.sendStatus(503) : res.sendFile(process.cwd() + '/dist/index.html'));
const server = app.listen(0, '127.0.0.1');
;(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM_PATH, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    for (const [width, lang] of [[390, 'ru'], [1440, 'en']]) {
      const p = await b.newPage({viewport: {width, height: width === 390 ? 844 : 900}, isMobile: width < 640, hasTouch: width < 640});
      p.setDefaultTimeout(20000);
      await p.route('**/*', r => ['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.fallback());
      await p.goto(base + '/?lang=' + lang + '&dest=phuket&tab=home');
      await p.locator('#main').waitFor();
      // 1. The skip link is the first tab stop and becomes visible.
      await p.keyboard.press('Tab');
      const skip = p.locator('[data-skip-link]');
      assert.equal(await p.evaluate(() => document.activeElement?.hasAttribute('data-skip-link')), true, 'skip link is first in tab order');
      assert.equal(await skip.isVisible(), true, 'skip link is visible on focus');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(200);
      assert.equal(await p.evaluate(() => {const m = document.getElementById('main'); return m === document.activeElement || m?.contains(document.activeElement);}), true, 'Enter moves focus into main');
      // 2. Level change without reload (SPA): starts at the top with focus on the new H1.
      await p.goto(base + '/?lang=' + lang + '&dest=phuket&tab=home');
      await p.locator('#main h1').waitFor();
      await p.evaluate(() => window.scrollTo(0, 900));
      await p.locator('#main button', {hasText: lang === 'ru' ? 'Трансферы' : /Transfers/}).first().click();
      await p.waitForFunction(() => document.activeElement?.tagName === 'H1', null, {timeout: 5000});
      const after = await p.evaluate(() => ({y: window.scrollY, head: document.activeElement?.textContent?.trim(), inMain: !!document.activeElement?.closest('#main')}));
      assert.equal(after.y, 0, 'level change starts at the top');
      assert.equal(after.inMain, true, 'focus stays inside main');
      assert.ok(after.head && after.head.length > 2, 'the new page heading receives focus');
      // 3. No horizontal overflow on every audited route at this width.
      for (const path of ['/?tab=home', '/?tab=stays', '/?tab=services&svc=transfer', '/?tab=experiences', '/?tab=investments']) {
        await p.goto(base + path + '&lang=' + lang + '&dest=phuket');
        await p.locator('#main').waitFor();
        await p.waitForTimeout(300);
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, `${path} overflows by ${overflow}px at ${width}`);
      }
      await p.close();
      console.log('passed', width, lang);
    }
  } finally {
    await b.close();
    server.close();
  }
})().catch(e => { console.error(e); server.close(); process.exit(1); });
