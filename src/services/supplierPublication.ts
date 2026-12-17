import {catalogIssues,providerIssues,partnerIssues,requireValid} from '../domain/inventoryContract';
import {catalogTrack} from '../domain/partnerScope';
import type {CatalogVertical,PartnerAccount} from '../types';
import {samePublicationScope} from '../domain/partnerJourney'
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
    if(action.type==='approve'){
      let track:PartnerAccount['track']|undefined='service_provider';
      if(provider) requireValid(providerIssues(current));
      else {
        const category=await tx.get(doc(db,'catalogVerticals',current.verticalId));
        if(!category.exists()||category.get('isActive')!==true)throw Error('inactive');
        const vertical=category.data() as CatalogVertical;
        requireValid(catalogIssues(current,vertical));
        track=catalogTrack(vertical.group);
      }
      if(current.partnerId){
        const partner=(await tx.get(doc(db,'partnerAccounts',current.partnerId))).data() as PartnerAccount|undefined;
        requireValid(partnerIssues(current,partner,track));
      }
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
