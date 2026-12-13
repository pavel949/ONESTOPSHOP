import { mobileRun } from './mobileHarness.mjs';
import assert from 'node:assert/strict';
await mobileRun(async (p, base) => {
  p.setDefaultTimeout(15000);
  await p.route('**/tests/calendar101.html*', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(
      /mode:\s*['"]host['"]/,
      `mode:new URLSearchParams(location.search).has('guest')?'guest':'host',
   propertyId:'test', selectedCheckIn:'2027-01-01',
   bookings:[{id:'one',clientName:'Synthetic',status:'pending',durationUnit:'days',durationMonths:11,checkInDate:'2026-12-28',stayId:'test',unitId:'room'}]`,
    );
    await route.fulfill({ response: res, body });
  });
  const url = base + '/tests/calendar101.html?lang=ru';
  await p.goto(url);
  const bars = p.getByRole('button', { name: /Synthetic/ });
  await bars.first().waitFor();
  assert.equal(await bars.count(), 2);
  await bars.first().tap();
  await p.getByText(/28\.12\.2026 → 08\.01\.2027/).waitFor();
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    360,
  );
  await p.screenshot({ path: '/tmp/bars102.png', fullPage: true });
  await p.goto(url + '&guest');
  await p.locator('button[title=Booked]').first().waitFor();
  assert.equal(await bars.count(), 0);
  assert.equal(await p.locator('button[title*=Synthetic]').count(), 0);
  console.log('PASS host bars 360px, details, guest privacy');
});
