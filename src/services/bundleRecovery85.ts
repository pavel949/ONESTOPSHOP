import {
  collection,
  getDocsFromServer,
  query,
  where,
  type Firestore,
} from 'firebase/firestore';
import { bundleInvoiceId } from '../domain/bundle83';

// Never decide that a checkout is absent from a local cache or pending writes.
// An authenticated query can see only this buyer's invoices, including cancelled ones.
export async function savedBundleItems(
  db: Firestore,
  uid: string,
  items: { id: string }[],
) {
  if (
    !uid ||
    items.some((item) => !item.id) ||
    new Set(items.map((item) => item.id)).size !== items.length
  )
    throw Error('Invalid trip');
  const saved = new Set<string>();
  for (let i = 0; i < items.length; i += 30) {
    const page = items.slice(i, i + 30);
    const ids = await Promise.all(
      page.map((item) => bundleInvoiceId(uid, item.id)),
    );
    const results = await getDocsFromServer(
      query(
        collection(db, 'invoices'),
        where('userId', '==', uid),
        where("id", 'in', ids),
      ),
    );
    if (results.metadata.hasPendingWrites || results.metadata.fromCache)
      throw Error('Pending trip');
    for (const invoice of results.docs) {
      const n = ids.indexOf(invoice.id);
      if (n < 0 || invoice.get('userId') !== uid)
        throw Error('Invalid invoice');
      saved.add(page[n].id);
    }
  }
  return saved;
}
