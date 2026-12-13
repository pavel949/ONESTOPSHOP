import { collection, doc, documentId, getDocsFromServer, limit, query, where, writeBatch } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { seedDocumentPaths } from '../data/seedPaths';

// Rules allow at most 20 document access calls per atomic batch. Leave headroom
// for the admin lookup and parent checks; do not use the 500-write SDK limit.
const CHUNK = 8;

/**
 * Admin-only. Process the exact reserved demo paths, children before parents.
 * Query existing IDs rather than deleting missing documents (rules may require
 * resource data). The return value is the number of reserved paths processed,
 * including paths already absent, preserving the existing caller contract.
 */
export async function purgeDemoCatalog(): Promise<number> {
  const paths = seedDocumentPaths();
  const groups = new Map<string, string[][]>();
  paths.sort((a, b) => b.length - a.length);
  for (const p of paths) {
    const key = p.slice(0, -1).join('/');
    const group = groups.get(key) ?? [];
    group.push(p);
    groups.set(key, group);
  }
  try {
    // A server-authorized admin-only query, even if the catalog is empty.
    // Never trust a client role flag or bypass Firestore rules.
    await getDocsFromServer(query(collection(db, 'admins'), limit(1)));
    for (const [key, group] of groups) {
      const prefix = key.split('/');
      if (prefix.length === 3) {
        // Child reads depend on the parent in the deployed rules. Once a demo
        // parent is gone, do not attempt inaccessible orphan writes.
        const parent = await getDocsFromServer(query(collection(db, prefix[0]),
          where(documentId(), '==', prefix[1])));
        if (parent.empty) continue;
      }
      const [first, ...rest] = prefix;
      for (let i = 0; i < group.length; i += CHUNK) {
        const ids = group.slice(i, i + CHUNK).map(p => p[p.length - 1]);
        const existing = await getDocsFromServer(query(collection(db, first, ...rest),
          where(documentId(), 'in', ids)));
        if (existing.empty) continue;
        const batch = writeBatch(db);
        for (const snapshot of existing.docs) batch.delete(snapshot.ref);
        await batch.commit();
      }
    }
    return paths.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'seed catalog');
  }
}
