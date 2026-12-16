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
  for (const category of ['car', 'yacht']) {
    const id = 'qa-' + category;
    await db.doc('charters/' + id).set({
      id,
      category,
      destinationId: 'phuket',
      ownerId: 'qa-owner',
      approvalStatus: 'approved',
      area: 'Phuket',
      capacity: 6,
      pricePerDay: 420,
      pricePerWeek: 2400,
      image: category === 'car' ? '/demo/p00.webp' : '/demo/p08.webp',
      title: 'QA ' + category,
      specs: 'Synthetic',
      description: 'Synthetic',
    });
  }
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
    const shot = async (name, el) => {
      await el.first().waitFor();
      for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
        await p.setViewportSize({ width, height: 900 });
        await el
          .first()
          .evaluate((node) =>
            node.scrollIntoView({ block: 'center', behavior: 'instant' }),
          );
        await p.waitForTimeout(240);
        if ([360, 1440].includes(width))
          await p.screenshot({
            path: '/tmp/design98-' + name + width + '.png',
          });
        const size = await p.evaluate(
          () => document.documentElement.scrollWidth,
        );
        assert.ok(size <= width, name + ' ' + size + ' > ' + width);
        const box = await el.first().boundingBox();
        assert.ok(
          box && box.x >= -1 && box.x + box.width <= width + 1,
          name + ' clipped ' + width,
        );
      }
      console.log('PASS', name);
    };
    await open('services');
    await shot('services', p.locator('[data-service-reference]'));
    await p
      .getByRole('link', { name: 'Всё о Пхукете', exact: true })
      .first()
      .click();
    await p.locator('#guide-archive summary').click();
    const search = p.getByLabel('Поиск по гидам');
    await search.fill('Бангтао');
    await shot('guides', p.locator('#lifestyle-library button:has(img)'));
    await p.locator('#lifestyle-library button:has(img)').first().click();
    await p.getByText('← Все материалы', { exact: true }).waitFor();
    await open('services');
    await p
      .locator('[data-service-reference] button[aria-pressed]')
      .first()
      .click();
    await p.getByLabel('Открыть план поездки', { exact: true }).first().click();
    const drawer = p.locator('.trip-drawer');
    await drawer.getByRole('checkbox').first().check();
    await drawer.locator('summary').click();
    await drawer.getByText(/1\/3/).waitFor();
    await shot('cart', p.locator('.trip-drawer'));
    for (const [tab, name, selector] of [
      ['services&svc=flowers', 'flowers', '[data-guide=flowers] button.group'],
      ['services&svc=auto_rental', 'cars', '#fleet-qa-car'],
      [
        'experiences&exp=restaurants',
        'restaurants',
        '[data-guide=dining] button.group',
      ],
      ['experiences&exp=hub:yachts', 'yachts', '#fleet-qa-yacht'],
      ['experiences', 'tours', '[data-trip]'],
    ]) {
      await open(tab);
      await shot(name, p.locator(selector));
    }
  });
} finally {
  await deleteApp(app);
}
