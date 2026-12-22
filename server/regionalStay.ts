import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { validPolicy, type DestinationPolicy } from '../src/domain/destinationPolicy';
import { rentalVertical } from '../src/domain/pricing';

// Only explicit, sourced regional decisions can add a constraint. They never
// waive the licence, property, calendar or unit minimum.
export function regionalNightlyProblem(policy: DestinationPolicy | undefined, nights: number) {
  if (!policy || policy.str?.status === 'review' || !validPolicy(policy)) return null;
  const { status, minimumNights } = policy.str;
  if (status === 'prohibited' && rentalVertical('days', nights) === 'short_term_rental')
    return 'Short-term rentals prohibited at this destination';
  // A 30-night rule also applies to 28- and 29-night daily reservations,
  // regardless of their classification for commission purposes.
  return minimumNights != null && nights < minimumNights
    ? 'Below destination minimum stay'
    : null;
}

export async function regionalNightlyCheck(
  db: Firestore, tx: Transaction | undefined, destinationId: unknown, nights: number,
) {
  if (typeof destinationId !== 'string' || !destinationId || destinationId.includes('/')) return null;
  const ref = db.collection('destinations').doc(destinationId);
  const destination = await (tx ? tx.get(ref) : ref.get());
  return regionalNightlyProblem(destination.get('policy'), nights);
}
