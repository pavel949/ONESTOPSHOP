import type { Deal, DealStage, DocumentRecord, PhysicalUnit } from '../types';
import type { UnitListingInput } from './unitListing';

/**
 * After handover a buyer becomes a landlord. This reuses the owner-listing flow (`buildListingBody`):
 * the only new knowledge here is who may start it, what must exist first, and how to prefill it.
 */

export const RENTAL_ONBOARDING_STAGES: DealStage[] = ['handover', 'closed'];

export function canStartRentalOnboarding(stage: DealStage): boolean {
  return RENTAL_ONBOARDING_STAGES.includes(stage);
}

/** The technical passport of this very unit, newest first; project-wide passports (no unitId) do not count. */
export function techPassportFor(docs: DocumentRecord[], unitId?: string): DocumentRecord | undefined {
  if (!unitId) return undefined;
  return docs.filter((d) => d.docType === 'tech_passport' && d.unitId === unitId).sort((a, b) => b.id.localeCompare(a.id))[0];
}

export interface RentalStep {
  key: 'handover' | 'passport' | 'listing';
  done: boolean;
  ru: string;
  en: string;
}

export function rentalSteps(params: { deal: Pick<Deal, 'stage' | 'unitId'>; docs: DocumentRecord[]; hasListing: boolean }): RentalStep[] {
  return [
    { key: 'handover', done: canStartRentalOnboarding(params.deal.stage), ru: 'Квартира передана вам', en: 'The unit is handed over to you' },
    { key: 'passport', done: !!techPassportFor(params.docs, params.deal.unitId), ru: 'Техпаспорт квартиры загружен', en: 'Unit technical passport is on file' },
    { key: 'listing', done: params.hasListing, ru: 'Объявление об аренде отправлено', en: 'Rental listing submitted' },
  ];
}

/** Prefills the listing form from the purchased unit; the buyer only adds a rent and a minimum stay. */
export function listingInputFromUnit(
  unit: Pick<PhysicalUnit, 'unitCode' | 'floor' | 'buildingId' | 'phaseId' | 'bedrooms' | 'bathrooms' | 'areaSqm' | 'viewType'>,
  rent: { pricePerMonth: number; minStayDays: number }
): UnitListingInput {
  return {
    unitCode: unit.unitCode,
    ...(unit.floor !== undefined ? { floor: unit.floor } : {}),
    ...(unit.buildingId ? { buildingId: unit.buildingId } : {}),
    ...(unit.phaseId ? { phaseId: unit.phaseId } : {}),
    bedrooms: unit.bedrooms ?? 1,
    bathrooms: unit.bathrooms ?? 1,
    areaSqm: unit.areaSqm ?? 0,
    ...(unit.viewType ? { viewType: unit.viewType } : {}),
    salePrice: 0,
    tenure: 'leasehold_30',
    pricePerMonth: rent.pricePerMonth,
    minStayDays: rent.minStayDays,
    pricePerNight: 0,
  };
}
