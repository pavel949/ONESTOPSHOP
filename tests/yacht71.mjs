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
  batch.set(db.doc('charters/qa-yacht'), {
    id: 'qa-yacht',
    category: 'yacht',
    destinationId,
    area: 'Phuket',
    ownerId: 'test-owner',
    title: 'QA Sail',
    capacity: 6,
    pricePerDay: 420,
    pricePerWeek: 2400,
    image: '',
    specs: 'QA',
    description: 'QA',
    approvalStatus: 'approved',
  });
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

    await open('experiences&exp=hub:yachts');
    const size = p.getByLabel('Количество гостей', {exact:true});
    const boat = p.locator('#fleet-qa-yacht');
    await boat.waitFor();
    await p.getByRole('button',{name:/^Фильтры/}).first().tap();
    await size.fill('7');
    await boat.waitFor({state:'detached'});
    await size.fill('6');
    await p.getByRole('button',{name:/К результатам/}).first().tap();
    await boat.waitFor();
    await boat.locator('summary').filter({hasText:'О судне'}).tap();
    await boat.locator('details p').filter({hasText:'QA'}).waitFor();
    const book = p
      .locator('#fleet-qa-yacht button')
      .filter({ hasText: 'Забронировать' });
    await book.tap();
    const guests = p.getByLabel('Гостей на борту');
    assert.equal(await guests.inputValue(),'6');
    await guests.fill('7');
    await p.getByText('Допустимо от 1 до 6 гостей.').waitFor();
    await guests.fill('4');
    await p.getByLabel('Желаемое время выхода').fill('09:30');
    const route = p.getByLabel('Пожелания по маршруту');
    await route.fill('QA route');
    await p
      .getByText('Допустимо от 1 до 6 гостей.')
      .waitFor({ state: 'hidden' });
    await btn('Закрыть чартер').tap();
    await route.waitFor({ state: 'hidden' });
    await book.tap();
    assert.equal(await route.inputValue(), '');
    assert.equal(await guests.inputValue(), '6');
    assert.equal(await p.getByLabel('Желаемое время выхода').inputValue(), '');
    console.log('PASS yacht capacity and clean reopen');
    const boatDoc=db.doc('charters/qa-yacht');
    const listing=(await boatDoc.get()).data();
    const registry=db.doc('platformRegistries/yachts_phuket');
    const terms={routes:['Sunset'],rates:{Sunset:20000},fuel:true,crew:true,conditions:'Day charter'};
    const publish=value=>registry.set({payload:{boats:{'qa-yacht':value}}});
    const day=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
    const check=()=>p.evaluate(async ({listing,date,terms})=>{
      const {freshYacht}=await import('/src/components/experienceRecheck.ts');
      return freshYacht(listing,date,3,terms,'Sunset',[]);
    },{listing,date:day(10),terms});
    await publish(terms);
    assert.equal(await check(),true);
    await publish({...terms,rates:{Sunset:21000}});
    assert.equal(await check(),false,'repriced route');
    await publish({...terms,fuel:false});
    assert.equal(await check(),false,'changed fuel terms');
    await publish(terms);
    const lock=db.doc('inventoryLocks/qa-yacht__'+day(11));
    await lock.set({date:day(11)});
    assert.equal(await check(),false,'middle day conflict');
    await lock.delete();
    await boatDoc.update({approvalStatus:'pending'});
    assert.equal(await check(),false,'withdrawn vessel');
    console.log('PASS fresh yacht rates, terms, middle-day conflict and withdrawal');
  });
} finally {
  await deleteApp(app);
}
