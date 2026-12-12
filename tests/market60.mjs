// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  await mkdir('/tmp/market60',{recursive:true});
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(30000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('error',e.name)});
    const visit=async(tab,state)=>{
      await p.goto(base+'/?lang=ru&tab='+tab);
      await p.locator('main').waitFor();
      await p.locator('main header h1').first().waitFor();

      if(state==="empty")await p.getByText(/пока нет опубликованных/).waitFor();
      else await p.getByText(({services:"Legal QA",stays:"Rental QA",experiences:"Kayak QA",investments:"Assignment QA"})[tab],{exact:true}).first().waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS',tab,state);
      await p.screenshot({path:'/tmp/market60/'+tab+state+'.png',fullPage:true});
    };
    for(const tab of ['services','experiences','stays','investments'])await visit(tab,'empty');
  const batch=db.batch(), destinationId='phuket';
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  const common={destinationId,ownerId:'owner58',area:'Kata',image:'local://qa',approvalStatus:'approved',description:'Synthetic'};
  batch.set(db.doc('properties/project58'),{...common,id:'project58',title:'Assignment QA',propertyCode:'TEST58',
    propertyClass:'condo',dealModes:['buy_assignment'],ownershipType:'freehold',minPricePerNight:0,minPricePerMonth:0,
    minSalePrice:175000,projectedYield:0,occupancyRate:0,adr:0,rating:0,amenities:[],unitSummaries:[],managedByTeam:false});
  batch.set(db.doc('catalogVerticals/tours58'),{id:'tours58',slug:'tours58',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak'],attributeSchema:[],isActive:true,sortOrder:1});
  batch.set(db.doc('catalogOfferings/kayak58'),{...common,id:'kayak58',title:'Kayak QA',verticalId:'tours58',
    subcategory:'Kayak',pricingUnit:'per_person',priceAmount:45,durationLabel:'2 hours',capacity:8,highlights:[],customAttributes:{},managedByInHouseTeam:false});
  batch.set(db.doc("serviceProviders/legal60"),{...common,id:"legal60",name:"Legal QA",category:"legal",rating:0,priceRate:"$75",priceAmount:75,verifiedBadge:false});
  batch.set(db.doc('properties/rental60'),{...common,id:'rental60',title:'Rental QA',propertyCode:'RENT60',
    propertyClass:'condo',dealModes:['rent_long'],ownershipType:'freehold',minPricePerNight:0,minPricePerMonth:700,
    minSalePrice:0,projectedYield:0,occupancyRate:0,adr:0,rating:0,amenities:[],unitSummaries:[],managedByTeam:false});
  await batch.commit();
    for(const tab of ['services','experiences','stays','investments'])await visit(tab,'published');
  });
} finally {await deleteApp(app)}
