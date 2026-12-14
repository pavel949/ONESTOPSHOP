import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { overdue, type CaseRow } from '../src/domain/resolution';

// Consume only the pending marker. Retain nextUpdateAt for the overdue queue
// until staff follow up. Never copy evidence or case details into the inbox.
export async function deliverResolutionReminders(db:Firestore, now=Date.now(), bootstrap:(uid:string)=>Promise<boolean>=async()=>false){
  const due=await db.collection('resolutionCases').where('reminderDue','<=',now).limit(50).get();
  let delivered=0, failed=0;
  for(const row of due.docs){
    try {
      const sent=await db.runTransaction(async tx=>{
        const current=(await tx.get(row.ref)).data() as (CaseRow & {reminderDue?:number})|undefined;
        if(!current || typeof current.reminderDue!=='number'||current.reminderDue>now)return false;
        const recipient=current.assigned;
        const eligible=current.id===row.id && current.reminderDue===current.nextUpdateAt &&
          overdue(current,now) && !!recipient && /^[\w-]{1,128}$/.test(recipient) &&
          !current.members.includes(recipient);
        if(eligible){
          const id='resolution_due_'+createHash('sha256').update(JSON.stringify([row.id,recipient,current.reminderDue])).digest('hex');
          const inbox=db.doc('users/'+recipient+'/notifications/'+id);
          const role=await tx.get(db.doc('admins/'+recipient));
          const exists=(await tx.get(inbox)).exists;
          if(!exists && (role.exists ? role.get('active')!==false : await bootstrap(recipient))){
            tx.create(inbox,{
              id,kind:'resolution',link:row.id,referenceId:row.id,read:false,
              titleRu:'Центр урегулирования',titleEn:'Resolution center',
              bodyRu:'Пора ответить по обращению',bodyEn:'A case update is due',
              createdAt:FieldValue.serverTimestamp(),
            });
            tx.update(row.ref,{reminderDue:FieldValue.delete()});
            return true;
          }
        }
        tx.update(row.ref,{reminderDue:FieldValue.delete()});
        return false;
      });
      if(sent)delivered++;
    }catch{failed++}
  }
  return {delivered,failed};
}
