import { doc, runTransaction, serverTimestamp, type Firestore, type Timestamp } from 'firebase/firestore';
import type { CharterListing } from '../types';
import { buildFleetListing, type FleetDraft } from '../domain/fleetDraft';

export type FleetRow = CharterListing & { updatedAt?: Timestamp };

export async function changeFleetListing(
  db: Firestore, row: FleetRow, uid: string, action: 'withdraw' | 'resubmit' | FleetDraft
) {
  const ref = doc(db, 'charters', row.id);
  await runTransaction(db, async tx => {
    const saved = (await tx.get(ref)).data() as FleetRow | undefined;
    if (!saved || saved.ownerId !== uid || saved.id !== row.id || saved.destinationId !== row.destinationId ||
        !row.updatedAt || !saved.updatedAt?.isEqual(row.updatedAt) || saved.approvalStatus !== row.approvalStatus)
      throw Error('stale');
    const updatedAt = serverTimestamp();
    if (typeof action === 'string') {
      if ((action === 'resubmit') !== (saved.approvalStatus === 'rejected')) throw Error('stale');
      tx.update(ref, { approvalStatus: action === 'withdraw' ? 'rejected' : 'pending', updatedAt });
    } else {
      const input = buildFleetListing(action, row.destinationId);
      if (!input || saved.approvalStatus === 'approved') throw Error('invalid');
      tx.update(ref, { ...input, updatedAt });
    }
  });
}
