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
    await login(email)
    await open('become-partner&track=service_provider')
    const form=p.locator('#partner-form')
    await form.getByText(/После одобрения заявки/).waitFor()
    await form.getByRole('button',{name:'Вставить шаблон описания'}).tap()
    assert.match(await form.locator('textarea').inputValue(),/Услуга/)
    await form.locator('input[type=email]').fill(email)
    const fields=form.locator('input[type=text][required]')
    for(const [i,v] of ['Company QA','Demo QA','abc'].entries())await fields.nth(i).fill(v)
    await form.locator("textarea").fill("Demo service")
    await form.locator('[type=submit]').tap()
    await form.getByRole('alert').filter({hasText:/телефон/}).waitFor()
    await fields.nth(2).fill('+12025550123')
    await form.locator("textarea").fill("")
    await form.getByRole("button",{name:"Вставить шаблон описания"}).tap()
    await form.locator('[type=submit]').tap()
    await form.getByRole('alert').filter({hasText:/шаблон/}).waitFor()
    await form.locator('textarea').fill('Demo service')
    await form.locator('[type=submit]').tap()
    await form.getByText(/Заявка отправлена/).waitFor()
    await fields.first().fill('Company QA')
    assert.ok(await form.locator('[type=submit]').isDisabled())
    const rows=await db.collection('partnerAccounts').where('userId','==',uid).get()
    assert.equal(rows.size,1)
    const {createdAt,updatedAt,...args}=rows.docs[0].data()
    const ids=await p.evaluate(async args=>{
      const {submitPartnerApplication}=await import('/src/services/firestoreService.ts')
      return Promise.all([submitPartnerApplication(args),submitPartnerApplication(args)])
    },args)
    assert.deepEqual(ids,[args.id,args.id])
    assert.equal((await db.collection('partnerAccounts').where('userId','==',uid).get()).size,1)
    console.log('PASS supplier template, phone, duplicate, retry')
  })
}finally{await deleteApp(app)}
