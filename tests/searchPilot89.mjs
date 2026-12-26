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
    const trip=process.env.PILOT_TRIP==='1';
    async function search(){
      await open('experiences');
      await p.getByLabel('Поиск впечатлений',{exact:true}).fill(trip?'Рача-Яй':'QA89 unique');
      const panel=p.locator(trip?'[data-trip=hkt_trip_diving] [data-assistance]':'[data-assistance]');
      await panel.locator(trip?'button[data-offer-action]':'summary').tap();
      return panel;
    }
    const guest=await search();
    const url=new URL(await guest.getByRole('link',{name:/WhatsApp/}).getAttribute('href'));
    assert.equal(url.hostname,'wa.me');
    assert.match(url.searchParams.get('text'),trip?/hkt_trip_diving/:/QA89 unique/);
    assert.equal((await db.collection('enquiries').get()).size,0);
    console.log('PASS guest draft carries search, no enquiry created');
    await login(email);
    const panel=await search();
    await panel.getByRole('button',{name:trip?/Вставить вопрос/:/Вставить запрос/}).tap();
    await panel.getByRole('button',{name:trip?/Отправить запрос/:/Отправить заявку на подбор/}).tap();
    await p.getByText(/Заявка на подбор отправлена/).waitFor();
    const rows=await db.collection('enquiries').where('userId','==',uid).get();
    assert.equal(rows.size,1);
    assert.equal(rows.docs[0].get('destinationId'),destinationId);
    if(trip) assert.match(rows.docs[0].get('subjectTitle'),/hkt_trip_diving/);
    else assert.match(rows.docs[0].get('message'),/QA89 unique/);
    await p.getByRole('link',{name:'Открыть личный кабинет'}).tap();
    await p.waitForURL(/tab=crm-profile/);
    console.log('PASS 360px search, signed request, one CRM entry, account navigation');
    await p.locator('header button').first().waitFor();
    const managerEmail='manager'+Date.now()+'@example.test';
    const manager=await getAuth(app).createUser({email:managerEmail,password,emailVerified:true});
    await db.doc('admins/'+manager.uid).set({active:true});
    await login(managerEmail);
    await open('consoles&role=admin');
    const inbox=p.getByRole('region',{name:'Очередь ответов'});
    await inbox.getByRole('searchbox').fill(rows.docs[0].id);
    await inbox.locator('summary').tap();
    const response='Уточните, пожалуйста, удобное время.';
    await inbox.getByRole('textbox').fill(response);
    await inbox.getByRole('button',{name:'Ответить клиенту'}).tap();
    await inbox.locator('details').waitFor({state:'detached'});
    const updated=await rows.docs[0].ref.get();
    assert.equal(updated.get('status'),'replied');
    assert.equal(updated.get('messages').at(-1).text,response);
    console.log('PASS admin finds and answers request on mobile, reply persisted');
  });
} finally {await deleteApp(app)}
