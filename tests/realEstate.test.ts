import {cleanLegal} from '../src/domain/propertyBodies';
import assert from 'node:assert/strict';
import { generateBulkUnits, parseUnitsCsv } from '../src/domain/bulkUnits';
import { buildListingBody } from '../src/domain/unitListing';
import { hideMigrated, investmentToProject, migratedProjectId, stayToProject } from '../src/domain/legacyMigration';
import { adviseRank, EMPTY_BUY_CRITERIA, isForSale, matchesBuyCriteria, offersInstallment, type BuyCriteria } from '../src/domain/buySearch';
import { commissionIsSufficient, discountWithinSession, expectedCommissionPct, rentalVertical, minimumLongStayTotal, minimumShortStayTotal, splitIsConsistent } from '../src/domain/pricing';
import { seedDocumentPaths } from '../src/data/seedPaths';
import { test } from 'node:test';
import { lacksRussian, pickList, pickText } from '../src/domain/localize';
import { pageMeta } from '../src/domain/pageMeta';
import { SEED_RU, withSeedRu } from '../src/data/seedRu';
import { buildSeedCatalogOfferings, buildSeedCharters, buildSeedProviders } from '../src/data/seedCatalog';
import {
  canBuyCondoFreehold,
  checkRentOffer,
  dealModesFromOffers,
  estimatePurchaseCosts,
  foreignTenureOptions,
  publicTenure,
  leaseNeedsRegistration,
  minAllowedStayDays,
  minRentStayDays,
  offersForIntent,
  quotaRemainingSqm,
  rangesOverlap,
  stayBand,
  stayRange,
} from '../src/domain/realEstate';
import type { UnitOffer } from '../src/types';

test('stay bands follow the 30-day and 1-year lines', () => {
  assert.equal(stayBand(1), 'short');
  assert.equal(stayBand(29), 'short');
  assert.equal(stayBand(30), 'mid');
  assert.equal(stayBand(364), 'mid');
  assert.equal(stayBand(365), 'long');
});

test('only a hotel-licensed project may rent under 30 days', () => {
  assert.equal(minAllowedStayDays({ rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' }), 1);
  assert.equal(minAllowedStayDays({ rentalLicense: 'hotel_licensed' }), 30, 'unverified licence does not count');
  assert.equal(minAllowedStayDays({ rentalLicense: 'residential_only' }), 30);
  assert.equal(minAllowedStayDays(undefined), 30);
  assert.equal(minAllowedStayDays(cleanLegal({rentalLicense:'hotel_licensed'},true)),30);
  assert.equal(minAllowedStayDays(cleanLegal({rentalLicense:'hotel_licensed',reviewedAt:'2026-01-01'},false)),30);
  for(const reviewedAt of ['unknown','2026-02-30','2999-01-01']){
    assert.equal(minAllowedStayDays({rentalLicense:'hotel_licensed',reviewedAt}),30);
  }
  const daily = { mode: 'rent' as const, minStayDays: 3, pricePerNight: 100 };
  assert.equal(checkRentOffer(daily, { rentalLicense: 'residential_only' }).code, 'below_hotel_act_minimum');
  assert.equal(checkRentOffer(daily, { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' }).ok, true);
  assert.equal(checkRentOffer({ ...daily, minStayDays: 30, pricePerNight: undefined }, undefined).code, 'no_price');
  assert.equal(checkRentOffer({ ...daily, minStayDays: 30, maxStayDays: 10 }, undefined).code, 'max_below_min');
});

test('quota is by floor area and unknown quota counts as closed', () => {
  const q = { totalSqm: 10000, foreignSqm: 4800 };
  assert.equal(quotaRemainingSqm(q), 100);
  assert.equal(canBuyCondoFreehold(q, 80), true);
  assert.equal(canBuyCondoFreehold(q, 120), false);
  assert.equal(canBuyCondoFreehold(undefined, 40), false);
  assert.equal(quotaRemainingSqm({ totalSqm: 1000, foreignSqm: 900 }), 0);
});

test('tenure options differ for condos and villas', () => {
  assert.deepEqual(foreignTenureOptions('condo', { totalSqm: 10000, foreignSqm: 1000 }, 50), ['freehold', 'leasehold_30']);
  assert.deepEqual(foreignTenureOptions('condo', { totalSqm: 10000, foreignSqm: 4890 }, 50), ['leasehold_30']);
  assert.deepEqual(foreignTenureOptions('villa', undefined, 300), ['leasehold_30']);
});

test('a public page reports an unknown quota as unknown and never contradicts the stated tenure', () => {
  const condo = { propertyClass: 'condo' as const, unitSqm: 50 };
  assert.deepEqual(publicTenure({ ...condo, ownershipType: 'freehold' }), { options: ['freehold', 'leasehold_30'], basis: 'quota_unknown' });
  assert.deepEqual(publicTenure({ ...condo, ownershipType: 'mixed_quota' }).basis, 'quota_unknown');
  assert.deepEqual(publicTenure({ ...condo, ownershipType: 'leasehold' }), { options: ['leasehold_30'], basis: 'stated_leasehold' });
  assert.equal(publicTenure({ ...condo, quota: { totalSqm: 10000, foreignSqm: 1000 } }).basis, 'quota_open');
  assert.deepEqual(publicTenure({ ...condo, quota: { totalSqm: 10000, foreignSqm: 4890 } }), { options: ['leasehold_30'], basis: 'quota_full' });
  assert.deepEqual(publicTenure({ propertyClass: 'villa', unitSqm: 300, ownershipType: 'freehold' }), { options: ['leasehold_30'], basis: 'land' });
});

test('lease registration is needed only above 3 years', () => {
  assert.equal(leaseNeedsRegistration(365 * 3), false);
  assert.equal(leaseNeedsRegistration(365 * 3 + 1), true);
});

test('purchase costs: freehold splits the transfer fee, seller pays the tax', () => {
  const c = estimatePurchaseCosts({ price: 10_000_000, tenure: 'freehold', sellerHeldYears: 2 });
  assert.equal(c.lines.find((l) => l.key === 'transfer_fee')?.amount, 200_000);
  assert.equal(c.lines.find((l) => l.key === 'seller_tax')?.amount, 330_000);
  assert.equal(c.buyerTotal, 100_000);
  assert.equal(c.buyerPct, 1);
  const old = estimatePurchaseCosts({ price: 10_000_000, tenure: 'freehold', sellerHeldYears: 8 });
  assert.equal(old.lines.find((l) => l.key === 'seller_tax')?.amount, 50_000);
});

test('purchase costs: leasehold pays lease registration instead of transfer fee', () => {
  const c = estimatePurchaseCosts({ price: 10_000_000, tenure: 'leasehold_30' });
  assert.equal(c.lines.some((l) => l.key === 'transfer_fee'), false);
  assert.equal(c.lines.find((l) => l.key === 'lease_registration')?.amount, 110_000);
});

test('offers map to intents and legacy deal modes', () => {
  const offers: UnitOffer[] = [
    { mode: 'rent', minStayDays: 1, pricePerNight: 100 },
    { mode: 'rent', minStayDays: 30, pricePerMonth: 2000 },
    { mode: 'rent', minStayDays: 365, pricePerYear: 20000 },
    { mode: 'sale', kind: 'new', price: 1, tenures: ['freehold'] },
  ];
  assert.equal(offersForIntent(offers, 'stay').length, 1);
  assert.equal(offersForIntent(offers, 'relocate').length, 2);
  assert.equal(offersForIntent(offers, 'buy').length, 1);
  assert.equal(minRentStayDays(offers), 1);
  assert.deepEqual(dealModesFromOffers(offers).sort(), ['buy_new', 'rent_long', 'rent_short']);
});

import { buildSeedStructure } from '../src/data/seedCatalog';

test('seed data obeys its own legal rules', () => {
  const s = buildSeedStructure('owner');
  assert.ok(s.phases.length >= 5 && s.buildings.length >= 10 && s.units.length >= 3);
  for (const p of s.properties) {
    for (const u of s.unitTypes.filter((t) => t.propertyId === p.id)) {
      for (const o of u.offers ?? []) {
        if (o.mode === 'rent') assert.equal(checkRentOffer(o, p.legal).ok, true, `${p.id}/${u.id} rent offer`);
      }
      if (u.buildingId) assert.ok(s.buildings.some((b) => b.id === u.buildingId), `${u.id} building exists`);
      if (u.phaseId) assert.ok(s.phases.some((ph) => ph.id === u.phaseId), `${u.id} phase exists`);
    }
  }
  // Residential condo: no nightly offers at all; licensed resort: has them.
  const layan = s.unitTypes.filter((u) => u.propertyId === 'prop_phuket_condo_layan');
  assert.ok(layan.every((u) => (u.minRentStayDays ?? 30) >= 30));
  const resort = s.unitTypes.filter((u) => u.propertyId === 'prop_phuket_resort_1');
  assert.ok(resort.some((u) => u.minRentStayDays === 1));
});

test('seed quotas exercise both outcomes', () => {
  const s = buildSeedStructure('owner');
  const bq = (id: string) => s.buildings.find((b) => b.id === id)?.foreignQuota;
  assert.deepEqual(foreignTenureOptions('condo', bq('prop_phuket_condo_layan_b_wing_b'), 58), ['freehold', 'leasehold_30']);
  assert.deepEqual(foreignTenureOptions('condo', bq('prop_phuket_condo_layan_b_wing_c'), 112), ['leasehold_30']);
});

test('stay ranges overlap by night, not by day', () => {
  const a = stayRange('2027-01-01', 3, 'days')!;
  assert.deepEqual([a.start, a.end, a.days], ['2027-01-01', '2027-01-04', 3]);
  const b = stayRange('2027-01-04', 2, 'days')!;
  assert.equal(rangesOverlap(a, b), false, 'check-out day is free for the next guest');
  assert.equal(rangesOverlap(a, stayRange('2027-01-03', 2, 'days')!), true);
  const m = stayRange('2027-01-15', 1, 'months')!;
  assert.deepEqual([m.end, m.days], ['2027-02-15', 31]);
  assert.equal(stayRange('nope', 1, 'days'), null);
});

import { offersFromPrices, unitKindFor } from '../src/domain/realEstate';

test('offersFromPrices never creates a nightly offer without a verified licence', () => {
  const base = { pricePerNight: 100, pricePerMonth: 2000, salePrice: 0, dealModes: ['rent_short', 'rent_long'] as const, propertyClass: 'condo' as const };
  const residential = offersFromPrices({ ...base, dealModes: [...base.dealModes], legal: { rentalLicense: 'residential_only' } });
  assert.equal(residential.length, 1);
  assert.equal(residential[0].mode === 'rent' && residential[0].minStayDays, 30);
  const licensed = offersFromPrices({ ...base, dealModes: [...base.dealModes], legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' } });
  assert.equal(licensed.length, 2);
});

test('offersFromPrices adds a sale offer with legal tenures', () => {
  const o = offersFromPrices({
    pricePerNight: 0, pricePerMonth: 0, salePrice: 5_000_000, dealModes: ['buy_resale'], propertyClass: 'villa',
  });
  assert.deepEqual(o, [{ mode: 'sale', kind: 'resale', price: 5_000_000, tenures: ['leasehold_30'] }]);
  assert.equal(unitKindFor('hotel'), 'room_category');
  assert.equal(unitKindFor('condo'), 'layout');
});



  const tpl = { bedrooms: 1, bathrooms: 1, areaSqm: 35 };
  const base = {
    buildingLabel: 'A', floorFrom: 2, floorTo: 4, perFloor: 3,
    templates: { 3: { bedrooms: 2, bathrooms: 2, areaSqm: 80 } }, fallback: tpl,
    basePrice: 5_000_000, priceStepPerFloor: 100_000, kind: 'new' as const, tenures: ['leasehold_30' as const],
  };
test('bulk: builds floors x positions with step pricing and per-position templates', () => {
    const r = generateBulkUnits(base);
    assert.equal(r.errors.length, 0);
    assert.equal(r.units.length, 9);
    assert.equal(r.units[0].unitCode, 'A201');
    assert.equal(r.units[8].unitCode, 'A403');
    assert.equal(r.units[8].areaSqm, 80);
    assert.equal((r.units[8].offers[0] as { price: number }).price, 5_200_000);
    assert.equal(new Set(r.units.map((u) => u.id)).size, 9);
  });
test('bulk: rejects bad grids and oversize requests', () => {
    assert.ok(generateBulkUnits({ ...base, floorTo: 1 }).errors.includes('floors'));
    assert.ok(generateBulkUnits({ ...base, floorFrom: 1, floorTo: 200, perFloor: 5 }).errors.includes('too_many'));
  });
test('bulk: omits the sale offer when no price is given', () => {
    assert.equal(generateBulkUnits({ ...base, basePrice: 0 }).units[0].offers.length, 0);
  });
test('bulk: parses CSV and reports bad rows instead of guessing', () => {
    const ok = parseUnitsCsv('code,floor,bedrooms,bathrooms,area,price\nB101;1;1;1;40;4500000\nB102,1,2,2,75,', {
      buildingLabel: 'B', kind: 'resale', tenures: ['leasehold_30'],
    });
    assert.equal(ok.errors.length, 0);
    assert.equal(ok.units.length, 2);
    assert.equal(ok.units[1].offers.length, 0);
    const ctx = { buildingLabel: 'B', kind: 'resale' as const, tenures: [] };
    assert.ok(parseUnitsCsv('B101,1,1,1,0,100', ctx).errors.some((e) => e.includes('area')));
    assert.ok(parseUnitsCsv('B101,1,1,1,40,100\nB101,2,1,1,40,100', ctx).errors.some((e) => e.includes('duplicate')));
  });

const listingBase = {
  unitCode: 'A-1204', floor: 12, bedrooms: 1, bathrooms: 1, areaSqm: 40, salePrice: 0, tenure: 'leasehold_30' as const,
  pricePerMonth: 0, minStayDays: 30, pricePerNight: 0,
};

test('listing: a sale-only apartment gets a resale offer and no rent minimum', () => {
  const r = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, salePrice: 5_000_000 } });
  assert.equal(r.errors.length, 0);
  assert.equal(r.body!.offers.length, 1);
  assert.equal(r.body!.minRentStayDays, undefined);
  assert.equal(r.body!.approvalStatus, 'pending');
});

test('listing: monthly rent is never stored below 30 days', () => {
  const r = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, pricePerMonth: 30000, minStayDays: 7 } });
  assert.equal(r.body!.minRentStayDays, 30);
});

test('listing: a nightly price is refused without a verified hotel licence', () => {
  const unlicensed = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, pricePerNight: 2000, minStayDays: 1 }, legal: { rentalLicense: 'residential_only' } });
  assert.deepEqual(unlicensed.errors, ['nightly_not_allowed']);
  const licensed = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, pricePerNight: 2000, minStayDays: 1 }, legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-01' } });
  assert.equal(licensed.errors.length, 0);
  assert.equal(licensed.body!.minRentStayDays, 1);
});

test('listing: freehold is refused when the building quota is full or unknown', () => {
  const r = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, salePrice: 5_000_000, tenure: 'freehold' }, quota: { totalSqm: 1000, foreignSqm: 490 } });
  assert.deepEqual(r.errors, ['tenure_not_allowed']);
  const unknown = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, salePrice: 5_000_000, tenure: 'freehold' } });
  assert.deepEqual(unknown.errors, ['tenure_not_allowed']);
});

test('listing: needs a code, an area and at least one offer; id is stable per owner and unit', () => {
  const r = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, unitCode: ' ', areaSqm: 0 } });
  assert.deepEqual(r.errors.sort(), ['area', 'no_offer', 'unit_code'].sort());
  const a = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, salePrice: 1 } });
  const b = buildListingBody({ propertyId: 'p1', uid: 'u1', propertyClass: 'condo', input: { ...listingBase, salePrice: 2 } });
  assert.equal(a.body!.id, b.body!.id);
});

const legacyStay = {
  id: 'stay_1', destinationId: 'phuket', title: 'Kata Villa', type: 'villa' as const, area: 'Kata' as never,
  pricePerNight: 3000, pricePerMonth: 60000, rating: 4.8, image: 'x', amenities: ['Pool'], occupancyRate: 70, adr: 3000,
  description: 'Villa', ownerId: 'owner9', approvalStatus: 'approved' as const,
};

test('migration: a legacy stay keeps its owner and monthly rent but loses the unlicensed nightly offer', () => {
  const m = stayToProject(legacyStay);
  assert.equal(m.project.id, migratedProjectId('stay', 'stay_1'));
  assert.equal(m.project.ownerId, 'owner9');
  assert.equal(m.project.approvalStatus, 'approved');
  assert.equal(m.project.legal?.rentalLicense, 'unknown');
  assert.equal(m.project.minPricePerNight, 0);
  assert.equal(m.unitType.pricePerNight, 0);
  assert.equal(m.unitType.minRentStayDays, 30);
  assert.ok(m.project.legal?.notes?.includes('3000'));
  assert.ok(m.unitType.offers.every((o) => o.mode === 'rent' && o.minStayDays >= 30));
});

test('migration: a legacy investment becomes a resale offer limited to the 30-year lease', () => {
  const m = investmentToProject({
    id: 'inv_1', destinationId: 'phuket', title: 'Yield Condo', area: 'Kata' as never, purchasePrice: 6_000_000,
    projectedYield: 7, occupancyRate: 75, annualRevenue: 1, maintenanceCost: 1, image: 'x', description: 'd',
    status: 'available', ownerId: 'o1', approvalStatus: 'approved',
  });
  const sale = m.unitType.offers[0] as { tenures: string[]; price: number };
  assert.deepEqual(sale.tenures, ['leasehold_30']);
  assert.equal(sale.price, 6_000_000);
  assert.equal(m.project.dealModes[0], 'buy_resale');
});

test('migration: hideMigrated drops only legacy records that already have a project', () => {
  const rows = [{ id: 'a' }, { id: 'b' }];
  const out = hideMigrated(rows, [{ id: migratedProjectId('stay', 'a') }], 'stay');
  assert.deepEqual(out, [{ id: 'b' }]);
  assert.equal(hideMigrated(rows, [{ id: migratedProjectId('investment', 'a') }], 'stay').length, 2);
});

test('demo purge: seed paths are unique, cover children, and keep configuration', () => {
  const paths = seedDocumentPaths();
  const keys = paths.map((p) => p.join('/'));
  assert.equal(new Set(keys).size, keys.length, 'every seed document appears once');
  assert.ok(paths.length > 20);
  assert.ok(paths.some((p) => p[0] === 'properties' && p[2] === 'units'), 'physical units are included');
  assert.ok(paths.some((p) => p[0] === 'properties' && p.length === 2), 'projects are included');
  const roots = new Set(paths.map((p) => p[0]));
  assert.ok(!roots.has('destinations'), 'destinations are configuration, not demo content');
  assert.ok(!roots.has('catalogVerticals'), 'vertical definitions are configuration, not demo content');
  assert.ok(!roots.has('bookings') && !roots.has('invoices'), 'customer records are never purged');
});

test('pricing: long-stay floor is the listed monthly rate times the months, less one dollar of rounding', () => {
  assert.equal(minimumLongStayTotal(2000, 3), 5999);
  assert.equal(minimumLongStayTotal(0, 3), 0, 'no listed price means no floor');
});

test('pricing: short-stay floor never exceeds what the storefront quotes, whatever promo applies', () => {
  const rateCard = { earlyBirdDiscountPct: 10, lastMinuteDiscountPct: 15, cleaningFee: 50, weeklyDiscountPct: 5 };
  const floor = minimumShortStayTotal({ checkInDate: '2027-06-07', nights: 7, baseNightlyRate: 100, rateCard });
  assert.ok(floor > 0);
  // The most generous promo (15%) off 7 nights at 100, less the 5% weekly discount, plus cleaning.
  assert.ok(floor <= Math.round(700 * 0.95 * 0.85 + 50));
  assert.ok(floor >= Math.round(700 * 0.95 * 0.85 + 50) - 2);
  assert.equal(minimumShortStayTotal({ checkInDate: '2027-06-07', nights: 7, baseNightlyRate: 0 }), 0);
});

test('pricing: a discount is bounded by what the payment session granted', () => {
  assert.equal(discountWithinSession({ sessionGrossUsd: 1000, sessionNetUsd: 880, invoiceDiscounts: [120], invoiceCount: 1 }), true);
  assert.equal(discountWithinSession({ sessionGrossUsd: 1000, sessionNetUsd: 880, invoiceDiscounts: [400], invoiceCount: 1 }), false);
  assert.equal(discountWithinSession({ sessionGrossUsd: 1000, sessionNetUsd: 1000, invoiceDiscounts: [0, 0], invoiceCount: 2 }), true);
});

test('pricing: commission and payout must add up and the partner cannot receive more than was paid', () => {
  assert.equal(splitIsConsistent({ amount: 1000, platformCommission: 150, providerPayout: 850 }), true);
  assert.equal(splitIsConsistent({ amount: 1000, platformCommission: 0, providerPayout: 1200 }), false);
  assert.equal(splitIsConsistent({ amount: 1000, platformCommission: -50, providerPayout: 1050 }), false);
  assert.equal(splitIsConsistent({ amount: 1000 }), true, 'legacy invoices without a split are left to other checks');
});

test('commission: listing override beats partner override beats the registry default', () => {
  assert.equal(expectedCommissionPct({ registryDefaultPct: 15 }), 15);
  assert.equal(expectedCommissionPct({ registryDefaultPct: 15, partnerOverridePct: 10 }), 10);
  assert.equal(expectedCommissionPct({ registryDefaultPct: 15, partnerOverridePct: 10, listingOverridePct: 5 }), 5);
  assert.equal(expectedCommissionPct({ registryDefaultPct: 15, listingOverridePct: 'x' }), 15, 'junk is ignored');
  assert.equal(expectedCommissionPct({ registryDefaultPct: 15, listingOverridePct: 90 }), 50, 'capped at 50%');
});

test('commission: the platform may not take less than it is owed', () => {
  assert.equal(commissionIsSufficient({ amount: 1000, platformCommission: 150, ratePct: 15 }), true);
  assert.equal(commissionIsSufficient({ amount: 1000, platformCommission: 100, ratePct: 15 }), false);
  assert.equal(commissionIsSufficient({ amount: 1000, platformCommission: undefined, ratePct: 15 }), true);
  assert.equal(rentalVertical('months', 1), 'long_term_rental');
  assert.equal(rentalVertical('days', 27), 'short_term_rental');
  assert.equal(rentalVertical('days', 28), 'long_term_rental');
});

const cx = (o: Record<string, unknown>) => ({ id: 'x', area: 'Layan', propertyClass: 'villa', dealModes: ['buy_new'], projectedYield: 6, ...o }) as never;

test('buy search: an empty criteria set matches everything; every list is any-of', () => {
  assert.equal(matchesBuyCriteria(cx({}), EMPTY_BUY_CRITERIA, 400_000), true);
  const crit: BuyCriteria = { ...EMPTY_BUY_CRITERIA, areas: ['Layan', 'Bangtao'], homeTypes: ['villa', 'condo'] };
  assert.equal(matchesBuyCriteria(cx({ area: 'Bangtao' }), crit, 1), true);
  assert.equal(matchesBuyCriteria(cx({ area: 'Kata' }), crit, 1), false);
});

test('buy search: deal kinds, including assignment of an off-plan contract', () => {
  const assignment = cx({ dealModes: ['buy_assignment'] });
  assert.equal(isForSale(['rent_short']), false);
  assert.equal(isForSale(['buy_assignment']), true);
  assert.equal(matchesBuyCriteria(assignment, { ...EMPTY_BUY_CRITERIA, kinds: ['assignment'] }, 1), true);
  assert.equal(matchesBuyCriteria(assignment, { ...EMPTY_BUY_CRITERIA, kinds: ['new_build', 'resale'] }, 1), false);
  assert.equal(matchesBuyCriteria(cx({ dealModes: ['buy_resale'] }), { ...EMPTY_BUY_CRITERIA, kinds: ['resale'] }, 1), true);
});

test('buy search: home types map villa/townhouse and condo/serviced/resort', () => {
  const crit = (homeTypes: BuyCriteria['homeTypes']) => ({ ...EMPTY_BUY_CRITERIA, homeTypes });
  assert.equal(matchesBuyCriteria(cx({ propertyClass: 'townhouse' }), crit(['villa']), 1), true);
  assert.equal(matchesBuyCriteria(cx({ propertyClass: 'serviced_apartment' }), crit(['condo']), 1), true);
  assert.equal(matchesBuyCriteria(cx({ propertyClass: 'land' }), crit(['villa', 'condo']), 1), false);
});

test('buy search: price bands are half-open and combine as a union', () => {
  const crit: BuyCriteria = { ...EMPTY_BUY_CRITERIA, priceBands: ['b2', 'b5'] };
  assert.equal(matchesBuyCriteria(cx({}), crit, 150_000), true); // lower bound inclusive
  assert.equal(matchesBuyCriteria(cx({}), crit, 300_000), false); // upper bound exclusive
  assert.equal(matchesBuyCriteria(cx({}), crit, 2_000_000), true);
});

test('buy search: instalment needs a real payment plan', () => {
  const plan = { newDevelopmentSpecs: { downPaymentPct: 30, paymentPlanSteps: [{ stage: 'a', pct: 30 }, { stage: 'b', pct: 70 }] } };
  assert.equal(offersInstallment(cx(plan)), true);
  assert.equal(offersInstallment(cx({ newDevelopmentSpecs: { downPaymentPct: 100, paymentPlanSteps: [] } })), false);
  assert.equal(offersInstallment(cx({})), false);
  const crit = { ...EMPTY_BUY_CRITERIA, installment: true };
  assert.equal(matchesBuyCriteria(cx(plan), crit, 1), true);
  assert.equal(matchesBuyCriteria(cx({}), crit, 1), false);
});

test('buy search: "recommend" ranks by payment plan and near handover, ignores historic yield', () => {
  const picks = adviseRank([
    cx({ id: 'low', projectedYield: 4 }),
    cx({ id: 'best', projectedYield: 8, newDevelopmentSpecs: { constructionStage: 'finishing', downPaymentPct: 20, paymentPlanSteps: [{ stage: 'a', pct: 20 }, { stage: 'b', pct: 80 }] } }),
    cx({ id: 'mid', projectedYield: 7.5 }),
  ] as never[], 2);
  assert.deepEqual(picks.map((p) => (p.item as { id: string }).id), ['best', 'low']);
  assert.deepEqual(picks[0].reasons, ['installment', 'handover']);
  assert.equal(matchesBuyCriteria(cx({ dealModes: ['rent_short'] }), { ...EMPTY_BUY_CRITERIA, advise: true }, 1), false, 'advice only covers listings for sale');
});

// --- deals, developers, progress feed ---
import {
  advanceDeal,
  buildDealBody,
  buildDeveloperBody,
  canMoveDeal,
  completeChain,
  dealHoldsUnit,
  deriveProjectStatus,
  nextDealStages,
  unitsLeft,
} from '../src/domain/deals';
import type { PhysicalUnit, ProjectPhase, ProjectUpdate } from '../src/types';
import {
  activeOffers,
  becomesOwnerAt,
  buildDocumentBody,
  buildOwnerBody,
  buildPostBody,
  feedWithoutOffers,
  isOfferActive,
  localizedPost,
  phaseStageProposal,
  visibleUpdates,
} from '../src/domain/projectContent';

const phase = (id: string, stage: ProjectPhase['constructionStage'], q?: string): ProjectPhase => ({
  id, propertyId: 'p1', ownerId: 'o1', name: id, order: 0, constructionStage: stage, handoverQuarter: q,
});

const dealInput = {
  userId: 'u1', destinationId: 'phuket', dealMode: 'buy_new' as const, projectId: 'p1', projectTitle: 'Tower',
  ownerId: 'o1', clientName: 'Anna', clientEmail: 'a@example.com', budgetUsd: 250000,
};

test('a deal moves forward, skips ahead, falls out as lost, and never goes back', () => {
  assert.equal(canMoveDeal('inquiry', 'viewing'), true);
  assert.equal(canMoveDeal('inquiry', 'contract'), true);
  assert.equal(canMoveDeal('contract', 'viewing'), false);
  assert.equal(canMoveDeal('paying', 'lost'), true);
  assert.deepEqual(nextDealStages('closed'), []);
  assert.deepEqual(nextDealStages('lost'), []);
});

test('advancing a deal grows its history and refuses a step back', () => {
  const d = buildDealBody('deal_1', dealInput, '2027-01-01T00:00:00Z');
  const next = advanceDeal(d, 'viewing', 'admin1', '2027-01-02T00:00:00Z');
  assert.equal(next.stage, 'viewing');
  assert.equal(next.stageHistory.length, 2);
  assert.throws(() => advanceDeal(next, 'inquiry', 'admin1', 'x'));
  assert.equal(dealHoldsUnit('reserved'), true);
  assert.equal(dealHoldsUnit('inquiry'), false);
  assert.equal(dealHoldsUnit('lost'), false);
});

test('a new deal starts as an enquiry and leaves optional links out when empty', () => {
  const d = buildDealBody('deal_1', dealInput, '2027-01-01T00:00:00Z');
  assert.equal(d.stage, 'inquiry');
  assert.equal(d.stageHistory.length, 1);
  assert.equal('unitId' in d, false);
  const withChain = buildDealBody('deal_2', { ...dealInput, unitId: 'u_a1', phaseId: 'ph_a', buildingId: 'b_a', developerId: 'dev_x' }, 'x');
  assert.equal(withChain.unitId, 'u_a1');
  assert.equal(withChain.developerId, 'dev_x');
});

test('the chain is completed from the unit when the caller only knew the unit', () => {
  const unit = { id: 'u1', phaseId: 'ph_a', buildingId: 'b_a' };
  assert.deepEqual(completeChain({ projectId: 'p1' }, unit), { projectId: 'p1', unitId: 'u1', phaseId: 'ph_a', buildingId: 'b_a' });
  assert.equal(completeChain({ projectId: 'p1', phaseId: 'ph_b' }, unit).phaseId, 'ph_b');
});

test('a project is as far along as its slowest phase and hands over with its latest quarter', () => {
  const s = deriveProjectStatus([phase('a', 'finishing', 'Q2 2027'), phase('b', 'foundation', 'Q4 2028')]);
  assert.equal(s.kind, 'offplan');
  assert.equal(s.stage, 'foundation');
  assert.equal(s.handoverQuarter, 'Q4 2028');
});

test('a project with every phase handed over is ready; with no phases the status is unknown', () => {
  assert.equal(deriveProjectStatus([phase('a', 'handover_ready')]).kind, 'ready');
  assert.equal(deriveProjectStatus([phase('a', 'handover_ready')]).progressPct, 100);
  assert.equal(deriveProjectStatus([]).kind, 'unknown');
});

test('the newest progress update sets the percentage, the stage gives a rough figure without one', () => {
  const upd = (date: string, pct?: number) => ({ id: date, propertyId: 'p1', ownerId: 'o1', kind: 'progress' as const, audience: 'public' as const, date, title: 't', progressPct: pct });
  const phases = [phase('a', 'structure', 'Q1 2028')];
  assert.equal(deriveProjectStatus(phases, [upd('2027-01-01', 30), upd('2027-03-01', 55)]).progressPct, 55);
  assert.equal(deriveProjectStatus(phases).progressPct, 45);
});

test('units left are counted from the units that are still for sale', () => {
  const u = (id: string, status: PhysicalUnit['status'], phaseId: string, sale = true): PhysicalUnit => ({
    id, propertyId: 'p1', ownerId: 'o1', unitCode: id, status, phaseId,
    offers: sale ? [{ mode: 'sale', kind: 'new', price: 1, tenures: ['freehold'] }] : [{ mode: 'rent', minStayDays: 30 }],
  });
  const units = [u('a', 'available', 'ph1'), u('b', 'sold', 'ph1'), u('c', 'available', 'ph2'), u('d', 'available', 'ph2', false)];
  assert.equal(unitsLeft(units), 2);
  assert.equal(unitsLeft(units, 'ph2'), 1);
});

test('developer and progress bodies are clamped and fall back to safe values', () => {
  const dev = buildDeveloperBody({ id: 'dev x', destinationId: 'phuket', name: '  Siam  ', foundedYear: 1200, avgProjectedYieldPct: 400 });
  assert.equal(dev.id, 'dev_x');
  assert.equal(dev.name, 'Siam');
  assert.equal(dev.foundedYear, 1900);
  assert.equal(dev.avgProjectedYieldPct, 100);
  assert.equal(dev.status, 'draft');
  const u = buildPostBody('upd_1', 'p1', 'o1', { kind: 'progress', audience: 'public', date: 'bad', title: '', progressPct: 140 });
  assert.equal(u.progressPct, 100);
  assert.equal(u.title, 'Update');
  assert.match(u.date, /^\d{4}-\d{2}-\d{2}$/);
});

import { buildContactLinks, buildContactMessage } from '../src/domain/contactLinks';

test('a contact message names the project code and the unit so the manager knows what was viewed', () => {
  const m = buildContactMessage({ projectCode: 'OSA-PKT-0001', projectTitle: 'Tower', unitName: 'A-204', lang: 'en', url: 'https://x.test/p' });
  assert.match(m, /\[OSA-PKT-0001\] Tower — A-204/);
  assert.match(m, /https:\/\/x\.test\/p/);
  assert.match(buildContactMessage({ projectCode: 'C', projectTitle: 'T', lang: 'ru' }), /Здравствуйте/);
});

test('contact links work without sign-in and telegram appears only when a handle is configured', () => {
  const topic = { projectCode: 'C1', projectTitle: 'Tower & Co', lang: 'en' as const };
  const ch = { whatsappNumber: '+66 65 424 3332', email: 'a@example.com' };
  const l = buildContactLinks(topic, ch);
  assert.ok(l.whatsapp.startsWith('https://wa.me/66654243332?text='));
  assert.ok(l.whatsapp.includes(encodeURIComponent('Tower & Co')));
  assert.equal(l.call, 'tel:+66654243332');
  assert.ok(l.email.startsWith('mailto:a@example.com?subject='));
  assert.equal(l.telegram, undefined);
  assert.ok(buildContactLinks(topic, { ...ch, telegramHandle: '@onestop' }).telegram!.startsWith('https://t.me/onestop?text='));
});

const post = (over: Partial<ProjectUpdate> & { id: string }): ProjectUpdate => ({
  propertyId: 'p1', ownerId: 'o1', kind: 'news', audience: 'public', date: '2027-03-01', title: 'T', ...over,
});

test('visitors never see owners-only posts, owners do', () => {
  const feed = [post({ id: 'a' }), post({ id: 'b', audience: 'owners' })];
  assert.deepEqual(visibleUpdates(feed, { seesOwnersContent: false }).map((u) => u.id), ['a']);
  assert.equal(visibleUpdates(feed, { seesOwnersContent: true }).length, 2);
});

test('an offer disappears after its last day but stays for the admin who cleans it up', () => {
  const offer = post({ id: 'o', kind: 'offer', validUntil: '2027-03-10' });
  assert.equal(isOfferActive(offer, '2027-03-10'), true);
  assert.equal(isOfferActive(offer, '2027-03-11'), false);
  assert.equal(activeOffers([offer], { seesOwnersContent: false, today: '2027-03-11' }).length, 0);
  assert.equal(visibleUpdates([offer], { seesOwnersContent: true, seesExpired: true, today: '2027-03-11' }).length, 1);
  assert.equal(isOfferActive(post({ id: 'x', kind: 'offer' }), '2030-01-01'), true);
});

test('the feed is newest first and offers have their own block', () => {
  const feed = [post({ id: 'a', date: '2027-01-01' }), post({ id: 'b', date: '2027-02-01' }), post({ id: 'c', kind: 'offer', date: '2027-03-01' })];
  assert.deepEqual(feedWithoutOffers(feed, { seesOwnersContent: false }).map((u) => u.id), ['b', 'a']);
});

test('a post is shown in the reader language and falls back to the other one', () => {
  const p = { title: 'Foundation done', body: undefined, titleRu: 'Фундамент готов', bodyRu: 'Залит' };
  assert.equal(localizedPost(p, 'ru').title, 'Фундамент готов');
  assert.equal(localizedPost(p, 'en').title, 'Foundation done');
  assert.equal(localizedPost(p, 'en').body, 'Залит');
});

test('a post proposes to move a phase forward, never back', () => {
  const phases = [{ id: 'ph1', constructionStage: 'structure' as const }];
  assert.deepEqual(phaseStageProposal({ stage: 'finishing', phaseId: 'ph1' }, phases), { phaseId: 'ph1', stage: 'finishing' });
  assert.equal(phaseStageProposal({ stage: 'foundation', phaseId: 'ph1' }, phases), null);
  assert.equal(phaseStageProposal({ stage: 'finishing' }, phases), null);
  assert.equal(phaseStageProposal({ stage: 'finishing', phaseId: 'nope' }, phases), null);
});

test('a buyer joins the owners at the contract and stays one afterwards', () => {
  assert.equal(becomesOwnerAt('reserved'), false);
  assert.equal(becomesOwnerAt('contract'), true);
  assert.equal(becomesOwnerAt('closed'), true);
  assert.equal(becomesOwnerAt('lost'), false);
  assert.equal(buildOwnerBody('u1', 'p1', 'deal_1', undefined, 'bad').dealId, 'deal_1');
});

test('post and document bodies keep only safe values', () => {
  const b = buildPostBody('u', 'p1', 'o1', {
    kind: 'news', audience: 'public', date: '2027-03-01', title: 'x',
    validUntil: '2027-04-01', sourceUrl: 'http://insecure.test', attachments: [{ name: 'a', url: 'javascript:alert(1)' }, { name: 'b', url: 'https://ok.test/b.pdf' }],
  });
  assert.equal(b.validUntil, undefined);
  assert.equal(b.sourceUrl, undefined);
  assert.deepEqual(b.attachments, [{ name: 'b', url: 'https://ok.test/b.pdf' }]);
  assert.equal(buildPostBody('u', 'p1', 'o1', { kind: 'offer', audience: 'public', date: '2027-03-01', title: 'x', validUntil: '2027-04-01' }).validUntil, '2027-04-01');
  assert.throws(() => buildDocumentBody('d', 'p1', 'o1', { title: 't', docType: 'brochure', audience: 'public', url: 'http://x.test/a.pdf' }));
  assert.equal(buildDocumentBody('d', 'p1', 'o1', { title: '', docType: 'brochure', audience: 'owners', url: 'https://x.test/a.pdf' }).title, 'Document');
});

// ---------------------------------------------------------------- C2: unit import

import {
  applicableChanges, autoMapColumns, dataAsOf, daysSince, detectHeaderRow, diffUnits, heldUnitIdsFrom,
  normalizeStatus, parseDelimited, parsePrice, rowsFromTable, withSalePrice,
} from '../src/domain/unitImport';

const unit = (code: string, over: Partial<PhysicalUnit> = {}): PhysicalUnit => ({
  id: `u_${code}`, propertyId: 'p1', ownerId: 'o1', unitCode: code, status: 'available',
  offers: [{ mode: 'sale', kind: 'new', price: 100000, tenures: ['freehold'] }], ...over,
});
const baseCtx = { heldUnitIds: new Set<string>(), allowNew: false, updateDetails: false };

test('columns are guessed from English and Russian headers, each column once', () => {
  const m = autoMapColumns(['Unit No', 'Floor', 'Status', 'Price (USD)', 'Area, sqm', 'Вид']);
  assert.equal(m.code, 0);
  assert.equal(m.floor, 1);
  assert.equal(m.status, 2);
  assert.equal(m.price, 3);
  assert.equal(m.area, 4);
  assert.equal(m.view, 5);
  const ru = autoMapColumns(['Номер', 'Этаж', 'Статус', 'Цена', 'Площадь']);
  assert.deepEqual([ru.code, ru.floor, ru.status, ru.price, ru.area], [0, 1, 2, 3, 4]);
});

test('the header row is found below a title block', () => {
  const t = [['Siam Horizon — availability'], [''], ['Unit', 'Status', 'Price'], ['A101', 'Sold', '100000']];
  assert.equal(detectHeaderRow(t), 2);
});

test('csv parsing handles quotes, semicolons and tabs', () => {
  assert.deepEqual(parseDelimited('code;status\nA1;"Sold; out"\n'), [['code', 'status'], ['A1', 'Sold; out']]);
  assert.deepEqual(parseDelimited('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseDelimited('﻿a,b\r\n"x ""y""",2\r\n\r\n'), [['a', 'b'], ['x "y"', '2']]);
});

test('status words in several languages map to one status; unknown words are not guessed', () => {
  assert.equal(normalizeStatus('Sold'), 'sold');
  assert.equal(normalizeStatus('Продано'), 'sold');
  assert.equal(normalizeStatus('Booked'), 'reserved');
  assert.equal(normalizeStatus('Свободно'), 'available');
  assert.equal(normalizeStatus('maybe'), undefined);
  assert.equal(normalizeStatus(''), undefined);
});

test('prices survive thousands separators, currency marks and m/k suffixes', () => {
  assert.equal(parsePrice('USD 1,250,000'), 1250000);
  assert.equal(parsePrice('1 250 000'), 1250000);
  assert.equal(parsePrice('฿12.5M'), 12500000);
  assert.equal(parsePrice('1250,50'), 1251);
  assert.equal(parsePrice('call us'), undefined);
  assert.equal(parsePrice('0'), undefined);
});

test('rows become typed rows; bad cells are reported, never silently guessed', () => {
  const m = { code: 0, status: 1, price: 2, floor: 3 };
  const { rows, errors } = rowsFromTable(
    [['A101', 'Sold', '350000', '3'], ['A102', 'perhaps', '1', '4'], ['A103', 'Free', 'x', '5'], ['A101', 'Free', '1', '1'], ['', '', '', ''], ['A104', '', '3,500,000', '300']],
    m,
    { priceToUsd: 1 }
  );
  assert.deepEqual(rows.map((r) => r.code), ['A101']);
  assert.equal(errors.length, 4);
  assert.ok(errors.some((e) => e.includes('status')));
  assert.ok(errors.some((e) => e.includes('price')));
  assert.ok(errors.some((e) => e.includes('duplicate')));
  assert.ok(errors.some((e) => e.includes('floor')));
  assert.equal(rows[0].priceUsd, 350000);
  assert.equal(rowsFromTable([['A']], {}).errors[0], 'no_code_column');
  assert.equal(rowsFromTable([['A1', '3500000']], { code: 0, price: 1 }, { priceToUsd: 1 / 35 }).rows[0].priceUsd, 100000);
});

test('diff reports status, price and new units and leaves missing units alone', () => {
  const existing = [unit('A101'), unit('A102'), unit('A103')];
  const rows = [
    { line: 1, code: 'A101', status: 'sold' as const },
    { line: 2, code: 'A102', priceUsd: 105000 },
    { line: 3, code: 'A104', status: 'available' as const, priceUsd: 90000 },
  ];
  const d = diffUnits(rows, { ...baseCtx, existing, allowNew: true });
  assert.deepEqual(d.counts, { new: 1, status: 1, price: 1, details: 0, blocked: 0, unchanged: 0, missing: 1 });
  assert.deepEqual(d.missing, ['A103']);
  assert.equal(d.changes[0].patch?.status, 'sold');
  assert.equal(d.changes[1].priceFrom, 100000);
  assert.equal(applicableChanges(d, true).length, 3);
  const noNew = diffUnits(rows, { ...baseCtx, existing });
  assert.equal(noNew.counts.new, 0);
  assert.equal(noNew.counts.blocked, 1);
});

test('a sheet cannot free a unit that a deal holds, but may mark it sold', () => {
  const existing = [unit('A101', { status: 'reserved' }), unit('A102', { status: 'reserved' })];
  const held = new Set(['u_A101', 'u_A102']);
  const d = diffUnits(
    [{ line: 1, code: 'A101', status: 'available' }, { line: 2, code: 'A102', status: 'sold' }],
    { ...baseCtx, existing, heldUnitIds: held }
  );
  assert.equal(d.changes[0].kind, 'blocked');
  assert.equal(d.changes[0].note, 'held_by_deal');
  assert.equal(d.changes[0].patch, undefined);
  assert.equal(d.changes[1].kind, 'status');
  assert.deepEqual([...heldUnitIdsFrom([{ unitId: 'u1', stage: 'contract' }, { unitId: 'u2', stage: 'inquiry' }, { stage: 'paying' }])], ['u1']);
});

test('large price moves are flagged and can be skipped', () => {
  const d = diffUnits([{ line: 1, code: 'A101', priceUsd: 1000000 }, { line: 2, code: 'A102', priceUsd: 110000 }], { ...baseCtx, existing: [unit('A101'), unit('A102')] });
  assert.equal(d.changes[0].note, 'price_jump');
  assert.equal(d.changes[1].note, undefined);
  assert.deepEqual(applicableChanges(d, true).map((c) => c.code), ['A102']);
  assert.equal(applicableChanges(d, false).length, 2);
});

test('details are only overwritten when asked, and the same code in two buildings needs a building', () => {
  const existing = [unit('A101', { floor: 1, buildingId: 'b1' }), unit('A101', { id: 'u_b2_A101', floor: 2, buildingId: 'b2' })];
  const row = { line: 1, code: 'A101', floor: 9 };
  assert.equal(diffUnits([row], { ...baseCtx, existing }).changes[0].note, 'ambiguous');
  const scoped = diffUnits([row], { ...baseCtx, existing, buildingId: 'b1' });
  assert.equal(scoped.changes[0].kind, 'unchanged');
  const upd = diffUnits([row], { ...baseCtx, existing, buildingId: 'b1', updateDetails: true });
  assert.equal(upd.changes[0].kind, 'details');
  assert.equal(upd.changes[0].patch?.floor, 9);
  const byLabel = diffUnits([{ ...row, building: 'Tower B' }], { ...baseCtx, existing, buildingByLabel: { 'tower b': 'b2' } });
  assert.equal(byLabel.changes[0].unitId, 'u_b2_A101');
  assert.equal(diffUnits([{ ...row, building: 'Nope' }], { ...baseCtx, existing }).changes[0].note, 'no_building');
});

test('setting a price keeps other offers and adds a sale offer when there is none', () => {
  const rent: UnitOffer = { mode: 'rent', term: 'long', pricePerMonth: 900, minStayDays: 365 } as unknown as UnitOffer;
  const next = withSalePrice([rent, { mode: 'sale', kind: 'resale', price: 5, tenures: ['freehold'] }], 777);
  assert.equal(next.length, 2);
  assert.equal((next[1] as { price: number; kind: string }).price, 777);
  assert.equal((next[1] as { kind: string }).kind, 'resale');
  const added = withSalePrice([], 500);
  assert.equal(added[0].mode, 'sale');
});

test('"data as of" is the freshest sync date and ages in whole days', () => {
  assert.equal(dataAsOf([{ syncedAt: '2027-03-01' }, {}, { syncedAt: '2027-03-09' }]), '2027-03-09');
  assert.equal(dataAsOf([{}]), undefined);
  assert.equal(daysSince('2027-03-01', new Date('2027-03-11T10:00:00Z')), 10);
  assert.equal(daysSince(undefined), undefined);
});

// ---------------------------------------------------------------- C3: deal room

import {
  buildEntryBody, buyerStageIndex, handoverProgress, localizedEntry, paymentSummary, sortEntries, statusesFor,
} from '../src/domain/dealRoom';
import type { DealEntry } from '../src/types';

const room = { id: 'deal_1', userId: 'buyer1', ownerId: 'owner1', projectId: 'prop1' };
const entry = (over: Partial<DealEntry>): DealEntry => ({
  id: 'e1', dealId: 'deal_1', userId: 'buyer1', ownerId: 'owner1', projectId: 'prop1', kind: 'payment', title: 'Deposit', date: '2027-03-01', ...over,
});

test('a deal-room entry is validated and carries the buyer and owner from the deal', () => {
  const p = buildEntryBody('e1', room, { kind: 'payment', title: ' Deposit ', date: '2027-03-01', amountUsd: 12345.6 });
  assert.equal(p.userId, 'buyer1');
  assert.equal(p.amountUsd, 12345.6);
  assert.throws(() => buildEntryBody('e1', room, { kind: 'payment', title: 'Deposit', date: '2027-03-01', amountUsd: 1.001 }), /цента/);
  assert.equal(p.status, 'due');
  assert.throws(() => buildEntryBody('e1', room, { kind: 'payment', title: 'x', date: '2027-03-01' }), /сумм/i);
  assert.throws(() => buildEntryBody('e1', room, { kind: 'payment', title: '', date: '2027-03-01', amountUsd: 5 }), /назван/i);
  assert.throws(() => buildEntryBody('e1', room, { kind: 'note', title: 'x', date: 'soon' }), /дат/i);
  assert.throws(() => buildEntryBody('e1', room, { kind: 'document', title: 'x', date: '2027-03-01' }), /файл/i);
  assert.throws(() => buildEntryBody('e1', room, { kind: 'document', title: 'x', date: '2027-03-01', url: 'http://x.test/a.pdf' }), /https/);
  assert.equal(buildEntryBody('e1', room, { kind: 'note', title: 'x', date: '2027-03-01', amountUsd: 99, status: 'paid' }).amountUsd, undefined);
  assert.equal(buildEntryBody('e1', room, { kind: 'note', title: 'x', date: '2027-03-01', status: 'paid' }).status, undefined);
  assert.equal(buildEntryBody('e1', room, { kind: 'handover', title: 'Crack', date: '2027-03-01', status: 'paid' as never }).status, 'open');
  assert.deepEqual(statusesFor('meeting'), []);
});

test('payment summary counts paid, remaining against the agreed price, next and overdue', () => {
  const entries = [
    entry({ id: 'a', amountUsd: 10000, status: 'paid', date: '2027-01-01' }),
    entry({ id: 'b', amountUsd: 20000, status: 'due', date: '2027-02-01' }),
    entry({ id: 'c', amountUsd: 20000, status: 'due', date: '2027-06-01' }),
    entry({ id: 'm', kind: 'meeting', title: 'Site visit' }),
  ];
  const s = paymentSummary(entries, 100000, '2027-03-01');
  assert.equal(s.scheduledUsd, 50000);
  assert.equal(s.paidUsd, 10000);
  assert.equal(s.remainingUsd, 90000);
  assert.equal(s.paidPct, 10);
  assert.equal(s.next?.id, 'b');
  assert.deepEqual(s.overdue.map((e) => e.id), ['b']);
  assert.equal(paymentSummary(entries, undefined, '2027-03-01').paidPct, 20);
  assert.equal(paymentSummary([], undefined, '2027-03-01').paidPct, 0);
});

test('handover progress, ordering, localisation and stage steps', () => {
  const snags = [entry({ id: 's1', kind: 'handover', status: 'done' }), entry({ id: 's2', kind: 'handover', status: 'open' }), entry({ id: 'p', status: 'paid' })];
  assert.deepEqual(handoverProgress(snags), { done: 1, total: 2 });
  assert.deepEqual(sortEntries([entry({ id: 'a', date: '2027-01-02' }), entry({ id: 'b', date: '2027-01-01' })], 'soonest').map((e) => e.id), ['b', 'a']);
  assert.deepEqual(sortEntries([entry({ id: 'a', date: '2027-01-02' }), entry({ id: 'b', date: '2027-01-01' })], 'newest').map((e) => e.id), ['a', 'b']);
  assert.equal(localizedEntry(entry({ title: 'Deposit', titleRu: 'Задаток' }), 'ru').title, 'Задаток');
  assert.equal(localizedEntry(entry({ title: 'Deposit' }), 'ru').title, 'Deposit');
  assert.equal(buyerStageIndex('contract'), 3);
  assert.equal(buyerStageIndex('lost'), -1);
});


test('catalog text falls back to the original until a Russian text exists', () => {
  assert.equal(pickText('ru', 'Private chef', 'Личный повар'), 'Личный повар');
  assert.equal(pickText('ru', 'Private chef', '  '), 'Private chef');
  assert.equal(pickText('en', 'Private chef', 'Личный повар'), 'Private chef');
  assert.deepEqual(pickList('ru', ['a'], ['б']), ['б']);
  assert.deepEqual(pickList('ru', ['a'], []), ['a']);
  assert.equal(lacksRussian('Private chef'), true);
  assert.equal(lacksRussian('Private chef', 'Повар'), false);
  assert.equal(lacksRussian('Повар'), false);
});

test('every demo provider, charter and offering has Russian text', () => {
  const all = [
    ...buildSeedProviders('x'),
    ...buildSeedCharters('x'),
    ...buildSeedCatalogOfferings('x'),
  ];
  for (const item of all) {
    assert.ok(SEED_RU[item.id], `missing Russian text for ${item.id}`);
    const out = withSeedRu(item) as unknown as Record<string, unknown>;
    assert.ok(out.descriptionRu, `no descriptionRu on ${item.id}`);
  }
});

test('page titles follow the interface language and carry one name per page', () => {
  const ru = pageMeta('stays', 'ru', 'Пхукет', 'Таиланд');
  const en = pageMeta('stays', 'en', 'Phuket', 'Thailand');
  assert.equal(ru.title, 'Аренда жилья · Пхукет | myUNO');
  assert.doesNotMatch(ru.title, /Stays|Places to stay|Tours and activities/);
  assert.equal(en.title, 'Places to stay · Phuket | myUNO');
  assert.doesNotMatch(en.description, /[А-Яа-я]/);
  assert.match(pageMeta('stays', 'ru', 'Пхукет', 'Таиланд', 'Aria Residences').title, /^Aria Residences/);
});

import { checkProjectReadiness, type ReadinessInput } from '../src/domain/projectReadiness';

const READY_BASE: ReadinessInput = {
  title: 'Marina', developerId: 'dev_a', priceFromUsd: 200_000, photoCount: 5, documentCount: 2,
  completionQuarter: 'Q4 2027', now: new Date('2026-06-01T00:00:00Z'),
  phases: [
    { id: 'p1', name: 'Phase 1', order: 1, constructionStage: 'structure', handoverQuarter: 'Q2 2027' },
    { id: 'p2', name: 'Phase 2', order: 2, constructionStage: 'foundation', handoverQuarter: 'Q4 2027' },
  ],
  buildings: [{ id: 'b1', phaseId: 'p1' }, { id: 'b2', phaseId: 'p2' }],
  units: [{ id: 'u1', buildingId: 'b1', priceUsd: 200_000 }],
};

test('readiness: a complete project can be published with a perfect score', () => {
  const r = checkProjectReadiness(READY_BASE);
  assert.deepEqual(r.issues, []);
  assert.equal(r.score, 100);
  assert.equal(r.canPublish, true);
});

test('readiness: missing developer, phases and units block publishing', () => {
  const r = checkProjectReadiness({ ...READY_BASE, developerId: undefined, phases: [], units: [] });
  const codes = r.issues.map((i) => i.code);
  assert.ok(codes.includes('developer') && codes.includes('phases') && codes.includes('units'));
  assert.equal(r.canPublish, false);
});

test('readiness: date consistency across phases and stages', () => {
  const r = checkProjectReadiness({
    ...READY_BASE,
    completionQuarter: 'Q1 2027',
    phases: [
      { id: 'p1', name: 'A', order: 1, constructionStage: 'structure', handoverQuarter: 'Q4 2027' },
      { id: 'p2', name: 'B', order: 2, constructionStage: 'handover_ready', handoverQuarter: 'Q1 2028' },
      { id: 'p3', name: 'C', order: 3, constructionStage: 'finishing', handoverQuarter: 'Q1 2026' },
      { id: 'p4', name: 'D', order: 4, constructionStage: 'foundation', handoverQuarter: 'soon' },
    ],
  });
  const codes = r.issues.map((i) => i.code);
  for (const c of ['date_ready_future', 'date_overdue', 'date_order', 'date_project', 'date_format']) assert.ok(codes.includes(c), c);
  assert.equal(r.canPublish, false); // unparsable date is a blocker
});

test('readiness: few photos and no price are warnings, not blockers', () => {
  const r = checkProjectReadiness({ ...READY_BASE, photoCount: 1, priceFromUsd: 0, documentCount: 0 });
  assert.equal(r.canPublish, true);
  assert.ok(r.score < 100);
  assert.deepEqual(r.issues.map((i) => i.code).sort(), ['documents', 'photos', 'price']);
});

test('readiness: building pointing to a missing phase blocks', () => {
  const r = checkProjectReadiness({ ...READY_BASE, buildings: [{ id: 'b1', phaseId: 'nope' }] });
  assert.equal(r.canPublish, false);
});

import { canStartRentalOnboarding, listingInputFromUnit, rentalSteps, techPassportFor } from '../src/domain/rentalOnboarding';

test('rental onboarding opens at handover only', () => {
  assert.equal(canStartRentalOnboarding('paying'), false);
  assert.equal(canStartRentalOnboarding('handover'), true);
  assert.equal(canStartRentalOnboarding('closed'), true);
  assert.equal(canStartRentalOnboarding('lost'), false);
});

test('tech passport is matched to the unit, not the project', () => {
  const doc = (id: string, unitId?: string, docType: 'tech_passport' | 'permit' = 'tech_passport') =>
    ({ id, propertyId: 'p', ownerId: 'o', title: 't', docType, audience: 'owners', url: 'https://x', ...(unitId ? { unitId } : {}) }) as never;
  assert.equal(techPassportFor([doc('d1'), doc('d2', 'u2'), doc('d3', 'u1', 'permit')], 'u1'), undefined);
  assert.equal(techPassportFor([doc('d1', 'u1'), doc('d9', 'u1')], 'u1')?.id, 'd9');
  const steps = rentalSteps({ deal: { stage: 'handover', unitId: 'u1' }, docs: [doc('d1', 'u1')], hasListing: false });
  assert.deepEqual(steps.map((s) => s.done), [true, true, false]);
});

test('listing input is prefilled from the unit and is rent-only', () => {
  const input = listingInputFromUnit(
    { unitCode: 'A-101', floor: 3, buildingId: 'b1', phaseId: 'p1', bedrooms: 2, bathrooms: 2, areaSqm: 64 },
    { pricePerMonth: 1500, minStayDays: 90 }
  );
  assert.equal(input.salePrice, 0);
  assert.equal(input.pricePerNight, 0);
  const { body, errors } = buildListingBody({ propertyId: 'p', uid: 'uid1234567890', input, propertyClass: 'condo' });
  assert.deepEqual(errors, []);
  assert.equal(body?.offers.length, 1);
  assert.equal(body?.offers[0].mode, 'rent');
});

import { describeSignInError } from '../src/domain/authMessages';

test('sign-in errors never leak raw Firebase text and point to a human fallback', () => {
  for (const code of ['auth/internal-error', 'auth/popup-blocked', 'auth/network-request-failed', 'auth/whatever']) {
    for (const ru of [true, false]) {
      const m = describeSignInError(code, ru).message;
      assert.ok(m.length > 20 && !/firebase|auth\//i.test(m), `${code} ${ru}`);
    }
  }
  assert.match(describeSignInError('auth/internal-error', false).message, /WhatsApp/);
});

test('calendar months clamp the end and count actual nights including leap February', () => {
  for (const [date, end, days] of [
    ['2027-01-31', '2027-02-28', 28],
    ['2027-02-01', '2027-03-01', 28],
    ['2028-02-01', '2028-03-01', 29],
    ['2027-04-01', '2027-05-01', 30],
    ['2027-07-01', '2027-08-01', 31],
  ] as const) {
    assert.deepEqual(stayRange(date, 1, 'months'), {start: date, end, days});
  }
  assert.equal(stayRange('2027-02-29', 1, 'days'), null);
  assert.equal(stayRange('2027-02-01', 0.5, 'months'), null);
});

test('101 invoices reconcile without recognising refunded, escrow or unpaid commissions', async () => {
  const {financialSummary} = await import('../src/domain/financialSummary');
  const statuses = ['paid', 'escrow', 'unpaid', 'refunded'] as const;
  const invoices = Array.from({length:101}, (_, i) => ({
    status: statuses[i%4], amount: 10.25, providerPayout: 9, platformCommission: 1.25,
  }));
  assert.deepEqual(financialSummary(invoices), {
    paid: 266.5, commission: 32.5, payable: 234,
    unpaid: 256.25, escrow: 256.25, refunded: 256.25,
  });
});

test('OSS-07: cancelled unpaid invoices remain in history without inflating the unpaid balance', async () => {
  const { financialSummary, invoiceReportingStatus } = await import('../src/domain/financialSummary');
  const invoice = { status: 'unpaid' as const, amount: 100, platformCommission: 12, providerPayout: 88 };
  const cancelled = { ...invoice, cancelledAt: new Date('2026-01-01T00:00:00Z') };
  assert.equal(invoiceReportingStatus(cancelled), 'cancelled');
  assert.equal(invoiceReportingStatus(invoice), 'unpaid');
  assert.equal(financialSummary([cancelled]).unpaid, 0);
  assert.deepEqual(financialSummary([invoice, cancelled, { ...invoice, status: 'paid' }]), {
    paid: 100, commission: 12, payable: 88, unpaid: 100, refunded: 0, escrow: 0,
  });
  assert.equal(cancelled.status, 'unpaid');
});

import { listingId as ownerListingId } from '../src/domain/unitListing';
import { matchingInventory, inventoryCount, projectForMarket, hasPublicOffer } from '../src/domain/projectInventory';

test('listing identity keeps owner, project, building and punctuation distinct', () => {
  const id = (suffix='a', code='101/A', project='p1', building='A') =>
    ownerListingId('123456789012'+suffix, code, project, building);
  assert.equal(new Set([id(), id('b'), id('a','101_A'), id('a','101/A','p2'), id('a','101/A','p1','B')]).size, 5);
});

test('directory matches one available unit and never invents inventory or a price', () => {
  const studio = {unitId:'a', bedrooms:0, pricePerMonth:500, availableCount:1};
  const large = {unitId:'b', bedrooms:3, pricePerMonth:2000, availableCount:1};
  const units = [studio, large, {...large, unitId:'c', pricePerMonth:300, availableCount:0}] as import('../src/types').PropertyUnitSummary[];
  assert.equal(matchingInventory(units, 'rent_long', 3, 700).length, 0);
  assert.equal(matchingInventory(units, 'rent_long', 3, 2000).length, 1);
  assert.equal(inventoryCount([...units,units[0]]), 2);
  const source = {unitSummaries:units, minSalePrice:99} as import('../src/types').PropertyComplex;
  const view = projectForMarket(source);
  assert.equal(view.minPricePerMonth,500);
  assert.equal(view.minSalePrice,0);
  assert.equal(source.unitSummaries.length,3);
  assert.equal(projectForMarket({...source, unitSummaries:[]}).minSalePrice,0);
  assert.equal(projectForMarket({...source, listingScope:'standalone'}).minSalePrice,99);
});

test('only available offers belonging to the current complex appear', () => {
  const unit = {propertyId:'p',status:'available',offers:[{mode:'sale',price:100}]} as import('../src/types').PhysicalUnit;
  assert.equal(hasPublicOffer('p',unit), true);
  assert.equal(hasPublicOffer('q',unit), false);
  for(const status of ['sold','rented','reserved'] as const) assert.equal(hasPublicOffer('p',{...unit,status}),false);
});

test('owner sales preserve assignment or resale without creating a second unit', () => {
  const versions = (['assignment','resale'] as const).map(saleKind =>
    buildListingBody({propertyId:'p1',uid:'owner',propertyClass:'condo',
      input:{...listingBase,saleKind,salePrice:9_500_000}}).body!)
  assert.equal(versions[0].id,versions[1].id)
  assert.equal(versions[0].approvalStatus,'pending')
  assert.deepEqual(dealModesFromOffers(versions[0].offers),['buy_assignment'])
  assert.deepEqual(dealModesFromOffers(versions[1].offers),['buy_resale'])
})
