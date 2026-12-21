import { observeListenRecovery } from './firestoreBackoff';
import assert from 'node:assert/strict';
import { after, before, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDocFromServer, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import type { CustomerEnquiry, EnquiryType } from '../src/types';
import { planSupplierImport, supplierHeaders } from '../src/domain/supplierImport';
import { commitSupplierImport } from '../src/services/supplierImport';
import { changePublication, type SupplierListing } from '../src/services/supplierPublication';

type Api = Pick<
  typeof import('../src/services/firestoreService'),
  'createCustomerEnquiry' | 'fetchCustomerEnquiries' | 'appendEnquiryMessage'
> &
  Pick<typeof import('../src/services/realtime'), 'subscribeUserOps'> & { loseAcknowledgement(): void; bindDb(store: Firestore): void };
let env: RulesTestEnvironment;
let bundle: string;
const tag = crypto.randomUUID();
const admin = 'ops_' + tag,
  owner = 'partner_' + tag,
  user = 'client_' + tag;
const roles = new Map<string, Api>();

// The production module imports a singleton. Bind the actual writer, reader,
// realtime listener and transaction to different SDK contexts without modifying
// the app or initializing the configured Firebase project. No fake data responses.
async function api(uid: string) {
  if (!roles.has(uid)) {
    const module: Api = await import(bundle + '#' + uid);
    const context =
      uid === 'guest'
        ? env.unauthenticatedContext()
        : env.authenticatedContext(uid, {
            email_verified: uid !== 'unverified',
            email: uid + '@example.test',
          });
    module.bindDb(context.firestore() as unknown as Firestore);
    roles.set(uid, module);
  }
  return roles.get(uid)!;
}

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(host, /^(localhost|127\.0\.0\.1):\d+$/);
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
      export {createCustomerEnquiry, fetchCustomerEnquiries, appendEnquiryMessage} from './src/services/firestoreService';
      export {subscribeUserOps} from './src/services/realtime';
      export {bindDb} from './src/firebase';
      export {loseAcknowledgement} from 'firebase/firestore';
    `,
    },
    write: false,
    bundle: true,
    platform: 'node',
    format: 'esm',
    plugins: [
      {
        name: 'crm-local-bindings',
        setup(builder) {
          builder.onResolve({filter:/^firebase\/firestore$/},()=>({path:'sdk',namespace:'fault'}));
          builder.onResolve({filter:/^file:/},args=>({path:args.path,external:true}));
          builder.onLoad({filter:/.*/,namespace:'fault'},()=>({
            contents:`
              import * as sdk from '${import.meta.resolve('firebase/firestore')}';
              export * from '${import.meta.resolve('firebase/firestore')}';
              let lost=false;
              export function loseAcknowledgement(){ lost=true; }
              export async function setDoc(...args){
                await sdk.setDoc(...args);
                if(lost) throw Error('Synthetic lost acknowledgement');
              }
              export async function getDocFromServer(...args){
                if(lost){ lost=false; throw Error('Synthetic connection loss'); }
                return sdk.getDocFromServer(...args);
              }
            `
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
    Buffer.from(result.outputFiles[0].text + '\n//# sourceURL=crm-local.mjs').toString('base64');
  env = await initializeTestEnvironment({
    projectId: 'demo-crm-queues',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    // A targeted service request must have an active agreement.
    await setDoc(doc(db,'partnerAccounts','partner1'), {
      id:'partner1', userId:owner, destinationId:'phuket', status:'approved', track:'service_provider',
    });
    await setDoc(doc(db,'serviceProviders','svc1'), {
      ownerId:owner, destinationId:'phuket', approvalStatus:'approved', partnerId:'partner1',
    });
    for (const id of ['rental1','stay1','foreign81','away81'])
      await setDoc(doc(db,'bookings',id), {
        userId: id === 'foreign81' ? owner : user,
        destinationId: id === 'away81' ? 'samui' : 'phuket',
      });
  });
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'admins', admin), { active: true }),
  );
});
after(async () => {
  await env?.cleanup();
});

const channels: Record<EnquiryType, Partial<Parameters<Api['createCustomerEnquiry']>[0]>> = {
  property_question: { propertyId: 'project1', propertyCode: 'P01', unitName: 'Suite', guests: 2 },
  booking_inquiry: { propertyId: 'the-title-legendary-bang-tao', unitName: 'D201', guests: 3, checkInDate: '2030-02-01', checkOutDate: '2030-02-03' },
  rental_booking: { relatedBookingId: 'rental1', targetOwnerId: owner },
  purchase_inquiry: { propertyId: 'project2', unitName: 'Studio' },
  service_enquiry: { targetOwnerId: owner, serviceId: 'svc1', partnerId: 'partner1' },
  experience_enquiry: { targetOwnerId: owner, serviceId: 'tour1', checkInDate: '2030-02-01' },
  life_situation: { urgency: 'urgent', situationCategory: 'health_safety', relatedBookingId: 'stay1' },
  partner_application: { partnerId: 'application1' },
};
function input(enquiryType: EnquiryType) {
  return {
    userId: user,
    destinationId: 'phuket',
    subjectTitle: 'Synthetic ' + enquiryType,
    clientName: 'Test',
    clientEmail: 'client@example.test',
    clientPhone: '000',
    message: 'Please send details',
    intentId: crypto.randomUUID(),
    ...channels[enquiryType],
    enquiryType,
  };
}
async function find(uid: string, id: string) {
  return (await (await api(uid)).fetchCustomerEnquiries(uid, uid === admin)).find((row) => row.id === id);
}

for (const kind of Object.keys(channels) as EnquiryType[]) {
  it(kind + ' reaches the right inbox and retains the exchange after retry and closure', async () => {
    const buyer = await api(user);
    const payload = input(kind);
    const id = await buyer.createCustomerEnquiry(payload);
    const initial = await find(admin, id);
    assert.equal(initial?.status, 'new');
    assert.equal(initial?.enquiryType, kind);
    assert.equal(initial.messages?.length, 1);
    // Rental requests may still arrive with the supplier ID from an older
    // client. myUNO hosts the conversation, even for a supplier-owned home.
    const partnerInbox = kind === 'service_enquiry' || kind === 'experience_enquiry';
    for (const [name, value] of Object.entries(channels[kind])) {
      const expected = name === 'targetOwnerId' && !partnerInbox ? undefined : value;
      assert.equal(initial[name as keyof CustomerEnquiry], expected);
    }
    assert.equal(Boolean(await find(owner, id)), partnerInbox);
    assert.equal(await find('unrelated', id), undefined);
    if (kind === 'rental_booking') {
      assert.equal(payload.targetOwnerId, owner);
      assert.equal(initial.targetOwnerId, undefined);
      await assert.rejects((await api(owner)).appendEnquiryMessage({
        enquiryId:id, senderName:'Listing supplier', senderRole:'partner', text:'Private reply',
      }));
    }
    const responder = await api(partnerInbox ? owner : admin);
    await responder.appendEnquiryMessage({
      enquiryId: id,
      senderName: 'Desk',
      senderRole: partnerInbox ? 'partner' : 'admin',
      text: 'Available',
    });
    assert.equal((await find(user, id))?.status, 'replied');
    await buyer.appendEnquiryMessage({
      enquiryId: id,
      senderName: 'Test',
      senderRole: 'client',
      text: 'Please confirm',
    });
    assert.equal((await find(admin, id))?.status, 'new');
    await (
      await api(admin)
    ).appendEnquiryMessage({
      enquiryId: id,
      senderName: 'Desk',
      senderRole: 'admin',
      text: 'Confirmed',
      nextStatus: 'closed',
    });
    assert.equal(await buyer.createCustomerEnquiry(payload), id);
    const end = await find(user, id);
    assert.equal(end?.status, 'closed');
    assert.deepEqual(
      end.messages?.map((m) => m.text),
      ['Please send details', 'Available', 'Please confirm', 'Confirmed'],
    );
    await assert.rejects(
      buyer.appendEnquiryMessage({ enquiryId: id, senderName: 'Test', senderRole: 'client', text: 'Late' }),
    );
  });
}
it('simultaneous retries converge, while a separate intent creates another case', async () => {
  const buyer = await api(user);
  const data = input('service_enquiry');
  const ids = await Promise.all([buyer.createCustomerEnquiry(data), buyer.createCustomerEnquiry(data)]);
  assert.equal(ids[0], ids[1]);
  assert.notEqual(await buyer.createCustomerEnquiry({ ...data, intentId: crypto.randomUUID() }), ids[0]);
});
it('guest, unverified and empty requests cannot enter the inbox', async () => {
  const ops = await api(admin);
  const before = await ops.fetchCustomerEnquiries(admin, true);
  for (const uid of ['guest', 'unverified']) {
    const client = await api(uid);
    await assert.rejects(client.createCustomerEnquiry({ ...input('booking_inquiry'), userId: uid }));
  }
  await assert.rejects(
    (await api(user)).createCustomerEnquiry({ ...input('service_enquiry'), message: ' ' }),
  );
  assert.equal((await ops.fetchCustomerEnquiries(admin, true)).length, before.length);
});
it('live client, partner and admin queues see a scheduled case, follow-up and closure without reload', async () => {
  const buyer = await api(user);
  const partner = await api(owner);
  const ops = await api(admin);
  const rows = new Map<string, CustomerEnquiry[]>();
  const ready = new Set<string>();
  const users = [user, owner, admin];
  const recovery = observeListenRecovery();
  const stop = [buyer, partner, ops].map((client, i) => {
    const uid = users[i];
    return client.subscribeUserOps(uid, uid === admin, {
      enquiries: (list) => rows.set(uid, list),
      enquiriesSynced: (synced) => {
        if (synced) ready.add(uid);
        else ready.delete(uid);
      },
    });
  });
  try {
    async function waitUntil(match: () => boolean) {
      const until = Date.now() + 10000;
      while (Date.now() < recovery.deadline(until)) {
        if (match()) return true;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return false;
    }
    // This test exercises updates reaching open queues. The operator's grant
    // and all queue queries must be confirmed by the emulator before the write.
    assert.ok(await waitUntil(() => ready.size === users.length), 'All three queues must be live before submitting');
    const id = await buyer.createCustomerEnquiry(input('experience_enquiry'));
    async function seen(status: string, messages: number) {
      const synchronized = await waitUntil(() => users.every((uid) => rows.get(uid)?.some(
        (row) => row.id === id && row.status === status && row.messages?.length === messages,
      )));
      if (synchronized) return;
      const states = users.map((uid, i) => {
        const row = rows.get(uid)?.find(item => item.id === id);
        return [['buyer','partner','operator'][i], rows.get(uid)?.length, row?.status, row?.messages?.length];
      });
      assert.fail('Expected three synchronized queues: ' + status + ' ' + JSON.stringify(states));
    }
    await seen('new', 1);
    await partner.appendEnquiryMessage({
      enquiryId: id,
      senderRole: 'partner',
      senderName: 'Operator',
      text: 'Appointment confirmed',
      nextStatus: 'scheduled',
    });
    await seen('scheduled', 2);
    await buyer.appendEnquiryMessage({
      enquiryId: id,
      senderRole: 'client',
      senderName: 'Test',
      text: 'See you there',
    });
    await seen('scheduled', 3);
    await ops.appendEnquiryMessage({
      enquiryId: id,
      senderRole: 'admin',
      senderName: 'Desk',
      text: 'Resolved',
      nextStatus: 'closed',
    });
    await seen('closed', 4);
  } finally {
    recovery.stop();
    stop.forEach((fn) => fn());
  }
});
it('implicit submission retry preserves the original thread; a changed request opens a new case', async () => {
  const buyer = await api(user);
  const { intentId: _, ...payload } = input('life_situation');
  const first = await buyer.createCustomerEnquiry(payload);
  await (
    await api(admin)
  ).appendEnquiryMessage({ enquiryId: first, senderRole: 'admin', senderName: 'Desk', text: 'Received' });
  const again = await buyer.createCustomerEnquiry(payload);
  assert.equal(first, again);
  assert.equal((await find(user, first))?.messages?.length, 2);
  assert.notEqual(await buyer.createCustomerEnquiry({ ...payload, message: 'Separate request' }), first);
});
it('writer clamps lengths, guest count and attachment metadata without downloading files', async () => {
  const buyer = await api(user);
  const id = await buyer.createCustomerEnquiry({
    ...input('property_question'),
    guests: 101,
    message: 'a'.repeat(2001),
    subjectTitle: 'b'.repeat(201),
  });
  const initial = await find(admin, id);
  assert.equal(initial?.subjectTitle.length, 200);
  assert.equal(initial?.guests, 100);
  assert.equal(initial?.message.length, 2000);
  await buyer.appendEnquiryMessage({
    enquiryId: id,
    senderRole: 'client',
    senderName: 'Test',
    text: 'Attachments',
    attachments: [
      { name: 'ignored', url: 'https://example.invalid/ignored' },
      ...Array.from({ length: 6 }, (_, i) => ({
        name: 'file' + i,
        url: 'https://firebasestorage.googleapis.com/v0/b/demo-onestop/o/test' + i,
      })),
    ],
  });
  assert.deepEqual(
    (await find(admin, id))?.messages?.at(-1)?.attachments?.map((item) => item.name),
    ['file0', 'file1', 'file2', 'file3', 'file4'],
  );
});

it('OSS-17 lost commit acknowledgement, unavailable readback and module reload preserve the original enquiry',async()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const storage=new Map<string,string>();
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:(k:string)=>storage.get(k)??null, setItem:(k:string,v:string)=>storage.set(k,v)
  }});
  try {
    const {intentId,...payload}=input('life_situation');
    payload.subjectTitle='Recovery '+crypto.randomUUID();
    const buyer=await api(user);
    buyer.loseAcknowledgement();
    await assert.rejects(buyer.createCustomerEnquiry({...payload,unitName:undefined}),/lost acknowledgement/);
    const matches=async()=> (await (await api(admin)).fetchCustomerEnquiries(admin,true))
      .filter(row=>row.subjectTitle===payload.subjectTitle);
    const first=await matches();
    assert.equal(first.length,1);
    const fresh:Api=await import(bundle+'#reloaded-'+crypto.randomUUID());
    fresh.bindDb(env.authenticatedContext(user,{email_verified:true,email:'buyer@example.test'}).firestore() as unknown as Firestore);
    assert.equal(await fresh.createCustomerEnquiry(JSON.parse(JSON.stringify(payload))),first[0].id);
    assert.equal((await matches()).length,1);
    assert.notEqual(await fresh.createCustomerEnquiry({...payload,intentId}),first[0].id);
    assert.equal((await matches()).length,2);
    assert.ok(!JSON.stringify([...storage]).includes(payload.subjectTitle));
  } finally {
    if(original) Object.defineProperty(globalThis,'sessionStorage',original);
    else Reflect.deleteProperty(globalThis,'sessionStorage');
  }
});

it('rejects missing, foreign and out-of-region stay links', async () => {
  const buyer = await api(user);
  for (const relatedBookingId of ['missing81', 'foreign81', 'away81'])
    await assert.rejects(buyer.createCustomerEnquiry({...input('life_situation'), relatedBookingId}), {code:'permission-denied'});
});

it('imported supplier offer reaches CRM only after approval and preserves existing conversations on withdrawal', async () => {
  const member = (uid: string) => env.authenticatedContext(uid, {
    email_verified: true, email: uid + '@example.test',
  }).firestore() as unknown as Firestore;
  const supplier = member(owner), operator = member(admin);
  const buyer = await api(user);
  const guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
  const plan = await planSupplierImport('service',
    // The first UUID group has at most eight digits, so the public-text phone filter
    // cannot mistake the synthetic name for contact details on a random run.
    supplierHeaders.service + '\nAirport pickup ' + tag.slice(0, 8) + ',driver,25,per_hour,Transfer',
    { uid: owner, destinationId: 'phuket', listings: [], verticals: [] });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.rows.length, 1);
  await commitSupplierImport(supplier, plan, owner, 'phuket');
  const { listing } = plan.rows[0];
  const read = async () => (await getDocFromServer(doc(operator, 'serviceProviders', listing.id))).data() as SupplierListing;
  const publicRef = doc(guest, 'serviceProviders', listing.id);
  const request = () => ({ ...input('service_enquiry'), serviceId: listing.id, partnerId: undefined });
  await assert.rejects(getDocFromServer(publicRef), { code: 'permission-denied' });
  await assert.rejects(buyer.createCustomerEnquiry(request()));
  await changePublication(operator, await read(), { type: 'approve' });
  assert.equal((await getDocFromServer(publicRef)).get('approvalStatus'), 'approved');
  const payload = request();
  const id = await buyer.createCustomerEnquiry(payload);
  assert.equal(await buyer.createCustomerEnquiry(payload), id);
  assert.equal((await find(owner, id))?.serviceId, listing.id);
  assert.equal((await find(admin, id))?.status, 'new');
  assert.equal(await find('unrelated', id), undefined);
  await changePublication(operator, await read(), { type: 'withdraw' });
  await assert.rejects(getDocFromServer(publicRef), { code: 'permission-denied' });
  await assert.rejects(buyer.createCustomerEnquiry(request()));
  assert.equal(await buyer.createCustomerEnquiry(payload), id);
  await (await api(owner)).appendEnquiryMessage({
    enquiryId: id, senderName: 'Supplier', senderRole: 'partner', text: 'Existing request confirmed',
  });
  assert.equal((await find(user, id))?.status, 'replied');
});

it('known property, experience and charter listings cannot accept new requests while unpublished', async () => {
  const buyer = await api(user);
  for (const collection of ['properties', 'catalogOfferings', 'charters']) {
    const id = collection + '_' + tag;
    const setStatus = (approvalStatus: string) => env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), collection, id), { ownerId: owner, destinationId: 'phuket', approvalStatus });
    });
    const request = () => collection === 'properties'
      ? { ...input('property_question'), propertyId: id }
      : { ...input('experience_enquiry'), serviceId: id };
    await setStatus('pending');
    await assert.rejects(buyer.createCustomerEnquiry(request()));
    await setStatus('approved');
    const thread = await buyer.createCustomerEnquiry(request());
    await setStatus('rejected');
    await assert.rejects(buyer.createCustomerEnquiry(request()));
    assert.equal((await find(user, thread))?.status, 'new');
  }
});


it('known listing requests reject forged recipients or regions; property conversations stay staff-only', async () => {
  const buyer = await api(user);
  const db = env.authenticatedContext(user, { email_verified: true }).firestore() as unknown as Firestore;
  const adminDb = env.authenticatedContext(admin, { email_verified: true }).firestore() as unknown as Firestore;
  for (const collection of ['serviceProviders', 'catalogOfferings', 'charters']) {
    const listingId = 'routing_' + collection + '_' + tag;
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), collection, listingId), {
      ownerId: owner, destinationId: 'phuket', approvalStatus: 'approved',
    }));
    const request = () => ({ ...input('experience_enquiry'), serviceId: listingId });
    await assert.rejects(buyer.createCustomerEnquiry({ ...request(), targetOwnerId: 'unrelated' }), { code: 'permission-denied' });
    await assert.rejects(buyer.createCustomerEnquiry({ ...request(), destinationId: 'samui' }), { code: 'permission-denied' });
    const correct = await buyer.createCustomerEnquiry(request());
    assert.equal((await find(owner, correct))?.serviceId, listingId);
    const desk = await buyer.createCustomerEnquiry({ ...request(), targetOwnerId: undefined });
    assert.equal((await find(admin, desk))?.serviceId, listingId);
    assert.equal(await find(owner, desk), undefined);
  }
  const propertyId = 'routing_property_' + tag;
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(),'properties',propertyId), {
    ownerId: owner, destinationId: 'phuket', approvalStatus: 'approved',
  }));
  const payload = { ...input('property_question'), propertyId };
  await assert.rejects(buyer.createCustomerEnquiry({ ...payload, destinationId: 'samui' }), { code: 'permission-denied' });
  const id = await buyer.createCustomerEnquiry(payload);
  const good = (await getDocFromServer(doc(adminDb,'enquiries',id))).data()!;
  // The application writer removes the owner on property enquiries. Test a direct client bypass.
  const forged = 'enq_forged_' + tag;
  await assert.rejects(setDoc(doc(db,'enquiries',forged), {
    ...good, id: forged, targetOwnerId: 'unrelated', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }), { code: 'permission-denied' });
  assert.equal(await find('unrelated', id), undefined);
});
