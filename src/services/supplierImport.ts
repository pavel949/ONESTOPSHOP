import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import type { CatalogVertical } from '../types';
import { supplierCollection, type SupplierListing } from './supplierPublication';
import { maxSupplierRows, validExperiencePath, type SupplierPlan } from '../domain/supplierImport';

export async function commitSupplierImport(db: Firestore, plan: SupplierPlan, uid: string, destinationId: string) {
  if (!uid || !destinationId || plan.uid !== uid || plan.destinationId !== destinationId ||
      plan.errors.length || !plan.rows.length || plan.rows.length > maxSupplierRows) throw Error('invalid');
  await runTransaction(db, async tx => {
    const categories = new Map<string, CatalogVertical>();
    const refs = new Set<string>();
    for (const {listing,previous} of plan.rows) {
      const ref = doc(db,supplierCollection(listing),listing.id);
      if (listing.ownerId !== uid || listing.destinationId !== destinationId || refs.has(ref.path)) throw Error('scope');
      refs.add(ref.path);
      if (previous) {
        const current = (await tx.get(ref)).data() as SupplierListing | undefined;
        if (!current || current.ownerId !== uid || current.destinationId !== destinationId ||
            current.approvalStatus === 'approved' || current.approvalStatus !== previous.approvalStatus ||
            !previous.updatedAt || !current.updatedAt?.isEqual(previous.updatedAt)) throw Error('stale');
      } else {
        if (listing.approvalStatus !== 'pending') throw Error('scope');
        if ('verticalId' in listing) {
          if (!categories.has(listing.verticalId)) {
            const category = await tx.get(doc(db,'catalogVerticals',listing.verticalId));
            if (!category.exists()) throw Error('inactive');
            categories.set(listing.verticalId,category.data() as CatalogVertical);
          }
          if (!validExperiencePath(listing,categories.get(listing.verticalId))) throw Error('inactive');
        }
      }
    }
    for (const {listing,previous} of plan.rows) {
      const ref = doc(db,supplierCollection(listing),listing.id);
      const updatedAt = serverTimestamp();
      if (previous) {
        tx.update(ref, {priceAmount:listing.priceAmount,updatedAt,...('name' in listing?{priceRate:listing.priceRate}:{})});
      } else {
        // New deterministic IDs are unreadable by suppliers until created. The rules require
        // immutable createdAt on updates, so replay cannot replace a previously created row.
        tx.set(ref, {...listing,createdAt:serverTimestamp(),updatedAt});
      }
    }
  });
}
