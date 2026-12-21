import villas from '../data/layantara.json';
import { managed } from './configuredHomes';
import { resortKey } from './residenceOffers';
import type { StayArea, StayCandidate } from './stayMatch';

const area = (a?: string): StayArea => (a === 'Nai Yang' ? 'Nai Yang' : 'Bangtao');

/** The homes the platform manages itself: each apartment, and each villa type at Layantara. */
export function stayCandidates(units = managed): StayCandidate[] {
  return [
    ...units.map((u) => ({
      id: u.id,
      kind: 'apartment' as const,
      project: u.project,
      name: u.item?.name || u.project,
      label: u.label || '',
      area: area(u.item?.area),
      bedrooms: u.bedrooms ?? undefined,
      capacity: u.capacity ?? undefined,
      beachM: u.beach ?? undefined,
      fromThb: u.nightlyTHB > 0 ? u.nightlyTHB : undefined,
      features: u.features || [],
    })),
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
