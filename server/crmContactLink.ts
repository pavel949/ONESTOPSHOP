import {getApp} from 'firebase-admin/app';
import {FieldValue,type Firestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {createHash} from 'node:crypto';

type Link={source:string;uid:string;sourceRev:number;targetRev:number};
const email=(s:string)=>s.trim().toLowerCase();

// Explicit operator decision only. No fuzzy match, no changes to orders or subscriptions.
export async function linkContact(db:Firestore,actor:string,input:Link,auth=getAuth(getApp('ledger'))){
  const {source,uid,sourceRev,targetRev}=input;
  if(!/^m_[a-zA-Z0-9]{20}$/.test(source)||!/^[a-zA-Z0-9_-]{1,126}$/.test(uid))throw Error('invalid');
  const admin=db.collection('admins').doc(actor);
  const role=await admin.get();
  if(!role.exists||role.get('active')===false)throw Error('forbidden');
  const user=await auth.getUser(uid);
  if(!user.emailVerified||!user.email||user.disabled)throw Error('unverified');
  const target='u_'+uid;
  const clients=db.collection('crmClients'),log=db.collection('crmContactLinks').doc(source);
  return db.runTransaction(async tx=>{
    const [auth,old,account,event]=await tx.getAll(admin,clients.doc(source),clients.doc(target),log);
    if(!auth.exists||auth.get('active')===false)throw Error('forbidden');
    if(event.exists && event.get('target')===target&&!old.exists)return event.get('count');
    const src=old.data(),dst=account.data();
    if(event.exists||!src||src.rev!==sourceRev||(dst?.rev??0)!==targetRev||src.kind!=='person'||src.uid!==''||
        (dst && (dst.uid!==uid||dst.kind!=='person'))||email(src.email)!==email(user.email!))throw Error('conflict');
    const deals=await tx.get(db.collection('crmOpportunities').where('contactId','==',source).limit(201));
    if(deals.size>200 || deals.docs.some(d=>d.get('userId')!==''))throw Error('manual-review');
    const updated=FieldValue.serverTimestamp();
    const merged={...src,...dst,email:dst?.email||src.email||'',phone:dst?.phone||src.phone||'',editor:actor,uid,updated,rev:targetRev+1,
      roles:[...new Set([...src.roles,...(dst?.roles??[])])],
      tags:[...new Set([src.tags,dst?.tags].filter(Boolean).join(',').split(',').filter(Boolean))].join(',')};
    if(merged.tags.length>120||merged.roles.length>8)throw Error('conflict');
    for(const key of ['company','preferences','contact','phone','email','name']){
      if(dst?.[key]&&src[key]&&dst[key]!==src[key])throw Error('conflict');
      merged[key]=dst?.[key]||src[key];
    }
    // Lock the resulting record, including identifiers held only on the account.
    const keys=[email(merged.email),(merged.phone||'').replace(/\D/g,'')].flatMap((v,i)=>v?
      [db.collection('crmContactKeys').doc(createHash('sha256').update(i+':'+v).digest('hex'))]:[]);
    const locks=keys.length?await tx.getAll(...keys):[];
    if(locks.some(k=>k.exists&&k.get('contact')!==source&&k.get('contact')!==target))throw Error('conflict');
    for(const deal of deals.docs){
      const history=deal.ref.collection('history').doc();
      const next={...deal.data(),contactId:target,userId:uid,updated,editor:actor,rev:deal.get('rev')+1,event:history.id};
      tx.set(deal.ref,next);
      tx.create(history,next);
    }
    for(const key of keys)tx.set(key,{contact:target});
    tx.set(account.ref,merged);
    tx.create(log,{source,target,sourceRev,targetRev,editor:actor,updated,count:deals.size});
    tx.delete(old.ref);
    return deals.size;
  });
}
