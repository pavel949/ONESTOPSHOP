import { CurrencyProvider } from '../src/currency';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LanguageProvider } from '../src/i18n';
import ResidenceLanding from '../src/components/ResidenceLanding';
import { GuideContact } from '../src/components/GuideContact';
import { homes, findCards, directions } from '../src/data/bangGuide';

// Columns A–C of OneStopShop-acceptance.xlsx / Комплексы, rows 4–9, 2026-12-13.
// Remaining fields are independent local observations. No workbook or live Firestore needed to rerun.
const checks = [
  ['Oceanstone Phuket', 84, 6, 'oceanstone', 6, 4, []],
  ['Capri Residence Bang Tao', 231, 8, 'capri', 6, 4, [850]],
  // Superseded by the 39-unit Reservations roster and 2026–27 resort card.
  ['Layantara Villa Resort', 39, 8, 'layantara', 7, 3, []],
  ['The Title Heritage Bang-Tao', 789, 8, 'heritage', 12, 5, []],
  ['The Title Legendary Bang-Tao', 637, 8, 'legendary', 12, 5, [700]],
  ['THE BASE Cherngtalay', 341, 8, 'base', 9, 5, [700, 2600, 3600, 4800]],
] as const;
const root = 'public/bang/homes/';
const originals = {
  ...JSON.parse(readFileSync(root + 'sources.json', 'utf8')).images,
  ...JSON.parse(readFileSync(root + 'sources78.json', 'utf8')),
};
function metres(text: string) {
  const values = Array.from(
    text.matchAll(/(\d+(?:[.,]\d+)?)\s*(km|км|m|м)(?=[\s,.]|$)/gu),
    (m) =>
      Math.round(
        Number(m[1].replace(',', '.')) * (m[2].length === 2 ? 1000 : 1),
      ),
  );
  return [...new Set(values)].sort((a, b) => a - b);
}
function https(url: string) {
  const parsed = new URL(url);
  assert.equal(parsed.protocol, 'https:');
  assert.ok(parsed.hostname.includes('.'));
}

function render(
  item: (typeof homes)[number],
  lang: string,
  authenticated: boolean,
) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  try {
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: { search: '?lang=' + lang },
        localStorage: { getItem: () => (lang === 'en' ? 'ru' : 'en') },
      },
      configurable: true,
    });
    const fail = async () => {
      throw Error('Rendering must not submit an enquiry');
    };
    const children = h(
      GuideContact.Provider,
      { value: { authenticated, signIn: fail, send: fail } },
      h(ResidenceLanding, { item, back: () => {} }),
    );
    return renderToStaticMarkup(h(LanguageProvider, { children:h(CurrencyProvider,{children}) }))
      .replaceAll('&amp;', '&')
      .replaceAll('&#x27;', "'");
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  }
}
for (const [name, total, n, prefix, amenities, nearby, distances] of checks) {
  test(name + ' / registry, maps, sources and localized discovery', () => {
    const items = homes.filter((x) => x.name === name);
    assert.equal(items.length, 1);
    const card = items[0],
      p = card.project;
    assert.equal(p.specifications.totalUnits, total);
    if (p.buildingLabels)
      assert.equal(new Set(p.buildingLabels).size, p.specifications.buildings);
    assert.ok(p.minAreaSqm > 0 && p.minAreaSqm <= p.maxAreaSqm);
    assert.ok(
      card.lat! > 7.7 &&
        card.lat! < 8.2 &&
        card.lng! > 98.2 &&
        card.lng! < 98.5,
    );
    const url = new URL(directions(card));
    assert.equal(url.origin, 'https://www.google.com');
    assert.equal(url.searchParams.get('query'), card.lat + ',' + card.lng);
    assert.match(card.address, /Phuket/);
    const sources = new Set([
      card.source,
      ...(card.sources ?? []),
      p.developerWebsite,
      ...p.sources,
    ]);
    assert.ok(sources.size >= 4);
    sources.forEach(https);
    assert.equal(p.amenities.length, amenities);
    assert.equal(p.amenitiesEn.length, amenities);
    assert.equal(p.nearby.length, nearby);
    assert.equal(p.nearbyEn.length, nearby);
    assert.equal(card.tags.length, card.tagsEn.length);
    const area = prefix === 'layantara' ? 'Thep Krasattri' : 'Bangtao';
    assert.equal(card.area, area);
    for (const q of [
      card.name,
      p.amenities[0],
      p.amenitiesEn[0],
      p.nearby[0],
      p.nearbyEn[0],
    ]) {
      assert.ok(
        findCards('homes', q, area, p.propertyClass ?? 'condo').some(
          (c) => c.id === card.id,
        ),
        q,
      );
    }
    assert.deepEqual(
      metres([card.description, ...p.nearby].join(' ')),
      distances,
    );
    assert.deepEqual(metres([card.en, ...p.nearbyEn].join(' ')), distances);
  });
  test(name + ' / RU and EN landing, guest and signed-in states', () => {
    const card = homes.find((c) => c.name === name)!,
      p = card.project;
    for (const lang of ['ru', 'en']) {
      const ru = lang === 'ru';
      const values = ru
        ? [
            card.description,
            p.developerDescription,
            ...p.amenities,
            ...p.nearby,
            ...card.tags,
          ]
        : [
            card.en,
            p.developerDescriptionEn,
            ...p.amenitiesEn,
            ...p.nearbyEn,
            ...card.tagsEn,
          ];
      for (const authenticated of [false, true]) {
        const html = render(card, lang, authenticated);
        for (const value of [
          ...values,
          ru ? 'Ваш хост' : 'Your host', 'myUNO',
          ...(p.details ?? []).map((d) => (ru ? d.ru : d.en)),
          card.address,
          directions(card),
          p.developerWebsite,
          // The resort header shows two photos beside its film; the rest open from "All photos · 8".
          ...card.images.slice(0, prefix==='layantara' ? 2 : 5),
          ...(prefix==='layantara'?['/bang/layantara/pool.mp4','layantara_cover_1272.webp','id="villa-terms"','id="mice"','id="villa-types"',ru?'Календарь вилл':'Villa calendar', '3BR Grand Deluxe G8','2BR Superior',ru?'Связаться с хостом':'Contact your host']:[
          ru ? 'Правила проживания' : 'House rules',
          prefix==='capri' ? (ru?'Пока нет опубликованных вариантов аренды':'No rentals listed yet') :
            (ru?'Цена по запросу':'Price on request'),
          ru ? '>Покупка<' : '>Buy<']),
          authenticated
            ? ru
              ? 'Отправить запрос'
              : 'Send enquiry'
            : ru
              ? 'Или войти и отправить заявку на сайте'
              : 'Or sign in to send it here',
          // WhatsApp needs no account and is the main channel for guests who are not signed in.
          ...(authenticated?[]:[ru?'WhatsApp — без регистрации':'WhatsApp — no sign-up']),
        ])
          assert.ok(value.trim() && html.includes(value), value);
        assert.ok(!html.includes(ru ? card.en : card.description));
        assert.equal(
          html.split('?lang=' + lang + '&tab=stays&view=projects&project=')
            .length - 1,
          3,
        );
      }
    }
  });
  test(name + ' / local WebP container and individual provenance', () => {
    const card = homes.find((c) => c.name === name)!;
    const counts:Record<string,number> = {heritage:81,legendary:42,base:35,capri:19,serenity:22,oceanstone:18};
    assert.equal(new Set(card.images).size, counts[prefix] ?? n);
    for (const [i, path] of card.images.entries()) {
      if (prefix in counts) {
        assert.ok(path.startsWith('/bang/common/'+card.id+'/'));
        assert.match(basename(path), /^\d+\.webp$/);
      } else {
        // Every numbered photo is present once; the card chooses which one leads.
        assert.ok(card.images.includes('/bang/homes/' + prefix + '-' + (i + 1) + '.webp'));
        https(originals[basename(path)]);
      }
      const b = readFileSync('public' + path);
      assert.equal(b.toString('ascii', 0, 4), 'RIFF');
      assert.equal(b.readUInt32LE(4) + 8, b.length);
      assert.equal(b.toString('ascii', 8, 12), 'WEBP');
    }
  });
}
test('unique gallery files and distinct reference pins', () => {
  const cards = homes.filter((h) => checks.some(([name]) => name === h.name));
  assert.equal(new Set(cards.map(directions)).size, 6);
  const paths = cards.flatMap((c) => c.images);
  assert.equal(paths.length, 203);
  assert.equal(
    new Set(
      paths.map((path) =>
        createHash('sha256')
          .update(readFileSync('public' + path))
          .digest('hex'),
      ),
    ).size,
    paths.length,
  );
});

test('Layantara can be found by Layan text search independently of the administrative district', () => {
  for (const q of [
    'Лаян',
    'Layan',
    'Банг-Тао / Лаян',
    'Bang Tao / Layan',
    'Layantara',
  ]) {
    const withName = findCards('homes', q, 'all', 'villa');
    assert.ok(withName.some((c) => c.id === 'layantara-villa-resort'));
  }
});

test('Layantara is selectable from both districts without duplicating or relocating villas', () => {
  const id = 'layantara-villa-resort';
  for (const area of ['all', 'Bangtao', 'Thep Krasattri']) {
    for (const query of [
      '',
      'Layan',
      'Лаян',
      'Layantara',
      'Банг-Тао / Лаян',
      'Bang Tao / Layan',
    ]) {
      const found = findCards('homes', query, area, 'villa').filter(
        (row) => row.id === id,
      );
      assert.equal(found.length, 1);
      assert.equal(found[0].area, 'Thep Krasattri');
      assert.equal(
        found[0].address,
        '215 Moo 4, Thep Krasattri, Thalang, Phuket 83110',
      );
      assert.equal(
        new URL(directions(found[0])).searchParams.get('query'),
        '8.019282,98.317673',
      );
    }
  }
  for (const other of ['Surin', 'Nai Yang'])
    assert.ok(!findCards('homes', '', other).some((c) => c.id === id));
  assert.ok(
    !findCards('homes', '', 'Bangtao', 'condo').some((c) => c.id === id),
  );
  assert.deepEqual(
    findCards('homes', '', 'Thep Krasattri').map((c) => c.id),
    [id],
  );
});

import {showcase} from '../src/domain/projectShowcase'
test('six managed residences show common spaces with no invented inventory',()=>{
  const ids = ['the-title-legendary-bang-tao','the-title-heritage-bang-tao','the-title-serenity-naiyang','the-base-cherngtalay','oceanstone-laguna','capri-residence-bang-tao']
  const rows=showcase('phuket',[],()=>undefined,{}).filter(r=>ids.includes(r.id))
  assert.deepEqual(rows.map(r=>r.id).sort(),ids.sort())
  const hashes=new Set<string>()
  for(const row of rows){
    assert.ok(row.visible && row.operating && !row.rental && !row.sale && !row.offPlan)
    assert.equal(row.image,row.h!.images[0])
    for(const path of row.h!.images){
      assert.ok(path.startsWith('/bang/common/'+row.id+'/'))
      const file=readFileSync('public'+path)
      assert.equal(file.toString('ascii',8,12),'WEBP')
      hashes.add(createHash('sha256').update(file).digest('hex'))
    }
  }
  assert.equal(hashes.size,217)
})

import {groupHomes,managedMatches,managed} from '../src/components/ManagedHomes'
test('managed apartments preserve capacities, filters and isolated photo sets without opening calendars',()=>{
  assert.equal(managed.length,15)
  assert.equal(managedMatches('B245',[],1,2)[0]?.id,'B245')
  assert.equal(managedMatches('B245',[],1,3).length,0)
  assert.equal(managedMatches('Ocean Stone',[],2,2)[0]?.bathrooms,2)
  assert.equal(managedMatches('H408',[],0,2)[0]?.sqm,null)
  assert.equal(managedMatches('',['Nai Yang'],0,2).length,2)
  assert.equal(managedMatches('',['Bangtao'],0,2).length,13)
  const photos=new Set<string>()
  for(const u of managed){
    assert.ok(u.item && u.images.length && u.availability==='request' && u.nightlyTHB===0 && !u.instantBook)
    assert.notEqual(u.project,'capri-residence-bang-tao')
    for(const image of u.images){
      const b=readFileSync('public/bang/apartments/'+image+'.webp')
      assert.equal(b.toString('ascii',8,12),'WEBP')
      photos.add(createHash('sha256').update(b).digest('hex'))
    }
  }
  assert.equal(photos.size,213)
})

test('rental groups keep canonical ids and narrow to the selected apartments',()=>{
  const groups=groupHomes(managed)
  assert.equal(new Set(groups.flat().map(u=>u.id)).size,managed.length)
  assert.ok(groups.every(group=>group.every(u=>u.project===group[0].project)))
  assert.equal(groupHomes(managedMatches('Херитейдж',[],0,2))[0].length,4)
  assert.equal(groupHomes(managedMatches('Legendary',[],0,2))[0].length,6)
  assert.deepEqual(groupHomes(managedMatches('F705',[],0,2)).flat().map(u=>u.id),['F705'])
})

import {matchesStayType,residenceOffers} from '../src/domain/residenceOffers'
test('multi-select treats Layantara as a villa resort and hotel exactly once',()=>{
  for(const kind of ['villa','hotel','villa,hotel','condo,hotel']){
    assert.equal(findCards('homes','','all',kind).filter(r=>r.id==='layantara-villa-resort').length,1)
  }
  assert.ok(matchesStayType(['condo','villa'],'serviced_apartment','apt'))
  assert.ok(matchesStayType(['serviced_apartment'],'condo','apt'))
  assert.equal(residenceOffers('layantara-villa-resort').rent,39)
  assert.equal(residenceOffers('the-base-cherngtalay').rent,2)
})
test('residence counts deduplicate rental periods and linked codes while allowing a parallel sale',()=>{
  const unit={unitId:'db123',unitCode:'D-201',name:'D201',availableCount:1,pricePerMonth:10,pricePerNight:1,salePrice:20}
  const project={dealModes:['rent_short','rent_long','buy_resale'],unitSummaries:[unit,unit,{...unit,unitId:'gone',availableCount:0}]} as any
  assert.deepEqual(residenceOffers('the-title-legendary-bang-tao',project),{rent:6,sale:1})
  assert.deepEqual(residenceOffers('other',{...project,dealModes:['rent_short']}),{rent:1,sale:0})
})
