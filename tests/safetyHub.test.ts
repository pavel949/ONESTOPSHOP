import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import LifeSituationsHub,{LIFE_SITUATIONS_CATALOG as catalogue} from '../src/components/LifeSituationsHub';

const noop = () => {};
const render = (initialQuery = '') => renderToStaticMarkup(createElement(LifeSituationsHub,{
  initialQuery, destinationId:'phuket', destinationName:'Phuket', profile:null, isAuthenticated:false,
  onRequireAuth:noop, onOpenSos:noop, onNavigateMarketplace:noop, onCreateEnquiry:async()=>{}
}));
const title = catalogue.find(item=>item.id==='sit_airport_transfer')!.titleRu;

test('guest safety entry has direct emergency links and topics before any offer',()=>{
  const html = render();
  assert.ok(html.includes('tel:1669') && html.includes('tel:191'));
  assert.ok(html.includes('Все ситуации') && html.includes('Выберите тему'));
  assert.ok(!html.includes(title));
});
test('specific query opens matching help and no match removes empty topics',()=>{
  assert.ok(render(title).includes(title));
  const empty = render('zzznomatch123');
  assert.ok(!empty.includes('aria-label="Все темы"'));
  assert.ok(empty.includes('Сбросить фильтры') && empty.includes('tel:1669'));
});
