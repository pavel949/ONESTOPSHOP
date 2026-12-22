import { Sha1 } from '@firebase/util';
import type { PhysicalUnit } from '../types';

type Address = Pick<PhysicalUnit, 'propertyId' | 'unitCode' | 'buildingId'>;
export const canonicalUnitCode = (code: string) =>
  code.normalize('NFKC').trim().toUpperCase().replace(/\s+/g, '');

// Unlike the seller's listing ID this key never contains an agent, rate or deal mode.
export function unitAddressKey(unit: Address) {
  const hash = new Sha1();
  hash.update(
    new TextEncoder().encode(
      JSON.stringify([
        unit.propertyId,
        unit.buildingId || '',
        canonicalUnitCode(unit.unitCode),
      ]),
    ),
  );
  return (
    'apt_' +
    hash
      .digest()
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function sameUnit(a: Address, b: Address) {
  return (
    a.propertyId === b.propertyId &&
    (a.buildingId || '') === (b.buildingId || '') &&
    canonicalUnitCode(a.unitCode) === canonicalUnitCode(b.unitCode)
  );
}

export function unitSuggestions(units: PhysicalUnit[], input: Address) {
  const term = canonicalUnitCode(input.unitCode);
  if (!term) return [];
  return units
    .filter(
      (u) =>
        u.propertyId === input.propertyId &&
        (!input.buildingId || input.buildingId === u.buildingId) &&
        canonicalUnitCode(u.unitCode).includes(term),
    )
    .sort(
      (a, b) =>
        Number(canonicalUnitCode(b.unitCode) === term) -
        Number(canonicalUnitCode(a.unitCode) === term),
    )
    .slice(0, 8);
}
