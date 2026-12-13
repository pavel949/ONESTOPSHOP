// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const db = getFirestore(app);
  await db.doc('appMeta/seedState').set({ seeded: true });
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(45000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('pageerror', e.name);
    });
    const open = async (tab) => {
      await p.goto(base + '/?lang=ru&tab=' + tab, {
        waitUntil: 'domcontentloaded',
      });
      await p.locator('header button').first().waitFor({ timeout: 40000 });
    };
    for (const tab of [
      'home',
      'stays',
      'services',
      'experiences',
      'investments',
    ]) {
      await open(tab);
      await p.locator('main').waitFor();
      for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(width === 360 ? 1500 : 350);
        await p.evaluate(() =>
          window.scrollTo({ top: 0, behavior: 'instant' }),
        );
        if ([360, 1440].includes(width))
          await p.screenshot({ path: '/tmp/v99' + tab + width + '.png' });
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          tab + width,
        );
      }
      if (tab === 'home') {
        await p.locator('#hero-search-query').fill('Nothing100XYZ');
        const discovery = p
          .locator('[data-discover]')
          .filter({ hasText: 'Посмотрите также' });
        await discovery.locator('img').first().waitFor();
        await p.setViewportSize({ width: 360, height: 900 });
        await discovery.screenshot({ path: '/tmp/empty100home360.png' });
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      } else {
        const search = p
          .getByPlaceholder(
            {
              services: /Найти услугу/,
              experiences: /Катамаран, гольф/,
              investments: /Номер, название/,
              stays: /Район, название/,
            }[tab],
          )
          .first();
        await search.fill('Nothing100XYZ');
        const panel = p.locator('[data-discover]').first();
        await panel.getByText('Посмотрите также').waitFor();
        for (const width of [360, 1440]) {
          await p.setViewportSize({ width, height: 900 });
          await panel.scrollIntoViewIfNeeded();
          await panel
            .locator('img')
            .first()
            .evaluate((img) => img.decode());
          assert.equal(await panel.locator('img').count(), 3);
          await panel.screenshot({
            path: '/tmp/empty100' + tab + width + '.png',
          });
          assert.ok(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
        await panel.getByText('Букеты', { exact: true }).click();
        assert.equal(await search.inputValue(), 'Nothing100XYZ');
        await panel.locator('button:has(img)').first().click();
        await p.getByRole('dialog').first().waitFor();
      }
      console.log('PASS', tab);
    }
  });
} finally {
  await deleteApp(app);
}
