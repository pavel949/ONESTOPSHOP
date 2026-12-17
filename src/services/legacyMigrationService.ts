import { collection, documentId, getDocsFromServer, limit, orderBy, query, startAfter, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { migratedProjectId } from '../domain/legacyMigration';

export interface MigrationResult {
  migrated: number;
  alreadyDone: number;
  needsReview: number;
}
async function allRows(path: string) {
  const rows: QueryDocumentSnapshot[]=[];
  for (;;) {
    const last=rows.at(-1);
    const snap=await getDocsFromServer(query(collection(db,path),orderBy(documentId()),...(last?[startAfter(last)]:[]),limit(200)));
    rows.push(...snap.docs);
    if(snap.size<200)return rows;
  }
}

/** Read-only migration assessment. Legacy records lack verified currency/legal
 * and physical identity evidence. Never fabricate these or auto-publish them. */
export async function migrateLegacyListings(_assetOrigin?:string): Promise<MigrationResult> {
  try {
    const [stays,invs,props]=await Promise.all([allRows('stays'),allRows('investmentProperties'),allRows('properties')]);
    const approved=new Set(props.filter(d=>d.data().approvalStatus==='approved').map(d=>d.id));
    const ids=[...stays.map(d=>migratedProjectId('stay',d.id)),...invs.map(d=>migratedProjectId('investment',d.id))];
    const alreadyDone=ids.filter(id=>approved.has(id)).length;
    return {migrated:0,alreadyDone,needsReview:ids.length-alreadyDone};
  }catch(err){handleFirestoreError(err,OperationType.LIST,'legacy inventory assessment');}
}
