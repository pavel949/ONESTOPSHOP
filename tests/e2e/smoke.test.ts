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
  browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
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

  it('shows the four verticals and the menu button inside the phone screen', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await open(page, 'tab=home&lang=ru');
    const rights = await page.$$eval('nav[aria-label="Мобильная навигация"] > *', (els) =>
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
    const heights = await page.$$eval('nav[aria-label="Мобильная навигация"] > *', (els) =>
      els.map((e) => e.getBoundingClientRect().height).filter((h) => h > 0)
    );
    assert.ok(heights.length >= 5, 'visible menu buttons');
    for (const h of heights) assert.ok(h >= 43.5, `button only ${h}px tall`);
    await ctx.close();
  });
});

describe('navigation architecture', () => {
  it('every sub-marketplace opens on its own clean path, with a breadcrumb and a real H1', async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    for (const path of ['/experiences/yachts-fishing', '/experiences/tours', '/experiences/events', '/experiences/gastronomy', '/experiences/wellness', '/services/transport', '/services/legal-visa', '/services/home-care', '/services/lifestyle']) {
      await page.goto(`${BASE}${path}?lang=ru`);
      await page.waitForSelector('header button', { timeout: 30000 });
      await page.waitForSelector('h1', { timeout: 15000 });
      assert.equal(new URL(page.url()).pathname, path, `${path}: path changed`);
      assert.equal(await page.locator('nav[aria-label="Навигационная цепочка"]').count(), 1, `${path}: breadcrumb`);
      assert.ok((await page.locator('main').innerText()).length > 200, `${path}: empty page`);
    }
    await ctx.close();
  });

  it('old ?tab= links redirect to the clean path and Back/Forward walk between pages', async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?tab=experiences&exp=sea_programs&lang=ru`);
    await page.waitForSelector('header button', { timeout: 30000 });
    await page.waitForTimeout(1000);
    assert.equal(new URL(page.url()).pathname, '/experiences/yachts-fishing');
    await page.click('nav a[href="/experiences/tours"]');
    await page.waitForTimeout(800);
    assert.equal(new URL(page.url()).pathname, '/experiences/tours');
    await page.goBack();
    await page.waitForTimeout(800);
    assert.equal(new URL(page.url()).pathname, '/experiences/yachts-fishing');
    await ctx.close();
  });

  it('the mobile drawer reaches every page and closes', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await open(page, 'tab=home&lang=ru');
    await page.getByRole('button', { name: 'Меню' }).click();
    assert.ok((await page.locator('[role=dialog] button').count()) >= 15);
    await page.getByRole('button', { name: 'Дом и быт', exact: true }).click();
    await page.waitForTimeout(800);
    assert.equal(new URL(page.url()).pathname, '/services/home-care');
    assert.equal(await page.locator('[role=dialog]').count(), 0);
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
