import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import express from 'express';
import { initializeApp as initWeb, deleteApp as deleteWeb } from 'firebase/app';
import {
  getFirestore as publicDb,
  connectFirestoreEmulator,
} from 'firebase/firestore/lite';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import {
  registerGuidePages,
  guideIndex,
  publicationReader,
} from '../server/guideSeo';
import { registerSeoRoutes } from '../server/seo';
import { defaultGuides as starterGuides } from '../src/data/guideDefaults';

const origin = 'https://example.test';
const stamp = Timestamp.fromDate(new Date('2026-10-04T06:00:00Z'));
const release = {
  hidden: false,
  updated: stamp,
  published: stamp,
  content: {
    title: 'Материал <test>',
    body: 'Инструкция </script> для гостей',
    kind: 'Новость',
    source: 'https://example.test/doc',
  },
};
type Reader = Parameters<typeof registerGuidePages>[1];
async function serve(reader: Reader) {
  const app = express();
  registerGuidePages(app, reader, origin);
  registerSeoRoutes(
    app,
    async () => [],
    origin,
    () => guideIndex(reader),
  );
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return {
    stop: () => server.close(),
    get: (path: string) => fetch('http://127.0.0.1:' + address.port + path),
  };
}

test('every embedded guide has server-rendered Russian HTML, canonical metadata and an index link', async (t) => {
  const { get, stop } = await serve({
    all: async () => [],
    one: async (id) => ({ id, data: () => undefined }),
  });
  t.after(() => {
    stop();
  });
  const list = await (await get('/phuket/guides')).text();
  const xml = await (await get('/sitemap.xml')).text();
  for (const g of starterGuides) {
    const path = '/phuket/guides/' + g.id;
    assert.ok(list.includes('href="' + path + '"'));
    assert.ok(xml.includes('<loc>' + origin + path + '</loc>'));
    const page = await get(path + '?lang=en&utm_content=sample');
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /<html lang="ru">/);
    assert.match(html, /<h1>[^<]+<\/h1>/);
    assert.ok(html.includes('rel="canonical" href="' + origin + path + '"'));
    assert.ok(!html.includes('utm_content'));
    assert.equal(
      JSON.parse(
        html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1],
      ).headline,
      g.title,
    );
  }
});

test('database downtime is retriable and does not restore a withdrawn article', async (t) => {
  const down = async () => {
    throw Error('offline');
  };
  const { get, stop } = await serve({ all: down, one: down });
  t.after(() => {
    stop();
  });
  for (const url of ['/phuket/guides', '/phuket/guides/bang']) {
    const res = await get(url);
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('retry-after'), '60');
  }
  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.doesNotMatch(await sitemap.text(), /\/phuket\/guides/);
  assert.equal((await get('/phuket/guides/not%20valid')).status, 404);
});

test(
  'Firestore publication, escaped JSON-LD, draft isolation, changes and retraction',
  { skip: !process.env.FIRESTORE_EMULATOR_HOST },
  async (t) => {
    assert.match(process.env.FIRESTORE_EMULATOR_HOST!, /^127\.0\.0\.1:\d+$/);
    const app = initializeApp({ projectId: 'demo-guide-seo' }, 'seo80');
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    const live = db.collection('guideBooks/phuket/published');
    const { get, stop } = await serve(publicationReader(db));
    t.after(() => {
      stop();
    });
    await db.doc('guideBooks/phuket/drafts/never-live').set(release);
    await live.doc('new-story').set(release);
    await live.doc('bang').set({ ...release, hidden: true, content: null });
    const web = initWeb({ projectId: 'demo-guide-seo' }, 'public-reader');
    t.after(() => deleteWeb(web));
    const publicStore = publicDb(web);
    connectFirestoreEmulator(
      publicStore,
      '127.0.0.1',
      Number(process.env.FIRESTORE_EMULATOR_HOST!.split(':')[1]),
    );
    const publicReader = publicationReader(null, publicStore);
    const publicList = await guideIndex(publicReader);
    assert.ok(publicList.some((i) => i.id === 'new-story'));
    assert.ok(
      !publicList.some((i) => i.id === 'bang' || i.id === 'never-live'),
    );
    assert.equal((await publicReader.one('new-story')).data()?.hidden, false);
    for (const id of ['bang', 'never-live']) {
      const res = await get('/phuket/guides/' + id);
      assert.equal(res.status, 404);
      assert.equal(res.headers.get('x-robots-tag'), 'noindex');
    }
    const xml = await (await get('/sitemap.xml')).text();
    assert.match(xml, /new-story<\/loc><lastmod>2026-10-04T06:00:00.000Z/);
    assert.doesNotMatch(xml, /never-live|\/bang<\/loc>/);
    const html = await (await get('/phuket/guides/new-story')).text();
    assert.match(html, /Инструкция &lt;\/script&gt; для гостей/);
    assert.match(html, /"@type":"NewsArticle"/);
    assert.equal(html.match(/<\/script>/g)?.length, 1);
    await live.doc('new-story').update({ 'content.title': 'Изменено' });
    assert.match(
      await (await get('/phuket/guides/new-story')).text(),
      /<h1>Изменено<\/h1>/,
    );
    await live.doc('new-story').update({ hidden: true, content: null });
    assert.equal((await get('/phuket/guides/new-story')).status, 404);
    assert.doesNotMatch(await (await get('/sitemap.xml')).text(), /new-story/);
  },
);
