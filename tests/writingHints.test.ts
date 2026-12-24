import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultGuides } from '../src/data/guideDefaults';
import { defaultSituations } from '../src/domain/situations';
import { guideLead, limits, over, roomFor, similarTitle, structureHints, toneHints } from '../src/domain/writingHints';

const ru = (text: string) => text;
test('every text already on the site fits its own limits', () => {
  for (const g of defaultGuides) for (const x of [g, g.en]) {
    if (!x) continue;
    assert.equal(over(x.title, limits.guideTitle), 0, x.title);
    assert.equal(over(guideLead(x.body), limits.guideLead), 0, x.title);
  }
  for (const s of defaultSituations) for (const x of [s.ru, s.en]) assert.equal(over(x, limits.situationTitle), 0, x);
});
test('existing guides raise no false alarms about tone or structure', () => {
  const noise = defaultGuides.flatMap((g) => [g, g.en].flatMap((x) => (x ? [...toneHints(x.title + '\n' + x.body, ru), ...structureHints(x.body, ru)].map((h) => x.title + ': ' + h) : [])));
  // The tourist police line really does answer around the clock; the hint asks to check exactly that.
  assert.ok(noise.length <= 2 && noise.every((x) => /часы работы/.test(x)), noise.join('\n'));
});
test('hints catch promises, lower-case «вы», shouting, tags and dead links', () => {
  for (const [text, hint] of [
    ['Помощь 24/7', /часы работы/], ['Гарантируем доход 8%', /доход/], ['Деньги на эскроу', /эскроу/], ['Мы поможем Вам, если вы напишете', /одно написание/], ['Мы поможем тебе', /на «Вы»/],
    ['Скорее!!', /одного знака/], ['ТОЛЬКО СЕГОДНЯ', /заглавными/], ['<b>Важно</b>', /HTML/],
  ] as const) assert.match(toneHints(text, ru).join(), hint, text);
  assert.deepEqual(toneHints('Мы поможем Вам. Выставка открыта. Звоните!', ru), []);
  assert.match(structureHints('Абзац [сюда](https://)', ru).join(), /без адреса/);
  assert.match(structureHints('а'.repeat(601), ru).join(), /разделите/);
});
test('room for an interface text follows the original phrase', () => {
  assert.deepEqual(roomFor('Войти', 'Sign in'), { good: 12, max: 23 });
  assert.equal(over('Войти', roomFor('Войти')), 0);
});
test('a near-duplicate guide is named, unrelated ones are not', () => {
  const titles = ['Как продлить визу на Пхукете', 'Аренда байка без ошибок'];
  assert.equal(similarTitle('Продлить визу на Пхукете', titles), titles[0]);
  assert.equal(similarTitle('Где купить фрукты на Пхукете', titles), undefined);
});
