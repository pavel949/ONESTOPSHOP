import { collection, doc, getDocs, limit, query, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import type { InvestmentProperty, StayListing } from '../types';
import { investmentToProject, stayToProject, type MigratedProject } from '../domain/legacyMigration';

const CHUNK = 150; // two writes per project, well under the 500-write batch limit

export interface MigrationResult {
  migrated: number;
  alreadyDone: number;
  /** Legacy records without an https image; the rules refuse those, so they are left for manual fixing. */
  skipped: number;
}

const hasWebImage = (m: MigratedProject) => /^https:\/\/.+/.test(String(m.project.image ?? ''));

/**
 * Admin-only. Copies every legacy stay and investment property into `properties`
 * (project + one unit type) under a deterministic id. Safe to run twice: projects that
 * already exist are left alone, and the old records are never modified or deleted.
 */
export async function migrateLegacyListings(): Promise<MigrationResult> {
  const path = 'properties(migration)';
  try {
    const [stays, invs, props] = await Promise.all([
      getDocs(query(collection(db, 'stays'), limit(500))),
      getDocs(query(collection(db, 'investmentProperties'), limit(500))),
      getDocs(query(collection(db, 'properties'), limit(1000))),
    ]);
    const have = new Set(props.docs.map((d) => d.id));
    const all: MigratedProject[] = [
      ...stays.docs.map((d) => stayToProject(d.data() as StayListing)),
      ...invs.docs.map((d) => investmentToProject(d.data() as InvestmentProperty)),
    ];
    const pending = all.filter((m) => !have.has(m.project.id));
    const todo = pending.filter(hasWebImage);

    for (let i = 0; i < todo.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const m of todo.slice(i, i + CHUNK)) {
        batch.set(doc(db, 'properties', m.project.id), {
          ...m.project,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'properties', m.project.id, 'unitTypes', m.unitType.id), {
          ...m.unitType,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return { migrated: todo.length, alreadyDone: all.length - pending.length, skipped: pending.length - todo.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
