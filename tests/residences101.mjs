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
    for (const id of [
      'oceanstone-laguna',
      'the-title-heritage-bang-tao',
      'the-title-legendary-bang-tao',
      'capri-residence-bang-tao',
      'the-base-cherngtalay',
      'layantara-villa-resort',
    ]) {
      await open('stays&view=projects&project=' + id);
      const page = p
        .locator('main article')
        .filter({ hasText: id==='layantara-villa-resort'?'Связаться с курортом':'Предложения в комплексе' })
        .first();
      await page.locator('h1').waitFor({ timeout: 16000 });
      for (const width of [360, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        await page
          .locator('img')
          .first()
          .evaluate((img) => img.decode());
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await p.screenshot({
          path: '/tmp/' + id + width + '.png',
          fullPage: true,
        });
      }
      if(id==='layantara-villa-resort'){
        await page.locator('#layantara-calendar').waitFor()
        assert.equal(await page.locator('#layantara img').count(),8)
      }else{
      await page.getByText('Покупка', { exact: true }).click();
      await page
        .getByText(/Пока нет опубликованных предложений продажи/)
        .waitFor();
      }
      await page.locator('textarea').fill('QA');
      await page.locator('button:has(img)').first().click();
      await p.getByRole('dialog').waitFor();
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('Escape');
      console.log('PASS', id);
    }
  });
} finally {
  await deleteApp(app);
}
