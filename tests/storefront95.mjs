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
  for (const category of ['car','yacht']) {
    const id='qa-'+category;
    await db.doc('charters/'+id).set({
      id,category,destinationId:'phuket',ownerId:'qa-owner',approvalStatus:'approved',
      area:'Phuket',capacity:6,pricePerDay:420,pricePerWeek:2400,
      image:category==='car'?'/demo/p00.webp':'/demo/p08.webp',
      title:'QA '+category,specs:'Synthetic',description:'Synthetic'
    });
  }
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(45000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('pageerror',e.name)});
    const open=async tab=>{
      await p.goto(base+'/?lang=ru&tab='+tab,{waitUntil:'domcontentloaded'});
      await p.locator('header button').first().waitFor({timeout:40000});
    };
    for(const [tab,width] of [['services',360],['services&svc=flowers',390],['services&svc=auto_rental',1440],['experiences&exp=restaurants',1440],['experiences&exp=hub:yachts',1440]]){
      await p.setViewportSize({width,height:900});
      await open(tab);
      await p.locator('main h1').first().waitFor();
      const target=tab.includes('auto_rental')?'#fleet-qa-car':tab.includes('yachts')?'#fleet-qa-yacht':tab.includes('restaurants')?'[data-guide=dining] button.group':tab.includes('flowers')?'[data-guide=flowers] button.group':'.market-photos button';
      const card=p.locator(target).first();
      await card.waitFor();
      if (tab!=='services') await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await p.waitForTimeout(600);
      await p.getByRole('button',{name:/^Фильтры/}).first().click();
      await p.getByRole('button',{name:/К результатам/}).first().click();
      if(tab!=='services') await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await p.waitForTimeout(300);
      console.log(tab,await p.locator('main h1').allTextContents());
      await p.screenshot({path:'/tmp/s95'+tab.split('=').pop()+'.png'});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
  })
}finally{await deleteApp(app)}
