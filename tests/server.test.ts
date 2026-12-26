import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import {
  checkoutFx,
  bankWireDetails,
  invalidateServerFxCache,
  promptPayId,
  publicPaymentRails,
  resolveServerThbPerUsd,
  thbPerUsd,
} from '../server/paymentConfig';
import { createRateLimiter } from '../server/security';
import { sanitizeEvent } from '../server/analytics';
import { buildRobots, buildSitemap, publicOrigin } from '../server/seo';

function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T): T {
  const saved: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    saved[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  try {
    return fn();
  } finally {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

const BANK_ENV = {
  BANK_WIRE_BANK_NAME: undefined,
  BANK_WIRE_SWIFT: undefined,
  BANK_WIRE_ACCOUNT_NAME: undefined,
  BANK_WIRE_ACCOUNT_NUMBER: undefined,
};

test('payments: production without bank settings offers no bank transfer and no PromptPay', () => {
  withEnv({ ...BANK_ENV, NODE_ENV: 'production' }, () => {
    assert.equal(bankWireDetails(), null);
    assert.equal(promptPayId(), null);
    const rails = publicPaymentRails();
    assert.equal(rails.bankWire, null);
    assert.equal(rails.promptPay, false);
    assert.equal(rails.demo, false);
  });
});

test('payments: production uses the configured bank account, and only when all four fields are set', () => {
  withEnv(
    {
      NODE_ENV: 'production',
      BANK_WIRE_BANK_NAME: 'Test Bank',
      BANK_WIRE_SWIFT: 'TESTTHBK',
      BANK_WIRE_ACCOUNT_NAME: 'Test Co',
      BANK_WIRE_ACCOUNT_NUMBER: '123',
    },
    () => assert.equal(bankWireDetails()?.accountNumber, '123')
  );
  withEnv({ ...BANK_ENV, NODE_ENV: 'production', BANK_WIRE_BANK_NAME: 'Only a name' }, () =>
    assert.equal(bankWireDetails(), null)
  );
});

test('payments: development shows clearly labelled demo rails, never a real-looking account', () => {
  withEnv({ ...BANK_ENV, NODE_ENV: 'development' }, () => {
    const bank = bankWireDetails();
    assert.ok(bank && /DEMO/.test(bank.bankName) && /DEMO/.test(bank.accountName));
    assert.equal(publicPaymentRails().demo, true);
  });
});

test('payments: THB rate comes from the environment and ignores nonsense values', () => {
  withEnv({ THB_PER_USD: '36.2' }, () => assert.equal(thbPerUsd(), 36.2));
  withEnv({ THB_PER_USD: 'abc' }, () => assert.equal(thbPerUsd(), 32));
  withEnv({ THB_PER_USD: '0' }, () => assert.equal(thbPerUsd(), 32));
});

test('payments: resolveServerThbPerUsd prefers live platformRegistries/currencies and refreshes on invalidation', async () => {
  let storedRate = 33.4;
  const mockDb = {
    collection(col: string) {
      assert.equal(col, 'platformRegistries');
      return {
        doc(id: string) {
          assert.equal(id, 'currencies');
          return {
            async get() {
              return {
                exists: true,
                data: () => ({
                  id: 'currencies',
                  registryType: 'currencies',
                  items: [
                    { code: 'USD', ratePerUsd: 1, active: true },
                    { code: 'THB', ratePerUsd: storedRate, active: true },
                  ],
                }),
              };
            },
          };
        },
      };
    },
  } as unknown as Parameters<typeof resolveServerThbPerUsd>[0];

  try {
    invalidateServerFxCache();
    assert.equal(await resolveServerThbPerUsd(mockDb), 33.4);
    assert.deepEqual(checkoutFx(100, true, 33.4), { thbPerUsd: 33.4, thbAmount: 3340 });

    storedRate = 31.8;
    invalidateServerFxCache();
    assert.equal(await resolveServerThbPerUsd(mockDb), 31.8);
    assert.equal(publicPaymentRails(31.8).thbPerUsd, 31.8);

    invalidateServerFxCache();
    assert.equal(await resolveServerThbPerUsd(null), thbPerUsd());
  } finally {
    invalidateServerFxCache();
  }
});

function fakeRes() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    setHeader(k: string, v: string) {
      headers[k] = v;
      return res;
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(b: unknown) {
      res.body = b;
      return res;
    },
    headers,
  };
  return res;
}

test('rate limiter: blocks after the limit, per key, and sets Retry-After', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: () => 2, key: (r) => String((r as unknown as { k: string }).k) });
  const call = (k: string) => {
    const res = fakeRes();
    let passed = false;
    limiter({ k } as unknown as Request, res as unknown as Response, () => {
      passed = true;
    });
    return { passed, res };
  };
  assert.equal(call('a').passed, true);
  assert.equal(call('a').passed, true);
  const blocked = call('a');
  assert.equal(blocked.passed, false);
  assert.equal(blocked.res.statusCode, 429);
  assert.ok(Number(blocked.res.headers['Retry-After']) > 0);
  assert.equal(call('b').passed, true, 'another client is unaffected');
});

import { fetchImportSource, ImportFetchError, isAllowedImportHost, resolveImportUrl } from '../server/importFetch';

test('import links: only Google Sheets and Drive over https are accepted', () => {
  assert.equal(
    resolveImportUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit#gid=123')?.url,
    'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/export?format=csv&gid=123'
  );
  assert.equal(
    resolveImportUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing')?.url,
    'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOp'
  );
  for (const bad of [
    'http://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit',
    'https://evil.example.com/spreadsheets/d/1AbCdEfGhIjKlMnOp',
    'https://docs.google.com.evil.example.com/spreadsheets/d/1AbCdEfGhIjKlMnOp',
    'https://user:pw@docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp',
    'https://docs.google.com:8443/spreadsheets/d/1AbCdEfGhIjKlMnOp',
    'https://docs.google.com/spreadsheets/d/x',
    'http://169.254.169.254/latest/meta-data',
    'not a url',
  ]) assert.equal(resolveImportUrl(bad), null, bad);
  assert.equal(isAllowedImportHost('lh3.googleusercontent.com'), true);
  assert.equal(isAllowedImportHost('googleusercontent.com.evil.test'), false);
  assert.equal(isAllowedImportHost('localhost'), false);
});

test('import fetch: redirects are re-checked, private sheets and oversize files are refused', async () => {
  const link = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit';
  const reply = (status: number, headers: Record<string, string>, body = 'a,b\n1,2') =>
    (async () => new Response(body, { status, headers })) as unknown as typeof fetch;

  const ok = await fetchImportSource(link, reply(200, { 'content-type': 'text/csv' }));
  assert.equal(ok.body.toString(), 'a,b\n1,2');

  await assert.rejects(fetchImportSource(link, reply(200, { 'content-type': 'text/html; charset=utf-8' }, '<html>sign in</html>')), (e: unknown) => e instanceof ImportFetchError && e.code === 'not_shared');
  await assert.rejects(fetchImportSource(link, reply(403, {})), (e: unknown) => e instanceof ImportFetchError && e.code === 'not_shared');
  await assert.rejects(fetchImportSource(link, reply(302, { location: 'http://169.254.169.254/x' })), (e: unknown) => e instanceof ImportFetchError && e.code === 'bad_redirect');
  await assert.rejects(fetchImportSource(link, reply(302, { location: 'https://evil.example.com/x' })), (e: unknown) => e instanceof ImportFetchError && e.code === 'bad_redirect');
  await assert.rejects(fetchImportSource(link, reply(200, { 'content-type': 'text/csv', 'content-length': String(6 * 1024 * 1024) })), (e: unknown) => e instanceof ImportFetchError && e.code === 'too_large');
  await assert.rejects(fetchImportSource('https://evil.example.com/a', reply(200, {})), (e: unknown) => e instanceof ImportFetchError && e.code === 'bad_link');

  let calls = 0;
  const hop = (async (u: string) => {
    calls++;
    return calls === 1
      ? new Response(null, { status: 302, headers: { location: 'https://doc-0g.googleusercontent.com/export/x' } })
      : new Response('c\n9', { status: 200, headers: { 'content-type': 'text/csv' } });
  }) as unknown as typeof fetch;
  assert.equal((await fetchImportSource(link, hop)).body.toString(), 'c\n9');
  assert.equal(calls, 2);
});

test('sitemap lists public pages and approved projects, and drops unsafe ids', () => {
  const xml = buildSitemap('https://example.com', ['proj_1', 'bad id<script>', 'a&b'], '2026-01-01');
  assert.match(xml, /<loc>https:\/\/example.com\/\?tab=stays&amp;project=proj_1<\/loc>/);
  assert.match(xml, /<loc>https:\/\/example.com\/phuket\/real-estate\/sale<\/loc>/);
  assert.doesNotMatch(xml, /script|a&b/);
  assert.doesNotMatch(xml, /tab=consoles|crm-profile/);
});

test('robots.txt hides the API and private pages and names the sitemap', () => {
  const txt = buildRobots('https://example.com');
  assert.match(txt, /Disallow: \/api\//);
  assert.match(txt, /tab=consoles/);
  assert.match(txt, /Sitemap: https:\/\/example.com\/sitemap.xml/);
});

test('public origin prefers APP_URL and refuses odd host headers', () => {
  assert.equal(publicOrigin('https://shop.example.com/path', 'evil.test', 'http'), 'https://shop.example.com');
  assert.equal(publicOrigin(undefined, 'shop.example.com', 'https'), 'https://shop.example.com');
  assert.equal(publicOrigin(undefined, 'a b/<x>', 'http'), 'http://localhost');
});

test('analytics accepts only known events with a plain session id and drops personal text', () => {
  assert.equal(sanitizeEvent({ name: 'nope', sessionId: 's1234567890' }), null);
  assert.equal(sanitizeEvent({ name: 'tab_view', sessionId: 'bad id!' }), null);
  assert.equal(sanitizeEvent(null), null);
  const ok = sanitizeEvent({
    name: 'search_submit',
    sessionId: 's1234567890',
    lang: 'en',
    props: { query: 'villa bangtao', results: 12, email: 'a@b.c', tab: 'stays' },
  });
  assert.deepEqual(ok?.props, { query: 'villa bangtao', results: 12, tab: 'stays' });
  const personal = sanitizeEvent({ name: 'search_submit', sessionId: 's1234567890', props: { query: 'me@mail.com' } });
  assert.deepEqual(personal?.props, {});
  const phone = sanitizeEvent({ name: 'search_submit', sessionId: 's1234567890', props: { query: '+66 65 424 3332' } });
  assert.deepEqual(phone?.props, {});
});

import { escapeHtml, normalizeRequest, renderPage } from '../server/prerender';

const TEMPLATE = `<!doctype html><html lang="en"><head><title>Old</title>
<meta name="description" content="old" />
<link rel="canonical" href="https://old/" />
<meta property="og:title" content="old" />
<meta property="og:description" content="old" />
<meta property="og:url" content="https://old/" />
<meta name="twitter:title" content="old" />
<meta name="twitter:description" content="old" />
</head><body><div id="root"></div></body></html>`;

test('prerender: public tab gets its own title, canonical, language and H1', () => {
  const html = renderPage(TEMPLATE, 'https://x.test', { tab: 'investments', lang: 'ru' });
  assert.match(html, /<html lang="ru"/);
  assert.match(html, /<title>Покупка · Phuket \| myUNO<\/title>/);
  assert.match(html, /href="https:\/\/x\.test\/phuket\/real-estate\/sale\?lang=ru"/);
  assert.match(html, /<h1>Покупка<\/h1>/);
  assert.doesNotMatch(html, /content="old"/);
});

test('prerender: project page carries JSON-LD and escapes the title', () => {
  const html = renderPage(TEMPLATE, 'https://x.test', { tab: 'stays', project: 'p_1' }, {
    id: 'p_1', title: 'A "<b>" & Co', description: 'Nice </script> place', area: 'Bangtao', minSalePriceUsd: 120000,
  });
  assert.match(html, /<h1>A &quot;&lt;b&gt;&quot; &amp; Co<\/h1>/);
  assert.match(html, /application\/ld\+json/);
  assert.doesNotMatch(html, /<\/script> place/);
  assert.match(html, /"price":120000/);
});

test('prerender: unknown tab, bad project id and mismatching project fall back safely', () => {
  assert.deepEqual(normalizeRequest({ tab: 'consoles' }), { tab: 'home', lang: 'en', projectId: undefined });
  assert.equal(normalizeRequest({ tab: 'stays', project: '../x' }).projectId, undefined);
  const html = renderPage(TEMPLATE, 'https://x.test', { tab: 'stays', project: 'p_2' }, { id: 'p_1', title: 'Other' });
  assert.doesNotMatch(html, /Other/);
  assert.equal(escapeHtml('<&">'), '&lt;&amp;&quot;&gt;');
});

import express from 'express';
import { once } from 'node:events';
import { notFound, registerPrerender } from '../server/prerender';
import { registerSeoRoutes } from '../server/seo';
import { registerRequestPage } from '../server/placeRequests';
import { homes as builtInHomes } from '../src/data/bangGuide';

test('the private page of a request opens in the built site and other addresses under it do not', async (t) => {
  const app = express();
  registerRequestPage(app, async () => TEMPLATE);
  app.use(notFound);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const get = (path: string) => fetch('http://127.0.0.1:' + address.port + path);
  const page = await get('/r/' + 'a-B_'.repeat(8) + '?lang=ru');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="root"/);
  for (const path of ['/r', '/r/', '/r/short', '/r/' + 'a'.repeat(33)]) assert.equal((await get(path)).status, 404, path);
});

test('HTTP routes distinguish missing, private and temporarily unavailable pages', async (t) => {
  const app = express();
  registerSeoRoutes(app, async () => { throw new Error('offline'); }, undefined);
  registerPrerender(app, async () => TEMPLATE, async (id) => {
    if (id === 'offline') throw new Error('offline');
    if (id === 'other-region') return { id, title: 'Listed in Bali', destinationId: 'bali' };
    return id === 'approved' ? { id, title: 'Listed' } : null;
  }, 'https://example.test');
  app.use(notFound);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const get = (path: string) => fetch('http://127.0.0.1:' + address.port + path);
  for (const path of ['/does-not-exist', '/?tab=unknown', '/?tab=stays&project=removed', '/assets/missing.js']) {
    const missing = await get(path);
    assert.equal(missing.status, 404, path);
    assert.equal(missing.headers.get('x-robots-tag'), 'noindex');
    assert.doesNotMatch(await missing.text(), /id="root"/);
  }
  for (const path of ['/', '/?tab=services', '/?tab=stays&project=approved', '/index.html']) {
    assert.equal((await get(path)).status, 200);
  }
  // Residences that ship with the site are not in the database, yet their links are shared and reloaded.
  for (const { id, name } of builtInHomes)
    for (const query of ['?tab=stays&project=' + id, '?tab=investments&inv=directory&project=' + id]) {
      const page = await get('/' + query);
      assert.equal(page.status, 200, query);
      assert.match(await page.text(), new RegExp('<title>[^<]*' + name.split(' ')[0]), query);
    }
  const lost = await (await get('/?tab=investments&project=removed')).text();
  for (const section of ['tab=stays', 'tab=investments', 'tab=services']) assert.match(lost, new RegExp('href="[^"]*' + section));
  const buyerLink = await get('/?tab=investments&project=approved&lang=en');
  assert.equal(buyerLink.status, 200);
  assert.match(await buyerLink.text(), /<h1>Listed<\/h1>/);
  const baliLink = await get('/?tab=investments&project=other-region&lang=en');
  assert.equal(new URL(baliLink.url).searchParams.get('dest'), 'bali');
  assert.match(await baliLink.text(), /<h1>Listed in Bali<\/h1>/);
  for (const path of ['/phuket/real-estate/sale', '/phuket/real-estate/monthly', '/phuket/experiences/tours']) {
    const response = await get(path + '?lang=en');
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes('rel="canonical" href="https://example.test' + path + '?lang=en"'));
  }
  const charters = await get('/?tab=charters&lang=en');
  assert.equal(charters.status, 200);
  assert.match(await charters.text(), /rel="canonical" href="https:\/\/example.test\/phuket\/experiences\?lang=en"/);
  for (const path of ['/', '/?tab=services']) {
    assert.equal((await get(path)).headers.get('cache-control'), 'public, no-cache', path);
  }
  for (const path of ['/?tab=consoles', '/?tab=crm-profile', '/?checkout=success']) {
    const privatePage = await get(path);
    assert.equal(privatePage.status, 200);
    assert.match(privatePage.headers.get('cache-control') ?? '', /no-store/);
    assert.match(privatePage.headers.get('x-robots-tag') ?? '', /noindex/);
  }
  const retry = await get('/?tab=stays&project=offline');
  assert.equal(retry.status, 503);
  assert.equal(retry.headers.get('retry-after'), '60');
  // The sections do not depend on the database, so crawlers keep getting them; nothing may cache this short list.
  const sections = await get('/sitemap.xml');
  assert.equal(sections.status, 200);
  assert.equal(sections.headers.get('cache-control'), 'no-store');
  assert.match(await sections.text(), /\/phuket\/real-estate(\?lang=en)?<\/loc>/);
});

test('SEO links retain language and destination and exclude booking parameters', () => {
  const html = renderPage(TEMPLATE, 'https://example.test', { tab: 'services', dest: 'bali', lang: 'en' });
  assert.match(html, /Services · Bali \| myUNO/);
  assert.match(html, /hreflang="en" href="https:\/\/example.test\/bali\/services\?lang=en"/);
  assert.match(html, /hreflang="ru"/);
  const eventsHtml = renderPage(TEMPLATE, 'https://example.test', { tab: 'experiences', dest: 'phuket', lang: 'ru', market: '/phuket/experiences/events' });
  assert.match(eventsHtml, /<h1>Афиша событий<\/h1>/);
  assert.match(eventsHtml, /rel="canonical" href="https:\/\/example\.test\/phuket\/experiences\/events\?lang=ru"/);
  const wellnessHtml = renderPage(TEMPLATE, 'https://example.test', { tab: 'experiences', dest: 'phuket', lang: 'en', market: '/phuket/experiences/wellness' });
  assert.match(wellnessHtml, /<h1>Spa &amp; wellness<\/h1>/);
  assert.match(wellnessHtml, /rel="canonical" href="https:\/\/example\.test\/phuket\/experiences\/wellness\?lang=en"/);
  const familyHtml = renderPage(TEMPLATE, 'https://example.test', { tab: 'experiences', dest: 'phuket', lang: 'ru', market: '/phuket/experiences/family' });
  assert.match(familyHtml, /<h1>Семейный досуг<\/h1>/);
  assert.match(familyHtml, /rel="canonical" href="https:\/\/example\.test\/phuket\/experiences\/family\?lang=ru"/);
  assert.equal(publicOrigin('file:///tmp/page', 'example.test', 'https'), 'https://example.test');
});

test('project canonical and country follow the listing, not the visitor filter', () => {
  const project = {id:'p_2',title:'Villa',destinationId:'bali'};
  const html = renderPage(TEMPLATE,'https://example.org',{tab:'stays',project:'p_2',lang:'en',dest:'phuket'},project);
  assert.match(html,/"addressCountry":"ID"/);
  assert.match(html,/Bali, Indonesia/);
  const other = renderPage(TEMPLATE,'https://example.org',{tab:'stays',project:'p_2',lang:'en',dest:'chiang_mai'},project);
  assert.equal(html,other);
  const unknown = renderPage(TEMPLATE,'https://example.org',{tab:'stays',project:'p_2',lang:'en',dest:'bali'},{...project,destinationId:'unknown'});
  assert.doesNotMatch(unknown, /addressCountry|Thailand|Indonesia/);
});

import { requestFailure } from '../server/requestFailure';
import ErrorBoundary from '../src/components/ErrorBoundary';
import { renderToStaticMarkup } from 'react-dom/server';

test('OSS-10 parser and application failures keep synthetic contacts and tokens out of responses, UI and logs', async t => {
  const marker = 'synthetic@example.test Bearer FAKE_MARKER_53';
  const logs: unknown[][] = [];
  t.mock.method(console, 'error', (...args: unknown[])=>logs.push(args));
  const app = express();
  app.use(express.json({limit:128}));
  app.post('/', () => { throw new Error(marker); });
  app.use(requestFailure);
  const server = app.listen(0, '127.0.0.1');
  t.after(()=>{server.close();});
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address==='object');
  for(const [body,status] of [[marker,400],[marker.repeat(10),413],[JSON.stringify({marker}),500]] as const) {
    const response=await fetch('http://127.0.0.1:'+address.port+'/',{
      method:'POST',headers:{'Content-Type':'application/json'},body
    });
    assert.equal(response.status,status);
    assert.doesNotMatch(await response.text(),/synthetic@|FAKE_MARKER|stack/);
  }
  const boundary=new ErrorBoundary();
  boundary.state=Reflect.apply(ErrorBoundary.getDerivedStateFromError,ErrorBoundary,[new Error(marker)]);
  Reflect.apply(boundary.componentDidCatch,boundary,[new Error(marker),{componentStack:marker}]);
  assert.doesNotMatch(renderToStaticMarkup(boundary.render()),/synthetic@|FAKE_MARKER/);
  assert.deepEqual(logs,[['Unhandled server request failure'],['Application render failed']]);
});

test('OSS-11 field measurements allow only a metric, numeric value and viewport bucket',()=>{
  const sample={name:'web_vital',sessionId:'should_be_removed',props:{kind:'LCP',value:2450,viewport:'wide',url:'discard'}};
  assert.deepEqual(sanitizeEvent(sample),{name:'web_vital',props:{kind:'LCP',value:2450,viewport:'wide'}});
  for(const invalid of [{kind:'label'},{value:-1},{value:Infinity},{viewport:'name'}])
    assert.equal(sanitizeEvent({...sample,props:{...sample.props,...invalid}}),null);
});

import { summarizeVitals } from '../scripts/vitals-report.mjs';
test('OSS-11 nearest-rank p75 distinguishes missing samples and viewport classes',()=>{
  const sample=(viewport:string,value:number)=>({name:'web_vital',props:{kind:'LCP',viewport,value}});
  const report=summarizeVitals([sample('wide',3000),...[5000,2500,1500,2000,-1].map(n=>sample('narrow',n))]);
  assert.deepEqual(report[0],{kind:'LCP',count:4,viewport:'narrow',p75:2500,target:2500,withinTarget:true});
  assert.equal(report[1].withinTarget,null);
  assert.equal(report[3].withinTarget,false);
});

test('stay and non-stay sessions share the unified live server FX rate and quote satang accurately', () => {
  withEnv({ THB_PER_USD: '36.2' }, () => {
    assert.deepEqual(checkoutFx(100.25, true), { thbPerUsd: 36.2, thbAmount: 3629.05 });
    assert.deepEqual(checkoutFx(100.25, false), { thbPerUsd: 36.2, thbAmount: 3629.05 });
    assert.deepEqual(checkoutFx(100.25, true, 32), { thbPerUsd: 32, thbAmount: 3208 });
  });
});

test('information routes are public HTML independent of project data and preserve referral links', async t => {
  const app = express();
  const origin = 'https://example.test';
  registerPrerender(app, async () => TEMPLATE, async () => { throw Error('no inventory access'); }, origin);
  app.use(notFound);
  const server = app.listen(0,'127.0.0.1');
  t.after(() => { server.close(); });
  await once(server,'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const get = (path: string) => fetch('http://127.0.0.1:'+address.port+path, {
    redirect: 'manual', headers: {'Accept-Language': 'ru-RU,ru;q=0.8'},
  });
  for (const path of ['/about','/about/team','/about/pavel-ignatev','/about/trust','/how-it-works']) {
    for (const [suffix,lang] of [['?lang=en&tab=stays&project=hidden&utm_source=test','en'],['/','ru'],['?lang=th','en']]) {
      const response = await get(path+suffix);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes('<html lang="'+lang+'">'));
      assert.ok(html.includes('rel="canonical" href="'+origin+path+'?lang='+lang+'"'));
      assert.doesNotMatch(html,/utm_source|project=hidden/);
      assert.match(html, /<h1\b/);
    }
  }
  for (const [path,anchor] of [['olga-ignateva','olga'],['reyaa','resort']]) {
    const response = await get('/about/'+path+'?lang=ru&utm_source=team');
    assert.equal(response.status,308);
    assert.equal(response.headers.get('location'),'/about/team?lang=ru&utm_source=team#'+anchor);
  }
  assert.equal((await get('/about/not-a-person')).status,404);
});

import { apiBackstopLimiter, enforcedPolicy, frameAncestors, reportOnlyPolicy, securityHeaders } from '../server/security';
import { HTML_CACHE } from '../server/prerender';

async function headersFrom(env: Record<string, string | undefined>, path = '/x'): Promise<Headers> {
  const app = withEnv(env, () => {
    const a = express();
    a.disable('x-powered-by');
    a.use(securityHeaders());
    a.get('/x', (_req, res) => { res.send('ok'); });
    return a;
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    return (await fetch('http://127.0.0.1:' + address.port + path)).headers;
  } finally {
    server.close();
  }
}

test('security headers: production sends HSTS, nosniff, referrer, permissions and both CSP headers', async () => {
  const h = await headersFrom({ NODE_ENV: 'production', CSP_FRAME_ANCESTORS: undefined });
  assert.equal(h.get('x-powered-by'), null);
  assert.equal(h.get('x-content-type-options'), 'nosniff');
  assert.equal(h.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(h.get('strict-transport-security') ?? '', /^max-age=\d{7,}; includeSubDomains$/);
  assert.match(h.get('permissions-policy') ?? '', /camera=\(\)/);
  // AI Studio frames the app: no X-Frame-Options, an allowlist in frame-ancestors instead.
  assert.equal(h.get('x-frame-options'), null);
  const csp = h.get('content-security-policy') ?? '';
  assert.match(csp, /frame-ancestors 'self' https:\/\/aistudio\.google\.com/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.doesNotMatch(csp, /script-src|default-src/, 'the enforced policy must not restrict loading');
  const ro = h.get('content-security-policy-report-only') ?? '';
  assert.match(ro, /default-src 'self'/);
  assert.doesNotMatch(ro, /'unsafe-eval'/);
  assert.doesNotMatch(ro, /script-src[^;]*'unsafe-inline'/);
});

test('security headers: development sends no CSP or HSTS (Vite injects inline scripts)', async () => {
  const h = await headersFrom({ NODE_ENV: 'development' });
  assert.equal(h.get('x-content-type-options'), 'nosniff');
  assert.equal(h.get('content-security-policy'), null);
  assert.equal(h.get('content-security-policy-report-only'), null);
  assert.equal(h.get('strict-transport-security'), null);
});

test('CSP allowlist covers the services the client loads', () => {
  const ro = reportOnlyPolicy();
  const directive = (name: string) => ro.split('; ').find(d => d.startsWith(name + ' ')) ?? '';
  assert.match(directive('script-src'), /https:\/\/apis\.google\.com/);
  assert.match(directive('script-src'), /https:\/\/maps\.googleapis\.com/);
  assert.match(directive('connect-src'), /https:\/\/\*\.googleapis\.com/);
  assert.match(directive('connect-src'), /https:\/\/api\.open-meteo\.com/);
  assert.match(directive('style-src'), /https:\/\/fonts\.googleapis\.com/);
  assert.match(directive('font-src'), /https:\/\/fonts\.gstatic\.com/);
  assert.match(directive('frame-src'), /https:\/\/\*\.firebaseapp\.com/);
  assert.match(directive('frame-src'), /https:\/\/www\.youtube-nocookie\.com/);
  assert.match(directive('img-src'), /https:/);
});

test('frame-ancestors override accepts only plain sources and falls back otherwise', () => {
  assert.deepEqual(frameAncestors("'self' https://studio.example.com"), ["'self'", 'https://studio.example.com']);
  assert.deepEqual(frameAncestors('*'), ['*']);
  const fallback = frameAncestors();
  for (const bad of ["'self'; script-src *", 'http://insecure.example.com', "https://a.example.com\r\nX: y", 'javascript:']) {
    assert.deepEqual(frameAncestors(bad), fallback, bad);
  }
  assert.match(enforcedPolicy(["'self'"]), /frame-ancestors 'self'$/);
});

test('API backstop limiter answers 429 past the configured per-IP budget', () => {
  const limiter = withEnv({ API_RATE_LIMIT_PER_MIN: '2' }, () => apiBackstopLimiter());
  const statuses: number[] = [];
  for (let i = 0; i < 3; i++) {
    let next = false;
    const res = {
      statusCode: 200,
      setHeader() {},
      status(code: number) { this.statusCode = code; return this; },
      json() { statuses.push(this.statusCode); return this; },
    };
    limiter({ ip: '203.0.113.9', socket: {} } as unknown as Request, res as unknown as Response, () => { next = true; });
    if (next) statuses.push(200);
  }
  assert.deepEqual(statuses, [200, 200, 429]);
});

test('public HTML revalidates on every visit so a deploy never serves stale bundle names', () => {
  assert.match(HTML_CACHE, /no-cache/);
  assert.doesNotMatch(HTML_CACHE, /max-age=[1-9]/);
});

import { readdirSync, readFileSync as readSource } from 'node:fs';
test('production static routes serve every shipped public media file and nothing else', () => {
  const source = readSource(new URL('../server.ts', import.meta.url), 'utf8');
  const routes = [...source.matchAll(/app\.get\(\s*(\/\^\\\/[^\n]*?webp[^\n]*?\$\/),/g)].map(m => {
    const literal = m[1];
    return new RegExp(literal.slice(1, literal.lastIndexOf('/')));
  });
  assert.equal(routes.length, 2, 'demo and media allowlists found in server.ts');
  const root = new URL('../public/', import.meta.url);
  const walk = (dir: string): string[] => readdirSync(new URL(dir, root), { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(dir + e.name + '/') : [dir + e.name]);
  const unserved = walk('').filter(f => !/\.(md|json)$/.test(f)).map(f => '/' + f)
    .filter(p => !routes.some(r => r.test(p)));
  assert.deepEqual(unserved, []);
  for (const p of ['/bang/homes/sources.json', '/bang/homes/../../server.cjs', '/bang/flowers/x.svg.map', '/guides/a/b.webp'])
    assert.ok(!routes.some(r => r.test(p)), p);
});
