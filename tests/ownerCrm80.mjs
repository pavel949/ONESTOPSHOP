// Dedicated demo project. This test substitutes a synthetic bootstrap owner only inside the test build.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const client = crypto.randomUUID();
const base = {
  userId: client,
  createdAt: new Date(),
  updatedAt: new Date(),
  destinationId: 'phuket',
};
const batch = db.batch();
const leadId = crypto.randomUUID();
batch.set(db.doc('admins/' + uid), { uid, active: true });
batch.set(db.doc('users/' + client), {
  uid: client,
  displayName: 'Synthetic Customer',
});
batch.set(db.doc('users/' + client + '/private/profile'), {
  userId: client,
  email: 'buyer@example.test',
  name: 'Synthetic Buyer',
});
batch.set(db.doc('bookings/' + client), {
  ...base,
  stayTitle: 'Synthetic apartment',
  status: 'pending',
});
batch.set(db.doc('crmLeads/' + leadId), {
  ...base,
  id: leadId,
  name: 'Synthetic Buyer',
  email: 'buyer@example.test',
  nationality: '',
  role: 'tourist',
  lifecycleStage: 'new_tourist',
  segmentTag: '',
  pipelineStage: 'lead',
  dealSize: 0,
  tasksCount: 0,
});
for (const key of ['directOrders', 'slotReservations'])
  batch.set(db.doc(key + '/' + client), {
    buyerId: client,
    title: 'Example ' + key,
    createdAt: new Date(),
    status: 'confirmed',
    lockIds: ['private'],
  });
batch.set(db.doc('slotReservations/' + crypto.randomUUID()), {
  buyerId: 'unrelated',
  title: 'Excluded',
});
await batch.commit();
const synthetic = (code) =>
  code.replace(
    /const BOOTSTRAPPED_ADMIN_EMAIL = '[^']+';/,
    "const BOOTSTRAPPED_ADMIN_EMAIL = '" + email + "';",
  );
const bundle = await build({
  stdin: {
    contents:
      "import {initLedger} from './server/ledger';import {registerOwnerCrm} from './server/ownerCrm';initLedger();module.exports=registerOwnerCrm",
    resolveDir: process.cwd(),
  },
  platform: 'node',
  bundle: true,
  packages: 'external',
  write: false,
  format: 'cjs',
  plugins: [
    {
      name: 'synthetic',
      setup(ctx) {
        ctx.onLoad({ filter: /server\/ledger.ts$/ }, (r) => ({
          loader: 'ts',
          contents: synthetic(readFileSync(r.path, 'utf8')),
        }));
      },
    },
  ],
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
  cacheDir: '/tmp/oss-crm80-vite',
  server: {
    host: '127.0.0.1',
    port: 5498,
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
        if (id.endsWith('/src/components/OwnerCustomers.tsx'))
          return (
            code +
            "\nimport {createRoot} from 'react-dom/client';export function mount(){createRoot(document.getElementById('crm')).render(React.createElement(OwnerCustomers))}"
          );
        if (!id.endsWith('/src/firebase.ts')) return;
        return (
          synthetic(code)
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
  const origin = 'http://127.0.0.1:5498';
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
      const C = await import('/src/components/OwnerCustomers.tsx');
      C.mount();
    },
    { email, password },
  );
  await p.getByRole('button', { name: /Synthetic Customer/ }).click();
  await p.getByText('buyer@example.test', { exact: true }).first().waitFor();
  await p.getByText('Synthetic apartment', { exact: true }).waitFor();
  await p.getByText('Example directOrders', { exact: true }).waitFor();
  await p.getByText('Example slotReservations', { exact: true }).waitFor();
  assert.equal(await p.getByText('Excluded').count(), 0);
  await p.getByLabel('Этап отношений').selectOption('contacted');
  await p.getByRole('button', { name: 'Сохранить этап отношений' }).click();
  await p.getByText('Этап сохранён.').waitFor();
  assert.equal(
    (await db.doc('crmLeads/' + leadId).get()).get('pipelineStage'),
    'contacted',
  );
  await p.getByLabel('Следующий шаг', { exact: true }).fill('Уточнить даты');
  await p.getByRole('button', { name: 'Сохранить задачу' }).click();
  await p.getByText('Следующий шаг сохранён.').waitFor();
  await p.getByText('← К списку клиентов').click();
  await p.getByRole('button', { name: /Уточнить даты/ }).click();
  await p.getByRole('button', { name: 'Готово', exact: true }).click();
  await p.getByText('Задача выполнена.').waitFor();
  assert.equal(
    (await db.doc('workDiaries/' + uid + '/nextActions/' + client).get())
      .exists,
    false,
  );
  await db.doc('admins/' + uid).update({ active: false });
  await p.getByText(/Для просмотра клиентов нужен/).waitFor();
  assert.equal(await p.getByText('Synthetic apartment').count(), 0);
  console.log(
    'PASS owner profile, history isolation, direct and slot API, stage change, access revocation',
  );
} finally {
  await browser.close();
  await vite.close();
  await deleteApp(app);
}
