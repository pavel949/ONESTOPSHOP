import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { setDoc, doc, serverTimestamp } from 'firebase/firestore';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setSupplierAvailability } from '../server/supplierAvailability';
import { createDirectOrder } from '../server/directOrder';

test('supplier date closures, reopening, atomic conflicts and service checkout', async t => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/);
  const app = initializeApp({ projectId: 'demo-onestop' }, 'availability62');
  t.after(() => deleteApp(app));
  const db = getFirestore(app);
  const env = await initializeTestEnvironment({
    projectId: 'demo-onestop', firestore: { rules: readFileSync('firestore.rules','utf8') },
  });
  t.after(() => env.cleanup());
  const client = env.authenticatedContext('buyer', { email_verified:true, email:'buyer@example.com' }).firestore();
  const from = new Date(Date.now() + 86400000).toISOString().slice(0,10);
  const through = new Date(Date.now() + 172800000).toISOString().slice(0,10);
  for (const source of ['serviceProviders','catalogOfferings','charters']) {
    const item = db.collection(source).doc();
    const resourceId = item.id;
    if (source === 'catalogOfferings') await db.doc('catalogVerticals/experience62').set({group:'experiences'});
    const base = {
      id:resourceId, userId:'buyer', destinationId:'phuket', clientName:'Guest', status:'pending',
      paymentMethod:'bank_wire', createdAt:serverTimestamp(), updatedAt:serverTimestamp(),
    };
    const order = () => source === 'serviceProviders'
      ? setDoc(doc(client,'serviceTickets',resourceId), {
          ...base, providerId:resourceId, providerOwnerId:'owner', providerName:'Demo', category:'cleaning',
          dateScheduled:from, price:100, quantity:1,
        })
      : setDoc(doc(client,'bookings',resourceId), {
          ...base, stayId:resourceId, stayTitle:'Demo', stayOwnerId:'owner', clientEmail:'buyer@example.com',
          durationMonths:1, monthlyRate:100, totalAmount:100, checkInDate:from,
        });
    const request = { source, resourceId, from, through, blocked: true };
    const change = (patch = {}) => setSupplierAvailability(db, 'owner', { ...request, ...patch });
    await item.set({ ownerId: 'owner', destinationId: 'phuket', approvalStatus: 'approved', name: 'Demo', title: 'Demo', priceAmount: 100, verticalId:'experience62' });
    assert.equal(await setSupplierAvailability(db,'other',request),403);
    assert.equal(await change({through:'2030-02-30'}),400);
    assert.equal(await change({from:through,through:from}),400);
    assert.equal(await change(),200);
    assert.equal(await change(),200);
    const lock = (date: string) => db.collection('inventoryLocks').doc(resourceId + '__' + date);
    for (const date of [from,through]) assert.equal((await lock(date).get()).data()?.supplierBlock,true);
    if (source === 'serviceProviders') {
      await assert.rejects(createDirectOrder(db,'buyer',{
        source, requestId:resourceId, listingId:resourceId, date:from, quantity:1, amountUsd:100,
      },7),/Service unavailable on this date/);
    }
    await assertFails(order());
    assert.equal(await change({blocked:false}),200);
    await assertSucceeds(order());
    await lock(through).create({bookingId:'existing'});
    assert.equal(await change(),409);
    assert.equal((await lock(from).get()).exists,false);
    assert.equal(await change({blocked:false}),409);
    assert.equal((await lock(through).get()).data()?.bookingId,'existing');
  }
});

test('linked calendars remain server-only if a recipient is changed back to platform', async t=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
  const app = initializeApp({ projectId:'demo-onestop' }, 'linked78');
  t.after(()=>deleteApp(app));
  const db = getFirestore(app);
  const env = await initializeTestEnvironment({
    projectId:'demo-onestop',firestore:{rules:readFileSync('firestore.rules','utf8')},
  });
  t.after(()=>env.cleanup());
  const client = env.authenticatedContext('buyer',{email_verified:true,email:'buyer@example.test'}).firestore();
  const stayId = crypto.randomUUID();
  const ownerId='owner';
  await db.doc('properties/'+stayId).set({ownerId,destinationId:'phuket',approvalStatus:'approved'});
  await db.doc('paymentPolicies/properties/items/'+stayId).set({ownerId,recipient:'both'});
  const create=(unitId?:string)=>{
    const id=crypto.randomUUID();
    return setDoc(doc(client,'bookings',id),{
      id,userId:'buyer',destinationId:'phuket',clientName:'Guest',status:'pending',
      paymentMethod:'bank_wire',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),
      stayId,stayTitle:'Room',stayOwnerId:ownerId,clientEmail:'buyer@example.test',
      durationMonths:1,monthlyRate:100,totalAmount:100,checkInDate:'2030-01-12',
      ...(unitId?{unitId}:{}),
    });
  };
  const link=db.doc('physicalCalendarLinks/'+stayId);
  await assertFails(setDoc(doc(client,'physicalCalendarLinks',stayId),{linked:true}));
  await link.set({linked:true});
  await link.collection('targets').doc('unit_suite').set({group:'shared'});
  await assertFails(create('suite'));
  await assertFails(create());
  await assertSucceeds(create('independent'));
  await link.collection('targets').doc('listing').set({group:'whole'});
  await assertFails(create('independent'));
});
