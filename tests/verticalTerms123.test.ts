import test from 'node:test';
import assert from 'node:assert/strict';
import { verticalTermsFromForm } from '../src/domain/verticalTerms';

test('vertical editor reads fee and response time within the server limits', () => {
  assert.deepEqual(verticalTermsFromForm('12', '30'), { commissionRate: 0.12, slaMinutes: 30 });
  assert.deepEqual(verticalTermsFromForm('0', '5'), { commissionRate: 0, slaMinutes: 5 });
  assert.deepEqual(verticalTermsFromForm('50', '10080'), { commissionRate: 0.5, slaMinutes: 10080 });
  assert.deepEqual(verticalTermsFromForm('17.5', '45'), { commissionRate: 0.175, slaMinutes: 45 });
  // The server rounds the stored rate to one decimal of a percent; the editor stores the same value.
  assert.equal(Math.round(verticalTermsFromForm('12.34', '30')!.commissionRate * 1000) / 10, 12.3);
  for (const [pct, sla] of [['', '30'], ['12', ''], ['-1', '30'], ['50.1', '30'], ['abc', '30'], ['12', '4'], ['12', '10081'], ['12', '30.5']])
    assert.equal(verticalTermsFromForm(pct, sla), null, `${pct} / ${sla}`);
});
