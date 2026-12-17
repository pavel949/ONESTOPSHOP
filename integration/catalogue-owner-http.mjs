// Isolated native review HTTP boundary. Not mounted in production.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const respond=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff'}});
async function boundedJson(req){
 if(!req.body)throw Error('body');
 const reader=req.body.getReader(),parts=[];let n=0;
 try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>8192){await reader.cancel();throw Error('body')}parts.push(Buffer.from(x.value))}}finally{reader.releaseLock()}
 return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
export function createCatalogueOwnerHttp({channel,review}){
 if(!['oss','myuno'].includes(channel)||!['status','issue','decide'].every(k=>typeof review?.[k]==='function'))throw Error('configuration');
 return async req=>{
  if(req.method!=='POST')return respond(405,{code:'method_not_allowed'});
  if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers.get('content-type')??''))return respond(415,{code:'invalid_content_type'});
  const authorization=req.headers.get('authorization');if(!authorization)return respond(401,{code:'unauthorized'});
  let b;try{b=await boundedJson(req)}catch{return respond(400,{code:'invalid_reference'})}
  const base=['action','supplierId','offerId','version'],action=b?.action;
  const keys=action==='status'?base:action==='issue'?[...base,'expectedDigest']:action==='decide'?[...base,'expectedDigest','token','decision']:null;
  if(!keys||!exact(b,keys)||!id(b.supplierId)||!id(b.offerId)||!Number.isSafeInteger(b.version)||b.version<1||action!=='status'&&!sha(b.expectedDigest)||action==='decide'&&(!['approve','reject'].includes(b.decision)||typeof b.token!=='string'||b.token.length>2048))return respond(400,{code:'invalid_reference'});
  const body={supplierId:b.supplierId,offerId:b.offerId,version:b.version};
  try{
   const status=await review.status({authorization,body});
   if(status.status!==200)return respond(status.status,status.body);
   if(status.body.channel!==channel||status.body.version!==body.version||!sha(status.body.digest)||status.body.publicationAllowed!==false)return respond(503,{code:'unavailable'});
   if(action==='status')return respond(200,status.body);
   if(status.body.digest!==b.expectedDigest)return respond(409,{code:'stale_or_missing'});
   if(action==='issue'){
    if(status.body.code!=='ready')return respond(409,{code:'not_ready'});
    const issued=await review.issue({authorization,body});
    if(issued.status!==200)return respond(issued.status,issued.body);
    if(issued.body.digest!==b.expectedDigest||issued.body.version!==body.version||typeof issued.body.token!=='string')return respond(409,{code:'stale_or_missing'});
    return respond(200,{...issued.body,channel,publicationAllowed:false});
   }
   if(!['ready','approved','rejected'].includes(status.body.code))return respond(409,{code:'not_ready'});
   const decided=await review.decide({authorization,body:{...body,token:b.token,decision:b.decision}});
   if(decided.status!==200)return respond(decided.status,decided.body);
   const readback=await review.status({authorization,body});
   if(readback.status!==200||readback.body.digest!==b.expectedDigest||readback.body.code!==(b.decision==='approve'?'approved':'rejected')||readback.body.channel!==channel||readback.body.version!==body.version)return respond(409,{code:'decision_readback_mismatch'});
   return respond(200,{...readback.body,decisionReceipt:decided.body.code});
  }catch{return respond(503,{code:'unavailable'})}
 };
}
