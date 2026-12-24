// Run after npm run build. Optional SHOTS=<directory> saves review images.
// This is a client-navigation check. The server tests separately exercise HTML before JS.
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {existsSync, mkdirSync} = require('node:fs');
const {resolve} = require('node:path');
const express = require('express');
const {chromium} = require('playwright');

const paths = ['/about', '/how-it-works', '/about/team', '/about/pavel-ignatev', '/about/trust'];
const languages = ['en','ru'];
const headings = {
  '/about': [/Everything you need abroad/i, /Всё необходимое/i],
  '/how-it-works': [/From a question/i, /От вопроса/i],
  '/about/team': [/Real people/i, /Реальные люди/i],
  '/about/pavel-ignatev': [/Pavel Ignatev/i, /Павел Игнатьев/i],
  '/about/trust': [/Know what happens next/i, /Понимайте, что происходит/i],
};
const shots = process.env.SHOTS;
const legacy = /one[- ]?stop(?:[- ]?(?:shop|abroad))/i;

async function run() {
  const app = express();
  app.use('/api', (_, res) => res.sendStatus(503));
  app.use(express.static('dist'));
  app.use((_, res) => res.sendFile(resolve('dist/index.html')));
  const server = app.listen(0, '127.0.0.1');
  let browser;
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const systemBrowser = existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined;
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || systemBrowser,
      args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    });
    const context = await browser.newContext({
      serviceWorkers:'block', reducedMotion:'reduce', locale:'en-US', viewport:{width:390,height:844},
    });
    await context.route('**/*', route => new URL(route.request().url()).origin === base
      ? route.continue() : route.abort());
    if (shots) mkdirSync(shots, {recursive:true});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);
    const open = path => page.goto(base + path, {waitUntil:'domcontentloaded'});
    const ready = async (path, lang) => {
      await page.waitForURL(url => url.pathname === path && url.searchParams.get('lang') === lang);
      await page.locator('main h1').filter({hasText:headings[path][languages.indexOf(lang)]}).first().waitFor();
      await page.waitForFunction(language => document.documentElement.lang === language,lang);
      await page.waitForFunction(({path,lang}) => {
        const href = document.querySelector('link[rel="canonical"]')?.href;
        return href && new URL(href).pathname === path && new URL(href).search === '?lang='+lang;
      }, {path,lang});
      await page.evaluate(() => document.fonts.ready.then(() => true));
    };
    const resize = width => page.setViewportSize({width, height:width===1440 ? 960 : 844});
    const snapshot = async (path, lang, width) => {
      await resize(width);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
      const overflow = await page.evaluate(() => {
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('document');
        // Detect clipping even when a wrapper hides horizontal overflow.
        for (const el of document.querySelectorAll('main h1,main h2,main h3,main p,main a,main li')) {
          const box = el.getBoundingClientRect();
          if (box.width && (box.left < -1 || box.right > innerWidth + 1 ||
            (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1))) {
            problems.push(el.tagName + ' ' + el.innerText.slice(0,40));
          }
        }
        return problems;
      });
      assert.deepEqual(overflow,[],path+' '+lang+' at '+width+'px');
      if (shots && (width===390 || width===1440) && (lang==='en' || path==='/about')) {
        const name = path.slice(1).replaceAll('/','-') + '-' + lang + '-' + width + '.jpg';
        await page.screenshot({path:resolve(shots,name), quality:86, animations:'disabled'});
      }
    };

    const titles = new Set();
    const summaries = new Set();
    for (const lang of languages) {
      for (const path of paths) {
        await open(path+'?lang='+lang);
        await ready(path, lang);
        const text = await page.locator('main').innerText();
        assert.equal(await page.locator('h1').count(),1,path);
        assert.ok(await page.locator('main h2').count() > 0,path);
        assert.match(await page.locator('header.site-header').innerText(),/myUNO/);
        assert.doesNotMatch(await page.locator('body').innerText(),legacy);
        assert.doesNotMatch(text,/Ombudsman|Омбудсмен|\bANCOR\b|\bICM Group\b/i);
        if (lang==='ru') assert.match(text,/[А-Яа-яЁё]{4}/);
        else assert.doesNotMatch(text,/[А-Яа-яЁё]{4}/);
        const title = await page.title();
        assert.match(title,/myUNO/);
        const summary = await page.locator('meta[name="description"]').getAttribute('content');
        assert.ok(summary && !legacy.test(summary));
        assert.equal(await page.locator('meta[property="og:title"]').getAttribute('content'),title);
        assert.equal(await page.locator('meta[property="og:description"]').getAttribute('content'),summary);
        titles.add(title);
        summaries.add(summary);
        if (path==='/about') {
          for (const id of ['our-story','mission']) {
            assert.equal(await page.locator('main #'+id).count(),1);
          }
        }
        if (path==='/about/pavel-ignatev' || path==='/about/team') {
          const profile = page.locator('main a[href="https://www.linkedin.com/in/pavelignatiev/"]').first();
          await profile.waitFor();
          assert.match(await profile.getAttribute('rel'),/\bnoopener\b/);
        }
        const footer = await page.locator('.site-footer a[href]').evaluateAll(links => links.map(a=>new URL(a.href).pathname));
        for (const other of paths.filter(other=>other!=='/about/pavel-ignatev')) {
          assert.ok(footer.includes(other),'missing footer link '+other+' on '+path);
        }
        for (const width of [320,360,390,430,1440]) await snapshot(path,lang,width);
        console.log('PASS',path,lang,'320/360/390/430/1440px');
      }
    }
    assert.equal(titles.size,paths.length*languages.length);
    assert.equal(summaries.size,titles.size);

    await resize(390);
    for (const [alias,id] of [['olga-ignateva','olga'],['reyaa','resort']]) {
      await open('/about/'+alias+'?lang=en');
      await ready('/about/team','en');
      assert.equal(new URL(page.url()).hash,'#'+id);
      await page.locator('main #'+id).waitFor();
    }
    await open('/about?lang=en');
    await ready('/about','en');
    for (const anchor of ['our-story','mission']) {
      await page.locator('main a[href="#'+anchor+'"]').first().click();
      await page.waitForURL(url=>url.hash==='#'+anchor);
      await page.waitForFunction(id=>{
        const target=document.getElementById(id)?.getBoundingClientRect();
        return target && target.top>=-1 && target.top<innerHeight;
      },anchor);
    }
    await page.locator('main header a[href*="tab=home"]').first().click();
    await page.waitForURL(url=>url.pathname==='/' && url.searchParams.get('lang')==='en');
    const intro = page.locator('[data-home-trust] a[href^="/about/team"]').first();
    await intro.click();
    await ready('/about/team','en');
    const founder = page.locator('main a[href^="/about/pavel-ignatev"]').first();
    await founder.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert.ok(await founder.evaluate(el => el === document.activeElement && el.matches(':focus-visible')));
    await page.keyboard.press('Enter');
    await ready('/about/pavel-ignatev','en');
    await page.goBack();
    await ready('/about/team','en');
    await page.goForward();
    await ready('/about/pavel-ignatev','en');
    await page.reload();
    await ready('/about/pavel-ignatev','en');
    const english = await page.title();
    await page.locator('.phone-prefs').click();
    await page.locator('dialog[open] select').first().selectOption('ru');
    await page.keyboard.press('Escape');
    await ready('/about/pavel-ignatev','ru');
    await page.waitForFunction(old => document.title!==old,english);
    assert.match(await page.locator('main').innerText(),/Павел Игнатьев/);
    await page.reload();
    await ready('/about/pavel-ignatev','ru');
    const group = page.locator('.site-footer details').filter({has:page.locator('a[href^="/how-it-works"]')}).first();
    if (!(await group.evaluate(el=>el.open))) await group.locator('summary').click();
    await group.locator('a[href^="/how-it-works"]').click();
    await ready('/how-it-works','ru');
    await open('/about?lang=en&project=unrelated&tab=stays&utm_source=newsletter');
    await ready('/about','en');
    const campaign = new URL(page.url());
    assert.equal(campaign.searchParams.get('utm_source'),'newsletter');
    assert.equal(campaign.searchParams.has('project'),false);
    assert.equal(campaign.searchParams.has('tab'),false);
    assert.equal(await page.locator('main a[href*="/phuket/life?sit=move"]').count(),1);
    const owner = await page.locator('main a[href*="supply=stays"]').getAttribute('href');
    const manager = await page.locator('main a[href*="supply=managed"]').getAttribute('href');
    for (const [url,role] of [[owner,'property_owner'],[manager,'management_company']]) {
      await open(url);
      const category = page.getByRole('combobox',{name:'Partner category'});
      await category.waitFor();
      assert.equal(await category.inputValue(),role);
      await page.locator('form [data-property-host="myUNO"]').waitFor();
      for (const width of [320,390,1440]) {
        await resize(width);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        if (shots && width===390) {
          await page.evaluate(()=>document.fonts.ready.then(()=>true));
          await page.screenshot({path:resolve(shots,(role==='property_owner'?'owner':'managed')+'-en-390.jpg'),quality:88,animations:'disabled'});
        }
      }
      if(role==='property_owner') {
        const lane = page.getByRole('combobox',{name:'Speciality'});
        await lane.selectOption('sales');
        await page.getByText(/handles buyer enquiries/).waitFor();
        assert.equal(new URL(page.url()).searchParams.get('supply'),'sales');
      }
    }
    console.log('PASS campaign, clean route, owner, sales and management-company CTAs');
    assert.deepEqual(errors,[]);
    console.log('PASS team aliases, home CTA, team, LinkedIn, keyboard, Back, Forward, reload, locale and footer');
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(error => {console.error(error);process.exitCode=1});
