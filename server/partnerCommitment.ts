import type {PartnerTrack} from '../src/types';
import type {Firestore, Transaction, DocumentData} from 'firebase-admin/firestore';

// Read only the agreement attached to this listing. An approved agreement
// for another role or region of the same supplier must never substitute.
export function matchesAgreement(listing:DocumentData, partner:DocumentData|undefined, expected:PartnerTrack|undefined):boolean {
  return !!expected && partner?.status==='approved' && partner.track===expected &&
    typeof listing.ownerId==='string' && !!listing.ownerId.trim() && partner.userId===listing.ownerId &&
    typeof listing.destinationId==='string' && !!listing.destinationId.trim() &&
    partner.destinationId===listing.destinationId;
}

// Existing accepted obligations must remain serviceable after suspension.
// Callers pass the persisted order status; a fresh reservation has no order.
export async function canCommitPartner(
  db:Firestore, listing:DocumentData, tx:Transaction|undefined, status:unknown, expected:PartnerTrack|undefined
):Promise<boolean>{
  if (listing.partnerId == null || status==='accepted') return true;
  const id=listing.partnerId;
  if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(id))return false;
  const ref=db.collection('partnerAccounts').doc(id);
  const account=await (tx?tx.get(ref):ref.get());
  return matchesAgreement(listing,account.data(),expected);
}
