// Synthetic-only independent signing fixture. Never imported by application routes.
import {generateKeyPairSync,sign} from 'node:crypto';
import {prepareCatalogueSnapshot} from './catalogue-ingress.mjs';
import {createVerifiedSnapshotLoader,policyDigest} from './catalogue-verification.mjs';
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
export async function syntheticVerification({channel,ref,loadObserved,now=Date.parse('2026-12-15T06:00:00Z')}){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const observed=await loadObserved(ref),original=prepareCatalogueSnapshot(observed,ref);
 if(!original)throw Error('fixture');
 const d=structuredClone(original.draft);
 d.sourceState='verified';d.description={en:'Synthetic description',ru:'Тестовое описание'};d.fulfilment='request';
 d.location.status='verified';d.safety={status:'verified'};
 d.evidence=[{field:'offer',sourceId:'proof',verifiedAt:'2026-12-15'}];
 d.tariffs=d.tariffs.map(t=>({...t,amount:t.amount??0,priceKind:t.amount===null?'free':'paid',status:'confirmed',taxes:'Included',validity:'2027-01-01'}));
 d.commercial={model:'none',percent:0,status:'confirmed',paymentRecipient:'supplier',paymentMethods:['cash','card'],deposit:'none',paymentTiming:'after',cancellation:'24h',refund:'supplier',validity:'2027-01-01'};
 d.rights={...original.draft.rights,[channel]:{status:'approved',sourceId:'proof'}};
 const prepared=prepareCatalogueSnapshot({draft:d,policy:observed.policy},ref);if(!prepared||prepared.missing.length)throw Error('fixture missing');
 const groups=['identity','descriptions','commercial','location','safety','fulfilment','category','media','rights.'+channel,...d.tariffs.map(t=>'tariffs.'+t.id),...observed.policy.requiredFields.map(k=>'attributes.'+k)];
 const bundle={...ref,channel,sourceDigest:original.draft.digest,policyDigest:policyDigest(observed.policy),candidateDigest:prepared.draft.digest,proofs:groups.map(group=>({group,sourceId:'proof',checkedAt:'2026-12-15',expiresOn:'2027-01-01'})),issuedAt:now-1000,expiresAt:now+10000,candidate:d};
 const resign=()=>{const {candidate,signature,...payload}=bundle;bundle.signature=sign(null,Buffer.from(canonical(payload)),privateKey).toString('base64url')};
 resign();
 const load=createVerifiedSnapshotLoader({channel,loadObserved,loadVerification:async()=>bundle,publicKey,clock:()=>now});
 return {load,bundle,resign,publicKey,privateKey,now};
}
