import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { applyGuard, describePlan, validateTermsBundle, TermsError } from '../scripts/seedCommercialTerms';
import { readFileSync } from 'node:fs';

const fixture = 'tests/fixtures/terms-synthetic.json';
test('plan validates a synthetic bundle with the production readers and prints no prices', () => {
  const out = execFileSync(process.execPath, ['--import', 'tsx', 'scripts/seedCommercialTerms.ts', '--file', fixture], { encoding: 'utf8' });
  const plan = JSON.parse(out);
  assert.equal(plan.written, false);
  assert.equal(plan.plan.layantara.markupPercent, 25);
  assert.equal(plan.plan.transfers.zones, 13);
  assert.equal(out.includes('1000'), false);
});
test('invalid or unexpected data is rejected', () => {
  const good = JSON.parse(readFileSync(fixture, 'utf8'));
  assert.ok(validateTermsBundle(good));
  assert.ok(validateTermsBundle({ _help: 'note', ...good }));
  assert.throws(() => validateTermsBundle({ ...good, typo: 1 }), TermsError);
  assert.throws(() => validateTermsBundle({ ...good, extra: 1 }), TermsError);
  assert.throws(() => validateTermsBundle({ layantara: { ...good.layantara, markupPercent: -1 }, transfers: good.transfers }), TermsError);
  assert.throws(() => validateTermsBundle({ layantara: { ...good.layantara, ratePeriods: [{ from: '2026-02-01', until: '2026-03-01', column: 'Nope' }] } }), TermsError);
  assert.throws(() => validateTermsBundle({ transfers: { ...good.transfers, zones: good.transfers.zones.slice(1) } }), TermsError);
});
test('apply requires explicit consent, a production project id and not an emulator', () => {
  assert.throws(() => applyGuard({}, false), /SEED_TERMS_APPLY/);
  assert.throws(() => applyGuard({ SEED_TERMS_APPLY: 'yes' }, false), /LEDGER_PROJECT_ID/);
  assert.throws(() => applyGuard({ SEED_TERMS_APPLY: 'yes', LEDGER_PROJECT_ID: 'demo-x' }, false), /demo/);
  assert.throws(() => applyGuard({ SEED_TERMS_APPLY: 'yes', LEDGER_PROJECT_ID: 'prod', FIRESTORE_EMULATOR_HOST: '127.0.0.1:1' }, false), /demo or emulator/);
  assert.deepEqual(applyGuard({ SEED_TERMS_APPLY: 'yes', LEDGER_PROJECT_ID: 'prod' }, true), { project: 'prod', replace: true });
});
test('the documented template runs as-is in plan mode', () => {
  const out = execFileSync(process.execPath, ['--import', 'tsx', 'scripts/seedCommercialTerms.ts', '--file', 'docs/destination-in-a-box/commercial-terms.template.json'], { encoding: 'utf8' });
  const plan = JSON.parse(out);
  assert.equal(plan.plan.layantara.markupPercent, 10);
  assert.equal(plan.plan.layantara.rateWindows, 'built-in verified schedule');
  assert.equal(plan.plan.transfers.markupPercent, 10);
  assert.equal(out.includes('1400'), false);
});
test('describePlan lists markup, counts and dates', () => {
  const plan = validateTermsBundle(JSON.parse(readFileSync(fixture, 'utf8')));
  const d = describePlan(plan);
  assert.equal(d.layantara!.rateWindows, 1);
  assert.equal(d.transfers!.datedTariffs, 0);
});
