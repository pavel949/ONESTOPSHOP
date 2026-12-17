import { Sha1 } from '@firebase/util';
import type { LegalProfile, PropertyClass, ForeignQuota, Tenure, UnitOffer } from '../types';
import { checkRentOffer, foreignTenureOptions, minRentStayDays } from './realEstate';

/**
 * One apartment put up by its owner inside a project that somebody else runs.
 * The builder returns either a clean Firestore body or a list of reasons, never a half-valid doc.
 */

export interface UnitListingInput {
  unitCode: string;
  floor?: number;
  buildingId?: string;
  phaseId?: string;
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  viewType?: string;
  /** Sale price, 0 = not for sale. */
  saleKind?: 'resale' | 'assignment';
  salePrice: number;
  tenure: Tenure;
  /** Monthly rent, 0 = not for rent. */
  pricePerMonth: number;
  /** Shortest stay in days the owner accepts, at least 30 unless the project is licensed. */
  minStayDays: number;
  /** Nightly price, only honoured when the project is licensed for short stays. */
  pricePerNight: number;
}

export type ListingError =
  | 'unit_code'
  | 'area'
  | 'rooms'
  | 'price'
  | 'duration'
  | 'no_offer'
  | 'nightly_not_allowed'
  | 'tenure_not_allowed'
  | 'floor';

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

// Deterministic document fingerprint only. Authorization still uses Firebase Auth and rules.
export function listingId(uid: string, unitCode: string, propertyId: string, buildingId = ''): string {
  const tuple = JSON.stringify([propertyId, buildingId, uid, unitCode.trim()]);
  const hash = new Sha1();
  hash.update(new TextEncoder().encode(tuple));
  return 'l2_' + hash.digest().map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export interface ListingBody {
  id: string;
  propertyId: string;
  ownerId: string;
  buildingId?: string;
  phaseId?: string;
  unitCode: string;
  floor?: number;
  name: string;
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  viewType?: string;
  status: 'available';
  approvalStatus: 'pending';
  offers: UnitOffer[];
  minRentStayDays?: number;
}

export function buildListingBody(params: {
  propertyId: string;
  uid: string;
  input: UnitListingInput;
  propertyClass: PropertyClass;
  legal?: LegalProfile;
  quota?: ForeignQuota;
}): { body?: ListingBody; errors: ListingError[] } {
  const { input, legal } = params;
  const errors: ListingError[] = [];
  const code = input.unitCode.trim();
  if (!code || code.length > 32) errors.push('unit_code');
  if (!Number.isFinite(input.areaSqm) || input.areaSqm < 1 || input.areaSqm > 100000) errors.push('area');
  if ([input.bedrooms, input.bathrooms].some(n => !Number.isFinite(n) || n < 0 || n > 50)) errors.push('rooms');
  const prices = [input.salePrice, input.pricePerMonth, input.pricePerNight];
  if (prices.some(n => n !== 0 && (!Number.isSafeInteger(n) || n < 1 || n > 500000000))) errors.push('price');
  if ((input.pricePerNight > 0 || input.pricePerMonth > 0) &&
      (!Number.isSafeInteger(input.minStayDays) || input.minStayDays < 1)) errors.push('duration');
  if (input.floor !== undefined && (!Number.isInteger(input.floor) || input.floor < 0 || input.floor > 200)) errors.push('floor');

  const offers: UnitOffer[] = [];

  if (input.salePrice > 0) {
    const allowed = foreignTenureOptions(params.propertyClass, params.quota, input.areaSqm);
    if (!allowed.includes(input.tenure)) errors.push('tenure_not_allowed');
    offers.push({ mode: 'sale', currency: 'THB', kind: input.saleKind === 'assignment' ? 'assignment' : 'resale', price: Math.round(input.salePrice), tenures: [input.tenure] });
  }

  let nightlyRefused = false;
  if (input.pricePerNight > 0) {
    const nightly = {
      mode: 'rent' as const,
      currency: 'THB' as const,
      minStayDays: Math.max(1, Math.round(input.minStayDays)),
      maxStayDays: 29,
      pricePerNight: Math.round(input.pricePerNight),
    };
    if (checkRentOffer(nightly, legal).ok) offers.push(nightly);
    else nightlyRefused = true;
  }
  if (input.pricePerMonth > 0) {
    offers.push({
      mode: 'rent',
      currency: 'THB',
      minStayDays: Math.max(30, input.pricePerNight > 0 ? 30 : Math.round(input.minStayDays)),
      pricePerMonth: Math.round(input.pricePerMonth),
    });
  }
  if (nightlyRefused) errors.push('nightly_not_allowed');

  if (offers.length === 0 && !nightlyRefused) errors.push('no_offer');
  if (errors.length) return { errors };

  const minStay = minRentStayDays(offers);
  return {
    errors,
    body: {
      id: listingId(params.uid, code, params.propertyId, cleanId(input.buildingId || '')),
      propertyId: params.propertyId,
      ownerId: params.uid,
      ...(input.buildingId ? { buildingId: cleanId(input.buildingId) } : {}),
      ...(input.phaseId ? { phaseId: cleanId(input.phaseId) } : {}),
      unitCode: code,
      ...(input.floor !== undefined ? { floor: Math.round(input.floor) } : {}),
      name: code,
      bedrooms: Math.max(0, input.bedrooms),
      bathrooms: Math.max(0, input.bathrooms),
      areaSqm: input.areaSqm,
      ...(input.viewType ? { viewType: input.viewType.slice(0, 60) } : {}),
      status: 'available',
      approvalStatus: 'pending',
      offers,
      ...(minStay !== undefined ? { minRentStayDays: minStay } : {}),
    },
  };
}
