import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { legalCopy, companyFacts } from '../src/domain/legalCopy';
import { company } from '../src/domain/company';

test('legal pages publish the same structure in both languages', () => {
  for (const id of ['terms', 'privacy', 'company'] as const) {
    assert.equal(legalCopy.ru[id].length, legalCopy.en[id].length, id);
    legalCopy.en[id].forEach((s, i) => assert.equal(legalCopy.ru[id][i].text.length, s.text.length, `${id} #${i}`));
  }
});

test('company details name the registered entity and its public mailbox', () => {
  for (const lang of ['en', 'ru'] as const) {
    const facts = companyFacts(lang).map(([, v]) => v).join(' ');
    assert.match(facts, /0835566023587/);
    assert.ok(facts.includes(company.email));
    assert.ok(facts.includes('5,000,000 THB'));
  }
});

test('privacy policy names only processors the code actually uses', () => {
  const text = JSON.stringify(legalCopy);
  assert.ok(existsSync('server/stripe.ts') && /Stripe/.test(text));
  assert.match(readFileSync('server.ts', 'utf8'), /@google\/genai/);
  assert.doesNotMatch(text, /24\/7|круглосуточн[а-я]* (?:поддержк|служб)|cookie banner|Facebook Pixel|Google Analytics/i);
});
