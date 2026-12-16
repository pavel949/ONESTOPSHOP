import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDocFromServer, setDoc, type Firestore } from 'firebase/firestore';
import { planSupplierImport, supplierHeaders, supplierTemplate, type SupplierScope } from '../src/domain/supplierImport';
import { commitSupplierImport } from '../src/services/supplierImport';
import { supplierCollection, type SupplierListing } from '../src/services/supplierPublication';
import type { CatalogVertical } from '../src/types';

const vertical = {id:'v62',group:'experiences',subcategories:['Kayak'],isActive:true} as CatalogVertical;
const scope:SupplierScope = {uid:'supplier'+Date.now(),destinationId:'phuket',listings:[],verticals:[vertical]};
const services = supplierHeaders.service+'\nTaxis,driver,20,per_hour,"Transfers, hourly"';
const tours = supplierHeaders.experience+'\nSunset,v62,Kayak,Patong,25,per_person,2h,5,Evening';

test('invalid prices, duplicated titles, bad category and oversized imports',async()=>{
  const parse = (csv:string)=>planSupplierImport('service',csv,scope);
  assert.equal((await parse(services.replace(',20,',',-1,'))).errors[0].reason,'price');
  assert.equal((await parse(services+'\ntAXIS,driver,50,monthly,Ride')).errors[0].reason,'duplicate');
  assert.equal((await parse(services+'\nTaxi,driver,50,monthly,Ride'.repeat(100))).errors[0].reason,'limits');
  assert.equal((await planSupplierImport('experience',tours.replace('Kayak','Ride'),scope)).errors[0].reason,'experience');
});

test('bulk creation, replay protection, pending edits and stale rejection',
{skip:!process.env.FIRESTORE_EMULATOR_HOST},async()=>{
  const host = process.env.FIRESTORE_EMULATOR_HOST!;
  assert.match(host,/^(127\.0\.0\.1|localhost):\d+$/);
  const env = await initializeTestEnvironment({projectId:'demo-onestop',firestore:{
    host:host.split(':')[0],port:Number(host.split(':')[1]),rules:readFileSync('firestore.rules','utf8')}});
  try {
    await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'catalogVerticals',vertical.id),vertical));
    const {uid,destinationId} = scope;
    const db = env.authenticatedContext(uid,{email_verified:true,email:uid+'@example.test'}).firestore() as unknown as Firestore;
    const areaPlan = await planSupplierImport('service',
      supplierTemplate('service',scope) + 'Airport pickup,driver,25,per_hour,Transfer,Kata',scope);
    assert.deepEqual(areaPlan.errors,[]);
    await commitSupplierImport(db,areaPlan,uid,destinationId);
    const areaListing = areaPlan.rows[0].listing;
    const saved = await getDocFromServer(doc(db,supplierCollection(areaListing),areaListing.id));
    assert.equal(saved.get('area'),'Kata');
    const listings:SupplierListing[]=[];
    for (const mode of ['service','experience'] as const) {
      const plan = await planSupplierImport(mode,mode==='service'?services:tours,scope);
      assert.deepEqual(plan.errors,[]);
      await commitSupplierImport(db,plan,uid,destinationId);
      await assert.rejects(commitSupplierImport(db,plan,uid,destinationId),{code:'permission-denied'});
      const {listing}=plan.rows[0];
      const stored=(await getDocFromServer(doc(db,supplierCollection(listing),listing.id))).data() as SupplierListing;
      assert.equal(stored.approvalStatus,'pending');
      listings.push(stored);
    }
    const own={...scope,listings};
    const template=supplierTemplate('prices',own);
    assert.equal(supplierTemplate('prices',{...own,uid:'someone'}),supplierHeaders.prices);
    const plan=await planSupplierImport('prices',template.replace(/,\d+$/gm,',75'),own);
    assert.equal(plan.rows.length,2);
    await commitSupplierImport(db,plan,uid,destinationId);
    await assert.rejects(commitSupplierImport(db,plan,uid,destinationId),/stale/);
    for(const item of listings){
      const stored=(await getDocFromServer(doc(db,supplierCollection(item),item.id))).data()!;
      assert.equal(stored.priceAmount,75);
      assert.equal(stored.approvalStatus,'pending');
      if ('name' in item) assert.equal(stored.priceRate,'$75 / Hour');
    }
  } finally {await env.cleanup()}
});

test('Thai spreadsheet numbers are accepted without changing labels, prices stay whole USD',async()=>{
 const parse=(price:string,detail='บริการรับส่ง')=>planSupplierImport('service',supplierHeaders.service+'\nรถรับส่ง,driver,'+price+',per_hour,'+detail,scope)
 const plan=await parse('๒๕')
 assert.equal(plan.rows[0].listing.priceAmount,25)
 assert.equal(plan.rows[0].listing.description,'บริการรับส่ง')
 assert.equal((await parse('๒๕฿')).errors[0].reason,'price')
 assert.equal((await parse('๒๕','โทร ๐๘๐๐๐๐๐๐๐๐')).errors[0].reason,'private')
 const tour=await planSupplierImport('experience',tours.replace(',25,',',๒๕,').replace(',5,',',๕,'),scope)
 assert.equal(tour.rows[0].listing.priceAmount,25)
})
