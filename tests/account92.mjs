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
    await p.getByLabel('Поиск впечатлений', { exact: true }).fill('Рача-Яй');
    const panel = p.locator('[data-trip=hkt_trip_diving] [data-assistance]');
    await panel.locator('summary').tap();
    await panel.getByRole('button', { name: /Вставить вопрос/ }).tap();
    await panel.getByRole('button', { name: /Отправить запрос/ }).tap();
    await p.getByText(/Заявка на подбор отправлена/).waitFor();
    const rows = await db
      .collection('enquiries')
      .where('userId', '==', uid)
      .get();
    assert.equal(rows.size, 1);
    assert.equal(rows.docs[0].get('destinationId'), destinationId);
    const request = rows.docs[0];
    assert.match(request.get('subjectTitle'), /hkt_trip_diving/);
    await p.getByRole('link', { name: 'Открыть личный кабинет' }).tap();
    await p.waitForURL(/tab=crm-profile/);
    const messages = p.getByRole('button', {
      name: 'Сообщения (1)',
      exact: true,
    });
    const field = p.getByPlaceholder('Ответить консьержу', { exact: true });
    const send = p.getByRole('button', { name: 'Отправить', exact: true });
    // No tab click here. The original defect landed on an empty trips panel.
    await messages.waitFor();
    await field.waitFor();
    await p
      .getByText(request.get('messages')[0].text, { exact: true })
      .waitFor();
    const accountUrl = p.url();
    console.log(
      'PASS request link opens the submitted thread without another tap',
    );
    const managerEmail = 'manager' + Date.now() + '@example.test';
    const manager = await getAuth(app).createUser({
      email: managerEmail,
      password,
      emailVerified: true,
    });
    await db.doc('admins/' + manager.uid).set({ active: true });
    await login(managerEmail);
    await open('consoles&role=admin');
    const inbox = p.getByRole('region', { name: 'Очередь ответов' });
    await inbox.getByRole('searchbox').fill(request.id);
    await inbox.locator('summary').tap();
    const response = 'Уточните, пожалуйста, удобное время.';
    await inbox.getByRole('textbox').fill(response);
    await inbox.getByRole('button', { name: 'Ответить клиенту' }).tap();
    await inbox.locator('details').waitFor({ state: 'detached' });
    const updated = await request.ref.get();
    assert.equal(updated.get('status'), 'replied');
    assert.equal(updated.get('messages').at(-1).text, response);
    console.log(
      'PASS admin finds and answers request on mobile, reply persisted',
    );
    await login(email);
    await p.goto(accountUrl, { waitUntil: 'domcontentloaded' });
    const reply = p.getByText(response, { exact: true });
    await reply.waitFor();
    const followup = 'В 13:00 по времени Пхукета.';
    await field.fill(followup);
    for (const width of [360, 390, 430]) {
      await p.setViewportSize({ width, height: 780 });
      // Center vertically only. Horizontal auto-scroll could conceal clipping.
      await field.evaluate((el) => {
        const r = el.getBoundingClientRect();
        window.scrollBy({top:r.top - innerHeight / 2, behavior:'instant'});
      });
      await send.tap({ trial: true });
      for (const [name, control] of [
        ['field', field],
        ['send', send],
      ]) {
        const rect = await control.boundingBox();
        assert.ok(
          rect &&
            rect.width > 0 &&
            rect.height > 0 &&
            rect.x >= 0 &&
            rect.x + rect.width <= width &&
            rect.y >= 0 &&
            rect.y + rect.height <= 780,
          name + ' at ' + width + 'px: ' + JSON.stringify(rect),
        );
      }
    }
    console.log(
      'PASS customer reply field and send button fit 360, 390, 430px',
    );
    await p.setViewportSize({ width: 360, height: 780 });
    await send.tap();
    const sent = p.getByText(followup, { exact: true });
    await sent.waitFor();
    await p.waitForFunction(
      () =>
        document.querySelector('[placeholder="Ответить консьержу"]')
          ?.value === '',
    );
    const current = await request.ref.get();
    assert.equal(current.get('status'), 'new');
    const history = current.get('messages');
    assert.deepEqual(
      history.map((m) => m.senderRole),
      ['client', 'admin', 'client'],
    );
    assert.deepEqual(
      history.map((m) => m.text),
      [request.get('messages')[0].text, response, followup],
    );
    await p.reload({ waitUntil: 'domcontentloaded' });
    await messages.waitFor();
    await sent.waitFor();
    await reply.waitFor();
    await field.waitFor();
    assert.equal(await field.inputValue(), '');
    assert.equal(
      (await db.collection('enquiries').where('userId', '==', uid).get()).size,
      1,
    );
    await login(managerEmail);
    await open('consoles&role=admin');
    await inbox.getByRole('searchbox').fill(request.id);
    await inbox.locator('summary').waitFor();
    assert.equal(await inbox.locator('summary').count(), 1);
    console.log(
      'PASS customer follow-up persists after reload and returns to manager queue once',
    );
  });
} finally {
  await deleteApp(app);
}
