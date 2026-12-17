import {draftKey,prepareCatalogueSnapshot,matchCatalogueRecord} from './catalogue-ingress.mjs';
import {planCrmReceipt} from './catalogue-crm-loader.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const refOk=b=>plain(b)&&Object.keys(b).length===4&&id(b.supplierId)&&id(b.offerId)&&Number.isSafeInteger(b.version)&&b.version>0&&sha(b.digest);
const reply=(status,code,fields={})=>({status,body:{code,...fields}});
// Only this server-side reconciliation boundary may request a receipt plan.
// The client supplies the reference and expected digest, never a verified flag.
export function createCatalogueReconciliation({channel,authenticate,store,loadSnapshot,readTables,reportError}){
 if(!['oss','myuno'].includes(channel)||typeof authenticate!=='function'||typeof store?.transact!=='function'||typeof loadSnapshot!=='function'||typeof readTables!=='function'||typeof reportError!=='function')throw Error('configuration');
 return async({authorization,body})=>{
  let key=null;
  const fail=async(status,code)=>{try{await reportError({channel,key,code});return reply(status,code)}catch{return reply(503,'journal_unavailable')}};
  try{
   const actor=await authenticate(authorization);
   if(!id(actor?.id))return reply(401,'unauthorized');
   if(!refOk(body))return reply(400,'invalid_reference');
   const {supplierId,offerId,version,digest}=body;
   const ref={supplierId,offerId,version};key=draftKey(channel,supplierId,offerId);
   const scope={key,actorId:actor.id,supplierId};
   if(!await store.transact(scope,tx=>tx.authorized===true))return reply(403,'forbidden');
   const s=await loadSnapshot(ref),prepared=prepareCatalogueSnapshot(s,ref);
   if(!prepared||prepared.draft.digest!==digest)return fail(409,'conflict');
   const tables=await readTables();
   const plan=planCrmReceipt(tables,{...ref,channel,key,digest,verified:true});
   if(plan.action!=='record_private_receipt')return fail(409,plan.action==='stale'?'stale':'conflict');
   // Confirm current, authenticated native readback after checking the CRM version.
   const code=await store.transact(scope,async tx=>{
    if(tx.authorized!==true)return 'forbidden';
    if(!matchCatalogueRecord(tx.current,prepared.draft,key,channel,prepared.missing))return 'readback_mismatch';
    // myUNO has a separate provider/service materialization. A staged queue
    // match alone must never produce a native synchronization receipt.
    if(channel==='myuno'&&(typeof tx.verifyNativeRevision!=='function'||await tx.verifyNativeRevision(tx.current)!==true))return 'readback_mismatch';
    return 'verified';
   });
   if(code==='forbidden')return reply(403,'forbidden');
   if(code!=='verified')return fail(409,'readback_mismatch');
   // No Google Sheets writes here. A future single-writer must recheck the source
   // version/receipt immediately before committing and preserve other channel columns.
   return reply(200,'verified',{plan});
  }catch{return fail(503,'unavailable')}
 };
}
