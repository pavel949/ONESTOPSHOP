// Read-only. Lists unpaid invoices whose commission was computed under the old order, where the
// catalogue section beat the partner agreement. Settle or cancel them before releasing the new order.
//   node scripts/auditCommissionOrder.mjs --project <project-id> [--database <firestore-database-id>]
import {readFileSync} from 'node:fs';
import {applicationDefault, deleteApp, initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

const value = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const config = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));
const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
const projectId = value('--project');
if (!projectId) { console.error('Pass --project <project-id>'); process.exit(1); }
const app = initializeApp({projectId, ...(emulator ? {} : {credential: applicationDefault()})}, 'commission-order');
const db = getFirestore(app, value('--database') ?? (emulator ? '(default)' : config.firestoreDatabaseId || '(default)'));
const set = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
try {
  const invoices = await db.collection('invoices').where('status', '==', 'unpaid').get();
  const affected = [];
  for (const invoice of invoices.docs) {
    const reference = invoice.get('referenceId');
    if (typeof reference !== 'string' || !reference || reference.includes('/')) continue;
    const [booking, ticket] = await db.getAll(db.doc('bookings/' + reference), db.doc('serviceTickets/' + reference));
    const listingId = booking.get('stayId') ?? ticket.get('providerId');
    if (typeof listingId !== 'string' || !listingId || listingId.includes('/')) continue;
    const listing = await db.doc('catalogOfferings/' + listingId).get();
    if (!listing.exists || set(listing.get('commissionOverridePct')) || !listing.get('partnerId') || !listing.get('verticalId')) continue;
    const [partner, section] = await db.getAll(db.doc('partnerAccounts/' + listing.get('partnerId')), db.doc('catalogVerticals/' + listing.get('verticalId')));
    const agreed = partner.get('commissionOverridePct'), rate = section.get('commissionRate');
    if (set(agreed) && set(rate) && Math.abs(agreed - rate * 100) > 0.001) affected.push({invoice: invoice.id, partnerPct: agreed, sectionPct: Math.round(rate * 1000) / 10});
  }
  console.log(JSON.stringify({unpaid: invoices.size, affected}, null, 2));
} finally { await deleteApp(app); }
