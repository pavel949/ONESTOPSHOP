// Read-only pre-deploy audit for the canonical order binding (server/orderBindings.ts) and the
// hardened Firestore rules. It changes nothing; it only counts documents that the new checks
// would hold for manual review or reject at checkout.
//
// Usage (owner machine with Application Default Credentials, e.g. Cloud Shell):
//   GOOGLE_APPLICATION_CREDENTIALS=... LEDGER_PROJECT_ID=your-project node scripts/auditOrderBindings.mjs
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = process.env.LEDGER_PROJECT_ID || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
if (!process.env.FIRESTORE_EMULATOR_HOST && !projectId) {
  console.error('Set LEDGER_PROJECT_ID (or GOOGLE_CLOUD_PROJECT) or run against the emulator.');
  process.exit(2);
}
const app = getApps()[0] || initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore(app);

const ID = /^[a-zA-Z0-9_-]{1,128}$/;
const LISTINGS = ['stays', 'charters', 'properties', 'catalogOfferings'];
const PROBLEMS = {
  missingOwner: [], missingDestination: [], notApproved: [], badId: [],
};

function auditListing(collection, doc) {
  const d = doc.data();
  const label = `${collection}/${doc.id}`;
  if (!ID.test(doc.id)) PROBLEMS.badId.push(label);
  if (typeof d.ownerId !== 'string' || !ID.test(d.ownerId)) PROBLEMS.missingOwner.push(label);
  if (typeof d.destinationId !== 'string' || !ID.test(d.destinationId)) PROBLEMS.missingDestination.push(label);
  if (d.approvalStatus !== 'approved') PROBLEMS.notApproved.push(label);
}

async function scanCollection(name, check) {
  let last;
  let total = 0;
  for (;;) {
    const page = await (last ? db.collection(name).orderBy('__name__').startAfter(last).limit(500)
      : db.collection(name).orderBy('__name__').limit(500)).get();
    for (const doc of page.docs) { total += 1; check(doc); }
    if (page.docs.length < 500) return total;
    last = page.docs[page.docs.length - 1];
  }
}

/** Listings a new browser booking could point at. Only approved listings are bookable. */
for (const name of LISTINGS) {
  const total = await scanCollection(name, (doc) => auditListing(name, doc));
  console.log(`${name}: ${total} documents`);
}

/** Open checkout orders that the new settle() gate would hold for review. */
const open = [];
for (const name of ['bookings', 'serviceTickets']) {
  const snap = await db.collection(name).where('status', '==', 'pending').limit(500).get();
  for (const doc of snap.docs) {
    const d = doc.data();
    const owner = name === 'bookings' ? d.stayOwnerId : d.providerOwnerId;
    const listingId = name === 'bookings' ? d.stayId : d.providerId;
    const listing = typeof listingId === 'string' && ID.test(listingId)
      ? (await Promise.all(LISTINGS.map((c) => db.collection(c).doc(listingId).get()))).filter((s) => s.exists)
      : [];
    const reason = listing.length !== 1 ? 'listing unresolved'
      : listing[0].get('ownerId') !== owner ? 'owner mismatch'
        : listing[0].get('destinationId') !== d.destinationId ? 'destination mismatch'
          : !d.paymentReference ? 'no payment reference' : null;
    if (reason) open.push(`${name}/${doc.id}: ${reason}`);
  }
}

const failed = Object.values(PROBLEMS).reduce((n, rows) => n + rows.length, 0);
console.log(`\nListings missing a canonical owner: ${PROBLEMS.missingOwner.length}`);
console.log(`Listings missing a canonical destination: ${PROBLEMS.missingDestination.length}`);
console.log(`Listings not approved (not bookable anyway): ${PROBLEMS.notApproved.length}`);
console.log(`Listings with an unusable id: ${PROBLEMS.badId.length}`);
console.log(`Open orders that would go to review: ${open.length}`);
for (const [key, rows] of Object.entries(PROBLEMS)) for (const row of rows.slice(0, 20)) console.log(`  [${key}] ${row}`);
for (const row of open.slice(0, 20)) console.log(`  [open] ${row}`);
console.log('\nApproved listings without ownerId or destinationId cannot be booked after this release.');
process.exit(failed ? 1 : 0);
