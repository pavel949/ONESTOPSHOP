import {allowInboxOffer} from '../src/domain/crmMarketing';
import {FieldValue,Timestamp,type Firestore} from 'firebase-admin/firestore';
const valid=(id:unknown): id is string=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);

// Process one bounded audience snapshot per transaction. The offer ID is also
// the deduplication key shared with the interactive inbox writer.
export async function runCampaignQueue(db:Firestore){
  const jobs=await db.collection('crmInboxJobs').where('state','==','pending').limit(5).get();
  let errors=0,completed=0;
  for(const row of jobs.docs){
    try{
      const applied=await db.runTransaction(async tx=>{
        const job=(await tx.get(row.ref)).data();
        if(job?.state!=='pending')return false;
        const finish=(state:string,delivered=0,existing=0)=>{
          tx.update(row.ref,{state,delivered,existing,finished:FieldValue.serverTimestamp(),
            skipped:Number.isSafeInteger(job.count)?Math.max(0,job.count-delivered-existing):0,recipients:FieldValue.delete()});
          return true;
        };
        if(!(job.created instanceof Timestamp)||!Number.isSafeInteger(job.rev)||!valid(job.editor)||!valid(job.campaign)||!Array.isArray(job.recipients)||
           job.recipients.length!==job.count||job.count>100||job.count<1)return finish('invalid');
        const [admin,campaign]=await tx.getAll(db.collection('admins').doc(job.editor),db.collection('crmCampaigns').doc(job.campaign));
        if(!admin.exists||admin.get('active')===false || campaign.get('state')!=='active' ||
           campaign.get('rev')!==job.rev || job.created.toMillis()<Date.now()-86400000)return finish('cancelled');
        const seen=new Set<string>();
        const targets=job.recipients.filter((r:any)=>{
          if(!valid(r?.uid)||!valid(r.caseId)||!(r.consent instanceof Timestamp)||seen.has(r.uid))return false;
          seen.add(r.uid);
          return true;
        }) as {uid:string;caseId:string;consent:Timestamp}[];
        if(!targets.length)return finish('invalid');
        const refs=targets.map(m=>{
          const sub=db.collection('crmSubscriptions').doc(m.uid);
          return {sub,offer:sub.collection('offers').doc(job.campaign),enquiry:db.collection('enquiries').doc(m.caseId)};
        });
        const snaps=await tx.getAll(...refs.flatMap(r=>[r.sub,r.enquiry,r.offer]));
        const byPath=new Map(snaps.map(s=>[s.ref.path,s]));
        let existing=0,delivered=0;
        for(const [i,{sub,enquiry,offer}] of refs.entries()){
          const person=targets[i], consent=byPath.get(sub.path), source=byPath.get(enquiry.path);
          if(byPath.get(offer.path)?.exists){existing++;continue}
          if(!(consent?.get('updated') instanceof Timestamp) ||
             !allowInboxOffer({...person,rev:job.rev},consent.data(),source?.data(),campaign.data()))continue;
          tx.create(offer,{caseId:person.caseId,consent:person.consent,editor:job.editor,
            title:campaign.get('title'),body:campaign.get('body'),path:campaign.get('path'),sent:FieldValue.serverTimestamp()});
          delivered++;
        }
        return finish('done',delivered,existing);
      });
      if(applied)completed++;
    }catch{errors++}
  }
  return {completed,errors};
}
