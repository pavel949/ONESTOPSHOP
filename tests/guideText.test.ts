import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Timestamp } from 'firebase-admin/firestore';
import { articles, defaultGuides } from '../src/data/guideDefaults';
import { draftGuides, mergeGuides } from '../src/domain/guideBook';
import { guideBlocks, guideInline, readArticle, writeArticle } from '../src/domain/guideText';
import { lifestyleGuides } from '../src/domain/lifestyleGuides';

test('the editor opens the whole built-in guide: nothing is lost when it is published back', () => {
  for (const article of articles)
    for (const lang of [0, 1] as const) {
      const read = readArticle(writeArticle(article, lang));
      assert.equal(read.intro, article.intro[lang], article.id);
      assert.deepEqual(read.sections, article.sections.map((s) => ({ heading: s.heading[lang], body: s.body[lang] })), article.id);
      assert.deepEqual(read.checklist, article.checklist.map((c) => c[lang]), article.id);
      const row = defaultGuides.find((g) => g.id === article.id)!;
      assert.ok(row.body.length <= 30000 && row.en && row.en.body.length <= 30000 && row.title.length <= 160);
    }
  assert.equal(new Set(defaultGuides.map((g) => g.id)).size, defaultGuides.length);
});

test('older texts keep their first-line headings; links stay on https, tel and own pages', () => {
  assert.deepEqual(guideBlocks('Вступление\n\nЧто взять\nПаспорт\nПрава'), [
    { type: 'text', text: 'Вступление' },
    { type: 'heading', text: 'Что взять' },
    { type: 'text', text: 'Паспорт\nПрава' },
  ]);
  assert.deepEqual(guideBlocks('## Шаги\n- [ ] Один\n- [x] Два\n\n- пункт'), [
    { type: 'heading', text: 'Шаги' },
    { type: 'steps', items: ['Один', 'Два'] },
    { type: 'list', items: ['пункт'] },
  ]);
  assert.deepEqual(guideInline('[a](https://a.test) [b](javascript:x) [c](//evil.test) **d** +66 76 123 456').filter((p) => p.href || p.bold), [
    { text: 'a', href: 'https://a.test' },
    { text: 'd', bold: true },
    { text: '+66 76 123 456', href: 'tel:+6676123456' },
  ]);
});

const at = Timestamp.fromMillis(1_800_000_000_000);
const content = { title: 'Новый гид', body: 'Текст', topic: 'Переезд', kind: 'Статья', area: 'Весь Пхукет', review: '', image: '', source: '', video: '', services: '' };
const doc = (id: string, patch = {}) => ({ id, data: { content, updated: at, published: at, hidden: false, ...patch } });

test('published editions replace the built-in text everywhere and withdrawals hold', () => {
  const id = 'phuket-school-shortlist';
  const rows = mergeGuides(defaultGuides, [
    doc(id),
    doc(id + '_en', { content: { ...content, title: 'New guide', body: 'Text' } }),
    doc('phuket-home-bills', { hidden: true, content: null }),
    doc('fresh'),
  ]);
  const guide = rows.find((g) => g.id === id)!;
  assert.equal(guide.title, 'Новый гид');
  assert.deepEqual(guide.en, { title: 'New guide', body: 'Text' });
  assert.ok(!rows.some((g) => g.id === 'phuket-home-bills' || g.id.endsWith('_en')));
  assert.equal(rows.find((g) => g.id === 'fresh')!.en, undefined);
  const cards = lifestyleGuides('en', rows);
  assert.equal(cards.find((c) => c.id === id)!.title, 'New guide');
  assert.ok(!cards.some((c) => c.id === 'phuket-home-bills' || c.id === 'fresh'), 'no Russian text on English pages');
  assert.equal(lifestyleGuides('ru', rows)[0].id, 'fresh');
  const withdrawn = mergeGuides(defaultGuides, [doc(id), doc(id + '_en', { hidden: true, content: null })]);
  assert.equal(withdrawn.find((g) => g.id === id)!.en, undefined);
  assert.deepEqual(draftGuides([doc('a'), doc('a_en', { content: { ...content, title: 'A' } })]).map((g) => [g.id, g.en?.title]), [['a', 'A']]);
});
