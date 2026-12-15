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
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
  const common = {
    destinationId,
    ownerId: 'owner58',
    area: 'Kata',
    image: 'local://qa',
    approvalStatus: 'approved',
    description: 'Synthetic',
  };
  batch.set(db.doc('catalogVerticals/tours58'), {
    id: 'tours58',
    slug: 'tours58',
    title: 'QA Tours',
    group: 'experiences',
    description: 'QA',
    commissionRate: 0.1,
    slaMinutes: 20,
    subcategories: ['Kayak'],
    attributeSchema: [],
    isActive: true,
    sortOrder: 1,
  });
  for (const id of ['kayak58', 'kayak59'])
    batch.set(db.doc('catalogOfferings/' + id), {
      ...common,
      id,
      title: id,
      verticalId: 'tours58',
      subcategory: 'Kayak',
      pricingUnit: 'per_person',
      priceAmount: 45,
      durationLabel: '2 hours',
      capacity: 8,
      highlights: [],
      customAttributes: {},
      managedByInHouseTeam: false,
    });
  for (const category of ['car', 'yacht']) {
    const id = 'fleet100' + category;
    batch.set(db.doc('charters/' + id), {
      ...common,
      id,
      category,
      title: id,
      image: category === 'car' ? '/demo/p00.webp' : '/demo/p08.webp',
      pricePerDay: 100,
      pricePerWeek: 650,
      capacity: 6,
      specs: 'QA',
    });
  }
  await batch.commit();
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(45000);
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
    await open('experiences');
    const bag = p.getByLabel('Ваш маршрут', { exact: true });
    for (const id of ['kayak58', 'kayak59']) {
      await p
        .locator('article')
        .filter({ hasText: id })
        .getByText('Забронировать', { exact: true })
        .click();
      await p.getByText('Добавить в корзину', { exact: true }).click();
      await bag.getByText(id, { exact: true }).waitFor();
      await bag.getByText('kayak58', { exact: true }).waitFor();
      await p.getByLabel('Закрыть корзину').click();
      await bag.waitFor({ state: 'hidden' });
    }
    for (const [tab, placeholder, category] of [
      ['services', /Найти услугу/, 'car'],
      ['experiences', /Катамаран, гольф/, 'yacht'],
    ]) {
      await open(tab);
      await p.getByPlaceholder(placeholder).first().fill('NoMatch100');
      await p
        .locator('[data-discover]')
        .getByText('fleet100' + category, { exact: true })
        .click();
      await p.getByText('Добавить в корзину', { exact: true }).click();
      await bag.getByText('fleet100' + category, { exact: true }).waitFor();
      await p.getByText('Сохраняем корзину…').waitFor({ state: 'hidden' });
      await p.getByLabel('Закрыть корзину').click();
      await bag.waitFor({ state: 'hidden' });
      console.log('PASS related and cart', category);
    }
    await p.getByLabel('Корзина, позиций — 4').first().click();
    await p.getByText('Сохраняем корзину…').waitFor({ state: 'hidden' });
    assert.equal(
      (await db.doc('users/' + uid + '/cart/current').get()).data().lines
        .length,
      4,
    );
    await open('home');
    await p.getByLabel('Корзина, позиций — 4').first().click();
    await bag.getByText('kayak59', { exact: true }).waitFor();
    console.log('PASS multi-item cart and reload');
    const client = await import('firebase/app');
    const auth = await import('firebase/auth');
    const fs = await import('firebase/firestore');
    const second = client.initializeApp(
      { projectId: 'demo-onestop', apiKey: 'demo' },
      'second-cart',
    );
    try {
      const other = auth.getAuth(second),
        store = fs.getFirestore(second);
      auth.connectAuthEmulator(other, 'http://127.0.0.1:9595', {
        disableWarnings: true,
      });
      fs.connectFirestoreEmulator(store, '127.0.0.1', 8585);
      const email2 = crypto.randomUUID() + '@example.test';
      await getAuth(app).createUser({
        email: email2,
        password,
        emailVerified: true,
      });
      const login2 = await auth.signInWithEmailAndPassword(
        other,
        email2,
        password,
      );
      const ref = fs.doc(store, 'users', uid, 'cart', 'current');
      await assert.rejects(fs.getDocFromServer(ref), {
        code: 'permission-denied',
      });
      await assert.rejects(fs.deleteDoc(ref), { code: 'permission-denied' });
      const own = fs.doc(store, 'users', login2.user.uid, 'cart', 'current');
      await assert.rejects(
        fs.setDoc(own, {
          lines: Array(11).fill('test'),
          updatedAt: fs.serverTimestamp(),
        }),
        { code: 'permission-denied' },
      );
      assert.equal((await fs.getDocFromServer(own)).exists(), false);
      console.log('PASS cart isolation and limit');
    } finally {
      await client.deleteApp(second);
    }
    await db.doc('admins/' + uid).set({ active: true });
    await open('consoles&role=admin');
    const menu = p.getByLabel('Выберите раздел консоли');
    await menu
      .locator('option[value=developers]')
      .waitFor({ state: 'attached' });
    await menu.selectOption('crm')
    await p.waitForURL(/desk=crm/)
    await menu.selectOption('tasks')
    await p.waitForURL(/desk=tasks/)
    await p.goBack()
    await p.waitForFunction(()=>document.querySelector('select[aria-label="Выберите раздел консоли"]')?.value==='crm')
    await p.goForward()
    await p.waitForFunction(()=>document.querySelector('select[aria-label="Выберите раздел консоли"]')?.value==='tasks')
    await p.reload()
    await menu.locator('option[value=developers]').waitFor({state:'attached'})
    assert.equal(await menu.inputValue(),'tasks')
    const values = await menu
      .locator('option')
      .evaluateAll((list) => list.map((o) => o.value));
    for (const value of values) {
      await p.setViewportSize({ width: 360, height: 840 });
      await menu.selectOption(value);
      if (value === 'developers') {
        await p.getByText('+ Застройщик', { exact: true }).click();
        await p.getByLabel('Название', { exact: true }).fill('QA');
        await p
          .getByLabel('Название', { exact: true })
          .scrollIntoViewIfNeeded();
      }
      for (const width of [360, 1440]) {
        await p.setViewportSize({ width, height: 840 });
        await p.waitForTimeout(450);
        await p.screenshot({ path: '/tmp/admin99-' + value + width + '.png' });
        if (
          await p.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
        ) {
          console.log('overflow', value, width);
          process.exitCode = 1;
        }
      }
      console.log('checked', value);
    }
  });
} finally {
  await deleteApp(app);
}
