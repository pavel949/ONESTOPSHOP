import { mobileRun } from './mobileHarness.mjs';
import assert from 'node:assert/strict';
await mobileRun(async (p, base) => {
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => console.log(e.message));
  await p.goto(base + '/tests/calendar101.html?lang=ru');
  const scope = p.getByLabel('Область календаря');
  await scope.selectOption('room');
  await p.getByRole('button', { name: 'Следующий месяц' }).tap();
  const days = p.locator('button[data-night]:not([data-night=booked],[data-night=blocked])');
  await days.nth(1).tap();
  await days.nth(4).tap();
  await p.getByLabel('Сезон', { exact: true }).selectOption('shoulder');
  await p.getByLabel('Расчёт цены').selectOption('pct');
  await p.getByLabel(/К сезонной цене/).fill('25');
  await p.getByLabel(/От 7 ночей/).fill('12');
  await p.getByRole('button', { name: 'Цена', exact: true }).tap();
  const count = () => p.locator('button[data-night=override]').count();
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
  await days.nth(9).tap();
  await p.getByLabel('Валюта тарифа').selectOption('THB');
  await p.getByLabel('За ночь, THB').fill('5500.25');
  await p.getByLabel('Повторять тариф ежегодно').check();
  await p.getByRole('button', { name: 'Цена', exact: true }).tap();
  await p.getByText(/5500.25 ฿/).waitFor();
  for (let i = 0; i < 12; i++)
    await p.getByRole('button', { name: 'Следующий месяц' }).tap();
  assert.equal(await count(), 1);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    360,
  );
  await p.locator('button[data-night=override]').first().focus();
  await p.getByText(/5,500.25 ฿/).first().waitFor();
  await p.screenshot({ path: '/tmp/rates102.png', fullPage: true });
  await p.getByRole('button', { name: 'Сегодня', exact: true }).tap();
  console.log('PASS mobile calendar range, room, reset, today');
});
