import {catalogIssues,providerIssues,requireValid} from '../domain/inventoryContract';
import { collection, getDocsFromServer, limit, query, where, doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import type { CatalogVertical } from '../types';
import { supplierCollection, type SupplierListing } from './supplierPublication';
import { planSupplierImport, type ImportMode, type SupplierScope, maxSupplierRows, validExperiencePath, type SupplierPlan } from '../domain/supplierImport';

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
      if('name' in listing)requireValid(providerIssues(listing));
      else {
        if(!categories.has(listing.verticalId)){
          const category=await tx.get(doc(db,'catalogVerticals',listing.verticalId));
          if(!category.exists())throw Error('inactive');
          categories.set(listing.verticalId,category.data() as CatalogVertical);
        }
        requireValid(catalogIssues(listing,categories.get(listing.verticalId)));
      }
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


// The original file is the recovery token. No browser storage of supplier input.
// Limit owner queries and fail closed rather than reconciling a truncated catalog.
export async function resumeSupplierImport(db: Firestore, mode: ImportMode, raw: string, scope: SupplierScope) {
  if (!scope.uid || !scope.destinationId) throw Error('scope');
  const collections = mode === 'prices' ? ['serviceProviders','catalogOfferings'] :
    [mode === 'service' ? 'serviceProviders' : 'catalogOfferings'];
  const groups = await Promise.all(collections.map(async name => {
    const records = await getDocsFromServer(query(collection(db,name),where('ownerId','==',scope.uid),
      where('destinationId','==',scope.destinationId), limit(10001)));
    if (records.size > 10000 || records.metadata.fromCache || records.metadata.hasPendingWrites) throw Error('incomplete');
    return records.docs.map(d => {
      const row = d.data() as SupplierListing;
      if (d.id !== row.id || row.ownerId !== scope.uid || row.destinationId !== scope.destinationId ||
        supplierCollection(row) !== name) throw Error('scope');
      return row;
    });
  }));
  return planSupplierImport(mode,raw,{...scope,listings:groups.flat()},true,true);
}
