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
  batch.set(db.doc('admins/'+uid),{uid});
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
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
    const menu=p.locator('select[aria-label*="консоли"]');
    const consoleTab=async value=>{await open('consoles&role=admin');await menu.locator('option[value=developers]').waitFor({state:'attached'});await menu.selectOption(value)};
    const common={destinationId,ownerId:'owner65',area:'Kata',image:'local://qa',approvalStatus:'approved',description:'Synthetic'};
    await db.doc('serviceProviders/clean65').set({...common,id:'clean65',name:'House QA',category:'cleaning',rating:0,priceRate:'$75',priceAmount:75,verifiedBadge:false});
    await db.doc('catalogVerticals/tours65').set({id:'tours65',slug:'tours65',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak'],attributeSchema:[],isActive:true,sortOrder:1,createdAt:new Date(),updatedAt:new Date()});
    await db.doc('catalogOfferings/kayak65').set({...common,id:'kayak65',title:'Kayak QA',verticalId:'tours65',subcategory:'Kayak',pricingUnit:'per_person',priceAmount:45,durationLabel:'2 hours',capacity:8,highlights:[],customAttributes:{},managedByInHouseTeam:false});
    await consoleTab('verticals');
    await p.getByText('Названия и порядок категорий витрины',{exact:true}).tap();
    await p.locator('input[name=ru]').fill('Чистый дом');
    await btn('Сохранить на витрине').tap();
    await p.getByText('Витрина обновлена').waitFor();
    assert.equal((await db.doc('platformRegistries/storefrontLabels').get()).data().payload.labels['["services",0,"home"]'].ru,'Чистый дом');
    await p.getByText('Изменить вертикаль',{exact:true}).first().tap();
    await p.locator('input[name=titleRu]').first().fill('Каяки');
    await p.locator('textarea[name=subs]').first().fill('Kayak\nSUP');
    await btn('Сохранить изменения').first().tap();
    await p.getByText('Сохранено',{exact:true}).first().waitFor();
    assert.deepEqual((await db.doc('catalogVerticals/tours65').get()).data().subcategories,['Kayak','SUP']);
    console.log('PASS admin vertical and shelf persist');
    const creation=p.locator('form').filter({has:btn('Создать и активировать')});
    await creation.locator('input').first().fill('Pet care');
    await creation.locator('select').selectOption('services');
    await creation.locator('input[type=text]').nth(1).fill('Dog walking');
    await creation.locator('textarea').fill('Test service');
    await btn('Создать и активировать').tap();
    await btn('Добавить услугу из каталога').first().tap();
    const modal=p.getByRole('dialog');
    await modal.locator('#quick-title').fill('Dog walk QA');
    await modal.getByLabel('Направление',{exact:true}).selectOption('pet_care');
    await modal.getByLabel('Район / марина').fill('Kata');
    await modal.getByLabel('Подкатегория').selectOption('Dog walking');
    await modal.getByLabel('Единица цены').selectOption('per_visit');
    await modal.locator('#quick-priceAmount').fill('30');
    await modal.locator('#quick-durationLabel').fill('1 hour');
    await modal.locator('#quick-capacity').fill('1');
    await modal.locator('#quick-description').fill('Synthetic dog walk');
    await modal.locator('button[type=submit]').tap();
    await modal.getByRole('button',{name:'Опубликовать',exact:true}).tap();
    await modal.waitFor({state:'hidden'});
    const rows=await db.collection('catalogOfferings').where('verticalId','==','pet_care').get();
    assert.equal(rows.size,1);
    assert.equal(rows.docs[0].get('approvalStatus'),'approved');
    console.log('PASS admin creates vertical and publishes service');
    await p.evaluate(async()=>{const sdk=await import('/src/firebase.ts');await sdk.auth.signOut()});
    for(const [tab,category,title] of [['services','Чистый дом','House QA'],['services','Pet care','Dog walk QA'],['experiences','Каяки','Kayak QA']]){
      await open(tab);
      await p.getByRole('navigation',{name:'Каталог предложений'}).getByRole('button',{name:category}).tap();
      await p.getByText(title,{exact:true}).first().waitFor();
      await p.getByRole('link',{name:'Написать нам',exact:true}).first().waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS guest',tab);
    }
    await p.getByRole('button',{name:/Особые ситуации →/}).first().tap();
    await p.getByText('Сложности на границе?',{exact:true}).waitFor();
    assert.ok((await p.locator('main a[href^="tel:"]').count())>0);
    await open('situations&sit=arrival_everyday');
    for(const name of ['Аренда жилья на отпуск','Аренда авто к прилёту','Трансфер из аэропорта','Официальный Fast Track в аэропорту','Консультация по въезду после частых поездок'])
      await p.getByText(name,{exact:true}).first().waitFor();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS emergency assistance links and arrival services');
  });
}finally{await deleteApp(app)}
