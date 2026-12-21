// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  const email='qa'+Date.now()+'@example.test', password=crypto.randomUUID();
  const {uid}=await getAuth(app).createUser({email,password,emailVerified:true});
  const batch=db.batch(), destinationId='phuket';
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  const common={destinationId,ownerId:'owner58',area:'Kata',image:'local://qa',approvalStatus:'approved',description:'Synthetic'};
  const assignmentUnit = {
      name:'Tower 58', unitCode:'A58', bedrooms:1, bathrooms:1, areaSqm:45,
      salePrice:175000, availableCount:1, pricePerNight:0, pricePerMonth:0,
    };
    batch.set(db.doc('properties/project58/unitTypes/unit58'), {
      ...assignmentUnit, id:'unit58', propertyId:'project58', ownerId:common.ownerId, availabilityStatus:'available',
    });
    batch.set(db.doc('properties/project58'),{...common,id:'project58',title:'Assignment QA',propertyCode:'TEST58',
    propertyClass:'condo',dealModes:['buy_assignment'],ownershipType:'freehold',minPricePerNight:0,minPricePerMonth:0,
    minSalePrice:175000,projectedYield:0,occupancyRate:0,adr:0,rating:0,amenities:[],newDevelopmentSpecs:{
      constructionStage:'structure',handoverQuarter:'2030-Q4',eiaStatus:'pending',
      foreignFreeholdQuotaPct:49,downPaymentPct:20,paymentPlanSteps:[],
    },
    unitSummaries:[{...assignmentUnit, unitId:'unit58'}],managedByTeam:false});
  batch.set(db.doc('catalogVerticals/tours58'),{id:'tours58',slug:'tours58',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak'],attributeSchema:[],isActive:true,sortOrder:1});
  batch.set(db.doc('catalogOfferings/kayak58'),{...common,id:'kayak58',title:'Kayak QA',verticalId:'tours58',
    subcategory:'Kayak',pricingUnit:'per_person',priceAmount:45,durationLabel:'2 hours',capacity:8,highlights:[],customAttributes:{},managedByInHouseTeam:false});
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(18000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('pageerror',e.name)});
    const open=async tab=>{
      await p.goto(base+'/?lang=ru&tab='+tab,{waitUntil:'domcontentloaded'});
      await p.locator('header button').first().waitFor({timeout:40000});
    };
    await open('home');
    const login=async email=>p.evaluate(async({email,password})=>{
      const sdk=await import('/src/firebase.ts');
      if(sdk.auth.emulatorConfig?.port!==9595) throw Error('Expected local emulator');
      await sdk.signInWithEmailAndPassword(sdk.auth,email,password);
    },{email,password});
    await login(email);
    const btn=name=>p.getByRole('button',{name,exact:true});
    const run=async (name,fn)=>{
      try{await fn();console.log('PASS',name)}
      catch(e){process.exitCode=1;console.log('FAIL',name,e.message.slice(0,280), await p.locator('[role=alert]').allTextContents())}
    };
    await run('experience enquiry',async()=>{
      await open('experiences');
      await btn('Забронировать').first().tap();
      await btn('Задать вопрос').first().tap();
      const form=btn('Отправить вопрос консьержу').locator('xpath=ancestor::form');
      await form.locator('textarea').fill('Synthetic tour question');
      await btn('Отправить вопрос консьержу').tap();
      await p.getByText('Вопрос отправлен',{exact:true}).waitFor();
      const rows=await db.collection('enquiries').where('serviceId','==','kayak58').get();
      assert.equal(rows.size,1);
      assert.equal(rows.docs[0].get('targetOwnerId'),'owner58');
    });
    for(const ask of [true,false])await run(ask?'advisor':'assignment',async()=>{
      await open('investments');
      await btn('Все объекты').tap();
      await btn('Условия и заявка').first().tap();
      const unit=p.getByLabel('Планировка',{exact:true});
      assert.match(await unit.locator('option:checked').innerText(),/Tower 58/);
      const quoted=p.getByText('Цена выбранного объекта',{exact:true}).locator('..');
      assert.match((await quoted.innerText()).replace(/[^0-9]/g,''),/^175000(?:00)?$/);
      assert.equal(await p.getByLabel('Бюджет покупки',{exact:true}).count(),0);
      assert.equal(await p.getByLabel(/Загрузка в год|Средняя цена за сутки/).count(),0);
      assert.doesNotMatch(await p.locator('body').innerText(), /доходност|прогноз роста цены|\bROI\b|yield/i);
      if(ask){
        await btn('Задать вопрос').tap();
        await p.getByPlaceholder(/Квота Freehold/).fill('Synthetic question');
        await btn('Отправить вопрос брокеру').tap();
        await p.getByText(/Вопрос по объекту .* отправлен/).waitFor();
        assert.equal((await db.collection('enquiries').where('propertyId','==','project58').get()).size,1);
      }else{
        await btn('Отправить заявку на покупку').tap();
        await p.getByText(/Заявка по объекту .* сохранена/).waitFor();
        const rows=await db.collection('deals').where('userId','==',uid).get();
        assert.equal(rows.size,1);
        const deal=rows.docs[0];
        assert.equal(deal.get('dealMode'),'buy_assignment');
        assert.equal(deal.get('unitId'),'unit58');
        assert.equal(deal.get('budgetUsd'),175000);
        assert.ok((await db.doc('investmentInquiries/'+deal.get('inquiryId')).get()).exists);
      }
    });
  });
}finally{await deleteApp(app)}
