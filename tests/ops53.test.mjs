import { needsCalendarReview } from '../src/domain/financialSummary.ts';
import assert from 'node:assert/strict';
import { after, before, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocFromServer,
  getDocs,
  query,
  where,
  collection,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
let env;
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
    module.bindDb(context.firestore(), uid);
    roles.set(uid, module);
  }
  return roles.get(uid);
}
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(host, /^(localhost|127\.0\.0\.1):\d+$/);
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
      export * from './src/services/firestoreService';
      export {subscribeUserOps} from './src/services/realtime';
      export {CurrencyProvider} from "./src/currency";
      export {default as Panel} from "./src/components/AdminPlatformGrowthPanels";
      export {db,bindDb} from './src/firebase';
    `,
    },
    write: false,
    bundle: true,
    platform: 'node',
    format: 'esm',
    plugins: [
      {
        name: 'ops53-local-bindings',
        setup(builder) {
          builder.onResolve({ filter: /^lucide-react$/ }, (args) => ({
            path: import.meta.resolve(args.path),
            external: true,
          }));
          builder.onResolve({ filter: /^react(\/.*)?$/ }, (args) => ({
            path: import.meta.resolve(args.path),
            external: true,
          }));
          builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: import.meta.resolve('firebase/firestore'),
            external: true,
          }));
          builder.onLoad({ filter: /[/\\]src[/\\]firebase(Errors)?\.ts$/ }, () => ({
            contents: `
        export let db;
        export function bindDb(value,uid) {db=value;auth.currentUser={uid}}
        export const auth={}, OperationType={CREATE:'create',LIST:'list',UPDATE:'update'};
        export function handleFirestoreError(e){throw e}
        export function isBootstrappedAdmin(){return false}
      `,
          }));
          builder.onLoad({ filter: /contactRouting\.ts$/ }, () => ({
            contents: `
        export const buildWhatsAppUrl=()=>"#";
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
    Buffer.from(result.outputFiles[0].text + '\n//# sourceURL=ops53-local.mjs').toString('base64');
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
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
// Run actual component selectors against documents fetched from the emulator.
function selector(file, names) {
  const src = ts.createSourceFile(
    file,
    readFileSync('src/components/' + file + '.tsx', 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const expr = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(src)))
      expr.push('const ' + node.getText(src) + ';');
    ts.forEachChild(node, visit);
  }
  visit(src);
  assert.equal(expr.length, names.length);
  const js = ts.transpile(expr.join('\n'), { target: ts.ScriptTarget.ES2022 });
  return (scope) => Function(...Object.keys(scope), js + '\nreturn ' + names.at(-1))(...Object.values(scope));
}
const search = selector('AdminPlatformGrowthPanels', ['filteredPartners']);
const rating = selector('ServicesMarketplace', ['provReviews', 'avgReview']);
const selectQueue = selector('AdminPlatformGrowthPanels', ['pendingPartnerBookings']);
const queue = ({ bookings }) => selectQueue({ bookings, needsCalendarReview });
const panel = (mode, props) =>
  renderToStaticMarkup(
    createElement(
      desk.CurrencyProvider,
      null,
      createElement(desk.Panel, {
        mode,
        synced: true,
        activeDestinationId: destinationId,
        destinations: [],
        propertyComplexes: [],
        catalogOfferings: [],
        serviceProviders: [],
        invoices: [],
        registries: { commissions: {} },
        ...props,
      }),
    ),
  );
it('OSS-23: search and render last partner at both boundaries', async () => {
  const company = {
    companyName: 'Agency',
    userId: user,
    contactName: 'Synthetic Agent',
    destinationId,
    districtsServed: ['Test district'],
    email: 'test@example.test',
    phone: '000',
    track: 'property_owner',
    calendarPreference: 'partner_external',
    portfolioSummary: 'Test portfolio',
    unitOrServiceCount: 1,
  };
  await seed(
    Array.from({ length: 150 }, (_, i) => {
      const id = 'a' + tag + i;
      return [
        'partnerAccounts/' + id,
        { ...company, id, status: 'pending', verificationTier: 'pending_review', ...stamp() },
      ];
    }),
  );
  await denied(other.fetchPartnerAccounts(owner, true));
  for (const n of [151, 152]) {
    const target = 'Agency ' + n + ' ' + tag;
    const id = await client.submitPartnerApplication({ ...company, companyName: target });
    const partnerAccounts = (await desk.fetchPartnerAccounts(admin, true)).filter((p) => p.userId === user);
    assert.equal(partnerAccounts.length, n);
    const find = (partnerSearch, partnerFilter = 'all') =>
      search({ partnerAccounts, partnerSearch, partnerFilter });
    const results = find('  ' + target.toUpperCase() + '  ', 'pending');
    assert.deepEqual(
      results.map((p) => p.id),
      [id],
    );
    assert.equal(find(id, 'rejected').length, 0);
    const html = panel('partners', { partnerAccounts: results });
    for (const text of [target, company.contactName, company.email, company.portfolioSummary])
      assert.ok(html.includes(text), text);
    await desk.updatePartnerAccountAdmin({
      partnerId: id,
      status: 'approved',
      verificationTier: 'verified_partner',
      adminNotes: 'Verified ' + n,
    });
    const saved = (await client.fetchPartnerAccounts(user)).find((p) => p.id === id);
    assert.equal(saved.adminNotes, 'Verified ' + n);
    assert.equal(saved.status, 'approved');
    assert.equal((await other.fetchPartnerAccounts(owner)).length, 0);
  }
});
const provider = { id: 'svc_' + tag };
const ticket = (i) => 'ticket_' + i + '_' + tag;
const payload = (i, stars) => ({
  userId: user,
  authorName: 'Test',
  targetType: 'service',
  targetId: provider.id,
  targetTitle: 'Example',
  destinationId,
  referenceType: 'service_ticket',
  referenceId: ticket(i),
  rating: stars,
  comment: 'Example review',
});
it('OSS-24: display real scores 0/1/2/3, moderation and isolation', async () => {
  await seed(
    [0, 1, 2, 3].map((i) => [
      'serviceTickets/' + ticket(i),
      { id: ticket(i), userId: user, status: 'completed', providerId: provider.id, destinationId },
    ]),
  );
  const publicApi = await api('guest');
  const score = async () => rating({ reviews: await publicApi.fetchReviews(), provider });
  assert.equal(await score(), null);
  const first = await client.createVerifiedReview(payload(0, 5));
  assert.equal(await score(), '5.0');
  await denied(client.createVerifiedReview(payload(0, 4)));
  await client.createVerifiedReview(payload(1, 4));
  assert.equal(await score(), '4.5');
  await client.createVerifiedReview(payload(2, 4));
  assert.equal(await score(), '4.3');
  await updateDoc(doc(desk.db, 'reviews', first), { rating: 2 });
  assert.equal(await score(), '3.3');
  await deleteDoc(doc(desk.db, 'reviews', first));
  assert.equal(await score(), '4.0');
  await seed([
    [
      'reviews/prop_' + tag,
      { ...payload(3, 1), id: 'prop_' + tag, targetType: 'property', referenceType: 'booking', ...stamp() },
    ],
  ]);
  assert.equal(await score(), '4.0');
});
it('OSS-24: only the ordered service receives the review', async () => {
  const input = payload(3, 2);
  await denied(client.createVerifiedReview({ ...input, targetId: 'other_' + tag }));
  await denied(client.createVerifiedReview({ ...input, targetType: 'property' }));
  await denied(other.createVerifiedReview({ ...input, userId: owner }));
  await client.createVerifiedReview(input);
  const forged = 'alternate_' + tag;
  await denied(
    setDoc(doc(client.db, 'reviews', forged), {
      ...input,
      id: forged,
      createdAtText: '2026-01-01',
      ...stamp(),
    }),
  );
});
const booking = (id, status = 'pending', calendarOwnership = 'partner_external') => ({
  id,
  userId: user,
  stayId: 'stay_' + tag,
  stayOwnerId: owner,
  stayTitle: 'Apartment',
  clientName: 'Test',
  clientEmail: 'test@example.test',
  destinationId,
  durationMonths: 1,
  monthlyRate: 99,
  totalAmount: 99,
  checkInDate: '2030-02-01',
  status,
  calendarOwnership,
  paymentMethod: 'bank_wire',
  ...stamp(),
});
const decision = (actor, bookingId, decision = 'available') =>
  actor.confirmPartnerCalendarBooking({ bookingId, decision });
it('OSS-25: realtime queue removes confirmed item, retains decision and original history', async () => {
  const id = 'pending_' + tag;
  const cases = [
    booking(id),
    booking('done_' + tag, 'completed'),
    booking('cancel_' + tag, 'cancelled'),
    booking('own_' + tag, 'pending', 'platform_owned'),
  ];
  await seed(cases.map((b) => ['bookings/' + b.id, b]));
  let bookings = [];
  const stop = desk.subscribeUserOps(admin, true, {
    bookings: (rows) => {
      bookings = rows.filter((b) => cases.some((c) => c.id === b.id));
    },
  });
  async function until(condition) {
    for (let i = 0; i < 120; i++) {
      if (condition()) return;
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.fail('No matching server snapshot');
  }
  try {
    await until(() => bookings.length === 4);
    assert.deepEqual(
      queue({ bookings }).map((b) => b.id),
      [id],
    );
    await denied(decision(client, id));
    const patch = {
      calendarDecision: 'available',
      calendarReviewedAt: serverTimestamp(),
      calendarReviewedBy: owner,
      updatedAt: serverTimestamp(),
    };
    await denied(updateDoc(doc(other.db, 'bookings', id), { ...patch, status: 'escrow' }));
    await denied(updateDoc(doc(other.db, 'bookings', id), { ...patch, calendarReviewedBy: admin }));
    for (const b of cases.slice(1)) await assert.rejects(decision(desk, b.id));
    await decision(desk, id);
    await until(() => bookings.length === 4 && queue({ bookings }).length === 0);
    const saved = await read('bookings/' + id);
    assert.equal(saved.status, 'pending');
    assert.equal(saved.calendarDecision, 'available');
    assert.ok(saved.calendarReviewedAt);
    assert.equal(saved.totalAmount, 99);
    await assert.rejects(decision(desk, id, 'unavailable'));
    await denied(updateDoc(doc(other.db, 'bookings', id), { ...patch, calendarDecision: 'unavailable' }));
    await seed([['bookings/' + id, { ...saved, status: 'completed' }]]);
    await until(() => bookings.some((b) => b.id === id && b.status === 'completed'));
    assert.equal(queue({ bookings }).length, 0);
    assert.equal(bookings.length, 4);
  } finally {
    stop();
  }
});
it('OSS-25: rejection stays actionable; owner/admin race has one winner and never records payment', async () => {
  const id = 'declined_' + tag,
    race = 'race_' + tag;
  await seed([id, race].map((key) => ['bookings/' + key, booking(key)]));
  await decision(other, id, 'unavailable');
  const declined = await read('bookings/' + id);
  assert.equal(declined.status, 'pending');
  assert.equal(declined.calendarDecision, 'unavailable');
  assert.equal(queue({ bookings: [declined] }).length, 1);
  const html = panel('commissions', { bookings: [declined] });
  assert.ok(html.includes('Требуется решение'));
  await seed([['bookings/' + id, { ...declined, status: 'escrow' }]]);
  assert.equal(queue({ bookings: [await read('bookings/' + id)] }).length, 1);
  await seed([['bookings/' + id, { ...declined, status: 'cancelled' }]]);
  assert.equal(queue({ bookings: [await read('bookings/' + id)] }).length, 0);
  const results = await Promise.allSettled([decision(other, race), decision(desk, race, 'unavailable')]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const saved = await read('bookings/' + race);
  assert.equal(saved.status, 'pending');
  assert.ok(['available', 'unavailable'].includes(saved.calendarDecision));
});

it('OSS-24: booking review binds to stay, supports long canonical IDs', async () => {
  const referenceId = 'long_' + tag + '_' + tag;
  await seed([['bookings/' + referenceId, booking(referenceId, 'completed')]]);
  const review = {
    ...payload(9, 5),
    referenceType: 'booking',
    referenceId,
    targetType: 'property',
    targetId: 'stay_' + tag,
  };
  await denied(client.createVerifiedReview({ ...review, targetId: 'other_' + tag }));
  const id = await client.createVerifiedReview(review);
  assert.equal((await read('reviews/' + id)).targetId, review.targetId);
  await denied(client.createVerifiedReview(review));
});
it('OSS-24: explicit vertical takes precedence over legacy ID prefixes', async () => {
  const isProperty = selector('CrmProfileHub', ['isPropertyStay']);
  const propertyRows = selector('RealEstateHub', ['targetPropId', 'propReviews']);
  const offeringRows = selector('ExperiencesAndCatalog', ['offReviews']);
  for (const [stayId, verticalKey, targetType] of [
    ['arbitrary_' + tag, 'experience_charter', 'experience'],
    ['off_' + tag, 'short_term_rental', 'property'],
    ['ch_' + tag, null, 'experience'],
  ]) {
    const referenceId = 'bk_' + stayId,
      bk = { ...booking(referenceId, 'completed'), stayId, ...(verticalKey ? { verticalKey } : {}) };
    await seed([['bookings/' + referenceId, bk]]);
    assert.equal(isProperty({ bk }), targetType === 'property');
    const review = { ...payload(9, 4), referenceType: 'booking', referenceId, targetType, targetId: stayId };
    await denied(
      client.createVerifiedReview({
        ...review,
        targetType: targetType === 'experience' ? 'property' : 'experience',
      }),
    );
    await client.createVerifiedReview(review);
    const reviews = await desk.fetchReviews();
    assert.equal(
      propertyRows({ reviews, activeComplex: { id: stayId } }).length,
      targetType === 'property' ? 1 : 0,
    );
    assert.equal(
      offeringRows({ reviews, off: { id: stayId }, vert: { group: 'experiences' } }).length,
      targetType === 'experience' ? 1 : 0,
    );
  }
});
