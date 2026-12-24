// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';
import { consoleMenu } from './consoleMenu.mjs';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
let inventory;
try {
  const db = getFirestore(app);
  const { inventoryAvailabilityHarness } = await tsImport('./inventoryAvailabilityHarness.ts', import.meta.url);
  inventory = await inventoryAvailabilityHarness(db);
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
    const guest='guest'+Date.now()+'@example.test'
    const g=await getAuth(app).createUser({email:guest,password,emailVerified:true})
    await login(guest)
    await open('services&svc=flowers');
    await p.getByText('Petals', { exact: true }).first().waitFor();
    console.log('PASS flowers shelf');
    await open('experiences&exp=restaurants');
    // Directory restaurants carry the same button, so choose the supplier's own card.
    await p.locator('main article').filter({ hasText: 'Bistro' }).getByRole('button', { name: 'Запросить столик' }).first().tap();
    await p.locator('input[type=time]').fill('19:30');
    await p.getByLabel('Число гостей', { exact: true }).fill('4');
    const checkedAvailability = p.waitForResponse(response => {
      const request = response.request();
      if (new URL(response.url()).pathname !== '/api/inventory/availability' || request.method() !== 'POST') return false;
      const body = request.postDataJSON();
      return body?.kind === 'range' && body.resource === 'Bistro';
    });
    await btn('Отправить запрос столика').tap();
    assert.equal((await checkedAvailability).status(), 200);
    await p.getByText(/Дождитесь подтверждения ресторана/).waitFor();
    const requests = await db.collection('enquiries').where('serviceId','==','Bistro').get();
    assert.equal(requests.size, 1);
    const data = requests.docs[0].data();
    assert.equal(data.targetOwnerId, 'owner69');
    assert.equal(data.serviceId, 'Bistro');
    assert.equal(data.guests, 4);
    assert.match(data.message, /19:30/);
    assert.equal((await db.collection('invoices').get()).size, 0);
    console.log('PASS CRM table request without invoice');
    assert.equal(data.userId,g.uid)
    const link=p.getByRole('link',{name:/Открыть переписку/}).first()
    await link.waitFor()
    const url=new URL(await link.getAttribute('href'),base)
    assert.equal(url.searchParams.get('thread'),requests.docs[0].id)
    await link.tap()
    await p.getByLabel('Ваш ответ').first().waitFor()
    assert.equal(new URL(p.url()).searchParams.get('thread'),requests.docs[0].id)
    console.log('PASS exact request thread from success')
    await login(email)
    await consoleTab('admin');
    p.on('dialog', (d) => d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    await btn('Подтвердить столик').first().tap();
    await btn('Отменить бронь столика').first().waitFor();
    assert.equal((await requests.docs[0].ref.get()).get('status'), 'scheduled');

    await login(guest)
    await p.goto(url.href)
    await p.getByText('Столик подтверждён',{exact:true}).first().waitFor()
    const input=p.getByLabel('Ваш ответ').first()
    await input.waitFor()
    await input.scrollIntoViewIfNeeded()
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.doesNotMatch(await p.locator('main').innerText(),/Table request/)
    await input.fill('Можно столик у окна?')
    await btn('Отправить').first().tap()
    await p.waitForFunction(()=>[...document.querySelectorAll('input')].some(e=>e.getAttribute('aria-label')==='Ваш ответ'&&!e.value))
    const messages=(await requests.docs[0].ref.get()).get('messages')
    assert.equal(messages.at(-1).text,'Можно столик у окна?')
    await p.reload()
    await p.getByText(/Можно столик у окна/).first().waitFor()
    console.log('PASS guest readback and follow-up persisted')
    await open('investments')
    const brief=p.locator('[data-buyer-brief]')
    await brief.locator('summary').tap()
    await brief.locator('[name=purpose]').selectOption('off_market')
    await brief.locator('[name=area]').fill('Kata')
    await brief.locator('[name=maximum]').fill('5400000')
    await brief.locator('[name=permission]').check()
    await brief.locator('button[type=submit]').tap()
    await brief.getByText('Запрос на подбор отправлен',{exact:true}).waitFor()
    const matching=(await db.collection('enquiries').where('userId','==',g.uid).get())
      .docs.filter(d=>d.get('buyerBrief'))
    assert.equal(matching.length,1)
    assert.deepEqual(matching[0].get('buyerBrief'),{area:'Kata',maxThb:5400000,contactAllowed:true,purpose:'off_market'})
    assert.equal(matching[0].get('enquiryType'),'purchase_inquiry')
    assert(!matching[0].get('targetOwnerId'))
    assert(!p.url().includes('Kata')&&!p.url().includes('5400000'))
    await brief.getByRole('link',{name:/Открыть переписку/}).tap()
    await p.getByLabel('Ваш ответ').first().waitFor()
    assert.equal(new URL(p.url()).searchParams.get('thread'),matching[0].id)
    console.log('PASS private buyer brief in a separate staff conversation')
    for(const [code,propertyId,amount] of [['H608','the-title-heritage-bang-tao','5,300,000'],['capri-managed','capri-residence-bang-tao','4,800,000']]){
      await open('investments&inv=resale')
      const card=p.locator('[data-managed-resale="'+code+'"]')
      await card.waitFor()
      await card.tap()
      const detail=p.locator('[data-managed-viewing="'+code+'"]')
      await detail.getByRole('button',{name:'Запросить просмотр'}).tap()
      await detail.getByText('Запрос на просмотр отправлен',{exact:true}).waitFor()
      const cases=(await db.collection('enquiries').where('propertyCode','==',code).get()).docs
      assert.equal(cases.length,1)
      const row=cases[0].data()
      assert.equal(row.propertyId,propertyId)
      assert.equal(row.enquiryType,'purchase_inquiry')
      assert.equal(row.userId,g.uid)
      assert(row.message.includes('THB '+amount)&&row.message.includes('Leasehold'))
      assert(!row.checkInDate&&!row.checkOutDate)
      await detail.getByRole('link',{name:/Открыть переписку/}).tap()
      await p.getByLabel('Ваш ответ').first().waitFor()
      assert.equal(new URL(p.url()).searchParams.get('thread'),cases[0].id)
      console.log('PASS resale unit → enquiry → correct thread',code)
    }
    // Withdrawal from the editorial portfolio is independent of a rental listing.
    await open('investments&inv=resale')
    const resale=p.locator('[data-managed-resale="H608"]')
    await resale.waitFor()
    const placements=db.doc('platformRegistries/projects_phuket')
    const withdraw=ids=>placements.set({id:placements.id,registryType:'taxonomies',updatedAt:new Date(),
      payload:{projects:{'the-title-heritage-bang-tao':{withdrawnResales:ids}}}},{merge:true})
    // The home is painted before the page subscribes, and the emulator can lose a write made in that
    // moment. Save again until it lands: a live page follows the next save, a dead one still fails here.
    const publish=async(ids,state)=>{
      for(let left=8;;left--){
        await withdraw(ids)
        try{return await resale.waitFor({state,timeout:5000})}catch(error){if(!left)throw error}
      }
    }
    await publish(['H608'],'detached')
    await p.locator('[data-managed-resale="capri-managed"]').waitFor()
    assert.equal((await db.collection('enquiries').where('propertyCode','==','H608').get()).size,1)
    await publish([],'visible')
    console.log('PASS withdraw and restore one resale without losing its enquiry')
    assert.equal((await db.collection('invoices').get()).size,0)
  }, undefined, {inventoryPort: Number(new URL(inventory.origin).port)});
} finally {
  try { await inventory?.close(); } finally { await deleteApp(app); }
}
