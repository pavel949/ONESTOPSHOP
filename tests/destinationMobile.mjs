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
  const batch=db.batch();
  batch.set(db.doc('admins/'+uid),{uid});
  batch.set(db.doc('appMeta/seedState'),{seeded:true});
  await batch.commit();
  await mobileRun(async(p,base)=>{
    p.setDefaultTimeout(18000);
    p.on('pageerror',e=>{process.exitCode=1;console.log('pageerror',e.name)});
    const open=async tab=>{
      await p.goto(base+'/?lang=en&tab='+tab,{waitUntil:'domcontentloaded'});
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
    await open('destination-config');
    await btn('Save Policy Changes').waitFor();
    assert.equal(await p.getByLabel('Local currency',{exact:true}).inputValue(),'THB');
    await p.getByLabel('Minimum nights, if applicable').fill('9');
    await p.getByRole('combobox',{name:'Short-term rentals'}).selectOption('restricted');
    await p.getByLabel('Rental regulations reference').fill('https://example.test/fixture');
    await p.getByLabel('Display currencies, comma separated').fill('THB,USD,EUR');
    await btn('Add regional partner').click();
    await p.getByLabel('Name',{exact:true}).last().fill('Synthetic regional partner');
    await btn('Save Policy Changes').click();
    await p.getByText(/updated successfully/).first().waitFor();
    const saved = (await db.doc('destinations/phuket').get()).data();
    assert.equal(saved.policy.str.minimumNights,9);
    assert.deepEqual(saved.policy.payments.presentment,['THB','USD','EUR']);
    assert.equal(saved.partners.at(-1).name,'Synthetic regional partner');
    assert.ok(saved.visas.length>0);
    await open('destination-config');
    await btn('Remove Synthetic regional partner').waitFor();
    assert.equal(await p.getByLabel('Minimum nights, if applicable').inputValue(),'9');
    console.log('PASS mobile Phuket policy save and reload');
  });
} finally {await deleteApp(app)}
