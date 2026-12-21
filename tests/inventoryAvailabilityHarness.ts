import { once } from 'node:events';
import express from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { registerInventoryAvailability } from '../server/inventoryAvailability';

export async function inventoryAvailabilityHarness(db: Firestore) {
  const app = express();
  app.use(express.json());
  registerInventoryAvailability(app, () => db);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No local HTTP test server');
  return {
    origin: 'http://127.0.0.1:' + address.port,
    close: () => new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())),
  };
}
