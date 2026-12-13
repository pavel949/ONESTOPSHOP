// Dedicated demo-onestop emulator. No browser access to external hosts.
import {mobileRun} from './mobileHarness.mjs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9595');
const app=initializeApp({projectId:'demo-onestop'});
try {
  const db=getFirestore(app);
  await db.doc('appMeta/seedState').set({seeded:true});
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(45000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('pageerror',e.name)});
    const open=async tab=>{
      await p.goto(base+'/?lang=ru&tab='+tab,{waitUntil:'domcontentloaded'});
      await p.locator('header button').first().waitFor({timeout:40000});
    };
    for(const i of [1,2,3]){
      const id='rent94'+i;
      await db.doc('properties/'+id).set({id,destinationId:'phuket',ownerId:'owner58',area:'Kata',image:'/demo/c15.webp',galleryImages:['/demo/c15.webp','/demo/c16.webp'],approvalStatus:'approved',description:'Synthetic',title:'Вилла '+i,propertyCode:'HOUSE94'+i,listingScope:'standalone',propertyClass:'villa',dealModes:i===3?['buy_new']:['rent_long'],ownershipType:'freehold',minPricePerNight:0,minPricePerMonth:i===3?0:700*i,minSalePrice:0,occupancyRate:0,adr:0,rating:0,amenities:i===1?['Pool']:[],unitSummaries:[],managedByTeam:false,bedrooms:i,areaSqm:120,coordinates:{lat:7.8+i/100,lng:98.3+i/100}});
    }
    for(const [i,status] of ['available','available','sold','reserved'].entries()){
      const id='unit94'+i;
      await db.doc('properties/rent943/unitTypes/'+id).set({id,propertyId:'rent943',ownerId:'owner58',unitCode:'A-50'+i,name:'Тип '+i,building:'A',floor:5,bedrooms:1,bathrooms:1,areaSqm:55,pricePerNight:0,pricePerMonth:0,salePrice:100000+i,availableCount:i<2?1:0,availabilityStatus:status,photos:['/demo/c16.webp']});
    }
    await open('stays');
    await p.locator('article').getByText('Вилла 1',{exact:true}).first().waitFor();
    for(const width of [390,1440,360,430,768,1024,1280,1920]){
      await p.setViewportSize({width,height:900});
      await p.waitForTimeout(350);
      await p.screenshot({path:'/tmp/'+process.env.PHASE+width+'.png'});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log(width,await p.evaluate(()=>document.documentElement.scrollWidth));
    }
    await p.setViewportSize({width:390,height:844});
    const button=name=>p.getByRole('button',{name,exact:true});
    const cards=p.locator('#marketplace-catalog article');
    await button('Бассейн').tap();
    assert.equal(await cards.count(),1);
    await button('2+ спальни').tap();
    await button('Показать все объекты').waitFor();
    await button('Показать все объекты').tap();
    assert.equal(await cards.count(),3);
    await button('2+ спальни').tap();
    assert.equal(await cards.count(),2);
    console.log('PASS filters');
    await button('На карте').tap();
    const map=p.getByRole('complementary',{name:'Карта результатов'});
    await map.getByRole('button',{name:'Вилла 3',exact:true}).tap();
    await map.getByRole('button',{name:'Открыть'}).tap();
    await button('Фото 2').tap();
    await button('Фото 1').tap();
    await p.screenshot({path:'/tmp/estate-detail94.png'});
    console.log('PASS map to gallery');
    await open('stays&project=rent943&view=projects');
    const board=p.getByRole('region',{name:'Наличие по этажам'});
    await board.waitFor();
    assert.ok(await board.getByRole('button',{name:/A-502/}).isDisabled());
    assert.ok(await board.getByRole('button',{name:/A-503/}).isDisabled());
    const second=board.getByRole('button',{name:/A-501/});
    await second.tap();
    assert.equal(await second.getAttribute('aria-pressed'),'true');
    await board.screenshot({path:'/tmp/board94.png'});
    console.log('PASS unit selection, reserved and sold disabled');
  })
}finally{await deleteApp(app)}
