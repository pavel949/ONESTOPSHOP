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
  await db.doc("appMeta/seedState").get(); // Wait for the emulator before starting the browser.
  await mkdir('/tmp/market60',{recursive:true});
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(30000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('error',e.name)});
    const visit=async(tab,state)=>{
      await p.goto(base+'/?lang=ru&tab='+tab);
      await p.locator('main').waitFor();
      await p.locator('main h1').first().waitFor();

      if(state==='empty'&&['services','experiences'].includes(tab)){
        const cards=p.locator(tab==='services'?'[data-service-reference]':'[data-trip]');
        await cards.first().waitFor();
        assert.equal(await cards.count(),3);
        const order=await p.locator('.market-search,.market-quick,.market-photos').evaluateAll(nodes=>nodes.map(n=>[...n.classList].find(c=>c.startsWith('market-'))));
        assert.deepEqual(order,['market-search','market-quick','market-photos']);
        const total=tab==='services'?28:11;
        const more=p.getByRole('button',{name:/Показать ещё.*Осталось/}).last();
        for(let count=3;count<total;count+=6){
          await more.tap();
          await cards.nth(count).waitFor();
          assert.equal(await cards.count(),Math.min(total,count+6));
        }
        assert.equal(await more.count(),0);
        await cards.nth(8).scrollIntoViewIfNeeded();
        const position=await p.evaluate(()=>window.scrollY);
        await p.getByRole('button',{name:'OneStopShop',exact:true}).first().tap();
        await cards.first().waitFor({state:'hidden'});
        await p.goBack();
        await cards.nth(8).waitFor();
        await p.waitForFunction(y=>Math.abs(window.scrollY-y)<35,position);
        assert.equal(await cards.count(),total);
        console.log('PASS progressive results and return',tab);
      }
      if(state==='empty'){
        // Phuket has a public enquiry directory even when there are no suppliers.
        if(tab==='services'){
          const directory=p.locator('[data-phuket-directory]');
          await directory.getByRole('heading',{name:/Услуги на Пхукете по заявке/}).waitFor();
          await directory.getByText(/Цены указаны для ориентира/).waitFor();
          assert.ok(await directory.locator('[data-service-reference]').count()>0);
          assert.equal(await directory.getByRole('button',{name:/Забронировать|Оплатить/}).count(),0);
          await directory.getByRole('button',{name:'Уточнить условия'}).first().waitFor();
          const field=p.getByPlaceholder(/Найти услугу/);
          await field.fill('NoSuchListing61');
          await p.getByText(/нет услуг по вашему запросу/).waitFor();
          await p.getByRole('button',{name:'Показать все услуги'}).click();
          await directory.waitFor();
          assert.equal(await field.inputValue(),'');
        }else{
          const emptyCopy={stays:/здесь пока нет опубликованных объектов/,investments:/Объявлений о продаже не найдено/,experiences:/Пока нет предложений поставщиков в этом разделе/};
          await p.getByText(emptyCopy[tab]).first().waitFor();
          if(tab==='experiences'){
            const trip=p.locator('[data-trip-directory]');
            await trip.getByRole('heading',{name:/Впечатления на Пхукете/}).waitFor();
            assert.ok(await trip.locator('[data-trip]').count()>8);
            assert.equal(await trip.getByRole('button',{name:/Оплатить|Забронировать/}).count(),0);
          }
        }
        assert.equal(await p.getByText(/^(Legal|Rental|Kayak|Assignment) QA$/).count(),0);
      }
      else await p.getByText(({services:"Legal QA",stays:"Rental QA",experiences:"Kayak QA",investments:"Assignment QA"})[tab],{exact:true}).first().waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS',tab,state);
      await p.screenshot({path:'/tmp/market60/'+tab+state+'.png',fullPage:true,animations:'disabled'});
      if(state!=='published') return;
      const controls={
        services:[/Найти услугу/,'Legal QA'],
        experiences:[/Катамаран, гольф/,'Kayak QA'],
        investments:[/Название или ID/,'Assignment QA'],
        stays:[/Район или код/,'Rental QA'],
      };
      const [placeholder,title]=controls[tab];
      const field=p.getByPlaceholder(placeholder).first();
      const card=p.getByText(title,{exact:true}).first();
      await field.fill('NoSuchListing61');
      await card.waitFor({state:'hidden'});
      await field.fill(title.split(' ')[0]);
      await card.waitFor();
      await field.fill('');
      if(tab==='services'||tab==='experiences'){
        const tree=p.getByRole('navigation',{name:'Каталог предложений'});
        const tap=async text=>tree.getByRole('button',{name:text}).tap();
        if(tab==='services'){
          await tap(/Визы/);
          await card.waitFor({state:'hidden'});
          if(!await tree.getByRole('button',{name:'Юристы',exact:true}).count())await tap(/Все категории/);
          await tap(/Юристы/);
          await tap(/Юридическая помощь/);
          await tap(/Консультация юриста/);
        }else{
          await tree.getByRole('button',{name:/Все категории/}).waitFor();
          await tap(/QA Tours/);
          await tap(/Kayak/);
          await tap(/Программа/);
        }
        await card.waitFor();
        await p.getByRole('button',{name:'В избранное · '+title,exact:true}).first().tap();
        await p.getByRole('button',{name:'Только избранное',exact:true}).tap();
        await card.waitFor();
        await p.getByRole('button',{name:'Только избранное',exact:true}).tap();
        await p.getByRole('button',{name:'Цена до',exact:true}).filter({visible:true}).first().tap();
        await p.getByLabel('Максимальная цена за единицу, USD').fill('1');
        await card.waitFor({state:'hidden'});
        await p.getByLabel('Максимальная цена за единицу, USD').fill('');
        await card.waitFor();
        const quick=name=>p.getByRole('button',{name,exact:true}).filter({visible:true}).first();
        await quick('Район').tap();
        await p.getByLabel('Выберите район').selectOption('Kata');
        await card.waitFor();
        await quick('Сегодня').tap();
        await p.waitForTimeout(450);
        await card.waitFor();
        await quick('Сегодня').tap();
        console.log('PASS category, subcategory, type, saved, area, date and price',tab);
      }
      if(tab==='experiences'){
        await p.getByText('Фото пока нет',{exact:true}).first().waitFor();
        const size=p.getByLabel('Размер группы',{exact:true});
        const filters=p.getByRole('button',{name:/^Фильтры/});
        assert.equal(await size.isVisible(),false);
        await filters.tap();
        await size.selectOption('12+');
        await card.waitFor({state:'hidden'});
        await size.selectOption('7-12');
        await card.waitFor();
        const pricing=p.getByLabel('Формат оплаты',{exact:true});
        await pricing.selectOption('private_group');
        await card.waitFor({state:'hidden'});
        await pricing.selectOption('per_guest');
        await filters.tap();
        assert.equal(await size.isVisible(),false);
        await filters.tap();
        assert.equal(await size.inputValue(),'7-12');
        await filters.tap();
        await card.waitFor();
      }
      for(const width of [360,390,430,768,1024,1280,1440,1920]){
        await p.setViewportSize({width,height:850});
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tab+' '+width);
      }
      await p.setViewportSize({width:360,height:740});
      console.log('PASS search and eight widths',tab);
      await p.getByRole('link',{name:/Разместить предложение|Стать поставщиком/}).tap();
      await p.getByRole('button',{name:'Перейти к анкете'}).tap();
      const track=p.getByLabel('Направление партнёрства');
      assert.equal(await track.inputValue(),tab==='services'?'service_provider':tab==='experiences'?'experience_operator':'property_owner');
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS partner navigation',tab);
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
  batch.set(db.doc('serviceProviders/visa65'),{...common,id:'visa65',name:'Visa QA',category:'visa',rating:0,priceRate:'$75',priceAmount:75,verifiedBadge:false});
  batch.set(db.doc("serviceProviders/legal60"),{...common,id:"legal60",name:"Legal QA",category:"legal",rating:0,priceRate:"$75",priceAmount:75,verifiedBadge:false});
  batch.set(db.doc('properties/rental60'),{...common,id:'rental60',title:'Rental QA',propertyCode:'RENT60',
    propertyClass:'condo',dealModes:['rent_long'],ownershipType:'freehold',minPricePerNight:0,minPricePerMonth:700,
    minSalePrice:0,projectedYield:0,occupancyRate:0,adr:0,rating:0,amenities:[],unitSummaries:[],managedByTeam:false});
  await batch.commit();
    for(const tab of ['services','experiences','stays','investments'])await visit(tab,'published');
    await db.doc('serviceProviders/repair63').set({...common,id:'repair63',name:'AC QA',category:'cleaning',offerType:'ac_repair',rating:0,priceRate:'$65',priceAmount:65,verifiedBadge:false});
    await db.doc('reviews/review63').set({destinationId,targetType:'service',targetId:'legal60',referenceId:'ticket63',rating:5,comment:'QA',authorName:'Demo'});
    await p.goto(base+'/?lang=ru&tab=services');
    await p.getByRole('heading',{name:'Популярные предложения'}).waitFor();
    await p.getByRole('heading',{name:'Рекомендуем вам'}).waitFor();
    await p.screenshot({path:'/tmp/market60/picks63.png',fullPage:true,animations:'disabled'});
    const tree=p.getByRole('navigation',{name:'Каталог предложений'});
    if(!await tree.getByRole('button',{name:'Ремонт',exact:true}).count()) await tree.getByRole('button',{name:/Все категории/}).tap();
    for(const name of ['Ремонт','Кондиционеры','Ремонт кондиционеров']){
      await tree.getByRole('button',{name,exact:true}).tap();
    }
    await p.getByText('AC QA',{exact:true}).first().waitFor();
    assert.equal(await p.getByText('Legal QA',{exact:true}).count(),0);
    console.log('PASS recommendations, popularity and AC repair path');
  });
} finally {await deleteApp(app)}
