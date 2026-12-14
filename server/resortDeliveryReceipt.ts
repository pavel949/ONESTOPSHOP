// Store only provider acknowledgement IDs and safe error codes. Acknowledgement
// is not proof of receipt at a mailbox or on a manager's device.
export async function deliveryReceipt(channel:'mail'|'chat',response:Response|null, now=Date.now()){
  if(!response)return {status:'network_error'};
  const payload=await response.json().catch(()=>null);
  if(!response.ok || (channel==='chat' && payload?.ok===false)){
    const header=response.headers.get('retry-after');
    const delay=header ? (/^\d+$/.test(header)?Number(header)*1000:Date.parse(header)-now)
      :channel==='chat'?Number(payload?.parameters?.retry_after)*1000:0;
    const status=response.ok?'rejected':'http_'+response.status;
    if(Number.isFinite(delay) && delay>0)return {status,retryAt:now+Math.min(delay,86400000)};
    return {status};
  }
  if(channel==='mail'){
    const id=payload?.messageId;
    if(typeof id==='string' && /^[!-~]{1,256}$/.test(id)) return {status:'accepted',id};
  }else{
    const id=payload?.result?.message_id;
    if(payload?.ok===true && Number.isSafeInteger(id) && id>0)return {status:'accepted',id:String(id)};
  }
  return {status:'missing_acknowledgement'};
}
