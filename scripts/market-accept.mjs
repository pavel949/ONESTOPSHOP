// Public checks and authenticated preflight for the exact same Cloud Run build.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {sourceId} from './release.mjs';
import {pathToFileURL} from 'node:url';

// Existing markets can operate on requests only. Do not downgrade enabled rails.
export async function readRails(origin,request=fetch,headers={}){
 const get=async path=>request(new URL(path,origin),{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})
 const ready=await get('/readyz')
 assert.ok([200,503].includes(ready.status),'/readyz HTTP '+ready.status)
 assert.equal((await ready.json()).ok,ready.ok,'Inconsistent settlement readiness')
 const config=await get('/api/public-config')
 assert.equal(config.status,200,'/api/public-config HTTP '+config.status)
 const rails=(await config.json()).paymentRails
 assert.ok(rails&&rails.demo===false,'Unexpected payment configuration')
 return {settlement:ready.ok,cardConfigured:rails.card===true}
}
export function preserveRails(previous,next){
 if(previous.settlement)assert.ok(next.settlement,'Settlement readiness lost')
 if(previous.cardConfigured)assert.ok(next.cardConfigured,'Card configuration lost')
}

export async function checkMarket(url,id,token='',request=fetch,expectedRevision=''){
 const headers=token?{'X-Serverless-Authorization':'Bearer '+token}:{};
 const probe=async (path,allowed=[200])=>{
   const res=await request(new URL(path,url),{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});
   if(!allowed.includes(res.status)){
     const hint=res.status===403&&!token?' (anonymous access denied; run scripts/cloud-access-check.sh from Cloud Shell)':''
     throw Error(path+' HTTP '+res.status+hint)
   }
   return res;
 };
 const checkIdentity=async()=>{
   const release=await (await probe('/api/release')).json()
   assert.equal(release.sourceId,id,'Wrong API build')
   if(expectedRevision)assert.equal(release.revision,expectedRevision,'Wrong Cloud Run revision')
 }
 await checkIdentity()
 assert.equal((await (await probe('/healthz/')).json()).ok,true);
 const routes=['','phuket/real-estate/rentals','phuket/experiences/tours','phuket/experiences/restaurants','phuket/experiences/yachts','phuket/experiences/shows','phuket/services/car-rental','phuket/services/flowers','phuket/services/transfers','phuket/real-estate/new-developments','phuket/real-estate/resale','phuket/real-estate/assignments','phuket/real-estate/projects','phuket/real-estate/developers',
   'phuket/experiences','phuket/services','phuket/services/car-rental?shop=bikes',
   'phuket/services/fast-track','phuket/services/legal','phuket/services/visas','phuket/services/cleaning',
   '?tab=situations','lifestyle','lifestyle/phuket','lifestyle/bali']
 let entry;
 for(const slug of routes){
   const html=await (await probe('/'+slug)).text();
   assert.ok(html.includes('<meta name="oss-release" content="'+id+'">'),'Wrong client build at /'+slug);
   const asset=html.match(/<script[^>]*src="(\/assets\/[a-zA-Z0-9_.-]+\.js)"/)?.[1];
   assert.ok(asset,'Missing JS entry at /'+slug);
   if(slug)assert.equal(asset,entry,'Different JS build at /'+slug);
   else{
     entry=asset;
     const script=await probe(asset);
     assert.match(script.headers.get('content-type')||'',/javascript/);
     const body=(await script.text()).trimStart()
     assert.ok(body.length>0&&!body.startsWith('<'),'Invalid JS entry')
   }
 }
 await probe('/api/admin/readiness',[401,403]);
 const {settlement,cardConfigured}=await readRails(url,request,headers)
 if(expectedRevision)await checkIdentity()
 const report={storefront:true,htmlRoutes:routes.length,settlement,cardConfigured}
 console.log('Release checks',JSON.stringify(report))
 return report
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,origin,mode]=process.argv;
 assert.match(origin,/^https:\/\/(?:mp-[a-f0-9]{12}---)?onestopshop-(?:[a-z0-9-]+\.a|393591625742\.asia-southeast1)\.run\.app$/);
 assert.ok(['private','public'].includes(mode));
 const token=mode==='private'?execFileSync('gcloud',['auth','print-identity-token'],{encoding:'utf8'}).trim():'';
 const report=await checkMarket(origin,sourceId(),token,fetch,process.env.MARKET_REVISION||"");
 if(process.env.REQUIRE_CARD_READY==='1')assert.ok(report.settlement&&report.cardConfigured,'Card checkout blocked')
}
