import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { spawn } from 'node:child_process';
import { build } from 'esbuild';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp as initializeClient, deleteApp as close } from 'firebase/app';
import { getAuth as clientAuth, signInWithEmailAndPassword, connectAuthEmulator } from 'firebase/auth';
import { getFirestore as clientDb, connectFirestoreEmulator, writeBatch, getDocFromServer, doc, setDoc, serverTimestamp } from 'firebase/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST, authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
for (const target of [host, authHost]) assert.match(target ?? '', /^127\.0\.0\.1:\d+$/);
const projectId = 'demo-bookings51';
const app = initializeApp({projectId}, 'bookings51');
const db = getFirestore(app);
const suffix = crypto.randomUUID().slice(0, 8);
const port=process.env.BOOKINGS_TEST_PORT||'3234';
assert.match(port,/^\d{4,5}$/);
const origin = 'http://127.0.0.1:'+port;
const clients = [];
let server, buyer, owner, admin, profile;
const date = '2032-02-01';
const lookup = async path => (await db.doc(path).get()).data();
const locks = async id => (await db.collection('inventoryLocks').where('bookingId', '==', id).get()).size;
const listing = (id, data = {}) => ({
  id: id + suffix, ownerId: owner.uid, title: 'Demo ' + id, destinationId:'phuket',
  approvalStatus:'approved', ...data,
});

before(async () => {
  // Use the application SDK and ledger client. Only inject emulator connections and the local HTTP origin.
  const {outputFiles} = await build({
    stdin: { resolveDir:process.cwd(), contents:`
      export * from './src/services/inventory';
      export {shortStayMatch} from './src/domain/shortStaySearch';
      export {destinationDay} from './src/domain/destinationClock';
      export {createPropertyComplex, moderateListing, updatePropertyComplex} from './src/services/firestoreService';
      export {calculateAirbnbStayQuote} from './src/utils/pricingCalendar';
      export {syncCart,restoreCart} from './src/cartSync';
      export {savedBundleItems} from './src/services/bundleRecovery';
      export {stageBundle} from './src/domain/bundle';
      export {createStayBooking, createCharterBooking, createServiceOrder, completeServiceOrderAndReleaseEscrow,
        releaseBookingEscrow, settleUnpaidInvoice, cancelBookingAndProcessRefund, issueInvoiceRefundOrRelease,
        bookPropertyUnitRental, bookCatalogOffering, confirmPartnerCalendarBooking, ensureUserAccount}
        from './src/services/firestoreService';
      export {bind} from './src/firebase';` },
    define: {'import.meta.env.PROD':'true'}, platform:'node', format:'esm', write:false, bundle:true,
    banner: { js: 'const fetch=(path, init)=>globalThis.fetch(new URL(path, "' + origin + '"),init);' },
    plugins:[{name:'emulators',setup(builder) {
      builder.onResolve({filter:/^firebase\/firestore$/},()=>({path:import.meta.resolve('firebase/firestore'),external:true}));
      builder.onLoad({filter:/\/src\/firebase(Errors)?\.ts$/},()=>({contents:`
        export let db,auth;
        export function bind(store,session){db=store;auth=session}
        export const OperationType={};
        export function handleFirestoreError(e){throw e}
        export function isBootstrappedAdmin(){return false}
      `}));
    }}],
  });
  async function actor(name) {
    const client = initializeClient({projectId, apiKey:'demo-only'},name);
    clients.push(client);
    const email = name+suffix+'@example.test', password = crypto.randomUUID();
    const {uid} = await getAuth(app).createUser({email,password,emailVerified:true});
    const auth = clientAuth(client);
    connectAuthEmulator(auth,'http://'+authHost,{disableWarnings:true});
    const {user} = await signInWithEmailAndPassword(auth,email,password);
    const store = clientDb(client);
    connectFirestoreEmulator(store,'127.0.0.1', Number(host.split(':')[1]));
    const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64') + '#' + name);
    api.bind(store,auth);
    return {uid,user,store,...api};
  }
  [buyer,owner,admin] = await Promise.all(['buyer','owner','admin'].map(actor));
  await db.doc('admins/'+admin.uid).create({active:true});
  server = spawn(process.execPath,['--import','tsx','server.ts'],{stdio:'inherit',env:{
    ...process.env,GEMINI_API_KEY:'', LEDGER_PROJECT_ID:projectId, NODE_ENV:'production', PORT:port,
    PAYMENT_SIGNING_SECRET:crypto.randomUUID(), ALLOW_SIMULATED_PAYMENTS:'false', STRIPE_SECRET_KEY:'', STRIPE_WEBHOOK_SECRET:'',
  }});
  for (let i=0; i<80; i++) {
    if (server.exitCode !== null) throw Error('Local server exited');
    if (await fetch(origin+'/readyz').then(r=>r.ok).catch(()=>false)) break;
    await new Promise(r=>setTimeout(r,300));
  }
  assert.equal((await fetch(origin+'/readyz')).status,200);
  profile = (await buyer.ensureUserAccount(buyer.user,'phuket','Phuket')).profile;
});
after(async () => {
  server?.kill();
  await Promise.all(clients.map(c=>close(c)));
  await deleteApp(app);
});

async function call(actor,path,body,status=200,waitForQuota=true) {
  const res = await fetch(origin+'/api/'+path,{ method:'POST', headers:{
    'Content-Type':'application/json',Authorization:'Bearer '+await actor.user.getIdToken(),
  },body:JSON.stringify(body)});
  const text = await res.text();
  // The full suite uses one loopback IP. Respect the production payment quota
  // once, only for an explicitly rate-limited session that was never created.
  if (waitForQuota && path==='payments/session' && status===200 && res.status===429) {
    const seconds=Number(res.headers.get('Retry-After'));
    assert.ok(Number.isInteger(seconds) && seconds>0 && seconds<=60);
    await new Promise(resolve=>setTimeout(resolve,seconds*1000+100));
    return call(actor,path,body,status,false);
  }
  assert.equal(res.status,status,path+' '+text.slice(0,140));
  return res.ok ? JSON.parse(text) : null;
}
async function reserve(collection, item, amount, writer, existing=false) {
  if(!existing) await db.doc(collection+'/'+item.id).set(item);
  const paymentMethod='manager_invoice';
  const session = await call(buyer,'payments/session',{paymentMethod,amountUsd:amount,...(collection==='properties'?{referenceType:'booking_short_stay'}:{})});
  const {sessionId}=session;
  if(!Number.isInteger(amount))assert.equal((await call(buyer,"payments/confirm",session)).netAmountUsd,amount);
  const params={userId:buyer.uid,profile,paymentMethod,paymentReference:sessionId};
  await writer(params);
  const invoices = await db.collection('invoices').where('paymentReference','==',sessionId).get();
  assert.equal(invoices.size,1);
  const invoice = invoices.docs[0].data();
  assert.equal(invoice.amount,amount);
  assert.equal(invoice.providerPayout + invoice.platformCommission,amount);
  assert.equal(invoice.status,'unpaid');
  assert.equal(invoice.payeeId,owner.uid);
  assert.ok(!invoice.reviewRequired, 'ledger flagged quote');
  const orderPath = (invoice.billingType === 'service' ? 'serviceTickets/' : 'bookings/')+invoice.referenceId;
  const booking = await lookup(orderPath);
  assert.equal(booking.status,'pending');
  assert.equal(booking.paymentReference,sessionId);
  const confirm = async () => {
    await call(admin,'ledger/confirm-transfer',{sessionId, amountUsd:amount,currency:'USD',cashReceipt:'DEMO-'+sessionId});
    const settled = await lookup('invoices/'+invoice.id);
    assert.equal(settled.status,'escrow');
    return settled;
  };
  return {invoice,booking,orderPath,confirm,params};
}
async function charter() {
  const item = listing('boat'+crypto.randomUUID().slice(0,6),{pricePerDay:100,pricePerWeek:630});
  return reserve('charters',item,630,p=>buyer.createCharterBooking({...p,charter:item,startDate:date,durationDays:7}));
}
test('63 monthly stay uses a calendar month, correct commission and an invoice accepted by the ledger',async()=>{
  const stay=listing('stay',{pricePerMonth:800,pricePerNight:50});
  const r=await reserve('stays',stay,800,p=>buyer.createStayBooking({...p,stay,durationMonths:1,checkInDate:date}));
  assert.equal(r.invoice.platformCommission,64);
  assert.equal(await locks(r.booking.id),29);
  await r.confirm();
});
test('standalone nightly checkout locks the quoted nights and recovers the original invoice', async () => {
  const stay = listing('nightly', {pricePerMonth: 800, pricePerNight: 50});
  const writer = p => buyer.createStayBooking({
    ...p, stay, durationMonths: 3, durationUnit: 'days', checkInDate: date,
  });
  const r = await reserve('stays', stay, 150, writer);
  assert.equal(r.booking.durationUnit, 'days');
  assert.equal(r.booking.durationMonths, 3);
  assert.equal(r.booking.monthlyRate, 50);
  assert.equal(r.invoice.verticalKey, 'short_term_rental');
  assert.equal(await locks(r.booking.id), 3);
  const {sessionId} = await call(buyer, 'payments/session', {paymentMethod: 'manager_invoice', amountUsd: 150});
  const retry = await writer({...r.params, paymentReference: sessionId});
  assert.equal(retry.id, r.invoice.id);
  assert.equal(retry.paymentReference, r.params.paymentReference);
  assert.equal((await db.collection('invoices').where('paymentReference', '==', sessionId).get()).size, 0);
  await r.confirm();
});
test('64 + 69 weekly charter, cancellation releases the seven locks and no funds',async()=>{
  const {booking,invoice,orderPath,params}=await charter();
  const item = await lookup('charters/'+booking.stayId);
  const retry = await buyer.createCharterBooking({...params, charter:item, startDate:date, durationDays:7});
  assert.equal(retry.id,invoice.id);
  assert.equal(retry.paymentReference,invoice.paymentReference);
  assert.equal(await locks(booking.id),7);
  await buyer.cancelBookingAndProcessRefund({booking,invoice,actingUid:buyer.uid});
  assert.equal((await lookup(orderPath)).status,'cancelled');
  assert.ok((await lookup('invoices/'+invoice.id)).cancelledAt);
  assert.equal(await locks(booking.id),0);
});
test('65 + 66 + 68 service cannot be paid by client, admin confirms, owner delivers and buyer releases once',async()=>{
  const provider=listing('clean',{name:'Cleaning',category:'cleaning',priceAmount:100});
  const writer=p=>buyer.createServiceOrder({...p,provider,dateScheduled:date});
  const {invoice,booking,orderPath,confirm,params}=await reserve('serviceProviders',provider,100,writer);
  await assert.rejects(writer(params));
  assert.equal((await db.collection('invoices').where('paymentReference','==',invoice.paymentReference).get()).size,1);
  const attempt={invoice,actingUid:buyer.uid,paymentMethod:'manager_invoice',paymentReference:'ignored',receiptNumber:'ignored'};
  await assert.rejects(buyer.settleUnpaidInvoice(attempt),/not confirmed/);
  assert.equal((await lookup('invoices/'+invoice.id)).status,'unpaid');
  const paid=await confirm();
  await buyer.settleUnpaidInvoice(attempt);
  await assert.rejects(buyer.completeServiceOrderAndReleaseEscrow({ticket:booking,invoice:paid,actingUid:buyer.uid}),/complete/);
  for (const action of ['accept','complete']) await call(owner,'ledger/fulfill',{action,invoiceId:invoice.id,ticketId:booking.id});
  const ticket = await lookup(orderPath);
  await buyer.completeServiceOrderAndReleaseEscrow({ticket,invoice:paid,actingUid:buyer.uid});
  assert.equal((await lookup('payouts/'+invoice.id)).amountUsd,88);
  await assert.rejects(buyer.completeServiceOrderAndReleaseEscrow({ticket,invoice:paid,actingUid:buyer.uid}));
});
test('assigned fleet checkout requires the current owner and an open agreement',async()=>{
  const partnerId='partner_'+suffix;
  const account=db.doc('partnerAccounts/'+partnerId);
  await account.set({id:partnerId,status:'approved',track:'experience_operator',userId:owner.uid,destinationId:'phuket'});
  const boat=listing('partnerBoat',{category:'yacht',pricePerDay:100,pricePerWeek:630,partnerId});
  const book=(p,charter)=>buyer.createCharterBooking({...p,charter,startDate:date,durationDays:1});
  const {booking,invoice,confirm,params}=await reserve('charters',boat,100,p=>book(p,boat));
  assert.equal(booking.stayOwnerId,owner.uid);
  const paid=await confirm();
  assert.equal(paid.platformCommission,18);
  assert.equal(paid.providerPayout,82);
  const next={...boat,id:'partnerNext'+suffix};
  await db.doc('charters/'+next.id).set(next);
  await assert.rejects(book(params,{...next,ownerId:admin.uid}),{code:'permission-denied'});
  await account.update({status:'suspended'});
  await assert.rejects(book(params,next),{code:'permission-denied'});
  assert.equal((await db.collection('bookings').where('stayId','==',next.id).get()).size,0);
  assert.deepEqual(await lookup('invoices/'+invoice.id),paid);
  assert.equal(await locks(booking.id),1);
});
test('67 charter releases only after owner completion',async()=>{
  const {invoice,booking,confirm}=await charter();
  const paid=await confirm();
  await assert.rejects(buyer.releaseBookingEscrow(booking,paid,buyer.uid));
  await call(owner,'ledger/complete-stay',{bookingId:booking.id});
  await buyer.releaseBookingEscrow(booking,paid,buyer.uid);
  assert.equal((await lookup('invoices/'+invoice.id)).status,'paid');
  assert.equal((await lookup('payouts/'+invoice.id)).status,'queued');
});
test('70 admin refunds with a unique receipt, client and replay rejected',async()=>{
  const {booking,confirm}=await charter();
  const invoice=await confirm();
  const request={invoice,nextStatus:'refunded',refundReference:'RF-'+invoice.id};
  await assert.rejects(buyer.issueInvoiceRefundOrRelease({...request,actingUid:buyer.uid}));
  const refund=()=>admin.issueInvoiceRefundOrRelease({...request,actingUid:admin.uid,isAdmin:true});
  await refund();
  await assert.rejects(refund());
  assert.equal((await lookup('invoices/'+invoice.id)).status,'refunded');
  assert.equal(await locks(booking.id),0);
});

async function property(capacity,arrival=date,managedByTeam=false) {
  const complex=listing('prop'+capacity,{managedByTeam,minPricePerNight:50, legal:{rentalLicense:'hotel_licensed', reviewedAt:'2026-01-01'},
    unitSummaries:[{unitId:'room1',name:'Room',availableCount:capacity}]});
  await db.doc('properties/'+complex.id+'/unitTypes/room1').set({pricePerNight:50,availableCount:capacity});
  return reserve('properties',complex,150,p=>buyer.bookPropertyUnitRental({...p,complex,unitName:'Room',
    durationCount:3,durationUnit:'days',unitRate:50,checkInDate:arrival}));
}
test('98 licensed property stages one stable lock per night and passes the cashier checks',async()=>{
  const {booking,confirm}=await property(2);
  assert.equal(await locks(booking.id),3);
  assert.equal(booking.unitId,'room1');
  await confirm();
});
test('98 zero inventory cannot stage a booking, invoice or locks',async()=>{
  const invoices = db.collection('invoices').where('payeeId','==',owner.uid);
  const count = (await invoices.get()).size;
  await assert.rejects(property(0),/unavailable|inventory/i);
  assert.equal((await invoices.get()).size,count);
  const stayId='prop0'+suffix;
  assert.equal((await db.collection('bookings').where('stayId','==',stayId).get()).size,0);
  assert.equal((await db.collection('inventoryLocks').where('resourceId','==',stayId+'_room1').get()).size,0);
});
for (const group of ['services','experiences','mobility','custom']) {
  test('104 catalog '+group+' creates one line at the quoted quantity and commission',async()=>{
    const vertical={id:group+suffix,group,isActive:true,commissionRate:0.15};
    await db.doc('catalogVerticals/'+vertical.id).set(vertical);
    const offering=listing(group,{verticalId:vertical.id,subcategory:'cleaning',priceAmount:50,
      pricingUnit:group==='mobility'?'per_day':'per_person',capacity:2});
    const {booking,invoice,confirm}=await reserve('catalogOfferings',offering,100,p=>buyer.bookCatalogOffering({
      ...p,offering,vertical,quantity:2,scheduledDate:date,
    }));
    assert.equal(invoice.billingType,group==='services'?'service':'rental');
    assert.equal(invoice.platformCommission,15);
    assert.equal(await locks(booking.id),group==='mobility'?2:0);
    await confirm();
  });
}
test('125 partner must not override pending server ledger bookings using client calendar writes',async()=>{
  const {booking,invoice,orderPath}=await charter();
  for (const status of ['escrow','active','cancelled']) {
    await assert.rejects(owner.confirmPartnerCalendarBooking({bookingId:booking.id,status}));
    assert.equal((await lookup(orderPath)).status,'pending');
    assert.equal(await locks(booking.id),7);
  }
  await buyer.cancelBookingAndProcessRefund({booking,invoice,actingUid:buyer.uid});
  assert.equal((await lookup(orderPath)).status,'cancelled');
  assert.ok((await lookup('invoices/'+invoice.id)).cancelledAt);
  assert.equal(await locks(booking.id),0);
});
test('130 leap February, month clamping, invalid dates and 480-night boundary',()=>{
  assert.equal(buyer.nightsFor(date,1,'months').length,29);
  assert.equal(buyer.nightsFor('2032-01-31',1,'months').at(-1),'2032-02-28');
  assert.equal(buyer.nightsFor(date,480,'days').length,480);
  for (const [start,count] of [['2032-02-30',1],[date,481],[date,0],[date,1.5]]) {
    assert.throws(()=>buyer.nightsFor(start,count,'days'),RangeError);
  }
});
test('availability exposes an occupied date without exposing the private lock', async () => {
  const resourceId = 'privateCalendar' + suffix;
  const id = resourceId + '__' + date;
  await db.doc('inventoryLocks/' + id).create({
    resourceId, slot: date, bookingId: 'private-booking', userId: owner.uid,
  });
  await assert.rejects(getDocFromServer(doc(buyer.store, 'inventoryLocks', id)), { code: 'permission-denied' });
  assert.equal((await getDocFromServer(doc(owner.store, 'inventoryLocks', id))).get('bookingId'), 'private-booking');
  const response = await fetch(origin + '/api/inventory/availability', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'range', resource: resourceId, from: date, through: date }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { rows: [{ resourceId, slot: date }] });
  assert.deepEqual([...await buyer.fetchFullyBookedNights(resourceId)], [date]);
  await db.doc('inventoryLocks/' + id).delete();
  assert.deepEqual([...await buyer.fetchFullyBookedNights(resourceId)], []);
});
test('131 the 801st occupied date remains visible in a long calendar',async()=>{
  const resourceId='long'+suffix;
  for (let offset=0; offset<801; offset+=400) {
    const batch=db.batch();
    for (let i=offset;i<Math.min(offset+400,801);i++) {
      const slot=new Date(Date.parse(date)+i*86400000).toISOString().slice(0,10);
      batch.create(db.doc('inventoryLocks/'+resourceId+'__'+slot),{resourceId,slot,bookingId:'long'+suffix,userId:buyer.uid});
    }
    await batch.commit();
  }
  const full=await buyer.fetchFullyBookedNights(resourceId,1);
  assert.equal(full.size,801);
});
test('132–134 concurrent writes, role restrictions and cancellation release', async()=>{
  const boat=listing('unit',{pricePerDay:100,pricePerWeek:600,capacity:1});
  const base=boat.id, nights=buyer.nightsFor(date,3,'days');
  await db.doc('charters/'+base).set(boat);
  const stage=async(actor,id,withBooking=true)=>{
    const batch=writeBatch(actor.store);
    if(withBooking) batch.set(doc(actor.store,'bookings',id),{
      id,stayId:base,userId:actor.uid,stayTitle:boat.title,stayOwnerId:owner.uid,destinationId:'phuket',
      clientName:'Guest',clientEmail:'guest@example.test',durationMonths:3,durationUnit:'days',
      monthlyRate:100,totalAmount:300,status:'pending',checkInDate:date,
      createdAt:serverTimestamp(),updatedAt:serverTimestamp(),
    });
    await actor.stageInventoryLocks({batch,base,nights,bookingId:id,userId:actor.uid});
    return batch;
  };
  // Dates cannot be held under a booking number that does not exist.
  await assert.rejects((await stage(buyer,'phantom'+suffix,false)).commit(),{code:'permission-denied'});
  assert.equal(await locks('phantom'+suffix),0);
  const candidates=await Promise.all([stage(buyer,'first'+suffix),stage(buyer,'second'+suffix)]);
  const results=await Promise.allSettled(candidates.map(batch=>batch.commit()));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const conflict=results.find(r=>r.status==='rejected').reason;
  assert.equal(buyer.isPermissionConflict(conflict),true);
  assert.equal(buyer.isPermissionConflict(new Error('Network error')),false);
  const id=(await lookup('inventoryLocks/'+base+'__'+date)).bookingId;
  assert.equal(await locks(id),3);
  await db.doc('bookings/'+id).update({status:'cancelled'});
  await owner.releaseInventoryLocks(id);
  assert.equal(await locks(id),3);
  await buyer.releaseInventoryLocks(id);
  assert.equal(await locks(id),0);
});

test('OSS-20 private sea trip locks its day once, failed second reservation leaves no invoice', async()=>{
  const vertical={id:'sea_programs',group:'experiences',isActive:true,commissionRate:0.15};
  await db.doc('catalogVerticals/sea_programs').set(vertical);
  const offering=listing('privateBoat',{verticalId:vertical.id,priceAmount:100,pricingUnit:'per_trip',capacity:8});
  const write=p=>buyer.bookCatalogOffering({...p,offering,vertical,quantity:1,scheduledDate:date});
  const {booking,params,confirm}=await reserve('catalogOfferings',offering,100,write);
  assert.equal(await locks(booking.id),1);
  const invoices=db.collection('invoices').where('paymentReference','==',params.paymentReference);
  await assert.rejects(write(params));
  assert.equal((await invoices.get()).size,1);
  assert.equal((await db.collection('bookings').where('stayId','==',offering.id).get()).size,1);
  await confirm();
});

test('OSS-25 an unavailable partner reservation cannot be confirmed via an offline receipt',async()=>{
  const {params,invoice,orderPath}=await charter();
  await db.doc(orderPath).update({calendarOwnership:'partner_external'});
  await owner.confirmPartnerCalendarBooking({bookingId:invoice.referenceId,decision:'unavailable'});
  const sessionId=params.paymentReference;
  await call(admin,'ledger/confirm-transfer',{sessionId, amountUsd:invoice.amount,currency:'USD',cashReceipt:'DEMO-'+sessionId},409);
  assert.equal((await lookup('invoices/'+invoice.id)).status,'unpaid');
  assert.equal((await lookup(orderPath)).status,'pending');
  assert.equal((await lookup(orderPath)).calendarDecision,'unavailable');
});

test('managed rental visits require paid dates, separate host from guest and preserve escrow',async()=>{
  const {booking,confirm}=await property(3,buyer.destinationDay('phuket'),true);
  const visit=(actor,action,status=200)=>call(actor,'ledger/stay-visit',{bookingId:booking.id,action},status);
  await visit(admin,'arrival',409);
  const paid=await confirm();
  await visit(buyer,'arrival',409);
  await visit(owner,'departure',409);
  await visit(admin,'arrival');
  await visit(owner,'arrival');
  await call(owner,'ledger/complete-stay',{bookingId:booking.id},409);
  await visit(admin,'departure');
  const row=await db.doc('bookings/'+booking.id).get();
  assert.ok(row.get('arrivedAt')&&row.get('departedAt'));
  assert.equal(row.get('status'),'escrow');
  await call(owner,'ledger/complete-stay',{bookingId:booking.id});
  await buyer.releaseBookingEscrow(booking,paid,buyer.uid);
  assert.equal((await lookup('invoices/'+paid.id)).status,'paid');
  assert.equal((await lookup('payouts/'+paid.id)).status,'queued');
});
test('intake restricted to admins and unavailable without key',async()=>{
  await call(buyer,'gemini/rental-intake',{source:'Demo'},403);
  await call(admin,'gemini/rental-intake',{source:'Demo'},503);
  for(const source of ['qa@example.test','โทร ๐๘๑-๒๓๔-๕๖๗๘','Phone ٠٨١٢٣٤٥٦٧٨']) {
    await call(admin,'gemini/rental-intake',{source},400);
    await call(admin,'gemini/catalog-intake',{source},400);
  }
  await call(buyer,'gemini/catalog-intake',{source:'Demo'},403);
  await call(admin,'gemini/catalog-intake',{source:'qa@example.test'},400);
  await call(admin,'gemini/catalog-intake',{source:'Demo'},503);
});
test('closure after reservation prevents offline settlement',async()=>{
  const {params,invoice,booking}=await property(4);
  await db.doc('properties/'+booking.stayId).update({'rateCard.dateOverrides':[{id:'stop',startDate:date,endDate:date,unitId:'room1',blocked:true}]});
  const sessionId=params.paymentReference;
  await call(admin,'ledger/confirm-transfer',{sessionId,amountUsd:invoice.amount,currency:'USD',cashReceipt:'DEMO-'+sessionId},409);
  assert.equal((await lookup('invoices/'+invoice.id)).status,'unpaid');
});

test('Delivery coordinates persist only in the private order, without leaking to invoice or calendar locks',async()=>{
  const deliveryPoint={lat:7.88,lng:98.39};
  const car=listing('car',{pricePerDay:100,pricePerWeek:630,type:'car'});
  const provider=listing('bouquet',{name:'Flowers',category:'household',priceAmount:100});
  const orders=[
    await reserve('charters',car,100,p=>buyer.createCharterBooking({...p,charter:car,startDate:date,durationDays:1,deliveryPoint})),
    await reserve('serviceProviders',provider,100,p=>buyer.createServiceOrder({...p,provider,dateScheduled:date,deliveryPoint})),
  ];
  for(const group of ['mobility','services']){
    const vertical={id:'drop_'+group+suffix,group,isActive:true,commissionRate:0.15};
    await db.doc('catalogVerticals/'+vertical.id).set(vertical);
    const offering=listing('drop_'+group,{verticalId:vertical.id,subcategory:'delivery',
      priceAmount:100,pricingUnit:group==='mobility'?'per_day':'per_visit',capacity:1});
    orders.push(await reserve('catalogOfferings',offering,100,p=>buyer.bookCatalogOffering({
      ...p,offering,vertical,quantity:1,scheduledDate:date,deliveryPoint,
    })));
  }
  for(const {invoice,booking,orderPath} of orders){
    assert.deepEqual(booking.deliveryPoint,deliveryPoint);
    assert.ok(!('deliveryPoint' in invoice));
    for(const actor of [owner,buyer]){
      assert.deepEqual((await getDocFromServer(doc(actor.store,orderPath))).data().deliveryPoint,deliveryPoint);
    }
    const locks=await db.collection('inventoryLocks').where('bookingId','==',booking.id).get();
    assert.ok(locks.docs.every(d=>!('deliveryPoint' in d.data())));
    const [collection]=orderPath.split('/');
    const id='invalid_'+booking.id;
    const ownerKey=collection==='bookings'?'stayOwnerId':'providerOwnerId';
    for (const patch of [{deliveryPoint:{lat:91,lng:0}},{deliveryPoint:{...deliveryPoint,extra:true}},{[ownerKey]:buyer.uid}]) {
      await assert.rejects(setDoc(doc(buyer.store,collection,id),{
        ...booking,id,...patch,createdAt:serverTimestamp(),updatedAt:serverTimestamp()
      }),{code:'permission-denied'});
    }
  }
});

test('83 mixed offline trip commits together, rejects replay and settles once',async()=>{
 const provider=listing('bundleService',{name:'Cleaning',category:'cleaning',priceAmount:100});
 const charter=listing('bundleBoat',{pricePerDay:100,pricePerWeek:650});
 await db.doc('serviceProviders/'+provider.id).set(provider);
 await db.doc('charters/'+charter.id).set(charter);
 const paymentMethod='manager_invoice',promoCode='BUNDLE5';
 const {sessionId}=await call(buyer,'payments/session',{paymentMethod,amountUsd:200,promoCode});
 async function book(invalid=false){
   const batch=writeBatch(buyer.store);
   await buyer.stageBundle(batch,buyer.uid,[provider,charter].map(x=>({id:x.id,grossUsd:100})),10,async(i,bundleLine,discountAmount)=>{
     const args={bundleLine,discountAmount,paymentMethod,promoCode,paymentReference:sessionId,userId:buyer.uid,profile};
     if(i===0)await buyer.createServiceOrder({...args,provider,dateScheduled:date});
     else await buyer.createCharterBooking({...args,charter,startDate:date,durationDays:1});
   });
   if(invalid)batch.set(doc(buyer.store,'invalidBundleItems','test'),{invalid:true});
   await batch.commit();
 }
 const invoices=()=>db.collection('invoices').where('paymentReference','==',sessionId).get();
 const basket=[provider,charter];
 const restore=(items=basket)=>buyer.savedBundleItems(buyer.store,buyer.uid,items);
 await assert.rejects(book(true));
 assert.equal((await invoices()).size,0);
 assert.equal((await restore()).size,0);
 await book();
 assert.equal((await invoices()).size,2);
 // Ignore the commit response as after a dropped connection. Check both pages of a larger basket.
 assert.deepEqual(await restore(),new Set(basket.map(item=>item.id)));
 assert.deepEqual(await restore([provider,...Array.from({length:30},(_,i)=>({id:'new'+i})),charter]),new Set(basket.map(item=>item.id)));
 assert.equal((await owner.savedBundleItems(owner.store,owner.uid,basket)).size,0);
 await assert.rejects(restore([provider,provider]));
 await assert.rejects(book());
 const receipt={sessionId,amountUsd:190,currency:'USD',cashReceipt:'DEMO-'+sessionId};
 await call(admin,'ledger/confirm-transfer',receipt);
 await call(admin,'ledger/confirm-transfer',receipt);
 assert.deepEqual((await invoices()).docs.map(x=>x.get('status')),['escrow','escrow']);
});

test('83 mixed discount is rejected at confirmation for a single service',async()=>{
 const provider=listing('onlyService',{name:'Cleaning',category:'cleaning',priceAmount:100});
 await db.doc('serviceProviders/'+provider.id).set(provider);
 const paymentMethod='manager_invoice',promoCode='BUNDLE5';
 const {sessionId}=await call(buyer,'payments/session',{paymentMethod,amountUsd:100,promoCode});
 const batch=writeBatch(buyer.store);
 await buyer.stageBundle(batch,buyer.uid,[{id:provider.id,grossUsd:100}],5,async(_,bundleLine,discountAmount)=>{
   await buyer.createServiceOrder({bundleLine,discountAmount,paymentMethod,promoCode,paymentReference:sessionId,userId:buyer.uid,profile,provider,dateScheduled:date});
 });
 await batch.commit();
 await call(admin,'ledger/confirm-transfer',{sessionId,amountUsd:95,currency:'USD',cashReceipt:'DEMO-'+sessionId},409);
 const invoices=await db.collection('invoices').where('paymentReference','==',sessionId).get();
 assert.equal(invoices.docs[0].get('status'),'unpaid');
});

test('87 remove a single unpaid trip item, release locks and reprice remaining service before payment',async()=>{
 const provider=listing('adjustService',{name:'Cleaning',category:'cleaning',priceAmount:100});
 const charter=listing('adjustBoat',{pricePerDay:100,pricePerWeek:650});
 await db.doc('serviceProviders/'+provider.id).set(provider);
 await db.doc('charters/'+charter.id).set(charter);
 const paymentMethod='manager_invoice',promoCode='BUNDLE5';
 const {sessionId}=await call(buyer,'payments/session',{paymentMethod,amountUsd:200,promoCode});
 const batch=writeBatch(buyer.store);
 await buyer.stageBundle(batch,buyer.uid,[provider,charter].map(x=>({id:x.id,grossUsd:100})),10,async(i,bundleLine,discountAmount)=>{
   const args={bundleLine,discountAmount,paymentMethod,promoCode,paymentReference:sessionId,userId:buyer.uid,profile};
   if(i===0)await buyer.createServiceOrder({...args,provider,dateScheduled:date});
   else await buyer.createCharterBooking({...args,charter,startDate:date,durationDays:1});
 });
 await batch.commit();
 const items=(await db.collection('invoices').where('paymentReference','==',sessionId).get()).docs;
 const boat=items.find(d=>d.get('billingType')==='rental'),service=items.find(d=>d.get('billingType')==='service');
 const endpoint='ledger/cancel-item',invoiceId=boat.id;
 await call(owner,endpoint,{invoiceId},409);
 const preview=await call(buyer,endpoint,{invoiceId});
 assert.deepEqual([preview.oldTotal,preview.total,preview.discount],[190,100,0]);
 assert.equal(await locks(boat.get('referenceId')),1);
 await call(buyer,endpoint,{invoiceId,confirm:'0'.repeat(64)},409);
 const request={invoiceId,confirm:preview.digest};
 assert.equal((await call(buyer,endpoint,request)).duplicate,false);
 assert.equal((await call(buyer,endpoint,request)).duplicate,true);
 assert.equal(await locks(boat.get('referenceId')),0);
 assert.equal((await boat.ref.get()).get('cancelledAt')!=null,true);
 assert.equal((await service.ref.get()).get('amount'),100);
 const receipt={sessionId,amountUsd:100,currency:'USD',cashReceipt:'DEMO-'+sessionId};
 await call(admin,'ledger/confirm-transfer',{...receipt,amountUsd:190},409);
 await call(admin,'ledger/confirm-transfer',receipt);
 assert.equal((await service.ref.get()).get('status'),'escrow');
 assert.equal((await boat.ref.get()).get('status'),'unpaid');
});

test('103 Thai seasonal quote reaches guest, locks, invoice and host without early completion',async()=>{
 const unit={unitId:'suite',name:'Suite',availableCount:1,maxGuests:3,pricePerNight:140};
 const rateCard={bahtRates:[{unitId:'suite',nightly:5500.25}],bookingPolicies:[{unitId:'suite',shortCancellation:'moderate'}],dateOverrides:[{id:'peak',unitId:'suite',nightlyThb:6000,startDate:'2030-02-02',endDate:'2030-02-04',annual:true}]};
 const complex=listing('suite103',{managedByTeam:true,minPricePerNight:140,dealModes:['rent_short'],legal:{rentalLicense:'hotel_licensed',reviewedAt:'2026-01-01'},unitSummaries:[unit],rateCard});
 await db.doc('properties/'+complex.id+'/unitTypes/suite').set(unit);
 const quote=buyer.calculateAirbnbStayQuote({baseNightlyRate:140,rateCard,checkInDate:date,nights:3,guestsCount:3,unitId:'suite',destinationId:'phuket'});
 assert.equal(quote.totalThb,17500.25);
 const writer=p=>buyer.bookPropertyUnitRental({...p,complex,unitName:'Suite',unitId:'suite',durationCount:3,durationUnit:'days',unitRate:140,checkInDate:date,guestsCount:3,quotedThb:quote.totalThb,totalAmountOverride:quote.totalUsd});
 const {booking,confirm,params}=await reserve('properties',complex,quote.totalUsd,writer);
 assert.equal(booking.guestsCount,3);
 assert.equal(booking.rentalTerms.quotedThb,17500.25);
 assert.equal(booking.rentalTerms.cancellation,'moderate');
 assert.equal(await locks(booking.id),3);
 await confirm();
 await call(owner,'ledger/complete-stay',{bookingId:booking.id},409);
 await assert.rejects(writer(params));
 assert.equal((await lookup('bookings/'+booking.id)).status,'escrow');
});

// R11/R22. Use the same client writers as Property Studio, with three independent
// Auth sessions. Do not replace a published document with a fixture at checkout.
async function publishStay(propertyClass,capacity) {
  const unit={name:propertyClass==='hotel'?'Deluxe':'Poolside',availableCount:capacity,
    bedrooms:1,bathrooms:1,areaSqm:58,maxGuests:2,pricePerNight:0,pricePerMonth:900,salePrice:0};
  const propertyId=await owner.createPropertyComplex({
    userId:owner.uid,isAdmin:false,units:[unit],
    complex:{propertyClass,listingScope:propertyClass==='hotel'?'hotel':propertyClass==='resort'?'full_resort':'standalone',
      title:'QA '+propertyClass+' '+suffix,area:'Kata',destinationId:'phuket',
      ownershipType:'freehold',amenities:['Pool'],dealModes:['rent_long'],
      legal:{rentalLicense:'unknown'},galleryImages:['https://example.test/qa.jpg']}
  });
  const path='properties/'+propertyId;
  const draft=(await getDocFromServer(doc(owner.store,path))).data();
  assert.equal(draft.approvalStatus,'pending');
  await assert.rejects(getDocFromServer(doc(buyer.store,path)),/permission/i);
  await assert.rejects(owner.moderateListing('properties',propertyId,'approved'),/permission/i);
  const unitId=draft.unitSummaries[0].unitId;
  await admin.updatePropertyComplex({propertyId,isAdmin:true,userId:admin.uid,
    units:[{...unit,id:unitId,pricePerNight:100}],
    patch:{dealModes:['rent_short','rent_long'],minPricePerNight:100,
      legal:{rentalLicense:'hotel_licensed',reviewedAt:'2026-01-01'},
      rateCard:{minNights:2,guestMessages:{beforeDays:1,afterDeparture:true}}}});
  await admin.moderateListing('properties',propertyId,'approved');
  const live=(await getDocFromServer(doc(buyer.store,path))).data();
  assert.equal(live.approvalStatus,'approved');
  assert.equal(live.ownerId,owner.uid);
  assert.equal(live.propertyClass,propertyClass);
  const publishedUnit=(await getDocFromServer(doc(buyer.store,path+'/unitTypes/'+unitId))).data();
  assert.equal(publishedUnit.kind,['hotel','resort'].includes(propertyClass)?'room_category':'layout');
  assert.equal(publishedUnit.availableCount,capacity);
  assert.equal(publishedUnit.ownerId,owner.uid);
  assert.equal(publishedUnit.minRentStayDays,1);
  assert.equal(live.unitSummaries[0].unitId,unitId);
  return live;
}

for(const [propertyClass,capacity] of [['hotel',2],['resort',2],['condo',1],['villa',1]]){
  test('R22 '+propertyClass+' studio publication, search, exhaustion, cancellation and resale',async()=>{
    const complex=await publishStay(propertyClass,capacity);
    const unit=complex.unitSummaries[0];
    const base=buyer.inventoryResourceId(complex.id,unit.unitId);
    const nights=buyer.nightsFor(date,3,'days');
    const search=(bookings=[],guests=2,start=date,end='2032-02-04')=>
      buyer.shortStayMatch(complex,start,end,guests,1,true,bookings);
    const quote=search();
    assert.equal(quote.unitId,unit.unitId);
    assert.equal(quote.totalUsd,300);
    assert.equal(search([],3),undefined);
    assert.equal(search([],2,date,'2032-02-02'),undefined);
    const book=()=>reserve('properties',complex,quote.totalUsd,p=>buyer.bookPropertyUnitRental({
      ...p,complex,unitId:unit.unitId,unitName:unit.name,durationCount:3,durationUnit:'days',
      checkInDate:date,guestsCount:2,unitRate:100,totalAmountOverride:quote.totalUsd
    }),true);
    const held=[];
    for(let i=0;i<capacity;i++){
      const row=await book();
      assert.equal(row.booking.unitId,unit.unitId);
      assert.equal(row.booking.guestsCount,2);
      assert.equal(await locks(row.booking.id),3);
      held.push(row);
      const full=await buyer.fetchFullyBookedNights(base,capacity);
      assert.deepEqual([...full].sort(),i+1===capacity?nights:[]);
      assert.equal(!!search(held.map(h=>h.booking)),i+1<capacity);
    }
    assert.ok(search(held.map(h=>h.booking),2,'2032-02-04','2032-02-06'));
    const count=async()=>Promise.all([
      db.collection('bookings').where('stayId','==',complex.id).get(),
      db.collection('invoices').where('payeeId','==',owner.uid).get()
    ]).then(rows=>rows.map(r=>r.size));
    const before=await count();
    await assert.rejects(book(),/dates no longer available/i);
    assert.deepEqual(await count(),before);
    async function cancel(row){
      await buyer.cancelBookingAndProcessRefund({booking:row.booking,invoice:row.invoice,actingUid:buyer.uid});
      assert.equal((await lookup(row.orderPath)).status,'cancelled');
      assert.ok((await lookup('invoices/'+row.invoice.id)).cancelledAt);
      assert.equal(await locks(row.booking.id),0);
      assert.equal(await lookup('payouts/'+row.invoice.id),undefined);
    }
    const cancelled=held.pop();
    await cancel(cancelled);
    assert.equal((await buyer.fetchFullyBookedNights(base,capacity)).size,0);
    assert.ok(search(await Promise.all([...held,cancelled].map(r=>lookup(r.orderPath)))));
    for(const other of held)assert.equal(await locks(other.booking.id),3);
    held.push(await book());
    assert.deepEqual([...(await buyer.fetchFullyBookedNights(base,capacity))].sort(),nights);
    for(const row of held)await cancel(row);
    assert.equal((await buyer.fetchFullyBookedNights(base,capacity)).size,0);
  });
}

test('R11 hotel search through stay, guest inbox and payout, with a parallel cancellation',async()=>{
  const {tsImport}=await import('tsx/esm/api');
  const {deliverGuestMessages}=await tsImport('../server/guestMessages.ts',import.meta.url);
  const complex=await publishStay('hotel',2);
  const arrival=buyer.destinationDay('phuket'),end=buyer.nightsFor(arrival,4,'days')[3];
  const quote=buyer.shortStayMatch(complex,arrival,end,2,1,true,[]);
  const unit=complex.unitSummaries[0];
  const book=()=>reserve('properties',complex,quote.totalUsd,p=>buyer.bookPropertyUnitRental({
    ...p,complex,unitId:unit.unitId,unitName:unit.name,durationCount:3,durationUnit:'days',
    checkInDate:arrival,guestsCount:2,unitRate:100,totalAmountOverride:quote.totalUsd
  }),true);
  const {booking,confirm,orderPath}=await book(), spare=await book();
  assert.equal((await getDocFromServer(doc(owner.store,orderPath))).get('unitId'),unit.unitId);
  await buyer.cancelBookingAndProcessRefund({booking:spare.booking,invoice:spare.invoice,actingUid:buyer.uid});
  assert.equal(await locks(spare.booking.id),0);
  assert.equal(await locks(booking.id),3);
  const visit=(actor,action,status=200)=>call(actor,'ledger/stay-visit',{bookingId:booking.id,action},status);
  await visit(owner,'arrival',409);
  assert.equal(booking.calendarOwnership,'partner_external');
  await owner.confirmPartnerCalendarBooking({bookingId:booking.id,decision:'available'});
  assert.equal((await getDocFromServer(doc(buyer.store,orderPath))).get('calendarDecision'),'available');
  const paid=await confirm();
  await visit(buyer,'arrival',409);
  await visit(owner,'departure',409);
  await visit(owner,'arrival');
  await call(owner,'ledger/complete-stay',{bookingId:booking.id},409);
  await visit(owner,'departure');
  await deliverGuestMessages(db,new Date(Date.now()+1000));
  await deliverGuestMessages(db,new Date(Date.now()+1500));
  const inbox=await db.collection('users/'+buyer.uid+'/notifications').where('referenceId','==',booking.id).get();
  const messages=inbox.docs.filter(d=>d.get('kind')==='stay_departure');
  assert.equal(messages.length,1);
  assert.equal((await getDocFromServer(doc(buyer.store,messages[0].ref.path))).get('kind'),'stay_departure');
  await assert.rejects(getDocFromServer(doc(owner.store,messages[0].ref.path)),/permission/i);
  await call(owner,'ledger/complete-stay',{bookingId:booking.id});
  await buyer.releaseBookingEscrow(booking,paid,buyer.uid);
  assert.equal((await lookup('invoices/'+paid.id)).status,'paid');
  const payout=await lookup('payouts/'+paid.id);
  assert.equal(payout.status,'queued');
  assert.equal(payout.amountUsd,paid.providerPayout);
});

// R17. A confirmed time slot and a supplier payment are separate from a trip
// invoice. Verify the distinction at the public HTTP routes, not only in UI.
for(const verticalId of ['flowers','restaurants']){
  test('R17 '+verticalId+' confirms a local hour, preserves details and releases capacity once',async()=>{
    const flower=verticalId==='flowers';
    const target={source:'catalogOfferings',listingId:verticalId+suffix};
    const date=buyer.destinationDay('phuket',new Date(Date.now()+3*86400000));
    await db.doc('catalogVerticals/'+verticalId).set({isActive:true,group:flower?'services':'experiences'});
    await db.doc(target.source+'/'+target.listingId).set(listing(verticalId,{verticalId,capacity:4,priceAmount:50}));
    const resource={id:'single',name:flower?'Courier':'Table 1',capacity:4,hours:[11,14]};
    await call(owner,'slots/configure',{...target,resources:[resource],version:0});
    if(flower)await call(owner,'slots/stock',{...target,quantity:2,version:0,note:'Test stock'});
    const read=()=>call(buyer,'slots/read',{...target,date});
    const before=await read();
    const request={...target,date,resourceId:resource.id,hour:14,quantity:2,
      version:before.version,requestId:crypto.randomUUID(),contact:'guest@example.test'};
    const delivery={address:'Bang Tao, villa 14',deliveryPoint:{lat:7.998,lng:98.301}};
    if(flower){
      const offering=(await getDocFromServer(doc(buyer.store,target.source,target.listingId))).data();
      const draft=[{id:'tb_'+Date.now()+'_'+suffix,title:offering.title,pillar:'services',
        grossUsd:100,destinationId:'phuket',dateLabel:date,
        payload:{kind:'offering',offering,bookingDate:date,participants:2,
          notes:delivery.address+' · 14:00–15:00',deliveryPoint:delivery.deliveryPoint}}];
      await buyer.syncCart(buyer.store,buyer.uid,[],draft);
      const restored=await buyer.restoreCart(buyer.store,buyer.uid);
      assert.deepEqual(restored,draft);
      await assert.rejects(owner.restoreCart(owner.store,buyer.uid),/permission/i);
      assert.deepEqual((await read()).slots,before.slots);
      await buyer.syncCart(buyer.store,buyer.uid,restored,[]);
      assert.deepEqual(await buyer.restoreCart(buyer.store,buyer.uid),[]);
      await call(buyer,'slots/reserve',request,400);
    }
    else await call(buyer,'slots/reserve',{...request,...delivery},400);
    const valid=flower?{...request,...delivery}:request;
    const receipt=await call(buyer,'slots/reserve',valid);
    assert.equal(receipt.status,'confirmed');
    assert.deepEqual(await call(buyer,'slots/reserve',valid),receipt);
    await call(buyer,'slots/reserve',{...valid,hour:11},409);
    const saved=await lookup('slotReservations/'+receipt.id);
    assert.equal(saved.zone,'Asia/Bangkok');
    assert.equal(saved.units,flower?2:4);
    assert.equal(saved.invoiceId,undefined);
    for(const actor of [buyer,owner]){
      const rows=(await call(actor,'slots/list',{...target,date})).reservations;
      assert.equal(rows.length,1);
      const [row]=rows;
      assert.equal(row.id,receipt.id);
      assert.equal(row.kind,flower?'flowers':'restaurant');
      assert.equal(row.hour,14);
      assert.equal(row.date,date);
      assert.equal(row.quantity,2);
      assert.equal(row.address,flower?delivery.address:'');
      assert.deepEqual(row.deliveryPoint,flower?delivery.deliveryPoint:undefined);
    }
    assert.deepEqual((await read()).slots.map(s=>s.hour),flower?[]:[11]);
    const lockPath='slotLocks/'+saved.lockId;
    const lock=await lookup(lockPath);
    assert.equal(lock.used,saved.units);
    for(const field of ['contact','address','deliveryPoint'])assert.ok(!(field in lock));
    for(let i=0;i<2;i++)assert.equal((await call(buyer,'slots/cancel',{id:receipt.id})).status,'cancelled');
    assert.equal(await lookup(lockPath),undefined);
    assert.deepEqual((await read()).slots,before.slots);
    if(flower)assert.equal((await call(owner,'slots/read',{...target,date})).stock.available,2);
    assert.equal((await lookup('slotReservations/'+receipt.id)).status,'cancelled');
  });
}

test('R17 direct supplier payment records a commission and no platform invoice or payout',async()=>{
  const provider=listing('supplier17',{name:'Cleaning',category:'cleaning',priceAmount:100});
  await db.doc('serviceProviders/'+provider.id).set(provider);
  const request={requestId:crypto.randomUUID(),source:'serviceProviders',listingId:provider.id,
    date,quantity:1,amountUsd:100};
  const create=()=>call(buyer,'ledger/direct/create',request);
  const {id,duplicate}=await create();
  assert.equal(duplicate,false);
  assert.deepEqual(await create(),{id,duplicate:true});
  const action=(actor,action,extra={},status=200)=>call(actor,'ledger/direct/action',{id,action,...extra},status);
  await action(buyer,'accept',{},403);
  await action(owner,'accept');
  const payment={reference:'receipt-'+id,amountUsd:100};
  await action(owner,'receive',{...payment,amountUsd:99},409);
  await action(owner,'receive',payment);
  await action(owner,'receive',payment);
  await action(owner,'complete');
  await action(buyer,'approve');
  const order=await lookup('directOrders/'+id);
  assert.equal(order.status,'approved');
  assert.equal(order.buyerId,buyer.uid);
  assert.equal(order.supplierId,owner.uid);
  assert.equal(order.commissionUsd,12);
  assert.equal(order.collectedUsd,0);
  assert.equal((await db.collection('invoices').where('referenceId','==',id).get()).size,0);
  assert.equal(await lookup('payouts/'+id),undefined);
});

test('mixed villa keeps one identity, excludes rental-only prices and requires re-review after owner edits',async()=>{
 const unit={name:'Villa',availableCount:1,bedrooms:2,bathrooms:2,areaSqm:110,maxGuests:4,pricePerNight:125,pricePerMonth:900,salePrice:0}
 const complex={propertyClass:'villa',listingScope:'standalone',title:'Mixed villa '+suffix,area:'Kata',destinationId:'phuket',ownershipType:'freehold',amenities:['Pool'],dealModes:['rent_long','buy_resale'],galleryImages:['https://example.test/qa.jpg']}
 const submit=galleryImages=>owner.createPropertyComplex({userId:owner.uid,isAdmin:false,units:[unit,{...unit,name:'Dual',salePrice:205000}],complex:{...complex,galleryImages}})
 await assert.rejects(submit(['local://example']))
 const id=await submit(complex.galleryImages)
 const path='properties/'+id
 await admin.moderateListing('properties',id,'approved')
 const read=async()=> (await getDocFromServer(doc(buyer.store,path))).data()
 const live=await read()
 assert.equal(live.minSalePrice,205000)
 assert.equal(live.minPricePerNight,0)
 const rows=live.unitSummaries
 assert.equal(rows[0].salePrice,0)
 const offers=async row=>(await getDocFromServer(doc(buyer.store,path+'/unitTypes/'+row.unitId))).data().offers.map(o=>o.mode)
 assert.deepEqual(await offers(rows[0]),['rent'])
 assert.deepEqual(await offers(rows[1]),['rent','sale'])
 await assert.rejects(setDoc(doc(owner.store,path),{title:'Bypass',updatedAt:serverTimestamp()},{merge:true}),/permission/i)
 await assert.rejects(setDoc(doc(owner.store,path+'/unitTypes/'+rows[1].unitId),{salePrice:1,updatedAt:serverTimestamp()},{merge:true}),/permission/i)
 await owner.updatePropertyComplex({propertyId:id,userId:owner.uid,isAdmin:false,patch:{dealModes:['rent_long']},units:rows.map(r=>({...r,id:r.unitId}))})
 await assert.rejects(read(),/permission/i)
 await admin.moderateListing('properties',id,'approved')
 const rental=await read()
 assert.equal(rental.minSalePrice,0)
 assert.deepEqual(rental.unitSummaries.map(r=>r.unitId),rows.map(r=>r.unitId))
 assert.deepEqual(await offers(rows[1]),['rent'])
})
