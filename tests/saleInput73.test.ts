import test from 'node:test';
import assert from 'node:assert/strict';
import { saleHundredths } from '../src/domain/saleFinanceInput';
import { saleCommissionUsd } from '../src/domain/saleFinance';

test('contract percent and actual amount support both interfaces without decimal drift', () => {
  for (const [rate, actual] of [
    ['2,75', '2750,01'],
    ['2.75', '2750.01'],
  ]) {
    const amount = saleCommissionUsd(
      saleHundredths('100000.20') / 100,
      saleHundredths(rate),
    );
    assert.equal(amount, 2750.01);
    assert.equal(amount, saleHundredths(actual) / 100);
    assert.notEqual(amount, saleHundredths('2750.00') / 100);
  }
  assert.equal(saleHundredths('0.1'), 10);
  assert.equal(saleHundredths(' 100 '), 10000);
});

test('ambiguous prices, negatives and percentages above 100 cannot produce a receipt', () => {
  for (const value of [
    '',
    ' ',
    '-1',
    '1e4',
    '1.005',
    '1,000.00',
    '1 000',
    'nan',
    '9'.repeat(32),
  ])
    assert.equal(saleHundredths(value), 0);
  for (const value of ['0', '100.01', '120', '1000.00'])
    assert.equal(saleCommissionUsd(1000, saleHundredths(value)), 0);
});
