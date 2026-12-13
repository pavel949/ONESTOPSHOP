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
    await open('home')
    await p.locator('h1:visible').first().waitFor()
    for(const width of [390,1440,360,430,768,1024,1280,1920]){
     await p.setViewportSize({width,height:width<600?844:960})
     await p.waitForTimeout(550)
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     console.log(width,await p.evaluate(()=>document.documentElement.scrollWidth))
     await p.screenshot({path:'/tmp/oss-home93-'+width+'.png'})
    }
    await p.setViewportSize({width:360,height:844});
    const nav=p.getByRole("navigation",{name:"Быстрая навигация"});
    await nav.getByText("Поиск").tap();assert.equal(await p.evaluate(()=>document.activeElement.id),"hero-search-query");
    await p.locator(".intro-dates").tap(); await p.locator("input[type=date]").first().waitFor();
    await nav.getByText("Сообщения").tap();await p.waitForURL(u=>u.searchParams.get("tab")==="crm-profile"&&u.searchParams.get("section")==="enquiries");
    console.log("PASS focus, dates, messages");
    await open("home");
    await p.getByRole("button",{name:"Камала",exact:true}).tap();
    await p.getByRole("dialog").getByRole("heading",{name:/Камала/}).waitFor();
    console.log("PASS Kamala guide");
    await open("home");
    await p.getByRole("button",{name:"Планирую переезд",exact:true}).tap();
    await p.waitForURL(u=>u.searchParams.get("tab")==="situations"&&u.searchParams.get("sit")==="relocation_pmzh");
    console.log("PASS relocation");
    })
    }finally{await deleteApp(app)}
