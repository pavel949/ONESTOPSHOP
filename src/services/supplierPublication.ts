import {samePublicationScope} from '../domain/partnerJourney'
import { doc, runTransaction, serverTimestamp, type Firestore, type Timestamp } from 'firebase/firestore';
import type { CatalogOffering, ServiceProvider } from '../types';

export type SupplierListing = (CatalogOffering | ServiceProvider) & { updatedAt?: Timestamp };
export type PublicationAction =
  | { type: 'approve' | 'withdraw' | 'reject' | 'resubmit' }
  | { type: 'edit'; title: string; description: string; priceAmount: number;
      /** Admin only: may correct a live listing and set the Russian text and photo. */
      admin?: { titleRu: string; descriptionRu: string; image: string } };

export function supplierCollection(row: SupplierListing) {
  return 'verticalId' in row ? 'catalogOfferings' : 'serviceProviders';
}

/** The displayed rate keeps its unit ("$50 / Visit") while the number follows the price. */
export function nextRate(rate: string, amount: number) {
  const next = rate.replace(/^\$\s*\d[\d,]*(?:\.\d+)?(?=\s*(?:\/|$))/, () => '$' + amount);
  if (!next.startsWith('$' + amount) || next.length > 64 || next === rate) throw new Error('rate');
  return next;
}

/** Firestore rules authorize the write. Compare the reviewed version inside the same transaction. */
export async function changePublication(db: Firestore, row: SupplierListing, action: PublicationAction) {
  const ref = doc(db, supplierCollection(row), row.id);
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const current = snap.data() as SupplierListing | undefined;
    if (!current || current.id !== row.id || !samePublicationScope(row,current) ||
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
      const textMax = provider ? 1500 : 2000;
      const extra: Record<string, string> = {};
      if (action.admin) {
        const titleRu = action.admin.titleRu.trim();
        const descriptionRu = action.admin.descriptionRu.trim();
        const image = action.admin.image.trim();
        if (titleRu.length > 160 || descriptionRu.length > textMax || image.length > 500 ||
            (image && !/^https:\/\/[^\s"'<>]+$/.test(image))) throw new Error('invalid');
        extra[provider ? 'nameRu' : 'titleRu'] = titleRu;
        extra.descriptionRu = descriptionRu;
        // A partner service may carry no photo; an empty field keeps the stored one.
        if (image || !provider) extra.image = image;
      }
      if ((status === 'approved' && !action.admin) || title.length < 2 || title.length > 160 || !description ||
          description.length > textMax || !Number.isSafeInteger(priceAmount) ||
          priceAmount < 1 || priceAmount > (provider ? 100000 : 1000000)) throw new Error('invalid');
      if (provider) {
        const patch = { name: title, description, priceAmount, ...extra, updatedAt };
        if (priceAmount === current.priceAmount) tx.update(ref, patch);
        else {
          const priceRate = nextRate(current.priceRate, priceAmount);
          tx.update(ref, { ...patch, priceRate });
        }
      } else tx.update(ref, { title, description, priceAmount, ...extra, updatedAt });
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
    tx.update(ref, { approvalStatus, updatedAt, ...(provider && action.type !== 'resubmit' ? { verifiedBadge: approvalStatus === 'approved' } : {}) });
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

// Uses the same reversible state as individual withdrawal. No cascading changes to orders.
export async function archivePublications(db: Firestore, rows: SupplierListing[]) {
  if (!rows.length || rows.length > 15) throw Error('invalid');
  const refs = rows.map(row => doc(db,supplierCollection(row),row.id));
  if (new Set(refs.map(r=>r.path)).size !== refs.length) throw Error('duplicate');
  await runTransaction(db,async tx=>{
    const snapshots = await Promise.all(refs.map(ref=>tx.get(ref)));
    for (const [i,snap] of snapshots.entries()) {
      const row=rows[i], current=snap.data() as SupplierListing | undefined;
      if (!current || !samePublicationScope(rows[0],row) || !samePublicationScope(row,current) || row.approvalStatus!=='approved' ||
        current.approvalStatus!=='approved' || current.id!==row.id || current.ownerId!==row.ownerId ||
        current.destinationId!==row.destinationId || supplierCollection(current)!==supplierCollection(row) ||
        !row.updatedAt || !current.updatedAt?.isEqual(row.updatedAt)) throw Error('stale');
    }
    for (const [i,ref] of refs.entries()) {
      tx.update(ref,{approvalStatus:'rejected',updatedAt:serverTimestamp(),
        ...('name' in rows[i]?{verifiedBadge:false}:{})});
    }
  });
}
