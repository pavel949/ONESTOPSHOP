// Run after npm run build, with a fresh dedicated Firestore emulator.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {initializeApp, deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

const host = process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host ?? '', /^127\.0\.0\.1:\d+$/);
const projectId = 'demo-guest129';
const app = initializeApp({projectId});
const db = getFirestore(app);
const run = async (enabled = true) => {
  const {stdout} = await promisify(execFile)(process.execPath, ['dist/server.cjs','--guest-messages-once'], {
    timeout: 45000,
    env: { PATH:process.env.PATH, NODE_ENV:'production', DOTENV_CONFIG_PATH:'/dev/null',
      FIRESTORE_EMULATOR_HOST:host, LEDGER_PROJECT_ID:projectId, GUEST_MESSAGES_ENABLED:String(enabled) },
  });
  return JSON.parse(stdout.trim().split('\n').at(-1));
};
try {
  const hotel = {title:'Synthetic', destinationId:'phuket', ownerId:'host',
    rateCard:{guestMessages:{afterDeparture:true}}};
  await db.doc('properties/guestHotel').set(hotel);
  const shift = days => new Date(Date.now()+days*86400000);
  const booking = {stayId:'guestHotel', userId:'traveller', stayOwnerId:'host', status:'completed',
    checkInDate:shift(-3).toISOString().slice(0,10), durationMonths:2,durationUnit:'days',
    destinationId:'phuket',arrivedAt:shift(-3),departedAt:shift(-1)};
  await db.doc('bookings/departed').set(booking);
  await db.doc('bookings/cancelled').set({...booking,status:'cancelled'});
  const inbox=db.collection('users/traveller/notifications');
  await assert.rejects(run(false),/requires configured database and explicit enablement/);
  assert.equal((await inbox.get()).size,0);
  assert.deepEqual(await run(),{sent:1,failed:0});
  assert.deepEqual(await run(),{sent:0,failed:0});
  const notes=await inbox.get();
  assert.equal(notes.size,1);
  assert.equal(notes.docs[0].get('referenceId'),'departed');
  assert.equal(notes.docs[0].get('kind'),'stay_departure');
  assert.equal((await db.collection('guestMessageReceipts').get()).size,1);
  console.log('PASS disabled, one departure, cancelled skipped, no duplicates on cold restart');
} finally {
  await deleteApp(app);
}
