import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { chromium, type Browser } from 'playwright';
import { buildSeedProperties } from '../../src/data/seedCatalog';

/**
 * Browser smoke tests against the offline preview catalog (no Firebase needed).
 * Run with `npm run test:e2e` (starts the dev server itself; needs a Chromium: `npx playwright install chromium`).
 */
const BASE = process.env.E2E_BASE_URL || 'http://localhost:5199';
const PUBLIC_TABS = ['home', 'stays', 'experiences', 'services', 'relocation', 'investments'];
const MOBILE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

let browser: Browser;

before(async () => {
  // The preview falls back to its fixture catalog only when Firebase is offline.
  // Keep CI independent of live inventory and prevent requests to real services.
  const host = new URL(BASE).hostname;
  assert.ok(['localhost', '127.0.0.1'].includes(host), 'Preview tests require a local server');
  browser = await chromium.launch({
    executablePath: process.env.E2E_CHROMIUM || undefined,
    args: ['--disable-background-networking', '--no-proxy-server',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
  });
});
after(async () => {
  await browser.close();
});

async function open(page: import('playwright').Page, query: string) {
  await page.goto(`${BASE}/?${query}`);
  await page.waitForSelector('header button', { timeout: 30000 });
  await page.waitForTimeout(1500);
}

describe('public pages', () => {
  it('open without script errors, without sideways scroll and with exactly one H1 (phone)', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const tab of PUBLIC_TABS) {
      await open(page, `tab=${tab}&lang=ru`);
      const m = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        h1: document.querySelectorAll('h1').length,
      }));
      assert.equal(m.overflow, false, `${tab}: horizontal scroll`);
      assert.equal(m.h1, 1, `${tab}: expected one H1`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('the tab title follows the interface language', async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await open(page, 'tab=stays&lang=ru');
    assert.match(await page.title(), /Аренда жилья/);
    assert.doesNotMatch(await page.title(), /Stays|Experiences/);
    await open(page, 'tab=stays&lang=en');
    assert.match(await page.title(), /^Stays in/);
    await ctx.close();
  });

  it('shows three top-level markets and keeps every menu inside the phone screen', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await open(page, 'tab=home&lang=ru');
    const modes = page.locator('form:has(#hero-search-query) .intro-modes');
    await modes.getByRole('button', {name:'Везде', exact:true}).waitFor({state:'visible'});
    assert.deepEqual(await modes.getByRole('button').allTextContents().then(items=>items.map(x=>x.trim())),['Везде','Недвижимость','Впечатления','Услуги']);
    for (const name of ['Недвижимость','Впечатления','Услуги']) {
      const button = modes.getByRole('button',{name,exact:true});
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      const box = await button.boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= 391 && box.height >= 43.5, name);
    }
    await modes.getByRole('button',{name:'Везде',exact:true}).click();
    const rights = await page.$$eval('nav[aria-label] button', (els) =>
      els.filter((e) => e.getBoundingClientRect().height > 0).map((e) => Math.round(e.getBoundingClientRect().right))
    );
    assert.ok(rights.length >= 5, 'menu items present');
    assert.ok(Math.max(...rights) <= 390, `menu cut off at ${Math.max(...rights)}px`);
    await ctx.close();
  });

  it('keeps menu buttons at least 44px tall on a phone', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await open(page, 'tab=home&lang=ru');
    const heights = await page.$$eval('nav[aria-label] button', (els) =>
      els.map((e) => e.getBoundingClientRect().height).filter((h) => h > 0)
    );
    assert.ok(heights.length >= 5, 'visible menu buttons');
    for (const h of heights) assert.ok(h >= 43.5, `button only ${h}px tall`);
    await ctx.close();
  });
});

describe('project page', () => {
  const project = buildSeedProperties('e2e').find((p) => p.approvalStatus === 'approved') || buildSeedProperties('e2e')[0];

  it('shows the photos before the build status and pins contact on a phone', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await open(page, `tab=stays&project=${encodeURIComponent(project.id)}&lang=ru`);
    await page.waitForSelector('h1', { timeout: 15000 });
    const order = await page.evaluate(() => {
      const media = document.querySelector('section[aria-label*="Фото"]');
      const status = [...document.querySelectorAll('section,div')].find((e) => /Статус проекта|Состояние проекта|Стадия/.test((e as HTMLElement).innerText?.slice(0, 80) || ''));
      return { media: media?.getBoundingClientRect().top ?? -1, status: status?.getBoundingClientRect().top ?? -1 };
    });
    assert.ok(order.media >= 0, 'photo section found');
    if (order.status >= 0) assert.ok(order.media <= order.status, 'photos come first');
    const bar = await page.$('div.fixed.bottom-0 a[href*="wa.me"]');
    assert.ok(bar, 'sticky WhatsApp link');
    await ctx.close();
  });
});

describe('home page', () => {
  it('makes no unverifiable claims, shows no personal mailbox, and shows the search button on the first phone screen', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await open(page, 'tab=home&lang=ru');
    const body = await page.evaluate(() => document.body.innerText);
    assert.doesNotMatch(body, /40\+/);
    assert.doesNotMatch(body, /@ignatevestate/);
    const find = await page.getByRole('button', { name: 'Найти', exact: true }).first().boundingBox();
    assert.ok(find && find.y + find.height / 2 <= 844, `search button at y=${find?.y}`);
    await ctx.close();
  });
});

describe('search history and constraints', () => {
  it('keeps an empty or unmatched search on home and explains the next step', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      await open(page, 'tab=home&lang=ru');
      const submit = page.locator('form button[type=submit]').first();
      await submit.click();
      assert.ok(await page.getByText(/Введите хотя бы два символа/).isVisible());
      await page.locator('#hero-search-query').fill('zzzz999xyz');
      await submit.click();
      assert.ok(await page.getByText(/ничего не нашли/).isVisible());
      assert.equal(new URL(page.url()).searchParams.get('tab'), 'home');
    } finally { await page.close(); }
  });

  it('routes Bangtao to services, the largest group after separating tours from services', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      await open(page, 'tab=home&lang=ru');
      const form = page.locator('form:has(#hero-search-query)');
      await form.getByRole('button',{name:/^Даты ·/}).click();
      await form.locator('#hero-guests').selectOption('4');
      await page.locator('#hero-search-query').fill('Bangtao');
      await form.locator('button[type=submit]').click();
      await page.waitForURL(/tab=services/, {timeout:10000});
      await page.reload();
      await page.waitForFunction(() => [...document.querySelectorAll('input')].some(i=>i.value==='Bangtao'));
      await page.goBack();
      await page.locator('#hero-search-query').waitFor();
      const expand = form.getByRole('button',{name:/^Даты ·/});
      if (await expand.isVisible()) await expand.click();
      await form.locator('#hero-guests').waitFor({state:'visible'});
      assert.equal(await page.locator('#hero-search-query').inputValue(),'Bangtao');
      assert.equal(await form.locator('#hero-guests').inputValue(),'4');
    } finally { await page.close(); }
  });

  it('keeps party, date and query through group routing, reload and Back', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      await open(page, 'tab=home&lang=ru');
      const form = page.locator('form').filter({has:page.locator('#hero-search-query')});
      await form.getByRole('button',{name:/^Даты ·/}).click();
      await form.locator('#hero-guests').selectOption('4');
      const dateField = form.getByLabel('Дата заезда');
      const date = await dateField.inputValue();
      assert.ok(date);
      // Select a different valid date, rather than testing only the default.
      const later = new Date(date + 'T12:00:00Z');
      later.setUTCDate(later.getUTCDate() + 1);
      const chosenDate = later.toISOString().slice(0,10);
      await dateField.fill(chosenDate);
      await page.locator('#hero-search-query').fill('Catamaran');
      await form.locator('button[type=submit]').click();
      await page.waitForURL(/tab=experiences/, {timeout:10000});
      await page.reload();
      await page.getByRole("button",{name:/^Фильтры/}).click();
      await page.locator('input[type=date]:visible').first().waitFor({timeout:12000});
      await page.waitForFunction(() => [...document.querySelectorAll('input')].some(i=>i.value==='Catamaran'));
      assert.equal(await page.locator('input[type=date]:visible').first().inputValue(), chosenDate);
      assert.equal(await page.getByLabel('Размер группы').inputValue(), 'requested');
      assert.match(await page.getByLabel("Размер группы").locator("option:checked").innerText(), /4/);
      await page.goBack();
      await page.locator('#hero-search-query').waitFor();
      const expand = form.getByRole('button',{name:/^Даты ·/});
      if (await expand.isVisible()) await expand.click();
      await form.locator('#hero-guests').waitFor({state:'visible'});
      assert.equal(await page.locator('#hero-search-query').inputValue(), 'Catamaran');
      assert.equal(await form.getByLabel('Дата заезда').inputValue(), chosenDate);
      assert.equal(await form.locator('#hero-guests').inputValue(),'4');
    } finally { await page.close(); }
  });
});
