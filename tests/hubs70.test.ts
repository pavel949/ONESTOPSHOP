import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  marketCanonicalHref,
  marketParams,
  marketPageKey,
  marketPath,
  marketRoute,
  niches,
  monthly,
  parentHub,
  hubs,
} from '../src/domain/marketHubs';

test('all niche pages resolve in every supported region and survive reload', () => {
  assert.equal(hubs.length, 3);
  for (const dest of ['phuket', 'bali', 'chiang_mai', 'bangkok'])
    for (const n of [...niches, monthly]) {
      const path = '/' + dest + '/' + parentHub(n[0])!.slug + '/' + n[1];
      const params = marketParams(path, '?lang=ru');
      assert.equal(params.get('dest'), dest);
      assert.equal(params.get('tab'), n[0]);
      assert.equal(params.get(n[4]), n[5]);
      assert.equal(marketPath(params), path);
    }
});
test('preserve legacy filters and project routes', () => {
  const long = marketParams('/', '?tab=stays&reMode=rent_long');
  assert.equal(marketPath(long), '/phuket/real-estate/monthly');
  assert.equal(
    marketParams(marketPath(long), long.toString()).get('reMode'),
    'rent_long',
  );
  assert.equal(marketPath(new URLSearchParams('tab=stays&project=QA')), '/');
  assert.equal(marketRoute('/phuket/services/yachts'), undefined);
  assert.equal(marketRoute('/phuket/experiences/yachts/extra'), undefined);
});

test('copied project queries cannot hijack any of the niche routes', () => {
  for (const n of [...niches, monthly]) {
    const path = '/bali/' + parentHub(n[0])!.slug + '/' + n[1];
    const p = marketParams(
      path,
      '?dest=phuket&tab=stays&project=other&view=projects&svc=visa&exp=restaurants&inv=resale&reMode=buy&lang=en',
    );
    assert.equal(marketPath(p), path);
    assert.equal(p.get('lang'), 'en');
    assert.equal(p.get('dest'), 'bali');
    assert.equal(p.has('project'), false);
    assert.equal(p.has('view'), false);
    for (const key of ['svc', 'exp', 'inv', 'reMode'])
      assert.equal(p.get(key), key === n[4] ? n[5] : null);
  }
});

test('regional history entries and project identities cannot collide', () => {
  const key = (path: string, query = '') =>
    marketPageKey(marketParams(path, query));
  const path = '/phuket/real-estate/rentals';
  assert.notEqual(key(path), key('/bali/real-estate/rentals'));
  assert.notEqual(key(path), key('/', '?tab=stays&project=rentals'));
  const monthlyPath = '/phuket/real-estate/monthly';
  assert.notEqual(key(path), key(monthlyPath));
  assert.equal(key(monthlyPath), key(path, '?lang=en&reMode=rent_long'));
  assert.equal(key(monthlyPath), key(monthlyPath, '?reMode=rent_short'));
  assert.equal(key(path).startsWith('stays|'), true);
  assert.equal(
    marketPath(new URLSearchParams('tab=stays&reMode=rent_invalid')),
    '/phuket/real-estate',
  );
});

test('purchase navigation is independent and legacy purchase filters migrate safely', () => {
  assert.equal(parentHub('investments')?.id,'investments');
  assert.equal(marketRoute('/phuket/real-estate/developers')?.hub.id,'investments');
  const legacy=marketParams('/','?tab=stays&reMode=buy&lang=ru&dest=bali');
  assert.equal(marketPath(legacy),'/bali/real-estate/resale');
  assert.equal(legacy.has('reMode'),false);
  assert.equal(marketParams('/','?tab=stays&project=qa&reMode=buy').get('tab'),'stays');
});

test('old assignment bookmarks select the off-plan channel without adding another top-level category',()=>{
 const old=marketParams('/phuket/real-estate/assignments','?lang=ru')
 const path='/phuket/real-estate/new-developments'
 assert.equal(old.get('inv'),'assignments')
 assert.equal(marketPath(old),path)
 assert.equal(marketParams(path,old.toString()).get('inv'),'assignments')
 assert.equal(marketParams(path,'?inv=resale').get('inv'),'new_builds')
 assert.equal(marketParams('/phuket/real-estate/resale','?inv=assignments').get('inv'),'resale')
 assert.equal(niches.some(n=>String(n[1])==='assignments'),false)
})

test('the path alone restores marketplace identity and preserves legacy sales entry points', () => {
  const sales = marketParams('/', '?tab=investments&dest=bali');
  assert.equal(marketCanonicalHref(sales, 'ru'), '/bali/real-estate/sale?lang=ru');
  assert.equal(marketPageKey(sales), marketPageKey(marketParams('/bali/real-estate/sale', '?lang=ru')));
  const tours = marketParams('/', '?tab=charters&exp=hub%3Atours&role=provider');
  assert.equal(marketCanonicalHref(tours, 'ru'), '/phuket/experiences/tours?lang=ru');
  assert.equal(marketPath(marketParams('/phuket/real-estate/rentals', '?reMode=rent_long')), '/phuket/real-estate/monthly');
  assert.equal(marketParams('/phuket/real-estate', '?view=featured').get('view'), 'featured');
});
