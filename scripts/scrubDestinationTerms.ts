// Removes commission and other non-public keys from partner and payment entries of destinations/{id},
// and drops payment entries of a type the platform does not offer (escrow: it collects as an agent).
// That document is publicly listable; rates and contract terms belong in commercialTerms.
//
// Plan only (prints document ids and key names, never values):
//   npx tsx scripts/scrubDestinationTerms.ts
// Emulator: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-onestop npx tsx scripts/scrubDestinationTerms.ts --apply
// Production (Cloud Shell with GOOGLE_APPLICATION_CREDENTIALS), after reviewing the plan:
//   GCLOUD_PROJECT=<project-id> SCRUB_DESTINATIONS_APPLY=yes npx tsx scripts/scrubDestinationTerms.ts --apply
//
// --apply first writes the original entries of every changed document to a local backup file (mode 600).
// The backup holds the removed rates: keep it private, copy real terms into commercialTerms, then delete it.
import { initializeApp, applicationDefault, deleteApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { readFileSync, writeFileSync } from 'node:fs';
import { PUBLIC_PARTNER_KEYS, PUBLIC_PAYMENT_KEYS, PUBLIC_PAYMENT_TYPES } from '../src/domain/destinationPolicy';

type Entry = Record<string, unknown>;
export interface ScrubChange {
  id: string;
  removed: { partners: string[]; paymentMethods: string[] };
  /** Ids of payment entries dropped because their type is not offered (e.g. escrow). */
  droppedPayments: string[];
  partners: Entry[];
  paymentMethods: Entry[];
  markerMissing: boolean;
}

const pick = (entry: unknown, keys: readonly string[]): Entry => {
  const source = entry && typeof entry === 'object' ? entry as Entry : {};
  return Object.fromEntries(keys.filter(k => k in source).map(k => [k, source[k]]));
};
const extraKeys = (list: unknown, keys: readonly string[]) => [...new Set((Array.isArray(list) ? list : [])
  .flatMap(entry => Object.keys(entry && typeof entry === 'object' ? entry : {}).filter(k => !keys.includes(k))))].sort();

/** Pure: which destinations need cleaning, and their cleaned entries. */
export function planScrub(docs: { id: string; data: Entry }[]): ScrubChange[] {
  return docs.flatMap(({ id, data }) => {
    const removed = {
      partners: extraKeys(data.partners, PUBLIC_PARTNER_KEYS),
      paymentMethods: extraKeys(data.paymentMethods, PUBLIC_PAYMENT_KEYS),
    };
    const markerMissing = data.entrySchema !== 2;
    const payments = (Array.isArray(data.paymentMethods) ? data.paymentMethods : []) as Entry[];
    const offered = (m: Entry) => (PUBLIC_PAYMENT_TYPES as readonly unknown[]).includes(m?.type);
    const droppedPayments = payments.filter(m => !offered(m)).map(m => String(m?.id ?? '?'));
    if (!removed.partners.length && !removed.paymentMethods.length && !droppedPayments.length && !markerMissing) return [];
    return [{
      id, removed, droppedPayments, markerMissing,
      partners: (Array.isArray(data.partners) ? data.partners : []).map(p => pick(p, PUBLIC_PARTNER_KEYS)),
      paymentMethods: payments.filter(offered).map(m => pick(m, PUBLIC_PAYMENT_KEYS)),
    }];
  });
}

async function main() {
  const apply = process.argv.includes('--apply');
  const env = process.env;
  const emulator = !!env.FIRESTORE_EMULATOR_HOST;
  const project = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || 'demo-onestop';
  if (emulator && project !== 'demo-onestop') throw Error('Emulator mode is limited to demo-onestop');
  if (!emulator && /^demo-/i.test(project)) throw Error('Refusing to use a demo project outside the emulator');
  if (apply && !emulator && env.SCRUB_DESTINATIONS_APPLY !== 'yes')
    throw Error('Refusing to write: set SCRUB_DESTINATIONS_APPLY=yes after reviewing the plan');
  // Production uses the app's named database; the emulator uses the default one.
  const database = emulator ? '(default)' : JSON.parse(readFileSync('firebase-applet-config.json', 'utf8')).firestoreDatabaseId;
  const app = initializeApp(emulator ? { projectId: project } : { projectId: project, credential: applicationDefault() }, 'scrub-destinations');
  try {
    const db = getFirestore(app, database);
    const snap = await db.collection('destinations').get();
    const changes = planScrub(snap.docs.map(d => ({ id: d.id, data: d.data() })));
    console.log(`destinations: ${snap.size}, to clean: ${changes.length}`);
    for (const c of changes) {
      console.log(`- ${c.id}: partner keys removed [${c.removed.partners.join(', ')}], payment keys removed [${c.removed.paymentMethods.join(', ')}], payment entries dropped [${c.droppedPayments.join(', ')}]${c.markerMissing ? ', marker added' : ''}`);
    }
    if (!apply || !changes.length) return;
    const backup = `destination-terms-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const originals = Object.fromEntries(snap.docs.filter(d => changes.some(c => c.id === d.id))
      .map(d => [d.id, { partners: d.get('partners') ?? [], paymentMethods: d.get('paymentMethods') ?? [] }]));
    writeFileSync(backup, JSON.stringify(originals, null, 2), { mode: 0o600 });
    console.log(`backup of original entries: ${backup} (private; delete after moving real terms to commercialTerms)`);
    for (const c of changes) {
      await db.runTransaction(async tx => {
        const ref = db.collection('destinations').doc(c.id);
        const fresh = await tx.get(ref);
        const [again] = planScrub([{ id: c.id, data: fresh.data() ?? {} }]);
        if (!again) return;
        tx.update(ref, { partners: again.partners, paymentMethods: again.paymentMethods, entrySchema: 2, updatedAt: FieldValue.serverTimestamp() });
      });
    }
    console.log(`cleaned: ${changes.length}`);
  } finally {
    await deleteApp(app);
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Scrub failed');
    process.exitCode = 1;
  });
}
