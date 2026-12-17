import {createHmac,timingSafeEqual} from 'node:crypto';
import {draftKey,hasCatalogueRecordIntegrity} from './catalogue-ingress.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const version=v=>Number.isSafeInteger(v)&&v>0;
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const reply=(status,code,fields={})=>({status,body:{code,...fields}});
const validRef=o=>id(o?.supplierId)&&id(o?.offerId)&&version(o?.version);
const validRecord=(r,c,key,ch)=>hasCatalogueRecordIntegrity(r)&&r.key===key&&r.channel===ch&&r.id===c.offerId&&r.supplierId===c.supplierId&&r.version===c.version&&sha(r.digest)&&r.visibility==='private'&&r.active===false&&r.verified===false&&r.publicationAllowed===false;
const unexpired=(v,now)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v&&Date.parse(v+'T23:59:59.999+07:00')>=now;
// Explicitly scoped private owner only. No raw source documents or contact fields.
function reviewDetails(d){
 const out=[];
 const add=(label,v)=>{if(typeof v==='string'&&v.trim()||typeof v==='number'||typeof v==='boolean')out.push({label,value:String(v).slice(0,3000)});else if(Array.isArray(v)&&v.every(x=>typeof x==='string'))out.push({label,value:v.join(', ').slice(0,3000)})};
 const group=(prefix,object,keys)=>{for(const k of keys)add(prefix+' · '+k,object?.[k])};
 add('Supplier',d.supplierName);add('Category',d.category);group('Title',d.title,['en','ru']);group('Description',d.description,['en','ru']);
 group('Location',d.location,['mode','address','serviceArea','lat','lng','placeId','mapsUrl','status']);
 for(const t of d.tariffs??[]){const prefix='Tariff '+t.id;group(prefix,t,['label','amount','netAmount','currency','unit','priceKind','taxes','validity','from','to','bookingCutoff','status'])}
 group('Commercial',d.commercial,['model','percent','base','settlement','netTerms','reason','paymentRecipient','paymentMethods','deposit','paymentTiming','cancellation','refund','validity','scope','documents']);
 group('Safety',d.safety,['status','reason']);add('Fulfilment',d.fulfilment);
 for(const [k,v] of Object.entries(d.attributes??{}))if(!k.startsWith('source'))add('Service · '+k,v);
 return out;
}
// The external verifier must be authoritative: current source revision, field
// provenance, applicable category obligations, real venue verification, safety,
// media/contract rights and channel-specific restrictions. Never trust a client flag.
export function createCatalogueReview({channel,authenticate,store,verifyReady,secret,clock=Date.now,requireNativeReadback=false}){
 if(!['oss','myuno'].includes(channel)||typeof authenticate!=='function'||typeof store?.transact!=='function'||typeof verifyReady!=='function'||!Buffer.isBuffer(secret)||secret.length<32)throw Error('configuration');
 const mac=s=>createHmac('sha256',secret).update(s).digest();
 const sign=claims=>{const p=Buffer.from(JSON.stringify(claims)).toString('base64url');return p+'.'+mac(p).toString('base64url')};
 const parse=token=>{
  if(typeof token!=='string'||token.length>2048||!/^[-\w]+\.[-\w]+$/.test(token))return null;
  try{const [p,s]=token.split('.'),b=Buffer.from(s,'base64url');if(b.length!==32||!timingSafeEqual(b,mac(p)))return null;
   const c=JSON.parse(Buffer.from(p,'base64url').toString('utf8'));return c&&Number.isSafeInteger(c.exp)&&c.exp>clock()?c:null;
  }catch{return null}
 };
 async function ready(r,tx){
  const now=clock();
  return Array.isArray(r.missing)&&r.missing.length===0&&r.draft?.rights?.[channel]?.status==='approved'&&
   id(r.draft.rights[channel].sourceId)&&Array.isArray(r.draft.tariffs)&&r.draft.tariffs.length>0&&
   r.draft.tariffs.every(t=>t.currency==='THB'&&t.status==='confirmed'&&unexpired(t.validity,now))&&
   r.draft.commercial?.status==='confirmed'&&unexpired(r.draft.commercial.validity,now)&&
   await verifyReady(r,channel,now)===true&&
   (!requireNativeReadback||(typeof tx.verifyNativeRevision==='function'&&await tx.verifyNativeRevision(r)===true));
 }
 const scope=(actor,c)=>({key:draftKey(channel,c.supplierId,c.offerId),actorId:actor.id,supplierId:c.supplierId,role:'review'});
 const decisionMatches=(d,r,s,actor,choice)=>d?.key===s.key&&d.channel===channel&&d.version===r.version&&d.digest===r.digest&&d.actorId===actor.id&&d.decision===choice&&d.publicationAllowed===false;
 return {
  async status({authorization,body}){
   try{const actor=await authenticate(authorization);if(!id(actor?.id))return reply(401,'unauthorized');
    if(!exact(body,['supplierId','offerId','version'])||!validRef(body))return reply(400,'invalid_reference');
    const s=scope(actor,body);
    return await store.transact(s,async tx=>{
     if(tx.authorized!==true)return reply(403,'forbidden');
     const r=tx.current;if(!validRecord(r,body,s.key,channel))return reply(409,'stale_or_missing');
     const decision=await tx.readDecision(r.version),eligible=await ready(r,tx);
     if(decision&&(!decisionMatches(decision,r,s,{id:decision.actorId},decision.decision)||!id(decision.actorId)||!['approve','reject'].includes(decision.decision)))return reply(409,'decision_conflict');
     const code=decision?(eligible?(decision.decision==='approve'?'approved':'rejected'):'approval_invalidated'):eligible?'ready':'needs_data';
     return reply(200,code,{key:s.key,channel,version:r.version,digest:r.digest,publicationAllowed:false,details:reviewDetails(r.draft)});
    });
   }catch{return reply(503,'unavailable')}
  },
  async issue({authorization,body}){
   try{const actor=await authenticate(authorization);if(!id(actor?.id))return reply(401,'unauthorized');
    if(!exact(body,['supplierId','offerId','version'])||!validRef(body))return reply(400,'invalid_reference');
    const s=scope(actor,body);
    return await store.transact(s,async tx=>{
     if(tx.authorized!==true)return reply(403,'forbidden');
     const r=tx.current;if(!validRecord(r,body,s.key,channel))return reply(409,'stale_or_missing');
     if(!await ready(r,tx))return reply(409,'not_ready');
     const old=await tx.readDecision(r.version);
     if(old)return reply(409,'already_decided');
     return reply(200,'ready',{key:s.key,version:r.version,digest:r.digest,token:sign({key:s.key,channel,actor:actor.id,version:r.version,digest:r.digest,exp:clock()+300000})});
    });
   }catch{return reply(503,'unavailable')}
  },
  async decide({authorization,body}){
   try{const actor=await authenticate(authorization);if(!id(actor?.id))return reply(401,'unauthorized');
    if(!exact(body,['supplierId','offerId','version','decision','token'])||!validRef(body)||!['approve','reject'].includes(body.decision))return reply(400,'invalid_reference');
    const s=scope(actor,body),c=parse(body.token);
    if(!c||c.key!==s.key||c.channel!==channel||c.actor!==actor.id||c.version!==body.version||!sha(c.digest))return reply(409,'invalid_review_token');
    const written=await store.transact(s,async tx=>{
     if(tx.authorized!==true)return reply(403,'forbidden');
     const r=tx.current;
     if(!validRecord(r,body,s.key,channel)||r.digest!==c.digest)return reply(409,'stale_or_missing');
     if(!await ready(r,tx))return reply(409,'not_ready');
     const old=await tx.readDecision(r.version);
     if(old)return decisionMatches(old,r,s,actor,body.decision)?reply(200,'noop',{version:r.version,publicationAllowed:false}):reply(409,'decision_conflict');
     await tx.saveDecision({key:s.key,channel,version:r.version,digest:r.digest,actorId:actor.id,decision:body.decision,decidedAt:new Date(clock()).toISOString(),publicationAllowed:false});
     return reply(200,'decided',{version:r.version,publicationAllowed:false});
    });
    if(written.status!==200)return written;
    const checked=await store.transact(s,async tx=>{
     if(tx.authorized!==true)return reply(403,'forbidden');
     const r=tx.current;if(!validRecord(r,body,s.key,channel)||r.digest!==c.digest)return reply(409,'stale_or_missing');
     if(!await ready(r,tx))return reply(409,'not_ready');
     const stored=await tx.readDecision(r.version);
     return decisionMatches(stored,r,s,actor,body.decision)?written:reply(409,'decision_readback_mismatch');
    });
    return checked;
   }catch{return reply(503,'unavailable')}
  }
 };
}
