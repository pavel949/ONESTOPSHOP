// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import assert from 'node:assert/strict';
import { consoleMenu } from './consoleMenu.mjs';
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
    const menu=consoleMenu(p);
    const consoleTab=async value=>{await open('consoles&role=admin');await menu.option('developers').waitFor({state:'attached'});await menu.selectOption(value)};
    const common={destinationId,ownerId:'owner65',area:'Kata',image:'local://qa',approvalStatus:'approved',description:'Synthetic'};
    await db.doc('serviceProviders/clean65').set({...common,id:'clean65',name:'House QA',category:'cleaning',rating:0,priceRate:'$75',priceAmount:75,verifiedBadge:false});
    await db.doc('catalogVerticals/tours65').set({id:'tours65',slug:'tours65',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak'],attributeSchema:[],isActive:true,sortOrder:1,createdAt:new Date(),updatedAt:new Date()});
    await db.doc('catalogOfferings/kayak65').set({...common,id:'kayak65',title:'Kayak QA',verticalId:'tours65',subcategory:'Kayak',pricingUnit:'per_person',priceAmount:45,durationLabel:'2 hours',capacity:8,highlights:[],customAttributes:{},managedByInHouseTeam:false});
    await consoleTab('verticals');
    await p.getByText('Названия и порядок категорий витрины',{exact:true}).tap();
    await p.locator('input[name=ru]').fill('Чистый дом');
    await p.locator('select[name=art]').selectOption('home');
    await btn('Сохранить на витрине').tap();
    await p.getByText('Витрина обновлена').waitFor();
    await btn('Добавить недостающие категории в Firebase').tap();
    await p.getByText('Базовые категории сохранены').waitFor();
    const labels=(await db.doc('platformRegistries/storefrontLabels').get()).data().payload.labels;
    for(const [scope,id] of [['services','bikes'],['services','cars'],['experiences','diving'],['stays','rent_short'],['investments','new_builds']])
      assert.equal(labels[JSON.stringify([scope,0,id])].art,id);
    console.log('PASS Firestore category artwork and preservation');
    assert.equal((await db.doc('platformRegistries/storefrontLabels').get()).data().payload.labels['["services",0,"home"]'].ru,'Чистый дом');
    const edit=p.locator('details').filter({has:p.locator('input[name=title][value="QA Tours"]')}).last();
    await edit.locator('summary').first().tap();
    await edit.locator('input[name=titleRu]').first().fill('Каяки');
    await edit.locator('textarea[name=subs]').first().fill('Kayak\nSUP');
    await edit.getByRole('button',{name:'Сохранить изменения'}).first().tap();
    await edit.getByText('Сохранено',{exact:true}).first().waitFor();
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
    const batch66=db.batch();
    const testData=[
      ['wheels','mobility',['Scooters','Car Rental']],
      ['wellness_nature','experiences',['Spa','Golf Tee Times','Ethical Sanctuaries']],
      ['sea_programs','experiences',['Diving & Snorkeling','Island Excursions','Private Yachts']],
      ['shows_events','experiences',['Shows']],
      ['food_culture','experiences',['Dining']]
    ];
    for(const [id,group,subcategories] of testData){
      batch66.set(db.doc('catalogVerticals/'+id),{id,slug:id,title:id,group,description:'Demo',commissionRate:0.1,slaMinutes:20,subcategories,attributeSchema:[],isActive:true,sortOrder:1,createdAt:new Date(),updatedAt:new Date()});
      for(const [i,subcategory] of subcategories.entries()){
        const key=id+i;
        batch66.set(db.doc('catalogOfferings/'+key),{...common,id:key,title:subcategory+' QA',verticalId:id,subcategory,pricingUnit:'per_day',priceAmount:35,durationLabel:'day',capacity:2,highlights:[],customAttributes:{},managedByInHouseTeam:false});
      }
    }
    for(const category of ['transfer','visa','legal','tax','business']){
      batch66.set(db.doc('serviceProviders/'+category),{...common,id:category,name:category+' QA',category,rating:0,priceRate:'$75',priceAmount:75,verifiedBadge:false});
    }
    await batch66.commit();
    await open('services');
    const tree=p.getByRole('navigation',{name:'Каталог предложений'});
    await tree.getByRole('button',{name:'Байки',exact:true}).waitFor();
    await p.screenshot({path:'/tmp/bikes66.png',animations:'disabled'});
    await tree.getByRole('button',{name:'Байки',exact:true}).tap();
    await p.getByText('Scooters QA',{exact:true}).first().waitFor();
    assert.equal(await p.getByText('Car Rental QA',{exact:true}).count(),0);
    await btn('Оформить аренду').first().tap();
    await p.getByLabel('Количество дней').first().fill('3');
    assert.match(await p.getByTestId('rental-quote').innerText(),/105/);
    console.log('PASS scooter category and three-day rental amount');
    await p.evaluate(async()=>{const sdk=await import('/src/firebase.ts');await sdk.auth.signOut()});
    for(const [tab,category,title] of [['services','Чистый дом','House QA'],['services','Pet care','Dog walk QA'],['experiences','Каяки','Kayak QA']]){
      await open(tab);
      const nav=p.getByRole('navigation',{name:'Каталог предложений'});
      await nav.waitFor();
      await nav.getByRole('button').first().waitFor();
      if(category==='Чистый дом')await p.screenshot({path:'/tmp/services66.png',animations:'disabled'});
      if(tab==='experiences'){assert.equal(await p.getByText('Scooters QA',{exact:true}).count(),0);await p.screenshot({path:'/tmp/tours66.png',animations:'disabled'})}
      if(!await nav.getByRole('button',{name:category}).count())await nav.getByText(/Все категории/).tap();
      await p.getByRole('navigation',{name:'Каталог предложений'}).getByRole('button',{name:category}).tap();
      await p.getByText(title,{exact:true}).first().waitFor();
      await p.getByRole('link',{name:'Написать в WhatsApp',exact:true}).first().waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS guest',tab);
    }
    await p.getByRole('button',{name:/^Меню и/}).first().tap();
    await p.getByRole('button',{name:/Экстренная помощь · SOS/}).first().tap();
    await p.waitForURL(/\/phuket\/sos/);await p.locator('[data-sos-topic=border]').tap();await p.getByText('Попросите',{exact:false}).first().waitFor();
    assert.ok((await p.locator('main a[href^="tel:"]').count())>0);
    await open('situations&sit=arrival_everyday');
    for(const name of ['Аренда жилья на отпуск','Аренда авто к прилёту','Трансфер из аэропорта','Официальный Fast Track в аэропорту','Консультация по въезду после частых поездок'])
      await p.getByText(name,{exact:true}).first().waitFor();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('PASS emergency assistance links and arrival services');
  });
}finally{await deleteApp(app)}
