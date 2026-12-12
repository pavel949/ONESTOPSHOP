import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';

let env, guest, admin;
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || '', /^127\.0\.0\.1:\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-volume51',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    export {fetchApprovedListings} from './src/services/unitListings';
    export {fetchPropertyComplexes,fetchPartnerAccounts} from './src/services/firestoreService';
    export {bind} from './src/firebase';
  `,
    },
    platform: 'node',
    format: 'esm',
    write: false,
    bundle: true,
    plugins: [
      {
        name: 'local-sdk',
        setup(builder) {
          builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: import.meta.resolve('firebase/firestore'),
            external: true,
          }));
          builder.onLoad({ filter: /\/src\/firebase\.ts$/ }, () => ({
            contents: `
      export let db,auth;
      export function bind(store,uid){db=store;auth={currentUser:uid?{uid}:null}}
      export const OperationType={LIST:'list'};
      export function handleFirestoreError(e){throw e}
      export function isBootstrappedAdmin(){return false}
    `,
          }));
        },
      },
    ],
  });
  async function role(uid) {
    const store = (
      uid
        ? env.authenticatedContext(uid, { email_verified: true, email: uid + '@example.test' })
        : env.unauthenticatedContext()
    ).firestore();
    const api = await import(
      'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64') + '#' + uid
    );
    api.bind(store, uid);
    return { ...api, store };
  }
  [guest, admin] = await Promise.all([role(), role('operator')]);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins/operator'), { active: true });
    batch.set(doc(db, 'properties/project'), {id:'project', ownerId:'owner', approvalStatus:'approved'});
    await batch.commit();
  });
});
after(async () => env?.cleanup());

async function seed(path, start, end) {
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    for (let i = start; i < end; i += 400) {
      const batch = writeBatch(db);
      for (let j = i; j < Math.min(end, i + 400); j++) {
        const id = 'item' + j;
        batch.set(doc(db, path, id), {id, ownerId:'owner', userId:'owner', approvalStatus:'approved'});
      }
      await batch.commit();
    }
  });
}
function check(rows, count) {
  const ids = new Set(rows.map(r => r.id));
  assert.equal(rows.length, count);
  assert.equal(ids.size, count);
  for (let i = 0; i < count; i++) assert.ok(ids.has('item' + i));
}
test('OSS-21 public listings survive 51, 201 and 401', async () => {
  let start = 0;
  for (const count of [51, 201, 401]) {
    await seed('properties/project/listings', start, count);
    check(await guest.fetchApprovedListings('project'), count);
    start = count;
  }
});
test('OSS-23 operator sees 151 then 152 partner accounts', async () => {
  await seed('partnerAccounts', 0, 151);
  check(await admin.fetchPartnerAccounts('operator', true), 151);
  await seed('partnerAccounts', 151, 152);
  check(await admin.fetchPartnerAccounts('operator', true), 152);
});
test('OSS-05 guest sees all 10000 projects exactly once', async () => {
  await seed('properties', 0, 9999);
  const rows = await guest.fetchPropertyComplexes();
  assert.equal(rows.length, 10000);
  check(rows.filter(r => r.id !== 'project'), 9999);
});
