// Browser-safe client. No service credentials, publishing or optimistic success.
const states=new Set(['needs_data','ready','approved','rejected','approval_invalidated']);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function createOwnerReviewClient({channel,ref,request}){
 if(!['oss','myuno'].includes(channel)||typeof request!=='function'||!Number.isSafeInteger(ref?.version)||ref.version<1)throw Error('configuration');
 const payload={supplierId:ref.supplierId,offerId:ref.offerId,version:ref.version};
 const check=r=>{
  if(!r||r.channel!==channel||r.version!==ref.version||!sha(r.digest)||r.publicationAllowed!==false||!states.has(r.code)||!Array.isArray(r.details)||!r.details.every(x=>typeof x?.label==='string'&&typeof x?.value==='string'))throw Error('review_unavailable');
  return r;
 };
 return {
  async inspect(){return check(await request({action:'status',...payload}))},
  async decide(displayed,decision){
   const before=check(displayed);
   if(before.code!=='ready'||!['approve','reject'].includes(decision))throw Error('review_unavailable');
   const issued=await request({action:'issue',...payload,expectedDigest:before.digest});
   if(issued?.code!=='ready'||issued.channel!==channel||issued.version!==ref.version||issued.digest!==before.digest||issued.publicationAllowed!==false||typeof issued.token!=='string')throw Error('stale_or_missing');
   const receipt=check(await request({action:'decide',...payload,expectedDigest:before.digest,token:issued.token,decision}));
   if(receipt.digest!==before.digest||receipt.code!==(decision==='approve'?'approved':'rejected')||!['decided','noop'].includes(receipt.decisionReceipt))throw Error('decision_readback_mismatch');
   return receipt;
  }
 };
}
