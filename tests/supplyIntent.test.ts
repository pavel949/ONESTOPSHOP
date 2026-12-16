import {test} from 'node:test';
import assert from 'node:assert/strict';
import {partnerLanes} from '../src/components/PartnerLanes';
import {partnerDetails} from '../src/components/BecomePartnerPortal';
import {partnerCapability, partnerKey} from '../src/domain/partnerQueue';
import {isSupplyLane, supplyIntent, supplyTrack, supplyPrefix, revisionLane, manualConfirmation,
  type SupplyLane} from '../src/domain/supplyIntent';
import {clearPartnerDrafts, discardPartnerDraft, readPartnerDraft, savePartnerDraft,
  type PartnerDraft} from '../src/domain/partnerDraft';

const keys = Object.keys(supplyTrack) as SupplyLane[];
test('supplier invites keep four review paths, validate input and support legacy links', () => {
  assert.equal(keys.length, 16);
  assert.deepEqual(supplyIntent('management_company', 'developer'), {track: 'property_owner', supply: 'developer'});
  assert.deepEqual(supplyIntent('management_company', undefined), {track: 'management_company', supply: 'managed'});
  assert.deepEqual(supplyIntent('experience_operator', null), {track: 'experience_operator', supply: 'experiences'});
  assert.deepEqual(supplyIntent('service_provider', null), {track: 'service_provider', supply: 'services'});
  assert.deepEqual(supplyIntent('admin', 'owner'), {track: 'property_owner', supply: 'stays'});
  for (const invalid of ['constructor', '__proto__', 'toString', 'developer ', null, {}, ['sales']]) {
    assert.equal(isSupplyLane(invalid), false);
  }
  for (const lane of ['assistance', 'sales', 'developer'] as const) assert.ok(manualConfirmation(lane));
  for (const lane of ['stays', 'managed', 'cars', 'yachts'] as const) assert.ok(!manualConfirmation(lane));
});

test('every lane provides a translated checklist and preserves company identity through revision', () => {
  const en = partnerLanes((_ru, text) => text);
  const ru = partnerLanes(text => text);
  const company = {destinationId: 'phuket', userId: 'sample', companyName: 'Demo'};
  for (const lane of keys) {
    assert.notEqual(en[lane].title, ru[lane].title);
    for (const guide of [en[lane], ru[lane]]) {
      assert.equal(new Set(guide.prompts).size, 3);
      assert.ok(guide.prompts.every(prompt => prompt.trim().length));
    }
    const {track: path} = supplyIntent(undefined, lane);
    const submitted = partnerDetails(path, '[management_company] Demo');
    const summary = submitted.portfolioSummary.replace(/^\[management_company\] /, '');
    const details = {...submitted, portfolioSummary: supplyPrefix(lane) + submitted.portfolioSummary};
    assert.equal(partnerCapability(details), path);
    assert.equal(partnerKey({...company, ...details}), partnerKey({...company, ...submitted}));
    assert.deepEqual(revisionLane(path, supplyPrefix(lane) + summary), {lane, summary: 'Demo'});
  }
  assert.deepEqual(revisionLane('service_provider', '[Developer] Mixed'), {lane: 'services', summary: '[Developer] Mixed'});
});

test('partner draft is explicit, account-scoped, time-limited, and isolates private review fields', t => {
  const values: Record<string, string> = {};
  const storage = {
    setItem(key: string, data: string) {values[key] = data;},
    getItem(key: string) {return values[key] ?? null;},
    removeItem(key: string) {delete values[key];},
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {configurable: true, value: Object.assign(values, storage)});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous);
    else Reflect.deleteProperty(globalThis, 'sessionStorage');
  });
  const draft: PartnerDraft = {destinationId:'phuket', companyName:'Sample', phone:'', email:'', contactName:'',
    lane:'restaurants', districts:['Kata'], count:1, calendarPreference:'partner_external', summary:'In progress'};
  const withExtras = {...draft, adminNotes: 'private review', role: 'admin'};
  assert.equal(savePartnerDraft('', draft), false);
  assert.equal(savePartnerDraft('first', {...draft, count: Infinity}), false);
  assert.equal(savePartnerDraft('first', withExtras), true);
  assert.deepEqual(readPartnerDraft('first'), draft);
  assert.equal(readPartnerDraft('second'), undefined);
  const key = Object.keys(values).find(k => k.endsWith(':first'))!;
  assert.ok(!values[key].includes('private review'));
  values[key] = JSON.stringify({expires: Date.now() - 1, fields: draft});
  assert.equal(readPartnerDraft('first'), undefined);
  assert.equal(values[key], undefined);
  values[key] = 'bad';
  assert.equal(readPartnerDraft('first'), undefined);
  savePartnerDraft('first', draft);
  savePartnerDraft('second', draft);
  discardPartnerDraft('second');
  assert.equal(readPartnerDraft('second'), undefined);
  assert.deepEqual(readPartnerDraft('first'), draft);
  storage.setItem('unrelated', 'ok');
  clearPartnerDrafts();
  assert.equal(readPartnerDraft('first'), undefined);
  assert.equal(storage.getItem('unrelated'), 'ok');
});
