// After npm run build: [SHOTS=/tmp/lifestyle] node tests/lifestyle.browser.cjs
// Real client bundle, synthetic read-only responses. No Firebase, uploads or external hosts.
require('tsx/cjs');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { existsSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const express = require('express');
const { chromium } = require('playwright');
const { lifestyleIssue } = require('../src/data/lifestyleIssue.ts');

const root = '/lifestyle/phuket';
const shots = process.env.SHOTS;
const family = lifestyleIssue.find(row => row.destination === 'phuket' && row.locale === 'en' && row.topic === 'family');
const stories = lifestyleIssue.map(row => ({
  ...row, status:'published', revision:3, updatedAt:Date.parse(row.checkedAt),
  publishedAt:Date.parse(row.checkedAt), storyId:row.slug,
  // Distinct translation slugs expose clients that only flip the language parameter.
  slug:row.slug + (row.locale === 'ru' ? '-ru' : ''),
  media:row.slug === family.slug ? [{
    kind:'image',url:'/guides/surin.webp',license:'Local test fixture',
    alt:row.locale === 'ru' ? 'Пляж Сурин' : 'Surin Beach',
  }] : [],
  relatedCategories:row.id === family.id ? ['property','yachts'] : [],
}));
const translated = stories.find(row => row.storyId === family.slug && row.locale === 'ru');

async function run() {
  const app = express();
  let offline = false;
  let empty = false;
  const lookups = [];
  app.get('/api/lifestyle/:dest/articles/by-slug/:lang/:slug', (req,res) => {
    const {dest,lang,slug} = req.params;
    lookups.push(slug);
    if (offline) return res.sendStatus(503);
    const article = stories.find(row => row.destination === dest && row.locale === lang && row.slug === slug);
    if (!article) return res.sendStatus(404);
    const siblings = stories.filter(row => row.destination === dest && row.storyId === article.storyId);
    res.json({article, alternates:Object.fromEntries(siblings.map(row => [row.locale,row.slug]))});
  });
  app.get('/api/lifestyle/:dest/articles', (req,res) => {
    if (offline) return res.sendStatus(503);
    const {lang,topic,audience,q=''} = req.query;
    const articles = stories.filter(row => row.destination === req.params.dest &&
      (!lang || row.locale === lang) && (!topic || row.topic === topic) &&
      (!audience || row.audience.includes(audience)) &&
      [row.title,row.summary,row.body].join(' ').toLowerCase().includes(q.toLowerCase()));
    res.json({articles:empty ? [] : articles, nextCursor:null});
  });
  app.get('/api/lifestyle/:dest/issues', (_,res) => offline ? res.sendStatus(503) : res.json({issues:[]}));
  app.use('/api', (_,res) => res.sendStatus(503));
  app.use(express.static('dist'));
  app.use((_,res) => res.sendFile(resolve('dist/index.html')));
  const server = app.listen(0,'127.0.0.1');
  let browser;
  try {
    await once(server,'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({
      executablePath:process.env.CHROMIUM_PATH || process.env.E2E_CHROMIUM ||
        (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    });
    const context = await browser.newContext({serviceWorkers:'block', locale:'en-US', reducedMotion:'reduce'});
    await context.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort());
    // Capture the share action without touching the user's system clipboard.
    await context.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => { window.copiedURL = text; }}});
    });
    if (shots) mkdirSync(shots,{recursive:true});
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const open = path => page.goto(origin + path,{waitUntil:'domcontentloaded'});
    const familyLink = page.locator('[data-story-id] a[href*="/articles/'+family.slug+'"]:visible').first();
    const article = page.locator('article[data-lifestyle-article]');
    const title = article.getByRole('heading',{level:1});
    const library = page.locator('#lifestyle-library');
    const back = page.getByRole('link',{name:/Back to results/i}).first();
    const setViewport = width => page.setViewportSize({width,height:width===1440 ? 960 : 844});
    const snapshot = async name => {
      const width = page.viewportSize().width;
      await page.evaluate(async () => {
        await document.fonts.ready;
        const photo = document.querySelector('img[src="/guides/surin.webp"]');
        if (photo && photo.getBoundingClientRect().top < innerHeight) await photo.decode();
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      assert.equal(await page.getByRole('heading',{level:1}).count(),1,name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        name+' overflow at '+width+'px');
      if (shots && (width===390 || width===1440)) {
        await page.screenshot({path:resolve(shots,'lifestyle-'+name+'-'+width+'.jpg'),quality:90,animations:'disabled'});
      }
    };
    const inView = async (locator,label) => {
      await locator.waitFor();
      const box = await locator.boundingBox();
      assert.ok(box && box.y >= -32 && box.y < page.viewportSize().height,
        label+' outside viewport, y='+box?.y+' on '+page.url());
    };
    for (const width of [320,390,768,1440]) {
      await setViewport(width);
      await open(root+'?lang=en');
      await familyLink.waitFor();
      await snapshot('edition');
      if (width===390) {
        const headline=await page.locator('.ed-cover h2').boundingBox();
        assert.ok(headline && headline.y <= 360, 'the first headline belongs above the fold');
      }
      const topic = page.locator('[data-edition-topic="living"]:visible').first();
      await topic.click();
      await page.waitForURL(url => url.pathname === root+'/category/living');
      await familyLink.waitFor();
      await snapshot('living');
      await familyLink.focus();
      await familyLink.press('Enter');
      await page.waitForURL(url => url.pathname === root+'/articles/'+family.slug);
      await title.waitFor();
      assert.equal(await title.innerText(),family.title);
      assert.equal(await library.isVisible(),false);
      await snapshot('article');
      await inView(title,'article title');

      if (width === 390) {
        await page.getByRole('button',{name:/Copy link/i}).first().click();
        await page.waitForFunction(() => !!window.copiedURL);
        const copied = new URL(await page.evaluate(() => window.copiedURL));
        assert.equal(copied.pathname,root+'/articles/'+family.slug);
        assert.equal(copied.search,'?lang=en');
        assert.equal(copied.hash,'');
      }
      await back.click();
      await page.waitForURL(url => url.pathname === root+'/category/living');
      await familyLink.waitFor();
      await snapshot('results');
      await inView(familyLink,'story after Back to results');
      assert.equal(await library.isVisible(),false);
      console.log('PASS Lifestyle topic → article → results at',width+'px');
    }

    await setViewport(390);
    await open('/lifestyle?lang=en');
    await familyLink.waitFor();
    const search = page.locator('input[name="q"]:visible').first();
    if (!await search.isVisible()) await page.getByRole('button',{name:'Search Lifestyle'}).first().click();
    await search.fill('Aquaria');
    await search.press('Enter');
    await page.waitForURL(url => url.searchParams.get('q') === 'Aquaria');
    await familyLink.waitFor();
    await snapshot('search');
    assert.equal(await page.locator('[data-story-id] a[href*="phuket-life-without-a-car"]:visible').count(),0);
    await familyLink.click();
    await title.waitFor();
    await page.goBack();
    await page.waitForURL(url => url.searchParams.get('q') === 'Aquaria' && !url.pathname.includes('/articles/'));
    await familyLink.waitFor();
    await snapshot('search-back');
    await inView(familyLink,'matching article after search');
    await familyLink.click();
    await title.waitFor();
    await article.getByRole('button',{name:'Save',exact:true}).click();
    await article.getByRole('button',{name:'Saved',pressed:true}).waitFor();
    lookups.length = 0;
    await page.reload({waitUntil:'domcontentloaded'});
    await title.waitFor();
    await article.getByRole('button',{name:'Saved',pressed:true}).waitFor();
    assert.ok(lookups.includes(family.slug),'reload should resolve a deep link by slug');
    await page.getByRole('link',{name:'Read in Russian'}).first().click();
    await page.waitForURL(url => url.pathname.endsWith('/'+translated.slug) && url.searchParams.get('lang')==='ru');
    await title.waitFor();
    assert.equal(await title.innerText(),translated.title);
    await snapshot('article-ru');
    console.log('PASS search, browser Back, reload and different translation slugs');

    for (const [selector,heading] of [
      ['a[href*="tab=investments"]',/Homes for sale/i],
      ['a[href^="/phuket/experiences/yachts"]',/Yachts|Catamarans/i],
    ]) {
      await open(root+'/articles/'+family.slug+'?lang=en');
      await article.locator(selector).first().click();
      await page.getByRole('heading',{level:1,name:heading}).first().waitFor();
      await page.goBack();
      await title.waitFor();
    }
    await open(root+'?lang=en');
    await page.getByRole('link',{name:'Saved',exact:true}).click();
    await familyLink.waitFor();
    assert.equal(await page.locator('main [data-edition-item]').count(),1);
    await page.getByRole('button',{name:'Saved',exact:true}).click();
    await page.getByText(/Save English stories on this device/).waitFor();
    assert.equal(await familyLink.count(),0);
    await open(root+'/articles/no-such-story?lang=en');
    await page.getByText('Story unavailable',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Retry'}).count(),0);
    await open(root+'/archive?lang=en');
    await familyLink.waitFor();
    await snapshot('archive');
    console.log('PASS article links to sales and yacht catalogues, archive');

    empty = true;
    await open(root+'/archive?lang=en');
    await page.getByText('No stories match this selection yet.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Retry'}).count(),0);
    await open(root+'?lang=en');
    await page.locator('main [data-guide-id]').first().waitFor();
    await page.getByText('Loading stories…').waitFor({state:'hidden'});
    assert.equal(await familyLink.count(),0);
    await snapshot('empty-feed');
    empty = false;
    console.log('PASS saved story removal, 404, empty archive and built-in guides');

    offline = true;
    await open(root+'/articles/'+family.slug+'?lang=en');
    await page.getByText('Could not load this story',{exact:true}).waitFor();
    await open(root+'?lang=en');
    const retry = page.getByRole('button',{name:'Retry'}).first();
    await retry.waitFor();
    await snapshot('offline');
    assert.equal(await familyLink.count(),0);
    const guide = page.locator('[data-guide-id] a[href*="read="]:visible').first();
    await guide.waitFor();
    const target = new URL(await guide.getAttribute('href'),origin);
    await guide.click();
    await page.waitForURL(url => url.searchParams.get('read') === target.searchParams.get('read'));
    await library.waitFor();
    await snapshot('guide');
    await inView(library,'saved guide during outage');

    await open(root+'?lang=en&read=phuket-neighbourhood-trial#lifestyle-library');
    await library.getByText(/Where to live in Phuket/i).first().waitFor();
    await library.getByRole('button',{name:/All guides/i}).first().click();
    await page.waitForURL(url => !url.searchParams.has('read'));
    await library.getByRole('textbox',{name:'Search guides'}).waitFor();
    await inView(library,'all guides after returning');
    await open(root+'?lang=en&section=family#lifestyle-library');
    await library.waitFor();
    await inView(library,'legacy section');
    console.log('PASS offline fallback, read bookmarks and legacy section');
    await open(root+'?lang=en');
    await retry.waitFor();
    offline = false;
    await retry.click();
    await familyLink.waitFor();
    assert.equal(await retry.isVisible(),false);
    await open(root+'?lang=en&party=4&date=2099-01-01&token=ignored');
    await familyLink.waitFor();
    await page.getByRole('button',{name:'Filters',exact:true}).click();
    await page.locator('select[name="when"]').selectOption('family');
    await page.getByRole('button',{name:'Apply',exact:true}).click();
    await page.waitForURL(url=>url.searchParams.get('when')==='family');
    await familyLink.waitFor();
    await page.locator('[data-guide-id="phuket-kata-morning"]').waitFor();
    assert.equal(await page.locator('[data-guide-id="phuket-rawai-seafood"]').count(),0);
    await familyLink.click();
    await title.waitFor();
    const yacht=new URL(await article.locator('a[href^="/phuket/experiences/yachts"]').getAttribute('href'),origin);
    assert.equal(yacht.searchParams.get('date'),'2099-01-01');
    assert.equal(yacht.searchParams.get('party'),'4');
    assert.equal(yacht.searchParams.has('token'),false);
    assert.equal(yacht.searchParams.has('when'),false);
    console.log('PASS family filter and explicit, sanitized trip handoff');
    assert.deepEqual(errors,[]);
    console.log('PASS feed recovery, no uncaught page errors');
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(error => {console.error(error);process.exitCode=1;});
