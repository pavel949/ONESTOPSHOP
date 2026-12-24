import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultGuides } from '../src/data/guideDefaults';
import { phuketServices } from '../src/data/phuketServices';
import { relocationTaskCopy } from '../src/data/relocationTasks';
import { marketCanonicalHref, marketPageKey, marketParams, marketPath } from '../src/domain/marketHubs';
import { chapterOf, chapters, defaultSituations, matchesWords, mergeSituations, planNote, planSituation, situationText, visibleSituations } from '../src/domain/situations';
import { SOS_TOPICS, sosGuides } from '../src/domain/sosTopics';
import { renderLifePage } from '../server/prerender';

const guides = new Set(defaultGuides.map((g) => g.id));
const find = (q: string) => defaultSituations.filter((s) => matchesWords(situationText(s), q)).map((s) => s.id);

test('every guide, service and emergency topic a situation names exists', () => {
  for (const s of defaultSituations) {
    for (const id of s.guides) assert.ok(guides.has(id), s.id + ' → guide ' + id);
    for (const id of s.services) assert.ok(phuketServices.some((v) => v.leaf === id), s.id + ' → service ' + id);
    if (s.sos) assert.ok(SOS_TOPICS.some((topic) => topic.id === s.sos), s.id + ' → SOS ' + s.sos);
  }
  for (const [topic, ids] of Object.entries(sosGuides)) for (const id of ids) assert.ok(guides.has(id), topic + ' → ' + id);
});
test('ids are unique and every chapter has situations', () => {
  assert.equal(new Set(defaultSituations.map((s) => s.id)).size, defaultSituations.length);
  assert.ok(chapters.every((c) => defaultSituations.some((s) => s.chapter === c.id)));
});
test('people find a situation by their own words', () => {
  assert.ok(find('залог').includes('deposit'));
  assert.ok(find('ВИЗЫ').includes('visa'));
  assert.ok(find('детский сад').includes('school'));
  assert.ok(find('fast-track').includes('entry'));
  assert.ok(find('бордер ран').length === 0 || find('бордер ран').includes('entry'));
  assert.ok(!matchesWords('способ оплаты', 'сос'));
  assert.deepEqual(find('zzznomatch'), []);
});
test('the saved list decides order and content; broken rows cannot break the page', () => {
  const [first, second, ...rest] = defaultSituations;
  const rows = mergeSituations([{ ...second, ru: 'Новое имя' }, { id: 'plan', chapter: 'live', ru: 'x', en: 'x' }, null, { id: 'BAD ID' }, { ...first, hidden: true },
    { id: 'my-own', chapter: 'live', ru: 'Своя', en: 'Own', guides: 'no', services: [1, 'legal'] }]);
  assert.deepEqual(rows.slice(0, 3).map((r) => r.id), [second.id, first.id, 'my-own']);
  assert.equal(rows[0].ru, 'Новое имя');
  assert.deepEqual(rows[2].services, ['legal']);
  assert.equal(rows.length, rest.length + 3);
  assert.ok(!visibleSituations(rows).some((r) => r.id === first.id));
  assert.equal(mergeSituations(undefined), defaultSituations);
});
test('old addresses open the new pages and each situation has its own', () => {
  const at = (path: string, search = '') => marketParams(path, search);
  assert.equal(marketPath(at('/', '?tab=situations&sit=family_kids')), '/phuket/life');
  assert.equal(at('/', '?tab=situations&sit=family_kids').get('sit'), 'move');
  assert.equal(chapterOf('__proto__'), undefined);
  assert.equal(marketPath(at('/', '?tab=relocation')), '/phuket/life/plan');
  assert.equal(at('/bali/life/plan').get('tab'), 'relocation');
  const school = at('/phuket/life/school', '?lang=en');
  assert.deepEqual([school.get('tab'), school.get('life'), marketCanonicalHref(school, 'en')], ['situations', 'school', '/phuket/life/school?lang=en']);
  assert.notEqual(marketPageKey(school), marketPageKey(at('/phuket/life')));
});
test('a crawler reads the list, a situation with its guides, and nothing for an unknown address', () => {
  const template = '<html lang="ru"><head><title>x</title><meta name="description" content="x" /><link rel="canonical" href="x" /></head><body><div id="root"></div></body></html>';
  const content = { situations: defaultSituations, guides: defaultGuides };
  const page = (id?: string, dest = 'phuket') => renderLifePage(template, 'https://example.org', dest, 'ru', content, id);
  assert.ok(defaultSituations.every((s) => page()!.includes('/phuket/life/' + s.id)));
  const lease = page('lease')!;
  assert.ok(lease.includes('<h1>Снять жильё надолго</h1>') && lease.includes('/phuket/guides/rent-check'));
  assert.ok(lease.includes('<link rel="canonical" href="https://example.org/phuket/life/lease?lang=ru"'));
  assert.equal(page('nothing-here'), undefined);
  assert.equal(page('tm30', 'bali'), undefined);
  assert.ok(!page('lease', 'bali')!.includes('/phuket/guides/'));
});
test('a step in the plan remembers its situation without showing a technical note', () => {
  const task = { title: 'Проверить договор', details: planNote('lease') };
  assert.equal(planSituation(task), 'lease');
  assert.deepEqual(relocationTaskCopy(task, (ru) => ru), { title: task.title, details: '' });
});
