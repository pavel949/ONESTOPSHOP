// Run only on a fresh demo-subscriptions125 Firestore emulator with repository rules.
// Uses the real React overview and subscribeUserOps in Chromium. Only the Firebase
// initialization is replaced to bind a local, synthetic SDK identity.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { build } from 'esbuild';
import { chromium } from 'playwright';

test(
  'R28 CRM regional subscriptions, disconnect and role loss under load',
  { timeout: 180000 },
  async (t) => {
    const projectId = 'demo-subscriptions125';
    const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
    assert.match(host, /^127\.0\.0\.1:\d+$/);
    assert.equal(process.env.GCLOUD_PROJECT, projectId);
    const app = initializeApp({ projectId }, projectId);
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    assert.equal(
      (await db.listCollections()).length,
      0,
      'Requires a disposable, empty emulator',
    );
    const uid = 'qa125',
      admin = db.doc('admins/' + uid);
    await admin.create({ active: true });
    const queues = [
      'bookings',
      'invoices',
      'serviceTickets',
      'emergencyRequests',
      'enquiries',
    ];
    const seed = async (
      destinationId: string,
      offset: number,
      count: number,
    ) => {
      for (let first = offset; first < offset + count; first += 60) {
        const batch = db.batch();
        for (let i = first; i < Math.min(first + 60, offset + count); i++) {
          const id = destinationId + '_' + i;
          const base = { destinationId, userId: 'guest_' + id };
          for (const key of queues)
            batch.create(db.collection(key).doc(id), {
              ...base,
              status: 'pending',
            });
          batch.create(db.collection('crmOpportunities').doc(id), {
            ...base,
            stage: 'a',
            action: i % 2 ? 'Call' : '',
            due: i % 2 ? '2030-01-01' : '2030-01-02',
          });
        }
        await batch.commit();
      }
    };
    await seed('phuket', 0, 160);
    await seed('bali', 0, 90);
    const bundle = await build({
      stdin: {
        resolveDir: process.cwd(),
        loader: 'tsx',
        contents: `
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {CrmOverview} from './src/components/CrmOverview';
  import {subscribeUserOps} from './src/services/realtime';
  import {db} from './src/firebase';
  import {disableNetwork,enableNetwork} from 'firebase/firestore';
  const root=createRoot(document.querySelector('#desk'));
  const names=${JSON.stringify(queues)};
  const data={};
  let ops=false,leads=false,destination='phuket',stop;
  function render(){
    const sizes=names.map(key=>data[key]?.length??-1);
    const isReady=ops&&leads;
    root.render(<main data-sizes={sizes.join(',')} data-ops={String(ops)} data-leads={String(leads)} data-region={destination}>
      {isReady&&<CrmOverview destination={destination} rows={data.enquiries} today="2030-01-02" open={entry=>window.opened=entry}/>}
    </main>);
  }
  window.region=id=>{destination=id;render()};
  window.disconnect=()=>disableNetwork(db);
  window.reconnect=()=>enableNetwork(db);
  window.revocations=0;
  window.attach=()=>{
   stop?.();
   stop=subscribeUserOps('${uid}',true,{
    ...Object.fromEntries(names.map(key=>[key,rows=>{data[key]=rows;render()}])),
    adminRevoked:()=>{window.revocations++},opsSynced:v=>{ops=v;render()},enquiriesSynced:v=>{leads=v;render()}
   },db);
  };
  window.attach();
  `,
      },
      bundle: true,
      write: false,
      platform: 'browser',
      define: { 'process.env.NODE_ENV': '"production"' },
      plugins: [
        {
          name: 'emulator-only',
          setup(b) {
            b.onLoad({ filter: /\/src\/firebase(Errors)?\.ts$/ }, () => ({
              contents: `
   import {initializeApp} from 'firebase/app';
   import {getFirestore,connectFirestoreEmulator} from 'firebase/firestore';
   export const auth={currentUser:{uid:'${uid}',email:'qa@example.test',emailVerified:true}};
   export function isBootstrappedAdmin(){return false}
   export const db=getFirestore(initializeApp({projectId:'${projectId}',apiKey:'test-only'}));
   connectFirestoreEmulator(db,'127.0.0.1',${Number(host.split(':')[1])},{mockUserToken:{sub:'${uid}',email_verified:true,email:'qa@example.test'}});
  `,
            }));
          },
        },
      ],
    });
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
      args: [
        '--disable-background-networking',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ],
    });
    t.after(() => browser.close());
    const p = await browser.newPage({
      serviceWorkers: 'block',
      viewport: { width: 390, height: 840 },
    });
    const errors: string[] = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.setDefaultTimeout(30000);
    const origin = 'http://' + host;
    await p.route('**/*', (r) => {
      const url = new URL(r.request().url());
      if (url.origin === origin && url.pathname === '/')
        return r.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><div id="desk"></div>',
        });
      return url.origin === origin ? r.continue() : r.abort();
    });
    await p.goto(origin);
    console.log('R28 seed and local browser ready');
    await p.addScriptTag({ content: bundle.outputFiles[0].text });
    const overview = p.getByRole('region', { name: 'Сводка CRM' });
    async function check(region: string, total: number, n: number) {
      console.log('Checking regional summary', region, total, n);
      const sizes = queues.map(() => total).join(',');
      await p
        .locator(
          'main[data-region="' +
            region +
            '"][data-sizes="' +
            sizes +
            '"][data-ops=true][data-leads=true]',
        )
        .waitFor();
      await overview
        .locator('strong')
        .first()
        .filter({ hasText: new RegExp('^' + Math.ceil(n / 2) + '$') })
        .waitFor();
      assert.deepEqual(
        await overview.locator('strong').allTextContents(),
        // The first two filters split every fixture between them, so their sum is n.
        // The overview has no total, no unassigned count and no empty filters.
        [Math.ceil(n / 2), Math.floor(n / 2), Math.ceil(n / 2)].map(String),
      );
    }
    const offline = async () => {
      await p.evaluate('window.disconnect()');
      await p
        .locator('main[data-ops=false][data-leads=false]')
        .waitFor({ state: 'attached' });
      assert.equal(await overview.count(), 0);
    };
    const switchTo = async (region: string) =>
      p.evaluate('window.region(' + JSON.stringify(region) + ')');
    await check('phuket', 250, 160);
    await switchTo('bali');
    await check('bali', 250, 90);
    await offline();
    await switchTo('phuket');
    await seed('bali', 90, 5);
    await seed('phuket', 160, 11);
    await p.waitForTimeout(4500);
    assert.equal(await overview.count(), 0);
    await p.evaluate('window.reconnect()');
    await check('phuket', 266, 171);
    await switchTo('bali');
    await check('bali', 266, 95);
    await overview.getByRole('button', { name: /Просрочены/ }).click();
    assert.equal(await p.evaluate('window.opened'), 'Просрочены');
    t.diagnostic(
      'Verified 5 queues × 266 rows, 266 deals, 16 updates during disconnect and both regions',
    );
    const denied = p.locator(
      'main[data-ops=false][data-leads=false][data-sizes="0,0,0,0,0"]',
    );
    await admin.update({ active: false });
    // No queue writes between removal and assertion. The grant alone must
    // invalidate all five listeners, including while the desk is idle.
    await denied.waitFor({ state: 'attached', timeout: 5000 });
    assert.equal(await p.evaluate('window.revocations'), 1);
    assert.equal(await overview.count(), 0);
    t.diagnostic('Removed idle administrator before the next queue write');
    await seed('bali', 95, 1);
    await denied.waitFor({ state: 'attached' });
    assert.equal(await overview.count(), 0);
    await p.evaluate('window.attach()');
    await denied.waitFor({ state: 'attached' });
    await p.waitForFunction('window.revocations === 2');
    assert.equal(await overview.count(), 0);
    await admin.update({ active: true });
    await p.evaluate('window.attach()');
    await check('bali', 267, 96);
    await offline();
    await admin.update({ active: false });
    await seed('phuket', 171, 1);
    await p.evaluate('window.reconnect()');
    await denied.waitFor({ state: 'attached' });
    assert.equal(await overview.count(), 0);
    assert.equal(await p.evaluate('window.revocations'), 3);
    assert.deepEqual(errors, []);
  },
);
