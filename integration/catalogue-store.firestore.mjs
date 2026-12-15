// Local emulator acceptance adapter only. No production credentials or route.
import {FieldValue} from 'firebase-admin/firestore';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const keyOk=v=>typeof v==='string'&&/^ch_[a-f0-9]{64}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ver=v=>Number.isSafeInteger(v)&&v>0;
const errors=new Set(['source_unavailable','invalid_snapshot','stale','conflict','readback_mismatch','forbidden','unavailable','journal_unavailable']);
export function createFirestoreEmulatorCatalogueStore(db,{projectId,channel}){
 if(projectId!=='demo-catalogue-hub'||!['oss','myuno'].includes(channel)||!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST??''))throw Error('isolated emulator only');
 const store={
  async transact(scope,fn){
   const role=scope.role??'intake';
   if(!keyOk(scope.key)||!id(scope.actorId)||!id(scope.supplierId)||!['intake','review'].includes(role))throw Error('scope');
   const ref=db.collection('catalogueHubDrafts').doc(scope.key),acl=db.collection('catalogueHubPrincipals').doc(scope.actorId);
   return db.runTransaction(async tx=>{
    const grant=(await tx.get(acl)).data();
    // Native review needs an explicit active platform-admin document in the
    // same transaction. An email bootstrap or a stale client claim is not enough.
    if(role==='review'){
     const platformAdmin=(await tx.get(db.collection('admins').doc(scope.actorId))).data();
     if(platformAdmin?.active!==true)return fn({authorized:false});
    }
    if(grant?.active!==true||!Array.isArray(grant.roles)||!grant.roles.includes(role)||!Array.isArray(grant.channels)||!grant.channels.includes(channel)||!Array.isArray(grant.suppliers)||!grant.suppliers.includes(scope.supplierId))return fn({authorized:false});
    const current=(await tx.get(ref)).data()??null;
    if(current&&(current.key!==scope.key||current.supplierId!==scope.supplierId||current.channel!==channel))throw Error('scope mismatch');
    let wrote=false, audited=false;
    return fn({authorized:true,current,
     async save(record){
      if(role!=='intake'||wrote||record.key!==scope.key||record.supplierId!==scope.supplierId||record.channel!==channel||!ver(record.version)||!sha(record.digest)||record.visibility!=='private'||record.active!==false||record.verified!==false||record.publicationAllowed!==false||(current&&record.version<=current.version))throw Error('invalid private revision');
      wrote=true;
      tx.create(ref.collection('revisions').doc(String(record.version)),record);
      tx.set(ref,record);
     },
     async audit(event){
      if(role!=='intake'||!wrote||audited||event.key!==scope.key||!ver(event.version)||!sha(event.digest)||!['create','revision'].includes(event.action))throw Error('audit');
      audited=true;tx.create(ref.collection('audit').doc(String(event.version)),{key:event.key,version:event.version,digest:event.digest,action:event.action,at:FieldValue.serverTimestamp()});
     },
     async readDecision(v){if(role!=='review'||!ver(v))throw Error('review scope');return (await tx.get(ref.collection('decisions').doc(String(v)))).data()??null},
     async saveDecision(d){
      if(role!=='review'||!current||d.key!==scope.key||d.channel!==channel||d.version!==current.version||d.digest!==current.digest||d.actorId!==scope.actorId||!['approve','reject'].includes(d.decision)||d.publicationAllowed!==false)throw Error('decision');
      tx.create(ref.collection('decisions').doc(String(d.version)),d);
     }
    });
   });
  },
  async reportError({channel:ch,key,code}){
   if(ch!==channel||key!==null&&!keyOk(key)||!errors.has(code))throw Error('invalid error');
   await db.collection('catalogueHubFailures').add({channel,key,code,at:FieldValue.serverTimestamp()});
  }
 };
 return store;
}
