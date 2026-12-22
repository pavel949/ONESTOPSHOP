/**
 * Firestore rules invariants for money states and inventory.
 * Run: npm run test:rules   (starts the Firestore emulator via firebase-tools)
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, documentId, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, startAfter, updateDoc, where, writeBatch, type Firestore } from 'firebase/firestore';
import { saveCommercialTerms } from '../src/services/commercialTerms';
import { generateBulkUnits } from '../src/domain/bulkUnits';
import { investmentToProject, stayToProject } from '../src/domain/legacyMigration';
import { buildBuildingBody, buildPhaseBody, buildResaleUnitBody, unitExtrasFor } from '../src/domain/propertyBodies';

let env: RulesTestEnvironment;

const guest = () => env.authenticatedContext('guestA', { email: 'a@example.com', email_verified: true }).firestore();
const other = () => env.authenticatedContext('guestB', { email: 'b@example.com', email_verified: true }).firestore();

function booking(status: string, id = 'bk_1') {
  return {
    id,
    userId: 'guestA',
    stayId: 'stay_1',
    stayTitle: 'Villa',
    stayOwnerId: 'owner_1',
    destinationId: 'phuket',
    clientName: 'Guest',
    clientEmail: 'a@example.com',
    durationMonths: 1,
    monthlyRate: 1000,
    totalAmount: 1000,
    status,
    checkInDate: '2027-01-01',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function invoice(status: string, id = 'inv_1') {
  return {
    id,
    userId: 'guestA',
    payeeId: 'owner_1',
    clientName: 'Guest',
    destinationId: 'phuket',
    amount: 1000,
    platformCommission: 150,
    providerPayout: 850,
    status,
    billingType: 'rental',
    referenceId: 'bk_1',
    dateCreated: '2027-01-01',
    dueDate: '2027-01-08',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function lock(night: string, bookingId = 'bk_1', userId = 'guestA') {
  return { resourceId: 'stay_1', slot: night, bookingId, userId, createdAt: serverTimestamp() };
}

async function setLedger(enforced: boolean) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'appMeta', 'ledger'), { serverEnforced: enforced });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':').pop() || 8080) },
  });
});

after(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'stays', 'stay_1'), { id: 'stay_1', pricePerMonth: 1000, ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved' });
    await setDoc(doc(ctx.firestore(), 'admins', 'adminA'), { active: true });
  });
});

it('requires an active Firestore grant even for the former bootstrap email', async () => {
  const claims = { email: 'pavel@ignatevestate.com', email_verified: true };
  await assertFails(getDocs(collection(env.authenticatedContext('withoutGrant', claims).firestore(), 'admins')));
  await assertSucceeds(getDocs(collection(env.authenticatedContext('adminA', claims).firestore(), 'admins')));
});

describe('server ledger strict mode', () => {
  it('client mode: a guest may no longer create an escrow booking', async () => {
    await assertFails(setDoc(doc(guest(), 'bookings', 'bk_1'), booking('escrow')));
  });

  it('rejects legacy client escrow in every ledger mode', async () => {
    for (const flag of [undefined, false, true]) {
      if (flag !== undefined) await setLedger(flag);
      await env.withSecurityRulesDisabled(async (ctx) => { await deleteDoc(doc(ctx.firestore(), 'bookings', 'bk_legacy')); });
      await assertFails(setDoc(doc(guest(), 'bookings', 'bk_legacy'), booking('escrow', 'bk_legacy')));
      await assertSucceeds(setDoc(doc(guest(), 'bookings', 'bk_legacy'), booking('pending', 'bk_legacy')));
      await assertFails(updateDoc(doc(guest(), 'bookings', 'bk_legacy'), {status: 'escrow', updatedAt: serverTimestamp()}));
    }
  });

  it('booking keeps a consistent commission snapshot', async () => {
    const snap = { verticalKey: 'long_term_rental', currencyCode: 'USD', platformCommission: 150, providerPayout: 850 };
    await assertSucceeds(setDoc(doc(guest(), 'bookings', 'bk_s1'), { ...booking('pending', 'bk_s1'), ...snap }));
    await assertFails(setDoc(doc(guest(), 'bookings', 'bk_s2'), { ...booking('pending', 'bk_s2'), ...snap, providerPayout: 900 }));
    await assertFails(setDoc(doc(guest(), 'bookings', 'bk_s3'), { ...booking('pending', 'bk_s3'), ...snap, currencyCode: 'THB' }));
    await assertFails(setDoc(doc(guest(), 'bookings', 'bk_s4'), { ...booking('pending', 'bk_s4'), ...snap, verticalKey: 'made_up' }));
  });

  it('neither the guest nor the listing owner can move a booking into escrow from the browser', async () => {
    const owner = env.authenticatedContext('owner_1', { email: 'o@example.com', email_verified: true }).firestore();
    for (const flag of [false, true]) {
      await setLedger(flag);
      const id = `bk_owner_${flag}`;
      await assertSucceeds(setDoc(doc(guest(), 'bookings', id), booking('pending', id)));
      await assertFails(updateDoc(doc(owner, 'bookings', id), { status: 'escrow', updatedAt: serverTimestamp() }));
      assert.equal((await getDoc(doc(owner, 'bookings', id))).get('status'), 'pending');
    }
  });

  it('strict mode: guest cannot self-declare escrow on a booking', async () => {
    await setLedger(true);
    await assertFails(setDoc(doc(guest(), 'bookings', 'bk_1'), booking('escrow')));
    await assertSucceeds(setDoc(doc(guest(), 'bookings', 'bk_1'), booking('pending')));
  });

  it('strict mode: guest cannot create an escrow invoice or flip unpaid -> escrow', async () => {
    await setLedger(true);
    await assertFails(setDoc(doc(guest(), 'invoices', 'inv_1'), invoice('escrow')));
    await assertSucceeds(setDoc(doc(guest(), 'bookings', 'bk_1'), booking('pending')));
    await assertSucceeds(setDoc(doc(guest(), 'invoices', 'inv_1'), invoice('unpaid')));
    await assertFails(
      updateDoc(doc(guest(), 'invoices', 'inv_1'), { status: 'escrow', paymentReference: 'chk_x', updatedAt: serverTimestamp() })
    );
  });

  it('strict mode: guest cannot refund escrow to themselves', async () => {
    await setLedger(true);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invoices', 'inv_1'), { ...invoice('escrow'), createdAt: new Date(), updatedAt: new Date() });
    });
    await assertFails(
      updateDoc(doc(guest(), 'invoices', 'inv_1'), { status: 'refunded', refundedAtText: '2027-01-02', updatedAt: serverTimestamp() })
    );
  });
});

describe('escrow release (strict ledger mode)', () => {
  async function seedEscrow() {
    await setLedger(true);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invoices', 'inv_1'), { ...invoice('escrow'), createdAt: new Date(), updatedAt: new Date() });
    });
  }

  it('the payer cannot move escrow to paid from the browser', async () => {
    await seedEscrow();
    await assertFails(updateDoc(doc(guest(), 'invoices', 'inv_1'), { status: 'paid', paidAtText: '2027-01-02', updatedAt: serverTimestamp() }));
  });

  it('client mode can no longer release invoice escrow', async () => {
    await setLedger(false);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invoices', 'inv_1'), { ...invoice('escrow'), createdAt: new Date(), updatedAt: new Date() });
    });
    await assertFails(updateDoc(doc(guest(), 'invoices', 'inv_1'), { status: 'paid', paidAtText: '2027-01-02', updatedAt: serverTimestamp() }));
  });
});

describe('inventory locks (anti-overbooking)', () => {
  it('first booking of a night succeeds, a second one fails atomically', async () => {
    const mine = guest();
    const first = writeBatch(mine);
    first.set(doc(mine, 'bookings', 'bk_1'), booking('pending'));
    first.set(doc(mine, 'inventoryLocks', 'stay_1__2027-01-01'), lock('2027-01-01'));
    await assertSucceeds(first.commit());

    const db = other();
    const second = writeBatch(db);
    second.set(doc(db, 'bookings', 'bk_2'), { ...booking('pending', 'bk_2'), userId: 'guestB' });
    second.set(doc(db, 'inventoryLocks', 'stay_1__2027-01-01'), lock('2027-01-01', 'bk_2', 'guestB'));
    await assertFails(second.commit());
  });

  it('lock id must match resource and slot, and belong to the caller', async () => {
    await assertFails(setDoc(doc(guest(), 'inventoryLocks', 'stay_1__2027-01-02'), lock('2027-01-03')));
    await assertFails(setDoc(doc(guest(), 'inventoryLocks', 'stay_1__2027-01-01'), lock('2027-01-01', 'bk_1', 'guestB')));
  });

  it('dates cannot be held without a booking created in the same commit', async () => {
    const mine = guest();
    const hold = (id: string, extra = {}) => ({ ...lock('2027-01-01', id), ...extra });
    // No booking at all.
    await assertFails(setDoc(doc(mine, 'inventoryLocks', 'stay_1__2027-01-01'), hold('made_up')));
    // A booking of another listing cannot hold this one, nor one with a similar id.
    for (const resourceId of ['stay_2', 'stay_10']) {
      const batch = writeBatch(mine);
      batch.set(doc(mine, 'bookings', 'bk_1'), booking('pending'));
      batch.set(doc(mine, 'inventoryLocks', resourceId + '__2027-01-01'), hold('bk_1', { resourceId }));
      await assertFails(batch.commit());
    }
    // One unit of the booked listing can be held.
    const unit = writeBatch(mine);
    unit.set(doc(mine, 'bookings', 'bk_1'), booking('pending'));
    unit.set(doc(mine, 'inventoryLocks', 'stay_1_u2__2027-01-01'), hold('bk_1', { resourceId: 'stay_1_u2' }));
    await assertSucceeds(unit.commit());
    // An earlier booking cannot collect more dates later.
    await assertFails(setDoc(doc(mine, 'inventoryLocks', 'stay_1_u2__2027-01-02'),
      { ...lock('2027-01-02'), resourceId: 'stay_1_u2' }));
  });

  it('owner can release locks only after the booking is cancelled', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'bookings', 'bk_1'), { ...booking('pending'), createdAt: new Date(), updatedAt: new Date() });
      await setDoc(doc(ctx.firestore(), 'inventoryLocks', 'stay_1__2027-01-01'), { ...lock('2027-01-01'), createdAt: new Date() });
    });
    await assertFails(deleteDoc(doc(guest(), 'inventoryLocks', 'stay_1__2027-01-01')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'bookings', 'bk_1'), { status: 'cancelled' });
    });
    await assertSucceeds(deleteDoc(doc(guest(), 'inventoryLocks', 'stay_1__2027-01-01')));
  });
});

describe('notifications inbox', () => {
  it('owner may only mark read; others cannot read', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', 'guestA', 'notifications', 'n1'), { id: 'n1', read: false, titleEn: 'x' });
    });
    await assertSucceeds(updateDoc(doc(guest(), 'users', 'guestA', 'notifications', 'n1'), { read: true }));
    await assertFails(updateDoc(doc(guest(), 'users', 'guestA', 'notifications', 'n1'), { titleEn: 'hacked' }));
    await assertFails(setDoc(doc(guest(), 'users', 'guestA', 'notifications', 'n2'), { id: 'n2', read: false }));
    await assertFails(updateDoc(doc(other(), 'users', 'guestA', 'notifications', 'n1'), { read: true }));
  });
});

describe('partner listing assignment', () => {
  const provider = {
    id: 'sp_1', destinationId: 'phuket', name: 'Visa Desk', category: 'visa', rating: 4.8,
    priceRate: 'per case', priceAmount: 120, verifiedBadge: true, description: 'Visa help',
    ownerId: 'adminUid', approvalStatus: 'approved',
  };
  const admin = () => env.authenticatedContext('adminUid', { email: 'ops@example.com', email_verified: true }).firestore();

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'admins', 'adminUid'), { uid: 'adminUid' });
      await setDoc(doc(db, 'serviceProviders', 'sp_1'), { ...provider, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    });
  });

  it('supplier can submit a listing but only admin sets its commission override', async () => {
    const input={...provider,id:'direct_listing',ownerId:'guestA',approvalStatus:'pending',verifiedBadge:false,
      createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
    const target=doc(guest(),'serviceProviders',input.id);
    await assertFails(setDoc(target,{...input,commissionOverridePct:0}));
    await assertSucceeds(setDoc(target,input));
    await assertSucceeds(updateDoc(doc(admin(),'serviceProviders',input.id),{commissionOverridePct:8,updatedAt:serverTimestamp()}));
  });
  it('even administrative browsers must use server routes for direct orders and receipts',async()=>{
    for(const client of [guest(),admin()])for(const name of ['directOrders','directReferences']){
      const ref=doc(client,name,'direct_test');
      await assertFails(setDoc(ref,{status:'approved'}));
      await assertFails(getDoc(ref));
      await assertFails(getDocs(collection(client,name)));
    }
  });

  it('admin can hand a listing to a partner', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'serviceProviders', 'sp_1'), { ownerId: 'guestA', updatedAt: serverTimestamp() }));
  });

  it('a non-admin cannot take ownership', async () => {
    await assertFails(updateDoc(doc(guest(), 'serviceProviders', 'sp_1'), { ownerId: 'guestA', updatedAt: serverTimestamp() }));
  });

  it('admin can add the Russian text; an oversized one and a stranger are refused', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'serviceProviders', 'sp_1'), { nameRu: 'Визовый центр', descriptionRu: 'Помощь с визой', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(admin(), 'serviceProviders', 'sp_1'), { nameRu: 'я'.repeat(161), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(guest(), 'serviceProviders', 'sp_1'), { nameRu: 'Чужой', updatedAt: serverTimestamp() }));
  });
});

describe('property structure and the 30-day rule', () => {
  const admin = () => env.authenticatedContext('adminUid', { email: 'ops@example.com', email_verified: true }).firestore();
  const owner = () => env.authenticatedContext('ownerA', { email: 'o@example.com', email_verified: true }).firestore();

  function property(legal?: Record<string, unknown>) {
    return {
      id: 'prop_1', destinationId: 'phuket', title: 'Layan Residences', propertyClass: 'condo',
      dealModes: ['rent_long'], area: 'Layan', ownershipType: 'freehold',
      minPricePerNight: 0, minPricePerMonth: 2000, minSalePrice: 0, projectedYield: 6, occupancyRate: 70, adr: 100,
      rating: 4.5, amenities: [], unitSummaries: [], managedByTeam: false, image: 'https://example.test/listing.jpg', description: 'Condo',
      ownerId: 'ownerA', approvalStatus: 'pending',
      ...(legal ? { legal } : {}),
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
  }

  function unitType(minRentStayDays: number) {
    return {
      id: 'ut_1', propertyId: 'prop_1', ownerId: 'ownerA', name: '1BR Type A', bedrooms: 1, bathrooms: 1,
      areaSqm: 45, viewType: 'Garden', pricePerNight: 100, pricePerMonth: 2000, salePrice: 0,
      availableCount: 4, availabilityStatus: 'available', kind: 'layout', minRentStayDays,
      offers: [{ mode: 'rent', minStayDays: minRentStayDays, pricePerMonth: 2000 }],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
  }

  async function seedProperty(legal?: Record<string, unknown>) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'admins', 'adminUid'), { uid: 'adminUid' });
      await setDoc(doc(ctx.firestore(), 'properties', 'prop_1'), { ...property(legal), createdAt: new Date(), updatedAt: new Date() });
    });
  }

  it('only admins can attach public development sources, staging stays private', async () => {
    const newDevelopmentSpecs = {sources:{website:'https://example.org/',watch:true}}
    const legal = {rentalLicense:'residential_only'}
    await assertFails(setDoc(doc(owner(),'properties','prop_1'),{...property(legal),newDevelopmentSpecs}))
    await seedProperty(legal)
    const update={newDevelopmentSpecs,updatedAt:serverTimestamp()}
    await assertFails(updateDoc(doc(owner(),'properties','prop_1'),update))
    await assertSucceeds(updateDoc(doc(admin(),'properties','prop_1'),update))
    await assertFails(setDoc(doc(owner(),'developmentPreviews','prop_1'),{draft:{}}))
  })

  it('owner cannot claim a verified hotel licence when creating a project', async () => {
    const db = owner();
    await assertFails(setDoc(doc(db, 'properties', 'prop_1'), property({ rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' })));
    await assertSucceeds(setDoc(doc(db, 'properties', 'prop_1'), property({ rentalLicense: 'residential_only' })));
  });

  it('owner cannot edit legal facts after creation, admin can', async () => {
    await seedProperty({ rentalLicense: 'residential_only' });
    await assertFails(updateDoc(doc(owner(), 'properties', 'prop_1'), { legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' }, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(admin(), 'properties', 'prop_1'), { legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' }, updatedAt: serverTimestamp() }));
  });

  it('a residential project cannot publish a rent stay under 30 days', async () => {
    await seedProperty({ rentalLicense: 'residential_only' });
    await assertFails(setDoc(doc(owner(), 'properties', 'prop_1', 'unitTypes', 'ut_1'), unitType(3)));
    await assertSucceeds(setDoc(doc(owner(), 'properties', 'prop_1', 'unitTypes', 'ut_1'), unitType(30)));
  });

  it('a project with an unverified hotel licence is still treated as residential', async () => {
    await seedProperty({ rentalLicense: 'hotel_licensed' });
    await assertFails(setDoc(doc(owner(), 'properties', 'prop_1', 'unitTypes', 'ut_1'), unitType(3)));
  });

  it('a verified hotel-licensed project may rent by the night', async () => {
    await seedProperty({ rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' });
    await assertSucceeds(setDoc(doc(owner(), 'properties', 'prop_1', 'unitTypes', 'ut_1'), unitType(1)));
  });

  it('owner can add buildings, phases and physical units; a stranger cannot', async () => {
    await seedProperty({ rentalLicense: 'residential_only' });
    const mine = owner();
    const building = {
      id: 'b_1', propertyId: 'prop_1', ownerId: 'ownerA', name: 'Tower A', floors: 12, phaseId: 'ph_1',
      foreignQuota: { totalSqm: 10000, foreignSqm: 4000 }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
    const phase = {
      id: 'ph_1', propertyId: 'prop_1', ownerId: 'ownerA', name: 'Phase 1', order: 1,
      constructionStage: 'handover_ready', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
    const unit = {
      id: 'u_1', propertyId: 'prop_1', ownerId: 'ownerA', unitCode: 'A-204', buildingId: 'b_1', phaseId: 'ph_1',
      status: 'available', areaSqm: 45, offers: [{ mode: 'sale', kind: 'resale', price: 5000000, tenures: ['freehold'] }],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
    await assertSucceeds(setDoc(doc(mine, 'properties', 'prop_1', 'buildings', 'b_1'), building));
    await assertSucceeds(setDoc(doc(mine, 'properties', 'prop_1', 'phases', 'ph_1'), phase));
    await assertSucceeds(setDoc(doc(mine, 'properties', 'prop_1', 'units', 'u_1'), unit));
    await assertFails(setDoc(doc(guest(), 'properties', 'prop_1', 'units', 'u_2'), { ...unit, id: 'u_2', ownerId: 'guestA' }));
  });

  it('foreign quota cannot exceed the building area', async () => {
    await seedProperty({ rentalLicense: 'residential_only' });
    await assertFails(setDoc(doc(owner(), 'properties', 'prop_1', 'buildings', 'b_1'), {
      id: 'b_1', propertyId: 'prop_1', ownerId: 'ownerA', name: 'Tower A',
      foreignQuota: { totalSqm: 1000, foreignSqm: 2000 }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });
});

describe('structure written by the studio is accepted by the rules', () => {
  const owner = () => env.authenticatedContext('ownerA', { email: 'o@example.com', email_verified: true }).firestore();

  it('owner creates a condo project with phases, buildings, a layout and a resale unit in one batch', async () => {
    const db = owner();
    const structure = {
      phases: [{ id: 'ph_a', name: 'Phase 1', order: 1, constructionStage: 'handover_ready' as const }],
      buildings: [{ id: 'b_a', name: 'Tower A', phaseId: 'ph_a', floors: 10, foreignQuota: { totalSqm: 9000, foreignSqm: 3000 } }],
    };
    const legal = { rentalLicense: 'residential_only' as const, condoRegistrationNo: 'KR-1' };
    const unitFields = { building: 'Tower A', areaSqm: 48, pricePerNight: 0, pricePerMonth: 2500, salePrice: 150000, minLeaseMonths: 1 };
    const extras = unitExtrasFor({ unit: unitFields, dealModes: ['rent_long', 'buy_resale'], propertyClass: 'condo', legal, structure });
    assert.equal(extras.minRentStayDays, 30);

    const batch = writeBatch(db);
    batch.set(doc(db, 'properties', 'prop_s'), {
      id: 'prop_s', destinationId: 'phuket', title: 'Tower Residences', propertyClass: 'condo', dealModes: ['rent_long', 'buy_resale'],
      area: 'Kata', ownershipType: 'freehold', minPricePerNight: 0, minPricePerMonth: 2500, minSalePrice: 150000,
      projectedYield: 6, occupancyRate: 70, adr: 100, rating: 4.9, amenities: [], unitSummaries: [], managedByTeam: true,
      legal, listingScope: 'full_resort', image: 'https://example.test/listing.jpg', description: 'Condo', ownerId: 'ownerA', approvalStatus: 'pending',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'properties', 'prop_s', 'unitTypes', 'unit_1'), {
      id: 'unit_1', propertyId: 'prop_s', ownerId: 'ownerA', unitCode: 'A-204', ...unitFields, name: '1BR Layout', bedrooms: 1, bathrooms: 1,
      viewType: 'Pool', availableCount: 6, availabilityStatus: 'available', ...extras, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    for (const [i, p] of structure.phases.entries()) {
      batch.set(doc(db, 'properties', 'prop_s', 'phases', p.id), { ...buildPhaseBody('prop_s', 'ownerA', p, i), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    for (const [i, b] of structure.buildings.entries()) {
      batch.set(doc(db, 'properties', 'prop_s', 'buildings', b.id), { ...buildBuildingBody('prop_s', 'ownerA', b, i, new Set(['ph_a'])), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    const sale = extras.offers.find((o) => o.mode === 'sale')!;
    const resale = buildResaleUnitBody('prop_s', 'ownerA', { typeId: 'unit_1', unitCode: 'A-204', name: '1BR Layout', bedrooms: 1, bathrooms: 1, areaSqm: 48, extras }, sale);
    batch.set(doc(db, 'properties', 'prop_s', 'units', resale.id), { ...resale, status: 'available', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    await assertSucceeds(batch.commit());
  });
});

describe('bulk units are accepted by the rules', () => {
  it('owner writes 400 generated units in one batch and a second chunk after it', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'properties', 'prop_bulk'), {
        id: 'prop_bulk', destinationId: 'phuket', title: 'Bulk Tower', propertyClass: 'condo', dealModes: ['buy_new'],
        area: 'Kata', ownershipType: 'freehold', ownerId: 'ownerA', approvalStatus: 'approved',
        legal: { rentalLicense: 'residential_only' },
      });
    });
    const db = env.authenticatedContext('ownerA', { email: 'o@example.com', email_verified: true }).firestore();
    const { units, errors } = generateBulkUnits({
      buildingLabel: 'A', floorFrom: 1, floorTo: 50, perFloor: 10, templates: {},
      fallback: { bedrooms: 1, bathrooms: 1, areaSqm: 35 }, basePrice: 4_000_000, priceStepPerFloor: 50_000,
      kind: 'new', tenures: ['leasehold_30'],
    });
    assert.equal(errors.length, 0);
    assert.equal(units.length, 500);
    const write = (slice: typeof units) => {
      const batch = writeBatch(db);
      for (const u of slice) {
        batch.set(doc(db, 'properties', 'prop_bulk', 'units', u.id), {
          id: u.id, propertyId: 'prop_bulk', ownerId: 'ownerA', unitCode: u.unitCode, floor: u.floor, name: u.name,
          bedrooms: u.bedrooms, bathrooms: u.bathrooms, areaSqm: u.areaSqm, status: 'available', offers: u.offers,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      }
      return batch.commit();
    };
    await assertSucceeds(write(units.slice(0, 400)));
    await assertSucceeds(write(units.slice(400)));
  });
});

describe('units listed by owners inside someone else\'s project', () => {
  const user = (uid: string) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore();
  const listing = (over: Record<string, unknown> = {}) => ({
    id: 'l1', propertyId: 'prop_ext', ownerId: 'seller1', unitCode: 'A-1204', floor: 12, name: 'A 1204',
    bedrooms: 1, bathrooms: 1, areaSqm: 40, status: 'available', approvalStatus: 'pending',
    offers: [{ mode: 'sale', kind: 'resale', price: 5_000_000, tenures: ['leasehold_30'] }],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  const ref = (db: ReturnType<typeof user>, id = 'l1') => doc(db, 'properties', 'prop_ext', 'listings', id);

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'properties', 'prop_ext'), {
        id: 'prop_ext', destinationId: 'phuket', title: 'Existing Condo', propertyClass: 'condo', dealModes: ['buy_resale'],
        area: 'Kata', ownershipType: 'freehold', ownerId: 'developer1', approvalStatus: 'approved',
        legal: { rentalLicense: 'residential_only' },
      });
      await setDoc(doc(db, 'properties', 'prop_draft'), {
        id: 'prop_draft', destinationId: 'phuket', title: 'Draft', propertyClass: 'condo', dealModes: ['buy_resale'],
        area: 'Kata', ownershipType: 'freehold', ownerId: 'developer1', approvalStatus: 'pending',
      });
    });
  });

  it('a verified user may add a pending unit to an approved project', async () => {
    await assertSucceeds(setDoc(ref(user('seller1')), listing()));
  });
  it('cannot approve their own unit on creation or later', async () => {
    await assertFails(setDoc(ref(user('seller1')), listing({ approvalStatus: 'approved' })));
    await assertSucceeds(setDoc(ref(user('seller1')), listing()));
    await assertFails(updateDoc(ref(user('seller1')), { approvalStatus: 'approved', updatedAt: serverTimestamp() }));
  });
  it('cannot add a unit to a project that is not approved', async () => {
    await assertFails(setDoc(doc(user('seller1'), 'properties', 'prop_draft', 'listings', 'l1'), listing({ propertyId: 'prop_draft' })));
  });
  it('cannot list a unit for someone else', async () => {
    await assertFails(setDoc(ref(user('seller1')), listing({ ownerId: 'someone_else' })));
  });
  it('the project owner approves, and then the public can read it', async () => {
    await assertSucceeds(setDoc(ref(user('seller1')), listing()));
    await assertSucceeds(updateDoc(ref(user('developer1')), { approvalStatus: 'approved', updatedAt: serverTimestamp() }));
    await assertSucceeds(getDocs(query(collection(user('visitor'), 'properties', 'prop_ext', 'listings'), where('approvalStatus', '==', 'approved'))));
  });
  it('a pending unit is hidden from other users but visible to its owner and the project owner', async () => {
    await assertSucceeds(setDoc(ref(user('seller1')), listing()));
    await assertFails(getDocs(query(collection(user('visitor'), 'properties', 'prop_ext', 'listings'), where('approvalStatus', '==', 'pending'))));
    await assertSucceeds(getDocs(query(collection(user('seller1'), 'properties', 'prop_ext', 'listings'), where('ownerId', '==', 'seller1'))));
    await assertSucceeds(getDocs(collection(user('developer1'), 'properties', 'prop_ext', 'listings')));
  });
  it('editing an approved unit sends it back to moderation', async () => {
    await assertSucceeds(setDoc(ref(user('seller1')), listing()));
    await assertSucceeds(updateDoc(ref(user('developer1')), { approvalStatus: 'approved', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref(user('seller1')), { areaSqm: 41, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(ref(user('seller1')), { areaSqm: 41, approvalStatus: 'pending', updatedAt: serverTimestamp() }));
  });
  it('a nightly rental cannot be offered in a project without a verified hotel licence', async () => {
    await assertFails(setDoc(ref(user('seller1')), listing({ offers: [{ mode: 'rent', minStayDays: 3, pricePerNight: 2000 }] })));
    await assertFails(setDoc(ref(user('seller1')), listing({ minRentStayDays: 3, offers: [{ mode: 'rent', minStayDays: 3, pricePerNight: 2000 }] })));
    await assertFails(setDoc(ref(user('seller1')), listing({ minRentStayDays: 30, offers: [{ mode: 'rent', minStayDays: 3, pricePerNight: 2000 }] })));
    await assertSucceeds(setDoc(ref(user('seller1')), listing({ minRentStayDays: 30, offers: [{ mode: 'rent', minStayDays: 30, pricePerMonth: 30000 }] })));
  });
  it('the owner of the unit can delete it', async () => {
    await assertSucceeds(setDoc(ref(user('seller1')), listing()));
    await assertSucceeds(deleteDoc(ref(user('seller1'))));
  });
});

describe('legacy stays and investments migrated into projects', () => {
  const stay = stayToProject({
    id: 's1', destinationId: 'phuket', title: 'Kata Villa', type: 'villa', area: 'Kata' as never, pricePerNight: 3000, pricePerMonth: 60000,
    rating: 4.8, image: 'https://example.test/listing.jpg', amenities: ['Pool'], occupancyRate: 70, adr: 3000, description: 'Villa', ownerId: 'owner9', approvalStatus: 'approved',
  });
  const inv = investmentToProject({
    id: 'i1', destinationId: 'phuket', title: 'Yield Condo', area: 'Kata' as never, purchasePrice: 6_000_000, projectedYield: 7, occupancyRate: 75,
    annualRevenue: 1, maintenanceCost: 1, image: 'https://example.test/listing.jpg', description: 'd', status: 'available', ownerId: 'owner9', approvalStatus: 'approved',
  });
  const write = (db: ReturnType<typeof env.authenticatedContext>['firestore'] extends () => infer R ? R : never, m: typeof stay) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'properties', m.project.id), { ...m.project, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(doc(db, 'properties', m.project.id, 'unitTypes', m.unitType.id), { ...m.unitType, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return batch.commit();
  };

  it('an admin can write migrated projects for their original owners', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'admins', 'adminUid'), { uid: 'adminUid' });
    });
    const db = env.authenticatedContext('adminUid', { email: 'a@example.com', email_verified: true }).firestore();
    await assertSucceeds(write(db, stay));
    await assertSucceeds(write(db, inv));
  });

  it('a regular user still cannot create a project in someone else\'s name', async () => {
    const db = env.authenticatedContext('someone', { email: 's@example.com', email_verified: true }).firestore();
    await assertFails(write(db, { ...stay, project: { ...stay.project, approvalStatus: 'pending' as const } }));
  });
});

describe('catalog pagination queries', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (let i = 1; i <= 5; i++) {
        await setDoc(doc(db, 'stays', `st_${i}`), { id: `st_${i}`, ownerId: 'owner_1', approvalStatus: 'approved' });
      }
      await setDoc(doc(db, 'stays', 'st_hidden'), { id: 'st_hidden', ownerId: 'owner_1', approvalStatus: 'pending' });
    });
  });

  it('a visitor can page through approved listings by document id', async () => {
    const visitor = env.unauthenticatedContext().firestore();
    const base = [where('approvalStatus', '==', 'approved'), orderBy(documentId())];
    const first = await assertSucceeds(getDocs(query(collection(visitor, 'stays'), ...base, limit(2))));
    assert.deepEqual(first.docs.map((d) => d.id), ['st_1', 'st_2']);
    const second = await assertSucceeds(
      getDocs(query(collection(visitor, 'stays'), ...base, startAfter(first.docs[1]), limit(2)))
    );
    assert.deepEqual(second.docs.map((d) => d.id), ['st_3', 'st_4']);
    const third = await assertSucceeds(
      getDocs(query(collection(visitor, 'stays'), ...base, startAfter(second.docs[1]), limit(2)))
    );
    assert.deepEqual(third.docs.map((d) => d.id), ['st_5', 'stay_1']);
  });

  it('an unfiltered listing is still refused to a visitor, so pending records stay private', async () => {
    const visitor = env.unauthenticatedContext().firestore();
    await assertFails(getDocs(query(collection(visitor, 'stays'), orderBy(documentId()), limit(2))));
  });

  it('an owner can page through their own records of any status', async () => {
    const owner = env.authenticatedContext('owner_1', { email: 'o@example.com', email_verified: true }).firestore();
    const snap = await assertSucceeds(
      getDocs(query(collection(owner, 'stays'), where('ownerId', '==', 'owner_1'), orderBy(documentId()), limit(10)))
    );
    assert.equal(snap.docs.length, 7);
  });
});

describe('developers, progress feed and deals', () => {
  const adminDb = () => env.authenticatedContext('adminA', { email: 'pavel@ignatevestate.com', email_verified: true }).firestore();
  const ownerDb = () => env.authenticatedContext('ownerA', { email: 'o@example.com', email_verified: true }).firestore();

  const developer = (status: string) => ({
    id: 'dev_1', destinationId: 'phuket', name: 'Siam Horizon', status, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });

  const deal = (over: Record<string, unknown> = {}) => ({
    id: 'deal_1', userId: 'guestA', destinationId: 'phuket', dealMode: 'buy_new', projectId: 'prop_d', projectTitle: 'Tower',
    ownerId: 'ownerA', clientName: 'Anna', clientEmail: 'a@example.com', budgetUsd: 250000, stage: 'inquiry',
    stageHistory: [{ stage: 'inquiry', at: '2027-01-01T00:00:00Z', by: 'guestA' }],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });

  async function seedProject(approvalStatus = 'approved') {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'properties', 'prop_d'), {
        id: 'prop_d', destinationId: 'phuket', title: 'Tower', ownerId: 'ownerA', approvalStatus,
      });
    });
  }

  it('an admin publishes a developer; visitors see published ones only', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'developers', 'dev_1'), developer('published')));
    await assertSucceeds(setDoc(doc(adminDb(), 'developers', 'dev_2'), { ...developer('draft'), id: 'dev_2' }));
    const visitor = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDocs(query(collection(visitor, 'developers'), where('status', '==', 'published'))));
    await assertFails(getDocs(collection(visitor, 'developers')));
  });

  it('a regular user cannot create or change a developer', async () => {
    await assertFails(setDoc(doc(guest(), 'developers', 'dev_1'), developer('published')));
  });

  it('the project owner and an admin can post progress; a stranger cannot', async () => {
    await seedProject();
    const update = {
      id: 'upd_1', propertyId: 'prop_d', ownerId: 'ownerA', kind: 'progress', audience: 'public', date: '2027-02-01',
      title: 'Foundation poured', progressPct: 20, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_d', 'updates', 'upd_1'), update));
    await assertFails(setDoc(doc(guest(), 'properties', 'prop_d', 'updates', 'upd_2'), { ...update, id: 'upd_2', ownerId: 'guestA' }));
    const visitor = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDocs(query(collection(visitor, 'properties', 'prop_d', 'updates'), where('audience', '==', 'public'))));
  });

  it('progress of a project that is not approved stays private', async () => {
    await seedProject('pending');
    const visitor = env.unauthenticatedContext().firestore();
    await assertFails(getDocs(query(collection(visitor, 'properties', 'prop_d', 'updates'), where('audience', '==', 'public'))));
  });

  for (const dealMode of ['buy_new','buy_resale','buy_assignment'] as const) {
    it(dealMode + ' writes the purchase enquiry, CRM and complete deal history', async () => {
      const {createPropertyPurchaseInquiry} = await import('../src/services/firestoreService');
      const {advanceDeal, DEAL_STAGES} = await import('../src/domain/deals');
      const client = guest();
      await seedProject();
      const email = 'buyer@example.test';
      await setDoc(doc(client,'crmLeads','lead_guestA'),{
        id:'lead_guestA',userId:'guestA',destinationId:'phuket',name:'Buyer',email,nationality:'',
        role:'tourist',lifecycleStage:'new_tourist',segmentTag:'',pipelineStage:'lead',
        dealSize:0,tasksCount:0,createdAt:serverTimestamp(),updatedAt:serverTimestamp()
      });
      const params = {complex:{id:'prop_d',title:'Tower',ownerId:'ownerA',destinationId:'phuket'},
        unitName:'Demo',salePrice:250000,dealMode,profile:{name:'Buyer',email},userId:'guestA'
      } as Parameters<typeof createPropertyPurchaseInquiry>[0];
      const store = client as unknown as import('firebase/firestore').Firestore;
      await assert.rejects(createPropertyPurchaseInquiry({...params,salePrice:0},store));
      const selected = {...params,unitId:'unit71'};
      const seedUnit = (availabilityStatus:string,salePrice:number) =>
        env.withSecurityRulesDisabled(async ctx => {
          await setDoc(doc(ctx.firestore(),'properties','prop_d','unitTypes','unit71'),{
            id:'unit71', propertyId:'prop_d',availableCount:1,availabilityStatus,salePrice
          });
        });
      await seedUnit('sold',250000);
      await assert.rejects(createPropertyPurchaseInquiry(selected,store));
      await seedUnit('available',260000);
      await assert.rejects(createPropertyPurchaseInquiry(selected,store));
      await seedUnit('available',250000);
      if (dealMode === 'buy_assignment') {
        // No explicit assignment offer on the legacy project yet.
        await assert.rejects(createPropertyPurchaseInquiry(selected,store));
        const publish = (channel:string,completed=false,stage='structure') =>
          env.withSecurityRulesDisabled(async ctx => {
            const admin = ctx.firestore();
            await updateDoc(doc(admin,'properties','prop_d'),{
              dealModes:['buy_new','buy_assignment'],newDevelopmentSpecs:{constructionStage:stage}
            });
            await setDoc(doc(admin,'projectLinks','alias71'),{
              propertyId:'prop_d',guideId:'alias71',completed
            });
            await setDoc(doc(admin,'platformRegistries','projects_phuket'),{
              payload:{projects:{alias71:{saleKinds:{unit71:channel}}}}
            });
          });
        await publish('buy_new');
        await assert.rejects(createPropertyPurchaseInquiry(selected,store));
        await publish('buy_assignment',true);
        await assert.rejects(createPropertyPurchaseInquiry(selected,store));
        await publish('buy_assignment',false,'handover_ready');
        await assert.rejects(createPropertyPurchaseInquiry(selected,store));
        await publish('buy_assignment');
        await assert.rejects(createPropertyPurchaseInquiry(params,store));
        await assert.rejects(createPropertyPurchaseInquiry({...selected,buildingId:'wrong'},store));
        assert.equal((await getDoc(doc(client,'crmLeads','lead_guestA'))).get('dealSize'),0);
      }
      await createPropertyPurchaseInquiry(selected,store);
      // Retrying the same intent after a lost response recovers the committed
      // inquiry/deal pair and must not increment the CRM opportunity twice.
      await createPropertyPurchaseInquiry(selected,store);
      // Retrying the same intent after a lost response recovers the committed
      // inquiry/deal pair and must not increment the CRM opportunity twice.
      await createPropertyPurchaseInquiry(selected,store);
      const leads = await getDocs(query(collection(client,'investmentInquiries'),where('userId','==','guestA')));
      assert.equal(leads.size,1);
      assert.equal((await getDoc(doc(client,'crmLeads','lead_guestA'))).get('dealSize'),250000);
      const id = 'deal_' + leads.docs[0].id;
      const ref = doc(client,'deals',id);
      let record = (await getDoc(ref)).data() as import('../src/types').Deal;
      assert.equal(record.unitId,'unit71');
      assert.equal(record.dealMode,dealMode);
      for (const stage of DEAL_STAGES.slice(1)) {
        record = advanceDeal(record,stage,'ownerA',new Date().toISOString());
        await updateDoc(doc(ownerDb(),'deals',id),{stage,stageHistory:record.stageHistory,updatedAt:serverTimestamp()});
      }
      assert.equal((await getDoc(doc(adminDb(),'deals',id))).get('stage'),'closed');
      await assertFails(updateDoc(doc(ownerDb(),'deals',id),{stage:'paying',updatedAt:serverTimestamp()}));
    });
  }

  it('a buyer opens a deal on an approved project as an enquiry', async () => {
    await seedProject();
    await assertSucceeds(setDoc(doc(guest(), 'deals', 'deal_1'), deal()));
  });

  it('a buyer cannot open a deal for someone else, at a later stage, or with a price already agreed', async () => {
    await seedProject();
    await assertFails(setDoc(doc(guest(), 'deals', 'deal_1'), deal({ userId: 'guestB' })));
    await assertFails(setDoc(doc(guest(), 'deals', 'deal_1'), deal({ stage: 'reserved' })));
    await assertFails(setDoc(doc(guest(), 'deals', 'deal_1'), deal({ agreedPriceUsd: 1000 })));
  });

  it('a deal names the true owner of the project and needs an approved project', async () => {
    await seedProject();
    await assertFails(setDoc(doc(guest(), 'deals', 'deal_1'), deal({ ownerId: 'someoneElse' })));
    await env.clearFirestore();
    await seedProject('pending');
    await assertFails(setDoc(doc(guest(), 'deals', 'deal_1'), deal()));
  });

  it('only the admin or project owner moves a deal; the buyer cannot move their own', async () => {
    await seedProject();
    await assertSucceeds(setDoc(doc(guest(), 'deals', 'deal_1'), deal()));
    const moved = {
      stage: 'viewing',
      stageHistory: [
        { stage: 'inquiry', at: '2027-01-01T00:00:00Z', by: 'guestA' },
        { stage: 'viewing', at: '2027-01-02T00:00:00Z', by: 'adminA' },
      ],
      updatedAt: serverTimestamp(),
    };
    await assertFails(updateDoc(doc(guest(), 'deals', 'deal_1'), moved));
    await assertSucceeds(updateDoc(doc(adminDb(), 'deals', 'deal_1'), moved));
  });

  it('a deal history cannot be shortened and a closed deal cannot be reopened', async () => {
    await seedProject();
    await assertSucceeds(setDoc(doc(guest(), 'deals', 'deal_1'), deal()));
    await assertFails(updateDoc(doc(adminDb(), 'deals', 'deal_1'), { stageHistory: [], updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), 'deals', 'deal_1'), {
      stage: 'lost',
      stageHistory: [
        { stage: 'inquiry', at: '2027-01-01T00:00:00Z', by: 'guestA' },
        { stage: 'lost', at: '2027-01-03T00:00:00Z', by: 'adminA' },
      ],
      updatedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(adminDb(), 'deals', 'deal_1'), { stage: 'viewing', updatedAt: serverTimestamp() }));
  });

  it('a deal is private to its buyer, the project owner and admins', async () => {
    await seedProject();
    await assertSucceeds(setDoc(doc(guest(), 'deals', 'deal_1'), deal()));
    await assertSucceeds(getDocs(query(collection(guest(), 'deals'), where('userId', '==', 'guestA'))));
    await assertFails(getDocs(query(collection(other(), 'deals'), where('userId', '==', 'guestA'))));
    await assertFails(getDocs(collection(other(), 'deals')));
    await assertSucceeds(getDocs(collection(adminDb(), 'deals')));
  });
});

describe('owners-only content and documents', () => {
  const adminDb = () => env.authenticatedContext('adminA', { email: 'pavel@ignatevestate.com', email_verified: true }).firestore();
  const ownerDb = () => env.authenticatedContext('ownerA', { email: 'o@example.com', email_verified: true }).firestore();
  const visitor = () => env.unauthenticatedContext().firestore();

  const post = (id: string, audience: string, over: Record<string, unknown> = {}) => ({
    id, propertyId: 'prop_c', ownerId: 'ownerA', kind: 'report', audience, date: '2027-03-01', title: 'Report',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  const document = (id: string, audience: string, over: Record<string, unknown> = {}) => ({
    id, propertyId: 'prop_c', ownerId: 'ownerA', title: 'Brochure', docType: 'brochure', audience,
    url: 'https://files.example.com/b.pdf', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  const owner = (uid: string, over: Record<string, unknown> = {}) => ({
    uid, propertyId: 'prop_c', since: '2027-03-01', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'properties', 'prop_c'), {
        id: 'prop_c', destinationId: 'phuket', title: 'Tower', ownerId: 'ownerA', approvalStatus: 'approved',
      });
    });
  });

  it('the project owner posts public and owners-only reports', async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u1'), post('u1', 'public')));
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u2'), post('u2', 'owners')));
  });

  it('a post needs a kind and an audience, and only https source links', async () => {
    const bad = post('u1', 'public');
    delete (bad as Record<string, unknown>).audience;
    await assertFails(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u1'), bad));
    await assertFails(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u1'), post('u1', 'public', { kind: 'gossip' })));
    await assertFails(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u1'), post('u1', 'public', { sourceUrl: 'http://x.test' })));
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u1'), post('u1', 'public', { sourceUrl: 'https://t.me/x/1' })));
  });

  it('visitors read public posts only; asking for everything is refused', async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u1'), post('u1', 'public')));
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u2'), post('u2', 'owners')));
    const col = collection(visitor(), 'properties', 'prop_c', 'updates');
    await assertSucceeds(getDocs(query(col, where('audience', '==', 'public'))));
    await assertFails(getDocs(col));
    await assertFails(getDocs(query(col, where('audience', '==', 'owners'))));
  });

  it('a buyer without an owners record cannot read owners-only posts; with one they can', async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'updates', 'u2'), post('u2', 'owners')));
    const q = query(collection(guest(), 'properties', 'prop_c', 'updates'), where('audience', '==', 'owners'));
    await assertFails(getDocs(q));
    await assertSucceeds(setDoc(doc(adminDb(), 'properties', 'prop_c', 'owners', 'guestA'), owner('guestA', { dealId: 'deal_1' })));
    await assertSucceeds(getDocs(q));
    await assertSucceeds(getDocs(collection(guest(), 'properties', 'prop_c', 'updates')));
    await assertFails(getDocs(collection(other(), 'properties', 'prop_c', 'updates')));
  });

  it('nobody can make themselves an owner of a project', async () => {
    await assertFails(setDoc(doc(guest(), 'properties', 'prop_c', 'owners', 'guestA'), owner('guestA')));
    await assertFails(setDoc(doc(adminDb(), 'properties', 'prop_c', 'owners', 'guestA'), owner('someoneElse')));
  });

  it('a buyer reads only their own owners record and not the list', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'properties', 'prop_c', 'owners', 'guestA'), owner('guestA')));
    await assertSucceeds(getDoc(doc(guest(), 'properties', 'prop_c', 'owners', 'guestA')));
    await assertFails(getDoc(doc(other(), 'properties', 'prop_c', 'owners', 'guestA')));
    await assertFails(getDocs(collection(guest(), 'properties', 'prop_c', 'owners')));
    await assertSucceeds(getDocs(collection(adminDb(), 'properties', 'prop_c', 'owners')));
  });

  it('documents follow the same audience rule and must be https links', async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'documents', 'd1'), document('d1', 'public')));
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'documents', 'd2'), document('d2', 'owners')));
    await assertFails(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'documents', 'd3'), document('d3', 'public', { url: 'http://x.test/a.pdf' })));
    await assertFails(setDoc(doc(guest(), 'properties', 'prop_c', 'documents', 'd4'), document('d4', 'public', { ownerId: 'guestA' })));
    const col = collection(visitor(), 'properties', 'prop_c', 'documents');
    await assertSucceeds(getDocs(query(col, where('audience', '==', 'public'))));
    await assertFails(getDocs(col));
  });

  it('a technical passport is tied to one unit and stays owners-only for owners to read', async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'documents', 'tp1'), document('tp1', 'owners', { docType: 'tech_passport', unitId: 'u_a101' })));
    await assertFails(setDoc(doc(ownerDb(), 'properties', 'prop_c', 'documents', 'tp2'), document('tp2', 'owners', { docType: 'tech_passport', unitId: 'bad id!' })));
    await assertFails(setDoc(doc(guest(), 'properties', 'prop_c', 'documents', 'tp3'), document('tp3', 'owners', { docType: 'tech_passport', unitId: 'u_a101', ownerId: 'guestA' })));
  });
});

describe('availability import: sources, journal and the sync stamp', () => {
  const adminDb = () => env.authenticatedContext('adminA', { email: 'pavel@ignatevestate.com', email_verified: true }).firestore();
  const ownerDb = () => env.authenticatedContext('ownerA', { email: 'o@example.com', email_verified: true }).firestore();
  const visitor = () => env.unauthenticatedContext().firestore();

  const source = (over: Record<string, unknown> = {}) => ({
    id: 'main', propertyId: 'prop_i', ownerId: 'ownerA', mapping: { code: 0, status: 2 }, priceToUsd: 1,
    url: 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  const journal = (id: string, by: string, over: Record<string, unknown> = {}) => ({
    id, propertyId: 'prop_i', ownerId: 'ownerA', appliedBy: by, sourceLabel: 'sheet', counts: { new: 0, status: 1 }, lines: ['A1: available -> sold'],
    appliedAt: serverTimestamp(), ...over,
  });
  const unit = (over: Record<string, unknown> = {}) => ({
    id: 'u_A1', propertyId: 'prop_i', ownerId: 'ownerA', unitCode: 'A1', status: 'available', offers: [],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'properties', 'prop_i'), {
        id: 'prop_i', destinationId: 'phuket', title: 'Tower', ownerId: 'ownerA', approvalStatus: 'approved',
      });
    });
  });

  it('only the project operator keeps an import source, and only for Google links', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'properties', 'prop_i', 'importSources', 'main'), source()));
    await assertFails(setDoc(doc(guest(), 'properties', 'prop_i', 'importSources', 'main'), source()));
    await assertFails(setDoc(doc(adminDb(), 'properties', 'prop_i', 'importSources', 'main'), source({ url: 'https://evil.example.com/x' })));
    await assertFails(setDoc(doc(adminDb(), 'properties', 'prop_i', 'importSources', 'main'), source({ url: 'http://docs.google.com/x' })));
    await assertFails(setDoc(doc(adminDb(), 'properties', 'prop_i', 'importSources', 'main'), source({ priceToUsd: 0 })));
    await assertFails(getDoc(doc(visitor(), 'properties', 'prop_i', 'importSources', 'main')));
    await assertSucceeds(getDoc(doc(ownerDb(), 'properties', 'prop_i', 'importSources', 'main')));
  });

  it('the import journal is append-only and private to the operator', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'properties', 'prop_i', 'imports', 'imp_1'), journal('imp_1', 'adminA')));
    await assertFails(setDoc(doc(adminDb(), 'properties', 'prop_i', 'imports', 'imp_2'), journal('imp_2', 'someoneElse')));
    await assertFails(setDoc(doc(guest(), 'properties', 'prop_i', 'imports', 'imp_3'), journal('imp_3', 'guestA')));
    await assertFails(updateDoc(doc(adminDb(), 'properties', 'prop_i', 'imports', 'imp_1'), { sourceLabel: 'edited' }));
    await assertFails(deleteDoc(doc(adminDb(), 'properties', 'prop_i', 'imports', 'imp_1')));
    await assertFails(getDocs(collection(guest(), 'properties', 'prop_i', 'imports')));
    await assertSucceeds(getDocs(collection(adminDb(), 'properties', 'prop_i', 'imports')));
  });

  it('a unit carries a ten-character sync date that only the operator can set', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'properties', 'prop_i', 'units', 'u_A1'), unit({ syncedAt: '2027-03-09' })));
    await assertFails(setDoc(doc(adminDb(), 'properties', 'prop_i', 'units', 'u_A2'), unit({ id: 'u_A2', unitCode: 'A2', syncedAt: 'yesterday!!!' })));
    await assertSucceeds(updateDoc(doc(adminDb(), 'properties', 'prop_i', 'units', 'u_A1'), { status: 'sold', syncedAt: '2027-03-10', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(guest(), 'properties', 'prop_i', 'units', 'u_A1'), { syncedAt: '2027-03-11', updatedAt: serverTimestamp() }));
  });
});

describe('deal room entries', () => {
  const adminDb = () => env.authenticatedContext('adminA', { email: 'pavel@ignatevestate.com', email_verified: true }).firestore();
  const ownerDb = () => env.authenticatedContext('ownerA', { email: 'o@example.com', email_verified: true }).firestore();

  // A key set to undefined means "leave the field out"; the Firestore client refuses undefined values.
  const entry = (id: string, over: Record<string, unknown> = {}) =>
    Object.fromEntries(Object.entries({
      id, dealId: 'deal_r', userId: 'guestA', ownerId: 'ownerA', projectId: 'prop_r', kind: 'payment', title: 'Deposit', date: '2027-03-01',
      amountUsd: 5000, status: 'due', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
    }).filter(([, v]) => v !== undefined));

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'properties', 'prop_r'), { id: 'prop_r', destinationId: 'phuket', title: 'Tower', ownerId: 'ownerA', approvalStatus: 'approved' });
      await setDoc(doc(db, 'deals', 'deal_r'), { id: 'deal_r', userId: 'guestA', ownerId: 'ownerA', projectId: 'prop_r', stage: 'contract' });
    });
  });

  it('only an admin or the project owner writes entries, and they copy the deal buyer', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e1'), entry('e1')));
    await assertSucceeds(setDoc(doc(ownerDb(), 'deals', 'deal_r', 'entries', 'e2'), entry('e2')));
    await assertFails(setDoc(doc(guest(), 'deals', 'deal_r', 'entries', 'e3'), entry('e3')));
    await assertFails(setDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e4'), entry('e4', { userId: 'someoneElse' })));
    await assertFails(setDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e5'), entry('e5', { projectId: 'other' })));
  });

  it('entry shapes are enforced: payments need an amount, documents need an https link, statuses fit the kind', async () => {
    const put = (id: string, over: Record<string, unknown>) => setDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', id), entry(id, over));
    await assertFails(put('x1', { amountUsd: undefined }));
    await assertFails(put('x2', { amountUsd: 0 }));
    await assertFails(put('x3', { kind: 'note', amountUsd: 5 }));
    await assertFails(put('x4', { status: 'open' }));
    await assertFails(put('x5', { kind: 'document', amountUsd: undefined, status: undefined }));
    await assertFails(put('x6', { kind: 'document', amountUsd: undefined, status: undefined, url: 'http://x.test/a.pdf' }));
    await assertSucceeds(put('x7', { kind: 'document', amountUsd: undefined, status: undefined, url: 'https://files.example.com/a.pdf' }));
    await assertSucceeds(put('x8', { kind: 'handover', amountUsd: undefined, status: 'open' }));
    await assertFails(put('x9', { kind: 'meeting', amountUsd: undefined, status: 'done' }));
    await assertFails(put('xa', { date: '2027-3-1' }));
  });

  it('a buyer reads only their own entries and must filter by their id; strangers read none', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e1'), entry('e1')));
    const col = (db: ReturnType<typeof guest>) => collection(db, 'deals', 'deal_r', 'entries');
    await assertSucceeds(getDocs(query(col(guest()), where('userId', '==', 'guestA'))));
    await assertFails(getDocs(col(guest())));
    await assertFails(getDocs(query(col(other()), where('userId', '==', 'guestA'))));
    await assertSucceeds(getDoc(doc(guest(), 'deals', 'deal_r', 'entries', 'e1')));
    await assertFails(getDoc(doc(other(), 'deals', 'deal_r', 'entries', 'e1')));
    await assertSucceeds(getDocs(col(adminDb())));
  });

  it('only admin can confirm here, and even admin cannot delete a confirmed payment', async () => {
    await assertSucceeds(setDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e1'), entry('e1')));
    await assertFails(updateDoc(doc(guest(), 'deals', 'deal_r', 'entries', 'e1'), { status: 'paid', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(guest(), 'deals', 'deal_r', 'entries', 'e1')));
    await assertSucceeds(updateDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e1'), { status: 'paid', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e1'), { userId: 'guestB', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e1'), { kind: 'note', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(adminDb(), 'deals', 'deal_r', 'entries', 'e1')));
    const due = doc(adminDb(), 'deals', 'deal_r', 'entries', 'unpaid');
    await assertSucceeds(setDoc(due, entry('unpaid')));
    await assertSucceeds(deleteDoc(due));
  });
});

describe('offline settlement authority', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'admins', 'guestB'), { uid: 'guestB' });
      await setDoc(doc(db, 'serviceProviders', 'provider_1'), { id: 'provider_1', ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved', priceAmount: 100 });
    });
  });

  for (const enforced of [undefined, false, true]) {
    for (const paymentMethod of ['bank_wire', 'manager_invoice']) {
      it(`${paymentMethod}: only unpaid from clients, ledger=${enforced}`, async () => {
        if (enforced !== undefined) await setLedger(enforced);
        const admin = other();
        const db = guest();
        const mine = doc(db, 'invoices', 'inv_1');
        const managed = doc(admin, 'invoices', 'inv_1');
        const draft = { ...invoice('unpaid'), referenceId: 'bk_inv', paymentMethod, paymentReference: 'session_1', currencyCode: 'USD' };
        await assertFails(setDoc(mine, { ...draft, status: 'escrow' }));
        await assertFails(setDoc(managed, { ...draft, userId: 'guestB', status: 'paid' }));
        await assertFails(setDoc(mine, { ...draft, settledVia: paymentMethod }));
        await assertFails(setDoc(mine, { ...draft, providerPayout: 1000 }));
        await assertSucceeds(setDoc(doc(db, 'bookings', 'bk_inv'), { ...booking('pending', 'bk_inv'), paymentMethod, paymentReference: 'session_1' }));
        await assertSucceeds(setDoc(mine, draft));
        await assertSucceeds(getDoc(managed));
        for (const status of ['paid', 'refunded', 'escrow']) {
          await assertFails(updateDoc(managed, { status, updatedAt: serverTimestamp() }));
        }
        await assertFails(updateDoc(mine, { status: 'escrow', paymentMethod: 'card', updatedAt: serverTimestamp() }));
        await assertFails(updateDoc(managed, { paymentMethod: 'card', updatedAt: serverTimestamp() }));
        await assertFails(deleteDoc(managed));
        const reservation = doc(db, 'bookings', 'bk_1');
        await assertFails(setDoc(reservation, { ...booking('escrow'), paymentMethod }));
        await assertSucceeds(setDoc(reservation, { ...booking('pending'), paymentMethod }));
        await assertFails(updateDoc(doc(admin, 'bookings', 'bk_1'), { status: 'completed', updatedAt: serverTimestamp() }));
      });
    }
  }

  it('without a ledger flag, server-managed service and booking completion still require server authority', async () => {
    const db = guest();
    const admin = other();
    const owner = env.authenticatedContext('owner_1', { email: 'owner@example.com', email_verified: true }).firestore();
    const methods = [
      { paymentMethod: 'bank_wire' },
      { paymentMethod: 'manager_invoice' },
      { paymentMethod: 'card', paymentReference: 'chk_example1' },
    ];
    for (const [index, payment] of methods.entries()) {
      const id = 'order_' + index;
      const ticket = {
        id, userId: 'guestA', providerId: 'provider_1', providerOwnerId: 'owner_1',
        providerName: 'Care', destinationId: 'phuket', category: 'cleaning', clientName: 'Guest',
        status: 'pending', dateScheduled: '2027-01-01', price: 100, quantity: 1,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...payment,
      };
      await assertSucceeds(setDoc(doc(db, 'serviceTickets', id), ticket));
      await assertSucceeds(setDoc(doc(db, 'bookings', id), { ...booking('pending', id), ...payment }));
      for (const actor of [db, admin, owner]) {
        const completion = { status: 'completed', updatedAt: serverTimestamp() };
        await assertFails(updateDoc(doc(actor, 'serviceTickets', id), completion));
        await assertFails(updateDoc(doc(actor, 'bookings', id), completion));
      }
      await assertFails(deleteDoc(doc(admin, 'serviceTickets', id)));
      await assertFails(deleteDoc(doc(admin, 'bookings', id)));
    }
  });

  it('checkout references cannot enter legacy escrow before ledger bootstrap', async () => {
    const ref = doc(guest(), 'invoices', 'inv_1');
    const session = { ...invoice('unpaid'), paymentReference: 'chk_test123', paymentMethod: 'card' };
    await assertFails(setDoc(ref, { ...session, status: 'escrow' }));
    await assertSucceeds(setDoc(doc(guest(), 'bookings', 'bk_1'), { ...booking('pending'), paymentReference: 'chk_test123', paymentMethod: 'card' }));
    await assertSucceeds(setDoc(ref, session));
    await assertFails(updateDoc(ref, { status: 'escrow', paymentReference: 'other', updatedAt: serverTimestamp() }));
  });

  it('server confirmation and private ledger records remain immutable even without a bootstrap flag', async () => {
    const admin = other();
    const collections = ['auditLog', 'paymentSessions', 'payouts', 'offlineRefunds', 'offlineDisbursements'];
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'invoices', 'inv_1'), { ...invoice('escrow'), settledVia: 'bank_wire' });
      for (const path of collections) await setDoc(doc(db, path, 'inv_1'), { state: 'queued' });
    });
    const managed = doc(admin, 'invoices', 'inv_1');
    await assertFails(updateDoc(doc(guest(), 'invoices', 'inv_1'), { status: 'paid', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(managed, { status: 'paid', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(managed));
    for (const path of collections) {
      const record = doc(admin, path, 'inv_1');
      await assertFails(getDoc(record));
      await assertFails(setDoc(doc(admin, path, 'inv_2'), { state: 'queued' }));
      await assertFails(updateDoc(record, { state: 'paid' }));
      await assertFails(deleteDoc(record));
    }
  });

  it('strict ledger prevents browser-admin overwrite, invoice payment and service fulfilment', async () => {
    await setLedger(true);
    const admin = other();
    const db = guest();
    await assertFails(setDoc(doc(admin, 'appMeta', 'ledger'), { seeded: true, seededAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(db, 'bookings', 'bk_1'), booking('pending')));
    await assertSucceeds(setDoc(doc(db, 'invoices', 'inv_1'), invoice('unpaid')));
    await assertFails(updateDoc(doc(admin, 'invoices', 'inv_1'), { status: 'paid', updatedAt: serverTimestamp() }));
    const ticket = {
      id: 'ticket_1', userId: 'guestA', providerId: 'provider_1', providerOwnerId: 'owner_1',
      providerName: 'Care', destinationId: 'phuket', category: 'cleaning', clientName: 'Guest',
      status: 'pending', dateScheduled: '2027-01-01', price: 100, quantity: 60,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'serviceTickets', ticket.id);
    for (const quantity of [0, 1.5, 61]) await assertFails(setDoc(ref, { ...ticket, quantity }));
    for (const key of ['acceptedInvoiceId', 'acceptedBy', 'acceptedAt', 'fulfilledBy', 'fulfilledAt']) {
      await assertFails(setDoc(ref, { ...ticket, [key]: 'fake' }));
    }
    await assertSucceeds(setDoc(ref, ticket));
    const managed = doc(admin, 'serviceTickets', ticket.id);
    await assertFails(updateDoc(managed, { status: 'completed', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { status: 'completed', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(managed));
    await setLedger(false);
    await assertSucceeds(updateDoc(managed, { status: 'assigned', updatedAt: serverTimestamp() }));
  });
});

it('disabled administrators lose privileged reads, enabled and legacy administrators retain them', async () => {
  await env.withSecurityRulesDisabled(async ctx=>{
    const db = ctx.firestore();
    await setDoc(doc(db,'admins','guestA'),{active:false});
    await setDoc(doc(db,'admins','guestB'),{active:true});
  });
  await assertFails(getDocs(collection(guest(),'admins')));
  const enabled = env.authenticatedContext('guestB',{email_verified:true,email:'b@example.com'}).firestore();
  await assertSucceeds(getDocs(collection(enabled,'admins')));
  await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'admins','guestA'),{uid:'guestA'}));
  await assertSucceeds(getDocs(collection(guest(),'admins')));
});

describe('payment recipient policies', () => {
  for (const source of ['serviceProviders','catalogOfferings']) {
    it(source + ': only admins with an immutable log can change new checkout routes', async () => {
      await env.withSecurityRulesDisabled(async ctx => {
        await setDoc(doc(ctx.firestore(),'admins','guestB'),{uid:'guestB'});
        await setDoc(doc(ctx.firestore(),source,'listing'),{id:'listing',ownerId:'owner_1',destinationId:'phuket',approvalStatus:'approved',priceAmount:100,...(source==='catalogOfferings'?{verticalId:'svc'}:{})});
        await setDoc(doc(ctx.firestore(),'catalogVerticals','svc'),{group:'services',isActive:true});
      });
      const client = guest(), admin = other();
      const path = 'paymentPolicies/' + source;
      const change = (db: typeof admin, by:string, previous:string, recipient:string, revision:string) => {
        const batch = writeBatch(db);
        batch.set(doc(db,path),{recipient,revision,updatedAt:serverTimestamp()});
        batch.set(doc(db,path+'/changes/'+revision),{previous,recipient,by,updatedAt:serverTimestamp()});
        return batch.commit();
      };
      const buy = (id:string) => setDoc(doc(client,'serviceTickets',id),{
        id,userId:'guestA',providerId:'listing',providerOwnerId:'owner_1',providerName:'Listing',
        destinationId:'phuket',category:'cleaning',clientName:'Buyer',status:'pending',
        dateScheduled:'2028-01-01',price:100,quantity:1,paymentMethod:'bank_wire',
        createdAt:serverTimestamp(),updatedAt:serverTimestamp()
      });
      await assertSucceeds(buy('first'));
      await assertFails(change(client,'guestA','both','supplier','one'));
      await assertFails(setDoc(doc(admin,path),{recipient:'supplier',revision:'one',updatedAt:serverTimestamp()}));
      await assertSucceeds(change(admin,'guestB','both','supplier','one'));
      await assertFails(buy('second'));
      await assertSucceeds(getDoc(doc(client,'serviceTickets','first')));
      await assertFails(getDoc(doc(client,path+'/changes/one')));
      await assertFails(deleteDoc(doc(admin,path+'/changes/one')));
      await assertFails(change(admin,'guestB','both','platform','two'));
      await assertSucceeds(change(admin,'guestB','supplier','platform','two'));
      await assertSucceeds(buy('third'));
      await env.withSecurityRulesDisabled(async ctx => {
        await updateDoc(doc(ctx.firestore(),source,'listing'),{approvalStatus:'approved',verticalId:'svc'});
        await setDoc(doc(ctx.firestore(),'catalogVerticals','svc'),{group:'services'});
      });
      const item = path + '/items/listing';
      const specify = (store: typeof admin, by:string, previous:string, recipient:string, revision:string, ownerId='owner_1') => {
        const batch = writeBatch(store);
        batch.set(doc(store,item),{ownerId,recipient,revision,updatedAt:serverTimestamp()});
        batch.set(doc(store,item+'/changes/'+revision),{previous,recipient,ownerId,by,updatedAt:serverTimestamp()});
        return batch.commit();
      };
      await assertFails(specify(client,'guestA','inherit','supplier','abc'));
      await assertFails(specify(admin,'guestB','inherit','supplier','abc','wrong'));
      await assertSucceeds(specify(admin,'guestB','inherit','supplier','abc'));
      await assertFails(buy('fourth'));
      await assertFails(getDoc(doc(client,item+'/changes/abc')));
      await assertFails(specify(admin,'guestB','inherit','both','def'));
      await assertSucceeds(specify(admin,'guestB','supplier','inherit','def'));
      await assertSucceeds(buy('fifth'));
      await assertSucceeds(change(admin,'guestB','platform','supplier','three'));
      await assertSucceeds(specify(admin,'guestB','inherit','platform','ghi'));
      await assertSucceeds(buy('sixth'));
    });
  }
});

describe('rental recipient and protected inventory', () => {
  for (const source of ['properties','stays','charters','mobility']) {
    it(source + ': platform default, supplier restriction and listing override', async () => {
      const collectionName = source === 'mobility' ? 'catalogOfferings' : source;
      const id = 'rent_item';
      await env.withSecurityRulesDisabled(async ctx => {
        const store = ctx.firestore();
        await setDoc(doc(store,'admins','guestB'),{active:true});
        await setDoc(doc(store,'catalogVerticals','transport'),{group:'mobility',isActive:true});
        await setDoc(doc(store,collectionName,id),{
          id,ownerId:'owner_1',destinationId:'phuket',approvalStatus:'approved',verticalId:'transport',dealModes:['rent_long']
        });
        await setDoc(doc(store,'bookings','direct_x'),{...booking('pending','direct_x'),directOrderId:'direct_x'});
        await setDoc(doc(store,'inventoryLocks','rent_item__2027-01-01'),{direct:true,bookingId:'direct_x'});
      });
      const buyer = guest(), admin = other();
      const buy = (key:string) => setDoc(doc(buyer,'bookings',key),{...booking('pending',key),stayId:id});
      await assertSucceeds(buy('initial'));
      const path = 'paymentPolicies/'+source;
      const write = (store:typeof admin, by:string, individual:boolean) => {
        const policy = individual ? path+'/items/'+id : path;
        const fields = {recipient:individual?'platform':'supplier',updatedAt:serverTimestamp(),
          ...(individual ? {ownerId:'owner_1'} : {})};
        const batch = writeBatch(store);
        batch.set(doc(store,policy),{...fields,revision:'first'});
        batch.set(doc(store,policy+'/changes/first'),{...fields,by,previous:individual?'inherit':'platform'});
        return batch.commit();
      };
      await assertFails(write(buyer,'guestA',false));
      await assertSucceeds(write(admin,'guestB',false));
      await assertFails(buy('denied'));
      await assertFails(write(buyer,'guestA',true));
      await assertSucceeds(write(admin,'guestB',true));
      await assertSucceeds(buy('restored'));
      await assertFails(deleteDoc(doc(admin,'bookings','direct_x')));
      await assertFails(deleteDoc(doc(admin,'inventoryLocks','rent_item__2027-01-01')));
    });
  }
});

it('ledger and checkout reservations cannot be cancelled without server settlement',async()=>{
  const ref=doc(guest(),'bookings','bk_1');
  await setLedger(false);
  await assertSucceeds(setDoc(ref,{...booking('pending'),paymentMethod:'manager_invoice'}));
  const cancel={status:'cancelled',updatedAt:serverTimestamp()};
  await assertFails(updateDoc(ref,cancel));
  const plain=doc(guest(),'bookings','bk_2');
  await assertSucceeds(setDoc(plain,booking('pending','bk_2')));
  await setLedger(true);
  await assertFails(updateDoc(plain,cancel));
});

describe('private service source directory',()=>{
  it('allows admins to import and load sources, while guests and normal users cannot read or write contacts', async()=>{
    await env.withSecurityRulesDisabled(async ctx=>{
      await setDoc(doc(ctx.firestore(),'admins','directoryAdmin'),{active:true});
    });
    const admin=env.authenticatedContext('directoryAdmin',{email_verified:true}).firestore();
    const path='privateServiceSources';
    const row={id:'hkt_ref_airport',source:'https://example.org/airport',name:'Service',contact:'help@example.org',reviewedOn:'2026-12-13'};
    await assertSucceeds(setDoc(doc(admin,path,row.id),row));
    await assertSucceeds(getDocs(collection(admin,path)));
    await assertFails(setDoc(doc(admin,path,row.id),{...row,ownerId:'other'}));
    await assertFails(setDoc(doc(admin,path,row.id),{...row,source:'http://example.org'}));
    for (const client of [env.unauthenticatedContext().firestore(),guest()]) {
      await assertFails(getDocs(collection(client,path)));
      await assertFails(getDoc(doc(client,path,row.id)));
      await assertFails(setDoc(doc(client,path,row.id),row));
    }
  });
});

describe('Phuket editorial access',()=>{
 it('keeps drafts private, publishes, then removes the article body',async()=>{
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'admins','editor'),{active:true}))
 const db=env.authenticatedContext('editor',{email_verified:true,email:'test@example.com'}).firestore()
 const draft='guideBooks/phuket/drafts/article',live='guideBooks/phuket/published/article'
 const data={hidden:false,content:{title:'Topic',body:'Instructions'},updated:serverTimestamp(),published:serverTimestamp()}
 await assertFails(setDoc(doc(guest(),live),data))
 await assertSucceeds(setDoc(doc(db,draft),data))
 await assertFails(getDoc(doc(guest(),draft)))
 await assertSucceeds(setDoc(doc(db,live),data))
 const reader=doc(env.unauthenticatedContext().firestore(),live)
 assert.equal((await getDoc(reader)).data()?.content.title,'Topic')
 await assertSucceeds(updateDoc(doc(db,live),{hidden:true,content:null,updated:serverTimestamp()}))
 assert.equal((await getDoc(reader)).data()?.content,null)
 })
 it('isolates subscriptions',async()=>{
 const path='guideReaders/guestA/destinations/phuket'
 await assertSucceeds(setDoc(doc(guest(),path),{following:['Школы'],updated:serverTimestamp()}))
 await assertFails(getDoc(doc(other(),path)))
 await assertFails(deleteDoc(doc(other(),path)))
 await assertSucceeds(deleteDoc(doc(guest(),path)))
 })
})

describe('staff-only commercial terms',()=>{
 const staff=()=>env.authenticatedContext('adminA',{email:'admin@example.com',email_verified:true}).firestore()
 const terms={supplier:'Test supplier',markupPercent:25}
 it('only staff read or write transfer terms, and nothing else lives there',async()=>{
  const path=['commercialTerms','transfers_phuket'] as const
  await assertFails(setDoc(doc(guest(),...path),{terms,updatedAt:serverTimestamp()}))
  await assertFails(setDoc(doc(staff(),...path),{terms,updatedAt:serverTimestamp(),note:'x'}))
  await assertFails(setDoc(doc(staff(),...path),{terms,updatedAt:new Date('2030-01-01')}))
  await assertFails(setDoc(doc(staff(),'commercialTerms','other'),{terms,updatedAt:serverTimestamp()}))
  await assertSucceeds(setDoc(doc(staff(),...path),{terms,updatedAt:serverTimestamp()}))
  await assertSucceeds(getDoc(doc(staff(),...path)))
  await assertFails(getDoc(doc(guest(),...path)))
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),...path)))
  await assertFails(getDocs(collection(staff(),'commercialTerms')))
  await assertFails(deleteDoc(doc(staff(),...path)))
 })
 it('rejects a second operator saving terms based on an outdated version',async()=>{
  const db=staff() as unknown as Firestore
  const document=doc(db,'commercialTerms','layantara')
  const reviewed=await getDoc(document)
  const terms={supplier:'Test resort',source:'Test contract',verifiedAt:'2030-01-01',markupPercent:20,ratePeriods:null}
  await saveCommercialTerms(db,reviewed,terms)
  await assert.rejects(saveCommercialTerms(db,reviewed,{...terms,markupPercent:30}),/stale-terms/)
  assert.equal((await getDoc(document)).get('terms.markupPercent'),20)
  const refreshed=await getDoc(document)
  await saveCommercialTerms(db,refreshed,{...terms,markupPercent:30})
  assert.equal((await getDoc(document)).get('terms.markupPercent'),30)
 })
 it('Layantara markup and rate windows follow the same staff-only rule',async()=>{
  const path=['commercialTerms','layantara'] as const
  const layantara={supplier:'Test resort',source:'Test contract',verifiedAt:'2030-01-01',markupPercent:20,ratePeriods:null}
  await assertFails(setDoc(doc(guest(),...path),{terms:layantara,updatedAt:serverTimestamp()}))
  await assertFails(setDoc(doc(staff(),...path),{terms:layantara,updatedAt:new Date('2030-01-01')}))
  await assertSucceeds(setDoc(doc(staff(),...path),{terms:layantara,updatedAt:serverTimestamp()}))
  await assertSucceeds(getDoc(doc(staff(),...path)))
  await assertFails(getDoc(doc(guest(),...path)))
  await assertFails(deleteDoc(doc(staff(),...path)))
 })
})

describe('financial counterparty forgery is impossible from the browser', () => {
  const buyer = () => guest();
  const ownerStore = async () => env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'stays', 'stay_1'), { id: 'stay_1', pricePerMonth: 1000, ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved' });
    await setDoc(doc(db, 'charters', 'charter_1'), { id: 'charter_1', pricePerDay: 100, pricePerWeek: 500, ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved' });
    await setDoc(doc(db, 'catalogOfferings', 'off_1'), { id: 'off_1', priceAmount: 100, ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved', verticalId: 'svc' });
    await setDoc(doc(db, 'catalogVerticals', 'svc'), { group: 'services', isActive: true });
    await setDoc(doc(db, 'properties', 'prop_1'), { id: 'prop_1', pricePerMonth: 1000, ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved' });
    await setDoc(doc(db, 'serviceProviders', 'provider_1'), { id: 'provider_1', ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved', priceAmount: 100 });
  });

  it('rejects a forged owner or destination on every booking source', async () => {
    await ownerStore();
    for (const [stayId, id] of [['stay_1', 'bk_forge_stay'], ['charter_1', 'chbk_forge_charter'], ['prop_1', 'prbk_forge_prop'], ['off_1', 'expbk_forge_off']] as const) {
      await assertFails(setDoc(doc(buyer(), 'bookings', id), { ...booking('pending', id), stayId, stayOwnerId: 'attacker' }));
      await assertFails(setDoc(doc(buyer(), 'bookings', id), { ...booking('pending', id), stayId, destinationId: 'balmora' }));
    }
  });

  it('rejects a forged provider owner or destination on a service ticket', async () => {
    await ownerStore();
    const ticket = { id: 'tix_forge', userId: 'guestA', providerId: 'provider_1', providerOwnerId: 'attacker', providerName: 'Care', destinationId: 'phuket', category: 'cleaning', clientName: 'Guest', status: 'pending', dateScheduled: '2027-01-01', price: 100, quantity: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertFails(setDoc(doc(buyer(), 'serviceTickets', 'tix_forge'), ticket));
    await assertFails(setDoc(doc(buyer(), 'serviceTickets', 'tix_forge'), { ...ticket, providerOwnerId: 'owner_1', destinationId: 'balmora' }));
  });

  it('rejects an orphan invoice, forged payee, forged amount or forged payment reference', async () => {
    await ownerStore();
    await assertFails(setDoc(doc(buyer(), 'invoices', 'inv_1'), invoice('unpaid')));
    await assertSucceeds(setDoc(doc(buyer(), 'bookings', 'bk_1'), booking('pending')));
    await assertSucceeds(setDoc(doc(buyer(), 'invoices', 'inv_1'), invoice('unpaid')));
    for (const forged of [
      { payeeId: 'attacker' }, { destinationId: 'balmora' }, { amount: 1, platformCommission: 0, providerPayout: 1 },
      { paymentReference: 'chk_other' }, { userId: 'guestB' }, { referenceId: 'bk_unknown' },
    ]) {
      await assertFails(setDoc(doc(buyer(), 'invoices', 'inv_forged_' + Math.random().toString(36).slice(2)), { ...invoice('unpaid'), id: 'inv_forged_x', ...forged }));
    }
  });

  it('accepts an atomic pending booking plus unpaid invoice in one batch', async () => {
    await ownerStore();
    const db = buyer();
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', 'bk_atomic'), booking('pending', 'bk_atomic'));
    batch.set(doc(db, 'invoices', 'inv_atomic'), { ...invoice('unpaid', 'inv_atomic'), referenceId: 'bk_atomic' });
    await assertSucceeds(batch.commit());
  });

  it('rejects forged ticket-paired invoices', async () => {
    await ownerStore();
    const db = buyer();
    const ticket = { id: 'tix_1', userId: 'guestA', providerId: 'provider_1', providerOwnerId: 'owner_1', providerName: 'Care', destinationId: 'phuket', category: 'cleaning', clientName: 'Guest', status: 'pending', dateScheduled: '2027-01-01', price: 100, quantity: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db, 'serviceTickets', 'tix_1'), ticket));
    const svcInvoice = { ...invoice('unpaid', 'inv_svc'), amount: 100, platformCommission: 15, providerPayout: 85, billingType: 'service', referenceId: 'tix_1' };
    await assertSucceeds(setDoc(doc(db, 'invoices', 'inv_svc'), svcInvoice));
    for (const forged of [{ payeeId: 'attacker' }, { amount: 1, platformCommission: 0.15, providerPayout: 0.85 }, { destinationId: 'balmora' }]) {
      await assertFails(setDoc(doc(db, 'invoices', 'inv_svc_bad'), { ...svcInvoice, id: 'inv_svc_bad', ...forged }));
    }
  });
});
