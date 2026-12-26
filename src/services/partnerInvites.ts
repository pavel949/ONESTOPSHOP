import {authHeaders} from './ledgerClient';
export async function invitation(action:string,fields:Record<string,unknown>){
  const r=await fetch('/api/partner-invites',{method:'POST',headers:{'Content-Type':'application/json',...action==='opened'?{}:await authHeaders()},body:JSON.stringify({...fields,action})});
  if(!r.ok)throw Error('Invitation '+r.status);
  return r.json();
}
