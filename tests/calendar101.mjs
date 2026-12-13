import { mobileRun } from './mobileHarness.mjs';
import assert from 'node:assert/strict';
await mobileRun(async (p, base) => {
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => console.log(e.message));
  await p.goto(base + '/tests/calendar101.html?lang=ru');
  const scope = p.getByLabel('Область календаря');
  await scope.selectOption('room');
  await p.getByRole('button', { name: 'Следующий месяц' }).tap();
  const days = p.locator('button[title*="/ night"]');
  await days.nth(1).tap();
  await days.nth(4).tap();
  await p.getByLabel('Сезон', { exact: true }).selectOption('shoulder');
  await p.getByLabel('Расчёт цены').selectOption('pct');
  await p.getByLabel(/К сезонной цене/).fill('25');
  await p.getByLabel(/От 7 ночей/).fill('12');
  await p.getByRole('button', { name: 'Цена', exact: true }).tap();
  const count = () => p.locator('button[title*="(override)"]').count();
  assert.equal(await count(), 4);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    360,
  );
  await p.screenshot({ path: '/tmp/rates101.png', fullPage: true });
  await scope.selectOption('all');
  assert.equal(await count(), 0);
  await scope.selectOption('room');
  await days.nth(2).tap();
  await p.getByTitle('Сбросить на базовый тариф').tap();
  assert.equal(await count(), 3);
  await p.getByRole('button', { name: 'Сегодня', exact: true }).tap();
  console.log('PASS mobile calendar range, room, reset, today');
});
