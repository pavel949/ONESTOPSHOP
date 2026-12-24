import * as reads from './firestoreLazy';

type Account = Awaited<ReturnType<typeof reads.ensureUserAccount>>;
type ScopedReads = Pick<typeof reads,
  'fetchStays' | 'fetchServiceProviders' | 'fetchInvestmentProperties' | 'fetchCharters' |
  'fetchPropertyComplexes' | 'fetchCatalogVerticals' | 'fetchCatalogOfferings' | 'fetchPromotions' |
  'fetchPendingKycUsers' | 'fetchOperationalRecords'>;

/** Resolve the server-verified account before reading the role-dependent collections.
 * No cache: every refresh, including after edits, makes new reads in exactly one scope.
 * Never start a superseded user's load and never upgrade on a missing account.
 */
export async function readWorkspaceScope(
  uid: string | undefined,
  account: Promise<Account | null>,
  current: () => boolean,
  api: ScopedReads = reads,
) {
  const accountState = await account;
  if (!current()) return null;
  const isAdmin = Boolean(uid && accountState?.isAdmin === true);
  const [stays, providers, investments, charters, complexes, verticals, offerings, promos, pendingKyc, ops] = await Promise.all([
    api.fetchStays(uid, isAdmin),
    api.fetchServiceProviders(uid, isAdmin),
    api.fetchInvestmentProperties(uid, isAdmin),
    api.fetchCharters(uid, isAdmin),
    api.fetchPropertyComplexes(uid, isAdmin),
    api.fetchCatalogVerticals(isAdmin),
    api.fetchCatalogOfferings(uid, isAdmin),
    api.fetchPromotions(isAdmin).catch(() => []),
    isAdmin ? api.fetchPendingKycUsers().catch(() => []) : Promise.resolve([]),
    uid ? api.fetchOperationalRecords(uid, isAdmin, true) : Promise.resolve(null),
  ]);
  if (!current()) return null;
  return {accountState, stays, providers, investments, charters, complexes, verticals, offerings, promos, pendingKyc, ops};
}
