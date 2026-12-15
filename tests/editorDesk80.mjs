// Isolated component exercise. Only demo Firebase requests pass the mobile harness.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const password = crypto.randomUUID(),
    db = getFirestore(app);
  const create = () =>
    getAuth(app).createUser({
      email: crypto.randomUUID() + '@example.test',
      password,
      emailVerified: true,
    });
  const [admin, author] = await Promise.all([create(), create()]);
  await db.doc('admins/' + admin.uid).set({ active: true });
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(20000);
    p.on('dialog', (d) => d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    p.on('pageerror',e=>{console.log(e.message.slice(0,250));process.exitCode=1})
    await p.goto(base+'/tests/editor80.html',{waitUntil:'domcontentloaded'});
    const login = async (user) =>
      p.evaluate(
        async ({ email, password, admin }) => {
          const sdk = await import('/src/firebase.ts');
          if (sdk.auth.emulatorConfig?.port !== 9595)
            throw Error('Expected local emulator');
          const { user } = await sdk.signInWithEmailAndPassword(
            sdk.auth,
            email,
            password,
          );
          const { mount } = await import('/tests/staffMount80.tsx');
          mount(admin, user.uid);
        },
        { email: user.email, password, admin: user.uid === admin.uid },
      );
    const button = (name) => p.getByRole('button', { name, exact: true });
    const desk = () => p.getByText('Доступ к редакции', { exact: true }).tap();
    await login(author);
    await desk();
    await button('Запросить доступ').tap();
    await p.getByText(/Запрос отправлен/).waitFor();
    await login(admin);
    await button('Автор').tap();
    await p.getByText('Решение сохранено.').waitFor();
    assert.equal(
      (await db.doc('editorGrants/' + author.uid).get()).data().role,
      'author',
    );
    await login(author);
    await desk();
    await p.getByText('Редакция гидов по Пхукету').tap();
    await button('Новый материал').tap();
    assert.equal(await button('Опубликовать').count(), 0);
    await p.getByLabel('Заголовок').fill('QA');
    await p.locator('textarea').fill('Test');
    await button('Сохранить черновик').tap();
    await p.getByText('Черновик сохранён').waitFor();
    await login(admin);
    await button('Отозвать доступ').tap();
    await p.getByText('Решение сохранено.').waitFor();
    assert.equal(
      (await db.doc('editorGrants/' + author.uid).get()).data().role,
      'revoked',
    );
    console.log('PASS request, grant, drafts only, revoke');
  });
} finally {
  await deleteApp(app);
}
