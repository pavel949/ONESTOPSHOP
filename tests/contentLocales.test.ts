import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentLocales, resolveContentLocale, publishedAlternates } from '../src/domain/contentLocales';

test('content locales include all six interface languages', () => {
  assert.deepEqual(contentLocales, ['en','ru','fr','de','th','zh']);
});
test('fallback does not pretend an untranslated article is localized', () => {
  assert.equal(resolveContentLocale('zh-Hans', ['en','ru']), 'en');
  assert.equal(resolveContentLocale('th', ['ru','th']), 'th');
  assert.equal(resolveContentLocale('de', ['ru']), 'ru');
  assert.equal(resolveContentLocale('fr', []), undefined);
});
test('alternates require publication, explicit story identity and unique language', () => {
  const current = {locale:'en',status:'published',storyId:'a'} as const;
  const candidates = [
    {locale:'fr',status:'published',storyId:'a'},
    {locale:'de',status:'draft',storyId:'a'},
    {locale:'zh',status:'published',storyId:'b'},
    {locale:'th',status:'published'},
    {locale:'en',status:'published',storyId:'a'},
    {locale:'fr',status:'published',storyId:'a'},
  ] as const;
  assert.deepEqual(publishedAlternates(current as typeof candidates[number] | typeof current,candidates).map(a=>a.locale), ['fr']);
});
