import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { isForSale } from '../src/domain/buySearch.ts';

// Exercise the component helpers without initializing Firebase or a browser.
const source = ts.createSourceFile('Hub.tsx', readFileSync(new URL('../src/components/RealEstateHub.tsx', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true);
const helpers = source.statements.filter(n => ts.isFunctionDeclaration(n) &&
  ['initialDeal', 'addDaysIso', 'diffDays'].includes(n.name?.text)).map(n => n.getText(source)).join('\n');
const { initialDeal, addDaysIso, diffDays } = new Function('isForSale',
  ts.transpile(helpers) + '\nreturn {initialDeal, addDaysIso, diffDays}')(isForSale);

test('mixed inventory preserves monthly, nightly and buyer intent', () => {
  const mixed = { dealModes: ['rent_short', 'rent_long', 'buy_resale'], minPricePerNight: 90 };
  for (const mode of ['rent_short', 'rent_long', 'buy']) assert.equal(initialDeal(mode, mixed), mode);
  assert.equal(initialDeal('all', mixed), 'rent_short');
  assert.equal(initialDeal('all', { ...mixed, minPricePerNight: 0 }), 'rent_long');
});

test('guest dates round trip through DST, leap day and beyond 60 nights without shortening', () => {
  const old = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    for (const count of [1, 12, 61, 180, 181]) {
      const end = addDaysIso('2028-02-29', count);
      assert.equal(diffDays('2028-02-29', end), count);
    }
  } finally {
    if (old === undefined) delete process.env.TZ;
    else process.env.TZ = old;
  }
});
