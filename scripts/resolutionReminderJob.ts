import { getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { initLedger, ledgerDb, isLedgerAdmin } from '../server/ledger';
import { deliverResolutionReminders } from '../server/resolutionReminders';
import config from '../firebase-applet-config.json';

// A private Cloud Run Job, never registered on the public web application.
async function main(){
  const e=process.env;
  if(process.argv.length!==3 || process.argv[2]!=='--apply' ||
    e.CLOUD_RUN_JOB!=='oss-resolution-reminders' || !e.CLOUD_RUN_EXECUTION ||
    e.LEDGER_PROJECT_ID!==config.projectId || !config.firestoreDatabaseId ||
    e.RESOLUTION_DATABASE!==config.firestoreDatabaseId ||
    e.FIRESTORE_EMULATOR_HOST || e.FIREBASE_AUTH_EMULATOR_HOST ||
    e.FIREBASE_SERVICE_ACCOUNT_JSON || e.GOOGLE_APPLICATION_CREDENTIALS)
    throw Error('Invalid target');
  if(!initLedger())throw Error('Ledger unavailable');
  const db=ledgerDb();
  if(!db)throw Error('Database unavailable');
  try {
    const result=await deliverResolutionReminders(db,Date.now(),async uid=>{
      const user=await getAuth(getApp('ledger')).getUser(uid);
      return !user.disabled && user.emailVerified && isLedgerAdmin(user);
    });
    console.log(JSON.stringify(result));
    if(result.failed)process.exitCode=1;
  } finally {
    await db.terminate();
  }
}
main().catch(()=>{
  console.error('Reminder run refused or failed. Check job identity, target and permissions.');
  process.exitCode=1;
});
