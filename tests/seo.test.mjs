// After npm run build, run node tests/seo.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { require } from 'tsx/cjs/api';

const { renderPage } = require('../server/prerender.ts', import.meta.url);
const { PUBLIC_TABS, buildRobots, buildSitemap } = require('../server/seo.ts', import.meta.url);
const { niches, monthly } = require("../src/domain/marketHubs.ts", import.meta.url);
const { pageMeta } = require('../src/domain/pageMeta.ts', import.meta.url);
const publicHubs = {
  stays: '/phuket/real-estate',
  investments: '/phuket/real-estate/sale',
  experiences: '/phuket/experiences',
  services: '/phuket/services',
  situations: '/phuket/life',
  relocation: '/phuket/life/plan',
};
const dist = resolve(process.env.SEO_BUILD_DIR || 'dist');
const template = readFileSync(resolve(dist, 'index.html'), 'utf8');
const origin = 'http://localhost:3000';

function one(html, pattern) {
  const matches = [...html.matchAll(pattern)];
  assert.equal(matches.length, 1, String(pattern));
  assert.ok(matches[0][1].trim());
  return matches[0][1];
}

test('built fallback metadata does not promise unconfigured payments or promote a preview host', () => {
  assert.match(template, /<html lang="en">/);
  assert.doesNotMatch(template, /ais-pre-|FAQPage|PromptPay|Apple Pay|high-yield|vetted/i);
  assert.match(template, /name="viewport" content="width=device-width/);
  assert.match(template, /name="robots" content="index, follow"/);
  assert.match(template, /<title>myUNO/);
  one(template, /name="description" content="([^"]+)"/g);
  assert.equal(JSON.parse(one(template, /<script type="application\/ld\+json">([\s\S]+?)<\/script>/g))['@type'], 'WebSite');
});

test('built entrypoint, styles, hero and vendor references resolve to real public assets', () => {
  for (const ext of ['js', 'css', 'webp']) assert.ok(template.includes('.' + ext + '"'), ext);
  const assets = [...template.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)];
  assert.ok(assets.length >= 3);
  for (const [, asset] of assets) {
    assert.match(asset, /^\/assets\/[\w.-]+$/);
    assert.ok(statSync(dist + asset).size > 0, asset);
  }
});

for (const lang of ['en', 'ru']) {
  test('production renderer replaces actual build metadata for all public tabs in ' + lang, () => {
    for (const tab of ['home', ...PUBLIC_TABS]) {
      const html = renderPage(template, origin, { lang, tab });
      assert.equal(one(html, /<html lang="([^"]+)"/g), lang);
      one(html, /<h1>([^<]+)<\/h1>/g);
      const title = one(html, /<title>([^<]+)<\/title>/g);
      const desc = one(html, /name="description" content="([^"]+)"/g);
      if (lang === 'ru') assert.match(title, /[А-Яа-яЁё]/);
      for (const prefix of ['og', 'twitter']) {
        assert.ok(html.includes('"' + prefix + ':title" content="' + title + '"'));
        assert.ok(html.includes('"' + prefix + ':description" content="' + desc + '"'));
      }
      const canonical = one(html, /rel="canonical" href="([^"]+)"/g);
      assert.equal(canonical, origin + (publicHubs[tab] ? publicHubs[tab] + '?' : '/?' + (tab === 'home' ? '' : 'tab=' + tab + '&amp;')) + 'lang=' + lang);
      assert.equal(one(html, /property="og:url" content="([^"]+)"/g), canonical);
      for (const other of ['en', 'ru']) assert.ok(html.includes('hreflang="' + other + '" href="' + canonical.replace('lang=' + lang, 'lang=' + other) + '"'));
    }
  });
}

test('runtime crawler assets use the supplied origin and exclude private tabs', () => {
  const robots = buildRobots(origin);
  const xml = buildSitemap(origin, []);
  assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'));
  for (const tab of ['consoles', 'crm-profile', 'destination-config']) {
    assert.ok(robots.includes('Disallow: /*?*tab=' + tab));
    assert.ok(!xml.includes('tab=' + tab));
  }
  // «My plan» is personal: it opens by address but is not offered to search engines.
  assert.ok(!xml.includes('/life/plan'));
  for (const tab of PUBLIC_TABS.filter((t) => t !== 'relocation')) assert.ok(xml.includes('<loc>' + origin + (publicHubs[tab] || '/?tab=' + tab) + '</loc>'));
});

test('first visit matches server language and explicit URL overrides saved preference', () => {
  const { detectInitialLang } = require('../src/i18n.tsx', import.meta.url);
  const choose = (search, stored) => detectInitialLang({
    location: { search },
    localStorage: { getItem: key => key === 'osa_lang' ? stored : null },
  });
  const serverLang = one(renderPage(template, origin, {}), /<html lang="([^"]+)"/g);
  assert.equal(choose('', null), serverLang);
  assert.equal(detectInitialLang({location:{search:''}, localStorage:{getItem:()=>null}, navigator:{language:'ru-RU'}}), 'ru');
  assert.equal(choose('?lang=unknown', null), serverLang);
  assert.equal(choose('', 'ru'), 'ru');
  assert.equal(choose('', 'en'), 'en');
  assert.equal(choose('?lang=en', 'ru'), 'en');
  assert.equal(choose('?lang=ru', 'en'), 'ru');
  assert.equal(detectInitialLang({
    location: { search: '' },
    get localStorage() { throw Error('storage disabled'); },
  }), serverLang);
});

test('Safety is available in public HTML without scripts and scoped to Phuket',()=>{
  const {emergencyHtml, registerPrerender}=require('../server/prerender.ts',import.meta.url)
  const sitemap=buildSitemap(origin,[])
  for(const lang of ['ru','en','fr','de','th','zh']){
    const html=emergencyHtml(template,origin,lang)
    assert.ok(html.includes('<html lang="'+lang+'"'))
    const url=origin+'/phuket/sos?lang='+lang
    assert.ok(sitemap.includes('<loc>'+url+'</loc>'))
    assert.equal(one(html,/rel="canonical" href="([^"]+)"/g),url)
    for(const phone of ['1669','191','199','1155','1178'])assert.ok(html.includes('href="tel:'+phone+'"'))
    for(const id of ['danger','medical','legal','immigration'])assert.ok(html.includes('id="'+id+'"'))
  }
  assert.match(renderPage(template,origin,{lang:'ru'}),/href="\/phuket\/sos\?lang=ru"/)
  assert.doesNotMatch(renderPage(template,origin,{lang:'ru',dest:'bali'}),/\/phuket\/sos/)
  assert.ok(!sitemap.includes('/safety'))
  // The former guide address leads to the one emergency page and keeps the language.
  let old
  registerPrerender({get(path,fn){ if(path instanceof RegExp&&path.test('/phuket/safety')) old=fn }}, async()=>template, async()=>null, origin)
  let sent
  old({path:'/phuket/safety',originalUrl:'/phuket/safety?lang=th'},{redirect:(...a)=>{sent=a}})
  assert.deepEqual(sent,[308,'/phuket/sos?lang=th'])
})

test('published development links resolve in every language without an inventory lookup', async () => {
  const { registerPrerender } = require('../server/prerender.ts', import.meta.url);
  const { developments } = require('../src/data/developments.ts', import.meta.url);
  let handler;
  registerPrerender({get(path, fn){ if(Array.isArray(path)) handler=fn }}, async()=>template,
    async()=>{throw Error('offline')}, origin);
  const sitemap=buildSitemap(origin,[]);
  for(const item of developments) for(const lang of ['ru','en','th','de','zh','fr']){
    const query={tab:'stays',project:item.id,lang};
    let html;
    const res={vary(){},set(){return this},type(){return this},send(content){html=content}};
    const originalUrl = '/?' + new URLSearchParams(query);
    await handler({path:'/',originalUrl,query,get:()=>undefined,protocol:'http'},res,e=>{throw e});
    const url = origin + originalUrl.replaceAll('&','&amp;');
    assert.ok(sitemap.includes(url));
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('<html lang="'+lang+'"'));
    assert.ok(html.includes(item.name));
    assert.ok(!html.includes('"@type":"Offer"'));
  }
});

test('information pages share two real translations, visible facts and stable structured entities', () => {
  const { renderAboutPage } = require('../server/prerender.ts', import.meta.url);
  const { aboutCopy, aboutPaths, aboutHref, linkedIn } = require('../src/domain/about.ts', import.meta.url);
  const xml = buildSitemap(origin, []);
  const titles = new Set(), descriptions = new Set(), people = new Set();
  assert.deepEqual(Object.values(aboutPaths).sort(), [
    '/about', '/about/pavel-ignatev', '/about/team', '/about/trust', '/how-it-works',
    '/legal/company', '/legal/privacy', '/legal/terms',
  ]);
  assert.doesNotMatch(xml, /about\/(reyaa|olga-ignateva)|(?:how-it-works|about[\w/-]*)\?lang=(?:th|de|fr|zh)/);
  for (const lang of ['en','ru']) {
    const home = renderPage(template, origin, {tab:'home',lang});
    assert.ok(home.includes('href="' + aboutHref('about',lang) + '"'));
    for (const id of Object.keys(aboutPaths)) {
      const html = renderAboutPage(template, origin, id, lang);
      const url = origin + aboutHref(id,lang);
      assert.equal(xml.split('<loc>'+url+'</loc>').length, 2);
      assert.equal(one(html, /<html lang="([^"]+)"/g), lang);
      assert.equal(one(html, /rel="canonical" href="([^"]+)"/g), url);
      assert.equal(one(html, /property="og:url" content="([^"]+)"/g), url);
      const title = one(html, /<title>([^<]+)<\/title>/g);
      const desc = one(html, /name="description" content="([^"]+)"/g);
      titles.add(title);
      descriptions.add(desc);
      for (const prefix of ['og','twitter']) {
        assert.ok(html.includes('"'+prefix+':title" content="'+title+'"'));
        assert.ok(html.includes('"'+prefix+':description" content="'+desc+'"'));
      }
      assert.equal([...html.matchAll(/hreflang="/g)].length, 2);
      for (const alt of ['en','ru']) {
        assert.ok(html.includes('hreflang="'+alt+'" href="'+origin+aboutHref(id,alt)+'"'));
      }
      const body = one(html, /<main>([\s\S]+)<\/main>/g);
      assert.equal([...body.matchAll(/<h1\b/g)].length, 1);
      assert.match(body, /<h2\b/);
      assert.doesNotMatch(html, /one[- ]?stop[- ]?(abroad|shop)|Ombudsman|Омбудсмен|ANCOR|FAQPage|aggregateRating|governmentAgency/i);
      const graph = JSON.parse(one(html, /<script type="application\/ld\+json"[^>]*>([\s\S]+?)<\/script>/g))['@graph'];
      const entity = type => graph.find(o=>o['@type'] === type);
      const page = entity(id === 'founder' ? 'ProfilePage' : id === 'team' || id === 'about' ? 'AboutPage' : 'WebPage');
      assert.equal(page.url, url);
      assert.equal(page.inLanguage, lang);
      assert.equal(page.name, aboutCopy[lang][id].title);
      assert.equal(page.description, aboutCopy[lang][id].description);
      assert.equal(page.publisher['@id'], entity('Organization')['@id']);
      assert.equal(page.isPartOf['@id'], entity('WebSite')['@id']);
      assert.equal(entity('BreadcrumbList').itemListElement.at(-1).item, url);
      const person = entity('Person');
      if (id === 'founder' || id === 'team') {
        assert.deepEqual(person.sameAs, [linkedIn]);
        assert.ok(body.includes('href="'+linkedIn+'"'));
        assert.ok(body.includes(person.name));
        assert.equal(entity('Organization').founder['@id'], person['@id']);
        people.add(person['@id']);
      }
      if (id === 'founder') assert.equal(page.mainEntity['@id'], person['@id']);
    }
  }
  assert.deepEqual([titles.size, descriptions.size, people.size], [16,16,1]);
});

test('no two public sections share a search description', () => {
  const seen = new Map();
  for (const lang of ['ru', 'en']) for (const [tab, niche] of [
    ...['home', 'stays', 'experiences', 'services', 'situations', 'sos', 'investments', 'become-partner'].map((tab) => [tab]),
    ...[...niches, monthly].map((n) => [n[0], n[1]]),
  ]) {
    const { description } = pageMeta(tab, lang, 'Phuket', 'Thailand', undefined, 'about', undefined, niche);
    assert.ok(description.length >= 60 && description.length <= 170, tab + ' ' + (niche ?? '') + ' ' + description.length);
    const key = tab + '/' + (niche ?? '');
    assert.ok(!seen.has(description), key + ' repeats ' + seen.get(description));
    seen.set(description, key);
  }
});
