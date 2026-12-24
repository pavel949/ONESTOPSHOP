import 'tsx/esm';
import { getApp, deleteApp } from 'firebase-admin/app';
import assert from 'node:assert/strict';
import { after, before, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  doc,
  setDoc,
  updateDoc,
  getDocFromServer,
  getDocs,
  query,
  where,
  collection,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
let env, decideKyc, ledgerDb;
async function decide(uid,id,method,actor=admin,overrides={}) {
  const {updatedAt}=await read('users/'+uid+'/kycDocuments/'+id,desk);
  return decideKyc({uid:actor},{uid,id,method,version:updatedAt.seconds+':'+updatedAt.nanoseconds,attested:true,notes:'Retake',...overrides});
}
let bundle;
const tag = crypto.randomUUID();
const admin = 'ops_' + tag,
  owner = 'partner_' + tag,
  user = 'client_' + tag;
const roles = new Map();
async function api(uid) {
  if (!roles.has(uid)) {
    const module = await import(bundle + '#' + uid);
    const context =
      uid === 'guest'
        ? env.unauthenticatedContext()
        : env.authenticatedContext(uid, {
            email_verified: uid !== 'unverified',
            email: uid + '@example.test',
          });
    module.bindDb(context.firestore());
    roles.set(uid, module);
  }
  return roles.get(uid);
}
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(host, /^(localhost|127\.0\.0\.1):\d+$/);
  process.env.LEDGER_PROJECT_ID='demo-onestop';
  const ledger=await import('../server/ledger.ts');
  assert.ok(ledger.initLedger());
  ledgerDb=ledger.ledgerDb;
  ({decideKyc}=await import('../server/kyc.ts'));
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
      export * from './src/services/firestoreService';
      export {markNotificationRead} from './src/services/realtime';
      export {db,bindDb} from './src/firebase';
    `,
    },
    write: false,
    bundle: true,
    platform: 'node',
    format: 'esm',
    plugins: [
      {
        name: 'ops51-local-bindings',
        setup(builder) {
          builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: import.meta.resolve('firebase/firestore'),
            external: true,
          }));
          builder.onLoad({ filter: /[/\\]src[/\\]firebase(Errors)?\.ts$/ }, () => ({
            contents: `
        export let db;
        export function bindDb(value) {db=value}
        export const auth=null, OperationType={CREATE:'create',LIST:'list',UPDATE:'update'};
        export function handleFirestoreError(e){throw e}
        export function isBootstrappedAdmin(){return false}
      `,
          }));
          builder.onLoad({ filter: /contactRouting\.ts$/ }, () => ({
            contents: `
        export const ADMIN_CONTACT_EMAIL='desk@example.test', ADMIN_WHATSAPP_DISPLAY='000';
        export const generateUniquePropertyCode=()=>{throw Error('unexpected dependency')};
      `,
          }));
        },
      },
    ],
  });
  bundle =
    'data:text/javascript;base64,' +
    Buffer.from(result.outputFiles[0].text + '\n//# sourceURL=ops51-local.mjs').toString('base64');
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'admins', admin), { active: true }),
  );
  [client, other, desk] = await Promise.all([user, owner, admin].map(api));
});
after(async () => {
  await env?.cleanup();
  if (ledgerDb) await deleteApp(getApp("ledger"));
});
const destinationId = 'phuket',
  path = 'users/' + user,
  profile = path + '/private/profile';
let client, other, desk;
const read = async (p, actor = client) => (await getDocFromServer(doc(actor.db, p))).data();
const denied = (promise) => assert.rejects(promise, { code: 'permission-denied' });
const seed = (rows) =>
  env.withSecurityRulesDisabled((ctx) => {
    const db = ctx.firestore(),
      b = writeBatch(db);
    for (const [key, val] of rows) b.set(doc(db, key), val);
    return b.commit();
  });
const stamp = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const order = {
  stayId: 'stay1',
  propertyTitle: 'Test suite',
  destinationId,
  task: 'Inspect suite',
  priority: 'medium',
  ownerId: user,
};
const orders = async () =>
  (await getDocs(query(collection(client.db, 'workOrders'), where('ownerId', '==', user)))).docs.map((d) =>
    d.data(),
  );
it('79–80 work order, ownership and completion', async () => {
  await denied(other.createWorkOrder(order));
  await client.createWorkOrder(order);
  const [item] = await orders();
  assert.equal(item.status, 'pending');
  await denied(other.completeWorkOrder(item.id));
  await client.completeWorkOrder(item.id);
  assert.equal((await read('workOrders/' + item.id)).status, 'completed');
});
it('79 same millisecond orders survive', async () => {
  const prev = Date.now,
    now = prev();
  let jobs;
  try {
    Date.now = () => now;
    jobs = ['Replace', 'Repaint'].map((task) => client.createWorkOrder({ ...order, task }));
  } finally {
    Date.now = prev;
  }
  await Promise.all(jobs);
  assert.equal((await orders()).length, 3);
});
it('81 edit profile, CRM and public record', async () => {
  await client.ensureUserAccount(
    { uid: user, email: user + '@example.test', displayName: 'Synthetic', emailVerified: true },
    destinationId,
    'Phuket',
  );
  const fields = {
    name: 'Updated',
    email: user + '@example.test',
    phone: '+1 (202) 555-0123',
    nationality: 'Test',
    preferredLanguages: ['en'],
  };
  await denied(other.updateUserIdentityProfile(user, fields));
  for (const phone of ['abc','000','0812345678','+0123456789','+1234567','+1234567890123456']) {
    await assert.rejects(client.updateUserIdentityProfile(user, { ...fields, phone }), /Invalid international/);
    await denied(updateDoc(doc(client.db, profile), {phone, updatedAt: serverTimestamp()}));
  }
  assert.equal((await read(path)).displayName, 'Synthetic');
  await client.updateUserIdentityProfile(user, fields);
  assert.equal((await read(profile)).phone, '+12025550123');
  await client.updateUserIdentityProfile(user, { ...fields, phone: '' });
  assert.equal((await read(profile)).phone, '');
  assert.equal((await read(path)).displayName, fields.name);
  assert.equal((await read(profile)).name, fields.name);
  assert.equal((await read('crmLeads/lead_' + user, desk)).name, fields.name);
});
it('82 zero filters survive save', async () => {
  await client.updateUserPreferences(user, { bedroomsMin: 0, monthlyBudgetUsd: 0 });
  const p = (await read(profile)).preferences;
  assert.deepEqual([p.bedroomsMin, p.monthlyBudgetUsd], [0, 0]);
});
it('83–84 role switching and active role removal', async () => {
  await client.switchUserActiveRole(user, 'admin', ['tourist'], false);
  assert.equal((await read(path)).currentRole, 'tourist');
  await client.switchUserActiveRole(user, 'owner', ['tourist'], false);
  assert.equal((await read(path)).currentRole, 'owner');
  await client.toggleProfileRole(user, 'owner', ['tourist', 'owner'], false);
  const p = await read(profile);
  assert.deepEqual(p.activeRoles, ['tourist']);
  assert.equal(p.currentRole, 'tourist');
  assert.equal((await read(path)).currentRole, 'tourist');
});
it('89–90 custom task, isolation and two-way transition', async () => {
  const input = {
    destinationId,
    title: 'Rent test',
    category: 'housing',
    dueDate: '2030-01-01',
    details: 'Test',
  };
  await client.addUserRelocationTasks(user, [input]);
  const col = path + '/relocationTasks';
  const task = (await getDocs(query(collection(client.db, col), where('userId', '==', user)))).docs
    .map((d) => d.data())
    .find((d) => d.title === input.title);
  assert.equal(task.status, 'pending');
  await denied(other.toggleUserRelocationTask(user, task));
  await client.toggleUserRelocationTask(user, task);
  const next = await read(col + '/' + task.id);
  assert.equal(next.status, 'completed');
  await client.toggleUserRelocationTask(user, next);
  assert.equal((await read(col + '/' + task.id)).status, 'pending');
});
const upload = () => client.uploadKycDoc(user, 'passport', 'test.pdf', '1 KB', 'Synthetic');
const passport = path + '/kycDocuments/doc_passport';
it('85–87 KYC metadata upload, rejection, resubmission, approval', async () => {
  for (const target of [path, profile])
    await denied(updateDoc(doc(client.db, target), { kycStatus: 'verified', updatedAt: serverTimestamp() }));
  await upload();
  assert.equal((await read(passport)).status, 'uploaded');
  assert.equal((await read(path)).kycStatus, 'pending');
  for (const target of [path, profile])
    await denied(updateDoc(doc(desk.db, target), { kycStatus:'verified',updatedAt:serverTimestamp() }));
  await denied(updateDoc(doc(desk.db,passport),{status:'verified',updatedAt:serverTimestamp()}));
  assert.equal(await decide(user,'doc_passport','original',user),403);
  assert.equal(await decide(user,'doc_passport','original',owner),403);
  assert.equal(await decide(user,'doc_passport','original',admin,{attested:false}),400);
  assert.equal(await decide(user,'doc_passport','attachment'),409);
  assert.equal(await decide(user,'doc_passport','original',admin,{version:'1:0'}),409);
  assert.equal(await decide(user,'doc_passport','reject'),200);
  assert.equal((await read(passport)).notes, 'Retake');
  assert.equal((await read(profile)).kycStatus, 'unverified');
  await upload();
  assert.equal(await decide(user,'doc_passport','original'),200);
  assert.equal(await decide(user,'doc_passport','original'),409);
  const events=await ledgerDb().collection('kycReviews').where('uid','==',user).get();
  assert.equal(events.size,2);
  assert.deepEqual(events.docs.map(d=>d.get('method')).sort(),['original','reject']);
  assert.ok(events.docs.every(d=>d.get('reviewedBy')===admin && d.get('at')));
  await denied(getDocFromServer(doc(client.db,'kycReviews',events.docs[0].id)));
  assert.equal((await read(passport)).status, 'verified');
  assert.equal((await read(profile)).kycStatus, 'verified');
  assert.equal((await read(path)).kycStatus, 'verified');
});
it('82 verified user preferences preserve verification', async () => {
  await client.updateUserPreferences(user, { bedroomsMin: 2, monthlyBudgetUsd: 1200 });
  assert.equal((await read(profile)).kycStatus, 'verified');
  assert.equal((await read(profile)).preferences.bedroomsMin, 2);
});
it('83 verified user switches role without rewriting identity or money', async () => {
  const roles = (await read(profile)).activeRoles;
  await client.switchUserActiveRole(user, 'owner', roles, false);
  for (const target of [path, profile]) {
    const item = await read(target);
    assert.equal(item.currentRole, 'owner');
    assert.equal(item.kycStatus, 'verified');
  }
  await denied(updateDoc(doc(client.db, profile), { escrowLocked: 1000, updatedAt: serverTimestamp() }));
  await denied(updateDoc(doc(client.db, profile), { name: 'Other name', updatedAt: serverTimestamp() }));
});
it('88 KYC queue includes user beyond first 50', async () => {
  await denied(upload());
  await client.uploadKycDoc(user, 'contract', 'contract.pdf', '1 KB', 'Synthetic');
  await seed(
    Array.from({ length: 51 }, (_, i) => {
      const uid = 'a' + tag + i;
      return [
        'users/' + uid,
        { uid, displayName: 'Test', currentRole: 'tourist', kycStatus: 'unverified', ...stamp() },
      ];
    }),
  );
  assert.ok(
    (await desk.fetchPendingKycUsers()).some(
      (u) => u.uid === user && u.documents.some((d) => d.status === 'uploaded'),
    ),
  );
});
const staff = {
  id: 'staff_' + tag,
  destinationId,
  name: 'Test team',
  department: 'medical',
  roleTitle: 'Doctor',
  languages: ['en'],
  areaCoverage: 'Test',
  shiftStatus: 'on_duty',
  responseSlaMinutes: 8,
};
it('105–106 change shift, staff beyond first 60', async () => {
  await seed(
    Array.from({ length: 61 }, (_, i) => {
      const id = staff.id + (i || '');
      return ['staffRoster/' + id, { ...staff, id, updatedAt: serverTimestamp() }];
    }),
  );
  await denied(client.updateStaffShiftStatus(staff.id, 'busy'));
  await desk.updateStaffShiftStatus(staff.id, 'busy');
  assert.equal((await read('staffRoster/' + staff.id, desk)).shiftStatus, 'busy');
  await desk.updateStaffShiftStatus(staff.id, 'on_duty');
  assert.equal((await desk.fetchStaffRoster()).filter((s) => s.id.startsWith(staff.id)).length, 61);
});
const sos = {
  userId: user,
  destinationId,
  clientName: 'Test',
  contactPhone: '000',
  category: 'general_sos',
  urgency: 'critical',
  locationText: 'Test area',
  description: 'Synthetic request',
};
it('108–110 dispatch, SLA and cancellation finality', async () => {
  await denied(other.createEmergencyRequest(sos));
  const sosId = await client.createEmergencyRequest(sos),
    key = 'emergencyRequests/' + sosId;
  assert.equal((await read(key)).slaTargetMinutes, 10);
  const dispatch = { sosId, status: 'dispatched', assignedStaff: staff, dispatchNotes: 'On route' };
  await denied(other.dispatchEmergencyRequest(dispatch));
  await desk.dispatchEmergencyRequest(dispatch);
  const next = await read(key);
  assert.equal(next.status, 'dispatched');
  assert.equal(next.assignedStaffId, staff.id);
  assert.equal(next.slaTargetMinutes, 8);
  const id = await client.createEmergencyRequest({ ...sos, urgency: 'high' });
  await denied(other.cancelOwnEmergencyRequest(id));
  await client.cancelOwnEmergencyRequest(id);
  assert.equal((await read('emergencyRequests/' + id)).status, 'cancelled');
  await desk.dispatchEmergencyRequest({ sosId, status: 'resolved' });
  await assert.rejects(desk.dispatchEmergencyRequest(dispatch), /closed/);
  await assert.rejects(desk.dispatchEmergencyRequest({ ...dispatch, sosId: id }), /closed/);
});
it('107 SOS inbox includes recent cases beyond 30', async () => {
  await seed(
    Array.from({ length: 30 }, (_, i) => {
      const id = 'a' + tag + i;
      return [
        'emergencyRequests/' + id,
        { ...sos, id, status: 'resolved', slaTargetMinutes: 10, ...stamp() },
      ];
    }),
  );
  const id = await client.createEmergencyRequest(sos);
  await denied(other.fetchEmergencyRequests(user));
  assert.ok((await desk.fetchEmergencyRequests(admin, true)).some((r) => r.id === id));
  assert.ok((await client.fetchEmergencyRequests(user)).some((r) => r.id === id));
});
it('113 admin reply appears in thread', async () => {
  const enquiryId = await client.createCustomerEnquiry({
    userId: user,
    destinationId,
    subjectTitle: 'Synthetic',
    clientName: 'Test',
    clientEmail: 'client@example.test',
    clientPhone: '000',
    message: 'Please send details',
    intentId: crypto.randomUUID(),
    enquiryType: 'property_question',
  });
  const thread = 'enquiries/' + enquiryId;
  const reviewed = await read(thread, desk);
  const reply = { enquiryId, status: 'replied', adminReply: 'Details' };
  await denied(other.replyToCustomerEnquiry(reply));
  await desk.replyToCustomerEnquiry({ ...reply, reviewed });
  const r = await read(thread);
  assert.equal(r.status, 'replied');
  assert.equal(r.adminReply, 'Details');
  assert.equal(r.messages.at(-1).text, 'Details');
  const close = { enquiryId, status: 'closed' };
  await assert.rejects(desk.replyToCustomerEnquiry(close), /Review the enquiry first/);
  await assert.rejects(desk.replyToCustomerEnquiry({ ...close, reviewed }), /Enquiry changed/);
  const latest = await read(thread, desk);
  assert.equal(latest.status, 'replied');
  await desk.replyToCustomerEnquiry({ ...close, reviewed: latest });
  const closed = await read(thread);
  assert.equal(closed.status, 'closed');
  assert.equal(closed.adminReply, 'Details');
  assert.deepEqual(closed.messages, r.messages);
  await assert.rejects(desk.replyToCustomerEnquiry(reply), /closed/);
});
it('168 read receipt, ownership and retries', async () => {
  const key = path + '/notifications/' + tag;
  await seed([[key, { read: false, title: 'Synthetic' }]]);
  await denied(other.markNotificationRead(user, tag));
  await client.markNotificationRead(user, tag);
  await client.markNotificationRead(user, tag);
  assert.deepEqual(await read(key), { read: true, title: 'Synthetic' });
});
it('86–87 orphaned profile must not leave a half-approved document', async () => {
  const uid = 'orphan_' + tag;
  const key = 'users/' + uid + '/kycDocuments/doc_contract';
  const upload = await read(path + '/kycDocuments/doc_contract');
  const publicMeta = await read(path);
  await seed([
    ['users/' + uid, { ...publicMeta, uid }],
    [key, { ...upload, userId: uid }],
  ]);
  assert.equal(await decide(uid,'doc_contract','original'),409);
  assert.equal((await read(key, desk)).status, 'uploaded');
  assert.equal(await decide(uid,'doc_contract','reject'),409);
  assert.equal((await read(key, desk)).status, 'uploaded');
});
it('86–87 competing decisions produce exactly one final result', async () => {
  const outcomes = await Promise.all([
    decide(user, 'doc_contract','original'),
    decide(user, 'doc_contract','reject'),
  ]);
  assert.deepEqual(outcomes.sort(), [200,409]);
  const result = await read(path + '/kycDocuments/doc_contract');
  assert.ok(['verified', 'missing'].includes(result.status));
  assert.equal((await read(profile)).kycStatus, 'verified');
  assert.equal((await read(path)).kycStatus, 'verified');
});

it('isolates regional favorites and rejects unknown fields',async()=>{
  const ref=uid=>doc(env.authenticatedContext(uid,{email_verified:true}).firestore(),'users/favA/favorites/phuket');
  const mine=ref('favA');
  await setDoc(mine,{homes:['unit1'],services:['transfer'],experiences:['boat']});
  assert.deepEqual((await getDocFromServer(mine)).data().homes,['unit1']);
  await assert.rejects(getDocFromServer(ref('favB')), {code:'permission-denied'});
  await assert.rejects(updateDoc(ref('favB'),{homes:[]}), {code:'permission-denied'});
  await assert.rejects(updateDoc(mine,{extra:true}), {code:'permission-denied'});
});

it('R26 verifies the stored attachment and audits its generation', {
  skip: !process.env.FIREBASE_STORAGE_EMULATOR_HOST,
}, async () => {
  const user = 'attachment_' + tag;
  const client = await api(user);
  const path = 'users/' + user;
  const profile = path + '/private/profile';
  await client.ensureUserAccount(
    { uid:user, email:user + '@example.test', displayName:'Attachment', emailVerified:true },
    destinationId, 'Phuket',
  );
  const host = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  assert.match(host, /^(localhost|127\.0\.0\.1):\d+$/);
  assert.ok(!process.env.STORAGE_EMULATOR_HOST || process.env.STORAGE_EMULATOR_HOST === 'http://' + host);
  const { getStorage } = await import('firebase-admin/storage');
  const { storageBucket } = JSON.parse(readFileSync('firebase-applet-config.json', 'utf8'));
  const storagePath = path + '/kyc/contract/' + tag + '.pdf';
  const file = getStorage(getApp('ledger')).bucket(storageBucket).file(storagePath);
  const downloadUrl = 'https://firebasestorage.googleapis.com/v0/b/' + storageBucket + '/o/' + encodeURIComponent(storagePath);
  await client.uploadKycDoc(user, 'contract', 'test.pdf', '1 KB', 'Synthetic', {
    storagePath, downloadUrl, contentType: 'application/pdf',
  });
  try {
    const save = contentType => file.save(Buffer.from('%PDF-1.4\n% synthetic\n%%EOF'), {
      resumable: false, metadata: { contentType },
    });
    await save('image/jpeg');
    assert.equal(await decide(user, 'doc_contract', 'attachment'), 409);
    assert.equal((await read(path + '/kycDocuments/doc_contract', client)).status, 'uploaded');
    await save('application/pdf');
    const [meta] = await file.getMetadata();
    assert.equal(await decide(user, 'doc_contract', 'attachment'), 200);
    assert.equal((await read(profile, client)).kycStatus, 'verified');
    const events = await ledgerDb().collection('kycReviews').where('uid', '==', user).get();
    const approvals = events.docs.filter(d => d.get('method') === 'attachment');
    assert.equal(approvals.length, 1);
    assert.equal(approvals[0].get('generation'), String(meta.generation));
  } finally {
    await file.delete({ignoreNotFound:true});
  }
});
