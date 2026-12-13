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
    await login(email);
    const docs=async()=>{
      await open('crm-profile');
      await p.getByRole('button',{name:'Профиль'}).tap();
    };
    await docs();
    await p.getByRole('button',{name:'Обновить контактные данные'}).tap();
    const form=p.locator('form').filter({hasText:'Имя и фамилия'});
    const name=form.locator('input[type=text]').first();
    await name.waitFor();
    await form.locator('input[type=text]').nth(1).fill('Thailand');
    assert.ok(await form.locator("input").evaluateAll(xs=>xs.length>=4 && xs.every(x=>x.labels?.length)));
    await name.evaluate(el=>el.scrollIntoView({block:'center'}));
    await p.waitForTimeout(500);
    const save=form.getByRole('button',{name:'Сохранить',exact:true});
    await name.fill('   ');await save.tap();
    await p.waitForTimeout(450);
    assert.ok(await form.isVisible());
    await name.fill('QA Test User');
    const tel=form.locator('input[type=tel]');
    await tel.fill('abc');
    await save.tap();
    await form.locator('input[type=tel][aria-invalid=true]').waitFor();
    assert.notEqual((await db.doc('users/'+uid+'/private/profile').get()).get('phone'),'abc');
    await tel.fill('+1 202 555 0147');
    await save.tap();
    await p.getByText('Контактные данные сохранены.').waitFor();
    assert.equal((await db.doc('users/'+uid+'/private/profile').get()).get('phone'),'+12025550147');
    await docs();
    await p.getByText('+12025550147',{exact:true}).first().waitFor();
    console.log('PASS profile validation, private persistence and reload');
  })
} finally {await deleteApp(app)}
