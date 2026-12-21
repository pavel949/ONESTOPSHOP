// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const db = getFirestore(app);
  await db.doc('appMeta/seedState').get(); // Wait for the emulator before starting the browser.
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('error', e.name);
    });
    const batch = db.batch(),
      destinationId = 'phuket';
    batch.set(db.doc('appMeta/seedState'), { seeded: true });
    const common = {
      destinationId,
      ownerId: 'owner58',
      area: 'Kata',
      image: 'local://qa',
      approvalStatus: 'approved',
      description: 'Synthetic',
    };
    const assignmentUnit = {
      name:'Tower 58', unitCode:'A58', bedrooms:1, bathrooms:1, areaSqm:45,
      salePrice:175000, availableCount:1, pricePerNight:0, pricePerMonth:0,
    };
    batch.set(db.doc('properties/project58/unitTypes/unit58'), {
      ...assignmentUnit, id:'unit58', propertyId:'project58', ownerId:common.ownerId, availabilityStatus:'available',
    });
    batch.set(db.doc('properties/project58'), {
      ...common,
      id: 'project58',
      title: 'Assignment QA',
      propertyCode: 'TEST58',
      propertyClass: 'condo',
      dealModes: ['buy_assignment'],
      ownershipType: 'freehold',
      minPricePerNight: 0,
      minPricePerMonth: 0,
      minSalePrice: 175000,
      projectedYield: 0,
      occupancyRate: 0,
      adr: 0,
      rating: 0,
      amenities: [],
      newDevelopmentSpecs:{
      constructionStage:'structure',handoverQuarter:'2030-Q4',eiaStatus:'pending',
      foreignFreeholdQuotaPct:49,downPaymentPct:20,paymentPlanSteps:[],
    },
    unitSummaries:[{...assignmentUnit, unitId:'unit58'}],
      managedByTeam: false,
    });
    batch.set(db.doc('catalogVerticals/tours58'), {
      id: 'tours58',
      slug: 'tours58',
      title: 'QA Tours',
      group: 'experiences',
      description: 'QA',
      commissionRate: 0.1,
      slaMinutes: 20,
      subcategories: ['Kayak'],
      attributeSchema: [],
      isActive: true,
      sortOrder: 1,
    });
    batch.set(db.doc('catalogOfferings/kayak58'), {
      ...common,
      id: 'kayak58',
      title: 'Kayak QA',
      verticalId: 'tours58',
      subcategory: 'Kayak',
      pricingUnit: 'per_person',
      priceAmount: 45,
      durationLabel: '2 hours',
      capacity: 8,
      highlights: [],
      customAttributes: {},
      managedByInHouseTeam: false,
    });
    batch.set(db.doc('serviceProviders/visa65'), {
      ...common,
      id: 'visa65',
      name: 'Visa QA',
      category: 'visa',
      rating: 0,
      priceRate: '$75',
      priceAmount: 75,
      verifiedBadge: false,
    });
    batch.set(db.doc('serviceProviders/legal60'), {
      ...common,
      id: 'legal60',
      name: 'Legal QA',
      category: 'legal',
      rating: 0,
      priceRate: '$75',
      priceAmount: 75,
      verifiedBadge: false,
    });
    batch.set(db.doc('properties/rental60'), {
      ...common,
      id: 'rental60',
      title: 'Rental QA',
      propertyCode: 'RENT60',
      propertyClass: 'condo',
      dealModes: ['rent_long'],
      ownershipType: 'freehold',
      minPricePerNight: 0,
      minPricePerMonth: 700,
      minSalePrice: 0,
      projectedYield: 0,
      occupancyRate: 0,
      adr: 0,
      rating: 0,
      amenities: [],
      unitSummaries: [],
      managedByTeam: false,
    });
    await batch.commit();
    const failed = [];
    for (const [tab, title] of Object.entries({
      services: 'Legal QA',
      experiences: 'Kayak QA',
      stays: 'Rental QA',
      investments: 'Assignment QA',
    })) {
      try {
        await p.goto(base + '/?lang=ru&tab=' + tab, {
          waitUntil: 'domcontentloaded',
        });
        await p.locator('main h1').first().waitFor();
        const card = p.getByText(title, { exact: true }).first();
        await card.waitFor({ timeout: 12000 });
        const input = p
          .locator(
            'main input:is([type=text],[type=search],:not([type]))[placeholder]:visible',
          )
          .first();
        await input.fill('NoSuchListing86', { timeout: 4000 });
        await card.waitFor({ state: 'hidden', timeout: 4000 });
        await input.fill(title.split(' ')[0]);
        await card.waitFor({ timeout: 4000 });
        await input.fill('');
        await card.waitFor({ timeout: 4000 });
        console.log('PASS', tab);
      } catch (e) {
        failed.push(tab);
        console.log(
          tab,
          e.message.slice(0, 175),
          await p
            .locator('main input[placeholder]')
            .evaluateAll((ns) => ns.map((n) => n.placeholder).slice(0, 5)),
        );
      }
    }
    assert.deepEqual(failed, []);
  });
} finally {
  await deleteApp(app);
}
