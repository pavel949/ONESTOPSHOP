// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const db = getFirestore(app);
  await db.doc('appMeta/seedState').get(); // Wait for the emulator before starting the browser.
  await mkdir('/tmp/market60', { recursive: true });
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('error', e.name);
    });
    for (const [tab, list] of [
      ['services', ['Авто', 'Байки', 'Цветы', 'Уборка']],
      ['experiences', ['Яхты', 'Острова', 'Кулинария']],
    ]) {
      await p.goto(base + '/?lang=ru&tab=' + tab + '&demo=1');
      for (const name of list) {
        await p.getByRole('button', { name, exact: true }).first().tap();
        const section = p
          .locator('section')
          .filter({ hasText: 'Демо · заказы отключены' })
          .last();
        const cards = section.locator('article');
        await cards.first().waitFor();
        await p.waitForTimeout(400);
        await section.evaluate((s) =>
          window.scrollBy({
            top: s.getBoundingClientRect().top - 10,
            behavior: 'instant',
          }),
        );
        await cards
          .locator('img')
          .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await section.screenshot({ path: '/tmp/market60/' + name + '.png' });
        console.log(name, await cards.count());
        if (name === 'Авто') {
          await section.getByRole('spinbutton').fill('3');
          await section.getByRole('searchbox').fill('SUV');
          assert.equal(await cards.count(), 1);
          await section.getByRole('searchbox').fill('zzz');
          assert.equal(await cards.count(), 0);
          await section.getByText('Сбросить').tap();
          assert.equal(await cards.count(), 3);
        }
      }
    }
  });
} finally {
  await deleteApp(app);
}
