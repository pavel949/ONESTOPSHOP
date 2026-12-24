import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSituations } from '../src/domain/situations';
import { oneSlip, showcaseSearch, stem } from '../src/utils/showcaseSearch';

const search = (query: string, more = {}) => showcaseSearch(query, { ru: true, lang: 'ru', situations: defaultSituations, ...more });
const ids = (query: string, group: string, more = {}) => search(query, more).find((g) => g.group === group)?.hits.map((h) => h.id) ?? [];

test('questions visitors ask lead to the cards the site already shows', () => {
  assert.ok(ids('Вилла с бассейном', 'stays').includes('layantara-villa-resort'));
  for (const query of ['врач', 'нужен врач', 'больница', 'doctor']) assert.equal(ids(query, 'life')[0], 'doctor', query);
  for (const query of ['с ребёнком', 'с детьми', 'kids']) assert.ok(ids(query, 'life').includes('kids'), query);
  for (const query of ['ресторан', 'рестораны', 'ресторн', 'поесть']) assert.ok(ids(query, 'dining').length > 0, query);
  assert.ok(ids('слоны', 'trips').length > 0);
  assert.ok(ids('уборка', 'services').length > 0);
  assert.ok(ids('букет', 'flowers').length > 0);
});

test('the closest group comes first and a passing mention does not crowd it out', () => {
  assert.equal(search('ресторан')[0].group, 'dining');
  assert.equal(search('врач')[0].group, 'life');
  for (const query of ['вилла с бассейном', 'купить квартиру']) assert.equal(search(query)[0].group, 'stays', query);
  assert.equal(search('букет')[0].group, 'flowers');
  assert.equal(search('яхта')[0].group, 'trips');
  assert.ok(!search('ресторан').some((g) => g.group === 'stays'));
  assert.ok(!ids('авто', 'services').some((id) => /bouquet/.test(id)));
});

test('every word narrows the search, and noise finds nothing', () => {
  const all = search('вилла', { perGroup: 99 }).find((g) => g.group === 'stays')!.total;
  const layan = search('вилла лаян', { perGroup: 99 }).find((g) => g.group === 'stays')!.total;
  assert.ok(layan > 0 && layan <= all);
  for (const query of ['', 'на', 'пхукет', 'xqzv', 'вилла xqzv']) assert.deepEqual(search(query), [], query);
});

test('cards already listed are not repeated, and Bali gets no Phuket cards', () => {
  assert.ok(!ids('Вилла с бассейном', 'stays', { skip: new Set(['layantara-villa-resort']) }).includes('layantara-villa-resort'));
  assert.ok(search('врач', { destination: 'bali' }).every((g) => g.group === 'life'));
});

test('links open the card in the language of the page', () => {
  for (const { hits } of [...search('ресторан'), ...search('массаж'), ...search('вилла')])
    for (const hit of hits) assert.match(hit.href, /[?&]lang=ru/);
});

test('word roots and single slips', () => {
  assert.equal(stem('бассейном'), stem('бассейн'));
  assert.equal(stem('врача'), 'врач');
  assert.ok(oneSlip('ресторн', 'ресторан') && oneSlip('вилал', 'вилла') && !oneSlip('врач', 'грамм'));
});
