import type { InvestmentProperty, PropertyComplex, PropertyUnit, StayListing, UnitOffer } from '../types';
import { THAI_RULES, foreignTenureOptions } from './realEstate';

/**
 * Moves the old `stays` and `investmentProperties` records into the unified project model.
 * Ids are deterministic, so the migration is idempotent and the storefront can tell which
 * legacy record already has a project (and hide the old one).
 */

export type LegacyKind = 'stay' | 'investment';

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

export function migratedProjectId(kind: LegacyKind, legacyId: string): string {
  return cleanId(`mig_${kind === 'stay' ? 'stay' : 'inv'}_${legacyId}`);
}

/** Legacy records whose migrated project is already present are dropped from the storefront. */
export function hideMigrated<T extends { id: string }>(
  legacy: T[],
  projects: Array<{ id: string; approvalStatus?: string }>,
  kind: LegacyKind
): T[] {
  if (legacy.length === 0 || projects.length === 0) return legacy;
  const have = new Set(projects.filter(p=>p.approvalStatus===undefined||p.approvalStatus==='approved').map((p) => p.id));
  return legacy.filter((l) => !have.has(migratedProjectId(kind, l.id)));
}

export interface MigratedProject {
  project: Omit<PropertyComplex, 'rating'> & { rating: number };
  unitType: PropertyUnit;
}

const NIGHTLY_NOTE = (price: number) =>
  `Migrated from the old catalog. Nightly rate ${price} THB is held back until a hotel licence is verified.`;

export function stayToProject(stay: StayListing): MigratedProject {
  const id = migratedProjectId('stay', stay.id);
  const offers: UnitOffer[] = [];
  const heldNightly = stay.pricePerNight > 0 ? stay.pricePerNight : 0;
  if (stay.pricePerMonth > 0) {
    offers.push({ mode: 'rent', minStayDays: THAI_RULES.hotelActMinStayDays, pricePerMonth: stay.pricePerMonth });
  }
  const dealModes: PropertyComplex['dealModes'] = offers.length ? ['rent_long'] : [];
  const unitId = cleanId(`${id}_unit`);
  return {
    project: {
      id,
      destinationId: stay.destinationId,
      title: stay.title.slice(0, 120),
      propertyClass: stay.type,
      listingScope: 'standalone',
      dealModes,
      area: stay.area,
      ownershipType: 'freehold',
      minPricePerNight: 0,
      minPricePerMonth: stay.pricePerMonth,
      minSalePrice: 0,
      occupancyRate: stay.occupancyRate,
      adr: stay.adr,
      rating: stay.rating,
      amenities: stay.amenities.slice(0, 40),
      unitSummaries: [],
      managedByTeam: true,
      legal: {
        rentalLicense: 'unknown',
        ...(heldNightly ? { notes: NIGHTLY_NOTE(heldNightly).slice(0, 400) } : {}),
      },
      image: stay.image,
      description: stay.description,
      ownerId: stay.ownerId,
      approvalStatus: stay.approvalStatus,
    },
    unitType: {
      id: unitId,
      propertyId: id,
      ownerId: stay.ownerId,
      name: stay.title.slice(0, 120),
      bedrooms: 1,
      bathrooms: 1,
      areaSqm: 40,
      viewType: 'Garden',
      pricePerNight: 0,
      pricePerMonth: stay.pricePerMonth,
      salePrice: 0,
      availableCount: 1,
      availabilityStatus: 'available',
      kind: 'layout',
      offers,
      ...(offers.length ? { minRentStayDays: THAI_RULES.hotelActMinStayDays } : {}),
    },
  };
}

export function investmentToProject(inv: InvestmentProperty): MigratedProject {
  const id = migratedProjectId('investment', inv.id);
  const unitId = cleanId(`${id}_unit`);
  // Quota and land title are unknown for the old records: only the 30-year lease is offered until verified.
  const tenures = foreignTenureOptions('condo', undefined, 0);
  const offers: UnitOffer[] = inv.purchasePrice > 0
    ? [{ mode: 'sale', kind: 'resale', price: inv.purchasePrice, tenures }]
    : [];
  return {
    project: {
      id,
      destinationId: inv.destinationId,
      title: inv.title.slice(0, 120),
      propertyClass: 'condo',
      listingScope: 'standalone',
      dealModes: offers.length ? ['buy_resale'] : [],
      area: inv.area,
      ownershipType: 'leasehold',
      minPricePerNight: 0,
      minPricePerMonth: 0,
      minSalePrice: inv.purchasePrice,
      ...(inv.projectedYield != null ? {projectedYield:inv.projectedYield} : {}),
      occupancyRate: inv.occupancyRate,
      adr: inv.adr ?? 0,
      rating: 4.8,
      amenities: [],
      unitSummaries: [],
      managedByTeam: true,
      legal: { rentalLicense: 'unknown', notes: 'Migrated from the old investment catalog. Title and foreign quota not verified.' },
      image: inv.image,
      description: inv.description,
      ownerId: inv.ownerId,
      approvalStatus: inv.approvalStatus,
    },
    unitType: {
      id: unitId,
      propertyId: id,
      ownerId: inv.ownerId,
      name: inv.title.slice(0, 120),
      bedrooms: 1,
      bathrooms: 1,
      areaSqm: 40,
      viewType: 'Garden',
      pricePerNight: 0,
      pricePerMonth: 0,
      salePrice: inv.purchasePrice,
      availableCount: inv.status === 'sold' ? 0 : 1,
      availabilityStatus: inv.status === 'sold' ? 'sold' : inv.status === 'reserved' ? 'reserved' : 'available',
      kind: 'layout',
      offers,
    },
  };
}
