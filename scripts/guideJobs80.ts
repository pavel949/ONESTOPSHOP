// One pass for a server-side scheduler when the web service can scale to zero.
// Requires explicit target confirmation. Never opens a public HTTP endpoint.
import { initLedger, ledgerDb } from '../server/ledger';
import { deliverGuidePage } from '../server/guideDelivery';
import { monitorLegalNews } from '../server/guideWatch';
import firebaseConfig from '../firebase-applet-config.json';

async function main() {
  const target = process.env.LEDGER_PROJECT_ID || firebaseConfig.projectId;
  if (process.argv[2] !== target || !target)
    throw Error('Explicit project ID required');
  if (!initLedger()) throw Error('Admin SDK unavailable');
  const db = ledgerDb()!;
  try {
    if (process.env.GUIDE_DELIVERY_ENABLED === 'true') {
      let sent = 0;
      for (let page = 0; page < 30; page++) {
        const result = await deliverGuidePage(db);
        sent += result.sent;
        if (!result.more) break;
      }
      console.log('Guide inbox deliveries', sent);
    }
    if (
      process.env.GUIDE_WATCH_ENABLED === 'true' &&
      !process.env.FIRESTORE_EMULATOR_HOST
    )
      console.log('Government updates observed', await monitorLegalNews(db));
  } finally {
    await db.terminate();
  }
}
main().catch(() => {
  console.error(
    'Guide jobs failed. Verify target, permissions, index and feed.',
  );
  process.exitCode = 1;
});
