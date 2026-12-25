// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { placesApi } from './placesApi.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
import { consoleMenu } from './consoleMenu.mjs';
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
  await batch.commit();
  const api = await placesApi({ db, auth: getAuth(app) });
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
    const menu = consoleMenu(p);
    const consoleTab = async (value) => {
      await open('consoles&role=admin');
      await menu
        .option('developers')
        .waitFor({ state: 'attached' });
      await menu.selectOption(value);
    };
    await consoleTab('verticals');
    await btn('Подключить · Рестораны').tap();
    await btn('Подключить · Рестораны').waitFor({ state: 'detached' });
    assert.equal(
      (await db.doc('catalogVerticals/restaurants').get()).get('group'),
      'experiences',
    );
    await p.locator('input[name=rate]').first().fill('10');
    await btn('Подключить · Цветы').tap();
    await btn('Подключить · Цветы').waitFor({ state: 'detached' });
    assert.equal(
      (await db.doc('catalogVerticals/flowers').get()).get('commissionRate'),
      0.1,
    );
    console.log('PASS admin enables restaurants and flowers');
    const common = {
      destinationId,
      ownerId: 'owner69',
      area: 'Kata',
      image: '/demo/c10.webp',
      approvalStatus: 'approved',
      description: 'Synthetic',
      priceAmount: 25,
      durationLabel: '2 hours',
      capacity: 6,
      highlights: [],
      customAttributes: {},
      managedByInHouseTeam: false,
    };
    for (const [id, verticalId, subcategory, pricingUnit] of [
      ['Bistro', 'restaurants', 'Seafood', 'per_person'],
      ['Petals', 'flowers', 'Bouquet delivery', 'per_visit'],
    ]) {
      await db
        .doc('catalogOfferings/' + id)
        .set({
          ...common,
          id,
          verticalId,
          subcategory,
          pricingUnit,
          title: id,
        });
    }
    await open('services&svc=flowers');
    await p.getByText('Petals', { exact: true }).first().waitFor();
    console.log('PASS flowers shelf');
    await open('experiences&exp=restaurants');
    // Directory restaurants carry the same button, so choose the supplier's own card.
    await p.locator('main article').filter({ hasText: 'Bistro' }).getByRole('button', { name: 'Запросить стол' }).first().tap();
    const form = p.locator('[data-place-request=table]');
    await form.getByRole('radio').nth(1).check();
    await form.locator('input[type=time]').fill('19:30');
    await form.getByRole('button', { name: 'Больше' }).tap();
    await form.getByRole('button', { name: 'Больше' }).tap();
    await form.getByRole('button', { name: 'Запросить стол' }).tap();
    await p.waitForURL(/\/r\/[\w-]{32}/);
    await p.getByText('Ждём ответа ресторана').waitFor();
    const requests = await db.collection('enquiries').where('serviceId','==','Bistro').get();
    assert.equal(requests.size, 1);
    const data = requests.docs[0].data();
    assert.equal(data.targetOwnerId, 'owner69');
    assert.equal(data.serviceId, 'Bistro');
    assert.equal(data.guests, 4);
    assert.match(data.message, /19:30/);
    assert.equal((await db.collection('invoices').get()).size, 0);
    console.log('PASS CRM table request without invoice');
    await open('home');
    await consoleTab('admin');
    p.on('dialog', (d) => d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    // The thread leads to the one place where the request is answered.
    await btn('Открыть запрос').first().tap();
    const desk = p.locator('[data-answer-desk]');
    await desk.getByRole('button', { name: 'Подтвердить 19:30' }).tap();
    await desk.getByRole('button', { name: 'Отменить', exact: true }).waitFor();
    assert.equal((await requests.docs[0].ref.get()).get('status'), 'scheduled');
    await desk.getByRole('button', { name: 'Отменить', exact: true }).tap();
    await desk.getByRole('button', { name: 'Отменить', exact: true }).waitFor({ state: 'detached' });
    assert.equal((await requests.docs[0].ref.get()).get('status'), 'closed');
    console.log('PASS confirmation and cancellation');
    for(const [verticalId,subcategory,unit] of [['restaurants','Seafood','per_person'],['flowers','Bouquet delivery','per_visit']]){
      if(verticalId==='restaurants'){
        await consoleTab('admin');
        await p.getByRole('button',{name:/^Впечатление/}).first().tap();
      }else{
        await consoleTab('verticals');
        await btn('Добавить услугу из каталога').first().tap();
      }
      const modal=p.getByRole('dialog');
      await modal.locator('#quick-title').fill('QA '+verticalId);
      await modal.getByLabel('Направление',{exact:true}).selectOption(verticalId);
      await modal.getByLabel('Район / марина').fill('Kata');
      await modal.getByLabel('Подкатегория').selectOption(subcategory);
      assert.equal(await modal.getByLabel('Единица цены').inputValue(),unit);
      await modal.locator('#quick-priceAmount').fill('35');
      await modal.locator('#quick-durationLabel').fill('2 hours');
      await modal.locator('#quick-capacity').fill('4');
      await modal.locator('#quick-description').fill('Test listing');
      await modal.locator('button[type=submit]').tap();
      await modal.getByRole('button',{name:'Опубликовать',exact:true}).tap();
      await modal.waitFor({state:'hidden'});
      const rows=await db.collection('catalogOfferings').where('title','==','QA '+verticalId).get();
      assert.equal(rows.size,1);
      assert.equal(rows.docs[0].get('approvalStatus'),'approved');
      console.log('PASS publish',verticalId);
    }
  }, undefined, { placesPort: api.port });
  await api.close();
} finally {
  await deleteApp(app);
}
