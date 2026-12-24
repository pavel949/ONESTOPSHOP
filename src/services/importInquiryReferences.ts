import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import { inquiryReferenceRecords, sameInquiryReference } from '../domain/inquiryReferences';

/** Explicit admin-only action against the existing reference directory.
 * No public query, no writes on app boot, no edits to commerce or offerEdits.
 * Reads before writes; never overwrite an existing row, even on retry.
 */
export async function importInquiryReferences(db: Firestore) {
  const rows = inquiryReferenceRecords();
  let created = 0, existing = 0;
  const conflicts: string[] = [];
  for (let start = 0; start < rows.length; start += 15) {
    const group = rows.slice(start, start + 15).map(row => ({
      row, ref: doc(db, 'destinationReferences', row.id),
    }));
    const result = await runTransaction(db, async tx => {
      const snapshots = await Promise.all(group.map(({ref}) => tx.get(ref)));
      let added = 0, unchanged = 0;
      const different: string[] = [];
      snapshots.forEach((snapshot, i) => {
        const {row, ref} = group[i];
        if (!snapshot.exists()) {
          tx.set(ref, row);
          added++;
        } else if (sameInquiryReference(snapshot.data(), row)) unchanged++;
        else different.push(row.id);
      });
      return {added, unchanged, different};
    });
    created += result.added;
    existing += result.unchanged;
    conflicts.push(...result.different);
  }
  return {created, existing, conflicts};
}
