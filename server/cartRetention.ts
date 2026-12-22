import {FieldPath, Timestamp, type Firestore, type QueryDocumentSnapshot} from 'firebase-admin/firestore';
import {CART_RETENTION_MS} from '../src/domain/cartRetention';

// No writes outside the canonical user draft. A newer edit always wins.
export async function expireCarts(db:Firestore, now=Date.now()){
  const cutoff=Timestamp.fromMillis(now-CART_RETENTION_MS);
  let cursor:QueryDocumentSnapshot|undefined;
  let removed=0, changed=0;
  const base=db.collectionGroup('cart').orderBy(FieldPath.documentId()).limit(100);
  for(;;){
    const page=await (cursor?base.startAfter(cursor):base).get();
    for(const row of page.docs){
      const updated=row.get('updatedAt');
      if(!/^users\/[^/]+\/cart\/current$/.test(row.ref.path) ||
          !(updated instanceof Timestamp) || updated.toMillis()>cutoff.toMillis())continue;
      try{
        await row.ref.delete({lastUpdateTime:row.updateTime});
        removed++;
      }catch(e){
        if(![5,9].includes(Number((e as {code?:number}).code)))throw e;
        changed++;
      }
    }
    if(page.size<100)return {removed,changed};
    cursor=page.docs.at(-1);
  }
}
