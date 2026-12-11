import { doc, writeBatch } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { seedDocumentPaths } from '../data/seedPaths';

const CHUNK = 400;

/**
 * Admin-only. Deletes the demo catalog by its deterministic seed ids, children before parents.
 * Listings, bookings and settings created by hand are not touched. Deleting a missing document
 * is a no-op, so running it twice is safe.
 */
export async function purgeDemoCatalog(): Promise<number> {
  const paths = seedDocumentPaths();
  // Subcollection documents first so no child outlives its project.
  paths.sort((a, b) => b.length - a.length);
  try {
    for (let i = 0; i < paths.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const p of paths.slice(i, i + CHUNK)) {
        const [first, ...rest] = p;
        batch.delete(doc(db, first, ...rest));
      }
      await batch.commit();
    }
    return paths.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'seed catalog');
  }
}
