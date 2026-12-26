import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';

const base = process.env.E2E_BASE_URL || 'http://localhost:5199';
const origin = new URL(base).origin;
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname));

test('Lifestyle deep links, destination isolation, keyboard and back on phone and desktop', async () => {
  const browser = await chromium.launch({
    executablePath: process.env.E2E_CHROMIUM || undefined,
    args: ['--disable-background-networking', '--no-proxy-server',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
  });
  try {
    for (const width of [360, 390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      try {
        await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        const page = await context.newPage();
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        const open = async (path: string) => {
          const response = await page.goto(origin + path);
          assert.equal(response?.status(), 200, path);
          await page.getByRole('heading', { level: 1 }).waitFor();
          assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1, path);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path + ': horizontal scroll');
          assert.equal(await page.locator('dialog.guide-library[open]').count(), 0);
        };
        await open('/lifestyle?lang=en');
        // /lifestyle is the Phuket edition, without an island selection step.
        await page.getByText('Phuket guide archive', { exact:true }).waitFor();
        await page.waitForURL(url => url.pathname === '/lifestyle/phuket' && url.searchParams.get('lang') === 'en');
        await open('/lifestyle/bali?lang=en');
        assert.match(await page.getByRole('heading', { level: 1 }).innerText(), /Bali/i);
        assert.doesNotMatch(await page.getByRole('main').innerText(), /Choosing a Phuket school|Bangtao|Layantara|\bTHB\b/i);
        await open('/?tab=home&dest=phuket&lang=en');
        // Guide cards open one guide; the magazine link opens the edition itself.
        const magazine = page.locator('a[href^="/lifestyle/phuket"]:not([href*="read="]):visible').first();
        await magazine.click();
        await page.waitForURL(url => url.pathname === '/lifestyle/phuket' && url.searchParams.get('lang') === 'en');
        // From the home it lands on the guides themselves; from the edition they are one tap away.
        await page.locator('#lifestyle-library').getByRole('textbox', { name: 'Search guides' }).waitFor();
        await open('/lifestyle/phuket?lang=en');
        const archive = page.locator('details').filter({has:page.locator('summary', {hasText:'Phuket guide archive'})});
        await archive.locator('summary').click();
        const search = page.locator('#lifestyle-library').getByRole('textbox', { name: 'Search guides' });
        await search.fill('school');
        const title = page.locator('#lifestyle-library').getByText('Choosing a Phuket school before signing a lease', { exact:true }).first();
        await title.waitFor();
        const card = title.locator('xpath=ancestor-or-self::*[self::a or self::button][1]');
        await card.focus();
        await card.press('Enter');
        await page.waitForURL(url => url.searchParams.has('read') && url.pathname==='/lifestyle/phuket');
        const deep = new URL(page.url());
        await title.waitFor();
        assert.equal(await page.locator('dialog.guide-library[open]').count(), 0);
        await page.goBack();
        await search.waitFor();
        assert.equal(await search.inputValue(), 'school');
        await open(deep.pathname + deep.search);
        await page.locator('#lifestyle-library').waitFor();
        await title.waitFor();
        // Existing bookmarks still reach the old reader while the new primary entry is a page.
        await page.goto(origin + '/?dest=phuket&lang=en&read=phuket-school-shortlist');
        const legacyDialog = page.locator('dialog.guide-library[open]');
        await legacyDialog.waitFor();
        await legacyDialog.getByText('Choosing a Phuket school before signing a lease', { exact: true }).first().waitFor();
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
});

test('production serves Lifestyle route metadata and does not steal canonical guide routes', { skip: !process.env.E2E_PRODUCTION }, async () => {
  for (const path of ['/lifestyle','/lifestyle/phuket','/lifestyle/bali']) {
    const response = await fetch(origin + path, { redirect: 'manual' });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /<title>[^<]*Lifestyle[^<]*<\/title>/i, path);
    assert.match(html, /rel=["']canonical["']/i, path);
    assert.ok(html.includes(path === '/lifestyle' ? '/lifestyle/phuket' : path), path);
  }
  const guides = await fetch(origin + '/phuket/guides');
  if (guides.status === 503 && !process.env.E2E_GUIDE_FIXTURE) {
    // Offline local production may have no publishing DB. Verify the request reaches the owner
    // route, not SPA fallback (200) or notFound (404).
    assert.equal(guides.headers.get('Retry-After'), '60');
    assert.match(await guides.text(), /Не удалось загрузить гиды/);
  } else {
    assert.equal(guides.status, 200);
    assert.match(await guides.text(), /canonical[^>]+\/phuket\/guides/i);
  }
  const junk = await fetch(origin + '/lifestyle/not-a-destination');
  assert.equal(junk.status, 404);
  assert.match(junk.headers.get('X-Robots-Tag') || '', /noindex/i);
});
