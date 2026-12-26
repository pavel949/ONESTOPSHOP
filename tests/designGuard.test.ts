import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// @ts-ignore -- plain ESM script shared by the CLIs
import {RULES, scanText, scanTree, countByRule, compareBaseline, readBaseline, runCli} from '../scripts/designGuard.mjs';
import {pageMeta} from '../src/domain/pageMeta';

const rules = (text: string, path = 'src/components/X.tsx') => scanText(text, path).map((v: {rule: string}) => v.rule);

test('design guard flags forbidden patterns in components', () => {
  const bad = [
    '<div className="bg-[#FDECEC] text-slate-600 rounded-xl text-[11px]">x</div>',
    '<input className="border border-ink/10 outline-none" />',
    "t('Готово!','Done')",
    "t('','English only')",
  ].join('\n');
  assert.deepEqual([...new Set(rules(bad))].sort(), [
    'arbitrary-font', 'empty-translation', 'hex-literal', 'outline-none-no-focus', 'palette-color', 'radius-outside-ui', 'ru-exclamation', 'tiny-font',
  ]);
});

test('design guard accepts tokens, focus-visible and the ui primitives folder', () => {
  const good = '<button className="bg-brand text-ink rounded-card text-xs outline-none focus-visible:outline-2">{t(\'Найти\',\'Search\')}</button>';
  assert.deepEqual(rules(good), []);
  assert.deepEqual(rules('<div className="rounded-xl text-[11px] bg-slate-50" />', 'src/components/ui/Card.tsx'), []);
});

test('outline-none with focus-visible on the same element passes', () => {
  assert.deepEqual(rules('<input className="outline-none focus-visible:ring-2" />'), []);
  assert.deepEqual(rules('<input className="focus-visible:ring-2" />'), []);
});

test('baseline blocks growth and reports improvements', () => {
  const baseline = {['hex-literal']: 2, ['palette-color']: 5};
  const same = compareBaseline({['hex-literal']: 2, ['palette-color']: 5}, baseline);
  assert.deepEqual(same.regressions, []);
  const worse = compareBaseline({['hex-literal']: 3, ['palette-color']: 5}, baseline);
  assert.deepEqual(worse.regressions, [{rule: 'hex-literal', count: 3, allowed: 2, over: 1}]);
  const better = compareBaseline({['hex-literal']: 1, ['palette-color']: 5}, baseline);
  assert.deepEqual(better.improvements, [{rule: 'hex-literal', count: 1, allowed: 2}]);
  // A new rule starts at zero until the baseline is updated.
  assert.equal(compareBaseline({['tiny-font']: 1}, {}).regressions.length, 1);
});

test('CLI fails on a new violation and passes after --update', () => {
  const root = mkdtempSync(join(tmpdir(), 'design-'));
  const file = join(root, 'design-baseline.json');
  writeFileSync(file, JSON.stringify(Object.fromEntries(Object.keys(RULES).map((r: string) => [r, 0]))) + '\n');
  const src = join(root, 'src', 'components');
  mkdirSync(src, {recursive: true});
  writeFileSync(join(src, 'Ok.tsx'), 'export const x = <p className="text-ink">ok</p>;\n');
  const quiet = console.log;
  console.log = () => {};
  try {
    assert.equal(runCli({root: join(root, 'src'), baselineFile: file, kind: 'design', args: []}), 0);
    writeFileSync(join(src, 'Bad.tsx'), 'export const y = <p className="bg-rose-500">bad</p>;\n');
    console.error = () => {};
    assert.equal(runCli({root: join(root, 'src'), baselineFile: file, kind: 'design', args: []}), 1);
    assert.equal(runCli({root: join(root, 'src'), baselineFile: file, kind: 'design', args: ['--update']}), 0);
    assert.equal(readBaseline(file)['palette-color'], 1);
    assert.equal(runCli({root: join(root, 'src'), baselineFile: file, kind: 'design', args: []}), 0);
  } finally {
    console.log = quiet;
  }
});

test('the repository itself stays within the committed baseline', () => {
  const url = new URL('../src', import.meta.url).pathname;
  const baseline = readBaseline(new URL('../scripts/design-baseline.json', import.meta.url).pathname);
  const counts = countByRule(scanTree(url));
  assert.deepEqual(compareBaseline(counts, baseline).regressions, []);
});

test('page titles follow "Страница · Место | myUNO" in both languages', () => {
  assert.equal(pageMeta('stays', 'ru', 'Пхукет', 'Таиланд').title, 'Аренда · Пхукет | myUNO');
  assert.equal(pageMeta('stays', 'en', 'Phuket', 'Thailand').title, 'Rent · Phuket | myUNO');
  assert.equal(pageMeta('investments', 'ru', 'Пхукет', 'Таиланд').title, 'Покупка · Пхукет | myUNO');
  assert.equal(pageMeta('investments', 'en', 'Phuket', 'Thailand').title, 'Buy · Phuket | myUNO');
  assert.equal(pageMeta('experiences', 'ru', 'Пхукет', 'Таиланд').title, 'Впечатления · Пхукет | myUNO');
  assert.equal(pageMeta('experiences', 'en', 'Phuket', 'Thailand').title, 'Experiences · Phuket | myUNO');
  assert.equal(pageMeta('home', 'ru', 'Пхукет', 'Таиланд').title, 'Аренда, впечатления и услуги · Пхукет | myUNO');
  assert.equal(pageMeta('services', 'en', 'Phuket', 'Thailand').title, 'Services · Phuket | myUNO');
  assert.equal(pageMeta('crm-profile', 'ru', 'Пхукет', 'Таиланд').title, 'Мой кабинет | myUNO');
  assert.equal(pageMeta('stays', 'ru', 'Пхукет', 'Таиланд', 'Aria Residences').title, 'Aria Residences · жилой комплекс · Пхукет | myUNO');
  assert.match(pageMeta('experiences', 'ru', 'Пхукет', 'Таиланд', undefined, 'about', undefined, 'events').description, /Афиша событий/);
  assert.match(pageMeta('experiences', 'en', 'Phuket', 'Thailand', undefined, 'about', undefined, 'wellness').description, /wellness/i);
});
