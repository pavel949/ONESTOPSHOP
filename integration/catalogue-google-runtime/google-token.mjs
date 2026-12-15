// Server-only OAuth exchange. The configured identity is parsed by the caller.
// Never return upstream error bodies or follow an OAuth redirect.
const endpoint = 'https://oauth2.googleapis.com/token';
const scope = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const encode = value => b64url(new TextEncoder().encode(JSON.stringify(value)));
async function readToken(response) {
 if (!response.ok || !response.body) throw Error('token_unavailable');
 const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0, text='';
 try {
  for (;;) {
   const chunk=await reader.read(); if(chunk.done)break;
   bytes+=chunk.value.byteLength;
   if(bytes>16384){await reader.cancel();throw Error('token_unavailable');}
   text+=decoder.decode(chunk.value,{stream:true});
  }
  text+=decoder.decode();
 } finally {reader.releaseLock();}
 const value=JSON.parse(text);
 if(typeof value?.access_token!=='string'||value.access_token.length>4096||!(/^[A-Za-z0-9._~+\/-]+=*$/.test(value.access_token))||typeof value.token_type!=='string'||value.token_type.toLowerCase()!=='bearer'||!Number.isSafeInteger(value.expires_in)||value.expires_in<=0)throw Error('token_unavailable');
 return value.access_token;
}
export async function getGoogleReadonlyToken({email,key,fetchImpl=fetch,clock=Date.now}) {
 try {
  if(typeof email!=='string'||!/^[-._a-z0-9]+@[a-z0-9.-]+\.iam\.gserviceaccount\.com$/i.test(email)||typeof key!=='string'||key.length>12000||!/^-----BEGIN PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PRIVATE KEY-----$/.test(key))throw Error('configuration');
  const raw=Uint8Array.from(atob(key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'')),c=>c.charCodeAt(0));
  const privateKey=await crypto.subtle.importKey('pkcs8',raw,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const now=Math.floor(clock()/1000);
  if(!Number.isSafeInteger(now)||now<=0)throw Error('configuration');
  const assertion=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:email,scope,aud:endpoint,iat:now,exp:now+300});
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,new TextEncoder().encode(assertion));
  const response=await fetchImpl(endpoint,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:assertion+'.'+b64url(new Uint8Array(sig))}),signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
  return await readToken(response);
 }catch{throw Error('token_unavailable');}
}
