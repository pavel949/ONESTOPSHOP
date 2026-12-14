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
  await db.doc('appMeta/seedState').set({ seeded: true });
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(30000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('pageerror', e.message.slice(0, 120));
    });
    const unit = {
      unitId: 'deluxe',
      name: 'Deluxe',
      propertyId: 'night103',
      ownerId: 'host103',
      bedrooms: 2,
      bathrooms: 1,
      areaSqm: 84,
      pricePerNight: 150,
      pricePerMonth: 0,
      salePrice: 0,
      availableCount: 2,
      availabilityStatus: 'available',
      photos: ['/demo/c15.webp'],
      maxGuests: 4,
    };
    const item = {
      id: 'night103',
      destinationId: 'phuket',
      ownerId: 'host103',
      area: 'Kata',
      image: '/demo/c15.webp',
      galleryImages: ['/demo/c15.webp', '/demo/c16.webp'],
      approvalStatus: 'approved',
      description: 'Тестовая вилла для проверки условий проживания',
      title: 'Вилла у моря',
      propertyCode: 'HOUSE103',
      listingScope: 'standalone',
      propertyClass: 'villa',
      dealModes: ['rent_short'],
      ownershipType: 'freehold',
      minPricePerNight: 150,
      minPricePerMonth: 0,
      minSalePrice: 0,
      occupancyRate: 0,
      adr: 0,
      rating: 0,
      amenities: ['Pool'],
      unitSummaries: [unit],
      managedByTeam: false,
      bedrooms: 2,
      areaSqm: 84,
      coordinates: { lat: 7.81, lng: 98.31 },
      legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-01-01' },
      rateCard: {
        bahtRates: [{ unitId: unit.unitId, nightly: 5500.25 }],
        bookingPolicies: [
          { unitId: unit.unitId, shortTerms: 'Условия тестовой брони' },
        ],
      },
    };
    await db.doc('properties/night103').set(item);
    await db
      .doc('properties/night103/unitTypes/deluxe')
      .set({ ...unit, id: 'deluxe' });
    await db
      .doc('properties/closed103')
      .set({
        ...item,
        id: 'closed103',
        title: 'Нет мест',
        unitSummaries: [{ ...unit, availableCount: 0 }],
      });
    await p.addInitScript(() => localStorage.setItem('osa_currency', 'THB'));
    await p.goto(base + '/?lang=ru&tab=stays', {
      waitUntil: 'domcontentloaded',
    });
    await p
      .getByRole('group', { name: 'Срок аренды' })
      .getByText('Посуточно', { exact: true })
      .tap();
    const card = p
      .locator('article[data-offer-card]')
      .filter({ hasText: 'Вилла у моря' })
      .first();
    await card.waitFor();
    assert.equal(
      await p
        .locator('article[data-offer-card]')
        .filter({ hasText: 'Нет мест' })
        .count(),
      0,
    );
    assert.match(await card.innerText(), /27,501.25 ฿/);
    assert.doesNotMatch(await card.innerText(), /Оплата картой/);
    console.log(
      'PASS eligible villa only, THB 27501.25, no unsupported card claim',
    );
    await card.scrollIntoViewIfNeeded();
    await p.screenshot({ path: (process.env.TMPDIR ?? '/tmp') + '/search103.png' });
    await card.getByText('Вилла у моря', { exact: true }).first().tap();
    await p.waitForTimeout(1300);
    await p.screenshot({ path: (process.env.TMPDIR ?? '/tmp') + '/detail103.png' });
    const dialog = p.getByRole('dialog', { name: 'Вилла у моря' });
    await dialog.waitFor();
    const total = dialog.getByText(/27,501.25 ฿/).last();
    await total.scrollIntoViewIfNeeded();
    assert.match(await dialog.innerText(), /Условия тестовой брони/);
    await p.screenshot({ path: (process.env.TMPDIR ?? '/tmp') + '/quote103.png' });
    await dialog.getByRole('combobox',{name:'Гости'}).selectOption('5');
    assert.match(
      await dialog.innerText(),
      /Здесь могут остановиться до 4 гостей/,
    );
    await dialog.getByRole('combobox',{name:'Гости'}).selectOption('2');
    await total.scrollIntoViewIfNeeded();
    console.log('PASS price + cancellation in details');
    for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await p.setViewportSize({ width, height: 850 });
      await p.waitForTimeout(220);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.screenshot({ path: (process.env.TMPDIR ?? '/tmp') + '/wide103.png' });
    console.log('PASS 8 widths');
  });
} finally {
  await deleteApp(app);
}
