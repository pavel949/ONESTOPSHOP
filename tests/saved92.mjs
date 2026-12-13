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
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(45000);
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
  const batch=db.batch(), destinationId='phuket';
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  const common={destinationId,ownerId:'owner58',area:'Kata',image:'local://qa',approvalStatus:'approved',description:'Synthetic'};
  batch.set(db.doc('properties/rental60'),{...common,id:'rental60',title:'Rental QA',propertyCode:'RENT60',
    propertyClass:'condo',dealModes:['rent_long'],ownershipType:'freehold',minPricePerNight:0,minPricePerMonth:700,
    minSalePrice:0,projectedYield:0,occupancyRate:0,adr:0,rating:0,amenities:[],unitSummaries:[],managedByTeam:false});
  await batch.commit();
    await p.evaluate(()=>localStorage.setItem('osa_saved_homes',JSON.stringify(['rental60'])));
    await login(email);
    await open('stays');
    await p.getByText('Rental QA',{exact:true}).first().waitFor();
    await p.getByRole('button',{name:'Добавить в избранное',exact:true}).first().tap();
    await p.getByRole('button',{name:'Убрать из избранного',exact:true}).first().waitFor();
    await p.waitForFunction(async()=>{const sdk=await import('/src/firebase.ts');return !!sdk.auth.currentUser});
    const other=crypto.randomUUID()+'@example.test';
    const b=await getAuth(app).createUser({email:other,password,emailVerified:true});
    for(const [key,account] of [['A',email],['B',other],['A2',email]]){
      if(key!=='A'){
       await p.evaluate(async()=>{const sdk=await import('/src/firebase.ts');await sdk.auth.signOut()});
       if(key==='A2') await p.evaluate(()=>localStorage.clear());
       await login(account);
      }
      await open('crm-profile');
      const tab=p.getByRole('button',{name:/^Избранное \(/});
      await tab.waitFor();
      await p.waitForTimeout(900);
      console.log('SAVED',key,await tab.innerText(),await p.evaluate(async()=> (await import('/src/firebase.ts')).auth.currentUser.uid) === (key==='B'?b.uid:uid));
      await tab.tap();
      const title=p.getByText('Rental QA',{exact:true}).first();
      if(key==='B'){
        assert.equal(await title.count(),0);
        assert.equal(await tab.innerText(),'Избранное (0)');
      } else {
        await title.waitFor();
        assert.deepEqual((await db.doc('users/'+uid+'/favorites/phuket').get()).get('homes'),['rental60']);
        await p.getByText('Фото пока нет',{exact:true}).first().waitFor();
      }
    }
    console.log('PASS A saved, B isolated, A restored from Firestore without local cache');
  })
}finally{await deleteApp(app)}
