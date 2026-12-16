import type { PartnerTrack } from '../types';

export type ApplicationPath = PartnerTrack | 'management_company';

// Public intent changes the questionnaire only. Partner permissions still come from review.
export const supplyTrack = {
  stays: 'property_owner',
  managed: 'management_company',
  sales: 'property_owner',
  developer: 'property_owner',
  experiences: 'experience_operator',
  tours: 'experience_operator',
  yachts: 'experience_operator',
  restaurants: 'experience_operator',
  events: 'experience_operator',
  wellness: 'experience_operator',
  services: 'service_provider',
  cars: 'service_provider',
  bikes: 'service_provider',
  flowers: 'service_provider',
  transfers: 'service_provider',
  assistance: 'service_provider',
} as const satisfies Record<string, ApplicationPath>;

export type SupplyLane = keyof typeof supplyTrack;

export function isSupplyLane(value: unknown): value is SupplyLane {
  return typeof value === 'string' && Object.hasOwn(supplyTrack, value);
}

export function supplyIntent(track: unknown, supply: unknown): {track: ApplicationPath, supply: SupplyLane} {
  if (isSupplyLane(supply)) return {track: supplyTrack[supply], supply};
  if (track === 'management_company') return {track, supply: 'managed'};
  if (track === 'experience_operator') return {track, supply: 'experiences'};
  if (track === 'service_provider') return {track, supply: 'services'};
  return {track: 'property_owner', supply: 'stays'};
}

// Existing accounts and their paired enquiries share this human-readable field.
// Never use this optional display hint to grant a workspace or change a review key.
const reviewLabel: Record<SupplyLane, string> = {
  stays: '', managed: '', sales: 'Property sales', developer: 'Developer',
  experiences: '', tours: 'Tours', yachts: 'Yachts', restaurants: 'Restaurants',
  events: 'Events', wellness: 'Wellness', services: '', cars: 'Car rental',
  bikes: 'Motorbike rental', flowers: 'Flowers', transfers: 'Transfers', assistance: 'Special situations',
};

export function supplyPrefix(lane: SupplyLane) {
  return reviewLabel[lane] ? '[' + reviewLabel[lane] + '] ' : '';
}

export function revisionLane(path: ApplicationPath, summary: string) {
  const lane = (Object.keys(supplyTrack) as SupplyLane[]).find(key =>
    supplyTrack[key] === path && reviewLabel[key] && summary.startsWith(supplyPrefix(key)));
  return lane
    ? {lane, summary: summary.slice(supplyPrefix(lane).length)}
    : {lane: supplyIntent(path, undefined).supply, summary};
}

export function manualConfirmation(lane: SupplyLane) {
  return lane === 'sales' || lane === 'developer' || lane === 'assistance';
}
