import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  inferRuleIconKey,
  inferSurroundingMeta,
  resolveIconSpec,
} from '../src/domain/platformIcons';
import {
  mediaScopeLabel,
  resolveComplexDisplayMode,
  summarizeComplexRules,
  summarizeComplexSurroundings,
} from '../src/domain/complexArchitecture';
import PlatformIcon from '../src/components/PlatformIcon';

test('resolveIconSpec executes deterministic 3-tier fallback chain', () => {
  const exact = resolveIconSpec('beach', 'surrounding');
  assert.equal(exact.tier, 1);
  assert.equal(exact.icon, 'Waves');

  const normalized = resolveIconSpec('Pet-Policy', 'rule');
  assert.equal(normalized.tier, 1);
  assert.equal(normalized.icon, 'PawPrint');
  assert.equal(normalized.resolvedKey, 'pet_policy');

  const catRule = resolveIconSpec('unknown_custom_token', 'rule');
  assert.equal(catRule.tier, 2);
  assert.equal(catRule.icon, 'FileCheck');

  const catSector = resolveIconSpec('', 'sector');
  assert.equal(catSector.tier, 2);
  assert.equal(catSector.icon, 'Compass');

  const terminal = resolveIconSpec('completely_unknown', 'generic');
  assert.equal(terminal.tier, 3);
  assert.equal(terminal.icon, 'CircleDot');
});

test('inferRuleIconKey maps bilingual rules to semantic tokens', () => {
  assert.equal(inferRuleIconKey('Pets allowed with deposit'), 'pet_policy');
  assert.equal(inferRuleIconKey('Без домашних животных'), 'pet_policy');
  assert.equal(inferRuleIconKey('No smoking inside apartments'), 'no_smoking');
  assert.equal(inferRuleIconKey('Тихие часы с 22:00'), 'quiet_hours');
  assert.equal(inferRuleIconKey('Passport required for TM30 registration'), 'licensing');
  assert.equal(inferRuleIconKey('Minimum 30 nights stay'), 'stay_duration');
  assert.equal(inferRuleIconKey('Unrecognized custom policy'), 'rule_default');
});

test('inferSurroundingMeta returns localized labels and icon keys', () => {
  const beachRu = inferSurroundingMeta('beach', 'ru');
  assert.equal(beachRu.iconKey, 'beach');
  assert.equal(beachRu.label, 'Пляж и море');

  const airportEn = inferSurroundingMeta('airport', 'en');
  assert.equal(airportEn.iconKey, 'airport');
  assert.equal(airportEn.label, 'Airport');

  const custom = inferSurroundingMeta('helipad', 'en');
  assert.equal(custom.iconKey, 'helipad');
  assert.equal(custom.label, 'helipad');
});

test('PlatformIcon renders clean SVG without layout shift and respects accessibility props', () => {
  const decorativeHtml = renderToStaticMarkup(
    React.createElement(PlatformIcon, { iconKey: 'yachts', category: 'sector', size: 'xs' }),
  );
  assert.match(decorativeHtml, /aria-hidden="true"/);
  assert.match(decorativeHtml, /shrink-0/);
  assert.match(decorativeHtml, /w-3\.5 h-3\.5/);

  const labelledHtml = renderToStaticMarkup(
    React.createElement(PlatformIcon, {
      iconKey: 'missing_key',
      category: 'generic',
      size: 'md',
      label: 'Fallback indicator',
    }),
  );
  assert.match(labelledHtml, /role="img"/);
  assert.match(labelledHtml, /aria-label="Fallback indicator"/);
  assert.doesNotMatch(labelledHtml, /aria-hidden="true"/);
});

test('complexArchitecture keeps sparse projects clean and surfaces structured summaries when present', () => {
  const sparse = summarizeComplexSurroundings(undefined);
  assert.equal(sparse.totalCount, 0);
  assert.deepEqual(sparse.featured, []);

  const sparseRules = summarizeComplexRules({}, 'en');
  assert.deepEqual(sparseRules, []);

  const prioritized = summarizeComplexSurroundings(
    [
      { category: 'dining', label: 'Beach Club', distanceKm: 0.4, driveMinutes: 2 },
      { category: 'airport', label: 'HKT Airport', distanceKm: 19, driveMinutes: 28 },
      { category: 'beach', label: 'Bangtao Beach', distanceKm: 0.3, walkMinutes: 4, driveMinutes: 1 },
      { category: 'shopping', label: 'Boat Avenue', distanceKm: 1.5, driveMinutes: 5 },
    ],
    3,
  );
  assert.equal(prioritized.totalCount, 4);
  assert.deepEqual(
    prioritized.featured.map((d) => d.category),
    ['beach', 'airport', 'shopping'],
  );

  const rules = summarizeComplexRules(
    {
      houseRules: ['No smoking indoors'],
      projectSpecs: { petPolicy: 'Small pets welcome' },
      projectDetails: {
        isGatedCommunity: true,
        security247: true,
        guestAmenities: [],
        visitorAmenities: [],
        checkInWindow: '15:00 - 20:00',
        checkOutTime: '11:00',
      },
      rateCard: { minNights: 3, cancellationPolicy: 'flexible' },
    },
    'en',
    3,
  );
  assert.equal(rules.length, 3);
  assert.equal(rules[0].iconKey, 'no_smoking');
  assert.equal(rules[1].iconKey, 'pet_policy');
  assert.equal(rules[2].iconKey, 'check_in');
});

test('resolveComplexDisplayMode distinguishes marketplace vs showcase cleanly', () => {
  const bookableComplex = {
    dealModes: ['rent_short' as const],
    rateCard: { instantBook: true },
    unitSummaries: [
      {
        id: 'u1',
        unitId: 'u1',
        name: '1BR Suite',
        bedrooms: 1,
        bathrooms: 1,
        areaSqm: 45,
        pricePerNight: 120,
        pricePerMonth: 2200,
        salePrice: 180000,
        salePriceUsd: 180000,
        availableCount: 2,
        floor: 3,
        viewType: 'Garden',
        building: 'A',
        images: [],
      },
    ],
  };

  assert.equal(resolveComplexDisplayMode(bookableComplex, { effectiveBookingMode: 'rent_short' }), 'marketplace');
  assert.equal(resolveComplexDisplayMode(bookableComplex, { effectiveBookingMode: 'buy' }), 'showcase');

  const enquiryOnlyComplex = {
    dealModes: ['buy_new' as const],
    unitSummaries: [],
  };
  assert.equal(resolveComplexDisplayMode(enquiryOnlyComplex, { effectiveBookingMode: 'rent_short' }), 'showcase');

  assert.equal(mediaScopeLabel('complex', 'en'), 'Complex photo');
  assert.equal(mediaScopeLabel('unit', 'ru'), 'Фото квартиры');
  assert.equal(mediaScopeLabel('floorplan', 'en'), 'Floorplan');
});
