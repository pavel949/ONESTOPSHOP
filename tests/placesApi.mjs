// The request service next to a browser journey, on the same dedicated demo-onestop emulator. Run with `node --import tsx`.
import express from 'express';
import { registerPlaceRequests } from '../server/placeRequests.ts';

export async function placesApi({ db, auth, owner = async () => '' }) {
  const web = express().use(express.json());
  web.set('trust proxy', true);
  registerPlaceRequests(web, {
    db: () => db,
    user: async (req) => auth.verifyIdToken((req.get('authorization') ?? '').replace('Bearer ', '')).catch(() => null),
    admin: async (user) => (await db.doc('admins/' + user.uid).get()).exists,
    owner,
  });
  const server = web.listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  return { port: server.address().port, close: () => new Promise((done) => server.close(done)) };
}
