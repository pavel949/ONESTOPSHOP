// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  await db.doc("appMeta/seedState").get(); // Wait for the emulator before starting the browser.
  const screenshots=join(tmpdir(),'market60');
  await mkdir(screenshots,{recursive:true});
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
        await p.getByRole('navigation',{name:'Подборки каталога'}).first().waitFor();
        await p.getByRole('button',{name:/^Все категории/}).first().tap();
        const catalog=p.getByRole('navigation',{name:'Каталог предложений'});
        await catalog.getByRole('button',{name:/Свернуть категории/}).waitFor();
        // Experiences uses a compact horizontal category row, services a photo grid.
        const categories=catalog.locator(tab==='services'?'.market-photos':'.overflow-x-auto').first();
        await categories.getByRole('button').first().waitFor();
        assert.ok(await categories.getByRole('button').count()>1);
        assert.ok(await categories.evaluate(el=>{
          const search=document.querySelector('.market-search');
          const quick=document.querySelector('.market-quick');
          return !!(search.compareDocumentPosition(quick)&Node.DOCUMENT_POSITION_FOLLOWING)
            && !!(quick.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING);
        }));
        const more=p.getByRole('button',{name:/Показать ещё.*Осталось/}).last();
        const total=3+Number((await more.innerText()).match(/Осталось\s+(\d+)/)?.[1]);
        assert.ok(total>=(tab==='services'?28:11),'published references disappeared');
        for(let count=3;count<total;count+=6){
          await more.tap();
          await cards.nth(count).waitFor();
          assert.equal(await cards.count(),Math.min(total,count+6));
        }
        assert.equal(await more.count(),0);
        await cards.nth(8).scrollIntoViewIfNeeded();
        await p.evaluate(()=>document.fonts.ready.then(()=>true));
        const position=await p.evaluate(()=>window.scrollY);
        await p.getByRole('button',{name:'myUNO',exact:true}).first().tap();
        await cards.first().waitFor({state:'hidden'});
        await p.goBack();
        await cards.nth(8).waitFor();
        await p.getByRole('button',{name:/Свернуть категории/}).first().waitFor()
        await p.waitForFunction(y=>Math.abs(window.scrollY-y)<35,position);
        assert.equal(await cards.count(),total);
        console.log('PASS progressive results and return',tab);
      }
      if(state==='empty'){
        // Phuket has a public enquiry directory even when there are no suppliers.
        if(tab==='services'){
          const directory=p.locator('[data-phuket-directory]');
          await directory.getByRole('heading',{name:/Подбор через консьержа/}).waitFor();
          await directory.getByText(/Цены указаны для ориентира/).waitFor();
          assert.ok(await directory.locator('[data-service-reference]').count()>0);
          assert.equal(await directory.getByRole('button',{name:/Забронировать|Оплатить/}).count(),0);
          await directory.getByRole('button',{name:'Уточнить условия'}).first().waitFor();
          const field=p.getByPlaceholder(/Найти услугу/);
          await field.fill('NoSuchListing61');
          await p.getByText(/Нет совпадений. Измените условия поиска/).waitFor();
          await p.getByRole('button',{name:'Сбросить поиск и фильтры'}).first().click();
          await directory.waitFor();
          assert.equal(await field.inputValue(),'');
        }else if(tab==='investments'){
          // Offline portfolio resales remain visible even without Firestore listings.
          await p.getByRole('button',{name:'Все объекты',exact:true}).tap();
          const offers=p.locator('[data-managed-resale]');
          await offers.first().waitFor();
          const search=p.getByPlaceholder('Название или ID');
          await search.fill('NoSuchListing61');
          await p.getByText(/Ничего не найдено. Попробуйте снять часть фильтров/).waitFor();
          assert.equal(await offers.count(),0);
          await p.getByRole('button',{name:'Сбросить фильтры',exact:true}).tap();
          await offers.first().waitFor();
          assert.equal(await search.inputValue(),'');
        }else{
          if(tab==='stays'){
            // The resort and managed apartments are visible even with no Firestore inventory.
            const resort=p.locator('[data-offer-card]').getByText('Layantara Villa Resort',{exact:true}).first();
            await resort.waitFor();
            const field=p.locator('form[data-market-search] input[type=search]').first();
            await field.fill('NoSuchListing61');
            await resort.waitFor({state:'hidden'});
            await p.getByText(/подходящих объектов нет/).first().waitFor();
            await field.fill('');
            await resort.waitFor();
          }else if(tab==='experiences'){
            // Reference experiences are real results, offered only via concierge.
            const trip=p.locator('[data-trip-directory]');
            await trip.getByRole('heading',{name:'Впечатления на Пхукете по запросу'}).waitFor();
            await trip.getByText(/Команда на Пхукете проверит цену и даты/).waitFor();
            await trip.getByText('Уточнить даты и цену',{exact:true}).first().waitFor();
            assert.ok(await trip.locator('[data-trip]').count()>8);
            assert.equal(await trip.getByRole('button',{name:/Оплатить|Забронировать/}).count(),0);
          }
        }
        assert.equal(await p.getByText(/^(Legal|Rental|Kayak|Assignment) QA$/).count(),0);
      }
      else await p.getByText(({services:"Legal QA",stays:"Rental QA",experiences:"Kayak QA",investments:"Assignment QA"})[tab],{exact:true}).first().waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS',tab,state);
      await p.screenshot({path:join(screenshots,tab+state+'.png'),fullPage:true,animations:'disabled'});
      if(state!=='published') return;
      const controls={
        services:[/Найти услугу/,'Legal QA'],
        experiences:[/Катамаран, гольф/,'Kayak QA'],
        investments:[/Название или ID/,'Assignment QA'],
        stays:[/Район, комплекс, код/,'Rental QA'],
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
        await p.getByRole('button',{name:/^Все категории/}).first().tap();
        const tree=p.getByRole('navigation',{name:'Каталог предложений'});
        const tap=async text=>{
          await tree.getByRole('button',{name:text}).tap();
        };
        if(tab==='services'){
          await tap(/Визы/);
          await card.waitFor({state:'hidden'});
          // Root categories now open dedicated niche pages.
          await p.goBack();
          await card.waitFor();
          if(!await tree.isVisible()) await p.getByRole('button',{name:/^Все категории/}).first().tap();
          await tap(/Юристы/);
          await p.waitForURL(/services\/legal/);
          const legal=p.locator('#provider-legal60');
          await legal.getByText('Консультация юриста',{exact:true}).waitFor();
          assert.equal(await p.locator('#provider-visa65').count(),0);
          // Single-choice legal niche omits redundant tree levels. Check both
          // subcategory and type against the searchable provider path instead.
          for(const term of ['Юридическая помощь','Консультация юриста']){
            await field.fill('NoSuchListing61');
            await legal.waitFor({state:'hidden'});
            await field.fill(term);
            await legal.waitFor();
          }
          await field.fill('');
        }else{
          await tree.getByRole('button',{name:/Свернуть категории/}).waitFor();
          await tap(/^QA Tours$/);
          await p.waitForURL(/[?&]shop=tours58(?:&|$)/);
          await p.reload();
          await p.getByRole('heading',{name:'QA Tours',exact:true}).first().waitFor();
          await tap(/Kayak/);
          await tap(/Программа/);
          await p.getByText('Alternative lesson58',{exact:true}).first().waitFor({state:'hidden'});
        }
        await card.waitFor();
        await p.getByRole('button',{name:'В избранное · '+title,exact:true}).first().tap();
        await p.getByRole('button',{name:'Только избранное',exact:true}).tap();
        await card.waitFor();
        await p.getByRole('button',{name:'Только избранное',exact:true}).tap();
        await p.getByRole('button',{name:'Цена до',exact:true}).filter({visible:true}).first().tap();
        await p.getByLabel(/^Максимальная цена за единицу, [A-Z]{3}$/).fill('1');
        await card.waitFor({state:'hidden'});
        await p.getByLabel(/^Максимальная цена за единицу, [A-Z]{3}$/).fill('');
        await card.waitFor();
        const quick=name=>p.getByRole('button',{name,exact:true}).filter({visible:true}).first();
        const district=p.locator('.market-quick details.catalog-facet').filter({has:p.getByText('Район',{exact:true})}).filter({visible:true}).first();
        await district.locator('summary').tap();
        const kata=district.getByRole('checkbox',{name:'Kata',exact:true});
        await kata.check();
        assert.ok(await kata.isChecked());
        await district.getByRole('button',{name:'Готово'}).tap();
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
        const done=p.getByRole('dialog').getByRole('button',{name:'Готово',exact:true});
        await done.tap();
        assert.equal(await size.isVisible(),false);
        await filters.tap();
        assert.equal(await size.inputValue(),'7-12');
        await done.tap();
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
  batch.set(db.doc('catalogVerticals/tours58'),{id:'tours58',slug:'tours58',title:'QA Tours',group:'experiences',description:'QA',commissionRate:0.1,slaMinutes:20,subcategories:['Kayak','Hiking'],attributeSchema:[],isActive:true,sortOrder:1});
  batch.set(db.doc('catalogOfferings/kayak58'),{...common,id:'kayak58',title:'Kayak QA',verticalId:'tours58',
    subcategory:'Kayak',pricingUnit:'per_person',priceAmount:45,durationLabel:'2 hours',capacity:8,highlights:[],customAttributes:{},managedByInHouseTeam:false});
  for(const [key,sub] of [['lesson58','Kayak'],['hike58','Hiking']]){
    batch.set(db.doc('catalogOfferings/'+key),{...common,id:key,title:'Alternative '+key,verticalId:'tours58',
      subcategory:sub,offerType:'lesson',pricingUnit:'per_person',priceAmount:50,durationLabel:'2 hours',capacity:8,highlights:[],customAttributes:{},managedByInHouseTeam:false});
  }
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
    await p.screenshot({path:join(screenshots,'picks63.png'),fullPage:true,animations:'disabled'});
    const tree=p.getByRole('navigation',{name:'Каталог предложений'});
    if(!await tree.getByRole('button',{name:'Ремонт',exact:true}).count()) await p.getByRole('button',{name:/^Все категории/}).first().tap();
    await tree.getByRole('button',{name:'Ремонт',exact:true}).tap();
    const repair=p.locator('#provider-repair63');
    await repair.getByText('Ремонт кондиционеров',{exact:true}).waitFor();
    const serviceSearch=p.getByPlaceholder(/Найти услугу/).first();
    for(const term of ['Кондиционеры','Ремонт кондиционеров']){
      await serviceSearch.fill('NoSuchListing61');
      await repair.waitFor({state:'hidden'});
      await serviceSearch.fill(term);
      await repair.waitFor();
    }
    await p.getByText('AC QA',{exact:true}).first().waitFor();
    assert.equal(await p.getByText('Legal QA',{exact:true}).count(),0);
    console.log('PASS recommendations, popularity and AC repair path');
  });
} finally {await deleteApp(app)}
