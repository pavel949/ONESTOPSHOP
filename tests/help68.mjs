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
    await open('services');
    await p.locator('header.site-header').getByRole('button',{name:/^SOS$/}).first().tap();
    await p.waitForURL(/\/phuket\/sos/);
    const panel=p.locator('[data-sos-calls]');
    for(const number of ['1669','191','199','1155']){
      const link=panel.locator('a[href="tel:'+number+'"]');
      await link.waitFor();
      assert.ok(await link.evaluate(a=>a.getBoundingClientRect().top>=0&&a.getBoundingClientRect().bottom<=innerHeight));
    }
    await p.locator('[data-sos-topic=border]').tap();
    await p.waitForFunction(()=>{const r=document.querySelector('[data-sos-route] a[href="tel:1178"]:not([data-sos-calls] a)')?.getBoundingClientRect();return r&&r.top>=0&&r.bottom<=innerHeight});
    await p.waitForTimeout(800); // smooth scrolling to the steps
    await p.locator('[data-sos-route] summary').filter({hasText:'Аэропорт'}).tap();
    await p.locator('[data-sos-route] details').getByText(/Fast Track не влияет/).waitFor();
    await p.screenshot({path:'/tmp/help68.png'});
    console.log('PASS guest dial links and border guidance');
    await open('home');
    const hubs=p.getByRole('navigation',{name:'Маркетплейсы',exact:true});
    await hubs.waitFor();
    const hero=p.locator("form").filter({has:p.locator("#hero-search-query")});
    const scope=hero.locator("[data-search-mode]");
    await scope.tap();await p.locator("[data-mode=rent]").tap();
    await hero.getByRole("button",{name:"Купить",exact:true}).tap();
    await hero.getByRole("button",{name:"Купить",pressed:true,exact:true}).waitFor();
    await hero.getByRole("button",{name:"Арендовать",exact:true}).tap();
    await scope.tap();await p.locator("[data-mode=all]").tap();
    assert.equal(await hubs.getByRole('button').count(),4);
    await hubs.locator('img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
    await hubs.locator('..').screenshot({path:'/tmp/hub70.png'});
    for(const width of [360,390,430,768,1024,1280,1440,1920]){
      await p.setViewportSize({width,height:800});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await p.setViewportSize({width:360,height:740});
    const nav=p.getByRole('navigation',{name:'Быстрый выбор'});
    for(const [name,param,value] of [['Яхты и катамараны','exp','hub:yachts'],['Авто и байки','svc','auto_rental'],['Рестораны','exp','restaurants'],['Цветы','svc','flowers'],['Fast Track','svc','fast_track'],['Визы','svc','visa']]){
      await nav.getByRole('button',{name,exact:true}).tap();
      await p.waitForURL(url=>url.searchParams.get(param)===value);
      await p.goBack();
      await hubs.waitFor();
      console.log('PASS routing',value);
    }
    const categories=p.getByRole('navigation',{name:'Разделы каталога'});
    for(const [hub,name,param,value] of [['Аренда жилья','Посуточная аренда','reMode','rent_short'],['Аренда жилья','Новостройки','inv','new_builds'],['Аренда жилья','Вторичное жильё','inv','resale'],['Впечатления','Экскурсии','exp','hub:tours'],['Услуги','Юристы','svc','legal']]){
      await hubs.getByRole('button',{name:hub,exact:true}).tap();
      await p.locator('main aside summary').first().tap();
      await categories.getByRole('button',{name,exact:true}).tap();
      await p.waitForURL(url=>url.searchParams.get(param)===value);
      const path=new URL(p.url()).pathname;
      assert.ok(path.startsWith('/phuket/'));
      await p.goto(base+path+'?lang=ru');
      await p.locator('main aside summary').first().tap();
      await categories.getByRole('button',{name,exact:true,pressed:true}).waitFor();
      console.log('PASS deep link',path);
      await open('home');
    }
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
    await consoleTab('content');
    await p.getByRole('tab',{name:'Тексты сайта'}).tap();
    await p.getByLabel('Поиск по текстам сайта').fill('Stays');
    await p.locator('section[aria-label="Тексты сайта"] li button').filter({hasText:/Stays$/}).first().tap();
    await p.getByLabel('Français').fill('Locations de vacances QA');
    await btn('Сохранить').tap();
    await p.getByText(/Сохранено/).first().waitFor();
    await p.goto(base+'/?lang=fr&tab=stays');
    await p.locator('main h1').filter({hasText:'Locations de vacances QA'}).first().waitFor();
    console.log('PASS French interface override after reload');
    await consoleTab('content');
    await p.getByRole('tab',{name:'Тексты сайта'}).tap();
    const editor=p.locator('details').filter({has:p.getByText(/Витрины маркетплейсов ·/)}).last();
    await editor.locator('summary').first().tap();
    await editor.getByText('Тексты на двух языках').tap();
    await editor.getByLabel('Заголовок советов · RU').fill('Проверка публикации');
    await editor.getByLabel('Бассейн').uncheck();
    await editor.getByRole('button',{name:'Советы выше'}).tap();
    await editor.getByLabel('Лимит').selectOption('1');
    await editor.getByRole('button',{name:'Опубликовать витрину'}).tap();
    await editor.getByText('Изменения опубликованы').waitFor();
    await open('stays');
    await p.getByText('Проверка публикации',{exact:true}).waitFor();
    assert.equal(await btn('Бассейн').count(),0);
    assert.equal(await p.locator('section').filter({has:p.getByText('Проверка публикации',{exact:true})}).last().locator('button').count(),0);
    assert.equal((await db.doc('platformRegistries/storefront_phuket').get()).data().payload.stays.limit,1);
    console.log('PASS storefront settings publish and guest reload');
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
    await modal.locator('summary').filter({hasText:'Разобрать каталог'}).tap();
    await modal.getByLabel('Текст каталога').fill('Название: Прогулка\nРайон: Kata\nОписание: Один час\n---\nНазвание: Трансфер');
    await modal.getByText('По шаблону',{exact:true}).tap();
    await modal.getByText('Подставить данные в форму').first().tap();
    assert.equal(await modal.locator('#quick-title').inputValue(),'Прогулка');
    assert.equal(await modal.locator('#quick-description').inputValue(),'Один час');
    console.log('PASS multi-offer preview into listing');
  });
} finally {await deleteApp(app)}
