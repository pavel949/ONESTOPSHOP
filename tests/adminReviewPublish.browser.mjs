// Staging-equivalent acceptance, isolated local Auth/Firestore and actual admin/guest browser.
// Never point this test at a hosted project.
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { mobileRun } from './mobileHarness.mjs';
import { consoleMenu } from './consoleMenu.mjs';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
const db = getFirestore(app);
const auth = getAuth(app);

try {
  const stamp = Date.now();
  const password = crypto.randomUUID();
  const adminEmail = 'catalogadmin' + stamp + '@example.test';
  const guestEmail = 'catalogguest' + stamp + '@example.test';
  const { uid } = await auth.createUser({ email: adminEmail, password, emailVerified: true });
  await auth.createUser({ email: guestEmail, password, emailVerified: true });
  const serviceName = 'Catalog Review Legal ' + stamp;
  const liveService = 'Catalog Live Legal ' + stamp;
  const experienceName = 'Catalog Review Restaurant ' + stamp;
  const liveExperience = 'Catalog Live Restaurant ' + stamp;
  const baselineService = 'Catalog Baseline Legal ' + stamp;
  const baselineExperience = 'Catalog Baseline Restaurant ' + stamp;

  const batch = db.batch();
  batch.set(db.doc('admins/' + uid), { active: true, uid });
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
  batch.set(db.doc('users/' + uid + '/private/profile'), {
    id: 'profile', userId: uid, email: adminEmail, name: 'QA Admin', currentRole: 'admin', activeRoles: ['tourist', 'admin'],
  });
  batch.set(db.doc('catalogVerticals/restaurants'), {
    id: 'restaurants', slug: 'restaurants', group: 'experiences', title: 'Restaurants', titleRu: 'Рестораны',
    description: 'Synthetic restaurant category', subcategories: ['Seafood'], commissionRate: 0,
    slaMinutes: 30, sortOrder: 5, isActive: true, attributeSchema: [],
  });
  const common = { destinationId: 'phuket', ownerId: uid, area: 'Kata', approvalStatus: 'approved',
    priceAmount: 100, description: 'Synthetic local acceptance', createdAt: new Date(), updatedAt: new Date() };
  batch.set(db.doc('serviceProviders/baseline-review-service'), { ...common, id: 'baseline-review-service',
    name: baselineService, nameRu: baselineService, category: 'legal', rating: 0, priceRate: '$100 / Package', verifiedBadge: true });
  batch.set(db.doc('catalogOfferings/baseline-review-experience'), { ...common, id: 'baseline-review-experience',
    title: baselineExperience, titleRu: baselineExperience, verticalId: 'restaurants', subcategory: 'Seafood',
    image: '/demo/c10.webp', durationLabel: '1 hour', capacity: 6, pricingUnit: 'per_person',
    highlights: [], customAttributes: {}, managedByInHouseTeam: true });
  await batch.commit();

  async function rows(collection, field, name) { return db.collection(collection).where(field, '==', name).get(); }
  async function read(collection, field, name, status) {
    const docs = await rows(collection, field, name);
    assert.equal(docs.size, 1, name + ' must exist exactly once');
    const row = docs.docs[0];
    assert.equal(row.get('approvalStatus'), status, name);
    assert.equal(row.get('ownerId'), uid);
    assert.equal(row.get('destinationId'), 'phuket');
    assert.equal(row.get('priceAmount'), 135);
    if (collection === 'serviceProviders') assert.equal(row.get('verifiedBadge'), status === 'approved');
    else assert.equal(row.get('managedByInHouseTeam'), true);
    return row.id;
  }

  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(60000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const open = async tab => {
      await p.goto(base + '/?lang=ru&dest=phuket&tab=' + tab, { waitUntil: 'domcontentloaded' });
      await p.locator('header button').first().waitFor();
    };
    const login = async email => {
      await open('home');
      await p.evaluate(async ({email, password}) => {
        const sdk = await import('/src/firebase.ts');
        if (sdk.auth.emulatorConfig?.port !== 9595) throw Error('Expected local emulator');
        await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
      }, {email,password});
    };
    const admin = async () => {
      await open('consoles&role=admin');
      await consoleMenu(p).selectOption('listings');
      await p.locator('[data-listing-desk]').getByRole('button', {name:'Добавить', exact:true}).click();
    };
    const modal = () => p.getByRole('dialog');
    const pending = 'На модерацию';
    const publish = 'Опубликовать';

    async function createService(name, reviewOnly) {
      await admin();
      await p.getByRole('button', {name:/^Услуга Fast Track/}).click();
      const m = modal();
      await m.locator('#service-name').fill(name);
      await m.locator('#service-area').fill('Kata');
      await m.locator('#service-category').selectOption('legal');
      await m.locator('#service-price').fill('135');
      await m.locator('#service-description').fill('Synthetic local service test');
      await m.getByRole('button', {name:'Предпросмотр', exact:true}).click();
      await m.getByRole('button', {name:pending, exact:true}).waitFor();
      assert.equal((await rows('serviceProviders', 'name', name)).size, 0, 'preview must not publish');
      await m.getByRole('button', {name:reviewOnly ? pending : publish, exact:true}).click();
      await m.getByText(reviewOnly ? 'Заявка отправлена на модерацию.' : 'Услуга опубликована.', {exact:true}).waitFor();
      await m.waitFor({state:'detached'});
      return read('serviceProviders', 'name', name, reviewOnly ? 'pending' : 'approved');
    }

    async function createExperience(name, reviewOnly) {
      await admin();
      await p.getByRole('button', {name:/^Впечатление Яхты/}).click();
      const m = modal();
      await m.locator('#quick-title').fill(name);
      await m.locator('#quick-direction').selectOption('restaurants');
      await m.locator('#quick-area').fill('Kata');
      await m.locator('#quick-sub').selectOption('Seafood');
      await m.locator('#quick-priceAmount').fill('135');
      await m.locator('#quick-durationLabel').fill('1 hour');
      await m.locator('#quick-capacity').fill('6');
      await m.locator('#quick-description').fill('Synthetic local experience test');
      await m.getByRole('button', {name:'Предпросмотр', exact:true}).click();
      await m.getByRole('button', {name:pending, exact:true}).waitFor();
      assert.equal((await rows('catalogOfferings', 'title', name)).size, 0, 'preview must not publish');
      await m.getByRole('button', {name:reviewOnly ? pending : publish, exact:true}).click();
      await m.getByText(reviewOnly ? 'Заявка отправлена на модерацию.' : 'Предложение опубликовано.', {exact:true}).waitFor();
      await m.waitFor({state:'detached'});
      return read('catalogOfferings', 'title', name, reviewOnly ? 'pending' : 'approved');
    }

    await login(adminEmail);
    const serviceId = await createService(serviceName, true);
    const liveServiceId = await createService(liveService, false);
    const experienceId = await createExperience(experienceName, true);
    const liveExperienceId = await createExperience(liveExperience, false);
    console.log('PASS admin preview, review-only, and explicit publish; four exact Firestore records');

    async function guestVerify(reviewed) {
      await login(guestEmail);
      // Real guest SDK queries, not privileged test-server reads or mocked responses.
      const visible = await p.evaluate(async () => {
        const sdk = await import('/src/services/firestoreService.ts');
        const [services, experiences] = await Promise.all([sdk.fetchServiceProviders(), sdk.fetchCatalogOfferings()]);
        return {services: services.map(row => row.id), experiences: experiences.map(row => row.id)};
      });
      assert.equal(visible.services.includes(serviceId), reviewed);
      assert.equal(visible.experiences.includes(experienceId), reviewed);
      assert.ok(visible.services.includes(liveServiceId));
      assert.ok(visible.experiences.includes(liveExperienceId));
      await open('services&svc=legal');
      await p.getByText(baselineService, {exact:true}).first().waitFor();
      await p.getByText(liveService, {exact:true}).first().waitFor();
      if (reviewed) await p.getByText(serviceName, {exact:true}).first().waitFor();
      else assert.equal(await p.getByText(serviceName, {exact:true}).count(),0);
      await open('experiences&exp=restaurants');
      await p.getByText(baselineExperience, {exact:true}).first().waitFor();
      await p.getByText(liveExperience, {exact:true}).first().waitFor();
      if (reviewed) await p.getByText(experienceName, {exact:true}).first().waitFor();
      else assert.equal(await p.getByText(experienceName, {exact:true}).count(),0);
    }
    await guestVerify(false);
    console.log('PASS guest SDK and storefront hide pending cards, show explicit publications');

    await login(adminEmail);
    await open('consoles&role=admin');
    await consoleMenu(p).selectOption('admin');
    const section = p.locator('section').filter({has:p.getByRole('heading', {name:/Услуги и программы: модерация и правка/})});
    await section.getByLabel('Статус публикации').selectOption('pending');
    for (const [name, label] of [[serviceName,'Проверить и опубликовать'],[experienceName,'Одобрить и опубликовать']]) {
      await section.getByRole('searchbox', {name:'Найти предложение'}).fill(name);
      const entry = section.locator('article').filter({hasText:name});
      await entry.getByRole('button', {name:label, exact:true}).click();
      await entry.waitFor({state:'detached'});
    }
    assert.equal(await read('serviceProviders','name',serviceName,'approved'),serviceId);
    assert.equal(await read('catalogOfferings','title',experienceName,'approved'),experienceId);
    await guestVerify(true);
    assert.deepEqual(errors, []);
    console.log('PASS moderation publishes the same records, visible to guest after reload');
  }, undefined, {desktop:true});
} finally {
  await deleteApp(app);
}
