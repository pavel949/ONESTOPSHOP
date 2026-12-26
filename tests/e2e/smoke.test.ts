import { estimateTransfer } from '../../server/airportTransfer';
import { transferTermsFixture } from '../fixtures/transferTerms';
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
  // Navigation is asynchronous. Measure only the destination, not an exiting
  // page or the header that loads before the requested locale and route.
  async function openPublic(page: import('playwright').Page,tab:string,lang='ru'){
    await page.goto(BASE+'/?tab='+tab+'&lang='+lang,{waitUntil:'domcontentloaded'});
    await page.locator('header button:visible').first().waitFor();
    await page.locator('html[lang="'+lang+'"] main h1').first().waitFor({state:'visible'});
    if(tab==='home' && (page.viewportSize()?.width??0)<768)await page.locator('nav[aria-label] button:visible').nth(4).waitFor();
    await page.evaluate(async()=>{await document.fonts.ready});
  }

  it('open without script errors, without sideways scroll and with exactly one H1 (phone)', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const tab of [...PUBLIC_TABS,'situations']) {
      await openPublic(page, tab);
      await page.locator("h1").first().waitFor({state:"attached",timeout:15000});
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

  it('opens Phuket stay search from the primary action and preserves trip criteria', async () => {
    const page = await browser.newPage({ ...MOBILE, viewport: { width: 360, height: 844 } });
    try {
      await openPublic(page, 'home');
      const form = page.locator('#hero-marketplace-search');
      const arrive = form.getByLabel('Заезд', { exact: true });
      const depart = form.getByLabel('Выезд', { exact: true });
      const main = page.locator('main');
      await main.getByRole('heading', { name: 'Где вы проснётесь на Пхукете?', level: 1 }).waitFor();
      const shortcuts = await main.locator('[data-home-popular-services] [data-shortcut]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-shortcut')));
      assert.deepEqual(shortcuts.slice(0, 2), ['events', 'tours'], 'Experiences lead in menu order');
      const experiences = ['events', 'tours', 'yachts', 'restaurants', 'shows', 'wellness'];
      assert.equal(shortcuts.find(id => !experiences.includes(id)), 'car-rental', 'Phuket demand-ranked services');
      assert.equal(shortcuts.filter(id => id === 'transfers').length, 1, 'transfer shortcut remains available');
      // Four equal first steps; a stay is only the one already open.
      const steps = main.getByRole('group', { name: 'С чего начнём?' }).getByRole('button');
      assert.deepEqual(await steps.allInnerTexts(), ['Снять жильё', 'Купить жильё', 'Спросить команду', 'Читать журнал']);
      assert.equal(await steps.first().getAttribute('aria-pressed'), 'true');
      const fallbackIn = await arrive.inputValue();
      const after = (offset: number) => new Date(Date.parse(fallbackIn) + offset * 86400000).toISOString().slice(0, 10);
      await arrive.fill(after(3));
      await depart.fill(after(7));
      await form.locator('#hero-guests').selectOption('4');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await form.locator('button[type="submit"]').click();
      await page.waitForURL((url) => url.pathname === '/phuket/real-estate/rentals');
      assert.equal(await page.evaluate(() => history.state.search?.checkInDate), after(3));
      assert.equal(await page.evaluate(() => history.state.search?.checkOutDate), after(7));
      assert.equal(await page.evaluate(() => history.state.search?.guests), 4);
    } finally {
      await page.close();
    }
  });

  it('keeps Phuket booking and trip links available in each tested locale', async () => {
    for (const [lang, booked, myTrip] of [
      ['en', 'Book a transfer', 'Trip plan'],
      ['fr', 'Réserver un transfert', 'Plan de voyage'],
      ['ru', 'Заказать трансфер', 'План поездки'],
    ]) {
      const page = await browser.newPage(MOBILE);
      try {
        await page.route('**/*', (route) => {
          if (['image', 'media', 'font'].includes(route.request().resourceType())) return route.abort();
          return route.continue();
        });
        await openPublic(page, 'home', lang);
        const trip = page.locator('[data-open-my-trip]').filter({ hasText: myTrip });
        await trip.waitFor();
        const href = new URL((await trip.getAttribute('href'))!, BASE);
        assert.equal(href.searchParams.get('tab'), 'trip');
        assert.equal(href.searchParams.get('lang'), lang);
        const bookedLink = page.getByRole('link', { name: booked, exact: true });
        await bookedLink.waitFor();
        const transferHref = new URL((await bookedLink.getAttribute('href'))!, BASE);
        assert.equal(transferHref.pathname, '/phuket/services/transfers');
        assert.equal(transferHref.searchParams.get('lang'), lang);
        if (lang === 'ru') {
          await Promise.all([
            page.waitForURL((url) => url.pathname === transferHref.pathname, { waitUntil: 'commit' }),
            bookedLink.click({ noWaitAfter: true }),
          ]);
        }
      } finally {
        await page.close();
      }
    }
  });

  it('the tab title follows the interface language', async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await openPublic(page,'stays');
    assert.equal(await page.locator('main h1').innerText(),'Аренда');
    assert.match(await page.title(), /Аренда/);
    assert.doesNotMatch(await page.title(), /Stays|Experiences|Rent/);
    await openPublic(page,'stays','en');
    assert.equal(await page.locator('main h1').innerText(),'Rent');
    assert.match(await page.title(), /^Rent · Phuket \| myUNO$/);
    await ctx.close();
  });

  it('shows all five markets and keeps every menu inside the phone screen', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    for (const width of [360,390]) {
      await page.setViewportSize({width,height:844});
      for (const [name,tab] of [['Аренда','stays'],['Впечатления','experiences'],['Услуги','services'],['Покупка','investments'],['Жизнь на острове','situations']]) {
        await openPublic(page,'home');
        const menu=page.locator('nav[aria-label] button:visible');
        assert.ok(await menu.count()>=5);
        const form=page.locator('form:has(#hero-search-query)');
        const mode=form.locator('[data-search-mode]');
        await mode.click();await page.locator('dialog[open] [data-mode]').filter({hasText:name}).click();
        assert.equal(await mode.getAttribute('data-search-mode'),tab==='stays'?'rent':tab==='investments'?'buy':tab);
        const box=await mode.boundingBox();
        assert.ok(box && box.x>=0 && box.x+box.width<=width+1 && box.height>=43.5);
        await form.locator('button[type=submit]').click();
        await page.waitForURL(url=>url.searchParams.get('tab')===tab,{timeout:10000});
        await page.getByRole('heading',{name,exact:true,level:1}).waitFor();
        assert.equal(await page.locator('h1').count(),1,tab+' heading count');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert.equal(await page.locator('main aside summary').filter({hasText:'Разделы'}).count(),0,tab+' should not duplicate categories strip');
        const interactive=page.locator('main button:visible, main a:visible');
        assert.ok(await interactive.count()>0,tab+' has interactive actions');
      }
    }
    await ctx.close();
  });

  it('opens all five desktop menus with the keyboard and keeps their actions in view',async()=>{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    try {
      // The refreshed home uses the hero's marketplace chooser; desktop menus live on catalog pages.
      await openPublic(page,'stays','en');
      const nav=page.getByRole('navigation',{name:'Primary navigation',exact:true});
      for(const label of ['Rent','Buy','Experiences','Services','Island life']){
        const control=nav.getByRole('button',{name:label,exact:true});
        await control.press('ArrowDown');
        const submenu=control.locator('..').locator('.site-submenu');
        await submenu.waitFor();
        assert.equal(await control.getAttribute('aria-expanded'),'true',label);
        const actions=submenu.getByRole('button');
        assert.ok(await actions.count()>0,label+' empty menu');
        for(const button of await actions.all()){
          await button.scrollIntoViewIfNeeded();
          const box=await button.boundingBox();
          assert.ok(box&&box.x>=-1&&box.x+box.width<=1441&&box.y>=-1&&box.y+box.height<=901,label+' action clipped');
        }
      }
    } finally {await page.close()}
  });

  it('keeps menu buttons at least 44px tall on a phone', async () => {
    const ctx = await browser.newContext(MOBILE);
    const page = await ctx.newPage();
    await openPublic(page,'home');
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
    const find = await page.getByRole('button', { name: 'Показать жильё', exact: true }).boundingBox();
    assert.ok(find && find.y + find.height / 2 <= 844, `search button at y=${find?.y}`);
    await ctx.close();
  });
});

describe('search history and constraints', () => {
  it('keeps an empty or unmatched search on home and explains the next step', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      await open(page, 'tab=home&lang=ru');
      const submit = page.locator('#hero-marketplace-search button[type=submit]');
      await page.locator('#hero-search-query').fill('я');
      await submit.click();
      await page.locator('#hero-query-hint').waitFor();
      await page.locator('#hero-search-query').fill('zzzz999xyz');
      await submit.click();
      assert.ok(await page.getByText(/ничего не нашли/).isVisible());
      assert.equal(new URL(page.url()).searchParams.get('tab'), 'home');
    } finally { await page.close(); }
  });

  it('takes each first step of the Phuket home where it promises', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      const start = async (step: string, text: string) => {
        await open(page, 'tab=home&lang=ru');
        await page.locator(`[data-hero-intent=${step}]`).click();
        if (text) await page.locator('#hero-search-query').fill(text);
        await page.locator('#hero-marketplace-search button[type=submit]').click();
      };
      await start('stay', 'Банг Тао');
      await page.waitForURL((url) => url.pathname === '/phuket/real-estate/rentals');
      assert.ok(await page.evaluate(() => history.state.search?.checkInDate));
      await page.goBack();
      await page.locator('[data-hero-intent=stay][aria-pressed=true]').waitFor();
      await start('buy', '');
      await page.waitForURL((url) => url.searchParams.get('tab') === 'investments');
      await page.goBack();
      await page.locator('[data-hero-intent=buy][aria-pressed=true]').waitFor();
      await start('read', 'Камала');
      await page.waitForURL((url) => url.pathname === '/lifestyle/phuket');
      assert.equal(new URL(page.url()).searchParams.get('q'), 'Камала');
      await open(page, 'tab=home&lang=ru');
      await page.evaluate(() => { window.open = ((url: string) => { (window as any).sent = url; return null; }) as any; });
      await page.locator('[data-hero-intent=ask]').click();
      await page.locator('#hero-search-query').fill('Трансфер на пятерых');
      await page.locator('#hero-marketplace-search button[type=submit]').click();
      const sent = new URL(await page.evaluate(() => (window as any).sent));
      assert.match(sent.href, /66954243332/);
      assert.match(sent.searchParams.get('text') ?? '', /Трансфер на пятерых/);
    } finally { await page.close(); }
  });

  it('does not call the rental catalogue empty while our own homes are in it', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      await open(page, 'tab=home&lang=ru');
      await page.locator('[data-search-mode]').click();
      await page.locator('[data-mode=rent]').click();
      await page.locator('[data-shelf=rentals]').waitFor();
      assert.equal(await page.getByText('В этом разделе пока нет предложений.').count(), 0);
    } finally { await page.close(); }
  });

  it('lets users choose a result group for Bangtao', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      await open(page, 'tab=home&lang=ru');
      await page.locator('#hero-search-query').fill('Bangtao');
      await page.locator('#all-results [data-result-group=services]').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('tab'),'home');
      await page.locator('#all-results [data-result-group=services] header button').click();
      await page.waitForURL(/tab=services/, {timeout:10000});
      assert.equal(await page.evaluate(() => history.state.search?.checkInDate), '', 'stay dates stay with stays');
      await page.reload();
      await page.waitForFunction(() => [...document.querySelectorAll('input')].some(i=>i.value==='Bangtao'));
      await page.goBack();
      await page.locator('#hero-search-query').waitFor();
      assert.equal(await page.locator('#hero-search-query').inputValue(),'Bangtao');

    } finally { await page.close(); }
  });

  it('Back pressed while a page is still settling restores the search without adding a step', async () => {
    for (const moment of [1, 2, 4, 6, 7, 8, 9, 10, 12]) {
      const page = await browser.newPage(MOBILE);
      try {
        await page.addInitScript((moment) => {
          const home = { draft: { query: 'Bangtao', marketMode: 'all', checkInDate: '', checkOutDate: '', guests: 1 } };
          history.replaceState({ search: { marketMode: 'services', query: 'Bangtao', timestamp: 1 } }, '');
          let painted = 0;
          // A mutation callback runs after React paints and before its effects do.
          const watch = new MutationObserver(() => {
            if (![...document.querySelectorAll('input')].some((i) => i.value === 'Bangtao') || ++painted !== moment) return;
            watch.disconnect();
            (window as any).steps = history.length;
            history.replaceState(home, '', '/?tab=home&lang=ru&dest=phuket&role=tourist');
            dispatchEvent(new PopStateEvent('popstate', { state: home }));
          });
          watch.observe(document, { subtree: true, childList: true, attributes: true });
        }, moment);
        await page.goto(`${BASE}/phuket/services?tab=services&lang=ru&dest=phuket&role=tourist`);
        await page.waitForFunction(() => (window as any).steps, undefined, { timeout: 5000 }).catch(() => {});
        // The page may settle in fewer paints than the later moments ask for.
        if (!(await page.evaluate(() => (window as any).steps))) continue;
        await page.locator('#hero-search-query').waitFor();
        await page.waitForTimeout(500);
        assert.equal(await page.locator('#hero-search-query').inputValue(), 'Bangtao', 'moment ' + moment);
        assert.equal(await page.evaluate(() => history.length - (window as any).steps), 0, 'moment ' + moment);
      } finally { await page.close(); }
    }
  });

  it('keeps party, date and query through group routing, reload and Back', async () => {
    const page = await browser.newPage(MOBILE);
    try {
      await open(page, 'tab=home&lang=ru');
      const form = page.locator('form').filter({has:page.locator('#hero-search-query')});
      await form.locator('[data-search-mode]').click();await page.locator('[data-mode=experiences]').click();
      await form.locator('#hero-guests').selectOption('4');
      const date = await form.locator('input[type=date]').first().inputValue();
      await page.locator('#hero-search-query').fill('Catamaran');
      await form.locator('button[type=submit]').click();
      await page.waitForURL(/tab=experiences/, {timeout:10000});
      await page.reload();
      await page.locator('main input[type=date]:visible').first().waitFor({timeout:12000});
      await page.waitForFunction(() => [...document.querySelectorAll('input')].some(i=>i.value==='Catamaran'));
      assert.equal(await page.locator('main input[type=date]:visible').first().inputValue(), date);
      assert.equal(new URL(page.url()).pathname,'/phuket/experiences/yachts');
      assert.equal(await page.getByLabel('Размер группы').inputValue(), '4');
      await page.goBack();
      await page.locator('#hero-search-query').waitFor();
      assert.equal(await page.locator('#hero-search-query').inputValue(), 'Catamaran');
      assert.equal(await form.locator('#hero-guests').inputValue(),'4');
      assert.equal(await form.locator('#hero-exp-date').inputValue(), date);
    } finally { await page.close(); }
  });
});

it('preserves checkout dates and five guests from stay results to the resort', async () => {
  const page = await browser.newPage(MOBILE);
  try {
    await open(page, 'tab=stays&lang=ru');
    await page.getByLabel('Гости',{exact:true}).selectOption('5');
    // Both days are chosen in one calendar: the first tap is the arrival, the second the departure.
    await page.locator('[data-search-dates]').click();
    const calendar = page.locator('dialog.range-panel[open]');
    const free = calendar.locator('button[data-day]:enabled');
    const arrival = await free.nth(12).getAttribute('data-day');
    const departure = await free.nth(18).getAttribute('data-day');
    await free.nth(12).click();
    await free.nth(18).click();
    await calendar.getByRole('button',{name:'Выбрать 6 ночей',exact:true}).click();
    await calendar.waitFor({state:'detached'});
    await page.waitForURL(url => url.searchParams.get('arrival')===arrival && url.searchParams.get('departure')===departure);
    await page.getByRole('button', {name:/Layantara Villa Resort/i}).first().click();
    const resort = page.locator('#villa-dates');
    assert.equal(await resort.getByLabel('Взрослые').inputValue(), '5');
    assert.equal(await resort.locator('input[type=date]').first().inputValue(), arrival);
    assert.equal(await resort.locator('input[type=date]').last().inputValue(), departure);
  } finally { await page.close(); }
});

it('keeps purchase and partner rentals separate in the desktop menu',async()=>{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  try{
    await open(page,'tab=stays&lang=en');
    const nav=page.locator('nav[aria-label="Primary navigation"]');
    await nav.getByRole('button',{name:'Rent',exact:true}).hover();
    const menu=nav.locator('.site-submenu');
    await menu.getByText('Best rental projects').waitFor();
    assert.doesNotMatch(await menu.innerText(),/developers|secondary market/i);
    await menu.getByText('Best rental projects').click();
    await page.waitForURL(url=>url.searchParams.get('view')==='featured');
    for(const title of ['Heritage','Legendary','Oceanstone','Layantara']){
      await page.locator('main [data-offer-card]').filter({hasText:title}).first().waitFor();
    }
    await nav.getByRole('button',{name:'Buy',exact:true}).click();
    await page.waitForURL(url=>url.searchParams.get('tab')==='investments');
    await page.getByRole('navigation',{name:'Property categories'}).getByText('Resale',{exact:true}).first().waitFor();
  }finally{await page.close()}
});

it('quotes airport transfers from the home shortcut and prepares a service enquiry',async()=>{
 const page=await browser.newPage(MOBILE)
 page.setDefaultTimeout(16000)
 try{
  await page.route('**/api/transfers/estimate',route=>route.fulfill({json:estimateTransfer(route.request().postDataJSON(),transferTermsFixture)}))
  await open(page,'tab=home&lang=ru')
  await page.locator('button[data-shortcut=transfers]').getByText('Трансферы',{exact:true}).click()
  const form=page.locator('[data-transfer]')
  await form.waitFor()
  await form.getByLabel('Куда').selectOption('0')
  await form.getByLabel('Дата поездки').fill('2030-10-20')
  await form.getByLabel('Время подачи').click()
  await page.getByLabel('Часы',{exact:true}).selectOption('14')
  await page.getByLabel('Минуты',{exact:true}).selectOption('30')
  await page.getByRole('button',{name:'Выбрать время'}).click()
  assert.equal(await form.getByLabel('Время подачи').inputValue(),'14:30')
  await form.getByRole('checkbox').check()
  await form.getByLabel('Дата обратной поездки').fill('2030-10-22')
  await form.getByLabel('Время обратной поездки').click()
  await page.getByLabel('Часы',{exact:true}).selectOption('23')
  await page.getByLabel('Минуты',{exact:true}).selectOption('30')
  await page.getByRole('button',{name:'Выбрать время'}).click()
  await form.locator('button[type=submit]').click()
  await form.getByLabel('Пассажиры').selectOption('4')
  await form.getByLabel('Мест багажа').selectOption('16+')
  await form.getByText(/Нужно подобрать автомобиль/).waitFor()
  await form.getByText(/Итого за обе поездки.*Цена по запросу/).waitFor()
  await form.getByLabel('Мест багажа').selectOption('3')
  await form.getByText(/Вместимость багажника подтвердит перевозчик/).waitFor()
  await form.getByRole('status').filter({hasText:/4[\s,]?750/}).waitFor({timeout:8000})
  await form.locator('button[type=submit]').click()
  await form.getByLabel('Отель').fill('Test hotel')

  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await form.locator('button[type=submit]').click()
  assert.match(await page.locator('#service-enquiry-Topic').inputValue(),/HKT/)
  for(const field of ['Topic','Date','Message'])assert.equal(await page.locator('#service-enquiry-'+field).isEditable(),false)
  await page.getByLabel('Пожелания водителю').fill('Позвонить при встрече')
  const message=await page.locator('textarea:visible').last().inputValue()
  for(const detail of ['Мест багажа · 3','750','2030-10-22','23:30','4000','4750'])assert.ok(message.replace(/[\s,]/g,'').includes(detail.replace(/ /g,'')),detail)
 }finally{await page.close()}
})

it('a table is asked for in one step and a bouquet right under its description on a phone',async()=>{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 try{
  for(const [path,open,field] of [
   ['/phuket/experiences/restaurants','main article button:has-text("Запросить стол")','Сегодня'],
   ['/phuket/services/flowers','[data-guide=flowers] [data-offer-card] [data-offer-action]','Дата доставки на Пхукете'],
  ]){
   await page.goto(BASE+path+'?lang=ru')
   await page.locator(open).first().click({timeout:15000})
   const dialog=page.locator('dialog[open]')
   const label=dialog.getByText(field,{exact:field==='Сегодня'}).first()
   await label.waitFor()
   const box=await label.boundingBox()
   assert.ok(box&&box.y+box.height<844,path+' request visible without scrolling')
   assert.equal(await dialog.locator('textarea').count(),1,path+' has one request form')
  }
 }finally{await page.close()}
})

it('upright apartment photos keep a square card and fill the apartment page without a heavy crop',async()=>{
 for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
  const page=await browser.newPage({viewport})
  try{
   await page.goto(BASE+'/phuket/real-estate/rentals?lang=ru')
   const card=page.locator('main article').filter({hasText:'D201'}).first()
   const frame=await card.locator('img').first().boundingBox({timeout:15000})
   assert.ok(frame&&Math.abs(frame.width-frame.height)<3,'square card photo '+JSON.stringify(frame))
   await page.goto(BASE+'/phuket/real-estate/rentals?lang=ru&apt=D201')
   if(viewport.width<640){
    const photo=page.locator('main img:not([data-photo-backdrop])').first()
    await photo.waitFor({timeout:15000})
    assert.equal(await photo.evaluate(el=>getComputedStyle(el).objectFit),'contain')
   }else{
    const strip=page.locator('[data-photo-strip] img')
    await strip.first().waitFor({timeout:15000})
    assert.equal(await strip.count(),3,'three upright photos side by side')
    // The photos are 9:16 and 3:4, so an upright frame of about 2:3 hides little of either.
    for(const ratio of await strip.evaluateAll(els=>els.map(el=>el.clientWidth/el.clientHeight)))
     assert.ok(ratio>0.6&&ratio<0.72,'upright frame '+ratio)
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  }finally{await page.close()}
 }
})

it('keeps made-to-order bouquets when a date is chosen and applies the price limit to them',async()=>{
 const page=await browser.newPage({viewport:{width:1280,height:900}})
 try{
  await page.goto(BASE+'/phuket/services/flowers?lang=ru')
  const total=async()=>Number((await page.locator('[data-market-results]').innerText()).match(/Найдено ·\s*(\d+)/)![1])
  const cards=page.locator('[data-guide=flowers] [data-offer-card]')
  await cards.first().waitFor({timeout:12000})
  const all=await total()
  await page.getByLabel('Дата услуги').fill(new Date(Date.now()+3*86400000).toISOString().slice(0,10))
  await page.waitForURL(url=>url.searchParams.has('serviceDay'))
  assert.ok(await cards.count()>0,'a date must not hide bouquets')
  await page.getByRole('button',{name:/^Фильтры/}).click()
  const filters=page.locator('dialog.filter-sheet[open]')
  await filters.getByRole('spinbutton',{name:/до$/}).fill('2500')
  await page.waitForURL(url=>url.searchParams.has('budget'))
  const left=await total()
  assert.ok(left>0&&left<all,'dearer bouquets leave the count')
  await filters.getByRole('button',{name:'Показать '+left,exact:true}).click()
  await filters.waitFor({state:'detached'})
  assert.ok(await cards.count()>0,'bouquets under the limit stay')
  await page.locator('main h1').filter({hasText:'Цветы'}).waitFor()
 }finally{await page.close()}
})

it('opens each vertical, filters and clears the query on mobile and desktop',async()=>{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390})
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
   for(const slug of ['tours','restaurants','yachts','car-rental']){
    await page.goto(BASE+'/phuket/'+(slug==='car-rental'?'services':'experiences')+'/'+slug+'?lang=ru')
    const search=page.locator('main input[placeholder]:visible').first()
    await search.waitFor({timeout:12000})
    const main=page.locator('main')
    const visibleResults=slug==='restaurants'?/Найдено ·\s*([5-9]|\d{2,})/:/Найдено ·\s*[1-9]/
    await main.getByText(visibleResults).first().waitFor()
    const before=await main.innerText()
    if(slug==='restaurants')assert.match(before,/Найдено ·\s*([5-9]|\d{2,})/)
    else assert.match(before,/Найдено ·\s*[1-9]/)
    await search.fill('zzqnoresult998')
    await main.getByText(/Найдено ·\s*0/).first().waitFor()
    assert.match(await main.innerText(),/Найдено ·\s*0/)
    await search.fill('')
    await main.getByText(visibleResults).first().waitFor()
    assert.match(await main.innerText(),slug==='restaurants'?/Найдено ·\s*([5-9]|\d{2,})/:/Найдено ·\s*[1-9]/)
    if(width===1440){
     for(const w of [360,390,430,768,1024,1280,1440,1920]){
      await page.setViewportSize({width:w,height:900})
      await page.waitForTimeout(180)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+' at '+w)
      assert.ok(await search.isVisible(),slug+' search at '+w)
     }
     await page.setViewportSize({width,height:900})
    }
    if(width===390)await main.getByRole('button',{name:/^Фильтры/}).first().click({timeout:3000})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),slug)
    assert.deepEqual(errors,[])
   }
  }finally{await page.close()}
 }
})

it('finds Layantara by name from home and checks the full stay in rentals',async()=>{
  const page=await browser.newPage(MOBILE);
  page.setDefaultTimeout(16000);
  try {
    await page.route('**/api/layantara/search',async route=>{
      const {from,until,nearby}=route.request().postDataJSON();
      const codes=nearby?['V1','V7']:['V1']
      await route.fulfill({json:{minimum:1,options:from && until>from?codes.map(code=>({code,total:2750125,fit:'fits'})):[]}});
    });
    await open(page,'tab=home&lang=ru');
    const input=page.locator('#hero-search-query');
    await input.fill('Лоянтара');
    await page.locator('#all-results [data-result-group=rentals]').getByText('Layantara Villa Resort',{exact:true}).first().waitFor();
    await page.locator('[data-search-mode]').click();await page.locator('[data-mode=rent]').click();
    await input.fill('Layantara');
    await page.locator('#hero-guests').selectOption('4');
    await page.locator('form:has(#hero-search-query) button[type=submit]').click();
    const search=page.locator('#re-search-where');
    await search.waitFor();
    const card=page.locator('[data-offer-card]').filter({hasText:'Layantara Villa Resort'});
    await card.getByText(/Свободных вилл.*1/).waitFor();
    await search.fill('Patong');
    await card.waitFor({state:'detached'});
    await search.fill('Лоянтара');
    await card.getByText(/Свободных вилл.*1/).waitFor();
    await card.getByText('Layantara Villa Resort',{exact:true}).click();
    assert.equal(await page.locator('#villa-dates').getByLabel('Взрослые').inputValue(),'4');
    // Several villas of one category are free: its card opens the list, and both are ticked there.
    await page.locator('#villa-types').getByRole('button',{name:'Выбрать виллу',exact:true}).click()
    for(const code of ['V1','V7'])await page.locator('dialog[open]').getByRole('button',{name:new RegExp('^'+code+' .*฿')}).click()
    await page.locator('dialog[open]').getByRole('button',{name:'Готово',exact:true}).click()
    const allocation=page.getByRole('group',{name:'Распределите гостей по виллам'})
    await allocation.getByText(/Распределите всех гостей/).waitFor()
    await allocation.getByLabel('V1 Взрослые').fill('2')
    await allocation.getByLabel('V7 Взрослые').fill('1')
    await allocation.getByText(/Распределите всех гостей/).waitFor()
    await allocation.getByLabel('V7 Взрослые').fill('2')
    await allocation.getByText(/Распределение должен подтвердить курорт/).waitFor()
    await page.getByLabel('Убрать виллу V7').click()
    await allocation.waitFor({state:'detached'})
  } finally {await page.close()}
});

it('opens standalone marketplace collections from visible navigation',async()=>{
  for(const viewport of [MOBILE.viewport,{width:1440,height:900}]){
    const page=await browser.newPage({viewport});
    page.setDefaultTimeout(16000);
    try{
      for(const [tab,label,path] of [
        ['experiences','Яхты и катамараны','experiences/yachts'],
        ['services','Авто и байки','services/car-rental'],
        ['investments','Новостройки','real-estate/new-developments'],
        ['investments','Вторичное','real-estate/resale'],
        ['investments','Комплексы','real-estate/projects'],
      ]){
        await open(page,'lang=ru&tab='+(tab==='services'?'home':tab));
        const nav=page.getByRole('navigation',{name:'Категории недвижимости'});
        if(tab==='investments') await nav.getByRole('button',{name:new RegExp(label)}).first().click();
        else if(tab==='experiences') await page.locator('main').getByRole('button',{name:'Яхты и катамараны',exact:true}).first().click();
        else await page.locator('button[data-shortcut=car-rental]').click();
        await page.waitForURL(url=>url.pathname==='/phuket/'+path);
        if(tab==='investments'){
          await nav.locator('[aria-pressed=true]').filter({hasText:label}).waitFor()
          assert.equal(await nav.getByRole('button',{name:/Переуступки/}).count(),0)
          if(path.endsWith('new-developments')){
            const window=page.locator('dialog.filter-sheet[open]')
            const sale=window.getByRole('group',{name:'Тип продажи'})
            const assignments=sale.getByRole('radio',{name:'Переуступки'})
            await page.getByRole('button',{name:/^Фильтры/}).click()
            await assignments.click()
            await page.waitForURL(url=>url.pathname==='/phuket/'+path&&url.searchParams.get('inv')==='assignments')
            await page.reload()
            await page.getByRole('button',{name:/^Фильтры/}).click()
            await assignments.waitFor()
            assert.ok(await assignments.isChecked())
            await sale.getByRole('radio',{name:'Все новостройки'}).click()
            await page.waitForURL(url=>url.searchParams.get('inv')==='new_builds')
            await window.getByRole('button',{name:'Закрыть',exact:true}).click()
          }
        }
        else {
          await page.locator('main h1').filter({hasText:tab==='services'?'Аренда транспорта':label}).waitFor();
          await page.locator('main header').getByRole('button',{name:tab==='services'?/Все услуги/:/Все впечатления/}).waitFor();
          assert.equal(await page.getByRole('navigation',{name:'Подборки каталога'}).count(),0);
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
    }finally{await page.close()}
  }
});

it('a Phuket transfer draft is editable, private, single-use and never auto-submitted',async()=>{
 const page=await browser.newPage(MOBILE)
 page.setDefaultTimeout(16000)
 try{
  await page.route('**/api/transfers/estimate',route=>route.fulfill({json:estimateTransfer(route.request().postDataJSON(),transferTermsFixture)}))
  await open(page,'tab=home&lang=en')
  await page.evaluate(()=>sessionStorage.setItem('oss_arrival_transfer_v1',JSON.stringify({arrival:'2030-02-01',people:5,expires:Date.now()+55000,relatedBookingId:'stay_qa_arrival'})))
  await page.goto(BASE+'/phuket/services/transfers?lang=en')
  const form=page.locator('[data-transfer]')
  await page.waitForFunction(()=>document.querySelector<HTMLInputElement>('[data-transfer] input[type=date]')?.value==='2030-02-01')
  const advance=async()=>{
    await form.locator('select').nth(2).selectOption('0')
    await form.locator('input[type=time]').first().fill('14:30')
    await form.locator('button[type=submit]').click()
  }
  await advance()
  assert.equal(await form.getByLabel('Passengers').inputValue(),'5')
  assert.equal(await form.getByLabel('Vehicle').inputValue(),'1')
  await form.locator('button[type=submit]').click()
  assert.equal(await form.getByLabel('Hotel, villa').inputValue(),'Layantara Villa Resort')
  assert.equal(await page.locator('#service-enquiry-Topic').count(),0)
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('oss_arrival_transfer_v1')),null)
  await form.locator('button[type=submit]').click()
  const link=page.getByRole('dialog').getByLabel('Link to your stay booking (optional)')
  await link.waitFor()
  assert.equal(await link.inputValue(),'stay_qa_arrival')
  // Offline preview cannot authorize the booking. Keep the unresolved link
  // selected instead of silently submitting it as a standalone request.
  assert.match(await link.locator('option:checked').innerText(),/Could not verify the link/)
  await link.selectOption('')
  assert.equal(await link.inputValue(),'')
  await page.reload()
  await form.locator('input[type=date]').first().fill('2030-02-01')
  await advance()
  assert.equal(await form.getByLabel('Passengers').inputValue(),'1')
 }finally{await page.close()}
})

it('transfer request fits all target widths and exposes keyboard-labelled return controls',async()=>{
 const page=await browser.newPage()
 try{
  await page.goto(BASE+'/phuket/services/transfers?lang=en')
  const form=page.locator('[data-transfer]')
  const round=form.getByRole('checkbox',{name:'Also request a return trip'})
  await round.focus()
  await page.keyboard.press('Space')
  await form.getByLabel('Return date').waitFor()
  for(const width of [360,390,430,768,1024,1280,1440,1920]){
   await page.setViewportSize({width,height:900})
   await page.waitForTimeout(200)
   const box=await form.locator('button[type=submit]').boundingBox()
   assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=width+1,'Action at '+width)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow at '+width)
  }
 }finally{await page.close()}
})

it('Phuket knowledge search, saved checks, safety and rental handoff on phone and desktop',async()=>{
 for(const width of [360,1440]){
  const page=await browser.newPage({viewport:{width,height:860}})
  page.setDefaultTimeout(16000)
  try{
   await open(page,'tab=home&lang=en')
   const dialog=page.locator('dialog.guide-library')
   await page.locator('header.site-header').getByRole('button',{name:'SOS',exact:true}).click()
   await page.waitForURL(/\/phuket\/sos/)
   await page.locator('[data-sos-route] a[href="tel:1669"]').first().waitFor()
   await open(page,'tab=home&lang=en')
   await page.getByRole('link',{name:'All areas and guides'}).click()
   await page.waitForURL(/lifestyle\/phuket\?lang=en#lifestyle-library/)
   const library=page.locator('#lifestyle-library')
   await library.getByRole('button',{name:'Moving',exact:true}).click()
   await library.getByLabel('Search guides').fill('school')
   await library.locator('strong').filter({hasText:'Choosing a Phuket school'}).click()
   const first=library.getByRole('checkbox').first()
   await first.check()
   await library.getByText('← All guides').click()
   await library.locator('strong').filter({hasText:'Choosing a Phuket school'}).click()
   assert.ok(await first.isChecked())
   assert.ok(await library.evaluate(el=>el.scrollWidth<=el.clientWidth))
   assert.equal(await dialog.count(),0)
   await open(page,'tab=home&lang=en')
   await page.locator('[data-home-neighbourhoods] a[href*="read=rawai"]').click()
   await page.locator('#lifestyle-library').getByText(/Find stays · Rawai/).click()
   await page.waitForURL(/tab=stays/)
   assert.ok(!page.url().includes('read='))
   await open(page,'tab=home&lang=en&read=kamala')
   await dialog.getByRole('button',{name:/Transfers/}).first().click()
   await page.waitForURL(/tab=services/)
   assert.ok(!page.url().includes('read='))
  }finally{await page.close()}
 }
})

it('home and guide controls fit eight viewport widths with keyboard access',async()=>{
 const page=await browser.newPage()
 page.setDefaultTimeout(16000)
 try{
  for(const lang of ['en','ru']){
   await open(page,'tab=home&lang='+lang)
   for(const width of [360,390,430,768,1024,1280,1440,1920]){
    await page.setViewportSize({width,height:900})
    await page.waitForTimeout(200)
    const utilityScope=page.locator('header.site-header')
    const guide=page.locator('[data-home-neighbourhoods] a[href$="#lifestyle-library"]').first()
    const assistance=utilityScope.getByRole('button',{name:'SOS',exact:true})
    assert.equal(await guide.count(),1,lang+' guide '+width)
    assert.equal(await assistance.count(),1,lang+' emergency access '+width)
    for(const button of [guide,assistance]){
     const box=await button.boundingBox()
     assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=width+1,lang+' utility '+width)
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' home '+width)
    assert.equal(await guide.getAttribute('href'),'/lifestyle/phuket?lang='+lang+'#lifestyle-library')
    const trigger=assistance
    await trigger.focus()
    await page.keyboard.press('Enter')
    await page.locator('[data-sos-route] a[href="tel:1669"]').first().waitFor()
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' emergency '+width)
    await page.goBack()
    await guide.waitFor()
   }
  }
 }finally{await page.close()}
})

describe('filters in the address bar', () => {
  const state = (page: import('playwright').Page) => new URL(page.url()).search;

  it('a shared link restores rentals, experiences and services filters, and Reset clears them', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(`${BASE}/phuket/real-estate/rentals?lang=ru&beds=3&sort=price_asc&type=villa&instant=1`);
    await page.waitForSelector('header button', { timeout: 30000 });
    await page.waitForTimeout(2500);
    for (const part of ['beds=3', 'sort=price_asc', 'type=villa', 'instant=1']) assert.ok(state(page).includes(part), `${part} kept: ${state(page)}`);
    await page.locator('#real-estate-results').getByRole('button', { name: 'Сбросить', exact: true }).click();
    await page.waitForTimeout(600);
    assert.doesNotMatch(state(page), /beds=|sort=|type=|instant=/, 'Reset clears the address');

    await page.goto(`${BASE}/phuket/experiences/tours?lang=ru&cap=3-6&dur=full_day&sort=price_asc`);
    await page.waitForSelector('header button', { timeout: 30000 });
    await page.waitForTimeout(2500);
    for (const part of ['cap=3-6', 'dur=full_day', 'sort=price_asc']) assert.ok(state(page).includes(part), `${part} kept: ${state(page)}`);

    await page.goto(`${BASE}/phuket/services/car-rental?lang=ru&team=inhouse&bill=monthly`);
    await page.waitForSelector('header button', { timeout: 30000 });
    await page.waitForTimeout(2500);
    for (const part of ['team=inhouse', 'bill=monthly']) assert.ok(state(page).includes(part), `${part} kept: ${state(page)}`);

    // Garbage in the address never breaks the page.
    await page.goto(`${BASE}/phuket/real-estate/rentals?lang=ru&beds=abc&sort=%3Cscript%3E&guests=9999`);
    await page.waitForSelector('header button', { timeout: 30000 });
    await page.waitForTimeout(1500);
    assert.ok((await page.locator('main').innerText()).length > 100);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});
