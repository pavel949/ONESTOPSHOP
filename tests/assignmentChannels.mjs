// Dedicated local Auth and Firestore emulators only. No external requests.
import assert from 'node:assert/strict';
import {initializeApp, deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {mobileRun} from './mobileHarness.mjs';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  const email='mixed'+Date.now()+'@example.test',password=crypto.randomUUID();
  const {uid}=await getAuth(app).createUser({email,password,emailVerified:true});
  const id='mixedChannelQA',ownerId='ownerMixedQA',developerId='developerMixedQA';
  const units=[['primaryQA','Primary A101',240000],['assignmentQA','Assignment B202',215000]]
    .map(([unitId,name,salePrice])=>({unitId,name,salePrice,availableCount:1,
      bedrooms:1,bathrooms:1,areaSqm:50,pricePerMonth:0,pricePerNight:0}));
  const title='Mixed Channel QA';
  const batch=db.batch();
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  batch.set(db.doc('properties/'+id),{
    id,ownerId,developerId,title,destinationId:'phuket',area:'Kata',approvalStatus:'approved',
    image:'/demo/c16.webp',description:'Synthetic',propertyCode:'MIXEDQA',propertyClass:'condo',
    dealModes:['buy_new','buy_assignment'],ownershipType:'freehold',minSalePrice:215000,
    minPricePerNight:0,minPricePerMonth:0,managedByTeam:false,occupancyRate:0,adr:0,rating:0,
    newDevelopmentSpecs:{developerId,constructionStage:'structure',handoverQuarter:'Q4 2030',paymentPlanSteps:[]},amenities:[],unitSummaries:units,
  });
  for(const u of units)batch.set(db.doc('properties/'+id+'/unitTypes/'+u.unitId),
    {...u,id:u.unitId,ownerId,propertyId:id,availabilityStatus:'available',photos:['/demo/c16.webp']});
  batch.set(db.doc('platformRegistries/projects_phuket'),{payload:{projects:{[id]:{
    operating:false,saleKinds:{primaryQA:'buy_new',assignmentQA:'buy_assignment'}
  }}}},{merge:true});
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(25000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('pageerror',e.name)});
    const open=async tab=>{
      await p.goto(base+'/?lang=ru&tab='+tab,{waitUntil:'domcontentloaded'});
      await p.locator('header button').first().waitFor({timeout:40000});
    };
    await open('home');
    await p.evaluate(async({email,password})=>{
      const sdk=await import('/src/firebase.ts');
      if(sdk.auth.emulatorConfig?.port!==9595)throw Error('Expected local emulator');
      await sdk.signInWithEmailAndPassword(sdk.auth,email,password);
    },{email,password});
    await open('stays&view=projects&project='+id);
    const offers=p.locator('[data-development-offers]');
    for(const [heading,expected,other] of [
      ['От застройщика','Primary A101','Assignment B202'],
      ['Переуступка договора','Assignment B202','Primary A101']
    ]){
      const column=offers.getByRole('heading',{name:heading,exact:true}).locator('..');
      await column.locator('summary').filter({hasText:expected}).waitFor();
      assert.equal(await column.locator('summary').filter({hasText:other}).count(),0);
      assert.equal(await column.locator('summary').filter({hasText:'Уточнить условия'}).count(),1);
    }
    await open('investments');
    const button=name=>p.getByRole('button',{name,exact:true});
    await button('Все объекты').tap();
    const card=p.locator('article').filter({hasText:title});
    await card.getByRole('button',{name:'Условия и заявка',exact:true}).tap();
    const list=p.getByLabel('Планировка',{exact:true});
    const options=await list.locator('option').allTextContents();
    assert.equal(options.length,2);
    assert.ok(options.some(x=>x.includes('Primary A101')));
    const idx=options.findIndex(x=>x.includes('Assignment B202'));
    assert.ok(idx>=0);
    await list.selectOption({index:idx});
    await p.getByText('Цена выбранного объекта',{exact:true}).waitFor();
    assert.equal(await p.getByLabel('Бюджет покупки',{exact:true}).count(),0);
    await button('Отправить заявку на покупку').tap();
    await p.getByText(/Заявка по объекту .* сохранена/).waitFor();
    const mine=collection=>db.collection(collection).where('userId','==',uid).get();
    const deals=await mine('deals'),inquiries=await mine('investmentInquiries');
    assert.equal(deals.size,1);
    assert.equal(inquiries.size,1);
    const deal=deals.docs[0],inquiry=inquiries.docs[0];
    for(const [key,value] of Object.entries({ownerId,developerId,projectId:id,dealMode:'buy_assignment',
      unitId:'assignmentQA',budgetUsd:215000,inquiryId:inquiry.id}))assert.equal(deal.get(key),value,key);
    assert.equal(inquiry.get('propertyOwnerId'),ownerId);
    assert.equal(inquiry.get('propertyId'),id);
    assert.equal(inquiry.get('customBudget'),215000);
    assert.equal((await db.doc('crmLeads/lead_'+uid).get()).get('dealSize'),215000);
    for(const collection of ['bookings','invoices','enquiries'])assert.equal((await mine(collection)).size,0,collection);
    console.log('PASS mixed project inventory, assignment selection, CRM identity and no phantom bookings');
    // Add an independent owner offer after verifying the original two-unit project.
    const ownerUnit='C303';
    const listing=await p.evaluate(async({id,ownerUnit})=>{
      const {buildListingBody}=await import('/src/domain/unitListing.ts');
      return buildListingBody({propertyId:id,uid:'ownerC303QA',propertyClass:'condo',input:{
        unitCode:ownerUnit,bedrooms:1,bathrooms:1,areaSqm:50,tenure:'leasehold_30',
        saleKind:'assignment',salePrice:6500000,pricePerMonth:0,pricePerNight:0,minStayDays:30,
      }});
    },{id,ownerUnit});
    assert.deepEqual(listing.errors,[]);
    await db.doc('properties/'+id+'/listings/'+listing.body.id).set({
      ...listing.body,approvalStatus:'approved',createdAt:new Date(),updatedAt:new Date(),
    });
    await open('investments&inv=assignments');
    const directory=p.locator('article[data-offer-card]').filter({hasText:title});
    await directory.getByText('Переуступки · 2',{exact:true}).waitFor();
    await directory.getByText('От застройщика · 1',{exact:true}).waitFor();
    await directory.getByText(title,{exact:true}).tap();
    const assignment=offers.getByRole('heading',{name:'Переуступка договора',exact:true}).locator('..');
    const primary=offers.getByRole('heading',{name:'От застройщика',exact:true}).locator('..');
    const ownerOffer=assignment.locator('details').filter({has:p.locator('summary').filter({hasText:ownerUnit})});
    await ownerOffer.locator('summary').tap();
    await assignment.getByText('Опубликовано квартир · 2',{exact:true}).waitFor();
    await primary.getByText('Опубликовано квартир · 1',{exact:true}).waitFor();
    assert.equal(await primary.locator('summary').filter({hasText:ownerUnit}).count(),0);
    await ownerOffer.getByRole('button',{name:'Отправить заявку',exact:true}).tap();
    await ownerOffer.getByRole('button',{name:'Заявка отправлена',exact:true}).waitFor();
    const requests=await mine('enquiries');
    assert.equal(requests.size,1);
    const req=requests.docs[0];
    assert.equal(req.get('enquiryType'),'purchase_inquiry');
    assert.equal(req.get('unitName'),ownerUnit);
    assert.equal(req.get('propertyId'),id);
    assert.ok(req.get('subjectTitle').includes(title+' · Переуступка договора · '+ownerUnit+' · '));
    assert.equal((await mine('deals')).size,1);
    assert.equal((await mine('investmentInquiries')).size,1);
    for(const collection of ['bookings','invoices'])assert.equal((await mine(collection)).size,0);
    console.log('PASS owner assignment directory counts, unit-specific purchase enquiry and no duplicate sale');
  });
}finally{await deleteApp(app)}
