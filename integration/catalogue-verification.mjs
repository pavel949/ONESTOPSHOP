import {createHash,createPublicKey,verify} from 'node:crypto';
import {prepareCatalogueSnapshot,matchCatalogueRecord,draftKey} from './catalogue-ingress.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const canonical=(v,depth=0)=>{
 if(depth>20)throw Error('depth');
 if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(x=>canonical(x,depth+1)).join(',')+']';
 if(!plain(v))throw Error('shape');
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1)).join(',')+'}';
};
const baseGroups=['identity','descriptions','commercial','location','safety','fulfilment','category','media'];
function required(d,channel,policy){
 if(!Array.isArray(d.tariffs)||!d.tariffs.length||!Array.isArray(policy?.requiredFields))throw Error('requirements');
 return [...baseGroups,'rights.'+channel,...d.tariffs.map(t=>'tariffs.'+t.id),...policy.requiredFields.map(k=>'attributes.'+k)].sort();
}
const validProofs=(p,groups,now)=>{
 if(!Array.isArray(p)||p.length!==groups.length)return false;
 const names=p.map(x=>x?.group);
 return new Set(names).size===groups.length&&groups.every(g=>names.includes(g))&&p.every(x=>id(x?.sourceId)&&date(x?.checkedAt)&&date(x?.expiresOn)&&Date.parse(x.checkedAt+'T00:00:00Z')<=now&&Date.parse(x.expiresOn+'T23:59:59.999+07:00')>=now);
};
function signedPayload(bundle){return canonical({supplierId:bundle.supplierId,offerId:bundle.offerId,version:bundle.version,channel:bundle.channel,sourceDigest:bundle.sourceDigest,policyDigest:bundle.policyDigest,candidateDigest:bundle.candidateDigest,proofs:bundle.proofs,issuedAt:bundle.issuedAt,expiresAt:bundle.expiresAt});}
export function policyDigest(policy){return hash(canonical(policy));}
// This verifier authenticates an independent verification record. The signing
// identity must actually check every proof group against originals, Maps and
// channel rights. Neither CRM flags nor the intake service may sign records.
export function createVerifiedSnapshotLoader({channel,loadObserved,loadVerification,publicKey,clock=Date.now}){
 if(!['oss','myuno'].includes(channel)||typeof loadObserved!=='function'||typeof loadVerification!=='function')throw Error('configuration');
 // Intake receives only an Ed25519 public verification key, never the signing key.
 const key=typeof publicKey==='string'&&/^-----BEGIN PUBLIC KEY-----[\s\S]*-----END PUBLIC KEY-----\s*$/.test(publicKey)?createPublicKey(publicKey):publicKey;
 if(key?.type!=='public'||key.asymmetricKeyType!=='ed25519')throw Error('configuration');
 return async ref=>{
  const observed=await loadObserved(ref),original=prepareCatalogueSnapshot(observed,ref);
  if(!original)throw Error('source');
  const b=await loadVerification(ref,channel);
  if(!b)return observed;
  try{
   const now=clock();
   if(b.supplierId!==ref.supplierId||b.offerId!==ref.offerId||b.version!==ref.version||b.channel!==channel||
    b.sourceDigest!==original.draft.digest||b.policyDigest!==policyDigest(observed.policy)||
    !Number.isSafeInteger(b.issuedAt)||!Number.isSafeInteger(b.expiresAt)||b.issuedAt>now||b.expiresAt<=now||b.expiresAt-b.issuedAt>86400000||
    typeof b.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(b.signature)||Buffer.from(b.signature,'base64url').toString('base64url')!==b.signature||!verify(null,Buffer.from(signedPayload(b)),key,Buffer.from(b.signature,'base64url')))return observed;
   const candidate=prepareCatalogueSnapshot({draft:b.candidate,policy:observed.policy},ref);
   if(!candidate||candidate.draft.digest!==b.candidateDigest||candidate.missing.length||candidate.draft.sourceState!=='verified'||candidate.draft.rights?.[channel]?.status!=='approved')return observed;
   // Signed candidate may resolve unknown values, but not contradict known source
   // tariff amounts or units; corrections require a new CRM version.
   if(candidate.draft.tariffs.length!==original.draft.tariffs.length)return observed;
   for(const old of original.draft.tariffs){
    const t=candidate.draft.tariffs.find(t=>t.id===old.id);
    if(!t||t.currency!==old.currency||old.amount!==null&&old.amount!==t.amount||old.netAmount!=null&&old.netAmount!==t.netAmount||old.unit&&old.unit!==t.unit)return observed;
   }
   if(original.draft.rights?.[channel]?.status==='revoked')return observed;
   const other=channel==='oss'?'myuno':'oss';
   if(canonical(candidate.draft.rights[other])!==canonical(original.draft.rights[other]))return observed;
   if(candidate.draft.category!==original.draft.category||candidate.draft.supplierName!==original.draft.supplierName||typeof original.draft.commercial?.percent==='number'&&candidate.draft.commercial?.percent!==original.draft.commercial.percent)return observed;
   if(!validProofs(b.proofs,required(candidate.draft,channel,observed.policy),now))return observed;
   return {draft:candidate.draft,policy:observed.policy};
  }catch{return observed}
 };
}
// Used by the review transaction to recheck current source and independent
// verification. The review caller cannot substitute an older signed snapshot.
export function createSourceReviewVerifier(loadVerified){
 if(typeof loadVerified!=='function')throw Error('configuration');
 return async(record,channel)=>{
  try{
   if(record.channel!==channel)return false;
   const ref={supplierId:record.supplierId,offerId:record.id,version:record.version};
   const p=prepareCatalogueSnapshot(await loadVerified(ref),ref);
   return !!p&&p.draft.sourceState==='verified'&&p.missing.length===0&&p.draft.rights?.[channel]?.status==='approved'&&matchCatalogueRecord(record,p.draft,draftKey(channel,ref.supplierId,ref.offerId),channel,p.missing);
  }catch{return false}
 };
}
