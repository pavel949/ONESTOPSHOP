// Read-only data-model integrity audit. Writes nothing; prints problems per collection.
//
//   Emulator:  FIRESTORE_EMULATOR_HOST=127.0.0.1:8585 GCLOUD_PROJECT=demo-onestop \
//              node scripts/auditIntegrity.mjs
//   Cloud Shell: GOOGLE_APPLICATION_CREDENTIALS=... GCLOUD_PROJECT=<prod> \
//              node scripts/auditIntegrity.mjs --project <prod>
//
// Checks: required fields and enums per collection, every foreign key resolves,
// reviews point at an existing, approved and correctly typed listing, bookings and
// invoices are bound to their listing and to each other, units have a parent project,
// and ids are unique across the listing collections. Exit code 1 if any ERROR is found.
import { readFileSync } from 'node:fs';
import { initializeApp, applicationDefault, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const args = process.argv.slice(2);
const project = args.includes('--project') ? args[args.indexOf('--project') + 1] : (process.env.GCLOUD_PROJECT || 'demo-onestop');
const LIMIT = 5000;
const ID = /^[a-zA-Z0-9_-]{1,128}$/;
const report = [];
let errors = 0, warns = 0;
const err = (c, id, msg) => { errors++; report.push(`ERROR ${c}/${id}: ${msg}`); };
const warn = (c, id, msg) => { warns++; report.push(`WARN  ${c}/${id}: ${msg}`); };

const app = initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: project } : { projectId: project, credential: applicationDefault() }, 'audit');
// Production data lives in a named database; the emulator uses the default one.
const config = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));
const db = getFirestore(app, process.env.FIRESTORE_EMULATOR_HOST ? '(default)' : config.firestoreDatabaseId || '(default)');
const all = async (c) => (await db.collection(c).limit(LIMIT).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const exists = async (c, id) => !!id && (await db.doc(`${c}/${id}`).get()).exists;

const [verticals, offers, properties, stays, charters, providers, reviews, bookings, tickets, invoices, destinations, terms] =
  await Promise.all(['catalogVerticals', 'catalogOfferings', 'properties', 'stays', 'charters', 'serviceProviders', 'reviews', 'bookings', 'serviceTickets', 'invoices', 'destinations', 'commercialTerms'].map(all));
const verticalIds = new Set(verticals.map((v) => v.id));
const destIds = new Set(destinations.map((d) => d.id));
const listingIds = new Map();
for (const [c, rows] of Object.entries({ catalogOfferings: offers, properties, stays, charters }))
  for (const r of rows) listingIds.set(r.id, c);

// Uniqueness across listing collections (one id, one asset).
const seen = new Map();
for (const [c, rows] of Object.entries({ catalogOfferings: offers, properties, stays, charters, serviceProviders: providers }))
  for (const r of rows) {
    if (seen.has(r.id)) err('ids', r.id, `duplicated in ${seen.get(r.id)} and ${c}`);
    else seen.set(r.id, c);
    if (!ID.test(r.id)) err(c, r.id, 'invalid id characters');
  }

for (const v of verticals) {
  if (!['experiences', 'services', 'mobility'].includes(v.group)) err('catalogVerticals', v.id, `unknown group ${v.group}`);
  if (typeof v.isActive !== 'boolean') warn('catalogVerticals', v.id, 'isActive missing');
}
for (const o of offers) {
  if (o.destinationId && !destIds.has(o.destinationId)) warn('catalogOfferings', o.id, `destination ${o.destinationId} not registered`);
  if (!verticalIds.has(o.verticalId)) err('catalogOfferings', o.id, `vertical ${o.verticalId} does not exist`);
  if (!['pending', 'approved', 'rejected'].includes(o.approvalStatus)) err('catalogOfferings', o.id, `approvalStatus ${o.approvalStatus}`);
  if (o.approvalStatus === 'approved' && !(o.priceAmount > 0)) err('catalogOfferings', o.id, 'approved without price');
  if (o.approvalStatus === 'approved' && !/^(https:\/\/|\/(?!\/))/.test(o.image || '')) err('catalogOfferings', o.id, `image never renders: ${o.image}`);
  if (!o.ownerId) err('catalogOfferings', o.id, 'ownerId missing');
}
for (const p of [...properties, ...stays, ...charters]) {
  if (!['pending', 'approved', 'rejected'].includes(p.approvalStatus)) err('listings', p.id, `approvalStatus ${p.approvalStatus}`);
  if (p.destinationId && !destIds.has(p.destinationId)) warn('listings', p.id, `destination ${p.destinationId} not registered`);
}
for (const p of properties) {
  for (const sub of ['unitTypes', 'units']) {
    const rows = await db.collection(`properties/${p.id}/${sub}`).limit(LIMIT).get();
    for (const u of rows.docs) if (u.get('propertyId') && u.get('propertyId') !== p.id) err(`${sub}`, u.id, `propertyId ${u.get('propertyId')} does not match parent ${p.id}`);
  }
}

const offerById = new Map(offers.map((o) => [o.id, o]));
const verticalGroup = new Map(verticals.map((v) => [v.id, v.group]));
for (const r of reviews) {
  const listing = listingIds.get(r.targetId);
  if (!listing) { err('reviews', r.id, `target ${r.targetId} does not exist`); continue; }
  if (r.targetType === 'experience' || r.targetType === 'service') {
    if (listing !== 'catalogOfferings') err('reviews', r.id, `target ${r.targetId} is in ${listing}, not an offering`);
    else {
      const o = offerById.get(r.targetId);
      const expected = verticalGroup.get(o.verticalId) === 'services' ? 'service' : 'experience';
      if (expected !== r.targetType) err('reviews', r.id, `type ${r.targetType}, vertical says ${expected}`);
      if (o.approvalStatus !== 'approved') warn('reviews', r.id, `review on ${o.approvalStatus} offer ${o.id}`);
    }
  } else if (r.targetType === 'property' && listing === 'catalogOfferings') err('reviews', r.id, `property review on offering ${r.targetId}`);
  if (!(r.rating >= 1 && r.rating <= 5)) err('reviews', r.id, `rating ${r.rating}`);
  const refCol = r.referenceType === 'booking' ? 'bookings' : 'service_ticket' ? 'serviceTickets' : null;
  if (!refCol) err('reviews', r.id, `referenceType ${r.referenceType}`);
  else if (r.sample !== true && !(await exists(refCol, r.referenceId))) err('reviews', r.id, `verified review points to missing ${refCol}/${r.referenceId}`);
}

const bookingById = new Map(bookings.map((b) => [b.id, b]));
for (const b of bookings) {
  if (!['pending', 'escrow', 'active', 'completed', 'cancelled'].includes(b.status)) err('bookings', b.id, `status ${b.status}`);
  if (!listingIds.has(b.stayId)) err('bookings', b.id, `listing ${b.stayId} does not exist`);
  else {
    const owner = b.stayOwnerId;
    if (owner && owner !== 'catalog_preview') {
      const row = (await db.doc(`${listingIds.get(b.stayId)}/${b.stayId}`).get()).data();
      if (row.ownerId && row.ownerId !== owner) err('bookings', b.id, `stayOwnerId ${owner} ≠ listing owner ${row.ownerId}`);
    }
  }
}
for (const t of tickets) {
  const src = providers.some((p) => p.id === t.providerId) ? 'serviceProviders' : offerById.has(t.providerId) ? 'catalogOfferings' : null;
  if (!src) err('serviceTickets', t.id, `provider ${t.providerId} does not exist`);
  if (t.relatedBookingId && !bookingById.has(t.relatedBookingId)) warn('serviceTickets', t.id, `relatedBooking ${t.relatedBookingId} missing`);
}
for (const i of invoices) {
  if (!['unpaid', 'escrow', 'paid', 'refunded'].includes(i.status)) err('invoices', i.id, `status ${i.status}`);
  const order = bookingById.get(i.referenceId);
  if (!order) warn('invoices', i.id, `reference ${i.referenceType || 'booking'}:${i.referenceId} not found`);
  else {
    if (order.userId !== i.userId) err('invoices', i.id, `user ${i.userId} ≠ booking user ${order.userId}`);
    if (i.payeeId && order.stayOwnerId && i.payeeId !== order.stayOwnerId) err('invoices', i.id, `payee ${i.payeeId} ≠ owner ${order.stayOwnerId}`);
    if (Number(order.totalAmount) > 0 && Number(i.amount) > Number(order.totalAmount)) err('invoices', i.id, `amount ${i.amount} > booking total ${order.totalAmount}`);
  }
}
for (const t of terms) if (!['layantara', 'transfers_phuket'].includes(t.id)) warn('commercialTerms', t.id, 'id outside the rules allowlist');

console.log(`audit ${project}: verticals ${verticals.length}, offers ${offers.length}, properties ${properties.length}, stays ${stays.length}, charters ${charters.length}, providers ${providers.length}, reviews ${reviews.length}, bookings ${bookings.length}, tickets ${tickets.length}, invoices ${invoices.length}, destinations ${destinations.length}`);
console.log(report.slice(0, 200).join('\n'));
console.log(`result: ${errors} errors, ${warns} warnings${errors + warns > 200 ? ' (first 200 shown)' : ''}`);
await deleteApp(app);
process.exitCode = errors ? 1 : 0;
