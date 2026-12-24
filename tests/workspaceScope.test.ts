import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {readWorkspaceScope} from '../src/services/workspaceScope';

type Account = NonNullable<Awaited<ReturnType<typeof readWorkspaceScope>>>['accountState'];
const account = (isAdmin: boolean) => ({isAdmin} as Account);
type Api = NonNullable<Parameters<typeof readWorkspaceScope>[3]>;

// Count every call to the actual scope-dependent query entry points. Each listing
// entry point issues one all-records query for an admin, or public+owner for a
// signed-in ordinary user. No shared store/cache is mocked into the helper.
function instrument() {
  let version = 1;
  const calls: {method: string, args: unknown[]}[] = [];
  const api = Object.fromEntries([
    'fetchStays', 'fetchServiceProviders', 'fetchInvestmentProperties', 'fetchCharters',
    'fetchPropertyComplexes', 'fetchCatalogVerticals', 'fetchCatalogOfferings',
    'fetchPromotions', 'fetchPendingKycUsers', 'fetchOperationalRecords',
  ].map(method => [method, async (...args: unknown[]) => {
    calls.push({method, args});
    return [{id: `${args.join('|')}@${version}`}];
  }])) as unknown as Api;
  return {api, calls, refresh: () => version++};
}

test('admin waits for server grant and reads each collection once, instead of public/owner then admin', async () => {
  const {api, calls} = instrument();
  let resolve!: (value: Account) => void;
  const grant = new Promise<Account>(done => {resolve = done});
  const load = readWorkspaceScope('admin', grant, () => true, api);
  assert.equal(calls.length, 0, 'no discarded user-scoped queries while grant is pending');
  resolve(account(true));
  const rows = await load;
  assert.ok(rows?.accountState?.isAdmin);
  assert.equal(calls.length, 10);
  assert.equal(new Set(calls.map(c => c.method)).size, 10);
  assert.deepEqual(calls.find(c => c.method === 'fetchStays')?.args, ['admin',true]);
  assert.deepEqual(calls.find(c => c.method === 'fetchCatalogVerticals')?.args, [true]);
  assert.deepEqual(calls.find(c => c.method === 'fetchOperationalRecords')?.args, ['admin',true,true]);
});

test('each refresh is fresh; ordinary user and anonymous reads never reuse previous admin scope', async () => {
  const {api, calls, refresh} = instrument();
  const admin = await readWorkspaceScope('admin', Promise.resolve(account(true)), () => true, api);
  refresh(); calls.length = 0;
  const user = await readWorkspaceScope('member', Promise.resolve(account(false)), () => true, api);
  assert.equal(calls.length, 9);
  assert.ok(calls.every(c => c.method !== 'fetchPendingKycUsers'));
  assert.deepEqual(calls.find(c => c.method === 'fetchStays')?.args, ['member',false]);
  assert.notDeepEqual(admin?.stays,user?.stays);
  refresh(); calls.length = 0;
  const guest = await readWorkspaceScope(undefined, Promise.resolve(null), () => true, api);
  assert.equal(calls.length, 8);
  assert.ok(calls.every(c => c.method !== 'fetchOperationalRecords' && c.method !== 'fetchPendingKycUsers'));
  assert.deepEqual(calls.find(c => c.method === 'fetchStays')?.args, [undefined,false]);
  assert.notDeepEqual(user?.stays,guest?.stays);
  refresh();
  const guestAfterEdit = await readWorkspaceScope(undefined, Promise.resolve(null), () => true, api);
  assert.notDeepEqual(guestAfterEdit?.stays,guest?.stays);
});

test('failed grant and superseded account generations do not start privileged reads', async () => {
  const {api, calls} = instrument();
  await assert.rejects(readWorkspaceScope('admin', Promise.reject(new Error('unavailable')), () => true, api));
  assert.equal(calls.length, 0);
  assert.equal(await readWorkspaceScope('admin', Promise.resolve(account(true)), () => false, api), null);
  assert.equal(calls.length, 0);
  const noGrant = await readWorkspaceScope('member', Promise.resolve(null), () => true, api);
  assert.equal(noGrant?.accountState, null);
  assert.ok(calls.every(c => c.method !== 'fetchPendingKycUsers' && (c.method === 'fetchOperationalRecords' ? c.args[1] === false : !c.args.includes(true))));
  // An auth/region change while data is already in flight discards all rows.
  let active = true;
  const inFlight = readWorkspaceScope('old-admin', Promise.resolve(account(true)), () => active, api);
  await Promise.resolve(); active = false;
  assert.equal(await inFlight,null);
});
