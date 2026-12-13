import { doc, runTransaction, serverTimestamp, type Firestore, type Timestamp } from 'firebase/firestore';
import type { CatalogOffering, ServiceProvider } from '../types';

export type SupplierListing = (CatalogOffering | ServiceProvider) & { updatedAt?: Timestamp };
export type PublicationAction =
  | { type: 'approve' | 'withdraw' | 'reject' | 'resubmit' }
  | { type: 'edit'; title: string; description: string; priceAmount: number };

export function supplierCollection(row: SupplierListing) {
  return 'verticalId' in row ? 'catalogOfferings' : 'serviceProviders';
}

/** Firestore rules authorize the write. Compare the reviewed version inside the same transaction. */
export async function changePublication(db: Firestore, row: SupplierListing, action: PublicationAction) {
  const ref = doc(db, supplierCollection(row), row.id);
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const current = snap.data() as SupplierListing | undefined;
    if (!current || current.id !== row.id || current.ownerId !== row.ownerId ||
        current.approvalStatus !== row.approvalStatus || !row.updatedAt || !current.updatedAt?.isEqual(row.updatedAt)) {
      throw new Error('stale');
    }
    const status = current.approvalStatus;
    const provider = 'name' in current;
    const updatedAt = serverTimestamp();
    if (action.type === 'edit') {
      const title = action.title.trim();
      const description = action.description.trim();
      const priceAmount = action.priceAmount;
      if (status === 'approved' || title.length < 2 || title.length > 160 || !description ||
          description.length > (provider ? 1500 : 2000) || !Number.isSafeInteger(priceAmount) ||
          priceAmount < 1 || priceAmount > (provider ? 100000 : 1000000)) throw new Error('invalid');
      if (provider) {
        const patch = { name: title, description, priceAmount, updatedAt };
        if (priceAmount === current.priceAmount) tx.update(ref, patch);
        else {
          const priceRate = current.priceRate.replace(/^\$\s*\d[\d,]*(?:\.\d+)?(?=\s*(?:\/|$))/, () => '$' + priceAmount);
          if (!priceRate.startsWith('$' + priceAmount) || priceRate.length > 64 || priceRate === current.priceRate) {
            throw new Error('rate');
          }
          tx.update(ref, { ...patch, priceRate });
        }
      } else tx.update(ref, { title, description, priceAmount, updatedAt });
      return;
    }
    const from = { approve: 'pending', reject: 'pending', withdraw: 'approved', resubmit: 'rejected' } as const;
    if (status !== from[action.type]) throw new Error('stale');
    if (action.type === 'approve' && !provider) {
      const category = await tx.get(doc(db, 'catalogVerticals', current.verticalId));
      if (!category.exists() || category.get('isActive') !== true) throw new Error('inactive');
    }
    // The existing schema supports a reversible unpublished state, not physical deletion.
    const approvalStatus = action.type === 'approve' ? 'approved' : action.type === 'resubmit' ? 'pending' : 'rejected';
    tx.update(ref, { approvalStatus, updatedAt, ...(provider ? { verifiedBadge: approvalStatus === 'approved' } : {}) });
  });
}

export async function changePropertyPublication(db:Firestore, row:import('../types').PropertyComplex & {updatedAt?:Timestamp}, uid:string) {
  const ref=doc(db,'properties',row.id);
  await runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data();
    if(!current || current.ownerId!==uid || current.destinationId!==row.destinationId ||
       current.approvalStatus!==row.approvalStatus || !row.updatedAt || !current.updatedAt?.isEqual(row.updatedAt))
      throw Error('stale');
    tx.update(ref,{approvalStatus:current.approvalStatus==='rejected'?'pending':'rejected',updatedAt:serverTimestamp()});
  });
}
