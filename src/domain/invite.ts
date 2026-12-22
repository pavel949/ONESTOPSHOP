import type { Locale } from '../locales';
import { marketPath, type Hub, type Niche } from './marketHubs';
import { supplyTrack, type SupplyLane } from './supplyIntent';

// Only public routes and language are shareable. Never forward desk, profile, search or token params.
export function supplierHref(dest: string, lang: Locale, supply: SupplyLane) {
  return '/?' + new URLSearchParams({ tab: 'become-partner', lang, dest, track: supplyTrack[supply], supply });
}

export function customerHref(dest: string, lang: Locale, market: Hub | Niche | 'situations') {
  const params = new URLSearchParams({ tab: typeof market === 'string' ? market : market[0], lang, dest });
  if (typeof market !== 'string') params.set(market[4], market[5]);
  return marketPath(params) + '?' + params;
}

export function supplierLane(tab: Hub, slug?: Niche[1]): SupplyLane {
  if (tab === 'stays') return 'stays';
  if (tab === 'investments') return slug === 'new-developments' || slug === 'developers' ? 'developer' : 'sales';
  if (tab === 'experiences') {
    if (slug === 'yachts' || slug === 'restaurants' || slug === 'tours') return slug;
    return slug === 'shows' ? 'events' : 'experiences';
  }
  if (slug === 'flowers' || slug === 'transfers') return slug;
  return slug === 'car-rental' ? 'cars' : 'services';
}
