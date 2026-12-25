import villas from '../data/layantara.json';
import { managed } from './configuredHomes';
import { resortKey } from './residenceOffers';
import { type Stock, stayPrice } from './managedStock';
import type { StayArea, StayCandidate } from './stayMatch';

const area = (a?: string): StayArea => (a === 'Nai Yang' ? 'Nai Yang' : 'Bangtao');

/** The homes the platform manages itself: each apartment, and each villa type at Layantara. */
export function stayCandidates(units = managed, stock: Stock = {}, today = ''): StayCandidate[] {
  return [
    ...units.map((u) => {
      const price = stayPrice(stock, u.id, today);
      return {
        id: u.id,
        kind: 'apartment' as const,
        project: u.project,
        name: u.item?.name || u.project,
        label: u.label || '',
        area: area(u.item?.area),
        bedrooms: u.bedrooms ?? undefined,
        capacity: u.capacity ?? undefined,
        beachM: u.beach ?? undefined,
        fromThb: price.kind === 'night' ? price.satang / 100 : undefined,
        features: u.features || [],
      };
    }),
    ...villas.map((v) => ({
      id: v.id,
      kind: 'villa' as const,
      project: resortKey,
      name: 'Layantara Villa Resort',
      label: v.name,
      area: 'Layan' as const,
      bedrooms: v.bedrooms,
      fromThb: Math.min(...Object.values(v.publicNightly)),
      features: ['kitchen', 'privatePool'],
    })),
  ];
}
