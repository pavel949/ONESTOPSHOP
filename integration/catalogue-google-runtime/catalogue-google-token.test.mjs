import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {getGoogleReadonlyToken} from './google-token.mjs';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const key=privateKey.export({type:'pkcs8',format:'pem'}).trim();
const email='reader@synthetic-project.iam.gserviceaccount.com';
const clock=()=>Date.UTC(2026,11,15);
const token='synthetic-readonly-token';
const success=()=>new Response(JSON.stringify({access_token:token,token_type:'Bearer',expires_in:3600}));
test('runtime OAuth exchange signs the exact read-only JWT with the configured RSA key',async()=>{
 const returned=await getGoogleReadonlyToken({email,key,clock,fetchImpl:async(url,init)=>{
  assert.equal(url,'https://oauth2.googleapis.com/token');assert.equal(init.method,'POST');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');assert.ok(init.signal instanceof AbortSignal);
  assert.equal(init.body.get('grant_type'),'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [header,payload,sig]=init.body.get('assertion').split('.');
  assert.deepEqual(JSON.parse(Buffer.from(header,'base64url')),{alg:'RS256',typ:'JWT'});
  assert.deepEqual(JSON.parse(Buffer.from(payload,'base64url')),{iss:email,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',aud:url,iat:clock()/1000,exp:clock()/1000+300});
  assert.ok(verify('RSA-SHA256',Buffer.from(header+'.'+payload),publicKey,Buffer.from(sig,'base64url')));
  return success();
 }});
 assert.equal(returned,token);
});
test('invalid credential fails before any outbound exchange',async()=>{
 for(const input of [{email:'personal@example.invalid',key},{email,key:'-----BEGIN PRIVATE KEY-----\nVEVTVA==\n-----END PRIVATE KEY-----'}]){
  let calls=0;await assert.rejects(getGoogleReadonlyToken({...input,clock,fetchImpl:async()=>{calls++;return success()}}),/^Error: token_unavailable$/);assert.equal(calls,0);
 }
});
test('invalid OAuth responses fail closed without exposing upstream text',async()=>{
 const responses=[()=>new Response('upstream private text',{status:401}),()=>new Response('x'.repeat(16385)),()=>new Response('not json'),()=>new Response(JSON.stringify({access_token:'abc\r\nX: bad',token_type:'Bearer',expires_in:3600})),()=>new Response(JSON.stringify({access_token:'abc',token_type:'Basic',expires_in:3600})),()=>new Response(JSON.stringify({access_token:'abc',token_type:'Bearer',expires_in:0})),()=>new Response(JSON.stringify({access_token:'x'.repeat(4097),token_type:'Bearer',expires_in:3600}))];
 for(const response of responses)await assert.rejects(getGoogleReadonlyToken({email,key,clock,fetchImpl:async()=>response()}),/^Error: token_unavailable$/);
 await assert.rejects(getGoogleReadonlyToken({email,key,clock,fetchImpl:async()=>{throw Error('upstream private text')}}),/^Error: token_unavailable$/);
});
