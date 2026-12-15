import { validPoint } from './catalogPresentation';

// Empty numeric inputs are NaN, restored draft values may be null.
export function studioLocation(lat: number, lng: number) {
  const blank = (n: number) => n == null || Number.isNaN(n);
  if (blank(lat) && blank(lng)) return undefined;
  const point = {lat, lng};
  return validPoint(point) ? point : null;
}

export function checkedCoordinates(point: {lat: number; lng: number}) {
  if (!validPoint(point)) throw new Error('Invalid property coordinates');
  return {lat: point.lat, lng: point.lng};
}

import type { StudioUnitDraft } from '../components/AdminPropertyStudioModal';

export function propertyDraftKey(uid: string | undefined, destination: string, admin: boolean) {
  return uid && destination ? JSON.stringify(['property-studio-v1', uid, destination, admin]) : '';
}

export function isListingPhoto(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function invalidStudioUnit(units: StudioUnitDraft[], nightly: boolean, monthly: boolean, sale: boolean, allowRentalOnly = false) {
  const seen = new Set<string>();
  const validPrice = (n: number) => Number.isFinite(n) && n > 0;
  return units.findIndex(u => {
    const code = u.unitCode?.trim().toLowerCase();
    if (code) {
      const key = JSON.stringify([u.building?.trim().toLowerCase(), code]);
      if (seen.has(key)) return true;
      seen.add(key);
    }
    return u.name.trim().length < 2 || u.name.trim().length > 120 ||
      !Number.isFinite(u.areaSqm) || u.areaSqm < 1 || u.areaSqm > 100000 ||
      !Number.isSafeInteger(u.availableCount ?? 1) || u.availableCount < 0 || u.availableCount > 5000 ||
      (nightly && (!validPrice(u.pricePerNight) || u.pricePerNight > 250000)) ||
      (monthly && (!validPrice(u.pricePerMonth) || u.pricePerMonth > 2000000)) ||
      !Number.isInteger(u.bedrooms) || u.bedrooms<0 || u.bedrooms>50 ||
      !Number.isInteger(u.bathrooms) || u.bathrooms<1 || u.bathrooms>50 ||
      (u.maxGuests!==undefined && (!Number.isInteger(u.maxGuests)||u.maxGuests<1||u.maxGuests>100)) ||
      (sale && !(allowRentalOnly && (nightly || monthly) && u.salePrice===0) && (!validPrice(u.salePrice) || u.salePrice > 500000000));
  });
}

/** New units use positional identifiers until Firestore assigns permanent ones. */
export function removeCalendarUnit<T extends object>(
  units: Pick<StudioUnitDraft, 'id'>[], index: number,
  overrides: (T & {unitId?:string})[],
) {
  const removed = units[index].id || `unit_${index}`;
  const shifted = new Map<string,string>();
  units.forEach((u, i) => {
    if (i > index && !u.id) shifted.set(`unit_${i}`, `unit_${i - 1}`);
  });
  return overrides.filter(o => o.unitId !== removed).map(o =>
    o.unitId && shifted.has(o.unitId) ? {...o, unitId: shifted.get(o.unitId)} : o);
}
