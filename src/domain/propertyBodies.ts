import {requireValid,unitOfferIssues} from './inventoryContract';
import { verifiedReview, offersFromPrices, minRentStayDays, unitKindFor } from './realEstate';
import type {
  DealMode,
  ForeignQuota,
  LegalProfile,
  PhysicalUnit,
  ProjectBuilding,
  ProjectPhase,
  PropertyClass,
  UnitOffer,
} from '../types';

export type PhaseDraft = Omit<ProjectPhase, 'propertyId' | 'ownerId'>;
export type BuildingDraft = Omit<ProjectBuilding, 'propertyId' | 'ownerId'>;

export interface PropertyStructureInput {
  phases: PhaseDraft[];
  buildings: BuildingDraft[];
}

export interface PropertyStructure {
  phases: ProjectPhase[];
  buildings: ProjectBuilding[];
  units: PhysicalUnit[];
}

const clamp = (v: unknown, max: number, fallback = ''): string => {
  const s = typeof v === 'string' ? v.trim() : '';
  return (s || fallback).slice(0, max);
};

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

// Saving unrelated edits never creates a legal verification.
export function cleanLegal(legal: LegalProfile, isAdmin: boolean): LegalProfile {
  return {
    rentalLicense: legal.rentalLicense,
    ...(legal.landTitle ? { landTitle: legal.landTitle } : {}),
    ...(legal.condoRegistrationNo ? { condoRegistrationNo: clamp(legal.condoRegistrationNo, 60) } : {}),
    ...(legal.notes ? { notes: clamp(legal.notes, 400) } : {}),
    ...(isAdmin && verifiedReview(legal.reviewedAt) ? { reviewedAt: legal.reviewedAt } : {}),
  };
}

function cleanQuota(q?: ForeignQuota): ForeignQuota | undefined {
  if (!q || !(q.totalSqm > 0)) return undefined;
  const total = Math.round(q.totalSqm);
  return {
    totalSqm: total,
    foreignSqm: Math.min(total, Math.max(0, Math.round(q.foreignSqm) || 0)),
    ...(q.asOf ? { asOf: clamp(q.asOf, 10) } : {}),
  };
}

export interface UnitExtras {
  kind: 'room_category' | 'layout';
  buildingId?: string;
  phaseId?: string;
  offers: UnitOffer[];
  minRentStayDays?: number;
}

/** Everything the unit type document needs on top of its plain fields. */
export function unitExtrasFor(args: {
  unit: {
    building?: string;
    buildingId?: string;
    areaSqm: number;
    pricePerNight: number;
    pricePerMonth: number;
    salePrice: number;
    minLeaseMonths?: number;
  };
  dealModes: DealMode[];
  propertyClass: PropertyClass;
  legal?: LegalProfile;
  structure: PropertyStructureInput;
}): UnitExtras {
  const { unit, structure } = args;
  const building =
    structure.buildings.find((b) => b.id === unit.buildingId) ??
    structure.buildings.find((b) => b.name === unit.building);
  const offers = offersFromPrices({
    pricePerNight: unit.pricePerNight,
    pricePerMonth: unit.pricePerMonth,
    salePrice: unit.salePrice,
    minLeaseMonths: unit.minLeaseMonths,
    dealModes: args.dealModes,
    legal: args.legal,
    propertyClass: args.propertyClass,
    unitSqm: unit.areaSqm,
    quota: building?.foreignQuota,
  });
  const pricedOffers = offers.map(o=>({...o,currency:'USD' as const}));
  const minStay = minRentStayDays(pricedOffers);
  requireValid(unitOfferIssues(pricedOffers,minStay,args.legal,'propertyUnit'));
  return {
    kind: unitKindFor(args.propertyClass),
    ...(building ? { buildingId: cleanId(building.id) } : {}),
    ...(building?.phaseId ? { phaseId: cleanId(building.phaseId) } : {}),
    offers:pricedOffers,
    ...(minStay !== undefined ? { minRentStayDays: minStay } : {}),
  };
}

export function buildPhaseBody(propertyId: string, ownerId: string, p: PhaseDraft, i: number) {
  return {
    id: cleanId(p.id),
    propertyId,
    ownerId,
    name: clamp(p.name, 80, `Phase ${i + 1}`),
    order: Math.min(100, Math.max(0, Math.round(p.order ?? i + 1))),
    constructionStage: p.constructionStage,
    ...(p.handoverQuarter ? { handoverQuarter: clamp(p.handoverQuarter, 40) } : {}),
    ...(p.eiaStatus ? { eiaStatus: p.eiaStatus } : {}),
    ...(typeof p.downPaymentPct === 'number' ? { downPaymentPct: Math.min(100, Math.max(0, p.downPaymentPct)) } : {}),
    ...(p.paymentPlanSteps?.length ? { paymentPlanSteps: p.paymentPlanSteps.slice(0, 20) } : {}),
    ...(typeof p.offPlanUnitsLeft === 'number' ? { offPlanUnitsLeft: Math.max(0, Math.round(p.offPlanUnitsLeft)) } : {}),
  };
}

export function buildBuildingBody(propertyId: string, ownerId: string, b: BuildingDraft, i: number, validPhaseIds: Set<string>) {
  const quota = cleanQuota(b.foreignQuota);
  const phaseId = b.phaseId && validPhaseIds.has(cleanId(b.phaseId)) ? cleanId(b.phaseId) : undefined;
  return {
    id: cleanId(b.id),
    propertyId,
    ownerId,
    name: clamp(b.name, 80, `Building ${i + 1}`),
    ...(phaseId ? { phaseId } : {}),
    ...(b.floors ? { floors: Math.min(200, Math.max(1, Math.round(b.floors))) } : {}),
    ...(quota ? { foreignQuota: quota } : {}),
  };
}

export interface ResaleRow {
  typeId: string;
  unitCode?: string;
  name: string;
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  floor?: number;
  viewType?: string;
  extras: UnitExtras;
}

export function buildResaleUnitBody(propertyId: string, ownerId: string, r: ResaleRow, sale: UnitOffer) {
  return {
    id: cleanId(`${r.typeId}_unit`),
    propertyId,
    ownerId,
    typeId: r.typeId,
    ...(r.extras.buildingId ? { buildingId: r.extras.buildingId } : {}),
    ...(r.extras.phaseId ? { phaseId: r.extras.phaseId } : {}),
    unitCode: clamp(r.unitCode, 32),
    ...(r.floor !== undefined ? { floor: Math.max(0, Math.round(r.floor)) } : {}),
    name: clamp(r.name, 120),
    bedrooms: Math.max(0, r.bedrooms),
    bathrooms: Math.max(0, r.bathrooms),
    areaSqm: Math.max(1, r.areaSqm),
    ...(r.viewType ? { viewType: clamp(r.viewType, 60) } : {}),
    offers: [sale],
  };
}

