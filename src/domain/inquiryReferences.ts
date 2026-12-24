import { phuketServices } from '../data/phuketServices';
import { trips, tripDuration, tripFamily } from '../data/phuketTrips';
import { photoFor, photos } from '../data/photos';

/**
 * Reviewed, non-bookable reference snapshots for the existing admin directory.
 * Do not use for checkout, inventory, availability or assigning a supplier.
 * offerEdits/{id} remains the overlay for operator text/price/photo/visibility.
 */
const common = (row: typeof trips[number] | typeof phuketServices[number], rank: number) => ({
  id: row.id,
  destinationId: 'phuket',
  schemaVersion: 1,
  mode: 'enquiry',
  currency: 'THB',
  rank,
  titleRu: row.ru,
  titleEn: row.en,
  textRu: row.detailRu,
  textEn: row.detailEn,
  priceThb: row.price,
  image: row.image ?? null,
  hidden: row.hidden,
});

export function inquiryReferenceRecords() {
  const serviceRecords = phuketServices.map((row, rank) => {
    const photoKey = photoFor(row.leaf, row.path[1].id);
    return {
      ...common(row, rank),
      section: 'services',
      source: 'src/data/phuketServices.ts',
      route: {
        leaf: row.leaf,
        category: row.category,
        path: row.path.map(node => ({ id: node.id, ru: node.ru, en: node.en })),
        monthly: row.monthly,
        enquiryCategory: row.category === 'fast_track' ? 'fast_track' : row.path[0].id,
        photoKey,
        photo: Object.hasOwn(photos, photoKey) ? photos[photoKey] : null,
      },
    };
  });
  const tripRecords = trips.map((row, rank) => ({
    ...common(row, rank),
    section: 'trips',
    source: 'src/data/phuketTrips.ts',
    route: {
      root: row.root,
      sub: row.sub,
      vertical: row.vertical,
      hours: row.hours ?? null,
      duration: tripDuration(row),
      family: tripFamily(row.id),
      transfer: row.root === 'islands',
      privateGroup: row.sub === 'Sailing Catamarans',
      enquiryKind: row.sub === 'Sailing Catamarans' ? 'yacht' : 'tour',
      photo: row.photo,
    },
  }));
  return [...serviceRecords, ...tripRecords];
}

export type InquiryReferenceRecord = ReturnType<typeof inquiryReferenceRecords>[number];

/** Repeated imports do not overwrite or silently accept a changed snapshot. */
export function sameInquiryReference(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (Array.isArray(actual) && Array.isArray(expected)) {
    return actual.length === expected.length && actual.every((v, i) => sameInquiryReference(v, expected[i]));
  }
  if (actual && expected && typeof actual === 'object' && typeof expected === 'object' &&
      !Array.isArray(actual) && !Array.isArray(expected)) {
    const a = actual as Record<string, unknown>, b = expected as Record<string, unknown>;
    return Object.keys(a).length === Object.keys(b).length &&
      Object.keys(b).every(key => Object.hasOwn(a, key) && sameInquiryReference(a[key], b[key]));
  }
  return false;
}
