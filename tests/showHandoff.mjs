// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const db = getFirestore(app);
  const email = 'qa' + Date.now() + '@example.test',
    password = crypto.randomUUID();
  const { uid } = await getAuth(app).createUser({
    email,
    password,
    emailVerified: true,
  });
  const batch = db.batch(),
    destinationId = 'phuket';
  batch.set(db.doc('admins/' + uid), { uid });
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
  const day=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  const slot=day+' 19:30',unavailable=day+' 21:00';
  batch.set(db.doc('catalogVerticals/shows_events'),{
    id:'shows_events',slug:'shows_events',group:'experiences',title:'Shows',isActive:true,sortOrder:1,
    commissionRate:0.12,attributeSchema:[],subcategories:['Cultural Shows']
  });
  batch.set(db.doc('catalogOfferings/qa-show'),{
    id:'qa-show',destinationId,ownerId:'owner-show',area:'Kata',image:'/demo/c09.webp',approvalStatus:'approved',
    verticalId:'shows_events',subcategory:'Cultural Shows',title:'QA Show',description:'Synthetic',
    priceAmount:25,pricingUnit:'per_person',durationLabel:'1 hour',capacity:6,
    highlights:[],customAttributes:{},managedByInHouseTeam:false
  });
  batch.set(db.doc('platformRegistries/tour_programs_phuket'),{payload:{programs:{'qa-show':{
    departures:[slot,unavailable],tickets:[slot+'|Standard|25|0',slot+'|VIP|40|3',unavailable+'|VIP|40|0']
  }}}});
  await batch.commit();
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(18000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('pageerror', e.name);
    });
    const open = async (tab) => {
      await p.goto(base + '/?lang=ru&tab=' + tab, {
        waitUntil: 'domcontentloaded',
      });
      await p.locator('header button').first().waitFor({ timeout: 40000 });
    };
    await open('home');
    const login = async (email) =>
      p.evaluate(
        async ({ email, password }) => {
          const sdk = await import('/src/firebase.ts');
          if (sdk.auth.emulatorConfig?.port !== 9595)
            throw Error('Expected local emulator');
          await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
        },
        { email, password },
      );
    await login(email);
    const btn = (name) => p.getByRole('button', { name, exact: true });

    await open('experiences&exp=shows_events');
    const card=p.locator('#offer-qa-show');
    await card.getByRole('button',{name:/19:30/}).tap();
    assert.equal(await card.getByRole('button',{name:/21:00/}).count(),0);
    assert.equal(await p.getByLabel('Время начала',{exact:false}).first().inputValue(),'19:30');
    assert.equal(await p.getByLabel('Время начала',{exact:false}).first().locator('option',{hasText:'21:00'}).count(),0);
    const ticket=p.locator('select').filter({has:p.locator('option',{hasText:'Standard'})}).last();
    assert.ok(await ticket.locator('option',{hasText:'Standard'}).isDisabled());
    await ticket.selectOption({index:2});
    await p.getByLabel('Число гостей',{exact:true}).fill('2');
    await btn('Запросить билеты').tap();
    await p.getByText(/Дождитесь подтверждения организатора/).first().waitFor();
    const requests=await db.collection('enquiries').where('serviceId','==','qa-show').get();
    assert.equal(requests.size,1);
    const data=requests.docs[0].data();
    assert.equal(data.guests,2);
    assert.equal(data.targetOwnerId,'owner-show');
    assert.equal(data.checkInDate,day);
    assert.match(data.message,/VIP.*80 USD.*19:30/);
    assert.equal((await db.collection('invoices').get()).size,0);
    console.log('PASS ticket class and time handoff, request only');
  });
} finally {
  await deleteApp(app);
}
