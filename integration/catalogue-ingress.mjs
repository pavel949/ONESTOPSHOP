import {createHash,timingSafeEqual} from 'node:crypto';
import {assessCatalogueDraft} from './catalogue-intake.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const version=v=>Number.isSafeInteger(v)&&v>0;
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const text=(v,n=2000)=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[\u0000-\u001f]/.test(v);
const stringPick=(o,keys)=>Object.fromEntries(keys.filter(k=>text(o?.[k])).map(k=>[k,o[k]]));
const number=v=>typeof v==='number'&&Number.isFinite(v);
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o??{},k)).map(k=>[k,o[k]]));
const reply=(status,code,fields={})=>({status,body:{code,...fields}});
function canonical(v,depth=0){
 if(depth>16)throw Error('depth');
 if(v===null||typeof v==='string'||typeof v==='boolean'||number(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(x=>canonical(x,depth+1)).join(',')+']';
 if(!plain(v))throw Error('shape');
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1)).join(',')+'}';
}
export function draftKey(channel,supplierId,offerId){
 if(!['oss','myuno'].includes(channel)||!id(supplierId)||!id(offerId))throw Error('identity');
 return 'ch_'+hash(canonical([channel,supplierId,offerId]));
}
export function makeServiceAuthenticator({tokenHash,principalId}){
 if(typeof tokenHash!=='string'||!/^[a-f0-9]{64}$/.test(tokenHash)||!id(principalId))throw Error('configuration');
 const expected=Buffer.from(tokenHash,'hex');
 return async bearer=>typeof bearer==='string'&&/^Bearer [A-Za-z0-9_-]{43,256}$/.test(bearer)&&timingSafeEqual(Buffer.from(hash(bearer.slice(7)),'hex'),expected)?{id:principalId}:null;
}
function normalize(s,c){
 if(!plain(s)||s.id!==c.offerId||s.supplierId!==c.supplierId||s.version!==c.version||!id(s.category)||!text(s.supplierName,160)||
    !Array.isArray(s.evidence)||!s.evidence.length||s.evidence.length>256||!Array.isArray(s.tariffs)||s.tariffs.length>128)return null;
 if(s.evidence.some(e=>!plain(e)||!text(e.field,128)||!id(e.sourceId)||(['verifiedAt','observedAt'].filter(k=>typeof e[k]==='string'&&Number.isFinite(Date.parse(e[k]))).length!==1)||Object.hasOwn(e,'verifiedAt')&&Object.hasOwn(e,'observedAt')))return null;
 const price=v=>v===null||number(v)&&v>=0&&v<=100000000&&Math.abs(v*100-Math.round(v*100))<=1e-5;
 if(s.tariffs.some(t=>!plain(t)||!id(t.id)||t.currency!=='THB'||!price(t.amount)||Object.hasOwn(t,'netAmount')&&!price(t.netAmount))||new Set(s.tariffs.map(t=>t.id)).size!==s.tariffs.length)return null;
 if(['mobile','online'].includes(s.location?.mode)&&['address','lat','lng','mapsUrl','placeId'].some(k=>s.location[k]!=null))return null;
 const d={id:s.id,supplierId:s.supplierId,version:s.version,category:s.category,supplierName:s.supplierName,
  ...stringPick(s,['supplierContact','fulfilment']),...pick(s,['sourceState']),title:stringPick(s.title,['en','ru']),description:stringPick(s.description,['en','ru']),
  location:pick(s.location,['mode','address','mapsUrl','lat','lng','placeId','serviceArea','status']),
  tariffs:s.tariffs.map(t=>pick(t,['id','label','amount','netAmount','currency','unit','status','taxes','validity','priceKind','from','to','bookingCutoff','sourceStatus'])),
  commercial:pick(s.commercial,['model','status','percent','base','settlement','netTerms','reason','paymentRecipient','paymentMethods','deposit','paymentTiming','cancellation','refund','validity','scope','paymentRecipientText','paymentMethodsText','documents','cancellationRefundText','validityText','sourceStatus']),
  rights:Object.fromEntries(['oss','myuno'].map(ch=>[ch,pick(s.rights?.[ch],['status','sourceId'])])),
  safety:pick(s.safety,['status','reason']),attributes:plain(s.attributes)?Object.fromEntries(Object.entries(s.attributes).filter(([k,v])=>id(k)&&text(v))):{},
  evidence:s.evidence.map(e=>pick(e,['field','sourceId','verifiedAt','observedAt']))};
 const raw=canonical(d);if(Buffer.byteLength(raw,'utf8')>131072)return null;
 return {...d,digest:hash(raw)};
}
// A newer revision must not hide corruption of the current source revision.
// Check the exact canonical payload before using it as an authoritative baseline.
export function hasCatalogueRecordIntegrity(record){
 try{
  if(!plain(record)||!plain(record.draft)||!version(record.version)||!Array.isArray(record.missing)||
     record.visibility!=='private'||record.active!==false||record.verified!==false||record.publicationAllowed!==false||
     record.key!==draftKey(record.channel,record.supplierId,record.id))return false;
  const {digest,...payload}=record.draft;
  return typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest)&&record.digest===digest&&
   payload.id===record.id&&payload.supplierId===record.supplierId&&payload.version===record.version&&
   hash(canonical(payload))===digest;
 }catch{return false}
}
export function matchCatalogueRecord(v,d,key,channel,missing){
 if(!v||v.key!==key||v.channel!==channel||v.id!==d.id||v.supplierId!==d.supplierId||
    v.version!==d.version||v.digest!==d.digest||v.visibility!=='private'||v.active!==false||v.verified!==false||v.publicationAllowed!==false)return false;
 try{return canonical(v.draft)===canonical(d)&&canonical(v.missing)===canonical(missing);}catch{return false}
}
export function prepareCatalogueSnapshot(s,ref){
 const draft=normalize(s?.draft,ref);if(!draft)return null;
 return {draft,missing:assessCatalogueDraft(draft,s.policy).missing};
}
// Server-only, not a deployed route. The authoritative loader must resolve evidence,
// category policy, geo, expiry and rights from verified records, not from request data.
// transact MUST check live role and supplier scope in the same DB transaction as writes.
export function createCatalogueIngress({channel,authenticate,loadSnapshot,store,reportError}){
 if(!['oss','myuno'].includes(channel)||typeof authenticate!=='function'||typeof loadSnapshot!=='function'||typeof store?.transact!=='function'||typeof reportError!=='function')throw Error('configuration');
 return async({authorization,body})=>{
  let key=null;
  const fail=async(code,status)=>{try{await reportError({channel,key,code});return reply(status,code)}catch{return reply(503,'journal_unavailable')}};
  try{
   const actor=await authenticate(authorization);if(!id(actor?.id))return reply(401,'unauthorized');
   if(!plain(body)||Object.keys(body).length!==3||!id(body.supplierId)||!id(body.offerId)||!version(body.version))return reply(400,'invalid_reference');
   const c=body;key=draftKey(channel,c.supplierId,c.offerId);const scope={key,actorId:actor.id,supplierId:c.supplierId};
   if(!await store.transact(scope,tx=>tx.authorized===true))return reply(403,'forbidden');
   const s=await loadSnapshot(c);if(!s)return fail('source_unavailable',503);
   const prepared=prepareCatalogueSnapshot(s,c);if(!prepared)return fail('invalid_snapshot',422);
   const {draft:d,missing}=prepared;
   const record={key,channel,id:d.id,supplierId:d.supplierId,version:d.version,digest:d.digest,visibility:'private',active:false,verified:false,publicationAllowed:false,missing,draft:d};
   const code=await store.transact(scope,async tx=>{
    if(tx.authorized!==true)return 'forbidden';
    const old=tx.current;
    if(old){
     if(old.key!==key||old.id!==d.id||old.supplierId!==d.supplierId||old.channel!==channel||old.visibility!=='private'||old.active!==false||old.publicationAllowed!==false)return 'conflict';
     if(!hasCatalogueRecordIntegrity(old))return 'readback_mismatch';
     if(old.version>d.version)return 'stale';
     if(old.version===d.version)return old.digest!==d.digest?'conflict':matchCatalogueRecord(old,d,key,channel,missing)?'noop':'readback_mismatch';
    }
    await tx.save(record);await tx.audit({key,version:d.version,digest:d.digest,action:old?'revision':'create'});return 'staged';
   });
   if(code==='forbidden')return reply(403,'forbidden');
   if(!['staged','noop'].includes(code))return fail(code,409);
   const verified=await store.transact(scope,tx=>tx.authorized!==true?'forbidden':matchCatalogueRecord(tx.current,d,key,channel,missing)?'verified':'readback_mismatch');
   if(verified!=='verified')return fail(verified,verified==='forbidden'?403:409);
   return reply(200,code,{key,version:d.version,digest:d.digest,missingCount:missing.length,visibility:'private'});
  }catch{return fail('unavailable',503)}
 };
}
