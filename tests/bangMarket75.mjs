import { mobileRun } from './mobileHarness.mjs';
import assert from 'node:assert/strict';
assert.equal(process.env.VITE_CATALOG_PREVIEW, 'true');
await mobileRun(async (p, base) => {
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 130)));
  for (const [path, section, count, word] of [
    ['experiences/restaurants', 'dining', 5, 'Little Roma'],
    ['services/flowers', 'flowers', 6, 'Duet'],
    ['real-estate/new-developments', 'homes', 8, 'Heritage'],
  ]) {
    await p.goto(base + '/phuket/' + path + '?lang=ru', {
      waitUntil: 'domcontentloaded',
    });
    const guide = p.locator('[data-guide=' + section + ']');
    await guide.waitFor({ timeout: 25000 });
    const cards = guide.locator('button.group');
    if(section!=='homes'){
      assert.equal(await cards.count(),3);
      await guide.getByRole('button',{name:/Показать ещё/}).tap();
    }
    assert.equal(await cards.count(), count);
    if(section==='homes'){
      await p.locator('main input[aria-label^="Поиск"]').first().fill(word);
      await cards.filter({hasText:word}).first().click();
      await p.locator('main h1').filter({hasText:word}).first().waitFor();
      await p.locator('main img').first().evaluate(i=>i.decode());
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS project page', count, word);
      continue;
    }
    await cards.first().click();
    await p.locator('dialog img').evaluate((i) => i.decode());
    await p.keyboard.press('Escape');
    await p.locator('main input[aria-label^="Поиск"]').first().fill(word);
    await p.waitForTimeout(400);
    assert.equal(await cards.count(), 1);
    assert.ok((await cards.first().textContent()).includes(word));
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log('PASS', section, count, word);
  }
  assert.deepEqual(errors, []);
});
