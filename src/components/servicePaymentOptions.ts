/** Only service orders are governed by these policies. Vehicles and rental offers use separate checkout. */
type Policy = 'platform' | 'supplier' | 'both' | null;
export function servicePaymentOptions(policy: Policy, inHouse = false) {
  const known = policy === 'supplier' || policy === 'platform' || policy === 'both';
  return {
    platform: known && (inHouse || policy === 'platform' || policy === 'both'),
    supplier: !inHouse && (policy === 'supplier' || policy === 'both'),
  };
}
