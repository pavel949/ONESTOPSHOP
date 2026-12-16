import {deliverResolutionReminders} from '../server/resolutionReminders.ts';
import assert from 'node:assert/strict';
import express from 'express';
import { initializeApp, deleteApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { mobileRun } from './mobileHarness.mjs';
import { initLedger } from '../server/ledger.ts';
import {
  resolveCommand,
  readCase,
  registerResolution,
} from '../server/resolution.ts';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
process.env.LEDGER_PROJECT_ID = 'demo-onestop';
const app = initializeApp({ projectId: 'demo-onestop' }),
  db = getFirestore(app);
assert.ok(initLedger());
const api = express();
api.use(express.json({ limit: '512kb' }));
registerResolution(api);
const server = api.listen(0, '127.0.0.1');
try {
  const base = {
    destination: 'phuket',
    issue: 'housing',
    outcome: 'refund',
    text: 'Check terms',
    action: 'create',
    source: 'bookings:demo',
    id: 'review',
  };
  await db
    .doc('bookings/demo')
    .set({
      userId: 'guest',
      stayOwnerId: 'owner',
      destinationId: 'phuket',
      status: 'active',
      rentalTerms: { min: 3 },
    });
  const send = (uid, b) => resolveCommand(db, uid, uid === 'staff', b);
  await assert.rejects(send('stranger', base));
  await send('guest', { ...base, file: 'data:image/jpeg;base64,/9j/AAAA' });
  await assert.rejects(send('guest', base));
  const read = (uid) => readCase(db, uid, uid === 'staff', 'review');
  await assert.rejects(read('stranger'));
  const file = (await read('guest')).events[0].id;
  await assert.rejects(readCase(db, 'owner', false, 'review', file));
  assert.ok((await readCase(db, 'staff', true, 'review', file)).file);
  const cmd = (uid, action, version) =>
    send(uid, { id: base.id, action, version, text: 'terms' });
  await cmd('owner', 'offer', 1);
  await assert.rejects(cmd('owner', 'accept', 2));
  await cmd('guest', 'offer', 2);
  await assert.rejects(cmd('guest', 'accept', 2));
  await cmd('owner', 'accept', 3);
  await cmd('guest', 'escalate', 4);
  await cmd('staff', 'claim', 5);
  await db.doc('admins/staff').set({active:true});
  const schedule={id:base.id,action:'schedule',version:6,hours:1,text:'Coordinator follow-up'};
  await assert.rejects(send('guest',schedule));
  await send('staff',schedule);
  const record=db.doc('resolutionCases/review');
  const due=(await record.get()).get('reminderDue');
  assert.ok(due>Date.now());
  await deliverResolutionReminders(db,due-1);
  assert.equal((await record.get()).get('reminderDue'),due);
  await Promise.all([deliverResolutionReminders(db,due+1),deliverResolutionReminders(db,due+1)]);
  const reminders=(await db.collection('users/staff/notifications').get()).docs.filter(d=>d.id.startsWith('resolution_due_'));
  assert.equal(reminders.length,1);
  assert.equal(reminders[0].get('referenceId'),base.id);
  assert.equal((await record.get()).get('reminderDue'),undefined);
  assert.equal((await record.get()).get('nextUpdateAt'),due);
  console.log('PASS assigned deadline and concurrent reminder workers');
  await cmd('staff', 'note', 7);
  assert.equal(
    (await read('staff')).events.length,
    (await read('owner')).events.length + 1,
  );
  await assert.rejects(cmd('owner', 'done', 7));
  await cmd('guest', 'done', 7);
  assert.equal((await read('owner')).row.stage, 'done');
  await cmd('guest', 'reopen', 8);
  assert.equal((await read('guest')).row.stage, 'review');
  await db
    .doc('serviceTickets/svc')
    .set({
      userId: 'guest',
      providerOwnerId: 'supplier',
      destinationId: 'phuket',
      status: 'completed',
    });
  await send('supplier', {
    ...base,
    source: 'serviceTickets:svc',
    id: 'order',
    issue: 'service',
  });
  assert.deepEqual((await readCase(db, 'guest', false, 'order')).row.members, [
    'supplier',
    'guest',
  ]);
  await send('guest', { ...base, id: 'emergency', issue: 'urgent' });
  await assert.rejects(readCase(db, 'owner', false, 'emergency'));
  console.log(
    'PASS authorization, photo isolation, negotiation, mediation, notes, closure, reopening and services',
  );
  const dispute = { ...base, id:'escalation' };
  await send('guest', dispute);
  await send('owner',{id:dispute.id,action:'offer',amount:'200',version:1,text:'Partial refund'});
  await send('guest',{id:dispute.id,action:'escalate',version:2});
  const review = await readCase(db,'guest',false,dispute.id);
  assert.equal(review.row.stage,'review');
  assert.equal(review.row.amount,'');
  assert.equal(review.row.proposal,'');
  assert.equal(review.events.find(e=>e.action==='offer').amount,'200');
  await assert.rejects(send('guest',{id:dispute.id,action:'accept',version:3}));
  assert.equal((await db.doc('bookings/demo').get()).get('status'),'active');
  console.log('PASS escalated proposal isolated from refund and booking state');
  const email = 'resolution@example.test',
    password = crypto.randomUUID();
  await getAuth(app).createUser({ email, password, emailVerified: true });
  await db.doc('appMeta/seedState').set({ seeded: true });
  await mobileRun(async (p, url) => {
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => console.log(e.message.slice(0, 140)));
    await p.route('**/api/resolution', async (route) => {
      const r = await route.fetch({
        url: 'http://127.0.0.1:' + server.address().port + '/api/resolution',
      });
      console.log('API', r.status());
      await route.fulfill({ response: r });
    });
    await p.goto(url + '/?lang=ru&tab=home');
    const btn = (name) => p.getByRole('button', { name, exact: true }).last();
    await btn('Меню и вход').click();
    await p
      .getByRole('button', { name: 'Решение спорных ситуаций', exact: true })
      .first()
      .click();
    await btn('Войти для обращения').waitFor();
    await p.keyboard.press('Escape');
    await p.goto(url + '/?lang=ru&read=all');
    await p
      .getByRole('dialog', { name: 'Всё о Пхукете' })
      .getByRole('button', { name: /Решение спорных/ })
      .click();
    await btn('Войти для обращения').waitFor();
    await p
      .getByRole('dialog', { name: 'Центр урегулирования' })
      .locator('select')
      .first()
      .selectOption('urgent');
    assert.equal(await btn('Найти юриста').count(), 0);
    await p.keyboard.press('Escape');
    console.log('PASS account menu, knowledge center and urgent guard');
    await p.locator('summary').filter({hasText:'Помощь и контакты'}).click();
    await btn('Решение спорных ситуаций').click();
    await btn('Войти для обращения').waitFor();
    await p.keyboard.press('Escape');
    await p.evaluate(
      async ({ email, password }) => {
        const sdk = await import('/src/firebase.ts');
        if (sdk.auth.emulatorConfig?.port !== 9595) throw Error('local only');
        await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
      },
      { email, password },
    );
    await p.waitForTimeout(2000);
    await btn('Решение спорных ситуаций').click();
    await btn('Создать обращение').click();
    const dlg = p.getByRole('dialog', { name: 'Центр урегулирования' });
    await dlg.locator('textarea').fill('Проверка обращения без заказа');
    await btn('Отправить обращение').click();
    await dlg.getByText('Передано команде').waitFor();
    await btn('Все обращения').click();
    await dlg.getByText(/У координатора/).waitFor();
    assert.ok(await dlg.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
    console.log(
      'PASS public guidance and authenticated mobile submission, list, 360px',
    );
  });
} finally {
  server.close();
  await Promise.all(getApps().map((a) => deleteApp(a)));
}
