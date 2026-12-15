// Isolated browser exercise with synthetic accounts. Local emulators only.
import assert from 'node:assert/strict';

import { build } from 'esbuild';
import { createRequire } from 'node:module';
import express from 'express';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
const hosts = [
  process.env.FIRESTORE_EMULATOR_HOST,
  process.env.FIREBASE_AUTH_EMULATOR_HOST,
];
for (const h of hosts) assert.match(h || '', /^127\.0\.0\.1:\d+$/);
const [fs, au] = hosts;
const projectId = 'demo-onestop';
process.env.LEDGER_PROJECT_ID = projectId;
const app = initializeApp({ projectId }, 'owner-crm-test');
const db = getFirestore(app);
const email = crypto.randomUUID() + '@example.test',
  password = crypto.randomUUID();
const { uid } = await getAuth(app).createUser({
  email,
  password,
  emailVerified: true,
});
const sample = 'unit_' + crypto.randomUUID();
await db.doc('admins/' + uid).set({ active: true });
await db
  .doc('properties/' + sample)
  .set({ ownerId: uid, title: 'Synthetic Home', destinationId: 'phuket' });
const bundle = await build({
  stdin: {
    contents:
      "import {initLedger} from './server/ledger';import {registerBusinessContracts} from './server/businessContracts';initLedger();module.exports=registerBusinessContracts",
    resolveDir: process.cwd(),
  },
  platform: 'node',
  bundle: true,
  packages: 'external',
  write: false,
  format: 'cjs',
  define: { 'import.meta.env': '{}' },
});
const routes = { exports: {} };
new Function('module', 'require', bundle.outputFiles[0].text)(
  routes,
  createRequire(import.meta.url),
);
const api = express();
api.use(express.json());
routes.exports(api);
const vite = await createServer({
  configFile: false,
  cacheDir: '/tmp/oss-contract81-vite',
  server: {
    host: '127.0.0.1',
    port: 5481,
    strictPort: true,
    hmr: false,
    watch: null,
  },
  plugins: [
    {
      name: 'local-test',
      enforce: 'pre',
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url === '/') {
            res.setHeader('Content-Type', 'text/html');
            return res.end(
              '<meta name="viewport" content="width=device-width"><div id="crm"></div>',
            );
          }
          if (req.url.startsWith('/api/')) return api(req, res);
          next();
        });
      },
      transform(code, id) {
        if (id.endsWith('/src/components/BusinessContracts.tsx'))
          return (
            code +
            "\nimport {createRoot} from 'react-dom/client';export function mount(){createRoot(document.getElementById('crm')).render(React.createElement(BusinessContracts,{destination:'phuket'}))}"
          );
        if (!id.endsWith('/src/firebase.ts')) return;
        return (
          code
            .replace(
              'initializeApp(firebaseConfig)',
              "initializeApp({projectId:'demo-onestop',apiKey:'demo',authDomain:'demo-onestop.firebaseapp.com',appId:'demo'})",
            )
            .replace(
              'getFirestore(app, firebaseConfig.firestoreDatabaseId)',
              "getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1'," +
                fs.split(':')[1] +
                ')',
            )
            .replace(
              'getAuth(app);',
              "getAuth(app);connectAuthEmulator(auth,'http://" +
                au +
                "',{disableWarnings:true});",
            ) +
          "\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';export {signInWithEmailAndPassword};"
        );
      },
    },
  ],
});
await vite.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
try {
  const p = await browser.newPage({
    viewport: { width: 360, height: 740 },
    serviceWorkers: 'block',
  });
  p.setDefaultTimeout(12000);
  const origin = 'http://127.0.0.1:5481';
  await p.route('**/*', (r) =>
    [origin, 'http://' + fs, 'http://' + au].includes(
      new URL(r.request().url()).origin,
    )
      ? r.continue()
      : r.abort(),
  );
  await p.goto(origin);
  await p.evaluate(
    async ({ email, password }) => {
      const sdk = await import('/src/firebase.ts');
      await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
      const C = await import('/src/components/BusinessContracts.tsx');
      C.mount();
    },
    { email, password },
  );

  p.on('dialog', (d) => d.accept());

  p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
  const click = (name) => p.getByRole('button', { name, exact: true }).click();
  await click('Добавить договор');
  await p.getByLabel('Объект или предложение').selectOption(sample);
  await p.getByLabel('Номер документа').fill('D-1');
  await p.getByLabel('Контрагент').fill('QA Partner');
  await p.getByLabel('Начало действия').fill('2027-01-01');
  await p.getByLabel('Окончание включительно').fill('2027-12-31');
  await p.getByLabel('Вознаграждение').fill('12.5');
  await p.getByLabel('Условия расчётов').fill('QA terms');
  await click('Сохранить договор');
  await p.getByText('Договор сохранён.').waitFor();
  const ref = (
    await db
      .collection('businessContracts')
      .where('assetId', '==', sample)
      .get()
  ).docs[0].ref;
  assert.equal((await ref.get()).get('rateBps'), 1250);
  await p.getByLabel('Поиск по загруженным договорам').fill(sample);
  await click('Изменить');
  await p.getByLabel('Причина изменения').fill('Extension');
  await p.getByLabel('Окончание включительно').fill('2028-01-01');
  await click('Сохранить договор');
  await p.getByText('Договор сохранён.').waitFor();
  await p.getByLabel('Поиск по загруженным договорам').fill(sample);
  await click('История · 2');
  await p.getByText('Основание — Extension').waitFor();
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click('Аннулировать');
  await p.getByLabel('Причина изменения').fill('Replaced');
  await click('Аннулировать запись');
  await p.getByText('Запись аннулирована.').waitFor();
  assert.equal((await ref.get()).get('state'), 'void');
  await db.doc('admins/' + uid).update({ active: false });
  const response = p.waitForResponse((r) =>
    r.url().endsWith('/api/admin/contracts'),
  );
  await click('Обновить');
  assert.equal((await response).status(), 403);
  await p.getByText(/Доступ к реестру закрыт/).waitFor();
  assert.equal(await p.getByText(/Synthetic Home/).count(), 0);
  console.log('PASS contracts admin API and mobile workflow');
} finally {
  await browser.close();
  await vite.close();
  await deleteApp(app);
}
