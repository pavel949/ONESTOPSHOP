/**
 * Turns the flat seed projects into the unified structure: legal profile, phases, buildings,
 * unit types with offers, and physical units. Demo values only: the legal facts and quotas below
 * are invented to exercise each branch of the rules (licensed hotel, residential condo,
 * quota-full building, mixed-phase project) and must be replaced by verified data.
 */
import { dealModesFromOffers, minRentStayDays } from '../domain/realEstate';
import type {
  ForeignQuota,
  LegalProfile,
  PhysicalUnit,
  PropertyClass,
  PropertyComplex,
  PropertyUnit,
  PropertyUnitSummary,
  ProjectBuilding,
  ProjectPhase,
  RentOffer,
  SaleOffer,
  UnitOffer,
} from '../types';

const REVIEWED = '2026-12-11';

interface ProjectSeed {
  legal: LegalProfile;
  /** Building name -> phase name and foreign quota. */
  buildings?: Record<string, { phase?: string; quota?: ForeignQuota; floors?: number }>;
  phases?: Array<Pick<ProjectPhase, 'name' | 'constructionStage'> & Partial<ProjectPhase>>;
}

const q = (totalSqm: number, foreignSqm: number): ForeignQuota => ({ totalSqm, foreignSqm, asOf: REVIEWED });

const PROJECT_SEEDS: Record<string, ProjectSeed> = {
  prop_phuket_resort_1: {
    legal: { rentalLicense: 'hotel_licensed', condoRegistrationNo: 'KR-CONDO-0412', reviewedAt: REVIEWED, notes: 'Hotel-managed resort. Demo data.' },
    phases: [{ name: 'Phase 1', constructionStage: 'handover_ready' }],
    buildings: {
      'Tower A': { phase: 'Phase 1', quota: q(9000, 3900), floors: 9 },
      'Tower B': { phase: 'Phase 1', quota: q(12000, 5200), floors: 12 },
      'Tower C': { phase: 'Phase 1', quota: q(6000, 2900), floors: 8 },
    },
  },
  prop_phuket_condo_layan: {
    legal: { rentalLicense: 'residential_only', condoRegistrationNo: 'LY-CONDO-1187', reviewedAt: REVIEWED, notes: 'Residential condominium: no hotel licence. Demo data.' },
    phases: [{ name: 'Phase 1', constructionStage: 'handover_ready' }],
    buildings: {
      'Wing B': { phase: 'Phase 1', quota: q(14000, 6700), floors: 7 },
      'Wing C': { phase: 'Phase 1', quota: q(14000, 6860), floors: 7 },
      'Wing D': { phase: 'Phase 1', quota: q(8000, 3000), floors: 6 },
    },
  },
  prop_phuket_newbuild_1: {
    legal: { rentalLicense: 'residential_only', reviewedAt: REVIEWED, notes: 'Off-plan condominium. Demo data.' },
    phases: [
      { name: 'Phase 1', constructionStage: 'handover_ready', handoverQuarter: 'Completed' },
      { name: 'Phase 2', constructionStage: 'finishing', handoverQuarter: 'Q2 2027', eiaStatus: 'approved' },
    ],
    buildings: {
      'North Wing': { phase: 'Phase 1', quota: q(12000, 4200), floors: 8 },
      'South Wing': { phase: 'Phase 2', quota: q(9000, 1800), floors: 8 },
    },
  },
  prop_phuket_newbuild_2: {
    legal: { rentalLicense: 'residential_only', reviewedAt: REVIEWED, notes: 'Off-plan beachfront phase. Demo data.' },
    phases: [{ name: 'Phase II', constructionStage: 'structure', eiaStatus: 'approved' }],
    buildings: { 'Phase II Ocean': { phase: 'Phase II', quota: q(15000, 4500), floors: 14 } },
  },
  prop_bali_newbuild_1: {
    legal: { rentalLicense: 'unknown', landTitle: 'other', notes: 'Outside Thailand: Thai rules are not modelled. Demo data.' },
    phases: [{ name: 'Phase 1', constructionStage: 'finishing' }],
    buildings: { 'Plot 04': { phase: 'Phase 1' }, 'Plot 09': { phase: 'Phase 1' } },
  },
  prop_phuket_villa_resale: {
    legal: { rentalLicense: 'hotel_licensed', landTitle: 'chanote', reviewedAt: REVIEWED, notes: 'Estate operated under the operator hotel licence. Demo data.' },
    buildings: { 'Plot 06': {}, 'Plot 12': {} },
  },
  prop_bali_resort_1: {
    legal: { rentalLicense: 'hotel_licensed', landTitle: 'other', reviewedAt: REVIEWED, notes: 'Outside Thailand. Demo data.' },
    buildings: { 'Ocean Wing': {} },
  },
  prop_cm_condo_1: {
    legal: { rentalLicense: 'residential_only', condoRegistrationNo: 'CM-CONDO-0233', reviewedAt: REVIEWED, notes: 'Serviced apartments let monthly. Demo data.' },
    buildings: { 'Main Tower': { quota: q(18000, 6500), floors: 16 } },
  },
};

const ROOM_CATEGORY_CLASSES: ReadonlyArray<PropertyClass> = ['hotel', 'resort', 'serviced_apartment'];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

export interface SeedStructure {
  properties: PropertyComplex[];
  unitTypes: PropertyUnit[];
  units: PhysicalUnit[];
  phases: ProjectPhase[];
  buildings: ProjectBuilding[];
}

function rentOffers(row: PropertyUnitSummary, licensed: boolean, wantsRent: { short: boolean; long: boolean }): RentOffer[] {
  const offers: RentOffer[] = [];
  if (wantsRent.short && row.pricePerNight > 0) {
    if (licensed) offers.push({ mode: 'rent', minStayDays: 1, maxStayDays: 29, pricePerNight: row.pricePerNight });
  }
  if ((wantsRent.short || wantsRent.long) && row.pricePerMonth > 0) {
    const months = Math.max(1, row.minLeaseMonths ?? 1);
    offers.push({ mode: 'rent', minStayDays: Math.max(30, months * 30), pricePerMonth: row.pricePerMonth });
  }
  return offers;
}

/** Applies the structure to base seed projects without touching the existing summaries. */
export function applySeedStructure(base: PropertyComplex[], ownerId: string): SeedStructure {
  const result: SeedStructure = { properties: [], unitTypes: [], units: [], phases: [], buildings: [] };

  for (const project of base) {
    const seed = PROJECT_SEEDS[project.id];
    const licensed = seed?.legal.rentalLicense === 'hotel_licensed';
    const wantsShort = project.dealModes.includes('rent_short');
    const wantsLong = project.dealModes.includes('rent_long');
    const wantsNew = project.dealModes.includes('buy_new');
    const wantsResale = project.dealModes.includes('buy_resale');
    const categoryKind = ROOM_CATEGORY_CLASSES.includes(project.propertyClass) ? 'room_category' : 'layout';

    const phaseIds = new Map<string, string>();
    (seed?.phases ?? []).forEach((p, i) => {
      const id = `${project.id}_ph_${slug(p.name)}`;
      phaseIds.set(p.name, id);
      const specs = project.newDevelopmentSpecs;
      result.phases.push({
        id,
        propertyId: project.id,
        ownerId,
        order: i + 1,
        ...(specs && p.constructionStage !== 'handover_ready'
          ? {
              handoverQuarter: p.handoverQuarter ?? specs.handoverQuarter,
              eiaStatus: p.eiaStatus ?? specs.eiaStatus,
              downPaymentPct: specs.downPaymentPct,
              paymentPlanSteps: specs.paymentPlanSteps,
            }
          : p.handoverQuarter
            ? { handoverQuarter: p.handoverQuarter }
            : {}),
        ...p,
      } as ProjectPhase);
    });

    const buildingIds = new Map<string, string>();
    for (const [name, b] of Object.entries(seed?.buildings ?? {})) {
      const id = `${project.id}_b_${slug(name)}`;
      buildingIds.set(name, id);
      const phaseId = b.phase ? phaseIds.get(b.phase) : undefined;
      result.buildings.push({
        id,
        propertyId: project.id,
        ownerId,
        name,
        ...(phaseId ? { phaseId } : {}),
        ...(b.floors ? { floors: b.floors } : {}),
        ...(b.quota ? { foreignQuota: b.quota } : {}),
      });
    }

    const projectOffers: UnitOffer[] = [];
    for (const row of project.unitSummaries) {
      const buildingId = row.building ? buildingIds.get(row.building) : undefined;
      const phaseId = buildingId
        ? result.buildings.find((b) => b.id === buildingId)?.phaseId
        : undefined;

      const offers: UnitOffer[] = rentOffers(row, licensed, { short: wantsShort, long: wantsLong });
      if (wantsNew && row.salePrice > 0) {
        const sale: SaleOffer = {
          mode: 'sale',
          kind: 'new',
          price: row.salePrice,
          tenures: project.propertyClass === 'villa' ? ['leasehold_30'] : ['freehold', 'leasehold_30'],
        };
        offers.push(sale);
      }
      projectOffers.push(...offers);
      const minStay = minRentStayDays(offers);

      result.unitTypes.push({
        id: row.unitId,
        propertyId: project.id,
        ownerId,
        ...(row.unitCode ? { unitCode: row.unitCode } : {}),
        ...(row.building ? { building: row.building } : {}),
        ...(row.floor !== undefined ? { floor: row.floor } : {}),
        furnishing: row.furnishing || 'fully_furnished',
        availableFrom: row.availableFrom || 'Available Now',
        minLeaseMonths: row.minLeaseMonths ?? 1,
        name: row.name,
        bedrooms: row.bedrooms,
        bathrooms: row.bathrooms ?? Math.max(1, row.bedrooms),
        areaSqm: row.areaSqm,
        viewType: row.viewType || 'Resort View',
        pricePerNight: licensed ? row.pricePerNight : 0,
        pricePerMonth: row.pricePerMonth,
        salePrice: row.salePrice,
        availableCount: row.availableCount,
        availabilityStatus: 'available',
        photos: row.photos,
        floorplanImage: row.floorplanImage,
        videoUrl: row.videoUrl,
        kind: categoryKind,
        ...(buildingId ? { buildingId } : {}),
        ...(phaseId ? { phaseId } : {}),
        offers,
        ...(minStay !== undefined ? { minRentStayDays: minStay } : {}),
      });

      // A resale listing is one physical apartment, separate from the room category it belongs to.
      if (wantsResale && !wantsNew && row.salePrice > 0 && row.unitCode) {
        const sale: SaleOffer = {
          mode: 'sale',
          kind: 'resale',
          price: row.salePrice,
          tenures: project.propertyClass === 'villa' ? ['leasehold_30'] : ['freehold', 'leasehold_30'],
        };
        projectOffers.push(sale);
        result.units.push({
          id: `${row.unitId}_${slug(row.unitCode)}`,
          propertyId: project.id,
          ownerId,
          typeId: row.unitId,
          ...(buildingId ? { buildingId } : {}),
          ...(phaseId ? { phaseId } : {}),
          unitCode: row.unitCode,
          ...(row.floor !== undefined ? { floor: row.floor } : {}),
          name: row.name,
          bedrooms: row.bedrooms,
          ...(row.bathrooms !== undefined ? { bathrooms: row.bathrooms } : {}),
          areaSqm: row.areaSqm,
          ...(row.viewType ? { viewType: row.viewType } : {}),
          status: 'available',
          offers: [sale],
        });
      }
    }

    const nightly = result.unitTypes
      .filter((u) => u.propertyId === project.id)
      .flatMap((u) => (u.offers ?? []).filter((o): o is RentOffer => o.mode === 'rent' && !!o.pricePerNight))
      .map((o) => o.pricePerNight as number);

    result.properties.push({
      ...project,
      ...(seed ? { legal: seed.legal } : {}),
      unitSummaries: project.unitSummaries.map((row) => ({
        ...row,
        pricePerNight: licensed ? row.pricePerNight : 0,
      })),
      dealModes: projectOffers.length > 0 ? dealModesFromOffers(projectOffers) : project.dealModes,
      minPricePerNight: nightly.length ? Math.min(...nightly) : 0,
    });
  }
  return result;
}
